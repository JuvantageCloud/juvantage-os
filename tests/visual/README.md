# Juvantage OS — visual UI tests

Captures **Desktop** and **Settings** at a fixed Mac window size for regression review and design QA.

## Setup (once)

```bash
npm install -D playwright
npx playwright install chromium
```

## Run

Start the stack, then capture:

```bash
npm run dev:os          # terminal A — Brain + UI
npm run test:visual     # terminal B — writes PNGs
```

Output: `tests/screenshots/YYYY-MM-DD/` (dated folder per run).

## What we snapshot

| File | Route |
|------|--------|
| `desktop-work.png` | Work (loops) — signed in |
| `settings-privacy.png` | `#desktop?settings=privacy` |
| `settings-plan.png` | `#desktop?settings=plan` |
| `settings-filters.png` | `#desktop?settings=filters` |
| `settings-developer.png` | `#desktop?settings=developer` |

Requires demo seed (`john@juvantage.com` / `demo1234`) and API on `http://127.0.0.1:3001`.

## UI audit checklist

See `UI_AUDIT.md` in this folder — update when fixing layout/theming gaps.