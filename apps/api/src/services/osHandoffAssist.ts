/**
 * Imperative handoff (Messages / Mail): approve stages the target app;
 * loop stays open until sentinel or manual "Mark sent".
 */
import { prisma } from "../db/client.js";
import { serializeLoop } from "./osLoops.js";
import { readLoopArbiter, type LoopArbiterEvidence } from "@juvantage/shared";

export const HANDOFF_ASSIST_KIND = "handoff_assist";

type HandoffLoopRow = {
  id: string;
  title: string;
  summary: string | null;
  evidenceJson: string | null;
};

function arbiterOf(evidenceJson: string | null): LoopArbiterEvidence | null {
  try {
    return readLoopArbiter(JSON.parse(evidenceJson ?? "{}"));
  } catch {
    return null;
  }
}

export function handoffAssistDraft(loop: HandoffLoopRow): {
  title: string;
  body: string;
  rationale: string;
} {
  const arb = arbiterOf(loop.evidenceJson);
  const headline = arb?.headline ?? loop.title;
  return {
    title: headline.slice(0, 200),
    body:
      arb?.summary && loop.summary
        ? `${loop.summary}\n\nDraft:\nHey ${arb.recipient ?? "there"}, ${arb.summary}`
        : (loop.summary ?? loop.title),
    rationale: "Handoff assist — opens Messages or Mail with your draft. Jos verifies after send.",
  };
}

export type HandoffAssistPlan = {
  channel: "messages" | "mail";
  url: string;
  draftBody: string;
  recipient: string | null;
};

export function buildHandoffAssistPlan(loop: HandoffLoopRow): HandoffAssistPlan | null {
  const arb = arbiterOf(loop.evidenceJson);
  if (!arb) return null;
  const channel =
    arb.channel?.toLowerCase() === "mail" || arb.channel?.toLowerCase() === "gmail"
      ? "mail"
      : "messages";
  const draft =
    loop.summary ??
    (arb.recipient ? `Hey ${arb.recipient}, ${arb.summary ?? ""}`.trim() : arb.summary ?? loop.title);
  const encoded = encodeURIComponent(draft.slice(0, 1800));
  const url =
    channel === "mail"
      ? `mailto:?subject=${encodeURIComponent(loop.title.slice(0, 120))}&body=${encoded}`
      : `sms:&body=${encoded}`;
  return {
    channel,
    url,
    draftBody: draft,
    recipient: arb.recipient ?? null,
  };
}

export async function markHandoffStaged(userId: string, loopId: string, plan: HandoffAssistPlan) {
  const loop = await prisma.loop.findFirstOrThrow({ where: { id: loopId, userId } });
  let evidence: Record<string, unknown> = {};
  try {
    evidence = JSON.parse(loop.evidenceJson ?? "{}");
  } catch {
    evidence = {};
  }
  const arb = (evidence.arbiter ?? {}) as LoopArbiterEvidence;
  const now = new Date().toISOString();
  const updated = await prisma.loop.update({
    where: { id: loop.id },
    data: {
      status: "proposed",
      evidenceJson: JSON.stringify({
        ...evidence,
        arbiter: {
          ...arb,
          handoffPhase: "staged_handoff",
          stagedAt: now,
          channel: plan.channel,
        },
      }),
    },
  });
  await prisma.osAuditEvent.create({
    data: {
      userId,
      loopId,
      action: "handoff_staged",
      detailJson: JSON.stringify({ channel: plan.channel, recipient: plan.recipient }),
    },
  });
  return serializeLoop(updated);
}

export async function markHandoffDone(userId: string, loopId: string) {
  const loop = await prisma.loop.findFirst({ where: { id: loopId, userId } });
  if (!loop) return null;
  const arb = arbiterOf(loop.evidenceJson);
  if (!arb) return null;
  const phase = arb.handoffPhase;
  const open =
    phase === "staged_handoff" || loop.status === "proposed" || loop.status === "approved";
  if (!open && loop.status !== "executing") return null;

  let evidence: Record<string, unknown> = {};
  try {
    evidence = JSON.parse(loop.evidenceJson ?? "{}");
  } catch {
    evidence = {};
  }
  const now = new Date().toISOString();
  const updated = await prisma.loop.update({
    where: { id: loop.id },
    data: {
      status: "done",
      band: "quiet",
      evidenceJson: JSON.stringify({
        ...evidence,
        arbiter: {
          ...(evidence.arbiter as object),
          handoffPhase: "verified",
          verifiedVia: "manual",
          verifiedAt: now,
        },
      }),
    },
  });
  await prisma.osAuditEvent.create({
    data: {
      userId,
      loopId,
      action: "handoff_verified",
      detailJson: JSON.stringify({ via: "manual" }),
    },
  });
  return serializeLoop(updated);
}