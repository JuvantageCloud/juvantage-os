# Arbiter v1 — mockup pack

Concept mockups for **Local Event Arbiter → Imperative Parse → Proposed HUD → Staged Handoff → Sentinel verify**, aligned with [`docs/OS_ARCHITECTURE.md`](../../../docs/OS_ARCHITECTURE.md) Fork B and [`docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md`](../../../docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md).

**Source:** Gemini concept renders (Dec 2025). Renamed for stable references in PRs and Jira.

## Screen catalog

| File | ID | Surface | Loop / UI state | Primary action |
|------|-----|---------|-----------------|----------------|
| [`mockups/01-hud-in-context-proposal-dark.jpg`](./mockups/01-hud-in-context-proposal-dark.jpg) | `ARB-HUD-01` | Floating HUD (dark vibrancy) | **Proposed** — candidate from Notes delta | Draft in Messages |
| [`mockups/02-hud-handoff-stepper-dark.jpg`](./mockups/02-hud-handoff-stepper-dark.jpg) | `ARB-HUD-02` | Floating HUD + lifecycle stepper | **Proposed → ready for handoff** | Handoff to Messages (⌘↩) |
| [`mockups/03-hud-notes-capture-light.png`](./mockups/03-hud-notes-capture-light.png) | `ARB-HUD-03` | Floating HUD (light) | **Captured** — draft message preview | Approve & open Messages |
| [`mockups/04-hud-approve-open-messages.png`](./mockups/04-hud-approve-open-messages.png) | `ARB-HUD-04` | Compact HUD card | **Proposed** with entity chip | Approve & open Messages |
| [`mockups/05-hud-staged-handoff-confirm.png`](./mockups/05-hud-staged-handoff-confirm.png) | `ARB-HUD-05` | Post-handoff HUD | **Staged handoff** — waiting on send | Mark sent / Dismiss |
| [`mockups/08-hud-commitment-detected-compact.png`](./mockups/08-hud-commitment-detected-compact.png) | `ARB-HUD-08` | Corner toast / card | **Proposed** + commitment tags | Stage in Messages |
| [`mockups/06-dashboard-loops-lifecycle.jpg`](./mockups/06-dashboard-loops-lifecycle.jpg) | `ARB-DSH-06` | Main window — list | **Mixed:** Proposed, Staged, Verified | Per-card actions |
| [`mockups/09-dashboard-ambient-loops.png`](./mockups/09-dashboard-ambient-loops.png) | `ARB-DSH-09` | Main window — dashboard | Filter chips: All / Staged / Captured / Verified | Open Messages, Mark sent |
| [`mockups/07-settings-arbiter-governance.jpg`](./mockups/07-settings-arbiter-governance.jpg) | `ARB-SET-07` | Settings pane | Host policy (not a loop state) | Debounce, allowlist, permissions |

## State → Jos brain mapping

| UI pill (mockup) | Target `loop` phase / modality | Close rule |
|------------------|----------------------------------|------------|
| Notes Capture / Proposed | `open` + proposal `imperative_handoff` (TBD kind) | User approves or dismisses |
| Staged Handoff | `staged_handoff` (new) | Messages/Mail opened; **do not** auto-close |
| Verified | `closed` + `verified_via` sentinel | `chat.db` / mail log / manual chip |
| Dismissed | `dropped` | No execute |

## Vertical slice (Kayode in Notes)

1. User edits active line: `- [ ] text Kayode …`
2. Arbiter emits structured delta → brain runs imperative parse → proposal.
3. **ARB-HUD-01/02/08** appears (non-activating).
4. Approve → `messages://` or paste handoff → **ARB-HUD-05**.
5. Sentinel or “Mark sent” → card moves to Verified on **ARB-DSH-06/09**.

## Replacing mockups

Add new files as `10-…` with the next ID in this README and in the spec. Do not overwrite numbered finals without a short note in the spec changelog.