import { loopArbiterUiPhase, readLoopArbiter } from "@juvantage/shared";
import type { LoopWithProposal, Proposal } from "@juvantage/shared";

type Props = {
  loop: LoopWithProposal;
  proposal: Proposal | null;
  recipient: string;
  body: string;
  onRecipientChange: (v: string) => void;
  onBodyChange: (v: string) => void;
  disabled?: boolean;
};

export function MessagesComposeSurface({
  loop,
  proposal,
  recipient,
  body,
  onRecipientChange,
  onBodyChange,
  disabled,
}: Props) {
  const arb = readLoopArbiter(loop.evidence);
  const phase = loopArbiterUiPhase(loop);
  const capture = arb?.captureLine?.trim();
  const to = recipient.trim() || arb?.recipient?.trim() || "";

  return (
    <div className="modality-surface modality-surface--messages">
      <header className="modality-surface-head">
        <span className="modality-badge">Messages</span>
        <span className="modality-surface-title">
          {phase === "staged_handoff" ? "Staged — finish in Messages" : "Editable draft"}
        </span>
      </header>
      {phase === "staged_handoff" ? (
        <p className="modality-staged-hint" role="status">
          Jos opened Messages with this text. Send there, then use <strong>Mark as sent</strong>.
        </p>
      ) : null}
      {capture ? (
        <p className="modality-capture-snippet type-body">
          From {arb?.captureApp ?? "Notes"}: “{capture.slice(0, 120)}
          {capture.length > 120 ? "…" : ""}”
        </p>
      ) : null}
      <label className="modality-field">
        <span>To</span>
        <input
          type="text"
          value={to}
          onChange={(e) => onRecipientChange(e.target.value)}
          disabled={disabled || !proposal}
          placeholder="Contact name"
          aria-label="Recipient"
        />
        {arb?.contactLabel && arb.contactLabel !== to ? (
          <span className="modality-field-hint">Contacts alias: {arb.contactLabel}</span>
        ) : null}
      </label>
      <label className="modality-field modality-field--grow">
        <span>Message</span>
        <textarea
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          disabled={disabled || !proposal}
          aria-label="Message body"
          rows={12}
        />
      </label>
      {arb?.hypothesis ? (
        <p className="modality-foot modality-foot--muted">{arb.hypothesis}</p>
      ) : proposal?.rationale ? (
        <footer className="modality-foot">{proposal.rationale}</footer>
      ) : null}
    </div>
  );
}