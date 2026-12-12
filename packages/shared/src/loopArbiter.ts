import type { Loop, LoopWithProposal } from "./os.js";

/** Structured capture metadata from Local Event Arbiter (host → brain). */
export type LoopArbiterEvidence = {
  captureApp?: string;
  captureLine?: string;
  headline?: string;
  summary?: string;
  channel?: string;
  recipient?: string;
  /** Resolved address-book style name when alias table has one */
  contactLabel?: string;
  entityKey?: string;
  actionType?: string;
  hypothesis?: string;
  captureBundleKey?: string;
  windowTitle?: string;
  handoffPhase?: "proposed" | "staged_handoff" | "verified";
  confidence?: number;
  verifiedVia?: string;
  verifiedAt?: string;
  stagedAt?: string;
};

export type LoopArbiterUiPhase =
  | "notes_capture"
  | "staged_handoff"
  | "verified"
  | null;

export function readLoopArbiter(evidence: unknown): LoopArbiterEvidence | null {
  if (!evidence || typeof evidence !== "object") return null;
  const arb = (evidence as { arbiter?: unknown }).arbiter;
  if (!arb || typeof arb !== "object") return null;
  return arb as LoopArbiterEvidence;
}

export function loopHasArbiter(loop: Pick<Loop, "evidence" | "status">): boolean {
  return readLoopArbiter(loop.evidence) != null;
}

export function loopArbiterUiPhase(
  loop: Pick<LoopWithProposal, "evidence" | "status" | "proposal">,
): LoopArbiterUiPhase {
  const arb = readLoopArbiter(loop.evidence);
  if (!arb) return null;
  if (loop.status === "done") return "verified";
  if (arb.handoffPhase === "staged_handoff") return "staged_handoff";
  if (loop.proposal?.status === "executed" && loop.proposal.kind === "handoff_assist") {
    return "staged_handoff";
  }
  return "notes_capture";
}

/** Close-surface primary button before staged_handoff (Phase 1 arbiter). */
export function loopHandoffApproveLabel(
  loop: Pick<LoopWithProposal, "evidence" | "status" | "proposal">,
): string | null {
  if (!loopHasArbiter(loop)) return null;
  const arb = readLoopArbiter(loop.evidence);
  if (arb?.actionType === "reminder_task") return "Approve task";
  const ch = arb?.channel?.toLowerCase();
  if (ch === "mail" || ch === "gmail") return "Handoff to Mail";
  if (arb?.channel === "Messages" || arb?.actionType === "send_message") return "Handoff to Messages";
  return "Handoff to Messages";
}

export function loopArbiterPill(
  phase: LoopArbiterUiPhase,
): { label: string; tone: "capture" | "staged" | "verified" } | null {
  if (!phase) return null;
  if (phase === "notes_capture") return { label: "Notes capture", tone: "capture" };
  if (phase === "staged_handoff") return { label: "Staged handoff", tone: "staged" };
  return { label: "Verified", tone: "verified" };
}

export function loopArbiterTraceLine(loop: Pick<Loop, "evidence">): string | null {
  const arb = readLoopArbiter(loop.evidence);
  if (!arb?.captureLine) return null;
  const app = arb.captureApp ?? "Notes";
  return `Detected from ${app}: '${arb.captureLine.slice(0, 64)}'`;
}

/** After Notes pull, focus the loop we most likely just created/updated. */
export function newestOpenArbiterLoopId(
  loops: Array<Pick<Loop, "id" | "source" | "status" | "updatedAt">>,
): string | null {
  let best: { id: string; t: number } | null = null;
  for (const l of loops) {
    if (l.source !== "arbiter") continue;
    if (l.status === "done" || l.status === "dismissed") continue;
    const t = Date.parse(l.updatedAt);
    if (!Number.isFinite(t)) continue;
    if (!best || t > best.t) best = { id: l.id, t };
  }
  return best?.id ?? null;
}

/** Spec U6 — verified card shows how close was proven. */
export function loopArbiterVerifyLine(
  loop: Pick<LoopWithProposal, "evidence" | "status" | "proposal">,
): string | null {
  if (loopArbiterUiPhase(loop) !== "verified") return null;
  const arb = readLoopArbiter(loop.evidence);
  const via = arb?.verifiedVia?.replace(/_/g, " ") ?? "manual";
  if (arb?.verifiedAt) {
    const t = new Date(arb.verifiedAt);
    const stamp = Number.isNaN(t.getTime())
      ? arb.verifiedAt
      : t.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    return `Verified (${via}) · ${stamp}`;
  }
  return `Verified (${via})`;
}