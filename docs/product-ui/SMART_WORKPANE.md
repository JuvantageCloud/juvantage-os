# Smart work pane (Close surface)

**Pattern:** Same job as **ChatGPT Canvas** / **Claude Artifacts** / **Gemini code cards** — a named artifact with **Edit | Preview**, copy/export chrome, and trust footer. We are not embedding a chat; the Brain **proposes** into this pane; the user **approves** outside it.

## Reference products

| Product | What users see |
|---------|----------------|
| **ChatGPT Canvas** | Side document (`canmore.create_textdoc`: markdown, `code/*`, webview); edit vs rendered preview |
| **Gemini** | In-thread card with title, **Code \| Preview**, Export / Copy / Expand |
| **Juvantage** | `SmartWorkpane` wraps `ModalityHost` surfaces (mail, Messages, code, note, PDF, clip) |

## In repo

| Piece | Path |
|-------|------|
| Chrome shell | `apps/desktop/src/components/SmartWorkpane.tsx` |
| Preview pane | `apps/desktop/src/components/WorkpanePreview.tsx` |
| Routing + wrap | `apps/desktop/src/components/ModalityHost.tsx` |
| Styles | `apps/desktop/src/components/smart-workpane.css` |

## Laws (unchanged)

- **Brain** owns modality routing and proposal body.
- **Nothing submits** until Approve + grant (footer + approve button).
- Mac host **Expand** calls `openDesktop(loopId)` — same loop, full window.

## Phase 2+

- HTML/React preview for `code/html` proposals (Canvas-style webview).
- Brain-driven **update_textdoc** patches (pattern replace) instead of full-body edit only.
- Mermaid / diff preview tabs for `Code` modality.