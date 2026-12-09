# UI audit — Juvantage Desktop (living doc)

**Reference quality bar:** Cursor settings / marketing (warm neutrals, clear type scale, obvious controls).

## Fixed recently

- [x] Settings overlay capped at 420px (CSS cascade on `.desk-overlay-panel`)
- [x] Files / Filters / Developer settings missing `settings-page` layout
- [x] Ghost buttons invisible on white settings background
- [x] Titlebar Listening + Settings gear — flat 1997-style controls

## Open — P0 (ship polish)

| Area | Issue | Owner hint |
|------|--------|------------|
| Work home | Hero / empty state vs Cursor “one job” clarity | `ProductHomeEmpty.tsx`, `WaitlistActLayout` |
| Quick sheet | Not in visual suite yet; typography drift from Desktop | `quick-sheet.css` |
| Agent float | Lottie + hit target vs native macOS agent | `apps/macos` |
| Toasts | Green “Signed in” banner competes with product chrome | `Desktop.tsx` |
| Sign-in gate | Pre-auth page still generic form, not branded | `desktop.css` `.sign-gate` |

## Open — P1 (consistency)

- **Type scale:** `type-title` (1.28rem) vs `settings-page-title` (1.5rem) — document tokens in `global.css`
- **Chips:** Loop filters use legacy `.chip` dark-on-light; align with Plan & usage rows
- **Connect / Inbox overlays:** Still slide-over 420px pattern — OK for drawers, not full-screen flows
- **Dark titlebar + light body:** Intentional, but needs shared `--titlebar-*` tokens

## Open — P2

- Playwright **pixel diff** baselines (optional `toHaveScreenshot` after first golden set)
- macOS native titlebar vs fake traffic lights in web Desktop
- Electron vs WKWebView parity run in CI

## Brain / product gaps (not pure CSS)

See root answer in chat / `docs/FLAGSHIP_STAGED_PLAN.md` — quartet gate, OCR episodic, Teams container.