# Work-rate changes: when, for whom, notices

Applies to: `backend/src/modules/payroll/rate-change/**`, `backend/src/modules/payroll/payroll.controller.ts`, `frontend/src/modules/payroll/rate-changes.ts`, `frontend/src/components/payroll/RateEffectivePicker.tsx`, `frontend/src/components/payroll/PendingRateChanges.tsx`, `frontend/src/components/payroll/WorkRateHistoryBlock.tsx`
Guard specs: `backend/src/modules/payroll/rate-change/rate-change.spec.ts`, `backend/src/modules/payroll/rate-change/rate-change-flow.spec.ts`, `frontend/src/modules/payroll/rate-effective-correction.spec.ts`, `frontend/src/modules/payroll/rate-changes.spec.ts`
Last verified: 2026-11-30

A work tariff (so'm per m², piece, or a percent) is written onto the item when the
work FINISHES (`order_item_work_logs.unit_rate`). Before the change system a new value
applied the instant it was saved and nobody saw it: a mid-day change priced the morning
carpet at 1500 and the evening one at 1700, with no notice to the employee. Base-pay
edits and the plan dialog: [employment-wage.md](employment-wage.md). Rationale:
[ADR P8](../../decisions/0003-payroll.md#p8-pay-changes-single-door-and-one-upcoming-condition).

## Single door

`modules/payroll/rate-change/pay-rate-change.service.ts`. All three entry points pass
through it: `PUT /payroll/settings` (percents, calculation mode), `PUT /payroll/service-rates`
`PATCH /services/:id` and `PUT /services/category/prices` (service tariff), `PUT /payroll/plans/:id` (personal tariff).
The controller does NOT call `payrollService.update*` directly.

## When: `rateEffectiveFrom`

`rateEffectiveFrom` is `now` | `tomorrow` | `YYYY-MM-DD`. If absent, **tomorrow** (a day
must not split into two prices). Today or a past date is rejected: no back-dating — the
difference is given as a bonus. A scheduled change waits in `pay_rate_changes`; the
current value stays OLD until then. `PayRateChangeScheduler` (every minute) applies the
`patch` through the SOURCE's OWN path (`updateSettings` / `updateServiceRates` /
`updateCompensationPlan`) — there is no second write path. Status `scheduled → applied`
flips ATOMICALLY.

## For whom

Each employee's effective tariffs BEFORE and AFTER the change are compared
(`PayrollService.workRateEntries` → `diffWorkRates`). The simulation follows the same
rule as saving: `applySettingsDto` / `applyPlanDto`. If the company tariff changes for an
employee with a personal tariff, there is no difference and NO notice. If nobody is
affected the date is irrelevant and it saves at once (`status: 'none'`).

## A reduction is not «now»

A reduction cannot take effect «Hozirdan» (`hasReduction`): the employee worked today
knowing the old tariff. Exception: CORRECTING a tariff that took effect TODAY
(`isCorrection`) — 1 500 mistyped as 15 000 must not wait until tomorrow. The dialog
knows in ADVANCE: `GET /payroll/rate-changes/correctable` (`canCorrectToday`, same rule
as `isCorrection`) → `useRateCorrectable` → the picker's `correctable` prop. With no
correction «Hozirdan» is OFF (hidden on mobile) and falls back to «Ertadan» if it was
selected. (Previously the option stayed open, a yellow warning showed and the server
rejected on save — users landed in an error dialog.) For incentives the decision is on
the client (`canCorrectToday(rule)`: a version effective today was written today). A
calculation-mode switch and switching pay off also count as reductions. Guards:
`rate-effective-correction.spec.ts`.

## Scheduled changes are taken into account (`submitChange`)

The requested value is compared both with the EXPECTED state on the effective date
(current + plans up to then) and with the CURRENT value — a field equal to either is not
a change. (Comparing only with the current value: driver percent 10 → 9 tomorrow, then
saving another tariff scheduled that 9 a second time — two identical cards.) ONE record per
date (they merge); a new decision removes the same field from later plans (`supersede`);
a plan that changes nothing closes silently on recompute (`recompute`). Undoing a plan is
only «Bekor qilish». After saving, the form is forced back to the CURRENT value (react-query
keeps the old object for an identical response and the form would not refresh itself).
Guard: `rate-change/rate-change-flow.spec.ts`.

## All sources are recomputed TOGETHER (`recomputeAll`)

Whether a company tariff affects an employee depends on their PLAN. If tomorrow the
company percent goes 5 → 4 and the same day the employee gets a personal 10%, the
company plan does not touch them. Sources used to be computed separately and the
employee card showed the company's «5 → 4». The personal plan is counted first within
one instant. The employee's list (`forWorker`) merges same-instant changes into ONE
RESULT (`netDiffs`).

## Only a changed field enters the plan

The form submits everything; saving an unchanged field would overwrite a later edit when
it took effect. The payout schedule, the rewash penalty, a service name/price and base
pay are NOT tariffs — they save at once (base pay has its own date).

## Notices

`pay_rate_changed` (the difference + «Amal qiladi»), `pay_rate_cancelled` on cancel,
`pay_base_changed` when monthly/daily base changes; topic `payroll`. On application the
difference is RECOMPUTED, so an employee added in between gets the notice too.
Notification coverage is guarded in `docs/agents/notifications/`.

## Screens

- `RateEffectivePicker` — appears only when a TARIFF changes. Its look follows PLACEMENT: a white card on a page, a muted frame in a dialog like neighbouring panels (`useInDialog()` — context from `components/ui/dialog.tsx`; a white shadowed card in a dialog stood out from the other blocks).
- `PendingRateChanges` on top (not yet effective + «Bekor qilish») — after scheduling the form holds the OLD value, otherwise the owner would re-enter it thinking "not saved".
- Owner words behind the reverting rules: after a «hozirgiga qaytarish» («revert to the current») the form asked whether today's or the planned value is meant, which date, and whether reverting is a change — the decision silently vanished («o'zgartirdim, saqlanmadi»).
- `WorkRateHistoryBlock` on the employee card (upcoming-change banner + collapsible history).
- The card block is «kelgusi o'zgarish» («upcoming change»): banner plus collapsible history (`WorkRateHistoryBlock`, logic in `modules/payroll/rate-changes.ts`, shared by web and mobile).
- Logic is in `modules/payroll/rate-changes.ts` (web and mobile share it). Migration `1792140000000-PayRateChanges`.
- Guards: `rate-change/rate-change.spec.ts` (backend), `frontend/src/modules/payroll/rate-changes.spec.ts` (frontend + mobile screens).
