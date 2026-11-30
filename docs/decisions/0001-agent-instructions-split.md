# 0001 — Agent instructions: index + domain docs

- Date: 2026-11-30
- Status: accepted
- Decided by: project owner (approved the harness plan and the docs split plan)

## Context
Root `CLAUDE.md` was 8 210 lines (543 KB) and loaded in full on every session:
any task — cash, attendance, bot — dragged in every domain's rules. Codex never
saw it (there was no root `AGENTS.md`, and Codex caps instructions at 32 KiB).
Every new decision was appended at the end, so the file kept growing.

## Decision
- `AGENTS.md` is a short index (commands, workflow, one-line invariants, doc
  table), shared by both agents. `CLAUDE.md` contains only `@AGENTS.md`.
- Stage 1 (2026-11-30): the text moved VERBATIM into `docs/agents/<domain>.md`,
  cut at existing headings; a script proved every original line landed once.
- Stage 2 (same day, approved plan `docs/audit/2026-11-30/PLAN.md`): an audit
  classified 1 205 units against the code; the docs were rewritten into ~80
  English files of 100–250 lines (cap 350) by code path, with rationale moved to
  domain decision logs (`0003`–`0010`) and stale text fixed to match the code.
- Agent docs are English; user-facing strings stay Uzbek, verbatim, in «…».
  `docs/agents/glossary.md` maps UI term ↔ doc term ↔ code.
- Re-growth guard: `backend/src/agent-docs.spec.ts` (index size, pointer,
  file size cap, headers, no orphans, every cited doc path exists) and
  `scripts/docs-refs.mjs` (every backticked code name exists).
- Risky areas get `.claude/rules/*.md` — short pointers loaded when a matching
  file is opened.

## Rejected alternatives
- **Summarise into a shorter file** — sections carry "the owner rejected X"
  agreements; summarising loses exactly those, and rejected options return.
- **Keep one file** — fills the context every session; Codex never sees it.
- **`@docs/...` imports** — imports load eagerly and bring the size back.
- **Per-folder `AGENTS.md` files** — Codex only reads them when started inside
  that folder; a root session would not see them.
- **Uzbek agent docs** — the owner: keeping agent-facing docs in Uzbek is pointless;
  only the product text is Uzbek.

## Consequences
- The agent must open the domain doc itself — the `AGENTS.md` table and the path
  rules exist for that.
- Guard specs remain the main protection for rules.
- Phrases like «CLAUDE.md «X»» in old code comments refer to a section now found
  by heading under `docs/agents/`.
