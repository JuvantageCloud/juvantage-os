/**
 * PLAT-FORM Phase D — portal assist.
 * Approve → one grant → the host opens the portal link and puts a few non-sensitive
 * strings on the clipboard. Jos never submits, never pays, never ticks legal boxes,
 * and never marks the obligation done: only a confirmation signal (or the user) does.
 */
import { prisma } from "../db/client.js";
import { serializeLoop } from "./osLoops.js";
import type { FormSessionEvidence } from "./osPortalWatch.js";

export const PORTAL_ASSIST_KIND = "portal_assist";

type PortalLoopRow = {
  id: string;
  title: string;
  summary: string | null;
  canonicalUri: string | null;
  evidenceJson: string | null;
};

export type PortalAssistPlan = {
  url: string;
  clipboardText: string;
  /** Labels only — values never leave the response or hit the audit log. */
  staged: string[];
  label: string;
};

function formSessionOf(evidenceJson: string | null): FormSessionEvidence | null {
  try {
    return (JSON.parse(evidenceJson ?? "{}") as { formSession?: FormSessionEvidence }).formSession ?? null;
  } catch {
    return null;
  }
}

function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Shared copy for both the Phase C draft and a re-draft. */
export function portalAssistBody(opts: {
  label: string;
  url: string;
  generic: boolean;
}): string {
  return [
    opts.generic
      ? `Jos noticed you on what looks like a registration or booking flow (${opts.label}).`
      : `Jos noticed you on a watched registration portal (${opts.label}).`,
    "",
    "On approve, Jos will:",
    "1) Open the portal link in your browser.",
    "2) Copy your name, email and the task to the clipboard for pasting.",
    "",
    "You do the rest: fields, payment and any legal checkboxes.",
    "This loop closes when a confirmation email, calendar event or confirmation page shows up.",
    "",
    `Portal: ${opts.url}`,
  ].join("\n");
}

export function portalAssistDraft(loop: PortalLoopRow): {
  title: string;
  body: string;
  rationale: string;
} {
  const fs = formSessionOf(loop.evidenceJson);
  const label = fs?.vendorLabel ?? loop.summary ?? loop.title;
  return {
    title: loop.title.slice(0, 200),
    body: portalAssistBody({
      label,
      url: loop.canonicalUri ?? "",
      generic: fs?.matchSource === "generic" || fs?.matchSource === "user",
    }),
    rationale: "Portal assist — opens the link and stages clipboard text. No auto-submit.",
  };
}

export async function buildPortalAssistPlan(
  userId: string,
  loop: PortalLoopRow & { source: string | null },
): Promise<PortalAssistPlan | null> {
  if (loop.source !== "portal_watch") return null;
  const url = safeHttpUrl(loop.canonicalUri);
  if (!url) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, email: true },
  });
  const fs = formSessionOf(loop.evidenceJson);
  const label = fs?.vendorLabel ?? loop.summary ?? loop.title;

  const lines: string[] = [];
  const staged: string[] = [];
  if (user?.name) {
    lines.push(`Name: ${user.name}`);
    staged.push("name");
  }
  if (user?.email) {
    lines.push(`Email: ${user.email}`);
    staged.push("email");
  }
  lines.push(`Task: ${label}`);
  staged.push("task");

  return { url, clipboardText: lines.join("\n"), staged, label };
}

/** After execute: loop stays open at portal_launched until the world confirms. */
export async function markPortalLaunched(
  userId: string,
  loopId: string,
  plan: PortalAssistPlan,
) {
  const loop = await prisma.loop.findFirstOrThrow({ where: { id: loopId, userId } });
  let evidence: Record<string, unknown> & { formSession?: FormSessionEvidence } = {};
  try {
    evidence = JSON.parse(loop.evidenceJson ?? "{}");
  } catch {
    evidence = {};
  }
  const fs = evidence.formSession;
  const next = fs
    ? {
        ...fs,
        phase: fs.phase === "confirmed_closed" ? fs.phase : ("portal_launched" as const),
        launchedAt: new Date().toISOString(),
        staged: plan.staged,
      }
    : undefined;
  const updated = await prisma.loop.update({
    where: { id: loop.id },
    data: {
      status: "proposed",
      evidenceJson: JSON.stringify(next ? { ...evidence, formSession: next } : evidence),
    },
  });
  await prisma.osAuditEvent.create({
    data: {
      userId,
      loopId,
      action: "portal_launch",
      detailJson: JSON.stringify({ staged: plan.staged, host: new URL(plan.url).hostname }),
    },
  });
  return serializeLoop(updated);
}

/** Manual fallback: "I finished this". Same closed state as a real confirmation. */
export async function markPortalDone(userId: string, loopId: string) {
  const loop = await prisma.loop.findFirst({ where: { id: loopId, userId } });
  if (!loop || loop.source !== "portal_watch") return null;
  let evidence: Record<string, unknown> & { formSession?: FormSessionEvidence } = {};
  try {
    evidence = JSON.parse(loop.evidenceJson ?? "{}");
  } catch {
    evidence = {};
  }
  const fs = evidence.formSession;
  const now = new Date().toISOString();
  const updated = await prisma.loop.update({
    where: { id: loop.id },
    data: {
      status: "done",
      band: "quiet",
      evidenceJson: JSON.stringify({
        ...evidence,
        ...(fs
          ? {
              formSession: {
                ...fs,
                phase: "confirmed_closed",
                closure: { via: "manual", ref: null, label: "Marked done by you", at: now },
              },
            }
          : {}),
      }),
    },
  });
  await prisma.proposal.updateMany({
    where: { loopId: loop.id, status: { in: ["draft", "pending_approval", "approved"] } },
    data: { status: "cancelled" },
  });
  await prisma.osAuditEvent.create({
    data: { userId, loopId, action: "portal_confirmed", detailJson: JSON.stringify({ via: "manual" }) },
  });
  return serializeLoop(updated);
}
