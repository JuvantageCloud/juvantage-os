# Desktop UI spec — Local Event Arbiter v1

**Status:** Product-led north star (Dec 2025)  
**Mockups:** [`assets/product-ui/arbiter-v1/`](../assets/product-ui/arbiter-v1/)  
**Architecture:** [`OS_ARCHITECTURE.md`](../OS_ARCHITECTURE.md) (Fork B, change-gated AX)  
**Ship product:** [`OS_PRODUCT.md`](../OS_PRODUCT.md) (approve gate, teal agent)  
**Tracking:** [`TRACKING_JIRA_AND_GIT.md`](./TRACKING_JIRA_AND_GIT.md)

---

## 1 · Product intent

Juvantage OS on Mac is an **obligation closer**, not a memory journal. The desktop experience must make three things obvious:

1. **Why** a suggestion appeared (source app + exact captured line).  
2. **What** happens if you approve (staged handoff — you finish send in Messages/Mail).  
3. **When** the loop is truly done (sentinel verify or explicit “Mark sent”).

The **Arbiter v1** pack expresses that story in **two shells**:

| Shell | Role | Implementation bias |
|-------|------|---------------------|
| **Floating HUD** | Right-moment propose + one-click approve | Native SwiftUI `NSPanel` |
| **Work dashboard** | Inventory of open / staged / verified loops | Existing React `apps/desktop` (align to mockups) |

The locked **Jos** agent symbol remains entry for summon and brand; arbiter HUD is **contextual chrome**, not a replacement mascot.

---

## 2 · Information architecture

```text
                    ┌─────────────────────┐
                    │  Mac host (Swift)   │
                    │  LocalEventArbiter  │
                    └──────────┬──────────┘
                               │ structured events
                               ▼
                    ┌─────────────────────┐
                    │  OS Brain (API)     │
                    │  parse → loop →     │
                    │  propose → approve  │
                    └──────────┬──────────┘
           ┌───────────────────┼───────────────────┐
           ▼                   ▼                   ▼
    Native HUD            Desktop Work          Quick sheet
    ARB-HUD-*             ARB-DSH-*             (existing)
```

### Surfaces (screen IDs)

| ID | Mockup | User job |
|----|--------|----------|
| `ARB-HUD-01` | 01 dark proposal | Glance + draft in target app |
| `ARB-HUD-02` | 02 stepper | Understand lifecycle before handoff |
| `ARB-HUD-03` | 03 light capture | Read generated draft preview |
| `ARB-HUD-04` | 04 compact approve | Fast approve with contact chip |
| `ARB-HUD-05` | 05 staged confirm | Wait for send / mark sent |
| `ARB-HUD-08` | 08 commitment toast | Low-footprint nudge |
| `ARB-DSH-06` | 06 list lifecycle | Operate many loops |
| `ARB-DSH-09` | 09 dashboard filters | Scan by state |
| `ARB-SET-07` | 07 settings | Trust + tune arbiter |

---

## 3 · Loop state model (UI-visible)

Mockups use marketing labels; implementation should converge on these **brain phases**:

| UI label (mockup) | Phase | User sees | Allowed actions |
|-------------------|-------|-----------|-----------------|
| Notes Capture / Proposed | `open` + pending proposal | Source chip, raw line, confidence | Approve, Dismiss, Snooze/Later |
| Staged Handoff | `staged_handoff` | “Opened in Messages — finish send” | Open again, Mark sent, Cancel |
| Verified | `closed` + verify source | Green closed pill | Archive / hide |
| Dismissed | `dropped` | (hidden or activity log) | — |

**Hard rule (RP-01):** Opening Messages/Mail **must not** close the loop. Only verify sentinel or explicit user confirmation closes.

---

## 4 · Floating HUD — component spec

Reference: **ARB-HUD-01**, **02**, **08** (dark vibrancy); **03**, **04** (light variant for accessibility / user pref).

### 4.1 Window chrome

| Property | Value |
|----------|--------|
| Class | `NSPanel` |
| Style | `.nonactivatingPanel`, `.fullSizeContentView`, rounded ~16–20pt |
| Level | `.floating` (below modal alerts) |
| Material | `.ultraThinMaterial` / `NSVisualEffectView` |
| Placement | Top-right default; optional anchor near frontmost window (future) |
| Focus | Must **not** steal keyboard from Notes |

### 4.2 Regions (top → bottom)

1. **Header** — Jos or wordmark; status dot (`Listening` / `Active in Notes`); shortcut hint (`⌘K` / `⌥Space` — pick one globally).  
2. **Provenance** — App icon + name + relative time (“Just now”).  
3. **Proposal title** — Imperative headline (“Message Kayode”).  
4. **Context summary** — One line paraphrase.  
5. **Context chip** — Monospace inset with **exact** captured delta (truncated middle).  
6. **Entity row** (optional) — Contact chip when resolve confident.  
7. **Primary CTA** — Full-width: “Draft in Messages” / “Handoff to Messages” with ⌘↩.  
8. **Secondary** — Snooze/Later, Dismiss (Esc).  
9. **Footer meta** — `Local Event Arbiter • {debounce}s • Ready` (builds trust).

### 4.3 Staged variant (ARB-HUD-05)

Replace primary CTA with:

- Status pill: `STAGED HANDOFF`  
- Draft quote block  
- **Mark as sent** (primary outline) + **Dismiss**  
- Subcopy: “Waiting for send… (or manual confirmation)”

### 4.4 Stepper (ARB-HUD-02)

Three-step indicator: `Captured` → `Proposed (Ready)` → `Staged Handoff`.  
Current step highlighted. Driven by loop phase + whether URL scheme fired.

### 4.5 Interaction matrix

| Input | Proposed | Staged |
|-------|----------|--------|
| Primary click / ⌘↩ | Approve → handoff | Mark sent |
| Esc | Dismiss candidate | Dismiss HUD (loop stays staged) |
| Snooze | Defer proposal TTL | — |

---

## 5 · Work dashboard — component spec

Reference: **ARB-DSH-06**, **ARB-DSH-09**.

### 5.1 Layout

| Zone | Content |
|------|---------|
| Sidebar | Inbox, Proposed, Staged, Activity; **Arbiter status** footer (Active + CPU hint) |
| Header | Title, search, filter chips: All / Proposed / Staged / Completed |
| Banner | Single **staged handoff** alert when any loop awaits send |
| Feed | Cards sorted by recency |

### 5.2 Loop card

| Element | Notes |
|---------|--------|
| Source row | App icon, time ago |
| State pill | Color: purple captured, orange staged, green verified |
| Title | Human obligation line |
| Trace footer | “Detected from Notes: ‘…’” — required for trust |
| Entity | Avatar + channel (Messages / Mail) |
| Actions | Contextual per state (see §3) |

### 5.3 Mapping to current React desktop

Incremental alignment (no big-bang rewrite):

| Mockup element | Current hook |
|----------------|--------------|
| State pills | `loopDisplay.ts` + status badges in `Desktop.tsx` |
| Staged banner | New: derived from loops with `staged_handoff` |
| Arbiter footer | Settings / status rail (`WaitlistActLayout` live context) |
| Context trace | Evidence / episodic snippet on card |

---

## 6 · Settings — Arbiter governance (ARB-SET-07)

Pane title: **Local Event Arbiter**  
Subtitle: Manage host-level capture, filtering, debounce.

### Sections

**Event capture & filtering**

| Control | Default | Persistence |
|---------|---------|-------------|
| Frontmost app only | On | UserDefaults / API pref |
| Target applications | Notes, Mail, Messages, Safari, Chrome, TextEdit | Bundle ID list |
| Debounce slider | 1.5s (0.5–3.0) | UserDefaults |
| Role filter (AXTextArea, AXTextField, AXComboBox) | On | Host code |

**System permissions**

| Permission | UI |
|------------|-----|
| Accessibility | Badge: Enabled / Missing + deep link |
| Full Disk Access | Badge: Verified / Required for sentinels |

**Performance**

| Control | UI |
|---------|-----|
| Background serial queue | Toggle (on) |
| CPU hint | “Monitoring (0.2% CPU)” from host metrics |

---

## 7 · Visual system (arbiter pack)

Gemini mockups mix **dark vibrancy** and **light** variants. Ship strategy:

| Token | Dark HUD | Light HUD | Dashboard |
|-------|----------|-----------|-----------|
| Background | `ultraThinMaterial` dark | light material | match `jos-live` / void theme |
| Primary CTA | System blue / indigo | Same | Same |
| Staged | Amber pill | Amber | Orange accent |
| Verified | Green + check | Green | Green glow (subtle) |
| Muted text | Secondary label color | Gray 600 equiv | `--jos-muted` |

**Do not** replace locked teal agent with third-party “Ambient” infinity logo in ship builds; mockups are structural references only.

Typography: SF Pro; **PROPOSED ACTION** / section labels in small caps tracking.

---

## 8 · Engineering acceptance (UI)

| # | Criterion | Screen |
|---|-----------|--------|
| U1 | HUD shows exact source line for every proposal | HUD |
| U2 | Debounce prevents HUD while typing same line | HUD |
| U3 | Dismiss does not open Messages | HUD |
| U4 | After approve, HUD shows staged copy within 500ms | ARB-HUD-05 |
| U5 | Dashboard filter “Staged” only shows `staged_handoff` | DSH |
| U6 | Verified cards show verify source string | DSH |
| U7 | Settings changes debounce without restart | SET |
| U8 | Permission badges match macOS actual status | SET |

---

## 9 · Build order (product-led)

1. **Vertical slice UI on fake data** — HUD + one card in dashboard (React prototype or Swift shell).  
2. **E2 parse + E3 handoff** — real proposals; HUD bridged from brain events.  
3. **E1 arbiter** — replace fake deltas with AX events.  
4. **E4 sentinels** — verified state on dashboard.  
5. **E5 native HUD** — move overlay from Electron/web if needed for focus/CPU contract.

Jira epics: see [`TRACKING_JIRA_AND_GIT.md`](./TRACKING_JIRA_AND_GIT.md).

---

## 10 · Changelog

| Date | Change |
|------|--------|
| 2025-12-08 | Initial spec from arbiter-v1 mockup pack (9 screens). |
| 2025-12-08 | Live path: `LocalEventArbiter` → `POST /os/capture/arbiter` → `parseImperativeLine` → handoff loop. |
| 2025-12-09 | **Beta gate:** Notes **Pull** is sufficient for release QA (JOS-35); live AX required only for auto line-watch, not for handoff slice. |