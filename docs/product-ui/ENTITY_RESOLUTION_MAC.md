# Entity resolution — Mac host contract

**Principle:** Names are resolved **on the Mac**, not in git. The brain stores **intent** (`recipient` token from Notes/rules/LLM). The **host** maps tokens to Contacts before handoff.

## Pipeline

```text
Notes line → brain ingest (recipient: "Sister", draft body)
    → Approve handoff
    → Desktop calls resolveHandoffRecipient("Sister")
    → Contacts: relation label / name search → displayName + phone
    → sms:{phone}&body=… (or sms:&body=… if unresolved)
    → User sends in Messages → Mark sent → Verified
```

## Permissions

- **Contacts** — `NSContactsUsageDescription` on first handoff resolve (one-time prompt).
- **Automation** — Notes pull (unchanged).
- **No** committed name tables for production users.

## Kinship

Tokens like `Sister`, `Mom` map to **CNContact relation labels** on contacts that declare that relation to you.

## Fallback

If Contacts denies or no match: same as today — draft body prefilled, you pick thread. Jos does not invent phone numbers.

## Demo / CI

`packages/shared/src/config/entity_aliases.json` has **empty** `entries`. Tests title-case names only. Optional demo overrides live only in unit tests, not in repo config.