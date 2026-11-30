# Period sealing, bonus/penalty ledger, unpaid work pay

Applies to: `backend/src/modules/payroll/payroll-close.scheduler.ts`, `backend/src/modules/payroll/payroll.service.ts`, `backend/src/modules/payroll/adjustment-removal.ts`, `backend/src/entities/payroll-adjustment.entity.ts`, `frontend/src/pages/PayrollPage.tsx`
Guard specs: `backend/src/modules/payroll/payroll-close-scheduler.spec.ts`, `backend/src/modules/payroll/weekly-seal.spec.ts`, `backend/src/modules/payroll/adjustment-removal.spec.ts`, `backend/src/modules/payroll/work-rates-off-settle.spec.ts`, `frontend/src/modules/payroll/activity-days-no-paid-state.spec.ts`, `backend/src/modules/payroll/live-balance.spec.ts`, `backend/src/modules/payroll/bonus-cash-payout.spec.ts`
Last verified: 2026-11-30

Once the balance is live ([account-statement.md](account-statement.md)), sealing does
nothing for the cashier — money is given with «Berdim». Sealing has two accounting jobs:
**seal the monthly sheet** (`payroll_entries`, immutable afterwards, printed) and
**book the pay into the month's expense** (SALARY — without it `profit = revenue − expense`
in the finance report would be overstated). Rationale:
[ADR P1](../../decisions/0003-payroll.md#p1-live-balance-and-automatic-sealing).

## Months are sealed AUTOMATICALLY — no manual close

The manual close is GONE: endpoint `POST /payroll/finalize`, the `PAYROLL_CLOSE` action,
the company-settings switches, the web «Qo'lda yopish» section and mobile
`/payroll/close`. Migration `1792070000000-RemoveManualPayrollClose`.

**`PayrollCloseScheduler`** (payroll module) runs every hour, after the company's daily
reminder hour, and seals **every FINISHED month after the last seal** (`monthsToSeal`),
then sends the owner «Oylik varaqa tayyor» (`payroll_closed_auto`).

- **A month with nothing to close is silent** (`hasSomethingToClose` — `preview`).
- **DRAFT is not stored:** a snapshot would go stale at once (no lower bound at `includePaid = false`). `PayrollStatus.DRAFT` stays in the enum.
- Runs inside `TenantContext.run`, each group separately, the actor is the company owner, the expense note ends with «· avtomatik».

## Weekly schedule: by PAY PERIOD, NO groups (IMPORTANT)

With the company schedule WEEKLY the sealer, on each payday, seals the past
Monday–Sunday week (on PAYDAY, not at week end — `w.payday > todayKey`) as ONE
group-less sheet (`weeksToSeal`; the start is the COMMON last seal,
`lastSealedDayKey(companyId)`, because a group-less document collides with every group;
the first may be partial). The cashier prints and gets it signed that day. A period
falling into TWO months makes `finalize` split the SALARY expense in two (`firstMonthPart`:
the first month's part computed by the same rule) so the finance report's MONTHLY profit
stays right. Monthly/daily schedules keep the old month-by-month grouped sealing.
- Owner: «haftalik to'lanyapti-yu, nega oylik varaqa chiqyapti?» («it is paid weekly, so why does a monthly sheet come out?») — a weekly schedule is sealed by PAY PERIOD and WITHOUT groups; once the base salary was removed everyone sits in one table, so groups lost their meaning.

Page — «Ish haqi varaqalari»: NO «Kim yopdi» column (the system seals; an owner's name
misleads); NO seal date (it is always the day after the period = payday — says nothing
new). «Turi» and «Holat» columns/filters show only when an OLD document exists (single
close, cancelled) — a new sheet is always «Davr · Yopilgan». On top of the list a card for
the UNSEALED current period (`CurrentPeriodCard`): period, «N kuni muhrlanadi» and the sum so
far (base + work pay) — click → «Xodim hisoblari». It is not a sheet, so it sits outside the
table. Guard: `weekly-seal.spec.ts`.

## Each group seals by ITS OWN history (IMPORTANT)

The last seal date comes from `PayrollService.lastSealedDayKey(companyId, payGroup)` (a
group-less old document covers everyone — same rule as `collidingPayGroups`); the claim
key includes the group (`payrollSeal:${payGroup}:${monthKey}:${todayKey}`; weekly
`payrollSeal:week:${from}:${todayKey}`). A single `MAX(period_to)` under one key let one
failing group (transaction error, outage) fall behind: next day `monthsToSeal` already started
from the NEXT month and that group's month was NEVER sealed. `hasSomethingToClose` checks
within that group too — a group-less `preview` counted the whole company and called an
empty group «has something to close». The open window follows the most-lagging group
([account-statement.md](account-statement.md#open-window-resolveopenperiod)).
- A group-less `preview` used to count the whole company and showed even an empty group as «yopadigan narsa bor» («something to close»); `hasSomethingToClose` now checks within the group.

Other details:

- if nothing is sealed — only the past month (months before adoption stay closed);
- if the last old close ended mid-month — first the REMAINDER of that month as ONE group-less document (`partial`), otherwise those days' base pay would never be sealed;
- the current month never; at most 12 months at once;
- a claim that did not pass is retried the next day (log only: payment does not stop, nothing is asked of the owner).

## Cash-day lock does NOT block sealing

`finalize` used to check `periodLock.assertOpen(to)` while «Kunlik yopish» does not
count SALARY at all («kassadan chiqim emas»). A company that closes the cash drawer daily
had a permanently locked month end, so the month would NEVER seal. Guard:
`payroll-close-scheduler.spec.ts` (`periodLock.assertOpen` is absent).

## A sheet cannot be cancelled — fix with bonus/penalty

The owner used to cancel the last month and it re-sealed the next day. «Pul allaqachon
berilgan bo'ladi» — the balance is live and money stays; only a DIFFERENCE remains, and a
bonus/penalty states it more precisely (with a note, at once, without touching the sheet
or reports). Removed: `POST /payroll/:id/void`, `voidOne`, the web button and dialog,
mobile sheet. Old `VOIDED` documents are still readable (in the list only with the «Holat»
filter; the default shows active ones). Guard: `payroll-close-scheduler.spec.ts` (month
selection, no manual close, no sheet cancel, no lock check; `voidOne(` is absent).

## The seal is NOT a money state

A sealed month does not mean «paid»: the balance is live and money is given on any day.
Never show a seal as «To'langan / Hali to'lanmagan». The «Ishlangan kunlar» calendar used
to do exactly that (days coloured by `isBusinessDayCovered`, on top «Hali to'lanmagani ≈
kunlar × tarif») — the user: «bu tushunchani qayerdan olyapsan?». The calendar now says
only which days were worked; money state lives in the employee account. Guard:
`frontend/src/modules/payroll/activity-days-no-paid-state.spec.ts`.
- A sealed month does not mean «xodimga to'landi» («paid to the employee»).

## Page `/payroll` — «Oylik varaqalar»

ARCHIVE only (sealed months, printing). The money work screens are two: «Maosh berish»
([payout-payday.md](payout-payday.md)) and «Xodim hisoblari».

## Bonus and penalty: ONE ledger

Every bonus and penalty is a row in `payroll_adjustments` and affects the balance AT ONCE
— it does not wait for sealing:

| Source | When written |
|---|---|
| Manual bonus / penalty | when the cashier writes it |
| Rewash (fixed penalty, configurable) | when the item returns (`RewashPenaltyService`) |
| Rewash — pay reversed | when the item returns, exactly the credited sum (`reverseWorkPayForReturn`) |
| Waiver rejected | on rejection (`waiver-requests.service.ts`) |
| Loss case | when compensation/penalty is written |
| Shortage at day close | when the owner presses «Javobgarlikka yozish» (`cash_close_id`, manual, optional) |

When you add a new bonus or penalty kind, write it into THIS table. Do NOT open a second
path computed at close: it showed a penalty three weeks after the mistake and gave the cashier two
vocabularies.

## DELETE or CANCEL: one rule (`payroll/adjustment-removal.ts`)

| State | Action |
|---|---|
| Written manually, month NOT sealed | «O'chirish» — «xato yozdim» |
| Month sealed | «Bekor qilish» (reason required) |
| Written by the SYSTEM or tied to a SOURCE (rewash, waiver rejected, payment difference, `loss_case_id`, `cash_close_id`) | «Bekor qilish» only |

A cancelled row is NOT deleted (`cancelled_at`, `cancelled_by_id`, `cancel_reason`): it
stays drawn on its own day and the balance gets it back on the CANCEL day (a
`cancellation` row in the statement) — a past month's statement and a signed sheet do not
change. (The only restriction used to be the cash-day lock: a company that does not close
the drawer daily would delete a penalty forever, and a system penalty would detach from its
source without a trace.) Model: 1C «сторно» / Gusto «void».

- A cancelled row enters NO total: `a.cancelled_at IS NULL` — account, list, penalties page, loss case, report, ledger (`deriveFromAdjustment`). Add the condition in any new sum.
- The cash-day lock applies only to a CASH-paid bonus (a penalty is not a cash movement). Cancelling a cash bonus keeps the payment: the money really left, the employee returns it.
- The SERVER says which button to show (`removal` on the statement row); the screen does not compute the condition. On the loss page a penalty is also only cancelled.

Guards: `adjustment-removal.spec.ts`, `backend/src/modules/payroll/account-statement.spec.ts` (a past month does not change).

## Unpaid work pay is written when work rates are switched off

When an employee moves to «faqat asosiy maosh», variable pay (rate/percent) stops being
recomputed — with a live balance that money would silently drop (the screen said «avval ochiq davrni yoping» although there is NO manual close). Before saving,
`settleUnpaidWorkPay` writes the unpaid sum as a SEPARATE account row (same path as a
bonus: SALARY expense + adjustment + ledger) and sets `compensation_plans.work_settled_at`
(payroll.service.ts, called from `updateCompensationPlan`; it also returns the instant — see
[employment-wage.md](employment-wage.md#single-door-for-pay-changes)). `isWorkSettled`
skips orders closed up to that instant in all three sources (work row, driver, operator),
so re-enabling the tariff later does not pay the work twice. Migration
`1792120000000-WorkSettledAt`. Guard: `work-rates-off-settle.spec.ts`.

## `staff_liabilities`: the OPEN branch is kept on purpose

Today a waiver penalty goes straight into `payroll_adjustments` and is created `SETTLED`,
so no new `OPEN` row appears. But `1788910000000-BackfillWaiverPenaltyToAccount` moved only
`penalty_type = 'waiver_rejected'`, so an older database may hold an open row of another
type (`StaffLiability*` in `enums/index.ts`; `staffLiabilityRepo.find`, migration
`1788910000000`). Deleting the branch would silently lose those penalties; on an empty
database it is a single indexed query, no cost.

`1970-01-01` in rate history is a marker, not a date — see
[employment-wage.md](employment-wage.md#rate-history-on-screen). The column
`compensation_plans.pending_bonus` was removed
([ADR P1](../../decisions/0003-payroll.md#p1-live-balance-and-automatic-sealing));
guard `live-balance.spec.ts` asserts it is absent.
