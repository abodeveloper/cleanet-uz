---
name: docs-audit
description: Audit docs/agents against the code — classify every unit, find stale claims, propose a split. User-invoked.
disable-model-invocation: true
---

# Docs audit (docs/agents ↔ code)

Goal: EVERY unit of a doc (a heading or a bold rule paragraph) lands in exactly
one bucket and stands on code evidence. The code is the only source of current
behavior. This skill produces an AUDIT and a PLAN only; files change after the
owner approves the plan.

Files to audit: `$ARGUMENTS` (empty — everything in `docs/agents/`).

## Steps
1. **Mechanical check — the script.** Run `node scripts/docs-refs.mjs`. It reports in
   about a second which backticked paths and identifiers no longer exist in the
   code. Never hand this to agents.
   Done: you hold the list of missing references.
2. **Group.** Split the files by DOMAIN into groups of 1 000–1 800 lines (one
   module's docs together). Done: every file is in exactly one group.
3. **Fan out.** One `general-purpose` agent per group: `model: sonnet`, background,
   all in ONE message. Brief = the template below + the group's files + the lines
   of step 1 that belong to those files. Done: every agent wrote its report file.
4. **Merge.** From the reports build one table: bucket counts, STALE (with code
   evidence), REDUNDANT (with where it lives), ADR candidates, proposed files. A rule
   proposed into two files — pick one. Done: every doc's unit count equals its rows
   in the table (no silent loss).
5. **Present.** Table, file tree with line estimates, every REDUNDANT and STALE item
   with an ID — for the owner's approval. No file is touched.

## Buckets
- **ACTIVE_INVARIANT** — a rule/limit not obvious from code, confirmed by code or a guard spec.
- **ACTIVE_REFERENCE** — useful context not obvious from code.
- **DECISION_WHY** — mostly the "why": what it was before, what was rejected → ADR.
- **REDUNDANT** — already said by code, types, schema, `AGENTS.md` or another doc.
- **STALE_OR_CONTRADICTS_CODE** — a missing name/column/endpoint, the code does
  something else, or a later paragraph of the same doc supersedes it.
A mixed unit gets its dominant bucket plus a "+why" mark (rule stays, rationale to ADR).

## Agent brief template
> READ-ONLY. Your files: <list>. Every `##`/`###` heading and every paragraph that
> starts with `**bold**` is one unit; put each in exactly ONE bucket above. For each
> unit confirm at least one claim in the code as `path:line` (if you could not —
> UNVERIFIED, never a guess). Mechanical result (names missing in code): <step 1
> lines> — do not re-check them; check MEANING: counts, defaults, "only X",
> "always Y". Read files with the Read tool; search several names in one
> `git grep -n -e A -e B`. Split proposal: by code path, 100–250 lines (cap 350),
> each file with «Applies to / Guard specs / Last verified». Report:
> `<scratchpad absolute path>/audit/<group>.md` (Audit table, STALE, REDUNDANT,
> DECISION_WHY, Proposed files); reply ≤ 150 words.

## Checks after a split (once the owner approves)
- Coverage: every original unit → a new file, `docs/decisions/`, `docs/legacy/`, or
  the approved drop list (`docs/audit/<date>/trace-*.md`).
- `node scripts/docs-refs.mjs` green; remove fixed names from
  `scripts/docs-refs.baseline.txt`.
- Token preservation across languages: backticked names, numbers and «…» UI strings
  of kept units exist in the new files (`scripts/docs-tokens.mjs`).
- `cd backend && npx jest src/agent-docs.spec.ts` plus the touched modules' specs.

## Gotchas
- `backend/src/modules/sms/customer-sms.spec.ts` reads `docs/agents/eskiz-sms-rules.md`
  as a FILE — it stays at that path (or moves together with the spec, said openly).
- Docs never copy a count or a list from code — point to the source symbol
  (`checks()`, `CUSTOMER_SMS_KINDS`): most of the ~80 stale claims of the 2026-11-30
  audit were such copies.
- Give agents the FULL absolute scratchpad path — it is session-specific.
- Cost: 8 Sonnet agents ≈ 4.3 M tokens and ~20 min (2026-11-30). For a small change,
  audit only the touched docs.
- Agent docs are English; user-facing strings stay Uzbek in «…»; use
  `docs/agents/glossary.md` terms.
- A `.claude/rules` file created mid-session does not load in that session — check
  in a fresh one (`docs/agents/harness.md`).
