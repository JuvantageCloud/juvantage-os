import type { LoopWithProposal, Proposal, PresenceHint } from "@juvantage/shared";
import { ModalityHost } from "./ModalityHost";
import {
  loopArbiterPill,
  loopArbiterTraceLine,
  loopArbiterVerifyLine,
  loopArbiterUiPhase,
  loopHasArbiter,
  loopMatchesPresence,
  fuseCloseHypothesis,
  readLoopArbiter,
  resolveModalityId,
} from "@juvantage/shared";
import { EvidenceRail } from "./EvidenceRail";
import { ProposalAltsBar } from "./ProposalAltsBar";
import {
  loopCardTitle,
  loopChannelTag,
  loopStallMeta,
  mergedEarsFromEvidence,
  stepsFromProposalBody,
} from "../lib/loopDisplay";
import "./waitlist-act-polish.css";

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
  queueOpen?: boolean;
  onQueueToggle?: () => void;
  evidenceOpen?: boolean;
  onEvidenceToggle?: () => void;
};

function closeSurfaceModalityLabel(
  loop: LoopWithProposal,
  proposal: Proposal | null,
): string {
  const arb = readLoopArbiter(loop.evidence);
  const modality = resolveModalityId(loop.objectType, proposal?.kind, arb?.channel);
  if (loop.objectType === "task" || arb?.actionType === "reminder_task") return "Task";
  if (loop.objectType === "form" || loop.source === "portal_watch") return "Form";
  if (modality === "mail_compose") return "Mail";
  if (modality === "messages_compose") return "Messages";
  if (modality === "event_compose") return "Calendar";
  if (loop.source === "clip" || loop.objectType === "clip") return "Clip";
  if (loop.source === "voice") return "Voice";
  return "Note";
}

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
  queueOpen = true,
  onQueueToggle,
  evidenceOpen = true,
  onEvidenceToggle,
}: Props) {
  const arbHero = selected ? readLoopArbiter(selected.evidence) : null;
  const arbPhase =
    selected && loopHasArbiter(selected) ? loopArbiterUiPhase(selected) : null;
  const isStaged = arbPhase === "staged_handoff";
  const bodyForUi =
    draftBody ||
    proposal?.body ||
    arbHero?.summary ||
    arbHero?.captureLine ||
    "";
  const steps = stepsFromProposalBody(bodyForUi);
  const hasDraft = Boolean(bodyForUi.trim());
  const mergedEars = selected ? mergedEarsFromEvidence(selected.evidence) : [];
  const heroHypothesis =
    fuseCloseHypothesis({
      source: selected?.source ?? null,
      kind: selected?.kind,
      title: selected?.title ?? "",
      summary: selected?.summary,
      evidence: selected?.evidence,
      proposal,
    }) || null;
  const showHost = Boolean(
    selected && editorOpen && (hasDraft || proposal || loopHasArbiter(selected)),
  );
  const modalityLabel = selected ? closeSurfaceModalityLabel(selected, proposal) : null;
  const gridClass = [
    "waitlist-act",
    "waitlist-act--split",
    "waitlist-act--workstation",
    queueOpen ? "waitlist-act--queue-open" : "",
    evidenceOpen ? "waitlist-act--evidence-open" : "waitlist-act--evidence-collapsed",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={gridClass} aria-labelledby="open-loops-heading">
      <aside className={`waitlist-loops-col${queueOpen ? "" : " waitlist-loops-col--collapsed"}`}>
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
          {arbiterAxTrusted !== true && (onOpenAccessibility || onPullNotes) ? (
            <details className="arbiter-setup-details" open={!notesAutomationOk}>
              <summary>
                {notesAutomationOk ? "Optional live watch" : "Notes automation setup"}
              </summary>
              {arbiterTrustNote ? <p className="arbiter-trust-note">{arbiterTrustNote}</p> : null}
              {notesAutomationOk ? (
                <p>
                  Notes automation is on — use <strong>Pull from Notes now</strong>. Live watch is optional.
                </p>
              ) : (
                <p>
                  Privacy → <strong>Automation</strong> → Jos → <strong>Notes</strong> ON (tap Pull once to prompt).
                </p>
              )}
              <p>
                Live watch: Settings → Arbiter, or enable Accessibility for JuvantageOSMac after a signed Xcode build.
              </p>
              {onOpenAccessibility ? (
                <button type="button" className="btn ghost btn-compact" onClick={onOpenAccessibility}>
                  Open Accessibility settings
                </button>
              ) : null}
            </details>
          ) : null}
          {onPullNotes ? (
            <button type="button" className="btn primary btn-compact arbiter-pull-btn" onClick={onPullNotes}>
              Pull from Notes now
            </button>
          ) : null}
        </div>

        {stagedHandoffCount > 0 && !isStaged ? (
          <div className="arbiter-staged-banner" role="status">
            <p>{stagedHandoffCount} staged — select the loop in the queue to mark sent.</p>
          </div>
        ) : null}

        {onQueueToggle ? (
          <button type="button" className="btn ghost btn-compact queue-drawer-toggle" onClick={onQueueToggle}>
            {queueOpen ? "Hide queue" : `Show queue (${loops.length})`}
          </button>
        ) : null}

        {queueOpen && onArbiterFilter ? (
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

        {queueOpen ? (
          <header className="open-loops-head">
            <h2 id="open-loops-heading" className="type-label">
              Open loops
            </h2>
            <span className="open-loops-count type-body">
              {loops.length ? `${loops.length} need you` : "Clear"}
            </span>
          </header>
        ) : null}

        {queueOpen ? (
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
        ) : null}

        <p className="waitlist-loops-foot type-body">
          Same loops on Mac and iPhone. You approve before anything sends.
        </p>
      </aside>

      <section className="proposed-next proposed-next--panel context-surface" aria-label="Close surface">
        <header className="close-hero-banner">
          <div className="close-hero-banner-top">
            <span className="type-label">Close surface</span>
            {modalityLabel ? (
              <span className="close-hero-modality">{modalityLabel}</span>
            ) : null}
          </div>
          {selected ? (
            <>
              <h3 className="proposed-hero-title close-hero-title">{loopCardTitle(selected)}</h3>
              {heroHypothesis ? (
                <p className="close-hero-hypothesis type-body">{heroHypothesis}</p>
              ) : null}
              {isStaged ? (
                <p className="close-hero-staged type-body" role="status">
                  Staged in Messages — finish sending there, then <strong>Mark as sent</strong> below.
                </p>
              ) : null}
            </>
          ) : (
            <p className="type-body proposed-headline--idle">Pick an open loop to close</p>
          )}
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
                  {isStaged
                    ? "Opening editor…"
                    : hasDraft
                      ? "Open the editor to use the right tool for this loop."
                      : "Jos will draft the close step, then this box becomes mail, Messages, clip, PDF, or code."}
                </p>
              )}
              {!isStaged ? (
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
              ) : null}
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
                disabled={busy || (!isStaged && !hasDraft)}
              >
                {busy ? "Working…" : (approveLabel ?? "Approve now")}
              </button>
              {!isStaged ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy || !hasDraft || !onApproveLater}
                  title="Snooze this close step for 2 hours"
                  onClick={() => void onApproveLater?.()}
                >
                  Approve in 2h
                </button>
              ) : null}
              {onMarkDone && !isStaged ? (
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
              {isStaged
                ? "Jos stays open until you confirm send — same as the Phase 1 arbiter gate."
                : approveLabel
                  ? "Jos opens the page and copies text. You submit, pay and agree to terms yourself."
                  : "Nothing submits until you approve."}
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

      {onEvidenceToggle ? (
        <EvidenceRail loop={selected} open={evidenceOpen} onToggle={onEvidenceToggle} />
      ) : null}
    </div>
  );
}