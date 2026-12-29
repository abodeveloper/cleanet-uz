# Employment periods, wage types and plan edits

Applies to: `backend/src/modules/payroll/employment.ts`, `backend/src/modules/users/employment.service.ts`, `backend/src/common/settings/role-pay.ts`, `backend/src/entities/compensation-plan.entity.ts`, `backend/src/modules/payroll/payroll.service.ts`, `frontend/src/components/payroll/CompensationPlanDialog.tsx`, `frontend/src/modules/payroll/base-rate-history.ts`
Guard specs: `backend/src/modules/payroll/employment-period.spec.ts`, `backend/src/modules/users/pay-change-entry-point.spec.ts`, `backend/src/modules/payroll/base-rate-history.spec.ts`, `backend/src/modules/payroll/wage-type-by-role.spec.ts`, `backend/src/common/settings/role-pay.spec.ts`, `backend/src/modules/payroll/daily-work-days.spec.ts`, `backend/src/modules/payroll/no-percent-pay-model.spec.ts`, `frontend/src/modules/users/employment.spec.ts`
Last verified: 2026-12-30

Who is paid, from which days, at which base rate, and how a plan changes. Work-rate
scheduling is in [rate-changes.md](rate-changes.md); the payout schedule in
[payout-payday.md](payout-payday.md). Rationale:
[ADR P4](../../decisions/0003-payroll.md#p4-daily-rate-everywhere-no-salary),
[ADR P5](../../decisions/0003-payroll.md#p5-no-percent-of-price-pay-model),
[ADR P8](../../decisions/0003-payroll.md#p8-pay-changes-single-door-and-one-upcoming-condition),
[ADR P10](../../decisions/0003-payroll.md#p10-employment-periods).
- Migration `1792200000000-DropPercentPayModel` converted percent to tariff: `tarif = xizmat narxi × foiz / 100` (tariff = service price × percent / 100; a personal percent plan → personal tariffs, plans first, then the company). Today's pay did not change.

## Employment periods

Base pay is computed for the days INSIDE the employee's EMPLOYMENT PERIODS — the
`employment_periods` table (`EmploymentPeriod`: `started_on`, `ended_on`, both
inclusive, `NULL` = still employed). The decision is ONE pure module:
`modules/payroll/employment.ts` → `isEmployedOn`; `computeEmployeePay`
(`ctx.employment`) and the payday estimate (`payoutWithForecast`) call it.

- An employee with no periods (the owner created at company setup, seeds) gets an open period from the joined day; the computation does it in memory (`PayrollService.spansOf`), the screen writes it on first read.
- Variable pay does NOT obey periods, deliberately: an order may close after the employee left, but THAT employee did the work.
- Migration `1792150000000-EmploymentPeriods` (one period per employee, `terminated_at` dropped).

## Blocking is not terminating

`is_active` only means "can log in" and does NOT touch the employment period — a
temporarily blocked employee keeps accruing. Actions (`modules/users/employment.service.ts`,
`/users/:id/employment/*`, owner only):

- **create** — an open period with `startedOn` (the day they started, default today) (`openInitial`);
- **terminate** — the last working day (not after today) + a reason; it also BLOCKS the employee. You cannot terminate yourself;
- **rehire** — a NEW period; the days in between are not paid; the employee is reactivated;
- **fix a date** — for entry mistakes; `endedOn: null` = undo a wrong termination (reactivates). Termination itself only through its own action (a reason is asked).

Every change runs two checks: periods must not OVERLAP (`validateSpans`) and sealed-month
days must not be touched (`firstChangedDay` ≤ `lastSealedDayKey` → rejected; the
difference goes through bonus/penalty). The change enters the `USER_UPDATED` security
log with `employmentStart/End`.

Screens: web employee page, «Profil» tab — `EmploymentCard` (`components/users/`), menu
«Ishdan bo'shatish / Qayta ishga olish», the list badge «Ishdan ketgan: …» (`leftOn`,
separate from blocked). Mobile `EmploymentSection` — view, terminate, rehire; date
fixing only on web. Screen limits are in `modules/users/employment.ts` (only a
suggestion; the server decides). Guards: `employment-period.spec.ts` (backend),
`frontend/src/modules/users/employment.spec.ts`.

## Single door for pay changes

An employee's money-affecting setting changes ONLY through
`PayrollService.updateCompensationPlan`. Only there are the three mandatory jobs
done: the **rate history** is written (`recordBaseRateChange`), the **domain audit**
is recorded and **unpaid work pay** is preserved (`settleUnpaidWorkPay`).

Two former routes are closed:

1. **`monthlySalary` in `PATCH /users/:id`** (`syncPlanBase`) wrote `compensation_plans.base_monthly` directly. It was removed from `UpdateUserDto`; `syncPlanBase` stays only in `create` (creates an empty plan).
2. **ROLE change**: `resolveRates` returns `workRatesEnabled: false` for a role with no work rates (`hasWorkRates`), so moving a washer to cashier silently dropped unpaid variable pay. `UsersService.update` now calls `settleUnpaidWorkPay` BEFORE saving — settle must run while the OLD role is still in the database, otherwise `resolveRates` already says `false` and settle finds 0.

`UsersModule` imports `PayrollModule` for this (no cycle: `PayrollModule` does not
import `UsersModule`; it takes `User` as a repository). Guard:
`backend/src/modules/users/pay-change-entry-point.spec.ts`.

**`settleUnpaidWorkPay` returns the instant it wrote.** `updateCompensationPlan` used
to write a second `new Date()` and `planRepo.save` overwrote the transaction's value —
an order closed between the two instants reached neither settle nor the next
calculation. The instant is SET even when there is no pay to settle: if the tariff is
re-enabled later, orders in between must not look "never counted". What it writes and
when it is skipped: [sealing-adjustments.md](sealing-adjustments.md#unpaid-work-pay-is-written-when-work-rates-are-switched-off).

## Rate history on screen

Storage keeps only each row ("daily 100 000 from 24 September"); the question is
**from what to what, and since when**. Single source:
`frontend/src/modules/payroll/base-rate-history.ts` — `describeRateChanges` (compares
two adjacent rows: `from` → `to`), `currentRateSince`, `upcomingRateChange`. The file
does not import UI; ONE component draws it: `components/payroll/BaseRateHistoryBlock.tsx`,
in two places — the plan card (`CompensationPlanCard` → employee page, account «Tarif»
tab, the employee's own «Hisobim → Tarif») and the edit dialog.
- The story of the rate card in the owner's words: storage knows only its own row («kunlik 100 000, 24-sentabrdan» — «daily 100 000 from 24 September»); the person asks «from what to what and since when». Without «24-sentabrdan amal qiladi» under the sum the question «bu qachondan beri shunaqa?» («since when is it like this?») stayed unanswered.

- Under the amount: «24-sentabrdan amal qiladi».
- The history block is COLLAPSED (see [account-screens.md](account-screens.md#detail-on-the-page-collapsed-no-dialog-rule)); closed, the heading holds the last change date.
- A FUTURE change is a separate banner (`upcomingRateChange`); `currentRateSince` skips entries after today.
- A rate entered in advance must not show as «amaldagi» («current») on the card: the employee would think they get more today; `currentRateSince` skips entries after today.
- The employee sees it too — `GET /payroll/me/base-rates` (the old `plans/:workerId/base-rates` is owner/cashier only).
- `1970-01-01` is not a date, it is the "from the start" marker (`isInitialBaseRate`; `recordBaseRateChange` writes the first row this way, «boshidan beri»). Show it as «Boshlang'ich», never «1 yanvar 1970».

Guard: `base-rate-history.spec.ts` (frontend, checks logic and that all three screens render the block).

## Wage types: a daily rate everywhere, no salary

Base pay is a DAILY RATE for every employee; the owner chooses only WHEN it is
written.

| Mode (`WageType`) | Meaning |
|---|---|
| `daily_fixed` — «Har kuni yoziladi» | the rate every CALENDAR day (inside the employment period), even with no work |
| `daily` — «Faqat ishlagan kuni» | only a day with recorded work (`collectDailyActivityDays`) |
| `none` — «Faqat ish» | no base pay |
| `monthly` — old salary | NOT selectable; only in rate HISTORY (past months keep their type) |

| Position | Allowed | Default |
|---|---|---|
| washer, packager, on-site washer, driver | both modes, work-only | on days worked |
| operator | both modes, work-only | **every day** |
| manager, cashier | both modes | **every day** |
| owner | — no pay is computed | — |

- **Month length** — rate × calendar days: ±3% per month, deliberate. The dialog shows «≈ oyiga X so'm (30 kun)» (`CALENDAR_DAYS_PER_MONTH = 30`).
- **An absent day** (in «every day» mode) is a «Jarima». Attendance does NOT cut pay, deliberately — the owner puts the penalty. (Attendance side: `docs/agents/attendance/`.)
- **The decision is on the SERVER**: `applyPlanDto` REJECTS a disallowed type. The dialog uses segment buttons (`compensationPlan.mode.*`); an old `monthly` plan opens shown as «har kuni» (÷ 30).
- **Role change** (`convertBaseWage`): old salary → «har kuni» (÷ 30); "work-only" for a role with no work rates → default mode, rate 0.
- **No advance** — all money is earned; giving more makes the balance negative. Advance / «oylik faqat o'tgan oy uchun» / forecast code remains only for old `monthly` plans, which no longer exist after the migration ([legacy](../../legacy/payroll-monthly-advance.md)).

Migrations `1792230000000-DailyFixedWageType` (the enum value is separate: Postgres
cannot use a new value in the same transaction) and `1792240000000-DailyRateForAll`
(salary → `daily_fixed`, rate = salary ÷ 30, a rate-history row FROM TODAY, column
default `daily_fixed`). For a local database with `DB_SYNCHRONIZE=true` add the value
by hand: `ALTER TYPE compensation_plans_wage_type_enum ADD VALUE 'daily_fixed'`.
Guards: `role-pay.spec.ts`, `frontend/src/modules/payroll/wage-type-by-role.spec.ts`.

## The owner gets no pay

Company owner pay is NOT computed (2026-11-09; `role-pay.ts` → `isPayrollStaff`).
The owner takes money through «Rahbar hisobi» «Pul olish» (`owner_movements`, not an
expense; see `docs/agents/money/`). In `computeEmployeePay` → `ensure` their work, daily
rate and bonus/penalty are not counted; their plan cannot be saved
(`updateCompensationPlan` rejects); «Xodimlar hisobi» lists them only with an OLD money
trace. The owner page has no pay, «Natijalar», «Ish kunlari», attendance tab or
employment card; they are absent from the «Xodimlar» report, group counts and
out-of-pocket payers (their own money: «Pul kiritish»). Bonus, penalty and payment
are rejected (`assertPayrollRecipient`). Old rows were cleaned by migration
`1793150000000-RemoveOwnerPayroll` (sheet totals, month expense and ledger too).
`requiresPayPlan` follows this rule.

## The manager does not work in the workshop

(2026-11-09: «menejer faqat nazorat qiladi».) No work tariff and no "work-only"; wash
and pack actions and joining a team are closed to them (`workshop-labor.util.ts`). Old
work rows stay in history.

## Office worked day is a day with a system action

For office roles the worked day is a day the employee performed an ACTION in the system
(order log, payment receive/confirm, employee money, expense, audit log —
`OFFICE_ACTIVITY_ROLES`). The operator needs a choice too (order inflow does not depend
on them — hence the default «every day»), and so does the manager (an indifferent
manager could be paid while absent). The stated shortcoming: a day they came and
touched nothing is not written. The cashier's and owner's daily rate used to be written
every calendar day — now that is the separate mode `daily_fixed`.
- Owner: the operator needs a choice («buyurtma tushishi unga bog'liq emas» — «order inflow does not depend on them», hence the default every day) and so does the manager («loqayd menejer kelmay ham pul olaverishi mumkin»). The stated flaw: a day when the person came and did not touch the system is not recorded («kelib tizimga tegmagan kun yozilmaydi»).

**Attendance is the single source for office** (2026-11-09, `attendancePaysOfficeFrom`):
in a company with the «Ish haqi» switch on, an operator's, manager's and cashier's
workday comes ONLY from confirmed arrival; from those days on system actions are not
counted (an action does not prove presence — a manager confirming one payment from home
would earn a whole day). Fallback (action): attendance/switch off, employee `exempt`,
a day before counting started. A day worked without checking in is added by the owner
via «Bugun → Belgilamasdan ishlagan».

## Workshop and field: attendance only ADDS

In «faqat ishlagan kuni» mode with the company's «Sozlamalar → Davomat → Ish haqi»
switch on (`attendance_rules.paysWorkDay`) a confirmed arrival counts as a worked day
(`collectDailyActivityDays`), closing the hole "came, touched nothing, not written".
The day is the attendance `work_date`: someone who reaches a night shift at 00:15 is paid for the shift that
started yesterday (2026-12-29). A rejected and a doubtful-place (awaiting decision) mark does not count — it does once
the owner confirms; if confirmed after the period closed, `markDay` skips that day (the
no-double-pay rule), so confirm BEFORE closing. The «Ish kunlari» calendar
(`getWorkerActivityDays`) calls the same function for «Faqat ishlagan kuni» pay and
sets the source (`markDay(..., 'office' | 'attendance')`) so the calendar matches paid
days (earlier it computed its own: an attendance day was paid but absent from the
calendar, and for a role without work rates — cashier, owner — it showed EVERY day of the
month). Every calendar day (`mode: 'calendar'`) is now only in «Har kuni» (`daily_fixed`).
Guard: `daily-work-days.spec.ts`.

## Planned leave — the only attendance rule that lowers pay

The owner marks each leave paid or unpaid (2026-12-30, `loadLeavePayDays`,
`docs/agents/attendance/rules.md` «Planned leave»):

| Mode | Paid | Unpaid |
|---|---|---|
| `daily_fixed` | no change | EVERY calendar day of the leave is dropped, Sundays too — this mode also pays Sundays |
| `daily` | the WORK days of the leave are added (that day's schedule) | no change |
| `none` | not asked | not asked |

A day with a confirmed arrival (or recorded work) is an ordinary day. A paid leave day
is written only once it has come (not in advance). Absence and lateness still never cut
pay: unpaid leave is a deliberate choice of the owner, not an automatic penalty.

## Workshop work: unit tariff only

Washer, packager and on-site washer are paid ONLY by a UNIT tariff (so'm per m², piece
or kg by service — company or personal tariff). The «Narx ulushi» model
(`pay_model = 'percent'`, a percent of the item's price) was removed; why:
[ADR P5](../../decisions/0003-payroll.md#p5-no-percent-of-price-pay-model).
Migration `1792200000000-DropPercentPayModel` CONVERTED percent to tariff:
`tariff = service price × percent / 100` (personal percent plans → personal tariffs,
plans first, then the company). Today's pay is unchanged.

- Driver and operator percents are UNTOUCHED — they are a share of order value.
- A legacy `percent` on an old work row is read (`tariffMeasureAndEarn` legacy branch) so past months are not recalculated. New rows snapshot no percent (`snapshotWorkCompletionRates` → `percent: null`).
- `pay_model` / `*_percent` columns stay for history and are NOT read; the DTO does not accept them. Old `percent` rows keep rendering in rate-change history (that is why the types remain).

Guard: `no-percent-pay-model.spec.ts` (DTO, snapshot, and no model choice on web/mobile screens).

## A wage-TYPE change does not clamp the date

`normalizeBaseEffectiveFrom(wageType, dayKey, prevWageType)` snaps the effective date to
the month start only when the salary AMOUNT changes (monthly → monthly). When the TYPE
changes (daily ↔ monthly ↔ work-only) the day is kept EXACTLY. Earlier the key clamped
by the NEW type only: moving a daily employee to monthly on 23 September gave
`2026-09-01` and 1–22 September daily earnings dropped out of history. The dialog follows:
when the type changes it asks for a DAY, not «shu oy / keyingi oy», with the hint
`effectiveSwitchHint` (see `unifiedDay`, `structureChanging` in
`CompensationPlanDialog`). `computeBaseSegments` already supports a mixed-type month.

## «Qachondan» is ONE question in ONE place

At the bottom of the dialog sits `RateEffectivePicker` (Bugundan / Ertadan / Sanadan,
default tomorrow) and a hint — whatever changed (`anyDirty` = `baseDirty || workDirty`).
Base pay and work tariff take effect from this ONE day (`unifiedDay`). It used to be a
separate date field for base pay and another picker for the work tariff — one question
twice with two dates (days in between paid twice). There is no «shu oy / keyingi oy»
(salary is gone) and no past date (the difference goes through bonus/penalty). Titles
and hints follow the change: pay shape — `effectiveUnified.*`, amount only —
`effectiveBase.*`, work tariff only — `rateChange.effective.*`
(`compensationPlan.effectiveUnified.*`). Texts talk about the CONDITION, not «Tarif pasaymoqda» (rates are falling; the employee asked «pasayotganini qaydan biladi?» — «how does he know it is falling?», when a salary and a daily rate cannot be compared): when the PAY SHAPE changes (`structureChanging` — work-only ↔ base ↔ both)
pay and a daily rate cannot be compared. «Ertadan» stays, for another reason: one day
split into two conditions would be paid twice. «Pasaymoqda» only when the SAME number
decreases (tariff, percent, per order). With base pay chosen but a 0 daily rate «Saqlash»
is OFF (`baseRateMissing`): the employee would get no money at all.

## The card shows TODAY's condition

`getCompensationPlan`: in the plan column the base pay holds the NEW value as soon as it
is saved (dated in rate history) while the work tariff stays OLD until a scheduled change
applies — mixed, "Faqat ish → Asosiy maosh (ertadan)" showed «Asosiy maosh va ish». So
`resolved`'s base pay comes from the history row in force today; tomorrow's change is a
banner. When pay is being switched off, per-service rows «2 500 → —» are not shown
(`visibleRateDiffs`); the label is «Ish bo'yicha haq hisoblanmaydi» (timeless).

## ONE upcoming condition per employee

While an upcoming condition exists (a future date in base-pay history or a scheduled
personal work tariff) the plan dialog shows NOT the form but that condition
(`UpcomingPlanChange`) with «avval bekor qiling» (`upcomingDay`). The server rejects too
(`PayRateChangeService.updateCompensationPlan` → BadRequest). Why:
[ADR P8](../../decisions/0003-payroll.md#p8-pay-changes-single-door-and-one-upcoming-condition).
The form always shows TODAY's condition. A future history row equal to the one before it
is not stored (`recordBaseRateChange`).

## An upcoming condition: one thing, one cancel

The base-pay part is in rate history (`compensation_base_rates`, future date), the work
tariff part in `pay_rate_changes` — but it is ONE condition.

- Cancelling a personal plan change also removes that day's base-pay part and the plan column returns to its earlier state (`PayrollService.cancelUpcomingBaseRate`, `PayRateChangeService.cancel`).
- `DELETE /payroll/plans/:workerId/upcoming/:day` — both together.
- The card shows the upcoming condition as ONE yellow block per day with «Bekor qilish» (`UpcomingPlanChange`); `BaseRateHistoryBlock` / `WorkRateHistoryBlock` show only STARTED changes («Oxirgi o'zgarish» must not be a future date). Rows dated today or earlier are untouched.
