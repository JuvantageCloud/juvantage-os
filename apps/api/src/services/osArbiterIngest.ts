import { createHash } from "node:crypto";
import {
  classifyIntentSurface,
  imperativeLineKey,
  parseBestImperativeLine,
  passesArbiterHeuristicGate,
  type ImperativeParseOk,
  type IntentExtract,
  applyRecipientResolution,
  arbiterCaptureBundleKey,
  companionReminderFromCapture,
} from "@juvantage/shared";
import { prisma } from "../db/client.js";
import { serializeLoop } from "./osLoops.js";
import { serializeProposal } from "./osClose.js";
import { HANDOFF_ASSIST_KIND, handoffAssistDraft } from "./osHandoffAssist.js";
import { llmExtractIntent } from "./llmIntentExtract.js";
import { bufferArbiterCapture } from "./arbiterContextBuffer.js";

export const ARBITER_SOURCE = "arbiter";

function sourceRefForLine(lineKey: string): string {
  const h = createHash("sha256").update(lineKey).digest("hex").slice(0, 24);
  return `line-${h}`;
}

function sourceRefForIntent(intent: IntentExtract, captureLine: string): string {
  const key = `${intent.action_type}|${intent.title}|${captureLine.slice(0, 120)}`;
  const h = createHash("sha256").update(key).digest("hex").slice(0, 24);
  return `intent-${h}`;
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
  const rules = parseBestImperativeLine(input.activeLine);
  if (rules.ok) {
    const bundleKey = arbiterCaptureBundleKey(input.activeLine);
    const primary = await upsertImperativeArbiterLoop(
      userId,
      rules,
      { ...input, activeLine: input.activeLine },
      bundleKey,
    );
    const companion = companionReminderFromCapture(input.activeLine);
    if (companion && primary.surfaced) {
      await upsertCompanionTaskLoop(userId, companion, input, bundleKey);
    }
    return primary;
  }

  const gate = passesArbiterHeuristicGate(input.activeLine);
  if (!gate.ok) {
    return { surfaced: false as const, reason: gate.reason };
  }

  const intent = await llmExtractIntent(userId, {
    text: input.activeLine,
    app: input.app,
    windowTitle: input.windowTitle,
    rulesReason: rules.reason,
  });

  if (intent) {
    const surface = classifyIntentSurface(intent);
    if (surface === "handoff") {
      return upsertIntentHandoffLoop(userId, intent, input);
    }
    if (surface === "task") {
      return upsertIntentTaskLoop(userId, intent, input);
    }
  }

  await bufferArbiterCapture(userId, {
    app: input.app,
    text: input.activeLine,
    windowTitle: input.windowTitle,
    category: intent?.category ?? intent?.action_type ?? rules.reason,
  });

  return {
    surfaced: false as const,
    reason: intent ? `intent_${intent.action_type}` : rules.reason,
    buffered: true as const,
  };
}

async function upsertImperativeArbiterLoop(
  userId: string,
  parsed: ImperativeParseOk,
  input: { app: string; bundleId?: string | null; windowTitle?: string | null; activeLine?: string },
  captureBundleKey: string,
) {
  const lineKey = imperativeLineKey(parsed.captureLine);
  const sourceRef = sourceRefForLine(lineKey);
  const evidence = buildArbiterEvidence(parsed, input, captureBundleKey);
  const title = `${parsed.headline} — ${parsed.summary}`.slice(0, 200);
  return upsertArbiterLoop(userId, {
    sourceRef,
    title,
    summary: parsed.summary,
    confidence: parsed.confidence,
    evidence,
    kind: parsed.channel === "Mail" ? "reply_owed" : "ask",
    objectType: parsed.channel === "Mail" ? "mail" : "chat",
    proposalMode: "handoff",
  });
}

async function upsertIntentHandoffLoop(
  userId: string,
  intent: IntentExtract,
  input: { app: string; bundleId?: string | null; windowTitle?: string | null; activeLine: string },
) {
  const recipient = intent.entities!.recipient!.trim();
  const channel = intent.action_type === "send_email" ? "Mail" : "Messages";
  const captureLine = input.activeLine.trim().slice(0, 600);
  const evidence = {
    arbiter: applyRecipientResolution({
      captureApp: input.app,
      captureLine,
      headline: intent.title.slice(0, 120),
      summary: intent.draft_payload?.slice(0, 200) ?? intent.hypothesis?.slice(0, 200) ?? intent.title,
      channel,
      recipient,
      actionType: intent.action_type,
      hypothesis: intent.hypothesis,
      handoffPhase: "proposed" as const,
      confidence: intent.confidence,
      bundleId: input.bundleId ?? undefined,
      windowTitle: input.windowTitle ?? undefined,
    }),
  };
  const sourceRef = sourceRefForIntent(intent, captureLine);
  return upsertArbiterLoop(userId, {
    sourceRef,
    title: intent.title.slice(0, 200),
    summary: evidence.arbiter.summary ?? null,
    confidence: intent.confidence,
    evidence,
    kind: channel === "Mail" ? "reply_owed" : "ask",
    objectType: channel === "Mail" ? "mail" : "chat",
    proposalMode: "handoff",
  });
}

async function upsertIntentTaskLoop(
  userId: string,
  intent: IntentExtract,
  input: { app: string; bundleId?: string | null; windowTitle?: string | null; activeLine: string },
) {
  const captureLine = input.activeLine.trim().slice(0, 600);
  const body = intent.draft_payload ?? captureLine.slice(0, 500);
  const evidence = {
    arbiter: {
      captureApp: input.app,
      captureLine,
      headline: intent.title.slice(0, 120),
      summary: body.slice(0, 200),
      channel: "Task",
      actionType: "reminder_task",
      hypothesis: intent.hypothesis,
      handoffPhase: "proposed" as const,
      confidence: intent.confidence,
      bundleId: input.bundleId ?? undefined,
      windowTitle: input.windowTitle ?? undefined,
    },
  };
  const sourceRef = sourceRefForIntent(intent, captureLine);
  return upsertArbiterLoop(userId, {
    sourceRef,
    title: intent.title.slice(0, 200),
    summary: body.slice(0, 200),
    confidence: intent.confidence,
    evidence,
    kind: "ask",
    objectType: "task",
    proposalMode: "note",
    rationale:
      intent.hypothesis ??
      "Task reminder — approve to keep on your list or close when done. Nothing sends automatically.",
  });
}

async function upsertArbiterLoop(
  userId: string,
  row: {
    sourceRef: string;
    title: string;
    summary: string | null;
    confidence: number;
    evidence: Record<string, unknown>;
    kind: string;
    objectType: string;
    proposalMode: "handoff" | "note";
    rationale?: string;
  },
) {
  const existing = await prisma.loop.findFirst({
    where: { userId, source: ARBITER_SOURCE, sourceRef: row.sourceRef },
    include: { proposals: { orderBy: { createdAt: "desc" }, take: 1 } },
  });

  if (existing) {
    const reopen = existing.status === "done" || existing.status === "dismissed";
    const updated = await prisma.loop.update({
      where: { id: existing.id },
      data: {
        title: row.title,
        summary: row.summary,
        band: bandForConfidence(row.confidence),
        evidenceJson: JSON.stringify(row.evidence),
        updatedAt: new Date(),
        ...(reopen ? { status: "proposed" as const } : {}),
      },
    });
    if (row.proposalMode === "handoff") {
      await ensureHandoffProposal(userId, updated.id, updated);
    } else {
      await ensureNoteProposal(userId, updated.id, updated, row.rationale ?? "");
    }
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
      kind: row.kind,
      band: bandForConfidence(row.confidence),
      status: "proposed",
      title: row.title,
      summary: row.summary,
      source: ARBITER_SOURCE,
      sourceRef: row.sourceRef,
      objectType: row.objectType,
      routerConf: row.confidence,
      evidenceJson: JSON.stringify(row.evidence),
    },
  });
  if (row.proposalMode === "handoff") {
    await ensureHandoffProposal(userId, loop.id, loop);
  } else {
    await ensureNoteProposal(userId, loop.id, loop, row.rationale ?? "");
  }
  const withProp = await prisma.loop.findUniqueOrThrow({ where: { id: loop.id } });
  return { surfaced: true as const, fresh: true as const, loop: serializeLoop(withProp) };
}

function bandForConfidence(confidence: number): string {
  if (confidence >= 0.9) return "critical";
  if (confidence >= 0.8) return "high";
  return "normal";
}

async function upsertCompanionTaskLoop(
  userId: string,
  companion: { title: string; body: string; hypothesis: string },
  input: { app: string; bundleId?: string | null; windowTitle?: string | null; activeLine: string },
  captureBundleKey: string,
) {
  const sourceRef = `bundle-${captureBundleKey.slice(4, 16)}-task`;
  const captureLine = input.activeLine.trim().slice(0, 600);
  const evidence = {
    arbiter: {
      captureApp: input.app,
      captureLine,
      headline: companion.title.slice(0, 120),
      summary: companion.body.slice(0, 200),
      channel: "Task",
      actionType: "reminder_task",
      hypothesis: companion.hypothesis,
      captureBundleKey,
      handoffPhase: "proposed" as const,
      confidence: 0.78,
      bundleId: input.bundleId ?? undefined,
      windowTitle: input.windowTitle ?? undefined,
    },
  };
  return upsertArbiterLoop(userId, {
    sourceRef,
    title: companion.title.slice(0, 200),
    summary: companion.body.slice(0, 200),
    confidence: 0.78,
    evidence,
    kind: "ask",
    objectType: "task",
    proposalMode: "note",
    rationale: companion.hypothesis,
  });
}

function buildArbiterEvidence(
  parsed: ImperativeParseOk,
  input: { app: string; bundleId?: string | null; windowTitle?: string | null; activeLine?: string },
  captureBundleKey: string,
) {
  const captureLine =
    input.activeLine?.trim().slice(0, 600) ?? parsed.captureLine;
  const arbiter = applyRecipientResolution({
    captureApp: input.app,
    captureLine,
    headline: parsed.headline,
    summary: parsed.summary,
    channel: parsed.channel,
    recipient: parsed.recipient,
    actionType: parsed.channel === "Mail" ? "send_email" : "send_message",
    captureBundleKey,
    handoffPhase: "proposed" as const,
    confidence: parsed.confidence,
    bundleId: input.bundleId ?? undefined,
    windowTitle: input.windowTitle ?? undefined,
  });
  return { arbiter };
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

async function ensureNoteProposal(
  userId: string,
  loopId: string,
  loop: { title: string; summary: string | null },
  rationale: string,
) {
  const pending = await prisma.proposal.findFirst({
    where: { userId, loopId, status: { in: ["draft", "pending_approval"] } },
  });
  const body = loop.summary ?? loop.title;
  if (pending) {
    await prisma.proposal.update({
      where: { id: pending.id },
      data: {
        kind: "note",
        title: loop.title.slice(0, 200),
        body,
        rationale,
      },
    });
    return;
  }
  await prisma.proposal.create({
    data: {
      loopId,
      userId,
      kind: "note",
      status: "pending_approval",
      title: loop.title.slice(0, 200),
      body,
      rationale,
    },
  });
}