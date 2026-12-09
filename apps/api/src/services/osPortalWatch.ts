/**
 * PLAT-FORM Phase C — watched portal dwell → form loop + formSession evidence.
 */
import {
  hostBrand,
  looksLikeConfirmationPath,
  looksLikeConfirmationText,
  pickPortalDwellCandidate,
  portalDwellSeconds,
  type PortalDwellEvent,
  type PortalDwellCandidate,
} from "@juvantage/shared";
import { prisma } from "../db/client.js";
import { serializeLoop } from "./osLoops.js";
import { mergeRelatedOpenLoops } from "./osLoopMerge.js";
import { loadPortalPrefs } from "./osPortalPrefs.js";
import { portalAssistBody } from "./osPortalAssist.js";

export const PORTAL_WATCH_SOURCE = "portal_watch";

export type FormSessionEvidence = {
  vendorId: string;
  vendorLabel: string;
  phase: "detected" | "portal_launched" | "confirmed_closed";
  launchedAt?: string;
  /** Which fields Jos put on the clipboard (labels only, never values). */
  staged?: string[];
  /** Registrable brand used to correlate confirmation mail / calendar / URL. */
  brand?: string;
  host?: string;
  matchSource?: "user" | "vendor" | "generic";
  matchScore?: number;
  closure?: {
    via: "gmail" | "calendar" | "url" | "manual";
    ref: string | null;
    label: string;
    at: string;
  };
  detectedAt: string;
  lastUrl: string | null;
  lastTitle: string | null;
  dwellSecondsAtDetect: number;
  sessionId: string;
  sources: Array<{ kind: "tab"; ref: string | null; label: string; at: string }>;
};

function draftFromPortal(candidate: PortalDwellCandidate) {
  const title =
    candidate.title && candidate.title.length >= 4
      ? `Complete — ${candidate.title}`
      : `Complete ${candidate.match.vendorLabel}`;
  const body = portalAssistBody({
    label: candidate.match.vendorLabel,
    url: candidate.url,
    generic: candidate.match.source !== "vendor",
  });
  return { title, body };
}

function formSessionEvidence(
  candidate: PortalDwellCandidate,
  sessionId: string,
): FormSessionEvidence {
  return {
    vendorId: candidate.match.vendorId,
    vendorLabel: candidate.match.vendorLabel,
    phase: "detected",
    brand: candidate.match.brand,
    host: candidate.match.host,
    matchSource: candidate.match.source,
    matchScore: candidate.match.score,
    detectedAt: new Date().toISOString(),
    lastUrl: candidate.url,
    lastTitle: candidate.title,
    dwellSecondsAtDetect: Math.round(candidate.dwellMs / 1000),
    sessionId,
    sources: [
      {
        kind: "tab",
        ref: candidate.url,
        label: candidate.match.vendorLabel,
        at: new Date(candidate.firstSeenMs).toISOString(),
      },
    ],
  };
}

async function writePortalDraft(userId: string, loopId: string, draft: { title: string; body: string }) {
  const pending = await prisma.proposal.findFirst({
    where: { userId, loopId, status: { in: ["draft", "pending_approval"] } },
    orderBy: { createdAt: "desc" },
  });
  if (pending) {
    await prisma.proposal.update({
      where: { id: pending.id },
      data: { title: draft.title, body: draft.body, kind: "portal_assist", status: "pending_approval" },
    });
    return;
  }
  await prisma.proposal.create({
    data: {
      loopId,
      userId,
      kind: "portal_assist",
      status: "pending_approval",
      title: draft.title,
      body: draft.body,
      rationale: "Watched portal dwell — assist only, no auto-submit.",
    },
  });
}

/** Load session URL events and surface a form loop when dwell threshold met. */
export async function maybeSurfacePortalWatchLoop(
  userId: string,
  sessionId: string,
): Promise<
  | { surfaced: false; reason: "no_candidate" | "already_closed" | "unchanged" }
  | { surfaced: true; loop: ReturnType<typeof serializeLoop> extends infer L ? L : never; fresh: boolean }
> {
  const rows = await prisma.contextEvent.findMany({
    where: { userId, sessionId, url: { not: null } },
    orderBy: { recordedAt: "asc" },
    take: 80,
  });
  const events: PortalDwellEvent[] = rows.map((r) => ({
    url: r.url,
    title: r.title,
    recordedAtMs: r.recordedAt.getTime(),
  }));

  const prefs = await loadPortalPrefs(userId);
  const candidate = pickPortalDwellCandidate(events, portalDwellSeconds(), Date.now(), prefs);
  if (!candidate) return { surfaced: false, reason: "no_candidate" };

  const existingRow = await prisma.loop.findFirst({
    where: { userId, source: PORTAL_WATCH_SOURCE, sourceRef: candidate.sourceRef },
  });
  let formSession = formSessionEvidence(candidate, sessionId);
  if (existingRow) {
    try {
      const prior = (JSON.parse(existingRow.evidenceJson ?? "{}") as { formSession?: FormSessionEvidence })
        .formSession;
      if (prior) {
        // Re-visits must not rewind the state machine or move the "since" anchor forward.
        formSession = {
          ...formSession,
          phase: prior.phase,
          launchedAt: prior.launchedAt,
          staged: prior.staged,
          closure: prior.closure,
          detectedAt: prior.detectedAt ?? formSession.detectedAt,
          sources: prior.sources?.length ? prior.sources : formSession.sources,
          dwellSecondsAtDetect: prior.dwellSecondsAtDetect ?? formSession.dwellSecondsAtDetect,
        };
      }
    } catch {
      // keep fresh formSession
    }
  }
  const evidence = {
    fixture: false,
    portalWatch: true,
    formSession,
    sessionId,
    url: candidate.url,
    vendorId: candidate.match.vendorId,
  };
  const draft = draftFromPortal(candidate);
  const band = (candidate.match.band === "critical" ? "critical" : "high") as "critical" | "high";

  const existing = await prisma.loop.findFirst({
    where: {
      userId,
      source: PORTAL_WATCH_SOURCE,
      sourceRef: candidate.sourceRef,
    },
  });

  const loopData = {
    kind: "todo" as const,
    band,
    status: "proposed" as const,
    title: draft.title,
    summary: candidate.match.vendorLabel,
    objectType: "form" as const,
    routerConf: candidate.match.routerConf,
    canonicalUri: candidate.url,
    evidenceJson: JSON.stringify(evidence),
    snoozedUntil: null,
  };

  if (existing) {
    if (["done", "dismissed"].includes(existing.status)) {
      return { surfaced: false, reason: "already_closed" };
    }
    if (existing.status === "proposed" || existing.status === "open") {
      const prior = (() => {
        try {
          return JSON.parse(existing.evidenceJson ?? "{}") as {
            formSession?: FormSessionEvidence;
          };
        } catch {
          return {};
        }
      })();
      const sameUrl = prior.formSession?.lastUrl === candidate.url;
      if (sameUrl && existing.title === draft.title) {
        await prisma.loop.update({
          where: { id: existing.id },
          data: {
            evidenceJson: JSON.stringify({
              ...evidence,
              formSession,
            }),
            updatedAt: new Date(),
          },
        });
        return { surfaced: false, reason: "unchanged" };
      }
    }
    const loop = await prisma.loop.update({ where: { id: existing.id }, data: loopData });
    await writePortalDraft(userId, loop.id, draft);
    await mergeRelatedOpenLoops(userId, loop.id, {
      title: draft.title,
      quote: candidate.title ?? candidate.match.vendorLabel,
      windowTitle: candidate.title ?? undefined,
      sessionId,
    });
    return {
      surfaced: true,
      loop: serializeLoop(await prisma.loop.findUniqueOrThrow({ where: { id: loop.id } })),
      fresh: false,
    };
  }

  const loop = await prisma.loop.create({
    data: {
      userId,
      ...loopData,
      source: PORTAL_WATCH_SOURCE,
      sourceRef: candidate.sourceRef,
    },
  });
  await writePortalDraft(userId, loop.id, draft);
  await mergeRelatedOpenLoops(userId, loop.id, {
    title: draft.title,
    quote: candidate.title ?? candidate.match.vendorLabel,
    windowTitle: candidate.title ?? undefined,
    sessionId,
  });
  return {
    surfaced: true,
    loop: serializeLoop(await prisma.loop.findUniqueOrThrow({ where: { id: loop.id } })),
    fresh: true,
  };
}
// ---------------------------------------------------------------------------
// Step 2 — close from the world (Gmail / Calendar / confirmation URL), not one URL pattern.
// ---------------------------------------------------------------------------

type ClosureSignal = NonNullable<FormSessionEvidence["closure"]>;

const MIN_BRAND_LEN = 3;

function labelWords(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 5),
  );
}

function overlap(a: Set<string>, b: Set<string>): number {
  let n = 0;
  for (const w of a) if (b.has(w)) n += 1;
  return n;
}

async function findClosureSignal(
  userId: string,
  loop: { canonicalUri: string | null; title: string },
  fs: FormSessionEvidence,
  since: Date,
): Promise<ClosureSignal | null> {
  const brand = (fs.brand ?? (loop.canonicalUri ? hostBrand(loop.canonicalUri) : "")).toLowerCase();
  const words = labelWords(`${fs.vendorLabel} ${loop.title}`);

  // 1) Confirmation email after detection that is clearly from / about this vendor.
  const threads = await prisma.osMailThread.findMany({
    where: { userId, lastMessageAt: { gte: since } },
    orderBy: { lastMessageAt: "desc" },
    take: 30,
  });
  for (const t of threads) {
    const hay = `${t.subject ?? ""} ${t.snippet ?? ""}`;
    if (!looksLikeConfirmationText(hay)) continue;
    const from = (t.fromAddr ?? "").toLowerCase();
    const brandHit =
      brand.length >= MIN_BRAND_LEN && (from.includes(brand) || hay.toLowerCase().includes(brand));
    const wordHit = overlap(words, labelWords(hay)) >= 2;
    if (brandHit || wordHit) {
      return {
        via: "gmail",
        ref: t.externalId,
        label: t.subject ?? "Confirmation email",
        at: (t.lastMessageAt ?? new Date()).toISOString(),
      };
    }
  }

  // 2) Calendar event created after detection that matches the vendor / task.
  const events = await prisma.osCalendarItem.findMany({
    where: { userId, endsAt: { gte: since } },
    orderBy: { syncedAt: "desc" },
    take: 60,
  });
  for (const ev of events) {
    let createdMs = ev.syncedAt.getTime();
    try {
      const payload = JSON.parse(ev.payloadJson ?? "{}") as { created?: string };
      if (payload.created) {
        const c = Date.parse(payload.created);
        if (Number.isFinite(c)) createdMs = c;
      }
    } catch {
      // keep syncedAt
    }
    if (createdMs < since.getTime()) continue;
    const title = ev.title.toLowerCase();
    const brandHit = brand.length >= MIN_BRAND_LEN && title.includes(brand);
    const wordHit = overlap(words, labelWords(ev.title)) >= 2;
    if (brandHit || wordHit) {
      return {
        via: "calendar",
        ref: ev.externalId,
        label: ev.title,
        at: new Date(createdMs).toISOString(),
      };
    }
  }

  // 3) Confirmation-style PATH on the same brand after detection (never host-only).
  const urlEvents = await prisma.contextEvent.findMany({
    where: { userId, url: { not: null }, recordedAt: { gt: new Date(since.getTime() + 1000) } },
    orderBy: { recordedAt: "desc" },
    take: 200,
  });
  let detectedPath = "";
  try {
    detectedPath = loop.canonicalUri ? new URL(loop.canonicalUri).pathname : "";
  } catch {
    detectedPath = "";
  }
  for (const ev of urlEvents) {
    const url = ev.url ?? "";
    if (!url || !looksLikeConfirmationPath(url)) continue;
    let sameBrand = false;
    let path = "";
    try {
      const u = new URL(url);
      sameBrand = brand.length >= MIN_BRAND_LEN && hostBrand(u.hostname) === brand;
      path = u.pathname;
    } catch {
      continue;
    }
    if (!sameBrand || path === detectedPath) continue;
    return { via: "url", ref: url, label: ev.title ?? "Confirmation page", at: ev.recordedAt.toISOString() };
  }

  return null;
}

/**
 * For each open portal_watch loop, look for independent proof the obligation closed.
 * Safe to call often (reconcileOpenLoops) — only reads recent rows and writes on a hit.
 */
export async function closePortalLoopsFromWorld(userId: string): Promise<{ closed: number }> {
  const loops = await prisma.loop.findMany({
    where: {
      userId,
      source: PORTAL_WATCH_SOURCE,
      status: { in: ["open", "proposed", "approved", "executing", "snoozed"] },
    },
  });

  let closed = 0;
  for (const loop of loops) {
    let evidence: { formSession?: FormSessionEvidence } & Record<string, unknown>;
    try {
      evidence = JSON.parse(loop.evidenceJson ?? "{}");
    } catch {
      continue;
    }
    const fs = evidence.formSession;
    if (!fs || fs.phase === "confirmed_closed") continue;

    const sinceIso = fs.sources?.[0]?.at ?? fs.detectedAt;
    const since = new Date(sinceIso);
    if (Number.isNaN(since.getTime())) continue;

    const signal = await findClosureSignal(userId, loop, fs, since);
    if (!signal) continue;

    await prisma.loop.update({
      where: { id: loop.id },
      data: {
        status: "done",
        band: "quiet",
        evidenceJson: JSON.stringify({
          ...evidence,
          formSession: { ...fs, phase: "confirmed_closed", closure: signal },
        }),
      },
    });
    await prisma.proposal.updateMany({
      where: { loopId: loop.id, status: { in: ["draft", "pending_approval"] } },
      data: { status: "cancelled" },
    });
    await prisma.osAuditEvent.create({
      data: {
        userId,
        loopId: loop.id,
        action: "portal_confirmed",
        detailJson: JSON.stringify({ via: signal.via, ref: signal.ref, label: signal.label }),
      },
    });
    closed += 1;
  }
  return { closed };
}
