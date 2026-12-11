import type { LoopWithProposal } from "@juvantage/shared";
import {
  loopArbiterUiPhase,
  readLoopArbiter,
  type LoopArbiterUiPhase,
} from "@juvantage/shared";

type Props = {
  loop: LoopWithProposal;
  phase: LoopArbiterUiPhase;
  busy?: boolean;
  onPrimary: () => void;
  onDismiss: () => void;
  onMarkSent?: () => void;
};

const STEPS: { id: LoopArbiterUiPhase; label: string }[] = [
  { id: "notes_capture", label: "Captured" },
  { id: "notes_capture", label: "Proposed" },
  { id: "staged_handoff", label: "Staged handoff" },
];

export function ArbiterHud({ loop, phase, busy, onPrimary, onDismiss, onMarkSent }: Props) {
  const arb = readLoopArbiter(loop.evidence);
  if (!arb || !phase) return null;

  const headline = arb.headline ?? loop.title;
  const staged = phase === "staged_handoff";
  const taskReminder = arb.actionType === "reminder_task";
  const stepIndex = staged ? 2 : 1;

  return (
    <div
      className="arbiter-hud"
      role="dialog"
      aria-label="Proposed handoff"
      aria-live="polite"
    >
      <header className="arbiter-hud-head">
        <span className="arbiter-hud-brand">
          <span className="live-pulse" aria-hidden />
          Jos
        </span>
        <span className="arbiter-hud-shortcut">⌘↩</span>
      </header>

      <p className="arbiter-hud-kicker">Proposed action</p>
      <p className="arbiter-hud-source">
        {arb.captureApp ?? "Notes"} · just now
      </p>

      <h3 className="arbiter-hud-title">{headline}</h3>
      {arb.hypothesis ? (
        <p className="arbiter-hud-summary">{arb.hypothesis}</p>
      ) : arb.summary ? (
        <p className="arbiter-hud-summary">{arb.summary}</p>
      ) : null}

      {arb.captureLine ? (
        <div className="arbiter-hud-chip" title={arb.captureLine}>
          {arb.captureLine}
        </div>
      ) : null}

      {arb.recipient ? (
        <p className="arbiter-hud-entity">
          {arb.recipient} · {arb.channel ?? "Messages"}
        </p>
      ) : null}

      <div className="arbiter-hud-stepper" aria-hidden>
        {STEPS.map((s, i) => (
          <span
            key={`${s.label}-${i}`}
            className={`arbiter-hud-step${i <= stepIndex ? " on" : ""}${i === stepIndex ? " current" : ""}`}
          >
            {s.label}
          </span>
        ))}
      </div>

      {staged ? (
        <>
          <p className="arbiter-hud-wait">Opened in Messages — finish sending in the app.</p>
          <button
            type="button"
            className="btn primary arbiter-hud-cta"
            disabled={busy}
            onClick={() => onMarkSent?.()}
          >
            Mark as sent
          </button>
          <button type="button" className="btn ghost arbiter-hud-secondary" onClick={onDismiss}>
            Dismiss
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            className="btn primary arbiter-hud-cta"
            disabled={busy}
            onClick={onPrimary}
          >
            {taskReminder
              ? "Approve task"
              : arb.channel?.toLowerCase() === "mail"
                ? "Handoff to Mail"
                : "Handoff to Messages"}
          </button>
          <button type="button" className="btn ghost arbiter-hud-secondary" onClick={onDismiss}>
            Dismiss
          </button>
        </>
      )}

      <p className="arbiter-hud-foot">Local Event Arbiter · 1.5s debounce · {staged ? "waiting on send" : "ready"}</p>
    </div>
  );
}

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