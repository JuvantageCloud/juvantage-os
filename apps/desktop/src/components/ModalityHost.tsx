import type { ReactNode } from "react";
import type { LoopWithProposal, Proposal } from "@juvantage/shared";
import { fuseCloseHypothesis, readLoopArbiter, resolveModalityId } from "@juvantage/shared";
import { draftKindLabel } from "../lib/draftMeta";
import { bodyLooksLikeDiff } from "../lib/loopDisplay";
import {
  smartWorkpaneKind,
  smartWorkpanePreviewExtra,
  workpaneDocumentTitle,
} from "../lib/workpaneMeta";
import { SmartWorkpane } from "./SmartWorkpane";
import { BlockedHintSurface } from "./surfaces/BlockedHintSurface";
import { ClipContextSurface } from "./surfaces/ClipContextSurface";
import { CodeDiffSurface } from "./surfaces/CodeDiffSurface";
import { CodeTaskSurface } from "./surfaces/CodeTaskSurface";
import { MailComposeSurface } from "./surfaces/MailComposeSurface";
import { MessagesComposeSurface } from "./surfaces/MessagesComposeSurface";
import { PdfFormSurface } from "./surfaces/PdfFormSurface";
import { StructuredNoteSurface } from "./surfaces/StructuredNoteSurface";

type Props = {
  loop: LoopWithProposal;
  proposal: Proposal | null;
  draftTitle: string;
  draftBody: string;
  onTitleChange: (v: string) => void;
  onBodyChange: (v: string) => void;
  busy?: boolean;
  onExpandWorkpane?: () => void;
};

export function ModalityHost({
  loop,
  proposal,
  draftTitle,
  draftBody,
  onTitleChange,
  onBodyChange,
  busy,
  onExpandWorkpane,
}: Props) {
  const arb = readLoopArbiter(loop.evidence);
  const modality = resolveModalityId(loop.objectType, proposal?.kind, arb?.channel);

  if (!proposal) {
    return (
      <div className="modality-surface modality-surface--empty">
        <header className="modality-surface-head">
          <span className="modality-badge">{draftKindLabel(null)}</span>
        </header>
        <p className="modality-empty-copy">
          Tap <strong>Draft close step</strong>. Jos picks mail, Messages, clip, PDF, or code tools here
          based on context.
        </p>
      </div>
    );
  }

  if (modality === "blocked_hint") {
    return <BlockedHintSurface objectType={loop.objectType} />;
  }

  const bodyIsDiff = bodyLooksLikeDiff(draftBody);
  const kind = smartWorkpaneKind(loop, proposal, bodyIsDiff);
  const title = workpaneDocumentTitle(loop, proposal, draftTitle);
  const closeHypothesis = fuseCloseHypothesis({
    source: loop.source,
    kind: loop.kind,
    title: loop.title,
    summary: loop.summary,
    evidence: loop.evidence,
    proposal,
  });

  const wrap = (surface: ReactNode) => (
    <SmartWorkpane
      title={title}
      kind={kind}
      hypothesis={closeHypothesis}
      edit={surface}
      previewContext={{
        kind,
        draftTitle,
        draftBody,
        extra: smartWorkpanePreviewExtra(loop, kind),
      }}
      onExpand={onExpandWorkpane}
    />
  );

  if (loop.objectType === "pdf" || loopChannelHintsPdf(loop)) {
    return wrap(
      <PdfFormSurface
        proposal={proposal}
        title={draftTitle}
        body={draftBody}
        onTitleChange={onTitleChange}
        onBodyChange={onBodyChange}
        disabled={busy}
      />,
    );
  }

  const objectType = String(loop.objectType ?? "");
  if (
    modality === "code_task" ||
    objectType === "code_task" ||
    (loop.source === "voice" && (loop.evidence as { intent?: string } | null)?.intent === "code") ||
    bodyIsDiff
  ) {
    if (bodyIsDiff) {
      return wrap(
        <CodeDiffSurface
          proposal={proposal}
          body={draftBody}
          onBodyChange={onBodyChange}
          disabled={busy}
        />,
      );
    }
    return wrap(
      <CodeTaskSurface
        proposal={proposal}
        title={draftTitle}
        body={draftBody}
        onTitleChange={onTitleChange}
        onBodyChange={onBodyChange}
        disabled={busy}
      />,
    );
  }

  if (modality === "mail_compose") {
    return wrap(
      <MailComposeSurface
        loop={loop}
        proposal={proposal}
        subject={draftTitle}
        body={draftBody}
        onSubjectChange={onTitleChange}
        onBodyChange={onBodyChange}
        disabled={busy}
      />,
    );
  }

  if (modality === "messages_compose") {
    return wrap(
      <MessagesComposeSurface
        loop={loop}
        proposal={proposal}
        recipient={draftTitle}
        body={draftBody}
        onRecipientChange={onTitleChange}
        onBodyChange={onBodyChange}
        disabled={busy}
      />,
    );
  }

  if (loop.source === "clip" || objectType === "clip") {
    return wrap(
      <ClipContextSurface
        loop={loop}
        proposal={proposal}
        title={draftTitle}
        body={draftBody}
        onTitleChange={onTitleChange}
        onBodyChange={onBodyChange}
        disabled={busy}
      />,
    );
  }

  const voiceIntent = (loop.evidence as { intent?: string } | null)?.intent;
  const taskLoop =
    objectType === "task" || arb?.actionType === "reminder_task" || arb?.channel === "Task";
  const label = taskLoop
    ? "Task"
    : modality === "event_compose"
      ? "Calendar"
      : loop.objectType === "clip"
        ? "Clip"
        : loop.objectType === "voice"
          ? voiceIntent === "email"
            ? "Voice · email draft"
            : "Voice"
          : "Note";

  return wrap(
    <StructuredNoteSurface
      title={draftTitle}
      body={draftBody}
      proposal={proposal}
      modalityLabel={label}
      hypothesis={closeHypothesis}
      onTitleChange={onTitleChange}
      onBodyChange={onBodyChange}
      disabled={busy}
    />,
  );
}

function loopChannelHintsPdf(loop: LoopWithProposal): boolean {
  const ev = loop.evidence as { url?: string; app?: string } | null;
  const u = (ev?.url ?? "").toLowerCase();
  const app = (ev?.app ?? "").toLowerCase();
  return u.includes(".pdf") || /pdf|preview/.test(app);
}