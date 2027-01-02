# Cash places — who holds the money

Applies to: `backend/src/modules/ledger/**`, `backend/src/entities/money-place.entity.ts`, `backend/src/entities/money-transfer.entity.ts`, `backend/src/entities/payment.entity.ts`, `backend/src/entities/ledger-entry.entity.ts`, `backend/src/modules/payments/**`, `frontend/src/modules/money/**`
Guard specs: `backend/src/modules/ledger/money-places.spec.ts`, `backend/src/modules/ledger/cash-integrity.spec.ts`
Last verified: 2027-01-02

The cash rules (who receives money, expense approval, closed days, shift handover)
are only in [cash-model.md](cash-model.md). This file covers the place model.
Why each rule exists: [ADR 0009](../../decisions/0009-money-attendance.md).

## Model

The ledger has ONE «Naqd» (cash) account, but every cash row records WHICH cash place
holds it (`ledger_entries.place_id`). Cash places: main drawer («Asosiy kassa»),
owner cash («Rahbar kassasi»), additional drawers, cards, bank, Click.
Why: [ADR](../../decisions/0009-money-attendance.md#a-cash-place-is-a-place-not-a-person).
- Why the place model: before, a cashier handing money to the owner was recorded as a bank «Inkassatsiya», and nothing answered «qaysi pul kimda?» («which money is with whom?»).

**A cash place is a PLACE, not a person** (`MoneyPlaceResolver`). Money goes where it physically is:
- a cashier assigned as the RESPONSIBLE person of an additional drawer → that drawer;
- everyone else, and any entry without an actor → «Asosiy kassa»;
- owner cash receives money only on purpose: the cashier does «Pul topshirish», the owner accepts.
- The owner-cash choice «keepWithMe» was REMOVED: once the owner stops receiving money (rule 0), the question «pul qutigami yoki cho'ntagimgami?» («in the box or in my pocket?») no longer exists. The full model: [cash-model.md](cash-model.md). Before, every cashier automatically got a separate drawer and several virtual drawers appeared in one workshop box — the owner was confused: «bu pul qaysi kassada?» («which cash place is this money in?»).
- An additional drawer (second cashier desk, a branch) is opened ONLY manually by the owner
  (`POST /money/drawers`: name + optional responsible person). One employee — one open drawer;
  a drawer holding money cannot be closed.
- Migration `1792420000000-MergeCashierDrawers` archived the old automatic drawers by merging
  them into «Asosiy kassa» with a confirmed transfer (history and old closes kept).

**Owner cash is per PERSON** (the difference from cashiers). Cashiers share one physical box, so
«Asosiy kassa» is single; owners do not share a box — each one's money is in their own pocket.
- Each owner has their own place (`money_places.user_id`, `MoneyPlaceResolver.ownerCashFor`,
  index `UQ_money_places_owner`); it is created on first access.
- Only its owner manages it (see permissions below): another owner sees the balance but cannot
  take from it — transfers between owners are two-way too. The notification goes ONLY to THAT owner.
- A company with ONE owner changes nothing: the name stays «Rahbar kassasi», no «Meniki» marker.
  The name («Rahbar kassasi — Abbos») gets the person only when there are SEVERAL owner cash places.
  The decision is on the server in ONE place: `placeUserName(p, sharedOwnerCash)`. When a new
  place returns a cash place name, call it — never write `p.user?.fullName` directly.
- A former owner's cash is made ownerless (`ensurePlaces`) so a leaver's or role-changed person's money
  is not locked: any owner manages an ownerless owner cash; hidden when empty.
- Which places a screen shows is ONE rule, `visibleMoneyPlaces` (the cash list and the readiness checklist,
  `cashPlacesWithoutOpening`; 2026-12-23). Before, the checklist counted every place, so a former owner's hidden
  empty cash stayed «kiritilmagan» with nowhere to enter it. Rejected: marking it confirmed when the owner leaves —
  nobody answered the question, and money can still land there later.
- When no handover place is chosen, the money goes to the closing owner's own cash, otherwise to the oldest owner cash (`defaultOwnerCash`).

**Bank and Click — ON DEMAND** (`ensurePlaces`, `activatePlace`, `POST /money/bank`).
Rahmat works the same way in its own place (`isMerchantPlace`, [online-pay.md](online-pay.md)).
Always present: only «Asosiy kassa» and «Rahbar kassasi». The first online Click payment opens
Click AND Bank automatically (Click settles to the bank); a company with an account number gets
Bank via the owner's «Bank qo'shish». Migration `1792440000000-HideUnusedBankClick` archived never-used Bank/Click.

## Permissions — ONE place (`modules/ledger/money-place-rules.ts`)

- A cashier's drawer — only its owner (an owner cannot take on their own either: it would void the two-way confirmation).
- «Asosiy kassa» — cashiers. `canManagePlace` returns `true` for an owner too (they see the
  balance), but every action is stopped by `isCashierHeld`; a NEW action must check BOTH.
- «Rahbar kassasi» — only THAT owner. «Bank» — owners. A cashier does not see others' balances (`canSeePlaceBalance`).

## Transfer — TWO-WAY (`money_transfers`)

The giver hands over, the receiver says «Qabul qildim»; until then the money is with the giver and
NOTHING is written to the ledger. If the receiver also manages the destination — it is instant.
Free money = balance − pending expenses; one cannot hand over more (`assertAvailable`; the bank is
not checked — Click receipts are not yet in the system).

Other safeguards:
- the owner never takes money out of the shared drawer on their own, and money they put in does not move
  until a cashier accepts; nobody accepts their own handover (the `places` response carries `canTransferFrom` /
  `instantIn`, `canSend` = source of expense/salary);
- an additional drawer whose responsible person left becomes shared (`releaseOrphanedDrawers`); a place with
  a card holding money or a pending transfer is not archived;
- a transfer has a client key (`client_request_id`, duplicate-click guard); a notification failure does not
  fail the action (`notifySafely`); rejection requires a reason; on cancel the receiver gets `money_transfer_cancelled`.
- Notification topic `cashbox`: on handover → people managing the destination (`money_transfer_pending`);
  on accept/reject → the giver. Instant money: no notification (no second party). The place name is rendered in the
  customer's language from `data.fromKind/fromName` (`render-notification.ts` → `moneyPlaceLabel`). The count on the
  «Kassalar» menu item (`moneyIncoming`) = money sent to me awaiting acceptance (`money-transfer-notification.ts`).

## Opening balance

`money_places.opening_balance` + `opening_at`, `opening_by_id`. A company starting on the system already holds money
in drawer/card/bank; unwritten, the first salary would drive the drawer negative and the first day close would
show existing money as «surplus».
- Ledger: debit the place, credit `OPENING_EQUITY` (`deriveFromOpening`) — NOT income.
- Owner only (`PUT /money/places/:id/opening`); not on Click (money lands there only from online payments).
- A correction = reversing entry + a new one with the SAME date (`opening_at` unchanged); otherwise the balance moves
  to the correction day and shows up as income in day close.
- Day close adds it to «Kun boshidagi pul» (even if entered mid-day), not to the income row.
- Entered after the drawer was counted → it does not change the cash: scenario 34 in [cash-model.md](cash-model.md).
- Dated BEFORE the place's FIRST movement (`firstMovementBefore`): otherwise earlier movements would show a negative
  balance in history.

## Rebuild fixes only what does not match (2027-01-02)

«Qayta hisoblash» (`LedgerService.rebuild`) compares each source with its ledger rows (net per account and place; the date
too when there is a single entry) and rewrites only the sources that differ, are missing, or have no source row any more.
- Why: a source row holds only its CURRENT state. Deleting the whole ledger lost the history: a payment taken on day 1 and
  refunded on day 4 vanished from both days, the opening cash of the closed days in between changed, and `reconcile` still
  said everything matched because it compares totals.
- Two rebuilds at once wait for each other (advisory lock). Rejected: storing the refund date on the payment — every other
  correction (expense, pay, opening balance) has the same problem.

## Rebuild does NOT move the cash place (IMPORTANT)

A cash payment's drawer is stored on the payment itself — `payments.cash_place_id` (separate from `place_id`, which is
only the card of a card transfer). `LedgerService.post()` stamps it on the first entry; the column is `update: false`,
so it is written with a raw `UPDATE` (a `save()` on a stale in-memory copy would blank it).
- Edit/reverse: money returns to THE SAME drawer — `post()` first looks at the source's previous cash row;
  `reverseByRef` reverses by account + place.
- For an old expense/salary with no source, `rebuild()` keeps each source's current drawer
  (`cashPlaceHint`). Resolution order: previous ledger row → remembered drawer → the actor's role.
Why: [ADR](../../decisions/0009-money-attendance.md#rebuild-does-not-move-the-cash-place).

## Cards and «where the money came from»

- Card = `MoneyPlaceKind.CARD`, ledger `card` + `place_id`. Unlike a drawer it is opened MANUALLY (owner, with a name); the
  holder is optional; the owner and the holder manage it. Never deleted — archived.
- Cards and «pul qayerdan» («where the money comes from»): see the source-place rules below.
- Salary (`employee_payments.source_place_id`) and company-money expense (`expenses.source_place_id`) record WHERE
  it was paid from — drawer, card or bank; the line is picked by `LedgerService.sourceLine`. The source is validated on the SERVER
  (`assertUsableSource` — only a place the actor manages). An empty source = the old path (cash, the actor's drawer).
- The default source comes from one rule: `defaultMoneySource` (own drawer → owner cash → cash drawer; a card or bank
  is never the default). In an expense edit the source is sent only when chosen ON PURPOSE — otherwise an old
  expense would move to the editor's drawer. Bank and cards do not check free money: money on a card is not yet recorded.

## Staff pay: whose cash (2026-12-29)
- A bonus given in cash leaves the GIVER's own place (`actorCashPlace`), like any staff payment. It was written without
  a place, so the owner's bonus left the cashier's drawer and showed up there as a shortage.
- The money side of a staff payment (sum, date, type, place) is edited only by whoever manages the place it came from
  (`assertManagesPlace`): a cashier could raise a sum the owner had paid from owner cash. The note stays editable.

## A payment never exceeds the balance (2026-12-30)
- `POST /payments` follows the other payment paths: not above the balance, not on a cancelled order, the open Click link
  is fitted and the customer's debt is recomputed. While the price is unknown (not measured) an advance is free.

## Two people at once (2026-12-29)
- Every path that changes `paid_amount` locks the order row FIRST and reads the payment and the order AFTER the lock.
  A read before the lock overwrote what another cashier had just written. Lock order everywhere: order → payment → customer.
- `recomputeCustomerDebt` locks the customer row before summing: two orders closed together each missed the other.
- `SerialWritesInterceptor` is not enough: it queues by order OR by customer OR by person, so different keys still overlap.
  Rejected: one queue per company, because every payment would wait for every other.

## Click shortfall charged to the employee (2027-01-02)
- «Firibgarlik» / other: the customer counts as paid in full, the missing part is the employee's penalty. That part has no
  payment row, so `sumCollectedPaymentAmounts` adds it (`DIGITAL_HANDOVER_PENALTY_TYPE`); otherwise opening the debtors
  list (`syncLegacyPendingCredits`) also made it the CUSTOMER's debt. A cancelled penalty still counts: that is between
  the company and the employee.

## Card transfer = manual Click + card (`payments.place_id`)

On a payment line (`TenderLineDto.placeId`) the cashier picks WHICH card the customer paid to; money lands on that card in the ledger
(`deriveFromPayment`: Click + no `external_provider` + `place_id` → `card`). Online Click stays on the merchant account; a
manual Click with no card is the old shared «Click».
- The card's entering person need NOT manage it (a driver writes too) — only be real and active (`assertCardTarget`); the list
  is `GET /money/cards` (no balances, for every role that collects money).
- **A company with online Click enabled ALSO forbids a card transfer** (`assertManualClickAllowed`) — even with a card shown:
  otherwise staff could bypass the online payment and take money to a card. Cash is written separately.
- With one card in the company it is selected automatically (`TenderLinesInput`, web and mobile). Places that collect lines
  themselves MUST pass `placeId` too (`buildPaymentPayload`, debt payment, advance, mobile `PaymentSheet`) — the zod schema drops an
  unknown field. A cashier sees the card name on confirmation (`pending-handover` → `place`). An advance edit (single-method
  form) picks the card with `CardPicker`; unsent, the server keeps the previous one; if the method turns to cash it clears.

## Click → bank settlement (`MoneyPlaceKind.CLICK`, `POST /money/click-settlement`)

The Click merchant account is also a place (one per company, opens itself, ledger `click`, no place). The owner enters TWO
numbers from the bank statement: the amount that reached the bank (transfer Click → Bank) and the commission withheld (an expense,
`ExpenseCategory.BANK_FEE`, source Click) — BOTH in ONE transaction (`settleClick`).
- One cannot hand money to Click (it comes only from online payments), and salary/expense are not paid from it — it is removed from
  transfer, salary and expense pickers, and the server rejects it too.
- A settlement above the balance is NOT blocked, only warned: old manual Click entries without a card sit on this account too.
- The settlement dialog is web-only.

Page: `/finance/cashboxes` («Kassalar»), mobile `app/finance/cashboxes.tsx`, shared layer `modules/money`.
