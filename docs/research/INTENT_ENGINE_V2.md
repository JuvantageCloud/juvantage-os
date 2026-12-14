# Intent engine v2 (arbiter triage)

**Status:** Sprint v1 (Dec 2025)  
**Parent:** [`OS_CONTEXT_FIRST_PLAN.md`](../OS_CONTEXT_FIRST_PLAN.md)  
**Phase 1 gate:** [`product-ui/PHASE1_ARBITER_RELEASE_GATE.md`](../product-ui/PHASE1_ARBITER_RELEASE_GATE.md)

## Pipeline

```text
POST /os/capture/arbiter
  → Tier 0: parseBestImperativeLine (zero tokens, handoff loops)
  → Tier 1: passesArbiterHeuristicGate (junk only)
  → Tier 2: llmExtractIntent (when ARBITER_LLM_INTENT=1 and API key set)
       → send_message | send_email → handoff loop
       → reminder_task → task loop (proposal kind note)
       → else → bufferArbiterCapture (context fuse, ≤24h)
```

## Files

| Piece | Path |
|-------|------|
| Schema + heuristic gate | `packages/shared/src/intentExtract.ts` |
| LLM call + 5m dedupe | `apps/api/src/services/llmIntentExtract.ts` |
| Episodic buffer | `apps/api/src/services/arbiterContextBuffer.ts` |
| Ingest orchestration | `apps/api/src/services/osArbiterIngest.ts` |
| Env | `ARBITER_LLM_INTENT` (default `1`), requires live LLM key |

## QA

Founder fixtures: [`product-ui/INTENT_QA_FIXTURES.md`](../product-ui/INTENT_QA_FIXTURES.md).

## Phase 2 (in flight)

| Track | Status | Notes |
|-------|--------|--------|
| Entity resolution | **Mac Contacts** | `ContactsResolver` + `resolveHandoffRecipient` at handoff; empty repo alias table — see `ENTITY_RESOLUTION_MAC.md` |
| Ranked multi-proposal sheet | **v1 shipped** | Same-note companion task (Canva) + **Also from this note** in Close surface |
| Hypothesis on all surfaces | **Done** | HUD, Messages, Task `StructuredNoteSurface` |
| E7 settings remainder | **Debounce shipped** | Live badges + **Debounce window** slider in Settings → Arbiter (Mac host) |
| Liveness v1 (Gmail replied) | Backlog | `OS_CONTEXT_FIRST_PLAN.md` #2 |