#!/usr/bin/env python3
"""Generate JOS Brain research paper (DOCX). Run: .venv-docx/bin/python tools/generate_jos_research_paper.py"""

from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "research" / "JOS_BRAIN_STATE_AND_MARKET_RESEARCH_2026.docx"


def add_heading(doc: Document, text: str, level: int = 1):
    doc.add_heading(text, level=level)


def add_para(doc: Document, text: str, bold=False, italic=False):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    return p


def add_diagram(doc: Document, title: str, body: str):
    add_para(doc, title, bold=True)
    p = doc.add_paragraph()
    run = p.add_run(body)
    run.font.name = "Courier New"
    run.font.size = Pt(9)


def add_table(doc: Document, headers: list[str], rows: list[list[str]]):
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Table Grid"
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = h
    for ri, row in enumerate(rows):
        for ci, val in enumerate(row):
            t.rows[ri + 1].cells[ci].text = val
    doc.add_paragraph()


def main():
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(1)
    section.bottom_margin = Inches(1)

    # Title
    t = doc.add_paragraph()
    t.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = t.add_run("Juvantage OS (Jos) Brain:\nCurrent, Pending, and Future State")
    r.bold = True
    r.font.size = Pt(22)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub.add_run(
        "A Technical–Strategic Research Monograph on the Obligation Close Engine,\n"
        "Competitive Position, Product Portfolio Integration, and Commercial Path\n"
    ).italic = True

    meta = doc.add_paragraph()
    meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
    meta.add_run(f"Juvantage Research · {date.today().isoformat()}\nClassification: Internal / Investor-ready draft\n")

    doc.add_page_break()

  # Abstract
    add_heading(doc, "Abstract", 1)
    add_para(
        doc,
        "Juvantage OS (“Jos”) is not a macOS replacement or a generic copilot. Its Brain is a "
        "hosted obligation engine: observe context → surface open loops → propose a close step → "
        "require explicit human approve → execute bounded side effects → verify completion. "
        "This paper documents the Brain’s implemented architecture (as of December 2026), pending "
        "engineering gates, and a five-year flagship thesis in which Jos becomes the shared "
        "control plane across Juvantage consumer apps (JUST™ suite, including Haven), Mac Desktop, "
        "and Teams deployments. Approximately eighty percent of claims trace to Juvantage private "
        "research (Rocq-checked models, internal architecture memos, and the shipping monorepo); "
        "twenty percent synthesizes public competitor positioning and market literature.",
    )

    add_heading(doc, "1. Introduction and Problem Framing", 1)
    add_para(
        doc,
        "Modern knowledge work fractures across mail, calendar, browser tabs, notes, and messaging. "
        "Users accumulate half-finished obligations: a Zillow listing saved in Notes with the intent "
        "to “send these listings to Mr. Kayode via Messages,” a certification portal left mid-form, "
        "or a boss email mentally marked “reply tonight.” Memory products journal what happened; "
        "inbox tools polish one channel; task managers require manual entry. Jos targets the gap: "
        "**finish what still owes you**, with machine assistance bounded by approve-to-act law.",
    )
    add_para(
        doc,
        "Illustrative capture (dogfood, December 2026): episodic fusion surfaced a Safari/Notes "
        "context containing a property URL (e.g., Zillow). The close surface drafted a proposed "
        "next step from front-window signals. The aggressive product bet—documented here as pending "
        "work—is to parse **in-note intent completions** (“remind me to send…”, “message Kayode…”, "
        "stalled at “send”) and promote them to actionable loops with modality routing (Messages, "
        "Mail, Calendar) without auto-sending.",
    )

    add_heading(doc, "2. Theoretical Foundation (Private Research, ~80%)", 1)
    add_para(
        doc,
        "Juvantage doctoral-grade research (Distinction Pass 3, 2026) formalizes three constraints "
        "that map directly onto product law:",
    )
    add_table(
        doc,
        ["Assignment", "Formal artifact", "Product binding"],
        [
            ["Kernel & runtime", "Ideal MAC SENI (SeniIdealMac.v)", "Approval grants mint on approve, consume once on execute; host holds signing key"],
            ["Perception physics", "Poisson Dark Room / eyes-off", "Idle ≥90s: stop ambient ledger; ears (connectors) remain"],
            ["Semantic objects", "SDO terminal (SdoTerminal.v)", "Close object is universal; layout hosts (Mac, Haven UI) are forgetful functors"],
        ],
    )
    add_para(
        doc,
        "Source: docs/research/doctoral/DISTINCTION_PASS3.md; artifacts/coq/. These are idealized "
        "models—not claims about shipped HMAC-SHA256 or SQLite concurrency—but they define the "
        "non-negotiable Brain contract.",
    )

    add_heading(doc, "3. Current State — Jos Brain Architecture", 1)
    add_heading(doc, "3.1 System topology", 2)
    add_diagram(
        doc,
        "Figure 1 — One Brain, many shells",
        """
                    ┌─────────────────────────────────────┐
                    │         JOS BRAIN (apps/api)        │
                    │  Loops · Context fuse · Proposals   │
                    │  Approve grants (SENI) · Connectors │
                    └──────────────┬──────────────────────┘
           ┌───────────────────────┼───────────────────────┐
           ▼                       ▼                       ▼
    Mac host (Swift)          Desktop WKWebView         Future: Teams
    Ambient + voice pill      Work / quick sheet        tenant + RBAC
    OsSensors → /ambient      approve / close           shared inbox
        """,
    )

    add_heading(doc, "3.2 Data model and loop machine", 2)
    add_para(
        doc,
        "Core entities: Loop (status open→proposed→approved→executing→done/dismissed), Proposal "
        "(draft→pending→approved→executed), ApprovalGrant (fresh→consumed), ContextSession/ContextEvent "
        "(fused episodic bundles), OsMailThread/OsCalendarItem (connector cache). Modality router "
        "assigns objectType (mail|form|calendar|clip|hint|unknown) with routerConf scoring.",
    )

    add_heading(doc, "3.3 Context pipeline (implemented)", 2)
    add_table(
        doc,
        ["Layer", "Mechanism", "Status"],
        [
            ["B — Eyes", "App+URL+title via macOS Automation; ambient ~60s; episodic on sheet refresh", "Shipped; Desktop sensors wired Dec 2026"],
            ["B — Portal (PLAT-FORM)", "Token+strict path/title gate; 30s dwell; form loops; portal_assist execute", "Phases A–D in monorepo; 119+ API tests"],
            ["A — Connectors", "Gmail + Google Calendar OAuth/demo; send/create on approve", "Shipped MVP"],
            ["C — Close", "propose→approve→execute→verify; portal does not auto-close on launch", "Shipped; Gmail path live in demo/oauth"],
            ["Closure proof", "Gmail confirmation + Calendar + confirm URL + manual mark-done", "Shipped Dec 2026"],
        ],
    )

    add_heading(doc, "3.4 Safety and trust boundaries", 2)
    add_para(
        doc,
        "Non-negotiables in code: execute requires consumed grant; portal_assist opens URL + clipboard "
        "only (no submit/payment/legal toggles); hint/unknown not approvable; PII-minimized audit "
        "(clipboard text not persisted). Privacy blocklist for banking/password managers.",
    )

    add_heading(doc, "3.5 Test and maturity", 2)
    add_para(
        doc,
        "Automated: 119 unit tests + 6 integration tests (@juvantage/api); portal intent, dwell, "
        "assist, closure, SENI grants. LLM: optional Anthropic adapter (draft polish, voice quick "
        "answer); demo mode without key. Honest grade: strong B+ as obligation triage engine; "
        "D-range as omnipresent autopilot until ranker + multi-host parity mature.",
    )

    add_heading(doc, "4. Pending State (Engineering Queue)", 1)
    add_table(
        doc,
        ["Workstream", "Gap", "Target outcome"],
        [
            ["Intent in Notes/Voice", "User types “remind me to message Kayode” — not parsed", "Intent slot extraction → loop kind + suggested channel"],
            ["Ranker", "Rules-only band scoring", "Learned ranker with quiet accuracy metrics"],
            ["LLM classify (opt-in)", "Deferred", "Cached host+title gate for token false positives"],
            ["Browser DOM extension", "URL-only limits", "Form field detect without framebuffer journal"],
            ["Teams container", "Personal-only tenant", "Shared inbox + owner + SLA audit"],
            ["Haven integration", "Local SwiftData only", "Jos API client for “finish this task” loops"],
        ],
    )

    add_heading(doc, "5. Future State — Flagship Control Plane", 1)
    add_diagram(
        doc,
        "Figure 2 — Jos at center of Juvantage portfolio",
        """
     JUST™ Consumer                    Juvantage OS (Jos Brain)
     ─────────────                     ───────────────────────
     Scan · KEEP · Line                Loops + Approve law
           │                                    │
           └────────── Haven (tasks/mood) ──────┘
                         │
              “Surface obligation” API
              “Complete with approve” SDK
                         │
     B2B: Launch+Care ────┴── Teams agency wedge (shared mail/SMS)
        """,
    )
    add_para(
        doc,
        "Flagship thesis: every Juvantage product exposes unfinished work upward; only Jos may "
        "propose execution; shells render modality-specific UI (Haven fox + jars, OS teal live "
        "rail, Haven task blocks). Revenue accrues to Brain seats (Personal Pro, Team desk, "
        "mid-market ACV), not per-app candy.",
    )

    add_heading(doc, "6. Haven Product Review and Jos Integration", 1)
    add_para(
        doc,
        "Haven (external repo: ~/Desktop/Projects/Haven, Xcode scheme Haven2.0) is a consumer "
        "productivity iOS app: timeline/tasks, goals, mood jars, gamification (crystals), "
        "Firebase auth/storage, StoreKit subscriptions, local SwiftData. AIInsightsView today "
        "generates heuristic on-device insights—not connected to Jos.",
    )
    add_heading(doc, "6.1 Complementary roles", 2)
    add_table(
        doc,
        ["Dimension", "Haven", "Jos Brain"],
        [
            ["Soul", "Fox, jars, avatar dresser, emotional return loop", "Approve law, audit, connectors"],
            ["Job", "Plan the day; mood; lightweight capture", "Close cross-app obligations"],
            ["Data", "Tasks, blocks, goals (SwiftData)", "Loops, proposals, grants (SQLite/Prisma)"],
        ],
    )
    add_heading(doc, "6.2 Integration pattern (recommended)", 2)
    add_para(
        doc,
        "Phase H1: Haven posts capture events (task text, deep link, optional location) to "
        "POST /os/capture/events with user token. Phase H2: Haven shows read-only “open loops” "
        "badge on home. Phase H3: approve deep-link into Juvantage OS Mac or lightweight "
        "Haven approve sheet calling portal_assist / reply kinds. Do not duplicate grant logic "
        "in Haven—host must call Brain.",
    )
    add_para(
        doc,
        "Source: docs/HAVEN_SOUL_DIRECTION.md; Haven2.0 codebase audit (Dec 2026).",
    )

    add_heading(doc, "7. Competitive Landscape (~20% External Synthesis)", 1)
    add_para(
        doc,
        "External sources include vendor sites and industry analyses (Rewind/Mem, Microsoft Recall, "
        "Reyn, Granola, Superhuman, Asana, Notion AI, Zendesk). Claims are comparative, not "
        "endorsements.",
    )
    add_table(
        doc,
        ["Competitor", "Primary job", "Detection", "Close / act", "Jos counter-position"],
        [
            ["Reyn (usereyn.com)", "Screen memory, journal, ask", "Always-on screen + cloud journal text", "Briefs; not obligation FSM", "We verify close; they remember"],
            ["Rewind / Mem", "Personal archive & recall", "Capture index", "Search/compose", "Cross-tool loops + approve send"],
            ["Microsoft Recall", "OS-level recall", "Screenshot timeline", "Copilot assist", "No default framebuffer; Teams-safe"],
            ["Granola", "Meeting notes", "Audio → notes", "Share notes", "Meeting → loop → calendar/mail verify"],
            ["Superhuman", "Mail speed", "Inbox only", "Send w/ user click", "Mail + portal + episodic fuse"],
            ["Asana / Linear", "Work tracking", "Manual/issue ingestion", "Status fields", "Detect inside mail/browser"],
            ["Zendesk / Intercom", "Tickets", "Support channel", "Agent workflows", "Personal context graph + SLA for agencies"],
            ["ChatGPT / Copilot", "General assistant", "Prompt", "Tool calls (expanding)", "Stateful loops + one-shot grants"],
        ],
    )
    add_heading(doc, "7.1 Component-level differentiation", 2)
    add_table(
        doc,
        ["Component", "Market norm", "Jos approach"],
        [
            ["Detection", "Full screen journal OR manual tasks", "Layered: connectors + ambient URL/title + clip + portal dwell"],
            ["Ranking", "Unread count / urgency heuristics", "Bands + presence boost + future learned quiet"],
            ["Proposal", "Chat completion", "Modality-templated proposals (mail, event, portal_assist)"],
            ["Authorization", "Implicit send", "SENI grant consume-once"],
            ["Verification", "User forgets", "Gmail/Calendar/confirm URL/multiple signals"],
        ],
    )

    add_heading(doc, "8. Revenue, Deployment, and Customer Motions", 1)
    add_para(
        doc,
        "Source: docs/JUVANTAGE_OS_SCOPE.md §7–9. ARR is subscription annualized across logos.",
    )
    add_table(
        doc,
        ["Motion", "ACV band", "Path to scale"],
        [
            ["Personal Pro", "$240–480", "PLG; dogfood; JUST funnel"],
            ["Team desk", "~$6k", "83 teams ≈ $500k ARR"],
            ["Mid-market agencies", "$15–30k", "~20 logos; primary company bet"],
            ["Enterprise", "$50–150k", "VPC/daemon upsell post-proof"],
        ],
    )
    add_heading(doc, "8.1 Deployment ladder", 2)
    add_para(
        doc,
        "MVP: SaaS Brain (apps/api) + Mac host + OAuth connectors. Growth: org tenant, RBAC, "
        "audit export. Trust: dedicated tenant. Enterprise: in-cluster daemon (upsell, not day-one).",
    )
    add_heading(doc, "8.2 Customer success & solutions engineering", 2)
    add_para(
        doc,
        "Pilot playbook (2–4 weeks): week 0 baseline on loop latency, reply-owed clear rate, "
        "owner coverage; enable shared inbox; weekly review of quiet accuracy. Solutions engineering "
        "owns connector scoping, retention policy, and approve audit exports—not custom one-off "
        "automation without grants. Success metric: % loops closed within SLA window vs baseline.",
    )

    add_heading(doc, "9. Intellectual Property and Competitive Moat", 1)
    add_para(
        doc,
        "Layers of protection: (1) Trademark: Juvantage®, JUST™, product names (Haven, Jos) — "
        "register marks used in commerce; (2) Trade secret: grant signing keys, ranking models, "
        "watched-domain accelerators; (3) Copyright: UI assets, Rocq proofs, docs; (4) Patents "
        "(counsel review): obligation FSM with linear approve tokens tying proposal modality to "
        "capability mask; multi-signal closure (mail+calendar+URL). Do not rely on “AI” as IP.",
    )
    add_para(
        doc,
        "Defensive posture vs incumbents: speed of iteration on close verification; Rocq-linked "
        "policy story for enterprise security reviews; explicit non-goals (no employee screen farm).",
    )

    add_heading(doc, "10. Investor Narrative and ARR Scenarios", 1)
    add_table(
        doc,
        ["Horizon", "ARR (illustrative)", "Milestones"],
        [
            ["0–6 mo", "$0–20k", "Dogfood; 1–2 design partners"],
            ["6–12 mo", "$50–150k", "8–25 team desks or 3–6 mid-market"],
            ["12–24 mo", "$400–600k", "Repeatable agency motion; case studies"],
            ["24+ mo", "$1M+ (stated founder goal)", "Expand connectors; Haven+Jos bundle SKU"],
        ],
    )
    add_para(
        doc,
        "Valuation heuristic (non-binding): 6–10× ARR for vertical SaaS with audit story → $500k "
        "ARR ≈ $3–5M enterprise value band (internal model).",
    )

    add_heading(doc, "11. Roadmap Synthesis", 1)
    add_table(
        doc,
        ["Quarter theme", "Deliverable"],
        [
            ["Now", "Portal PLAT-FORM + live UI + Desktop eyes; Gmail verify path"],
            ["+1Q", "Notes/voice intent slots; ranker v1; Haven capture API pilot"],
            ["+2Q", "Teams lite RBAC; first paid agency pilot; metrics board"],
            ["+3Q", "Optional LLM classify (opt-in); DOM assist extension; iOS remote client"],
        ],
    )

    add_heading(doc, "12. Conclusion", 1)
    add_para(
        doc,
        "Jos is deliberately not a memory company. It is a close company with a provable state "
        "machine, machine-checked idealizations of approve law, and a pragmatic detection stack "
        "that avoids hardcoded-only vendor lists. Haven and JUST™ remain acquisition and retention "
        "surfaces; Jos remains the economic and architectural center. Next critical product leap: "
        "turn passive captures (Notes URLs, partial intents) into proposed channels—Messages, "
        "Mail, Calendar—under the same approve gate that already governs portal assist and Gmail send.",
    )

    add_heading(doc, "References", 1)
    add_heading(doc, "Internal (≈80%)", 2)
    refs_internal = [
        "JUVANTAGE_OS_SCOPE.md — ARR, ICP, differentiation",
        "OS_ARCHITECTURE.md — Reyn comparison, layers A/B/C",
        "OS_BUILD_ROADMAP.md — phase completion",
        "FLAGSHIP_STAGED_PLAN.md — V1–V3 gates",
        "DISTINCTION_PASS3.md — Rocq SENI, Poisson, SDO",
        "HAVEN_SOUL_DIRECTION.md — Haven vs OS character lanes",
        "Monorepo apps/api, apps/macos, packages/shared — implementation truth",
    ]
    for r in refs_internal:
        doc.add_paragraph(r, style="List Bullet")

    add_heading(doc, "External (≈20%)", 2)
    refs_ext = [
        "Reyn — usereyn.com (screen memory product positioning, accessed 2026)",
        "Rewind AI / Mem — personal memory category (public announcements, 2023–2025)",
        "Microsoft — Windows Recall / Copilot+ PC documentation (2024–2025)",
        "Granola — meeting notes ambient AI (granola.ai)",
        "Superhuman — email client productivity (superhuman.com)",
        "Industry practice — Gartner/Forrester on AI trust & human-in-the-loop (general synthesis)",
    ]
    for r in refs_ext:
        doc.add_paragraph(r, style="List Bullet")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()