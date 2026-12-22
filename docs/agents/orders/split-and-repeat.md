# Order split, repeated presses and simultaneous writes

Applies to: `backend/src/modules/orders/order-delivery.service.ts`, `backend/src/modules/payments/split-order-payments.ts`, `backend/src/modules/ledger/split-payment-entries.ts`, `backend/src/common/concurrency/**`
Guard specs: `backend/src/modules/payments/refund.int.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts`, `backend/src/common/concurrency/keyed-queue.spec.ts`, `backend/src/common/concurrency/repeat-memory.spec.ts`, `backend/src/common/services/activity-log-in-transaction.spec.ts`
Last verified: 2026-12-23

## Split: everything that belongs to the ORDER is divided or copied

`splitItemsIntoSubOrder` serves two paths: the operator sends the ready part first (`splitOrder`), and the
customer gives back some items at the door (`returnItemsForRewash`). A walk with real staff roles
(2026-12-23) found that most order fields stayed behind. A new order-level field: decide here what the
child gets.

| Field | Rule |
|---|---|
| So'm discount (`discountValue`) | by the share of the items; read with `resolveOrderDiscountInputs`, never by `discountType` (new orders always store `none`) |
| Percent discount, agreed prices, promo | same in both; promo — `freezePromoForSplit` |
| Advance (`paidAmount`) | divided, see below |
| Service address and pin, driver and delivery notes, order note | copied — else the driver goes to the customer's home instead of «boshqa manzil» |
| `driverPickupPercent`, `operatorCommissionPercent` | copied frozen values |
| `operatorPerOrder` | child 0: the customer placed ONE order. Pickup trip pay stays on the parent too |
| `operatorMinOrderAmount` | cleared on both when the whole order passed it; a small half must not lose the percent |
| Delivery plan / warehouse place | copied only when every split item is planned / in storage |

- Never `manager.save(order)` after moving items: `order.items` still holds them and the cascade writes them
  back to the parent. Use `manager.update`.

### Advance
- Before: 150 000 order, 100 000 advance, 90 000 part split off → parent 60 000 with 100 000 paid, child
  90 000 unpaid, and the driver asked the customer for the money again.
- `splitOrderPayments` moves money with the items. The part handed over NOW is covered first: `child` for
  `splitOrder`, `parent` for a return at the door. Whole payment rows move first, at most one row is cut.
- Cash does not move: `splitPaymentEntries` re-labels the ledger rows (same time, place, account, author).
  Rejected: `reverseByRef` + a new posting — it shows a fake refund and a fake income today, or changes the
  turnover of a closed day.
- An unopened Click link is not money and is not moved.
- A Click or card advance is cut the same way: both rows keep the same receipt, the cashier confirms each. The
  receipt shows the FULL sum; the order history («orderSplitPaid») explains the difference. Rejected: never cutting
  such rows — the driver would ask the customer again for money already sent.

## Two presses, two people

Services read the state, validate, then write. Without order two requests both saw the old state: pay for one
wash was written twice, two washers became the lead of one carpet.

- `SerialWritesInterceptor` queues writes per order and per person (an item or a payment waits in its ORDER's
  queue — `SerialId`). The second request then gets the ordinary «sahifani yangilang» refusal. In memory: the
  backend runs as one container; more than one needs a shared lock.
- Where pay is written there is a database lock as well (`lockItemAt`): the bot, the AI actions and Click call
  services directly, past the interceptor.
- A transition to the SAME status is refused (`updateItemStatus`, `completeWash`, `completePackaging`): even
  without a race «washed → washed» used to pay again.
- Creating actions have no state to check. `OnePerRequest` (salary payment, expense, order, customer, refund …)
  returns the first answer when the same person sends exactly the same request within 10 seconds
  (`RepeatMemory`). Rejected: a request id from the screen everywhere — each form would have to remember it
  (money transfers have one already).
  NOT on `POST orders/:id/items`: two equal carpets in a row are normal, and a swallowed item is invisible.
- Rejected: a lock in every method — 60+ actions, one forgotten is open again.
- Unique violation (`23505`) is a 409 with a clear text, not «Ichki server xatosi».

## Finish and payment are one transaction
- `completeOnSite` takes the payment itself. Before, the work closed first: a refused sum left the order
  completed with the whole total as the customer's debt.
- An activity log inside a transaction gets the `manager`: otherwise «to'lov qabul qilindi» was sent even when
  the payment rolled back. Guard: `activity-log-in-transaction.spec.ts`.
