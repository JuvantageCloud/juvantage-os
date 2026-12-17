import type { HandoffCandidate } from "../lib/handoffAssist";

type Props = {
  query: string;
  candidates: HandoffCandidate[];
  busy?: boolean;
  onPick: (c: HandoffCandidate) => void;
  onCancel: () => void;
};

export function HandoffRecipientPicker({
  query,
  candidates,
  busy,
  onPick,
  onCancel,
}: Props) {
  return (
    <div className="handoff-pick-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="handoff-pick-dialog"
        role="dialog"
        aria-labelledby="handoff-pick-title"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onCancel()}
      >
        <h2 id="handoff-pick-title" className="type-title">
          Which contact?
        </h2>
        <p className="type-body handoff-pick-copy">
          “{query}” matched more than one person in Contacts. Pick who should get this Messages handoff.
        </p>
        <ul className="handoff-pick-list">
          {candidates.map((c) => (
            <li key={`${c.displayName}-${c.phoneE164}`}>
              <button
                type="button"
                className="handoff-pick-row"
                disabled={busy}
                onClick={() => onPick(c)}
              >
                <span className="handoff-pick-name">{c.displayName}</span>
                <span className="handoff-pick-phone">{c.phoneE164}</span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="btn ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </button>
      </div>
    </div>
  );
}