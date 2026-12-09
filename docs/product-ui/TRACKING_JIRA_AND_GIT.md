# Product UI — what to track in Git vs Jira

**Audience:** You + any contractor touching Mac host or desktop shell.  
**Principle:** **Git** holds truth that must diff and ship with code; **Jira** holds commitments with dates, owners, and QA exit criteria; **neither** for throwaway exploration.

---

## Always in Git

| Artifact | Why | Location |
|----------|-----|----------|
| Final / north-star mockups | Versioned references for PR review | `assets/product-ui/arbiter-v1/mockups/` |
| Screen IDs + state mapping | Prevents “build the wrong HUD” | `assets/product-ui/arbiter-v1/README.md`, `docs/product-ui/DESKTOP_UI_SPEC_ARBITER_V1.md` |
| Design tokens & CSS variables | Ship with desktop | `apps/desktop/src/windows/*.css`, `global.css` |
| Shared loop / proposal types | API + clients must match | `packages/shared/src/` |
| Architecture locks | Arbiter scope vs Reyn | `docs/OS_ARCHITECTURE.md` |
| Host implementation | AX debounce, allowlist, panels | `apps/macos/` |
| Tests for parse, handoff, verify | Regression safety | `apps/api/src/services/*.test.ts` |
| Visual regression captures (optional) | CI or manual before release | `tests/visual/` |

**Rule:** If a reviewer needs it to approve a merge, it belongs in git.

---

## Use Jira (epics + stories)

Create tickets when work has **clear done**, **cross-file impact**, or **permission / App Store risk**. Use **one epic per pillar**, not per mockup.

### Epic template (JOS or your OS project)

| Epic | Done when | Stories (examples) |
|------|-----------|-------------------|
| **E1 · Local Event Arbiter (Mac host)** | Debounced AX on allowlisted apps; CPU idle &lt; 0.5%; events POST to brain | Allowlist UI wiring; background queue; pasteboard co-trigger; integration test harness |
| **E2 · Imperative parse** | Notes active-line → proposal with checkbox/tense gates; no proposal on ambiguous text | Rule table in shared; API tests for Kayode/Sarah fixtures |
| **E3 · Staged handoff + execute** | Approve opens Messages/Mail without closing loop | `handoff_assist` proposal kind; URL schemes; loop phase `staged_handoff` |
| **E4 · Local sentinels** | Verify close via opted-in `chat.db` or manual chip | FDA UX + consent copy; sentinel job; fallback “Mark sent” |
| **E5 · Floating HUD shell (native)** | Non-activating panel matches ARB-HUD-01…05 behavior | NSPanel; SwiftUI layout; keyboard shortcuts; bridge to brain |
| **E6 · Desktop dashboard alignment** | Work view shows same states as ARB-DSH-06/09 | State pills; filters; staged banner |
| **E7 · Arbiter settings (ARB-SET-07)** | User can set debounce + apps + see permission badges | Settings route in desktop or macOS prefs extension |

**Story granularity:** One shippable slice (e.g. “HUD dismiss marks candidate dropped”) or ≤3 days of focused work.

**Linking:** Jira description should cite **Screen ID** (`ARB-HUD-01`) and mockup path — not paste full images into Jira if they’re in git.

### QA / release gates (Jira sub-tasks or checklist)

- Kayode Notes → Messages vertical slice end-to-end  
- Debounce: no proposal mid-typing (1.5s default)  
- HUD does not steal focus from Notes  
- Staged handoff does not mark loop closed on open alone  
- Sentinel off: manual verify still works  

---

## Prefer Git only (no Jira)

| Work | Why skip Jira |
|------|----------------|
| Single-component CSS polish (spacing, font weight) | Tracked by PR; mockup ID in commit message is enough |
| Copy tweaks on one screen | Same |
| Refactor with no behavior change | PR + tests |
| Updating mockup README index | Docs PR |
| Spike branches thrown away in &lt;1 day | Branch name + optional `docs/spikes/` note |

**Optional middle ground:** GitHub issue for **bugs** (crash, permission regression); Jira only if it blocks a milestone.

---

## Neither (lightweight)

| Activity | Where to note |
|----------|----------------|
| One-off Gemini / Figma explorations not chosen | Delete or keep outside repo; don’t index |
| Meeting opinions (“maybe pink HUD”) | Not tracked until a mockup lands in `assets/product-ui/` |
| Competitor screenshots | Research doc or personal folder — not product UI truth |

---

## Suggested workflow

```text
Mockup lands in assets/product-ui/  →  Screen ID in README
        →  Spec section in DESKTOP_UI_SPEC_ARBITER_V1.md
        →  If new capability: Jira epic/story under E1–E7
        →  Implementation PR links Jira + Screen ID
```

When **arbiter-v1** mockups change the **state machine** (new phase, new proposal kind), update **git spec first**, then add or extend a Jira story — not the other way around.