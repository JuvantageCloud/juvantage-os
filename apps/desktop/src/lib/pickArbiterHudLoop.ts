import {
  loopArbiterUiPhase,
  type LoopArbiterUiPhase,
  type LoopWithProposal,
} from "@juvantage/shared";

export function pickArbiterHudLoop(
  loops: LoopWithProposal[],
  hiddenIds: Set<string>,
): { loop: LoopWithProposal; phase: LoopArbiterUiPhase } | null {
  for (const loop of loops) {
    if (hiddenIds.has(loop.id)) continue;
    const phase = loopArbiterUiPhase(loop);
    // Staged handoffs live in the Work close surface only — avoid triple HUD/banner/toast.
    if (phase === "notes_capture") {
      return { loop, phase };
    }
  }
  return null;
}