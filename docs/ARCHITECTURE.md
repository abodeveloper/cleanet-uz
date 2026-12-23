# Architecture — current-state map

Applies to: `backend/**`, `frontend/**`, `mobile/**`, `website/**`, `deploy/**`
Guard specs: `backend/src/agent-docs.spec.ts`
Last verified: 2026-11-30

Only what is verified in the code. When a part changes, update this map; rules and
the "why" belong in `docs/agents/<domain>/`, not here.

## Packages
| Package | Stack | Role |
|---|---|---|
| `backend/` | NestJS 11, TypeORM 0.3, PostgreSQL 16 | REST API, SSE stream, cron jobs, Telegram webhooks |
| `frontend/` | React 19, Vite 8, Tailwind 4, Shadcn UI, react-query | Staff web app and the customer cabinet (`/tg/:companyId`) |
| `mobile/` | Expo 54, RN 0.81, NativeWind | Staff app (development frozen) |
| `website/` | Next 16 | cleanet.uz marketing site |

No workspaces: each package installs separately with its own `package-lock.json`.

## Shared code
- `mobile/` uses the web's `frontend/src/modules/*` (API calls, zod, types,
  react-query hooks) and `frontend/src/i18n/locales` through Metro aliases — no
  copies (`mobile/metro.config.js`). That is why `modules/*` never imports web UI.
- Drift-guard specs read a neighbouring package's source as TEXT (a frontend spec
  reads backend/mobile files). CI and the Docker build use a full checkout.

## Backend
- `src/modules/` — domain modules (orders, money, payroll, attendance, bot …).
  The orders module is split by stage — `docs/agents/orders/README.md`.
- `src/common/` — shared layer: `enums`, `settings` (company settings and their
  pure rules), `permissions`, `outbox`, `context` + `interceptors` (tenant), `utils`.
- `src/entities/`, `src/migrations/`, `src/data-source.ts`.
- Multi-tenant: one database, one schema, `company_id` on every table.
  `TenantInterceptor` puts company, actor, IP and device into `TenantContext`
  (AsyncLocalStorage) at the start of each request. The company the super admin
  belongs to is the platform's own and is never counted as a customer
  (`backend/src/common/services/platform-tenant.service.ts`).
- Events: an `order_activity_logs` row and an `event_outbox` row are written in one
  transaction; consumers (notifications, quality call, sales conversion) run from
  the queue.
- Writes are queued per order and per person (`SerialWritesInterceptor`), repeated
  creates answer once — `docs/agents/orders/split-and-repeat.md`.
- Money: the `ledger_entries` ledger (every cash row carries its cash place, `place_id`).

## External services
Telegram (platform bot — staff; company bot — customers), Eskiz (SMS), Click
(payments), Gemini / Claude / DeepInfra (AI), Zadarma (telephony), Meta (Instagram
Direct), Traccar (GPS trackers), OSRM and Nominatim (routing and addresses).

## Deploy
- `deploy/docker-compose.yml`: `postgres`, `backend`, `web`, `website`,
  `traccar-db`, `traccar`, `tracker-relay`; Caddy routes `/api/*` to the backend and
  the rest to web/website (`deploy/Caddyfile`).
- The backend container runs `migration:run -t each` on every start, then the
  server (`backend/docker-entrypoint.sh`).
- Push to `master` → CI tests and builds → SSH runs `deploy/ci-deploy.sh` (backup,
  `git reset --hard`, `docker compose up -d --build`, health check). Details:
  `deploy/README.md`, `deploy/README-CI.md`.

## Local development
- Postgres: the root `docker-compose.yml` (port 5433, database `cleanet_erp`).
- The frontend dev server proxies `/api` to `VITE_API_PROXY_TARGET` (default
  `http://127.0.0.1:3000`).
