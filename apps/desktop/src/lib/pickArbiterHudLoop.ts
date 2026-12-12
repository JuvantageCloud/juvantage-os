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
    if (phase === "notes_capture" || phase === "staged_handoff") {
      return { loop, phase };
    }
  }
  return null;
}