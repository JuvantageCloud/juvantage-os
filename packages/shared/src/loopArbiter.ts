import type { Loop, LoopWithProposal } from "./os.js";

/** Structured capture metadata from Local Event Arbiter (host → brain). */
export type LoopArbiterEvidence = {
  captureApp?: string;
  captureLine?: string;
  headline?: string;
  summary?: string;
  channel?: string;
  recipient?: string;
  handoffPhase?: "proposed" | "staged_handoff" | "verified";
  confidence?: number;
  verifiedVia?: string;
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
  return `Detected from ${app}: '${arb.captureLine}'`;
}