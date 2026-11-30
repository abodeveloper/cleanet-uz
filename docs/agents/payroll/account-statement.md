# Employee account: live balance, statement, pay period

Applies to: `backend/src/modules/payroll/account-statement.ts`, `backend/src/modules/payroll/payroll-math.ts`, `backend/src/modules/payroll/payroll.service.ts`, `backend/src/modules/payroll/payroll.controller.ts`, `backend/src/common/utils/payout-rhythm.util.ts`, `frontend/src/modules/payroll/account-statement.ts`
Guard specs: `backend/src/modules/payroll/account-statement.spec.ts`, `backend/src/modules/payroll/live-balance.spec.ts`, `backend/src/common/utils/payout-period.spec.ts`, `backend/src/modules/payroll/pay-compute-cost.spec.ts`, `frontend/src/modules/payroll/account-statement.spec.ts`, `frontend/src/modules/payroll/period-summary.spec.ts`, `frontend/src/modules/payroll/fixed-daily-blocks.spec.ts`
Last verified: 2026-11-30

Screen layout for the same data is in [account-screens.md](account-screens.md).
Why the account is live and shown as a statement:
[ADR P1](../../decisions/0003-payroll.md#p1-live-balance-and-automatic-sealing),
[ADR P2](../../decisions/0003-payroll.md#p2-employee-account-as-a-monthly-statement).

## Balance is live

Balance = **accrued + `pending` + out-of-pocket expenses − paid**:

```
accrued  payroll_entries (FINALIZED) + payroll_adjustments
pending  computeEmployeePay(open window, includePaid = false)
```

(`payroll-math.ts` → `computeAccountBalance`.) This is the full formula; other docs
carry only a one-liner.

## `pending` is a full term, not an indicator

`pending` is a full member of the formula. Never subtract a penalty on the event
day while accruing pay only at period close ("minus today, plus at month end"): a
daily-paid worker would show 0 after working, or a NEGATIVE balance after a penalty
("worker owes") while the cashier actually owes them money. The open formula in the
detail view also shows `pending` (only when non-zero), otherwise someone adding the
terms would get a number different from the balance.

## Closing does not change the balance

Closing only moves `pending` to `accrued` (an accounting stamp). The cashier can pay
any day without waiting for the close, and the advance mechanism of
`employee_payments` settles at month end by itself. Guards: `live-balance.spec.ts`,
`payroll-close-scheduler.spec.ts`.

## Open window: `resolveOpenPeriod`

- The window runs from the day after the last sealed PERIOD through today — the next seal covers exactly this range, so the balance does not jump after a seal.
- If nothing is sealed, it starts at the start of the PREVIOUS month (not the current one): otherwise on the 1st of every month, until auto-close seals last month, last month's base pay would silently drop out of the balance. It deliberately goes no further back — months before the system was adopted are money already paid outside.
- With several pay groups, the window opens at the MIN (the most-lagging group), never MAX (`SEALED_PAY_GROUPS`): otherwise days fall into the gap between two documents and are neither in `accrued` nor in `pending`. Widening is SAFE: `computeEmployeePay` excludes each worker's sealed days via `isBusinessDayCovered`, and variable pay has no lower bound.
- Single-worker (`worker`) closes do not shrink the window and pass the `isBusinessDayCovered` filter.
- The list and the detail view read ONE window (`pendingByWorker`) — two windows would make balances disagree.

Guard: `live-balance.spec.ts`.

## Single source and endpoints

Backend: `modules/payroll/account-statement.ts` (`buildAccountStatement`,
`reconcileEvents`) and `PayrollService.getStatement`:
`GET /payroll/accounts/:id/statement`, `GET /payroll/me/statement`, `?month=YYYY-MM`.
Frontend window: `frontend/src/modules/payroll/account-statement.ts`; screens
`AccountStatementView` (web) and `AccountStatementList` (mobile).

## Statement invariant

**Month start + rows = month end; in the current month, month end = the employee's
balance, to the sum.** The month start is NOT computed directly: it is
`balance − Σ(all rows after the month start)`. The account and the statement read from
one place (`loadAccountCore`).

- Work is split per day with `computeEmployeePay(..., { collectDays: true })` (`dayWork`): variable pay goes to the day the order was CLOSED, the daily rate to the day worked. Work closed before the window but still unpaid is written to the window START.
- Days of a sealed month are recomputed and the total is forced to the sealed sheet's sum; the difference is a separate «Oylik varaqadagi tuzatish» row (`reconcileEvents`). Hiding the difference would silently detach the statement from the balance.
- The oldest month is the first month of employment, the joined month OR the oldest record (`firstMonth`).

Guards: `backend/src/modules/payroll/account-statement.spec.ts` (invariant, cash
bonus, correction row), `frontend/src/modules/payroll/account-statement.spec.ts`
(filters, balance effect equal to backend, web/mobile rendering, old receipt/tabs gone).

## Pending-completion card

«Yakunlanishi kutilmoqda» is ONLY for driver and operator (`pendingWorkOf`, current
month only): their pay comes from the order sum and arrives when the order completes.
Workshop staff have NO such card — their work posts on the day it finishes. The card
shows order number, status, size and an estimated sum but does NOT enter the balance
(like Uber/Wolt "pending"): the order sum may change or the item may be returned.
Rules equal the pay computation: `resolveRates` + `logMeasureAndEarn`, unpaid work,
the operator's minimum-sum condition.

## Pay period (weekly schedule)
- Why Monday–Sunday: the period used to be «7 days before payday», so in a company paying on Saturday the pay week was «shanba–juma» (Saturday–Friday) and did not match the incentive and report week.

The default period is the PAY PERIOD when the company schedule is WEEKLY (monthly
chopping would cut a pay week): it applies to the employee account and to
«Xodim hisoblari». The week is ALWAYS Monday–Sunday; payday is the first configured
day after Sunday (`weeklyPeriodContaining`); `payoutPeriodEndDay` is the Sunday
before payday. Why: [ADR P11](../../decisions/0003-payroll.md#p11-weekly-pay-period-is-monday-to-sunday).

- ONE place decides: `resolveViewPeriod`. `?month=` accepts `YYYY-MM-DD` (the week that day falls in), `YYYY-MM` (a month, on any schedule) and `all`.
- ON payday the default period is what is being PAID today (the last Monday–Sunday), not the week containing today.
- The response carries `period` (`kind/from/to/payday/prev/next/current`); the formula is the same (`buildStatementRange`).
- Screen: «‹ 19–25 sentabr ›» (`WeekSwitcher`), «Davr boshida / Davr oxirida», beside it «Bugun beriladi / 3 oktabr kuni beriladi»; a payment on the first day of a period reads «12–18 sentabr uchun» (the past period).
- A daily rate in `daily_fixed` mode is ONE block per period (`fixedDailyBlocks`: «7 kun × 70 000») — a row per day would flood the statement.
- «Kun natijasi» counts hidden rows too (`dayNet`), otherwise it disagrees with «Kun oxirida».
- The monthly seal (accounting) stays on the calendar month.

Guards: `common/utils/payout-period.spec.ts`, `frontend/src/modules/payroll/fixed-daily-blocks.spec.ts`.

## «Mening statistikam» uses the same period

Personal metrics on the home page (`MyPayCard`, `MyEarningsCards`, mobile
`MyStatsSection`) and «Natijalarim → Statistika» default to the company's CURRENT
PAY PERIOD: `GET /payroll/me/pay-period` → `getCurrentPayPeriod` (on top of
`resolveViewPeriod`, the same decision as the account page); client `useMyPayPeriod` /
`payPeriodToDate` (period start to today). The heading names the period («to'lov
haftasi: 5 — 11 oktabr» / «shu oy»); never hard-code «(shu oy)». If the user changes
the period in Statistika, theirs wins. Guard:
`frontend/src/modules/payroll/pay-period.spec.ts`.

## List and employee page: ONE period rule

«Xodim hisoblari» and the employee page use the same switcher
(`PeriodSwitcher`: ‹ month › | «Hammasi», `?month=YYYY-MM|all`):

- «Beriladi» is ALWAYS today's balance; every other number belongs to the selected period.
- The row EQUATION: month start + earned + bonus − penalty + expense − paid = month end (`periodColumns`; a cancelled item is subtracted from its own column). In a past month the last column is «Oy oxirida» with «Bugun: …» below.
- The «Jami» row sums only MOVEMENTS — a sum of balances would disagree with the «Xodimlarga beriladi» card.
- On the employee page «Hammasi» is one row per month (`summarizeMonths`); clicking a month opens that month's days.
- One computation: `ledgerEvents` + `earningEventsFor` (events) and `summarizePeriod` (formula) — `getStatement` and `getAccounts` both use it; the list computes all employees at once (`periodSummaries`). «Maosh berish» does not call the period computation (`withPeriod: false`).
- On a phone the list is cards (a table pushed «Beriladi» off screen).

Guards: `backend/src/modules/payroll/account-statement.spec.ts`,
`frontend/src/modules/payroll/period-summary.spec.ts`.

## Compute cost: do not multiply repeated load

`computeEmployeePay` issues dozens of queries per call. Three rules (guard
`pay-compute-cost.spec.ts`):

1. **Group by PERIOD, not by sheet** (`earningEventsFor` → `byPeriod`). A month is sealed with three documents but their `[from, to]` is IDENTICAL and a worker is in ONE group at a time — one computation reaches all three. (Per-sheet calls made «Hammasi» = 12 months × 3 groups = 36 full recomputes.)
2. **Company load once** — `loadPayContext` (settings, employees, plans, rate history) is passed on as `PayComputeContext`. Pass this ctx in any new repeated call.
3. **Never issue the same query twice** — the employee list is read once and filtered in memory (it used to query `users` and `allUsers` separately).
