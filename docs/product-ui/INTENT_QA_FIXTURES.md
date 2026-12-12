# Intent engine QA fixtures (founder)

Use with **Pull from Notes** or live watch. Requires `ANTHROPIC_API_KEY` for LLM paths (`ARBITER_LLM_INTENT=1`).

| Note text | Expected path | Expected UI |
|-----------|---------------|-------------|
| `Remember to send my sister $300…` (+ Canva size in same note) | Rules → handoff + companion task | Message Sister · **Also from this note:** Canva card |
| `- [ ] text Kayode to check on the arbiter fix` | Rules → handoff | Message Kayode |
| `Finish Canva birthday card 1540 x 1750` | LLM → `reminder_task` | Approve task + hypothesis |
| `https://zillow.com/...` only | Heuristic `url_only` | No loop; may buffer |
| `groceries and errands tomorrow` | Rules miss → buffer | Toast: saved to context |

Log results in `docs/DOGFOOD_JOURNAL.md` (one line per day).