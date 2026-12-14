import type { SmartWorkpaneKind } from "./SmartWorkpane";

type Props = {
  kind: SmartWorkpaneKind;
  draftTitle: string;
  draftBody: string;
  extra?: Record<string, string>;
};

export function WorkpanePreview({ kind, draftTitle, draftBody, extra }: Props) {
  if (kind === "Code") {
    return (
      <pre className="workpane-preview workpane-preview--code" aria-label="Code preview">
        {draftBody || "—"}
      </pre>
    );
  }

  return (
    <div className="workpane-preview workpane-preview--doc">
      {extra
        ? Object.entries(extra).map(([label, value]) =>
            value ? (
              <div key={label} className="workpane-preview__row">
                <span className="workpane-preview__label">{label}</span>
                <span className="workpane-preview__value">{value}</span>
              </div>
            ) : null,
          )
        : null}
      {draftTitle && kind !== "Messages" ? (
        <div className="workpane-preview__row">
          <span className="workpane-preview__label">
            {kind === "Mail" ? "Subject" : "Title"}
          </span>
          <span className="workpane-preview__value">{draftTitle}</span>
        </div>
      ) : null}
      {draftTitle && kind === "Messages" ? (
        <div className="workpane-preview__row">
          <span className="workpane-preview__label">To</span>
          <span className="workpane-preview__value">{draftTitle}</span>
        </div>
      ) : null}
      <h4 className="workpane-preview__bodyhead">Body</h4>
      <div className="workpane-preview__body">{draftBody || "—"}</div>
    </div>
  );
}