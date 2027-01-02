# Payout schedule, payday list, payment dialog

Applies to: `backend/src/common/utils/payout-rhythm.util.ts`, `backend/src/modules/payroll/payroll.service.ts`, `backend/src/modules/expenses/expense-reimbursement.service.ts`, `frontend/src/pages/PaydayPage.tsx`, `frontend/src/modules/payroll/payday-reason.ts`, `frontend/src/modules/payroll/payout-rhythm.ts`, `frontend/src/components/finance/RecordEmployeePaymentDialog.tsx`
Guard specs: `backend/src/common/utils/payout-rhythm.spec.ts`, `backend/src/common/utils/payout-overdue.spec.ts`, `backend/src/modules/payroll/payment-record.spec.ts`, `frontend/src/modules/payroll/payout-rhythm.spec.ts`, `frontend/src/modules/payroll/payday-reason.spec.ts`, `frontend/src/modules/payroll/payment-kinds.spec.ts`
Last verified: 2027-01-02

When money is given and how the payday list is built. The balance and the calculation
are in [account-statement.md](account-statement.md); the payout source place and the
ledger side in `docs/agents/money/`. Rationale:
[ADR P7](../../decisions/0003-payroll.md#p7-one-payout-schedule-for-everyone).

## Three concepts — do not mix

| Concept | Decides | Where |
|---|---|---|
| **Wage type** (`wage_type`) | how much and WHEN it is recorded (every day / worked day) | `compensation_plans` |
| **Payout schedule** | when money is given | ONE company setting |
| **Accounting period** | when the books record it | `payrolls` (monthly seal) |

## The schedule: `payroll_settings.workPayoutRhythm`

Column name is historical: `work_only_payout_rhythm`. Values: every day / every week
(**default**) / once a month. Base pay (the daily rate) and work pay are BOTH paid that
day (`payoutComponents` — all parts on one rhythm; one row on screen, `mergePayoutParts`).
Settings: «Pul qachon beriladi», weekday only for weekly, month date only for monthly. The
schedule DAY is on the company (`payout_weekday` / `payout_day`); `monthly` with 31 clamps
to the last day of a short month.

- **The calculation is UNCHANGED** — the balance is one pot. Only "how much to give TODAY" differs (`payoutSplit`): `payable` = balance − the not-yet-due share of salary − the not-yet-due share of work pay (each part: earned after the period boundary of ITS OWN last payout day — `lastPayoutDay` + `payoutPeriodEndDay`). The «Maosh berish» row and the payment dialog's suggestion are this. `nonAdvance` (`payout.due`, `salaryDue`) = balance − ONLY the waiting share of a salary; **an advance exists only for a salary before its payday** — work pay is already earned, giving it before the schedule is not an advance (otherwise work pay handed out mid-week would be booked as «avans»).
- The only thing that changed is «BUGUN qancha berish kerak» («how much to give TODAY», `payoutSplit`).
- **The rhythm recalculates nothing** — the balance is live, the rhythm only builds the «Maosh berish» list. «Maosh berish» is a REMINDER, not a restriction.
- **Single source:** `common/utils/payout-rhythm.util.ts` → `resolvePayoutRhythm` (effective rhythm) and `isPayoutDue` (is it today); frontend mirror `frontend/src/modules/payroll/payout-rhythm.ts`. The server takes the wage type from `resolveRates` — the same source as the calculation. The decision runs on a CALENDAR day (`YYYY-MM-DD`): a weekday from `new Date()` would change the answer by timezone.
- `semi_monthly` was REMOVED: a salaried employee is paid ONCE a month, anything earlier is an advance (a separate concept, not a rhythm). The enum value stays (read as «oyda bir marta»); migration `1792110000000-DropSemiMonthlyPayout` moved the setting to `monthly`.
- The removed manual rhythm choice had the options «Odatdagidek / Har kuni / Haftada …» («As usual / Every day / Weekly …»): a salaried employee could be put on «Har kuni». The owner's remark: a salaried employee does not get daily money. «Oyda ikki marta» («twice a month», `semi_monthly`) was removed too.
- ONE schedule on screen: the «To'lov kuni» tile on the account top (date + muted schedule), and in «Maosh berish» the reason in a plain sentence («19–25 sentabr maoshi», «… kunlik va ish haqi»). Parts (`base`/`work`) are separate only in the account — the rhythm is the same.
- **No per-employee rhythm.** The plan dialog has no choice and no «Pul beriladi» line; the DTO has no `payoutRhythm` (400 if sent) and the `compensation_plans.payout_rhythm` column is NOT read (migrations `1792090000000-PayoutRhythmFromWageType`, earlier `1792050000000-PayoutRhythmByWageType` cleared `on_demand`). No technical «Alohida sozlanmaydi» text on screen.

Guards: `common/utils/payout-rhythm.spec.ts` (backend), `frontend/src/modules/payroll/payout-rhythm.spec.ts`
(mirror, no choice in the plan dialog, advance rule, payment dialog and overdue badge rendering).

## Page `/payroll/payday` — «Maosh berish»

(Formerly «Bugun to'lanadi»; the user disliked both the name and a table of «Berdim»
buttons.) Design rule — CALM and EXACT.

- On top ONE answer — «To'lov kuni: Bugun beriladi — 19–25 sentabr kunlari ishlangani uchun. Bugungi ish 3 oktabr kuni beriladi» (`paydayToday().work`; there is no salary, no separate «Oylik» row), below it one line of total / overdue / given.
- Each row: employee | the reason in a plain sentence — «19–25 sentabr ish haqi», «5–25 sentabr ish haqi · 3 hafta», «Avgust oyligi + … ish haqi», «Ishlagan kunlari (kunlik)» (`paydayReasons`, the period START and END) + last payment | amount | «Pul berish».
- The rest of the balance beyond today's amount («Hisobda yana») is NOT shown — the top answer says when today's work is paid.
- Sections: «To'lov kuni o'tib ketgan», «Bugun beriladi», «Bugun berildi» (`paidToday` — after payment the row must not vanish).
- Logic is in a pure file — `modules/payroll/payday-reason.ts` (web/mobile). The backend gives each part `missedCount`, `firstMissedDay`, `sinceKnown`. Guards: `payday-reason.spec.ts`, `payout-rhythm.spec.ts`.
- The cashier's daily workplace: list, amount and «Berdim». It computes nothing and does not require a close. An employee with a non-positive balance is not listed.
- Demo: `npm run db:seed-payday` (backend) CLEARS the database, makes today's weekday payday and creates every state (overdue, took mid-week, new employee, daily + work, daily only, salaried, took today). The story matches the account to the sum. Its orders carry `PAYDAY_DEMO_MARKER`, and `SeedService` does NOT add its own demo actions (bonus, expense, rewash) to such a company — otherwise a `SEED_DATA=true` server would break the story on every boot.

## The list knows OVERDUE, not only today

A row appears for two reasons:

- `due` — today is payday;
- `overdue` — the previous payday (`previousPayoutDay`) passed and NO money has been given since (`MAX(employee_payments.paid_at)`). Overdue rows are ON TOP with the date.

**Even when today is payday the PREVIOUS one is checked.** `missedDay = due ? null : …` used to
hide an employee who skipped two weeks on exactly the next payday. The row carries the
FIRST missed day (`missedDay`) and how many (`missedCount`). For a never-paid employee's WORK
pay no count (we don't know which week had work); for a salary it is counted. Overdue only if
the employee worked in the period paid on that payday (`payoutPeriodEndDay(missedDay) >= startedOn`):
compared with the payday itself, someone who started on 1 August would be «kechikkan» on the
5 August payday (for July).

**No overdue on a DAILY rhythm, deliberately:** every day is payday, so nothing is
«missed» (`previousPayoutDay` returns `null` for daily). An employee who joined after that
payday is not overdue either — they were not working yet.

**The amount is what is given TODAY, not the balance.** On a Monday payday the balance holds
last week AND today's work; showing the whole balance would let the cashier give next
period's money too. The row's amount is `payable`; the rest is not shown.

The period end comes from each PART's rhythm — `payoutPeriodEndDay`: **monthly — the end of
the past month** (a monthly pay is for the past month, its payday falls in the next),
**weekly — the Sunday before payday** (Monday–Sunday week), daily `null`. The calculation is
`payoutSplit` with `includePaid = true` — a strict window is required and the window lies
after the last seal so no paid work is in it. There are usually two period ends (month and
week) — one calculation for each, the company load once (`pay-compute-cost.spec.ts`, see
[account-statement.md](account-statement.md#compute-cost-do-not-multiply-repeated-load)).
Guards: `common/utils/payout-overdue.spec.ts`.

## Payment dialog

- **A payment enters the audit log.** `recordPayment` was the only one not recorded (`updatePayment` and `deletePayment` were) — so the most important event, money leaving the drawer, was missing from the audit (`this.audit.record(… EMPLOYEE_PAYMENT, CREATE)`).
- **Not enough cash in the drawer — BLOCKED (owner, 2027-01-02; it was a warning before).** Rule and exceptions:
  [cash-model.md](../money/cash-model.md), scenario 29. The history below explains the old choice.
- **(History) Not enough cash — a warning, not a block.** The dialog (web `RecordEmployeePaymentDialog`, mobile `EmployeeAccountView`) reads the chosen place's free cash (`GET /money/places`) and shows `payDialog.cashShort` (i18n `payroll.accounts.payDialog.cashShort`) when the amount is larger. It does NOT block, deliberately. The original reason ("no way to top up the drawer") is outdated: the owner can now hand money to the cashier (`money_transfers`, `OwnerMoneyService`; see `docs/agents/money/`). The rule is unchanged: the recorded free cash may lag the real drawer, and a block would stop paying an employee. The warning is per CHOSEN source (the place's free cash); not for card or bank.
- **Source of the money is chosen** (`employee_payments.source_place_id`, `assertUsableSource`, `defaultMoneySource`) — details in `docs/agents/money/`.
- **Reimbursement allocation obeys the payment TYPE.** `ExpenseReimbursementService.reallocate` used to ignore the type and ran FIFO by date: a payment of «Ish haqi 500 000» marked the oldest out-of-pocket expense «qaytarilgan», and a deliberate reimbursement then found nothing — the dialog asked the cashier a question and dropped the answer. Now rows of type `reimbursement` are allocated FIRST. Other types are allocated too, deliberately: the balance is one pot and overpaid money also covers an out-of-pocket expense — excluded entirely, an employee who got enough money would keep an expense «Qaytarilmagan» forever.

## A cashier paying themselves or another cashier

Owner, 2027-01-01: a cashier used to write a salary or a cash bonus to themselves with no
second person. Now it waits for the owner (`SelfPayoutService`, table `self_payout_requests`).

- `SelfPayoutService.applies`: recipient = the person writing, or a cashier writing to ANOTHER cashier
  (owner, 2027-01-02: two cashiers could pay each other with no one watching). Paying any other
  employee is still immediate; so is the owner paying a cashier.
- `worker_id` receives, `requested_by_id` asked: the money leaves the ASKER's place, in their name; only
  the asker cancels. Texts for the second case are the `*_other` keys.
- Covered: every payment type (also the closed-day correction — otherwise a cashier explains their
  own shortage as their salary) and a bonus, in cash or only to the account (an unapproved accrual
  would make the next payout look earned). A penalty to oneself is not held.
- The gate is inside `recordPayment` / `recordAdjustment`, after validation, so no caller can skip it.
- `approveSelfPayout` runs the same methods as the CASHIER (source place, ledger actor) in one
  transaction with the request; if writing fails, the request stays pending. The date is the
  approval moment, not the request: an overnight request would land in a closed day.
- Approver: only the owner (`COMPANY_ADMIN`), never the requester, even after a role change. NOT in
  `COMPANY_ACTION_CATALOG` and no switch — a switch would reopen the hole.
- One pending request per person and kind (partial unique index): a double tap must not pay twice.
- A cashier cannot change the money of a payment made to any cashier (`updatePayment`); the owner
  deletes it and the cashier asks again.
- Rejected: a «pending» status on `employee_payments` — the balance, payday list, statement and
  ledger all read that table; one forgotten filter would count unapproved money as given.
- Screens: «Maosh berish» (top), the employee's account, the owner's home list (`officeTodo`).
- The closed-day correction has its own texts (`*_closed`): that money is already taken, so «you can
  take it» would invite a second payout.
- The frozen mobile app shows its usual «saved» message for a request.

## The employee confirms the money

Owner, 2027-01-02: an employee was not told at all when a payment was written to them, so a cashier
could write money nobody received. Now every payment and cash bonus opens a receipt
(`PayReceiptService`, table `employee_pay_receipts`) and the employee answers «Oldim» or «Olmadim».

- Evidence only: no ledger row, no effect on the balance, the payday list or closing the day. An
  unanswered receipt blocks nothing, and payments written before this feature are not asked about.
- No receipt when the recipient wrote the payment themselves (an approved self-payout).
- A payment from one cashier to ANOTHER asks the receiving cashier, after the owner's approval. The message goes only once
  the approval is saved (`SelfPayoutApproval.afterCommit`): with no cash in the drawer the approval fails and nothing is sent.
- One receipt per handover: a payment split into salary + advance is one question with the full sum.
  A cash bonus sends the receipt message INSTEAD of the bonus message, not both.
- «Olmadim» goes to the owners and to the person who wrote the payment. The owner says «Berilgan» (the
  question ends) or «Berilmagan» (the giver is told to hand the money over; it ends when the employee
  presses «Oldim»). The employee can press «Oldim» any time before «Berilgan».
- Rejected: «Berilmagan» deleting the payment. People answer the next day, when the drawer is already
  counted, and a closed day's cash is never edited. The money did leave the books, so the giver owes it
  to the employee. A record written by mistake is deleted as before, in the employee's account.
- Changing the SUM closes the receipt and asks again with the new sum, otherwise a cashier could raise it after
  «Oldim». While «Olmadim» is undecided only the owner can change the sum. Deleting the payment closes it.
- Screens: the employee's home and «Hisobim» (`PayReceiptCards`); «Maosh berish» (top) for the owner and
  the cashier; the state on each payment row; the owner's home list.

## Advance rules (legacy `monthly` only)

Advance, «Oylik» (past month only; the excess is an advance), final settlement for a
departed employee and the forecast exist only for old `monthly` plans, which can no
longer exist after migration `1792240000000-DailyRateForAll`. `assertPaymentTypeAllowed`,
`allowedPaymentKinds` and `isAdvancePayout` stay in the code (guards
`payment-record.spec.ts`, `payment-kinds.spec.ts`); the old text is in
[legacy](../../legacy/payroll-monthly-advance.md). A daily or work-only employee gets
only «Ish haqi» (plus «Xarajatni qaytarish» when an expense is open).
