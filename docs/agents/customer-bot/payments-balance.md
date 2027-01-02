# Customer bot payments and the balance the customer sees

Applies to: `backend/src/modules/telegram-bot/customer-pay-link.controller.ts`, `backend/src/modules/telegram-bot/telegram-customer-flow.service.ts`, `backend/src/modules/telegram-bot/customer-balance.ts`, `backend/src/modules/telegram-bot/telegram-order-format.ts`, `backend/src/modules/payments/**`, `frontend/src/modules/payments/utils/click-link-state.ts`
Guard specs: `backend/src/modules/telegram-bot/customer-pay-link.spec.ts`, `backend/src/modules/telegram-bot/customer-pay-flow.spec.ts`, `backend/src/modules/payments/click-link-expire.spec.ts`, `backend/src/common/utils/advance-payment-link-state.spec.ts`, `frontend/src/modules/payments/utils/click-link-state.spec.ts`, `backend/src/modules/telegram-bot/telegram-order-format.spec.ts`, `backend/src/modules/notifications/notification-customer-journey.spec.ts`
Last verified: 2026-11-30

Read before touching a customer-facing balance, discount, pay button or Click link.
«Click link» here means the online payment link of either system, Click or Rahmat ([online-pay.md](../money/online-pay.md)).
Cash rules themselves are in the money docs; this file is only the customer channel.
Rationale: [ADR 0007 — payment request](../../decisions/0007-customer-channels.md#one-payment-request-the-staff-sets-the-amount).

## Payment from «Hisobim»
- Under «Hisobim» only orders with a FINAL sum (`PAYABLE_STATUSES`: packaged and
  later) and only in a company with online Click configured.
- `createOrderClickCheckout(…, actor = null)` is the customer's own call; an advance is
  closed to the customer. The return URL is the bot (`t.me/...`), not a staff page.
- «Hisobim» shows TWO numbers SEPARATELY: `debtBalance` (debt of closed orders) and the
  remainder of open orders. Summed, the customer would look «in debt» for a rug he
  has not yet received.

## Staff shares a Click link to the bot (`CustomerPayLinkService`)
- `GET|POST /payments/:paymentId/click/bot-share`. In the Click window: «Mijozga botda yuborish» (web `ClickPayLinkBlock`, mobile `PendingClickPaySheet`) — only when it
  CAN be sent (company has a bot, customer is linked to it, the link is live;
  otherwise the button is not drawn).
- NEVER sent automatically: the staff agrees the amount with the customer.
- **The button carries the ORDER, not the link** (`cpay:<orderId>`): changing the amount
  creates a NEW payment record, a URL button would lead to the old amount. On press the
  bot gives the CURRENT link ([one request](#one-payment-request-the-staff-sets-the-amount)).
- Permission equals creating a link; a driver / on-site washer only on an order
  assigned to them. Guard: `customer-pay-link.spec.ts`.

## One payment request: the STAFF sets the amount, the customer gets it EXACTLY
All bot pay buttons — «Hisobim → To'lash» (`pay:`) and a staff request (`cpay:`) — go
through ONE function, `TelegramCustomerFlowService.sendPayLink`:
1. customer is paying right now → «to'lov jarayonda»;
2. an open link exists → that link, unchanged (if the sum is below the remainder, an
   «Buyurtma qoldig'i» line is added);
3. none and the sum is final → a new one for the whole remainder;
4. otherwise «amalda emas».
- Decided on the server under a lock: `createOrderClickCheckout` called with no actor
  (the customer) returns an open link UNTOUCHED.
- **Only exception — the customer's DELIBERATE choice:** when the link is below the
  remainder the bot shows TWO buttons — «💳 20 000 so'm to'lash» (the agreed part) and
  «Hammasini to'lash: 268 000 so'm» (`payall:`, `customerFullBalance`); the second
  replaces that link with the whole remainder. No path touches a link the customer is
  confirming (Prepare).
- Guard: `customer-pay-flow.spec.ts`. The Cabinet uses the same decision —
  `resolvePayLink` ([cabinet auth](../customer-cabinet/auth-and-access.md)).
- Why: the two buttons used to work differently and «To'lash» rewrote a driver's «20 000 Click, qolgani naqd» («20 000 via Click, the rest in cash») link to the whole remainder — the driver's QR then mismatched the amount and was rejected, silently breaking the agreement.
- The pay button carries the ORDER, not the link (`cpay:<orderId>`); on press the bot gives the CURRENT link — see «Bitta to'lov so'rovi» («One payment request») above.

## An open link is NOT «payment pending»
- A customer pressing «To'lash» and not paying is normal, and a link has no expiry.
  Before, such a link LOCKED the driver's finish window and the card said «Click
  to'lovi kutilmoqda».
- The backend gives link state (`onlineClickLinkState`: `inProgress` — Click Prepare
  passed, the customer is paying RIGHT NOW; `byCustomer` — opened from the bot). The
  screen reads ONE pure function (`modules/payments/utils/click-link-state.ts`, web and
  mobile):
  - lock ONLY for `inProgress` (`clickLinkBlocksCollection`) — only then taking cash
    could double-pay;
  - on a merely open link cash and confirm stay OPEN: the server closes an unprepared
    link on finish (`cancelUnpreparedOnlineOrderClicks`), fits it to the balance on cash
    (`fitClickLinksToBalance`), and on Prepare `reconcileClickLink` rejects an overpay;
  - the header is honest (`clickLinkLabelKey`): «Mijoz botda Click havolasini ochgan —
    hali to'lamagan» / «Mijoz hozir Click orqali to'layapti».
- Guards: `click-link-state.spec.ts`, `advance-payment-link-state.spec.ts`,
  `click-link-expire.spec.ts`.

## The customer's balance = the SERVER's balance (pending waiver subtracted)
- A waiver over the limit goes to owner approval and is NOT yet in `waived_amount`, but
  debt and the Click link already subtract it (`orderRemainingBalance`,
  `PENDING_WAIVER_SUM_SQL`). Bot and Mini App looked only at `waived_amount`, so the home
  screen showed 260 000, the order 268 000, and an extra «Hammasini to'lash · 268 000»
  button appeared.
- Before showing a customer anything, the pending waiver is added to the order COPY —
  `telegram-bot/customer-balance.ts` → `withPendingWaivers` (the receipt shows a
  «Kechish» line, never «tasdiq kutilmoqda»; if rejected, the server recomputes).
- Any NEW place that shows a remainder to a customer MUST go through this function.
  (A one-line pointer to it also sits in the workshop docs.)
- Guard: `customer-pay-flow.spec.ts`.

## For the customer, discount and waiver are ONE «Chegirma»
- To the customer both mean «I pay less» («kamroq to'layman»); «Kechish» / «Списано» is internal accounting («списано» reads as «qarz hisobdan chiqarildi» — «the debt was written off»).
  The rule is ONE pure function: `telegram-order-format.ts` → `customerTotals`:
  final sum = total − waiver; Chegirma = services total − final sum; remainder = final
  sum − paid. A percent («Chegirma (5%)») only when the discount has a single source.
  (Before, «Kechish» stood ABOVE «Yakuniy summa» and did not add up: 200 000 − 20 000 −
  10 000 ≠ 180 000.)
- Applies to: bot order card and list, Mini App (home, receipt), the closing message
  («Jami» without pending waiver — found as the difference with `debt`).
- STAFF UI keeps them SEPARATE (reports, accountability, owner approval).
- Guards: `telegram-order-format.spec.ts`, `notification-customer-journey.spec.ts`.
