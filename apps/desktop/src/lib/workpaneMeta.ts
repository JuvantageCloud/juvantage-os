import {
  parseMailEvidence,
  readLoopArbiter,
  resolveModalityId,
  type LoopWithProposal,
  type Proposal,
} from "@juvantage/shared";
import type { SmartWorkpaneKind } from "../components/SmartWorkpane";

export function workpaneDocumentTitle(
  loop: LoopWithProposal,
  proposal: Proposal | null,
  draftTitle: string,
): string {
  if (proposal?.title?.trim()) return proposal.title.trim();
  if (draftTitle.trim()) return draftTitle.trim();
  return loop.title?.trim() || "Close step";
}

export function smartWorkpaneKind(
  loop: LoopWithProposal,
  proposal: Proposal | null,
  bodyIsDiff: boolean,
): SmartWorkpaneKind {
  const arb = readLoopArbiter(loop.evidence);
  const modality = resolveModalityId(loop.objectType, proposal?.kind, arb?.channel);
  const objectType = String(loop.objectType ?? "");

  if (modality === "mail_compose") return "Mail";
  if (modality === "messages_compose") return "Messages";
  if (objectType === "pdf" || loopChannelHintsPdf(loop)) return "PDF";
  if (
    objectType === "code_task" ||
    (loop.source === "voice" && (loop.evidence as { intent?: string } | null)?.intent === "code") ||
    bodyIsDiff
  ) {
    return "Code";
  }
  if (loop.source === "clip" || objectType === "clip") return "Clip";
  if (modality === "event_compose") return "Calendar";
  if (
    objectType === "task" ||
    arb?.actionType === "reminder_task" ||
    arb?.channel === "Task"
  ) {
    return "Task";
  }
  return "Note";
}

export function smartWorkpanePreviewExtra(
  loop: LoopWithProposal,
  kind: SmartWorkpaneKind,
): Record<string, string> | undefined {
  if (kind !== "Mail") return undefined;
  const mail = parseMailEvidence(loop.evidence);
  const to = mail?.fromAddr ?? "";
  return to ? { To: to } : undefined;
}

function loopChannelHintsPdf(loop: LoopWithProposal): boolean {
  const ev = loop.evidence as { url?: string; app?: string } | null;
  const u = (ev?.url ?? "").toLowerCase();
  const app = (ev?.app ?? "").toLowerCase();
  return u.includes(".pdf") || /pdf|preview/.test(app);
}