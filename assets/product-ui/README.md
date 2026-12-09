# Product UI — Juvantage OS (desktop-first)

Canonical **visual references** and **screen specs** for shipping the Personal Mac product. Code and architecture live elsewhere; this tree is the design source of truth for **what** the shell should look like and **which loop states** each surface exposes.

| Pack | Status | Spec |
|------|--------|------|
| **Arbiter v1** (Local Event Arbiter + HUD + dashboard) | **Active north star** | [`arbiter-v1/README.md`](./arbiter-v1/README.md) → [`docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md`](../../docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md) |
| Style exploration (cream / Linear / brutalist…) | Archive / mix-in | [`../ui-exploration/`](../ui-exploration/) |
| Legacy motion / mascot | Locked symbol only | `assets/motion/` per [`docs/OS_PRODUCT.md`](../../docs/OS_PRODUCT.md) |

## How this relates to implementation

| Layer | Recommended stack | Repo home |
|-------|-------------------|-----------|
| **Floating HUD + host status** | Swift + SwiftUI `NSPanel` (non-activating) | `apps/macos/` |
| **Work dashboard / settings depth** | React desktop shell (current) **or** native split later | `apps/desktop/` |
| **Loop states, proposals, verify** | API + shared types | `apps/api/`, `packages/shared/` |

Gemini mockups in **arbiter-v1** use the name “Ambient” as a **concept label** only. Ship branding remains **Juvantage OS / Jos** (locked teal agent + approve gate).

## Tracking

See [`docs/product-ui/TRACKING_JIRA_AND_GIT.md`](../../docs/product-ui/TRACKING_JIRA_AND_GIT.md) for what belongs in **git**, **Jira**, or **neither**.