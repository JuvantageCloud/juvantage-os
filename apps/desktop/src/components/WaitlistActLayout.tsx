import type { LoopWithProposal, Proposal, PresenceHint } from "@juvantage/shared";
import { ModalityHost } from "./ModalityHost";
import {
  loopArbiterPill,
  loopArbiterTraceLine,
  loopArbiterVerifyLine,
  loopArbiterUiPhase,
  loopHasArbiter,
  loopMatchesPresence,
} from "@juvantage/shared";
import { ProposalAltsBar } from "./ProposalAltsBar";
import {
  loopCardTitle,
  loopChannelTag,
  loopStallMeta,
  mergedEarsFromEvidence,
  stepsFromProposalBody,
} from "../lib/loopDisplay";

export type ArbiterFilter = "all" | "proposed" | "staged" | "verified";

type Props = {
  loops: LoopWithProposal[];
  selected: LoopWithProposal | null;
  onSelect: (loop: LoopWithProposal) => void;
  proposal: Proposal | null;
  draftTitle: string;
  draftBody: string;
  onTitleChange: (v: string) => void;
  onBodyChange: (v: string) => void;
  busy: boolean;
  editorOpen: boolean;
  onToggleEditor: () => void;
  onDraft: () => void;
  onApprove: () => void;
  /** Overrides the primary button label (e.g. portal assist). */
  approveLabel?: string;
  onMarkDone?: () => void;
  onApproveLater?: () => void;
  onLinkGoogle?: () => void;
  onFindUnfinished?: () => void;
  presenceHint?: PresenceHint | null;
  earsStatus?: string;
  arbiterFilter?: ArbiterFilter;
  onArbiterFilter?: (f: ArbiterFilter) => void;
  stagedHandoffCount?: number;
  arbiterStatus?: string;
  arbiterAxTrusted?: boolean | null;
  arbiterTrustNote?: string;
  notesAutomationOk?: boolean | null;
  onOpenAccessibility?: () => void;
  onPullNotes?: () => void;
  bundleAlternates?: LoopWithProposal[];
  onExpandWorkpane?: () => void;
};

export function WaitlistActLayout({
  loops,
  selected,
  onSelect,
  proposal,
  draftTitle,
  draftBody,
  onTitleChange,
  onBodyChange,
  busy,
  editorOpen,
  onToggleEditor,
  onDraft,
  onApprove,
  approveLabel,
  onMarkDone,
  onApproveLater,
  onLinkGoogle,
  onFindUnfinished,
  presenceHint,
  earsStatus,
  arbiterFilter = "all",
  onArbiterFilter,
  stagedHandoffCount = 0,
  arbiterStatus,
  arbiterAxTrusted,
  arbiterTrustNote,
  notesAutomationOk,
  onOpenAccessibility,
  onPullNotes,
  bundleAlternates = [],
  onExpandWorkpane,
}: Props) {
  const bodyForUi = draftBody || proposal?.body || "";
  const steps = stepsFromProposalBody(bodyForUi);
  const hasDraft = Boolean(bodyForUi.trim());
  const mergedEars = selected ? mergedEarsFromEvidence(selected.evidence) : [];
  const showHost = Boolean(selected && (hasDraft || proposal) && editorOpen);

  return (
    <div className="waitlist-act waitlist-act--split" aria-labelledby="open-loops-heading">
      <aside className="waitlist-loops-col">
        <div className="context-rail context-rail--live type-body" aria-live="polite">
          <div className="context-rail-head">
            <span className="live-pulse" aria-hidden />
            <span className="context-rail-headline">Live context</span>
          </div>
          <div className="context-rail-row">
            <span className="type-label">Now</span>
            <span className="context-rail-value">
              {presenceHint?.app ?? "Idle"}
              {presenceHint?.title ? ` · ${presenceHint.title.slice(0, 52)}` : ""}
            </span>
          </div>
          <div className="context-rail-row">
            <span className="type-label">Ears</span>
            <span className="context-rail-value">{earsStatus ?? "Not linked"}</span>
          </div>
          <div className="context-rail-row context-rail-row--arbiter context-rail-row--stacked">
            <span className="type-label">Arbiter</span>
            <span
              className={`arbiter-status-pill${arbiterAxTrusted === true ? " arbiter-status-pill--on" : arbiterAxTrusted === false ? " arbiter-status-pill--off" : ""}`}
            >
              {arbiterStatus ?? "Checking…"}
            </span>
          </div>
          {arbiterTrustNote ? <p className="arbiter-trust-note">{arbiterTrustNote}</p> : null}
          {arbiterAxTrusted !== true && (onOpenAccessibility || onPullNotes) ? (
            <div className="arbiter-setup-callout arbiter-setup-callout--live">
              {notesAutomationOk ? (
                <p>
                  <strong>Good news:</strong> macOS allows Jos to talk to <strong>Notes</strong>. Skip the
                  Accessibility fight for now — open your note and hit <strong>Pull from Notes now</strong>.
                </p>
              ) : null}
              <p>
                <strong>Step 1 (Notes):</strong> Privacy → <strong>Automation</strong> → Jos → <strong>Notes</strong>{" "}
                ON (click Pull below once if Notes is missing).
              </p>
              <p>
                <strong>Step 2 (optional live watch):</strong> Xcode → JuvantageOSMac target →{" "}
                <strong>Signing &amp; Capabilities</strong> → pick your <strong>Development Team</strong>{" "}
                (project ships with no team — macOS often never grants AX until this is set). Then ⌘Q + Run.
              </p>
              <p>
                <strong>Step 3:</strong> Open your note in <strong>Notes</strong>, click{" "}
                <strong>Pull from Notes now</strong>. You should get a toast with “Loop proposed” or the real error.
              </p>
              {onOpenAccessibility ? (
                <button type="button" className="btn primary btn-compact" onClick={onOpenAccessibility}>
                  Open Accessibility settings
                </button>
              ) : null}
            </div>
          ) : null}
          {onPullNotes ? (
            <button type="button" className="btn btn-compact arbiter-pull-btn" onClick={onPullNotes}>
              Pull from Notes now (Step 3)
            </button>
          ) : null}
        </div>

        {stagedHandoffCount > 0 ? (
          <div className="arbiter-staged-banner" role="status">
            <p>
              Staged handoff — finish send in Messages or Mail, then mark sent.
            </p>
          </div>
        ) : null}

        {onArbiterFilter ? (
          <div className="arbiter-filter-chips" role="tablist" aria-label="Loop states">
            {(
              [
                ["all", "All"],
                ["proposed", "Proposed"],
                ["staged", "Staged"],
                ["verified", "Verified"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={arbiterFilter === id}
                className={`arbiter-chip${arbiterFilter === id ? " on" : ""}`}
                onClick={() => onArbiterFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}

        <header className="open-loops-head">
          <h2 id="open-loops-heading" className="type-label">
            Open loops
          </h2>
          <span className="open-loops-count type-body">
            {loops.length ? `${loops.length} need you` : "Clear"}
          </span>
        </header>

        <div className="open-loop-cards" role="list">
          {loops.length ? (
            loops.slice(0, 8).map((loop) => {
              const tag = loopChannelTag(loop);
              const stall = loopStallMeta(loop);
              const arbPhase = loopHasArbiter(loop) ? loopArbiterUiPhase(loop) : null;
              const arbPill = loopArbiterPill(arbPhase);
              const verifyLine = loopArbiterVerifyLine(loop);
              const trace = verifyLine ?? loopArbiterTraceLine(loop);
              const inContext = loopMatchesPresence(loop, presenceHint);
              const on = selected?.id === loop.id;
              return (
                <button
                  key={loop.id}
                  type="button"
                  role="listitem"
                  className={`open-loop-card${on ? " selected" : ""}${arbPhase === "verified" ? " open-loop-card--verified" : ""}`}
                  onClick={() => onSelect(loop)}
                >
                  <span className="open-loop-card-top">
                    <span className={`open-loop-channel open-loop-channel--${tag.toLowerCase()}`}>
                      {tag}
                    </span>
                    {arbPill ? (
                      <span className={`arbiter-pill arbiter-pill--${arbPill.tone}`}>
                        {arbPill.label}
                      </span>
                    ) : null}
                    {inContext ? (
                      <span className="arbiter-pill arbiter-pill--capture">In context now</span>
                    ) : null}
                  </span>
                  <span className="open-loop-title type-body">{loopCardTitle(loop)}</span>
                  {trace ? <span className="open-loop-trace type-body">{trace}</span> : null}
                  <span className={`open-loop-stall open-loop-stall--${stall.tone}`}>
                    {stall.text}
                  </span>
                </button>
              );
            })
          ) : (
            <div className="open-loop-empty open-loop-empty--live type-body">
              <p className="open-loop-empty-title">Clear for now</p>
              <p className="open-loop-empty-copy">
                Jos is watching your front window and inbox. Registration portals and mail loops show up
                here when something still needs you.
              </p>
              {onFindUnfinished ? (
                <button type="button" className="btn" onClick={() => void onFindUnfinished()}>
                  Find unfinished
                </button>
              ) : null}
              {onLinkGoogle ? (
                <button type="button" className="btn ghost" onClick={onLinkGoogle}>
                  Link Google (ears)
                </button>
              ) : null}
            </div>
          )}
        </div>

        <p className="waitlist-loops-foot type-body">
          Same loops on Mac and iPhone. You approve before anything sends.
        </p>
      </aside>

      <section className="proposed-next proposed-next--panel context-surface" aria-label="Close surface">
        <header className="proposed-panel-head">
          <span className="type-label">Close surface</span>
        </header>

        {selected ? (
          <>
            <ProposalAltsBar alternates={bundleAlternates} onSelect={onSelect} />

            {mergedEars.length ? (
              <p className="proposed-merged-ears type-body">
                Folded in:{" "}
                {mergedEars
                  .map(
                    (e) =>
                      `${e.source === "gmail" ? "Gmail" : e.source}${e.title ? ` · ${e.title}` : ""}`,
                  )
                  .join("; ")}
              </p>
            ) : null}

            <div className={`context-box context-box--dynamic${showHost ? " context-box--host" : ""}`}>
              {showHost ? (
                <div className="proposed-editor">
                  <ModalityHost
                    loop={selected}
                    proposal={proposal}
                    draftTitle={draftTitle}
                    draftBody={draftBody}
                    onTitleChange={onTitleChange}
                    onBodyChange={onBodyChange}
                    busy={busy}
                    onExpandWorkpane={onExpandWorkpane}
                  />
                </div>
              ) : (
                <p className="type-body context-box-idle">
                  {hasDraft
                    ? "Open the editor to use the right tool for this loop."
                    : "Jos will draft the close step, then this box becomes mail, Messages, clip, PDF, or code."}
                </p>
              )}
              <div className="context-box-tools">
                {!hasDraft ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => void onDraft()}
                    disabled={busy}
                  >
                    {busy ? "Drafting…" : "Draft close step"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn"
                    onClick={onToggleEditor}
                    disabled={busy}
                  >
                    {showHost ? "Collapse" : "Open editor"}
                  </button>
                )}
              </div>
            </div>

            <ol className="proposed-steps proposed-steps--compact type-body">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            <div className="proposed-actions proposed-actions--primary">
              <button
                type="button"
                className="btn primary"
                onClick={() => void onApprove()}
                disabled={busy || !hasDraft}
              >
                {busy ? "Working…" : (approveLabel ?? "Approve now")}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || !hasDraft || !onApproveLater}
                title="Snooze this close step for 2 hours"
                onClick={() => void onApproveLater?.()}
              >
                Approve in 2h
              </button>
              {onMarkDone ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  title="Close this loop yourself — you finished it outside Jos"
                  onClick={() => void onMarkDone()}
                >
                  I finished this
                </button>
              ) : null}
            </div>

            <p className="proposed-trust type-body">
              {approveLabel ? "Jos opens the page and copies text. You submit, pay and agree to terms yourself." : "Nothing submits until you approve."}
            </p>
          </>
        ) : (
          <div className="proposed-idle">
            <p className="type-title proposed-headline--idle">Pick an open loop</p>
            <p className="type-body proposed-empty">
              The close surface picks the right editor for the task. You do not choose widgets.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}