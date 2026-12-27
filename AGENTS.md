# Cleanet — agent guide

Multi-tenant SaaS ERP for carpet/textile cleaning companies (brand «Cleanet»; no
"ERP" in the name on purpose). This file is an INDEX: only repo-wide rules and
bans CI does not catch. Domain rules and their "why" live in `docs/agents/` —
before starting, open your domain's doc from the table below. Agent docs are
English; the product is Uzbek — `docs/agents/glossary.md` maps UI terms to doc
terms and code. A code comment citing «CLAUDE.md «X»» means section X, now under
`docs/agents/` (`grep -rn "X" docs/agents`).

## Layout
Monorepo, NO workspaces — each package has its own `package-lock.json`.
**Node 22** (same as CI; `nvm use 22`).
- `backend/` — NestJS 11, TypeORM 0.3, PostgreSQL 16, jest 30. Every table has
  `company_id`, taken only from the token.
- `frontend/` — React 19, Vite 8, Tailwind 4, Shadcn UI, vitest 3.
- `mobile/` — Expo 54, RN 0.81; own guide `mobile/AGENTS.md`. FROZEN.
- `website/` — cleanet.uz, Next 16. `deploy/` — production. `brand/` — logos.
Map: `docs/ARCHITECTURE.md`.

## Commands
Run `npm ci` in each package first. Local `.env` — from `backend/.env.example`; the
root `docker compose` Postgres listens on 5433, hence `DB_PORT=5433`.

Backend (`cd backend`):
- `npm test` — unit + drift-guard specs (`.int.spec` excluded, no database)
- `npx jest <path>` — one spec/folder (`.int.spec` excluded by default). One int
  spec: `npx jest <file> --testPathIgnorePatterns=/node_modules/` (path BEFORE the flag)
- `npm run test:int` — real Postgres (first `docker compose up -d postgres` at the
  root), separate database `TEST_DB_NAME`
- `npm run build` — `nest build` (typecheck) + AI sync guards in prebuild
- `npm run lint:check` or `npx eslint <file>` — check only. `npm run lint` WRITES
  the whole folder (`--fix`); the baseline has ~6 000 errors (no lint in CI) — look
  only at files you touched
- `npm run start:dev`; `npm run migration:show | migration:generate | migration:run`

Frontend (`cd frontend`):
- `npm test` — vitest; `npx vitest run <path>` — one spec
- `npm run check:i18n` — keys in all four locales; `npx tsc -b` — typecheck
- `npx eslint <file>` (the full `npm run lint` baseline has ~160 errors)
- `npm run build` — i18n + vitest + tsc + vite (exactly what CI runs)
- `npm run dev`

Website (`cd website`): `npm run build`, `npm run typecheck`.

Agent docs: `node scripts/docs-refs.mjs` — do the docs' code names exist;
`bash scripts/agent-harness-check.sh` — sandbox/hook/Codex check (your own terminal).

CI (`.github/workflows/ci-cd.yml`): backend `npm test && npm run build`, frontend and
website `npm run build`. `.int.spec` does NOT run in CI.

## Workflow
- **No direct commit or push to master** — a push to master is a production deploy
  (CI `deploy` job). Flow: `git switch -c <type>/<name>` → commit (`feat(scope): …`)
  → push and PR → local checks → the agent merges it itself (`gh pr merge <n> --merge
  --delete-branch`; owner's decision 2026-12-01 — every PR, no separate approval).
  CI runs ONLY on the master push (owner, 2026-12-05: PR runs doubled the paid Actions
  minutes), so before merging run locally exactly what CI runs for each package you
  touched (backend `npm test && npm run build`, frontend/website `npm run build`) plus
  `test:int` for backend/migrations. After the merge watch the master run: red means
  no deploy — fix it at once in a new PR.
  In Claude Code `.claude/hooks/guard-master.mjs` blocks a direct master commit/push.
- Verify: the changed area's spec → the package `npm test` → `npm run build`. Touching
  cash, payroll or migrations — also `npm run test:int`.
- Prettier is backend-only and ~570 files do NOT conform: never format a whole
  folder — only files you wrote or edited (`npx prettier --write <file>`).
- UI change — LOOK at it (headless screenshot; a one-time animation must not stay on
  its first frame — `prefers-reduced-motion`).
- A new decision/rule goes to its domain doc under `docs/agents/`, with the date and
  the rejected alternative; rationale for several domains — `docs/decisions/` (ADR).
  This file stays ≤ 200 lines and ≤ 32 KiB (Codex cap) — guard
  `backend/src/agent-docs.spec.ts`.
- Docs never copy a count or a list from code — point to the *source* symbol
  (`checks()`, `CUSTOMER_SMS_KINDS`). Code names in backticks (`docs-refs.mjs`
  verifies them); a removed name — ~~`name`~~.
- Stale docs are not deleted — they move to `docs/legacy/`.
- Code comments say WHY (especially the rejected option); the code says WHAT.

## Repo-wide rules
- User-facing text is Uzbek; a new key goes into all four locales (`uz-latn`,
  `uz-cyrl`, `ru`, `en`). There is NO `uz-New` file — it is generated from `uz-latn`.
  `t()` has no working `defaultValue`.
- Order number «№ 12» (non-breaking space), never «#12»; SMS is the exception.
- Decisions are made on the SERVER; the frontend only shows/hides. Hiding a menu
  item is not protection.
- A configurable action (`COMPANY_ACTION_CATALOG`) needs four hookups:
  `@RequiresAction`, `role-access.ts`, notification recipients, the AI knowledge
  base. Text never names the role (`docs/agents/permissions-and-rules.md`).
- `frontend/src/modules/*` never imports web UI — mobile uses the same files.
  No new mobile work (owner's decision, 2026-11-01).
- CI guards catch most domain rules; when a guard is red, do not delete it — read
  the domain doc.

## Data-breaking bans (CI does not fully catch)
- Local `DB_SYNCHRONIZE=true` HIDES a forgotten migration; production runs
  `migration:run` on every start. A new entity enum value needs a migration with
  `ALTER TYPE … ADD VALUE IF NOT EXISTS`; `down()` never removes it.
- A migration file exports only the class; a migration already applied is never
  edited — write a new one.
- A cash ledger row gets its actor (`createdById`); only a cashier receives money;
  a closed day's cash is never edited.
- Cash rules change TOGETHER with the table in `docs/agents/money/cash-model.md` and
  `backend/src/modules/ledger/cash-scenarios.int.spec.ts` (an `.int.spec` — run it
  yourself).
- Pay settings change only through `PayrollService.updateCompensationPlan` /
  `PayRateChangeService`.

## Do not touch without approval
- `deploy/`, `.github/workflows/` — production and CI.
- Adding/upgrading dependencies. Pinned: mobile `react@19.1.0` / `react-native@0.81.5`
  (Metro gives shared modules the mobile React); frontend `.npmrc`
  `legacy-peer-deps` (OpenUI ↔ zustand@5).
- Paid / production-touching: `npm run ai:eval`, `npm run ai:dialogs` (real model),
  `npm run dev:prod` (production API), `npm run db:reset` and `db:seed-*`.
- Secrets: `.env`, `scripts/.qa-tokens.json`, `backend/storage/` (call recordings —
  personal data).
- Face models are not in the repo — `npm run face:models` (38 MB).

## Docs
| Doc (`docs/agents/`) | When to read |
|---|---|
| `glossary.md` | Before writing any doc; when a UI term must map to code |
| `ui/` (`ui/i18n-brand.md`, `ui/components.md`, `ui/phone.md`, `ui/login.md`, `ui/text.md`, `ui/home-pages.md`) | Brand, alphabets, fonts; shared UI parts (`InfoCallout`, `DetailPage`, `EmptyState`); phone screens; login page; home pages by role |
| `ai-assistant/` | AI assistant: providers, usage limits, insights, tools, actions — start at `ai-assistant/README.md` |
| `permissions-and-rules.md` | Configurable action permissions, manager permissions, internal rulebook |
| `workshop/` | Labels, handover, slots, warehouse, timings, readiness |
| `orders/` | Order type, urgent, ready-by date, list, terminal items, loss cases |
| `logistics/` | Time windows, route, trips, dispatch, customer pin, service area |
| `vehicles/` | Trackers, engine control, vehicle ↔ driver, zones, vehicle page |
| `notifications/` | Activity log, outbox, topics, message copy, customer journey |
| `money/` | Cash model (SINGLE source), cash places, day close, owner account |
| `payroll/` | Pay, employee account, incentives, sealing, payday, rewash |
| `attendance/` (`attendance/rules.md`, `attendance/kiosk-and-screens.md`) | Attendance rules; kiosk, screens, notifications |
| `customer-bot/` | Customer Telegram bot and its AI |
| `customer-cabinet/` | Customer cabinet (Mini App + web), family, announcements |
| `sms/`, `eskiz-sms-rules.md` | Customer SMS, cabinet login code, promo SMS; the Eskiz contract |
| `leads/` | Lead inbox, people and stages, results, marketing, Instagram |
| `auth.md` | Face login, device sessions |
| `platform.md` | Super admin, company purge, uploads |
| `harness.md` | `.claude/**`, `.codex/**`, `AGENTS.md`: sandbox, permissions, hook, Codex profile |

Mobile — `mobile/AGENTS.md`. Auditing docs against code and planning a split — the
`/docs-audit` skill.

Short rules Claude Code loads itself when a matching file is opened:
`.claude/rules/money.md`, `.claude/rules/migrations.md`, `.claude/rules/ai-knowledge.md`.
**Codex does not load them:** working on money, migrations/enums or the AI assistant —
read that file.

Also: `docs/ARCHITECTURE.md`, `docs/decisions/`, `docs/legacy/`, `deploy/README.md`
(server), `deploy/RELEASE.md` (release).
