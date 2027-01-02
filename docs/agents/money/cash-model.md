# Cash model — rule 0, six rules, scenario table

Applies to: `backend/src/modules/ledger/**`, `backend/src/modules/expenses/**`, `backend/src/modules/payments/**`, `backend/src/modules/reports/cash-close*`, `backend/src/common/settings/company-readiness.ts`
Guard specs: `backend/src/modules/ledger/cash-scenarios.int.spec.ts`, `backend/src/modules/ledger/cash-integrity.spec.ts`, `backend/src/modules/expenses/expense-model.spec.ts`
Last verified: 2027-01-02

This file is the SINGLE source of the cash rules. Other money docs link here and
never restate a rule. Status: IN FORCE (introduced 2026-10-06; 2026-10-07 added
rule 0: only a cashier receives money). Why the model looks like this:
[ADR 0009](../../decisions/0009-money-attendance.md#cash-model-rule-0-only-a-cashier-receives-money).
- Role sets in code: `CASH_RECEIVER_ROLES` (only the cashier receives money; `isCashReceiver` in `money-place-rules.ts`) and `DRAWER_HOLDER_ROLES` (only the cashier is responsible for the cash drawer). A workshop without a cashier does not work and there is DELIBERATELY NO exception — an exception is where errors come in: «Ishga tayyorlik» has `cashier` as a blocker.

Changing a rule: update this file FIRST, then `backend/src/modules/ledger/cash-scenarios.int.spec.ts`.
That spec tests EACH row of the scenario table on real Postgres. It is an `.int.spec`
and CI does not run it — `docker compose up -d postgres`, then `cd backend && npm run test:int`.
Fast guards (no Postgres): `npx jest src/modules/ledger src/modules/expenses`.

---

## Rule 0 — ONLY A CASHIER RECEIVES MONEY

Whoever counts the drawer and carries its shortage also takes the money in. Everyone
else (driver, washer, packager, OWNER) COLLECTS money and hands it to a cashier;
operator and manager never touch money.

| Role | With money |
|---|---|
| Cashier | Receives: cash, verifying a Click/card receipt, debt payment, money from a driver, closing an employee's debt in cash. Refunds also leave the drawer — the cashier pays them |
| Owner | Does NOT receive money and never touches the main drawer («Asosiy kassa»): if the owner writes an expense, the cashier presses «Pul berildi»; salary is never paid from the drawer, only from owner cash, a card or the bank. SEES everything; takes money from the cashier via «Pul topshirish». Decides: waiver, review, reopening a day |
| Driver, washer, packager | Collect → hand to the cashier |
| Operator, manager | Never touch money |

**A workshop without a cashier cannot operate** — nobody can receive money.
«Ishga tayyorlik» (readiness) shows a BLOCKER (`cashier`, in `company-readiness.ts`):
until a cashier is added, the driver's money stays «topshirilishi kutilmoqda».
There is deliberately NO exception — an exception is where errors enter.

A Click or card transfer does not land in a drawer, but verifying it is also
"receiving" — so it is a cashier's job too.

## Six rules

**1. A cash place is a place. Money is written where it physically is.**
Cash a cashier receives goes to the drawer they work at (usually «Asosiy kassa»; the
additional drawer if they are its responsible person). «Rahbar kassasi» is company
money in the owner's pocket; money reaches it only when a cashier hands it over.
(Resolution: `MoneyPlaceResolver`; see [places.md](places.md).)
**When you write a new cash entry, PASS the actor (`createdById`)** — the drawer is derived from it. Without it the money lands in
«Asosiy kassa» ownerless (`POST /payments` was fixed for this reason). Edit/reverse returns money to THE SAME drawer (see places.md).

**2. The person who GAVE the money approves — there is no other approval.**
- Expense written by whoever holds that drawer → money leaves IMMEDIATELY.
- Written by someone else (operator; owner) → the money counts as not left the drawer
  until the cashier presses «Pul berildi» (`PATCH /expenses/:id/cash-ack`; or rejects with a reason).
  Such an expense is NOT subtracted and the day cannot be closed until resolved.
- Salary: the payer writes it, it leaves immediately, no approval — EXCEPT money a cashier writes to
  THEMSELVES or to another cashier (owner, 2027-01-01): the owner approves it first, see
  [payout-payday.md](../payroll/payout-payday.md#a-cashier-paying-themselves-or-another-cashier). From the drawer only
  a cashier pays salary; the owner pays from owner cash, a card or the bank.
- Pocket expense (does not touch a drawer; the company owes the employee) → the owner
  approves, because it is a DEBT decision (`EXPENSE_APPROVE`; the owner's red queue is only this).
- Code: `ExpensesService.holdsCash` / `statusFor`. The owner's «Tasdiqlash» door routes
  company-money expenses into this rule. On the shared drawer the holder is the cashier
  (`isCashierHeld`); on a workshop with no cashier, the owner.

**3. The owner reviews expenses LATER — it does not affect the cash balance.**
A «Ko'rib chiqilmagan» list (`PATCH /expenses/:id/check`, `checked_*` columns; badge not red).
Choices: «To'g'ri»; if the owner disagrees, two ways:
- «Xato yozuv» — voided (open day: money returns to the drawer; closed day: via rule 4);
- «Asossiz sarf» — the expense stays (money really left), a penalty is written to the
  employee through the pay window.

**4. A closed day's cash figure is the COUNT. Cash is not touched afterwards.**
A past-day mistake is written with «Yopilgan kunni tuzatish»: a forgotten expense or
money given to an employee EXPLAINS the shortage; an expense voided as «Xato yozuv»
explains the surplus. Drawer cash does not change; profit-and-loss stays right. An
unwritten INCOME (surplus) has no correction — its reason is the mandatory note at closing
(the drawer does not know where money came from and does not guess). Plain edit/delete does
not touch a closed day and redirects to this action. The days chain stays intact; «reopen only the last day» («faqat oxirgi kunni qayta ochish») is now rarely needed.
- `LedgerService.post` → `assertCashDayOpen` rejects a cash entry dated BEFORE a count and redirects to the correction.
  «Before a count» means ANY later count of that place, not only the count of the entry's own day (`closedRecordAt`,
  2026-12-23): an expense dated the 21st, after that day's count, used to pass while the 22nd was already closed, and the
  counted 654 000 of the 22nd silently became 646 000. The correction goes to the first count that saw the money.
- Money is not given in the future: an expense, an employee payment or a bonus PAID IN CASH dated later than now is refused
  (`assertMoneyNotInFuture`, 10 minutes for clock differences) — it would not leave today's drawer and the close would
  show a shortage without a reason.
- A later-written expense/salary is linked to the close: `expenses.cash_close_id`,
  `employee_payments.cash_close_id` (derive: Cr `CASH_OVER_SHORT`, cash untouched, explains the shortage).
- A wrong expense voided in a closed day gets `voided_close_id` (the cash row stays; the
  cash difference replaces the expense). Result: «izohlanmagan farq» = `record.corrections.remaining`.
- Reopening clears the links back to a plain entry (`reopen`). `rebuild` and `reconcile`
  derive exactly the same result from these columns.
- `allowClosedDay` is only for: a cash difference, opening balance, `rebuild`, and voiding a wrong
  entry (cash net 0 that day). On a refund BOTH entries are dated TODAY.

**5. All of a cashier's pending work is in ONE list** — at the top of «Kunlik yopish» and
«Kassalar»: driver's money, transfers handed to me, expenses awaiting «Pul berildi».
Only an expense awaiting «Pul berildi» BLOCKS closing the day (it changes the drawer
balance); the rest are warnings.

**6. Several cashiers on one drawer — SHIFT HANDOVER (optional).**
Companies work differently; the system handles both WITHOUT configuration:
- each cashier has their own drawer — an additional drawer with a responsible person;
  each closes their own day, the shortage is exactly theirs;
- one drawer, cashiers take turns — mid-day «Smena topshirish»: the LEAVING cashier counts,
  the ARRIVING cashier says «Qabul qildim». The difference (shortage/surplus) is booked at that
  moment and belongs to the cashier who HANDED OVER — not to whoever closes in the evening.
  Not accepted if the drawer balance moved after the count (recount); a cashier never accepts
  their own count.
- Third style — side by side on one drawer without a handover: nobody can pin a shortage on one
  person, so «Javobgarlikka yozish» is NOT fixed on the closing cashier — the owner picks from the
  cashiers who worked that day (`byPerson`) and may split it (`CashClosePage` → `penaltyStaff` / `sharedDay`).
Shift handover is NOT mandatory: unused, everything works as before; the difference appears at
the day close. The day summary «Kim qancha» shows what each cashier received and gave (ledger actor).
- Code: `CashShiftService`, `cash_shift_counts`, `GET|POST /money/shifts`, `ShiftHandoverCard` (web/mobile).
  The difference is booked at ACCEPT time (`LedgerRefType.CASH_SHIFT`, `deriveFromCashShift`;
  `rebuild`/`reconcile` cover it).
- Staleness marker is the drawer BALANCE, not time: comparing by time failed when app and database
  clocks differed (an int test caught it).
- Shown only on the shared drawer with at least two active cashiers (`enabled`).
- The day summary row «Smena topshirishda kamomad/ortiqcha» (`shiftDiff`); the «Kim qancha» table
  (`byPerson`, only on a day when several people worked). Notification kind is `cash_close_shortage/surplus` (`cash_close_shortage`/`cash_close_surplus`)
  (topic unchanged), text key `cash_shift_*`, actor — the cashier who handed over.

Screen status names (fixed): «Kassadan berilishi kutilmoqda» (drawer money, the giver
approves) and «Rahbar tasdig'i kutilmoqda» (pocket money, debt). The single word
«Tasdiqlanmagan» is no longer used.

---

## Scenario table

Each row is tested in `backend/src/modules/ledger/cash-scenarios.int.spec.ts` (row 28 — in
`backend/src/modules/payroll/self-payout.int.spec.ts`).

| # | Situation | What happens |
|---|---|---|
| 1 | Cashier took cash from a customer | Main drawer («Asosiy kassa») |
| 2 | Customer handed money to the owner | Owner does not receive — redirects the customer to the cashier (the system has no receive button for the owner) |
| 3 | Owner took an advance at the workshop desk | Owner is a COLLECTOR: the advance is «topshirilishi kutilmoqda», the cashier receives it |
| 4 | Driver brought money | Cashier «Qabul qildim» → main drawer. If short — reason mandatory, the remainder stays with the driver and the driver answers it (rows 30–31) |
| 5 | Cashier paid an expense from the drawer | Leaves immediately. The owner reviews later |
| 6 | Operator wrote an expense, the cashier paid | Cashier «Pul berildi» → leaves; «Berilmadi» → rejected with a reason |
| 7 | Owner wrote an expense from the main drawer | Same as 6 |
| 8 | Owner pays from own pocket (owner cash) | Immediately |
| 9 | Workshop without a cashier | Cannot operate: «Ishga tayyorlik» — blocker «Kassir yo'q». Add a cashier (or give an employee the cashier role) |
| 10 | Cashier handed money to the owner | Owner «Qabul qildim» — two-way |
| 11 | Owner wants to take money from the drawer | Cashier hands over, owner receives |
| 12 | End of day | Pending items resolved → counted → if there is a difference the reason is mandatory, the owner is notified |
| 13 | A 30 000 expense forgotten yesterday is found | «Yopilgan kunni tuzatish»: yesterday's 30 000 shortage is explained, the drawer does not change |
| 14 | An expense amount in a closed day is wrong (80 000, not 100 000) | Via correction: the difference is re-explained |
| 15 | Owner disagrees with an expense | «Xato yozuv» or «Asossiz sarf → jarima» (rule 3) |
| 16 | Money refunded to a customer | The cashier refunds; leaves the drawer today, the old day is untouched |
| 17 | Two cashiers on one drawer, SIDE BY SIDE (no shift handover) | One main drawer; one of them closes the day. The shortage is not pinned on the closer: in «Javobgarlikka yozish» the owner picks which of that day's cashiers and how much; may split |
| 18 | The responsible cashier left | The drawer becomes shared, money is not locked |
| 19 | A penalty was written for a shortage, then the shortage was explained | The correction window shows the linked penalty and offers to cancel it |
| 20 | Click / card transfer | Does not hit a drawer, lands at its own place |
| 21 | Several owners | Each has their own «Rahbar kassasi»; rule 2 applies to each |
| 22 | Two cashiers take turns, swap at noon | The leaver counts and presses «Smena topshirish», the arriver «Qabul qildim»; the difference is booked to the leaver (rule 6) |
| 23 | A payment arrived in the drawer after the shift was counted | Accept is rejected — recount |
| 24 | Owner: "who took and gave how much today?" («bugun kim qancha oldi va berdi?») | «Kunlik yopish» → «Kim qancha» table |
| 25 | An order with a cash advance is split into two (2026-12-23) | The money does not move: the drawer, the day and the cashier stay the same, only the entry is divided between the two orders ([split-and-repeat.md](../orders/split-and-repeat.md)) |
| 26 | An expense is dated into a day before a closed day, after that day's own count or on a day never closed (2026-12-23) | Refused, sent to «Yopilgan kunni tuzatish» of the closed day that counted the money. Money given after the LAST count is written as usual and lowers the next morning's balance |
| 27 | A cashier closes tomorrow, or types an expense with tomorrow's date (2026-12-23) | Refused |
| 28 | A cashier writes salary, a reimbursement or a bonus to themselves (2027-01-01) or to another cashier (2027-01-02) | Nothing leaves the drawer: the owner gets a request. On approval the money leaves the cashier's own place at THAT moment, in the cashier's name; on rejection nothing is written (`self-payout.int.spec.ts`) |
| 29 | An expense, salary or cash bonus is larger than the cash in that DRAWER (2027-01-02) | Refused (`LedgerService.withCashCover`): money that is not there cannot be given. An operator's expense may still be written — the check runs at «Pul berildi» |
| 30 | The driver presses «Topshirdim» (2027-01-02) | The drawer does not change: it is a dated claim on every cash payment in their hands. The cashier is notified; until «Qabul qildim» the driver can undo it. Optional — the cashier can accept without it |
| 31 | The cashier accepted less than expected (2027-01-02) | The counted cash enters the drawer at once. The driver is told and answers «Roziman» or «Noto'g'ri»; on «Noto'g'ri» the owner says who has the money. Neither the answer nor the verdict moves money: if the cashier has it, the CASHIER accepts the remainder |
| 32 | An employee says «Olmadim» about money written as given to them (2027-01-02) | The ledger does not change: the payment already left the drawer. The owner decides; «Berilmagan» tells the giver to hand over that same money and the question stays open until the employee presses «Oldim» ([payout-payday.md](../payroll/payout-payday.md#the-employee-confirms-the-money)) |
| 33 | The customer paid online through Rahmat (2027-01-02) | Does not hit a drawer: lands at the «Rahmat» place; the owner moves it to the bank with «Bankka tushdi» and the fee becomes an expense, exactly like Click |
| 34 | The opening balance is entered (or changed) AFTER the drawer was already counted (2027-01-02) | The drawer balance does not change — the count saw that money and booked it as a surplus. The sum explains the difference of the FIRST closed day |

Row 29 details:
- Compared AFTER the entry is posted: on an edit the old sum returns first. A change that makes an already negative
  drawer better passes. Money handed over but not yet accepted is not free.
- Not checked: «Rahbar kassasi» (the owner may pay from their own pocket — only a warning), card and bank (their income is not fully recorded), «Yopilgan kunni tuzatish» (touches no cash), a refund
  to a customer (it also undoes a wrongly recorded payment).
- A company that never entered its opening balance is stopped here: the message says to record the income or the opening
  money. Rejected: the earlier warning only — people saved anyway and the drawer went negative.

Row 34 details (`MoneyPlacesService.setOpening`, `money_places.opening_close_id`, `opening_close_amount`):
- Before, the sum was added to the cash on top of the count: 600 000 counted, 500 000 entered → the drawer showed
  1 100 000, and the surplus stayed in the profit. Same idea as rule 4: a correction explains, cash is not touched.
- The part already in cash when the drawer was counted stays there; only the change goes to `CASH_OVER_SHORT`.
- Reopening that day turns it back into a plain opening balance (`openingBackToCash`); the day is counted afresh.
- Old double entries are not touched by themselves. If the drawer was not counted since, changing the sum to 0 and back
  removes the extra cash; if it was counted, that count has already booked the difference.
- Rejected: refusing the entry and asking to reopen the day — only the last day can be reopened, so after a week of
  closed days the owner could never enter it.

Rows 30–31 details (`CashHandoverService`, `cash-handover.int.spec.ts`):
- Evidence only: no ledger row, no block on accepting money or closing the day. Rejected: the owner's verdict
  booking the remainder into the drawer — rule 0, money does not move on the owner's word alone (same as `ownerMoveHint`).
- The collector is anyone in `my-pending-handover` (driver, on-site washer, workshop desk, owner), so texts say «xodim».
- «Topshirdim» stamps `payments.handed_over_at` and carries the total the person saw; a different sum on the server is
  refused. Cash collected later is not covered and needs its own press. Money still in dispute is never covered.
- A stamped payment and a remainder with a short record (`cash_handover_shorts`) cannot be edited or cancelled as an
  advance by its collector: the disputed sum would disappear.
- The short record closes when the remainder is accepted. A second short acceptance opens a new record.
- The cashier's bulk button sends the payment ids and the total on screen, so cash collected a minute ago is not
  accepted unseen; disputed money is accepted only one by one.
- Rejected: a code or QR for every handover (owner, 2027-01-02) — it proves two people stood together, not how much
  money was given, and a code is easily read out over the phone.

**Through the AI assistant (2026-12-07).** An expense, a debt payment or a pay link proposed by AI
is executed by the SAME service as the screen (`AssistantMoneyActionsService`), so every rule and
row above holds unchanged; AI adds no money path of its own. Rules:
[AI money actions](../ai-assistant/actions-alerts.md).

## Existing companies (`ownerMoveHint`)
- Shorter wording of the same question: «Rahbar kassasidagi N so'm sexdagi qutidami?» (`ownerMoveHint`; N = the cash that came into owner cash from payments). «Ha» (yes) moves it to the workshop drawer.

- Old entries do not change — the new rule applies only to new movements.
- Money the owner received earlier sits in «Rahbar kassasi» but may physically be in the
  workshop drawer. In «Kassalar» the owner gets a ONE-TIME question: «Rahbar kassasida N so'm bor — bu pul sexdagi qutidami?» (`MoneyPlacesService.ownerMoveHint`, `POST /money/places/:id/move-hint`).
- N = cash that landed in owner cash DIRECTLY FROM A PAYMENT (what a cashier handed over does not count),
  capped by the current free cash.
- «Ha, qutida» — HANDED to the main drawer and moves once the cashier counts and says «Qabul qildim»
  (rule 0: it does not move on the owner's word alone). «Yo'q, pul menda» — nothing moves.
- The answer is stored in `money_places.move_hint_resolved_at`; the question never reappears.
- Company-money expenses that were awaiting owner approval become «Kassadan berilishi kutilmoqda» —
  the cashier decides.

Migration-plan history of this model (K12 removal/addition list, K14 work order) is in
[legacy](../../legacy/kassa-model-history.md).
