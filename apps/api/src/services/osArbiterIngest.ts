import { createHash } from "node:crypto";
import {
  imperativeLineKey,
  parseBestImperativeLine,
  type ImperativeParseOk,
} from "@juvantage/shared";
import { prisma } from "../db/client.js";
import { serializeLoop } from "./osLoops.js";
import { serializeProposal } from "./osClose.js";
import { HANDOFF_ASSIST_KIND, handoffAssistDraft } from "./osHandoffAssist.js";

export const ARBITER_SOURCE = "arbiter";

function sourceRefForLine(lineKey: string): string {
  const h = createHash("sha256").update(lineKey).digest("hex").slice(0, 24);
  return `line-${h}`;
}

export async function ingestArbiterDelta(
  userId: string,
  input: {
    bundleId?: string | null;
    app: string;
    activeLine: string;
    windowTitle?: string | null;
    recordedAt?: string;
  },
) {
  const parsed = parseBestImperativeLine(input.activeLine);
  if (!parsed.ok) {
    return { surfaced: false as const, reason: parsed.reason };
  }

  const lineKey = imperativeLineKey(parsed.captureLine);
  const sourceRef = sourceRefForLine(lineKey);

  const evidence = buildArbiterEvidence(parsed, input);
  const title = `${parsed.headline} — ${parsed.summary}`.slice(0, 200);

  const existing = await prisma.loop.findFirst({
    where: {
      userId,
      source: ARBITER_SOURCE,
      sourceRef,
    },
    include: { proposals: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (existing) {
    const reopen =
      existing.status === "done" || existing.status === "dismissed";
    const updated = await prisma.loop.update({
      where: { id: existing.id },
      data: {
        title,
        summary: parsed.summary,
        band: bandForConfidence(parsed.confidence),
        evidenceJson: JSON.stringify(evidence),
        updatedAt: new Date(),
        ...(reopen ? { status: "proposed" as const } : {}),
      },
    });
    await ensureHandoffProposal(userId, updated.id, updated);
    return {
      surfaced: true as const,
      fresh: reopen,
      loop: serializeLoop(
        await prisma.loop.findUniqueOrThrow({ where: { id: updated.id } }),
      ),
    };
  }

  const loop = await prisma.loop.create({
    data: {
      userId,
      kind: parsed.channel === "Mail" ? "reply_owed" : "ask",
      band: bandForConfidence(parsed.confidence),
      status: "proposed",
      title,
      summary: parsed.summary,
      source: ARBITER_SOURCE,
      sourceRef,
      objectType: parsed.channel === "Mail" ? "mail" : "chat",
      routerConf: parsed.confidence,
      evidenceJson: JSON.stringify(evidence),
    },
  });
  await ensureHandoffProposal(userId, loop.id, loop);
  const withProp = await prisma.loop.findUniqueOrThrow({ where: { id: loop.id } });
  return {
    surfaced: true as const,
    fresh: true as const,
    loop: serializeLoop(withProp),
  };
}

function bandForConfidence(confidence: number): string {
  if (confidence >= 0.9) return "critical";
  if (confidence >= 0.8) return "high";
  return "normal";
}

function buildArbiterEvidence(
  parsed: ImperativeParseOk,
  input: { app: string; bundleId?: string | null; windowTitle?: string | null },
) {
  return {
    arbiter: {
      captureApp: input.app,
      captureLine: parsed.captureLine,
      headline: parsed.headline,
      summary: parsed.summary,
      channel: parsed.channel,
      recipient: parsed.recipient,
      handoffPhase: "proposed" as const,
      confidence: parsed.confidence,
      bundleId: input.bundleId ?? undefined,
      windowTitle: input.windowTitle ?? undefined,
    },
  };
}

async function ensureHandoffProposal(
  userId: string,
  loopId: string,
  loop: { title: string; summary: string | null; evidenceJson: string | null },
) {
  const pending = await prisma.proposal.findFirst({
    where: {
      userId,
      loopId,
      status: { in: ["draft", "pending_approval"] },
    },
  });
  const draft = handoffAssistDraft({ id: loopId, ...loop });
  if (pending) {
    await prisma.proposal.update({
      where: { id: pending.id },
      data: {
        kind: HANDOFF_ASSIST_KIND,
        title: draft.title,
        body: draft.body,
        rationale: draft.rationale,
      },
    });
    return serializeProposal(
      await prisma.proposal.findUniqueOrThrow({ where: { id: pending.id } }),
    );
  }
  const proposal = await prisma.proposal.create({
    data: {
      loopId,
      userId,
      kind: HANDOFF_ASSIST_KIND,
      status: "pending_approval",
      title: draft.title,
      body: draft.body,
      rationale: draft.rationale,
    },
  });
  return serializeProposal(proposal);
}