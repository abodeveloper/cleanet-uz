# Payroll — index and invariants

Applies to: `backend/src/modules/payroll/**`, `backend/src/modules/incentives/**`, `backend/src/common/utils/date-range.util.ts`, `frontend/src/modules/payroll/**`
Guard specs: `backend/src/common/utils/business-day-edge.spec.ts`, `backend/src/modules/payroll/live-balance.spec.ts`, `frontend/src/modules/payroll/pay-period.spec.ts`, `frontend/src/modules/payroll/period-boundary.spec.ts`
Last verified: 2026-11-30

Payroll (ish haqi) covers employee pay, the live employee account, incentives
(rag'bat), period sealing and the payday list. The balance is live; sealing is an
accounting stamp that never changes it. Read the invariants below before touching
any payroll code, then the one file that matches your task.

Money rules that cross into the ledger, cash places and day close live in
`docs/agents/money/`; payroll files only link to them.

## Files — when to read

- [work-pay.md](work-pay.md) — which day and amount each role earns (washer, packager, driver, operator); rewash pay-back; the daily base is paid once.
- [account-statement.md](account-statement.md) — balance formula, `pending`, open window, statement rows, pay period and `?month=`, compute cost.
- [account-screens.md](account-screens.md) — employee account UI: five-word vocabulary, collapse-not-modal, tabs, personal pages, owner's worker card.
- [employment-wage.md](employment-wage.md) — employment periods, wage types, owner/manager exclusions, office and workshop attendance pay, plan dialog («Qachondan»).
- [rate-changes.md](rate-changes.md) — scheduling and applying work-rate (ish tarifi) changes, single door, notifications.
- [incentives.md](incentives.md) — incentive rules: dimensions, tiers, versions, archive, awards, screens.
- [sealing-adjustments.md](sealing-adjustments.md) — automatic period sealing, bonus/penalty ledger, cancel vs delete, settling unpaid work pay.
- [payout-payday.md](payout-payday.md) — payout schedule, `payoutSplit`, «Maosh berish» page, overdue, payment dialog.
- [rewash.md](rewash.md) — rewash penalty: rule versions, last-N-jobs limit, page, staff notices, reasons.
- Rationale for the rules: [docs/decisions/0003-payroll.md](../../decisions/0003-payroll.md). Superseded monthly-plan text: [docs/legacy/payroll-monthly-advance.md](../../legacy/payroll-monthly-advance.md).

## Invariants

- The balance is live: accrued + `pending` + out-of-pocket expenses − paid. Sealing does not change it ([account-statement.md](account-statement.md)).
- The period boundary is the Tashkent business day (`businessDayEdge`). The client sends a calendar day (`YYYY-MM-DD`).
- Money-affecting settings change only through `PayrollService.updateCompensationPlan` / `PayRateChangeService` (index line in AGENTS.md; details in [employment-wage.md](employment-wage.md) and [rate-changes.md](rate-changes.md)).
- Bonus and penalty live only in `payroll_adjustments`; every new sum adds `cancelled_at IS NULL` ([sealing-adjustments.md](sealing-adjustments.md)).

## No «Sof foyda» on the home page

The home page has no «Sof foyda» (net profit) figure — not for the owner, not for
the cashier. Pay expense is booked when a period is sealed while revenue is booked
when money arrives, so "income minus expense" would jump; profit is not cash either
(it stays in the profit-and-loss report). The cashier's number is today's cash
(`useCashClose` in `CashierDashboard`). The figure had stayed on the cashier's web/mobile page and the
mobile «Moliya» tab after removal from the owner's page. Guard:
`frontend/src/modules/payroll/pay-period.spec.ts` (asserts `netProfit` is absent).

## Period boundary: the business day

The boundary is a BUSINESS DAY (Tashkent), not an instant. Single source:
`common/utils/date-range.util.ts` → `businessDayEdge`, called by `parsePeriod`.
`resolveDateRange` in reports sits on the same two helpers
(`startOfBusinessDay` / `endOfBusinessDay`), so both obey one rule.

The client sends the CALENDAR DAY (`2026-09-19`), never a `…T00:00:00` /
`…T23:59:59` string. The process runs in UTC (`timezone.setup.ts`), so such a
string put the boundary at 05:00 local, not Tashkent midnight: work at the start of
the period (00:00–05:00) was missed, work after the period end was included, the
SALARY expense (`spentAt = to`) landed a day late and the last day shifted on screen.
Why: [ADR P1](../../decisions/0003-payroll.md#p1-live-balance-and-automatic-sealing).
Guards: `backend/src/common/utils/business-day-edge.spec.ts` (backend) and
`frontend/src/modules/payroll/period-boundary.spec.ts` (scans all of `frontend/src`
for the old string shape).
