import { useCallback, useState, type ReactNode } from "react";
import { WorkpanePreview } from "./WorkpanePreview";
import "./smart-workpane.css";

export type SmartWorkpaneKind =
  | "Mail"
  | "Messages"
  | "Code"
  | "Note"
  | "Task"
  | "Clip"
  | "PDF"
  | "Calendar";

type Props = {
  title: string;
  kind: SmartWorkpaneKind;
  hypothesis?: string | null;
  edit: ReactNode;
  previewContext: {
    kind: SmartWorkpaneKind;
    draftTitle: string;
    draftBody: string;
    extra?: Record<string, string>;
  };
  onCopy?: () => void;
  onExpand?: () => void;
};

function ToolbarActions({
  onCopy,
  onExpand,
}: {
  onCopy: () => void;
  onExpand?: () => void;
}) {
  return (
    <div className="smart-workpane__actions">
      <button type="button" className="smart-workpane__iconbtn" onClick={onCopy} title="Copy draft">
        Copy
      </button>
      {onExpand ? (
        <button type="button" className="smart-workpane__iconbtn" onClick={onExpand} title="Open full window">
          Expand
        </button>
      ) : null}
    </div>
  );
}

export function SmartWorkpane({
  title,
  kind,
  hypothesis,
  edit,
  previewContext,
  onCopy,
  onExpand,
}: Props) {
  const [tab, setTab] = useState<"edit" | "preview">("edit");

  const copyDraft = useCallback(async () => {
    if (onCopy) {
      onCopy();
      return;
    }
    const parts = [previewContext.draftTitle, previewContext.draftBody].filter(Boolean);
    const text = parts.join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
  }, [onCopy, previewContext.draftTitle, previewContext.draftBody]);

  return (
    <div className="smart-workpane" role="region" aria-label={`${kind} work pane`}>
      <header className="smart-workpane__titlebar">
        <h3 className="smart-workpane__title" title={title}>
          {title}
        </h3>
        <span className="smart-workpane__sync" title="Stored on your Brain — nothing sends until you approve">
          Brain
        </span>
      </header>

      <div className="smart-workpane__toolbar">
        <span className="smart-workpane__kind">{kind}</span>
        <div className="smart-workpane__segments" role="tablist" aria-label="Edit or preview">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "edit"}
            className={`smart-workpane__seg${tab === "edit" ? " on" : ""}`}
            onClick={() => setTab("edit")}
          >
            Edit
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "preview"}
            className={`smart-workpane__seg${tab === "preview" ? " on" : ""}`}
            onClick={() => setTab("preview")}
          >
            Preview
          </button>
        </div>
        <ToolbarActions onCopy={() => void copyDraft()} onExpand={onExpand} />
      </div>

      {hypothesis ? <p className="smart-workpane__hypothesis type-body">{hypothesis}</p> : null}

      <div className="smart-workpane__body">
        {tab === "edit" ? (
          <div className="smart-workpane__embed">{edit}</div>
        ) : (
          <WorkpanePreview {...previewContext} />
        )}
      </div>

      <footer className="smart-workpane__foot">
        Close surface · {kind} · Nothing submits until you approve.
      </footer>
    </div>
  );
}