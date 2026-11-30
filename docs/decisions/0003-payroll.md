# 0003 — Payroll decisions log

Applies to: `backend/src/modules/payroll/**`, `backend/src/modules/incentives/**`, `frontend/src/modules/payroll/**`, `docs/agents/payroll/**`
Guard specs: `backend/src/modules/payroll/live-balance.spec.ts`, `backend/src/modules/payroll/payroll-close-scheduler.spec.ts`, `backend/src/modules/payroll/no-percent-pay-model.spec.ts`
Last verified: 2026-11-30

Date: 2026-11-30 (log assembled from the payroll rules; individual decisions are older — dated where known)
Status: accepted
Decided by: project owner (recorded in the rules; user quotes kept where they explain the choice)

One section per decision. The rules themselves live in `docs/agents/payroll/`; each
rule there links here for its "why". Template: [0000-template.md](0000-template.md).

## P1 Live balance and automatic sealing

**Context.** The balance used to be accumulated only from CLOSED periods while penalties
(rewash, waiver, manual) were deducted on the event day: "minus today, plus at month end".
For a daily-paid worker this was an outright lie: after working, the balance was 0; after a
penalty it was NEGATIVE ("worker owes") although the cashier owed money. The page carried an
apology banner («Avval hisoblang, keyin to'lang»). Separately, the client used to send a
`…T00:00:00` / `…T23:59:59` string and the UTC process put the boundary at 05:00 local
(work at 00:00–05:00 missed, SALARY expense a day late). Once the balance is live, a manual
close does nothing for the cashier; the user: «pul darhol tushsa, yopish nima qiladi?», then
«qo'lda yopish ortiqcha».

**Decision.** The balance is live (accrued + `pending` + out-of-pocket − paid); sealing only
moves `pending` to `accrued` and books SALARY into the month. Sealing is automatic
(`PayrollCloseScheduler`). The client sends a calendar day and the server applies
`businessDayEdge`. A seal is NOT a money state. A sheet cannot be cancelled — differences are
fixed with bonus/penalty. `compensation_plans.pending_bonus` (a second, wait-until-close bonus
path never shown on any screen) was dropped; migration `1792030000000-DropPendingBonus`
converts a non-zero value into an ordinary bonus (expense + ledger + adjustment) so promised
money does not vanish.

**Rejected alternatives.**
- Manual close by the cashier — removed (`1792070000000-RemoveManualPayrollClose`); it duplicated «Berdim».
- Cancelling the last sheet — "money is already paid"; only a difference remains and a bonus/penalty states it better (with a note, at once, without touching the sheet or reports); cancelled rows left nothing visible on screen.
- Showing «To'langan / Hali to'lanmagan» on the worked-days calendar — the user: «bu tushunchani qayerdan olyapsan?».
- Industry check (why automatic): everywhere ACCRUAL and PAYMENT are separate (1C «Начисление» ↔ «Ведомость»; Cleanet: balance ↔ «Berdim»). Gusto AutoPilot and QuickBooks Auto Payroll close by themselves; QuickBooks does not automate variable pay because closing there moves money from the BANK — here human control is in «Berdim». In 1C accrual is manual because it computes TAX; Cleanet does not.

**Consequences.** Guards: `live-balance.spec.ts` (also asserts `pending_bonus` is absent),
`payroll-close-scheduler.spec.ts` (`/payroll/finalize`, `PAYROLL_CLOSE`, `voidOne(` absent),
`business-day-edge.spec.ts`, `frontend/src/modules/payroll/period-boundary.spec.ts`,
`activity-days-no-paid-state.spec.ts`. Going back to a manual close means restoring
endpoints, actions and screens — unlikely and not wanted.

## P2 Employee account as a monthly statement

**Context.** One account was shown in three ways: a cumulative receipt for all time, four tabs
(journal / bonuses / penalties / out-of-pocket) and a journal with «Avans», «Hisob-kitob»,
«Mukofot berildi», «Ish haqi yopildi». The user: «hamma narsa chalkashib ketyapti».
Cumulative sums grew unverifiable; daily work was ABSENT from the journal (the balance grew
and nothing said why — Uber/Wolt earnings screens answer that question). Employees had five
personal pages with the same money number in three places.

**Decision.** A bank-statement model: one number on top, day-by-day rows by month, five
words (Ish / Mukofot / Jarima / Xarajat qaytariladi / Berildi); advance, settlement and
reimbursement are one cashier action, so one type «Berildi» (the row TITLE states why). Daily
pay and work pay are two rows (a daily rate merged into «Ish haqi · 3 ta buyurtma yopildi»
looked like order income — the user rejected both merging into one card and a formula in the
row). The tab is «Tarif», not «Maosh sharti» («notog'ri tanlangan nom»); the «Maosh turi»
badge stays (the user preferred it after trying numeric rows). The big number stands alone as
today's balance («bu faqat shu oynikimi yoki hisobidagi pulmi?»), month numbers are an equation
on the statement card. Two personal pages (Uber/Bolt/Yandex Pro model): money in one place
(«Hisobim»), results in one place («Natijalarim»); penalties are statement rows with a filter.

**Rejected alternatives.**
- Keeping the receipt + four tabs — unverifiable, hides daily work.
- A penalties page rebuilding penalties from the old model (waiver liabilities, system rows (`rewash_pay_back`, `incentive_revoked`) counted as «Qo'lda yozilgan», cancelled waiver penalty left in the total, a 2-year window) — disagreed with the statement; removed with `getMyPenalties`.
- Two cards (schedule and next payday) in the account top — the schedule is the same for everyone and the date follows from it.
- One list for the owner on three pages (employee page, `/payroll/accounts/:id`, `/reports/workforce/:id`) — merged into the worker card tabs.

**Consequences.** Statement vocabulary, tabs and redirects are guarded in
`frontend/src/modules/payroll/account-statement.spec.ts`, `pay-terms.spec.ts`,
`worker-card.spec.ts`. A new money kind must map onto the five words.

## P3 Which day work is recorded

**Context.** Wash pay used to be recorded on the day the ORDER closed: a washer waited weeks
for a carpet the customer kept in storage and got nothing on a cancelled order — the user:
«ular ishlaganidan darrov yoziladigan bo'lishi kerak». Driver percent and operator commission
are computed from the order SUM, which is exact only at completion.

**Decision.** Workshop pay — the day the work finishes (`work_log.completedAt`), whatever the
order status. Driver percent and operator commission — order completion. Driver TRIP fee —
the trip day, independent of the order sum and kept if the order is cancelled later.

**Rejected alternatives.**
- Order completion for workshop pay — see above.
- Commission on cancelled orders — an operator could open a fake order, cancel it and book a commission.

**Consequences.** `work-pay-on-work-done.spec.ts`, `driver-trip-fee.spec.ts`. An unfrozen
old trip equals 0 so the feature does not turn past trips into money on activation.

## P4 Daily rate everywhere, no salary

**Context.** The user: «oylik degan tushunchani olib tashlaymiz — qanaqa xodim bo'lsa ham
kunlik oklad oladi; ishlasa ham, ishlamasa ham yoziladi yoki yozilmaydi — shunga qarab
tuzilishimiz kerak». Owner pay (2026-11-09): «u o'z biznesi uchun oylik olmaydi». Manager
(2026-11-09): «menejer faqat nazorat qiladi». For office roles an operator needs the choice
(order inflow does not depend on them — default every day) and a manager too («loqayd menejer kelmay ham pul olaverishi mumkin»).

**Decision.** Every employee has a daily rate; the owner chooses only WHEN it is written
(`daily_fixed`, `daily`, `none`). `monthly` stays only in history. The owner gets no payroll
(takes money via «Rahbar hisobi»); the manager does not work in the workshop. In the office a
worked day = a day with a system action; the shortcoming is stated openly: a day they came and
touched nothing is not written (later closed by attendance as the single source for office).
Month length uses rate × calendar days (±3% per month, deliberate).

**Rejected alternatives.**
- Keeping the salary alongside — advance/forecast/final-settlement complexity for no gain.
- Attendance cutting pay — the owner issues the penalty for an absent day.
- A fixed 30-day month — kept as the display figure only.

**Consequences.** Migrations `1792230000000-DailyFixedWageType`, `1792240000000-DailyRateForAll`,
`1793150000000-RemoveOwnerPayroll`. Guards `role-pay.spec.ts`, `wage-type-by-role.spec.ts`.
Salary-era code is documented in [legacy](../legacy/payroll-monthly-advance.md).

## P5 No percent-of-price pay model

**Context.** Washers could be paid «Narx ulushi» (`pay_model = 'percent'`, a percent of the
item's price).

**Decision.** Workshop roles are paid ONLY by a unit tariff. Migration
`1792200000000-DropPercentPayModel` converted percent to tariff = price × percent / 100, so
today's pay did not change.

**Rejected alternatives.** Keeping the percent model: if an operator gave the customer a
discount the washer earned less — punished for something they cannot influence; and a service
price change altered pay BYPASSING the rate-change system (date, whom, notice).

**Consequences.** `no-percent-pay-model.spec.ts` (DTO, snapshot, no model choice on screens).
Legacy `percent` on old rows is read; columns stay unread.

## P6 Incentives: separate from the tariff

**Context.** Incentives like «+200 so'm/m²» are a team result, not order work.

**Decision.**
- Four dimensions (Yandex Eda / Uber Quest / sales-bonus model), chosen at creation; one non-archived rule per slot (several rules for one result overlapped tiers and paid one m² twice).
- Calculation is `flat` only. `bracket` had been the default and the user returned it as «juda chalkash» (a non-round price like 222,22 that changed during the day); «pog'ona-pog'ona» and «faqat oshgani» were called unclear twice. Migration `1792270000000-IncentiveFlatOnly`.
- «Har bir xodim kamida» is a FIXED m² (`min_measure`, default 30). A two-stage percent minimum (60% of the daily average, then a per-tier percent) was reviewed with the user and rejected: money goes to each one's OWN m², so a percentage gave no «fairness» but drifted during the day and depended on how many were washing (a manager washing 2 m² lowered everyone's minimum) and put «~» everywhere; a fixed number is known in the morning.
- Money is a BONUS on its own day (`incentive_award_id`), not a work-row rate that landed when the order closed (it showed split across orders in «Yakunlanishi kutilmoqda» and nothing on the day computed).
- Week/month do not split: changes apply from the next period (Uber Quest / sales-bonus model); archive at period END (Stripe `cancel_at_period_end` model) — cutting on the archive day compared a half month with a full-month plan and paid nothing for half a month's work. A not-started rule is edited in place (Gusto/BambooHR/Stripe model); the first version used to appear as a second «future change» and cancelling it raised «qoidaning yagona versiyasi» (the user: «ustma-ust tushib qolish»).
- Place `/incentives` (Moliya), not Settings: a narrow column in one long card was 5 800 px for 4 rules with repeated «Tugmalar nima qiladi».
- A higher tier cannot pay less (200 → 50 000, 300 → 30 000 punished the more productive).
- A team's fixed sum is ONE shared pot («har biriga 500 000 mi yoki bo'linadimi?»).

**Rejected alternatives.** Listed inline above (percent minimum, `bracket`/`excess`
default, per-order bonus rate, mid-period cutting, a Settings card, daily «Bugundan / Ertadan»
for weekly rules — «ertadan» then really took effect two weeks later).

**Consequences.** `incentive-math.spec.ts`, `incentive-dimensions.spec.ts`,
`incentive-bonus-pay.spec.ts`, `frontend/src/modules/incentives/progress.spec.ts`. The old
table of methods: [legacy](../legacy/payroll-monthly-advance.md#incentive-calculation-method-table-superseded).

## P7 One payout schedule for everyone

**Context.** The schedule first derived from the wage type (salary once a month, daily any
day), then split by the kind of money (salary on the 5th, work pay on Monday). The user was
confused both times: «bugun oylik beryapmizmi yoki ish haqimi?», «haftada beryapmiz-u nega
hisobot oyma-oy?». A per-employee rhythm choice (including «Har kuni» for a salaried employee)
was rejected: «oylik xodimga kunlik pul berolmayman-ku — avans berishim mumkin, lekin bu
ishlagan puli emas»; showing a «Pul beriladi» line in the plan dialog was a repeat
(«hammaga bir kunda beriladigan qildik-ku, bu yerda ko'rsatish shartmi?»). The first version of
the payday page (big numbers, «Oylik · 31 avgustgacha» chips, «Hisobda yana …» rows) drew:
«bugun oylik beryapmizmi yoki ish haqimi — chalkashib ketdim».

**Decision.** One company setting (`workPayoutRhythm`) for every employee, no per-employee
rhythm; payment period = account period. The «Maosh berish» page is calm and exact (one
answer on top, plain-sentence reasons, no remainder row). `semi_monthly` removed: salaried
pay is once a month, anything earlier is an advance.

**Rejected alternatives.** Schedule by wage type; schedule by money kind; per-employee rhythm;
the big-number page; a table of «Berdim» buttons (the user disliked the name «Bugun to'lanadi»
and that table).

**Consequences.** `payout-rhythm.spec.ts` (backend and frontend) asserts no choice in the
plan dialog. `compensation_plans.payout_rhythm` stays unread.

## P8 Pay changes: single door and one upcoming condition

**Context.** Two other routes into pay used to exist and both worked silently wrong:
`monthlySalary` in `PATCH /users/:id` (no effect for an employee with history, RETROACTIVE
for one without) and a role change dropping unpaid variable pay. A mid-day work-rate change
priced one carpet at 1500 and the next at 1700 with no notice. The old tariff screen showed
only a raw list («24.09.2026 · Kunlik 100 000»); the user: «o'zgardi, lekin qanaqa qilib o'zgargani haqida hech narsa yo'q». Stacking conditions raised unanswerable questions (does
the form show today or the plan? which date? is «revert to current» a change?) and the
decision silently vanished («o'zgartirdim, saqlanmadi», «chalkashib ketdim»). Cancelling only
the work-tariff plan left the base-pay part so an unchosen condition started tomorrow («bekor qildim, lekin warning turibdi»). «Qachondan» was asked twice in two shapes and two dates (days
in between paid twice) — shown by the user twice.

**Decision.**
- ONE door: `PayrollService.updateCompensationPlan` (rate history + audit + unpaid work pay) and `PayRateChangeService` for work rates; the default effective date is TOMORROW so a day does not split into two prices; no back-dating (difference via bonus).
- Rate changes are shown as FROM → TO and SINCE WHEN, in one component in all places; the employee sees them too.
- «Qachondan» is one question in one place, applying to both base pay and work tariff.
- At most ONE upcoming condition per employee; correction = cancel + re-enter (one extra click, nothing ambiguous). Cancelling cancels the whole condition.
- A scheduled change is compared with the EXPECTED state (not only the current); only a changed field enters the plan (an unchanged field would overwrite a later edit when it took effect); all sources recompute together.

**Rejected alternatives.** Direct writes to `base_monthly`; editing over an existing future
condition; a separate base-pay date field; comparing only with the current value; storing
unchanged form fields.

**Consequences.** `pay-change-entry-point.spec.ts`, `rate-change-flow.spec.ts`,
`rate-effective-correction.spec.ts`, `base-rate-history.spec.ts`.

## P9 Rewash limit and versioned rule

**Context.** «3 free per month» gave a worker with 600 carpets and one with 40 the same limit
(0,5% and 7,5% scored equally). A mid-month rule change confused two places: on the day «3
free» was switched on, earlier returns ate the limit, and past months were read with the
current rule. Reasons «Noto'g'ri o'lcham», «Qadoq», «Shikast» sent items back to the wash
queue and took a penalty from a washer who was not at fault.

**Decision.** The limit is the LAST N JOBS (K free), the decision made and SEALED at the
return (`rewash_window_ordinal`). The rule is versioned (`rewash_rule_versions`): a change of
an enabled rule applies from next month, a favourable one or a never-applied one at once. The
count is by RETURN, the penalty goes only to the latest return. Reasons are only wash quality.

**Rejected alternatives.** A monthly limit; `RATE_THRESHOLD` (a percent) — the sliding window
cannot be recomputed later; «Bir martalik» (`flat_if_any`) — also a monthly count; counting
by item (`COUNT(DISTINCT order_item_id)`) — the first return of a twice-returned carpet
dropped out; mixing non-quality reasons into the penalty.

**Consequences.** `rewash-rule.spec.ts`, `rewash-penalty.spec.ts`, `rewash-overview.spec.ts`,
`rewash-categories.spec.ts`; migrations `1792300000000-RewashRuleVersions`,
`1792590000000-RewashWorkWindow`.

## P10 Employment periods

**Context.** Carpet washing is seasonal: an employee leaves and returns next season. The old
single period (`users.created_at` → `users.terminated_at`) gave two errors: on reactivation
`terminated_at` was cleared and the days in between were paid BACKWARDS; the start was pinned
to `created_at`, so an employee entered on 23 September who had worked from 1 September lost
22 days of salary (the user: «nega 2 kun hisoblayapti?»). Earlier still only an `is_active`
boolean existed: a departed salaried worker got the full salary every month.

**Decision.** `employment_periods` (several per employee, both ends inclusive); blocking
(`is_active`) does not touch them; rehiring creates a new period.

**Rejected alternatives.** One period on the user row; deriving employment from `is_active`.

**Consequences.** Migration `1792150000000-EmploymentPeriods`; guards `employment-period.spec.ts`
and `frontend/src/modules/users/employment.spec.ts`.

## P11 Weekly pay period is Monday to Sunday

**Context.** Money is paid weekly while the account was month-by-month, so a month boundary
cut a pay week (the user: «haftada yopyapmiz, nega oylik hisobot?»). The period used to be
"7 days before payday", so a company paying on Saturday had a pay week Saturday–Friday, not
matching the incentive and report week.

**Decision.** On a WEEKLY company schedule the default account period is the pay period; the
week is always Monday–Sunday, payday the first configured day after Sunday (the user chose
anchoring the week to Monday; if payday is not Monday, lateness is those days). The monthly
accounting seal stays on the calendar month.

**Rejected alternatives.** Seven days before payday; a calendar-month account on a weekly schedule.

**Consequences.** One decision point `resolveViewPeriod`; guards `payout-period.spec.ts`,
`fixed-daily-blocks.spec.ts`.
