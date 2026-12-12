# Phase 1 — Arbiter release gate (JOS-35)

**Goal:** Arbiter v1 is demo-ready on `main` without hand-holding the Brain.

**Who runs what:** Engineering automates UI + CI; **you** run the Mac checklist once and sign off in Jira.

---

## Automated (CI / repo)

- [x] Kayode parse + ingest + handoff unit tests (`imperativeParse`, `osArbiterIngest`, `osHandoffAssist`)
- [x] Verified filter shows arbiter loops with verify line (spec **U6**)
- [x] Episodic noise filter (`loginwindow`, etc.)

---

## You run once (~15 min)

**Prereq:** `git pull origin main`, `npm run dev:os:restart`, **Run** `JuvantageOSMac` in Xcode.

| Step | Action | Pass |
|------|--------|------|
| 1 | Notes: open note with `- [ ] text Kayode …` (or your sister line) | Note visible |
| 2 | macOS **Allow** when Jos asks to control **Notes** | Automation granted |
| 3 | Desktop → **Pull from Notes now (Step 3)** | Toast **Loop proposed** (not a generic error) |
| 4 | HUD or Open loops → **Handoff to Messages** | Messages opens with draft |
| 5 | Send (or skip) in Messages → **Mark as sent** | Toast success |
| 6 | Arbiter filter → **Verified** | Card shows **Verified (manual) ·** timestamp |
| 7 | Optional: Settings → note **Live watch** (AX may stay off on unsigned debug — OK for beta) | Document in Jira comment if off |

**Jira:** [JOS-35](https://juvantagecloud.atlassian.net/browse/JOS-35) **Done** (founder sign-off Dec 11 2026).

---

## Beta policy (locked for Phase 1)

**Arbiter capture for beta:** **Pull from Notes** + optional live watch after Xcode **Development Team** is set. Live AX is not a gate for marking JOS-35 done.

See [`DESKTOP_UI_SPEC_ARBITER_V1.md`](./DESKTOP_UI_SPEC_ARBITER_V1.md) changelog and [`apps/macos/README.md`](../../apps/macos/README.md).