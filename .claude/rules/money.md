---
paths:
  - "backend/src/modules/ledger/**"
  - "backend/src/modules/payments/**"
  - "backend/src/modules/expenses/**"
  - "backend/src/modules/payroll/**"
  - "backend/src/modules/incentives/**"
  - "backend/src/modules/reports/cash-close*"
  - "frontend/src/modules/money/**"
  - "frontend/src/modules/payroll/**"
  - "frontend/src/modules/expenses/**"
  - "frontend/src/pages/finance/**"
---

# Money, cash places and payroll — read BEFORE changing

A mistake here loses money and cannot be undone later. Before touching the code
read `docs/agents/money/cash-model.md` (rule 0 + six rules + scenario table),
`docs/agents/money/README.md`, and for pay `docs/agents/payroll/README.md`.

Most often broken:
- A cash ledger row gets its actor (`createdById`) — otherwise the money lands in
  the main drawer with no owner.
- Only a cashier receives money (`isCashReceiver`); the owner never touches the
  shared workshop drawer (`isCashierHeld`). A new action checks BOTH.
- A closed day's cash is never edited (`LedgerService.post` → `assertCashDayOpen`) —
  corrections link to the close instead.
- Pay settings change only through `PayrollService.updateCompensationPlan` /
  `PayRateChangeService`; bonuses/penalties go to `payroll_adjustments`, and every
  sum filters `cancelled_at IS NULL`.

When a cash rule changes — first the table in `cash-model.md`, then
`backend/src/modules/ledger/cash-scenarios.int.spec.ts`. That `.int.spec` does not
run in CI: `docker compose up -d postgres`, then `cd backend && npm run test:int`.
Fast guards (no Postgres; `.int.spec` is excluded by default):
`npx jest src/modules/ledger src/modules/expenses src/modules/payroll`.
