# Agent Tree Template — SCDE District Financial Longitudinal App

## Purpose
Build a prototype application for the **State Department of Education (SCDE)** that ingests annual-report financial statements (districts by column), presents longitudinal visualizations, and projects next fiscal year values. Source data lives in `Auditing/` (Revenue/Expenditure FY2021-22 → FY2024-25).

## Orchestration Model
A **root orchestrator agent** dispatches phase agents in order. Each phase agent spawns one or more **worker agents**. After every phase, a **verifier agent** audits the outputs against the phase contract and blocks progression on failure. All agents use the same repo; hand-off is via committed artifacts referenced by path.

```
Root Orchestrator
├── Phase 1: Discovery (human-in-the-loop)
│   └── Verifier 1
├── Phase 2: Data Engineering
│   ├── Schema Worker
│   ├── Extraction Worker
│   ├── Normalization Worker
│   └── Verifier 2
├── Phase 3: Projection Modeling
│   ├── Model Worker
│   ├── Backtest Worker
│   └── Verifier 3
├── Phase 4: Design (uses Design skill)
│   ├── SCDE Style Worker
│   ├── Component Worker
│   └── Verifier 4
├── Phase 5: Application Build
│   ├── Frontend Worker
│   ├── Chart Worker (longitudinal + projection)
│   ├── API/Data-Layer Worker
│   └── Verifier 5
├── Phase 6: Documentation
│   ├── User Docs Worker
│   ├── Developer Docs Worker
│   └── Verifier 6
└── Phase 7: GitHub Publication
    ├── Repo Worker
    ├── CI Worker
    └── Verifier 7
```

---

## Global Contracts (apply to every agent)
- **Input contract:** each agent receives (a) phase goal, (b) paths to upstream artifacts, (c) acceptance criteria.
- **Output contract:** committed files + an `AGENT_REPORT.md` entry listing artifacts produced, decisions made, and deviations from the plan.
- **Self-verification:** agent must run its own smoke check before handing off (lint/tests/screenshot/etc.).
- **No scope creep:** agents must refuse changes outside their brief and surface them to the orchestrator.
- **SCDE style:** all user-visible output reflects the SCDE visual identity defined in Phase 4.

---

## Phase 1 — Discovery (Human-in-the-Loop)
**Agent type:** `general-purpose`
**Goal:** Resolve ambiguity with the SCDE stakeholder before any code is written.
**Must use `AskUserQuestion`** to confirm:
1. Which districts/columns are in-scope (all, or a subset?).
2. Projection horizon (next FY only, or multi-year?).
3. Projection method preference (linear, CAGR, ARIMA, auto-selected with confidence bands).
4. Required breakdowns (by object code, function, revenue source, cost center).
5. Audience (internal analysts vs. public-facing) — drives accessibility bar.
6. Export needs (CSV, PDF, print view).
7. GitHub target (org/repo name, public vs. private, branching model).

**Artifacts:**
- `docs/discovery/requirements.md` — answered questions + open items
- `docs/discovery/glossary.md` — SCDE/district terminology
- `docs/discovery/data-inventory.md` — inventory of files in `Auditing/`

**Verifier 1 checks:**
- All seven questions above have recorded answers.
- Data inventory matches actual filesystem contents.
- No unresolved `TBD` blocking downstream work.

---

## Phase 2 — Data Engineering
**Agent type:** `general-purpose`
**Goal:** Produce a clean, versioned longitudinal dataset from `Auditing/Statements/*.xlsx`.
**Workers:**
- **Schema Worker** — infers a canonical schema (district, fiscal year, statement type, object/function code, amount) from the four FY pairs; resolves column-drift between years.
- **Extraction Worker** — parses each Revenue/Expenditure workbook (districts are columns, line items are rows) into long-format records. Uses the `xlsx` skill.
- **Normalization Worker** — standardizes district names, reconciles codes against `chartOfAccounts.json`, flags outliers.

**Artifacts:**
- `data/processed/districts_longitudinal.parquet` (or `.json`)
- `data/processed/schema.json`
- `data/processed/quality_report.md` (missing cells, reconciliation issues)

**Verifier 2 checks:**
- Row counts reconcile: Σ(long-format) = Σ(source workbook totals) within tolerance.
- Every (district, FY, statement) triple resolvable to source cell.
- Schema validates against `schema.json`.

---

## Phase 3 — Projection Modeling
**Agent type:** `general-purpose`
**Goal:** Project next-FY values per district per line item with uncertainty bands.
**Workers:**
- **Model Worker** — implements method(s) chosen in Discovery; writes reusable Python module.
- **Backtest Worker** — holds out FY2024-25, trains on prior years, reports MAPE/RMSE per district and per object code.

**Artifacts:**
- `models/projection.py` (or `.js` if in-browser)
- `data/processed/projections_FY2025-26.json`
- `docs/modeling/backtest_report.md`

**Verifier 3 checks:**
- Backtest report present with error metrics per district.
- Projections are non-null for every in-scope (district, line item) pair.
- Method documented and reproducible from committed code + data.

---

## Phase 4 — Design (Design Skill)
**Agent type:** `general-purpose` — **must invoke the `design` skill**.
**Goal:** Produce an SCDE-branded visual system and high-fidelity mockups before any component code is written.
**Workers:**
- **SCDE Style Worker** — captures SCDE palette, typography, logo usage, accessibility (WCAG AA minimum), and encodes them as design tokens.
- **Component Worker** — mockups for: district selector, longitudinal chart (Revenue & Expenditure), projection overlay with confidence band, line-item drilldown, export controls.

**Artifacts:**
- `design/tokens.json` (colors, type scale, spacing)
- `design/mockups/` (annotated PNGs or Figma export)
- `design/style-guide.md`

**Verifier 4 checks:**
- `design` skill was invoked (trace in `AGENT_REPORT.md`).
- Contrast ratios computed and logged for every token pair in use.
- Every screen in Phase 5 scope has a mockup.

---

## Phase 5 — Application Build
**Agent type:** `general-purpose` (can use `preview_*` tools for verification).
**Goal:** Implement the prototype matching Phase 4 designs and consuming Phase 2/3 data.
**Workers:**
- **Frontend Worker** — React scaffold (align with existing `dashboard/` stack: Vite + React + Recharts/D3).
- **Chart Worker** — longitudinal line/area charts with projection overlay, confidence bands, and historical markers.
- **API/Data-Layer Worker** — loads processed data + projections; handles filtering by district/function/object.

**Artifacts:**
- `app/` (or extension of `dashboard/`) source tree
- `app/README.md` — run instructions
- Screenshots in `docs/screenshots/` captured via `preview_screenshot`

**Verifier 5 checks:**
- `preview_start` → app renders with no console errors (`preview_console_logs`).
- `preview_inspect` confirms tokens from `design/tokens.json` are applied.
- Longitudinal chart shows all FYs; projection visually distinct from historical.
- Screenshots committed.

---

## Phase 6 — Documentation
**Agent type:** `general-purpose`
**Goal:** Comprehensive, reproducible docs.
**Workers:**
- **User Docs Worker** — end-user guide, glossary, screenshots, FAQ.
- **Developer Docs Worker** — architecture, data pipeline, model methodology, local dev setup, deployment.

**Artifacts:**
- `README.md` (root)
- `docs/user-guide.md`
- `docs/architecture.md`
- `docs/data-pipeline.md`
- `docs/modeling.md`
- `docs/contributing.md`
- `LICENSE`

**Verifier 6 checks:**
- Every public module/function referenced in docs exists.
- Fresh clone + documented steps produces a running app (dry-run instructions validated).
- No broken internal links.

---

## Phase 7 — GitHub Publication
**Agent type:** `general-purpose` (uses `Bash` + `gh` CLI).
**Goal:** Publish to GitHub per Discovery-confirmed target.
**Workers:**
- **Repo Worker** — initializes remote, pushes branches, sets default branch, applies repo description/topics.
- **CI Worker** — adds GitHub Actions: lint, build, data-validation smoke test.

**Artifacts:**
- `.github/workflows/ci.yml`
- `.gitignore` (excludes `node_modules/`, raw XLSX if sensitive, local env)
- Pushed remote on the org/repo confirmed in Phase 1

**Verifier 7 checks:**
- `gh repo view` returns the expected repo.
- CI run on `main` is green.
- No secrets or raw PII committed (scan pass).
- **Explicit user approval obtained before pushing** (publication is a sensitive action).

---

## Verification Architecture
Each Verifier agent:
1. Reads the phase's **acceptance criteria** from this template.
2. Reads the worker's `AGENT_REPORT.md` entry.
3. Independently re-runs the smoke checks (does not trust worker self-report alone).
4. Writes a `VERIFICATION.md` entry with PASS/FAIL per criterion and evidence (command output, screenshot path, metric value).
5. On FAIL: blocks the orchestrator and returns a remediation brief to the responsible worker.

## Handoff Protocol
- Worker completes → writes report → Verifier runs → on PASS the orchestrator invokes the next phase with paths to the now-frozen artifacts.
- No phase may read artifacts from a phase still in-flight.

## Safety & Human-Gate Points
- **Phase 1:** human answers required before proceeding.
- **Phase 7:** human approval required before `git push` to the SCDE remote.
- Any agent encountering sensitive student/PII data must halt and ask the orchestrator; the prototype operates on district-level aggregates only.

## Template Usage
1. Copy this file into a new project root.
2. Replace SCDE specifics with the target state agency if reused.
3. Launch the Root Orchestrator with: *"Execute the agent tree defined in `AGENT_TREE_TEMPLATE.md`, starting at Phase 1."*
