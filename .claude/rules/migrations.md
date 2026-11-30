---
paths:
  - "backend/src/migrations/**"
  - "backend/src/entities/**"
  - "backend/src/common/enums/**"
  - "backend/src/data-source.ts"
---

# Migrations, entities and enums

The production container runs `migration:run -t each` on every start
(`backend/docker-entrypoint.sh`). Locally `DB_SYNCHRONIZE=true` is common —
TypeORM fixes the schema itself, so a forgotten migration is INVISIBLE LOCALLY and
breaks the action in production.

- A new value in an entity `enum:` → a migration with
  `ALTER TYPE ... ADD VALUE IF NOT EXISTS '<code>'`. `down()` does NOT remove the
  value (existing rows would become unreadable).
  Guard: `src/migrations/migration-enum-sync.spec.ts`.
- A migration file exports ONLY the migration class — TypeORM instantiates every
  export as a migration. Helpers go to a file without a timestamp prefix.
  Guard: `src/migrations/migration-exports.spec.ts`.
- A migration that already ran in a database is never edited — write a new one.
- A new `customer_id` column → add it to `CUSTOMER_REF_TABLES` (customer merge).
  A new MONEY table → add it to the company purge list (`OTHER_BUSINESS_TABLES`).
- A status/role/payment code changed in `common/enums` → the AI knowledge base too
  (`.claude/rules/ai-knowledge.md`).

Check: `cd backend && npx jest src/migrations`; for the real schema
`npm run test:int` (needs Postgres). `migration:run` / `migration:revert` — only
with the owner's approval.
