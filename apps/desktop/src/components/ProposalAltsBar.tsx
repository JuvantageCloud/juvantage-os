import type { LoopWithProposal } from "@juvantage/shared";
import { loopCardTitle } from "../lib/loopDisplay";

type Props = {
  alternates: LoopWithProposal[];
  onSelect: (loop: LoopWithProposal) => void;
};

export function ProposalAltsBar({ alternates, onSelect }: Props) {
  if (alternates.length === 0) return null;
  return (
    <p className="proposal-alts type-body">
      <span className="proposal-alts-label">Also from this note:</span>{" "}
      {alternates.map((loop, i) => (
        <span key={loop.id}>
          {i > 0 ? " · " : null}
          <button type="button" className="linkish" onClick={() => onSelect(loop)}>
            {loopCardTitle(loop)}
          </button>
        </span>
      ))}
    </p>
  );
}