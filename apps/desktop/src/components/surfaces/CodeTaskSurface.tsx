import type { Proposal } from "@juvantage/shared";

type Props = {
  proposal: Proposal | null;
  title: string;
  body: string;
  onTitleChange: (v: string) => void;
  onBodyChange: (v: string) => void;
  disabled?: boolean;
};

/** Plain code / command buffer (Canvas-style monospace pane). */
export function CodeTaskSurface({
  proposal,
  title,
  body,
  onTitleChange,
  onBodyChange,
  disabled,
}: Props) {
  return (
    <div className="modality-surface modality-surface--code">
      <header className="modality-surface-head">
        <span className="modality-badge">Code</span>
        <span className="modality-surface-title">Task buffer</span>
      </header>
      <label className="modality-field">
        <span>Label</span>
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          disabled={disabled || !proposal}
          aria-label="Code task label"
        />
      </label>
      <label className="modality-field modality-field--grow">
        <span>Source</span>
        <textarea
          className="code-task-editor"
          value={body}
          onChange={(e) => onBodyChange(e.target.value)}
          disabled={disabled || !proposal}
          spellCheck={false}
          rows={16}
          aria-label="Code or commands"
        />
      </label>
    </div>
  );
}