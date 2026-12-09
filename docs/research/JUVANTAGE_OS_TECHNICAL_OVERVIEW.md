# Juvantage OS — Technical overview for readers new to the stack

**Document type:** Research-style overview (internal product + engineering)  
**Audience:** Founder, collaborators, and technical readers who need to see how pieces fit—not only what we market.  
**Length target:** ~6–7 pages when printed (single-spaced, 11pt).  
**Related canon:** [`OS_PRODUCT.md`](../OS_PRODUCT.md) · [`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) · [`product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md`](../product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md) · [`research/JV-OS-RP-01_PAPER.md`](./JV-OS-RP-01_PAPER.md)

---

## Abstract

Juvantage OS (JOS) is a Mac-first **personal work companion** whose job is to detect **unfinished obligations** (reply owed, ask, appointment, todo), propose a **concrete next step**, and only **act after explicit human approval**, then **verify** that the obligation is actually closed. The product is intentionally **not** a life journal or always-on screen memory product (a category occupied by tools such as Reyn). Instead, it combines **lightweight on-device sensing**, optional **connector APIs** (Gmail, Calendar, and future adapters), and a central **Brain** service that stores **loops**—durable records of open work—and runs the **propose → approve → execute → verify** pipeline.

This paper explains that pipeline from the outside in: what problem we solve, how the three-layer detection model works, what the Brain stores, how the Mac host talks to the Brain, and what we have **built and validated** in the **Local Event Arbiter** path (Notes → imperative parse → staged Messages handoff). It closes with **open design choices** we have not yet locked.

---

## 1. Introduction: product job vs. category neighbors

### 1.1 What “close” means here

In everyday language, **to close** work means the thing you owed someone (or yourself) is **done** and you can stop mentally tracking it. JOS makes that literal in software:

- **Open** — the system believes something is still owed.  
- **Proposed** — the system drafted a suggested action (e.g., a message to send).  
- **Approved** — you explicitly said yes; the system may now perform a bounded action (open Messages with a draft, send mail via API, etc.).  
- **Verified** — the system has evidence the obligation is finished (sentinel, connector log, or your manual confirmation).

**Why this matters:** Many AI assistants optimize for **answering questions** or **remembering context**. JOS optimizes for **state change on real obligations** under a **hard gate**: nothing sends, posts, or signs on your behalf without an approve step you can audit. That gate is a product promise, not an implementation detail (see [`OS_PRODUCT.md`](../OS_PRODUCT.md) §1–3).

### 1.2 How we differ from “screen memory” products

[`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) §A1–A3 compares JOS to Reyn-style products: they emphasize **remembering** what happened on screen; we emphasize **finishing** what is still owed. We still use **some** screen-adjacent signals (app name, window title, URL, selected text on trigger), but we **do not** ship an always-on framebuffer archive as the hero experience. Our locked screen strategy is **Fork B: screen-first episodic**—capture is **change-gated** and **purpose-biased** toward obligations, not continuous journaling (§A6).

**Internal validation** (founder daily use on localhost Brain + Mac host) recently proved one vertical slice: a **Notes** imperative line → **Brain** loop → **Messages handoff** without auto-closing the loop until you confirm sent. That path is documented in §6 below.

---

## 2. High-level architecture: one Brain, many shells

### 2.1 The Brain–shell split

Think of the **Brain** as the **authoritative service** for:

- who you are (auth),
- what is open (loops),
- what was proposed (proposals),
- whether you approved (grants / proposal status),
- and what executed (audit, metrics).

**Shells** are user-facing surfaces: the **Mac app** (menu bar agent + Desktop web view + quick sheet), future **Teams** container, and future **phone/Siri** clients. All shells call the same Brain API; they must not invent parallel loop state.

```text
         OS BRAIN (loops + context + propose/approve/close)
              │
    ┌─────────┼─────────┐
    ▼         ▼         ▼
 Mac host   Teams     Phone / Siri
 (now)    (later)      (later)
```

*Source: [`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) header diagram.*

**Why split?** So we can change Mac UI (Swift, Electron-era web, native HUD later) without forking business logic. The **close engine** stays in one place; shells only **render** and **invoke** approved operations.

### 2.2 Repository mapping (what lives where)

| Layer | Role | Primary paths |
|-------|------|----------------|
| **Brain (API)** | Loop CRUD, ingest, approve/execute, connectors | `apps/api/` |
| **Shared contracts** | Types, parsers, arbiter phase helpers | `packages/shared/` |
| **Desktop UI** | Work view, HUD overlay, settings workbench | `apps/desktop/` |
| **Mac host** | Permissions, AX/Apple Events, bridge to web | `apps/macos/` |

The Mac host embeds the Desktop UI in a `WKWebView` and injects `window.juvantageOs` bridge methods (`arbiterStatus`, `captureNotesNow`, `ensureHostSession`, etc.)—see `OsWebBridge.swift`.

---

## 3. The three detection layers (how context becomes a loop)

[`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) §A4 defines three layers. Understanding them prevents confusion (e.g., “why Gmail if I live in Notes?”).

### 3.1 Layer C — Close engine (always on)

**Layer C** is the **identity** of the product: loop schema, scoring bands (critical / high / normal / quiet), timed surfacing, approve gate, execute adapters, verify. **No layer replaces C.** If detection fails, C still runs—but on empty input you get an empty inbox, not magic.

### 3.2 Layer A — Systems of record (optional connectors)

**Layer A** is a **plugin shelf**: Gmail, Google Calendar, Slack, etc. Connectors provide:

- stable IDs (thread id, event id),
- **execute** (send mail, create event),
- **verify** (sent folder, calendar state),
- **away-mode ears** (what arrived while you were not in front of the Mac).

**Important:** Layer A is **not** required to open the app. Early internal validation leans on Gmail because send/verify is easy to test; that is **build order**, not ICP gate (§A4 note).

### 3.3 Layer B — Ambient / eyes (Personal Mac)

**Layer B** observes **where you are working** without requiring inbox access:

| Signal | Meaning | Privacy posture |
|--------|---------|-------------------|
| App + URL + title | Scene context | No full-screen movie |
| Episodic read | Deeper burst on hotkey / focus change | Not always-on OCR |
| Clip hotkey (⌘⇧L) | User-marked “this might be owed” | Highest precision when selection exists |
| **Local Event Arbiter** | Change-gated line in allowlisted apps | Debounced AX or Notes Automation pull |

Layer B feeds **candidates** into the Brain. The Brain + ranker decide what becomes a **loop** vs. noise. Weak clips should become **`AmbientHint`** or be refused—not fake HIGH todos ([`JV-OS-RP-01_PAPER.md`](./JV-OS-RP-01_PAPER.md) §object types).

---

## 4. The close engine in the Brain (middle layer detail)

### 4.1 Loop and proposal objects

A **loop** is the unit of open work: title, summary, source (`gmail`, `arbiter`, `episodic`, …), status, evidence JSON, optional proposal.

A **proposal** is a **draft action** attached to a loop: body text, kind (`reply`, `handoff_assist`, `portal_assist`, …), status (`draft` → `pending_approval` → `approved` → `executed` / `failed`).

**Why two objects?** The loop answers “what is owed?”; the proposal answers “what should we do next?” You can dismiss or rewrite proposals without losing audit history.

### 4.2 Approve gate and grants (SENI, explained plainly)

Research doc [`OS_TCB.md`](../OS_TCB.md) and [`JV-OS-RP-01`](./JV-OS-RP-01_PAPER.md) describe **SENI**: a **linear approval grant** consumed on execute so the UI cannot silently replay send. In product terms:

1. You tap **Approve**.  
2. Brain marks proposal **approved** and mints a **short-lived grant**.  
3. **Execute** paths check the grant; without it, send fails.  
4. Re-approve mints a new grant; old grants do not stack into “send twice.”

**Why readers should care:** This is how we keep “the web view cannot forge send” as an engineering invariant, not a marketing phrase.

### 4.3 Verify

**Verify** means the loop moves to **done** with evidence: Gmail sent label, calendar event exists, manual **Mark as sent** after Messages handoff, or (planned) **sentinel** reads (e.g., Messages `chat.db` with explicit FDA consent—Epic E4 in [`TRACKING_JIRA_AND_GIT.md`](../product-ui/TRACKING_JIRA_AND_GIT.md)).

---

## 5. Modality and context objects (typing work correctly)

[`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) §A6b summarizes [`JV-OS-RP-01_PAPER.md`](./JV-OS-RP-01_PAPER.md):

| `objectType` | When | Close path |
|--------------|------|------------|
| `MailThread` | Mail connector / surface | Draft → approve → API send → verify |
| `ChatThread` | Messages-class | Handoff → approve → open thread → verify |
| `FormSession` | Portal / wizard | Stepper + portal assist |
| `AmbientHint` | Weak clip | Refuse or ask—**no fake draft** |

**Low-level → high-level link:** The **parser** (e.g., imperative line in Notes) decides if text is **actionable**. The **router** picks **object type** and **proposal kind**. The **UI** shows the right surface (mail composer vs. Messages handoff vs. portal). If any step guesses wrong, you get Norton HIGH todos from app names—exactly the failure mode RP-01 was written to kill.

---

## 6. Local Event Arbiter — built path and validation

This section ties mockups **ARB-HUD-*** and **ARB-DSH-*** to running code.

### 6.1 Purpose

The **Local Event Arbiter** is a Mac-side component that watches **allowlisted** apps (Notes, Mail, Safari, etc.) for **meaningful text changes**, debounces them (~1.5s), and posts a **structured delta** to the Brain: app, bundle id, active line / note body, optional window title.

**Middle concept:** It is Layer B **specialized** for **imperative lines** (checkbox tasks, “text Kayode…”) rather than generic episodic clips.

**High concept:** It feeds the **close engine** with high-precision candidates without requiring Gmail.

### 6.2 Pipeline (code path)

```text
Notes (user text)
    → Mac: NotesCaptureFallback (Apple Events) and/or AX line reader
    → POST /os/capture/arbiter
    → parseBestImperativeLine (packages/shared)
    → ingestArbiterDelta → loop source "arbiter" + handoff_assist proposal
    → Desktop: ArbiterHud + dashboard pills (proposed / staged / verified)
    → Approve → stageHandoffAssist (messages://) → staged_handoff
    → Mark as sent → done / verified
```

Key files: `LocalEventArbiter.swift`, `NotesCaptureFallback.swift`, `osArbiterIngest.ts`, `osHandoffAssist.ts`, `ArbiterHud.tsx`, [`DESKTOP_UI_SPEC_ARBITER_V1.md`](../product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md).

### 6.3 What we validated internally (Dec 2025)

| Step | Result |
|------|--------|
| macOS Automation prompt for **Notes** | User can grant; `notesAutomationOk` true |
| **Pull from Notes now** | Reads note body; posts to Brain |
| Imperative parse (Kayode / sister lines) | `imperativeParse.test.ts` passes |
| Ingest + handoff | `osArbiterIngest.test.ts`, `osHandoffAssist.test.ts` pass |
| End-to-end on Mac host | Loop + HUD + Messages staging observed |
| **Accessibility (AX) live watch** | Often **false** on unsigned Xcode debug builds; **not required** for Pull path |

**Bug found and fixed:** Re-ingesting the same imperative line after a **done** loop hit a database unique constraint; ingest now **reopens** the existing loop instead of failing.

### 6.4 Two permission channels (common confusion)

| Permission | macOS name | Enables |
|------------|------------|---------|
| **Automation** | Privacy → Automation → Notes | **Pull from Notes** (AppleScript) |
| **Accessibility** | Privacy → Accessibility | **Live line watch** while typing |

The UI separates **“Live watch off”** vs **“Notes pull OK”** so internal validation can proceed without fighting AX on every rebuild. Production builds should set an Xcode **Development Team** so TCC (Transparency, Consent, and Control) stabilizes across runs [`apps/macos/README.md`](../../apps/macos/README.md).

---

## 7. Desktop UI states (product-led, spec-aligned)

Mockup pack: [`assets/product-ui/arbiter-v1/`](../../assets/product-ui/arbiter-v1/README.md).

| Screen ID | UI meaning | Brain phase |
|-----------|------------|-------------|
| ARB-HUD-01–04 | Proposed handoff | `notes_capture` |
| ARB-HUD-05 | Staged—waiting on you in Messages | `staged_handoff` |
| ARB-DSH-06 / 09 | List + filters | mixed loops |
| ARB-SET-07 | Debounce, allowlist, permission badges | settings (partial stub) |

**Current implementation:** HUD is a **web overlay** in Desktop (React), not yet a native `NSPanel` (Epic E5). Dashboard has arbiter filter chips, staged banner, trace lines—Epic E6 **partial**.

---

## 8. Open decisions and conditional futures

We explicitly **have not** locked the following. Each is a **if we choose X, then Y** branch.

### 8.1 Arbiter: Pull-only vs. live AX for V1 beta

- **If** we ship beta with **Pull from Notes** + mail connectors only → faster permission story; auto-capture waits.  
- **If** we require **live AX** → must ship **signed** Mac builds + QA debounce (spec U2) + allowlist in settings (E7).

### 8.2 Verify: manual vs. sentinel

- **If** manual **Mark as sent** only (current) → simpler privacy; weaker proof.  
- **If** Messages **chat.db** sentinel (E4) → stronger verify; requires FDA copy and opt-in.

### 8.3 HUD: web overlay vs. native non-activating panel

- **If** web HUD suffices for beta → ship sooner; focus-steal risk remains.  
- **If** native HUD (E5) → better macOS citizenship; more Swift UI work.

### 8.4 Portal watch (Zillow, certs) vs. arbiter

- **Portal** loops (`portal_watch`, dwell heuristics) share dashboard but **different** ingest (`osPortalWatch.ts`). **If** portal becomes hero for some users → ranker must separate **form sessions** from **chat handoffs** so lists do not drown arbiter loops (internal validation is tuning `loopLooksLikeNoise` for episodic junk such as `loginwindow`).

### 8.5 Teams vs. Personal

- **Teams** uses Layer A + C with **eyes off** by policy; **Personal** uses B + C. **If** Teams ships before Personal ranker is credible → SLA noise could dominate; architecture doc defers Teams container until Personal close loop is trustworthy.

---

## 9. Suggested reading order (for you)

1. This document (whole-product technical picture).  
2. [`OS_PRODUCT.md`](../OS_PRODUCT.md) — ship scope and UX law.  
3. [`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) — layers, privacy, forks.  
4. [`DESKTOP_UI_SPEC_ARBITER_V1.md`](../product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md) — HUD/dashboard acceptance criteria.  
5. [`JV-OS-RP-01_PAPER.md`](./JV-OS-RP-01_PAPER.md) — modality, objects, doctoral-tier research ties.  
6. [`docs/research/JOS_BRAIN_STATE_AND_MARKET_RESEARCH_2026.docx`](./JOS_BRAIN_STATE_AND_MARKET_RESEARCH_2026.docx) — consolidated market/brain state (companion, not duplicated here).

---

## References

1. **Juvantage OS Architecture** — internal, 2026. [`docs/OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md). Layers A/B/C, Fork B, privacy policy, object types.  
2. **Juvantage OS Product** — internal, 2026. [`docs/OS_PRODUCT.md`](../OS_PRODUCT.md). V1 scope, approve gate, agent symbol.  
3. **Desktop UI Spec Arbiter v1** — internal, 2025-12-08. [`docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md`](../product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md). Screen IDs ARB-HUD / ARB-DSH / ARB-SET.  
4. **JV-OS-RP-01** — internal research paper. [`docs/research/JV-OS-RP-01_PAPER.md`](./JV-OS-RP-01_PAPER.md). Modality, SDO, episodic triggers, SENI.  
5. **Cilibrasi & Vitányi (2005)** — *IEEE Trans. Information Theory*, clustering by compression (NCD). Cited in JV-OS-RP-01 for change detection without pixels.  
6. **Reyn (product category reference)** — [usereyn.com](https://usereyn.com) — screen-memory / journal positioning contrasted in OS_ARCHITECTURE §A1–A2.  
7. **Apple macOS TCC** — Accessibility & Automation controls; developer docs on `AXIsProcessTrusted` and Apple Events consent (relevant to Mac host).  
8. **Validated tests (repo)** — `packages/shared/src/imperativeParse.test.ts`; `apps/api/src/services/osArbiterIngest.test.ts`; `apps/api/src/services/osHandoffAssist.test.ts`.

---

*Document version: 2025-12-09. Maintainer: product engineering. Update when epics E1–E7 status or arbiter state machine changes.*