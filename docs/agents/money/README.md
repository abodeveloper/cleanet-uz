# Money — cash places, day close, owner account

Applies to: `backend/src/modules/ledger/**`, `backend/src/modules/expenses/**`, `backend/src/modules/payments/**`, `backend/src/modules/reports/cash-close*`, `frontend/src/pages/finance/**`, `frontend/src/modules/money/**`
Guard specs: `backend/src/modules/ledger/cash-scenarios.int.spec.ts`, `backend/src/modules/ledger/money-places.spec.ts`, `backend/src/modules/ledger/cash-integrity.spec.ts`
Last verified: 2026-11-30

Read the file matching your change. Every cash rule lives in ONE file ([cash-model.md](cash-model.md)); the others link to it.
Pointer rule that loads on money paths: `.claude/rules/money.md`. Payroll rules: `docs/agents/payroll/README.md`.
Rationale for every rule: [ADR 0009](../../decisions/0009-money-attendance.md).

| File | When to read |
|---|---|
| [cash-model.md](cash-model.md) | Before ANY change to who may receive or give cash, expense approval states, closed-day corrections, shift handover; holds the scenario table tested by `cash-scenarios.int.spec.ts` |
| [places.md](places.md) | Touching cash places (main drawer, owner cash, bank, Click, card), transfers, opening balance, ledger rebuild, card/Click payment lines |
| [online-pay.md](online-pay.md) | Touching the customer's online payment: Click or Rahmat link, callback, provider choice, settlement |
| [../orders/split-and-repeat.md](../orders/split-and-repeat.md) | An advance when an order is split; the same payment sent twice |
| [day-close.md](day-close.md) | Touching «Kunlik yopish», shortage/reason/penalty, reopen/chain, staff-held money |
| [owner-and-screens.md](owner-and-screens.md) | Owner take/put money, «Olish mumkin», cash-flow; editing money screens, the guide, place history |
