# Notification message copy and the customer journey

Applies to: `backend/src/modules/notifications/notification-router.service.ts`, `backend/src/modules/notifications/notification-messages.ts`, `backend/src/modules/notifications/notification-actor.ts`, `backend/src/modules/notifications/notification-scheduler.service.ts`, `backend/src/modules/sms/customer-sms.ts`, `backend/src/modules/order-requests/order-requests.service.ts`, `frontend/src/modules/notifications/lib/**`, `frontend/src/i18n/locales/*`
Guard specs: `backend/src/modules/notifications/notification-messages-coverage.spec.ts`, `backend/src/modules/notifications/notification-order-closed.spec.ts`, `backend/src/modules/notifications/notification-audience.spec.ts`, `backend/src/modules/notifications/notification-customer-journey.spec.ts`
Last verified: 2026-11-30

Read before writing a message text or a router branch. Wording rules (title vs body, labels,
units, currency word, apostrophes) live in the `cleanet-copy` skill
(`.claude/skills/cleanet-copy/SKILL.md`) — this file holds only the mechanics and the
customer-journey decisions. Topics and levels: [topics-and-watch-levels.md](topics-and-watch-levels.md).

## Staff message: WHO, HOW MUCH, FOR WHOM

Every message answers: who did it, how much money, which customer. Skill §1 has the wording.

- **Actor = ROLE + NAME** («Haydovchi Bekzod Ergashev»). The router resolves it once with
  `resolveActor(event)`, and `data()` adds `actorRole` + `actorName` to every message — never
  write it by hand. The role comes from the **current role in the database**
  (`recipients.actorById`); `performedByRole` on the event is only a fallback.
- **Title or body?** Another employee's finished work → actor in the TITLE
  («{{actor}} to'lovni qabul qildi»). The reader's own task → the title is a command, the
  actor goes to the BODY («{{actor}} tayinladi»).
- **Body = facts separated by `·`** (amount · method · customer · next step). The dot is a FORMAT, nobody sees it. The frontend
  splits on `·` and DROPS a part it lacks data for (`render-notification.ts` →
  `fillSegments`): no key per optional part, and old records never show cut text. The title
  is not split: if it cannot be filled, the stored title is shown.
- **Send raw values, not finished text:** `method: 'cash'` (code), `amount` (number),
  `tender` (lines). Naming and formatting happen in the frontend, in the reader's language.
  Backend Uzbek text exists only for Telegram/push (`notification-actor.ts`: `actorLabelUz`,
  `moneyUz`, `paymentMethodLabelUz`).
- **Currency word only in the template:** `{{amount}} so'm` (ru `сум`, en `UZS`). The renderer
  gives `formatNumber`, never `formatMoney` (it would print «10 000 so'm so'm» and always in
  Uzbek). Pass no parameter when the count is 0, else «0 ta buyum» appears.
- **Numbers come from the EVENT, not the order row (IMPORTANT).** `activityLogService.log()`
  publishes the event INSIDE the business transaction; the listener re-reads the order on
  another connection and does not see uncommitted `paid_amount` / `waived_amount` / new
  items. So amount, debt and item count come from `event.metadata` (`metaNum`, `metaCount`);
  the order row is only a FALLBACK for old records. Immutable fields (customer, order
  number) still come from the row. A fully paid order once read «qarz bilan yopildi — Qarz:
  142 500»: [ADR 0008 F](../../decisions/0008-leads-notifications.md#f-outbox-enum-backfill-and-committed-values).
  Guard: `notification-order-closed.spec.ts`.
- **No repeated word** between title and body (skill §2): «Sexga buyurtma keldi — qabul qiling» + «...qabul qiling» says it twice. The title says what happened; the body gives detail and the next step.
- **Order-level messages show no actor.** `order_packaged` fires when the last item is
  packaged, so the actor is only that item's packager. Naming them («qadoqlagan» — "packed by") is misleading, listing
  everyone is useless to the operator (who plans delivery); the item history has the names.
- **A command goes ONLY to the person who performs the step (IMPORTANT).** One event often
  goes to two audiences: the doer and the watching operator/owner. They never get the same
  text — «Tezkor buyurtma hali olinmadi · O'zingizga oling» was meaningless on the owner's
  screen (the owner only assigns a driver). The watcher variant is sent under the `_watch`
  key (router `dispatch_staff_handed_watch`): no command, or the watcher's OWN action
  («Haydovchi tayinlang», «Nega kechikayotganini aniqlang»). The lists must not overlap: a
  watcher who is also a doer gets only the doer variant. Guard: `notification-audience.spec.ts`.
- **The doer is not told about their own item** (owner, 2026-12-20): whoever finished washing or an extra work gets no
  «buyum kutmoqda» / «qadoqlashga tayyor» for it (`notDoer`) — they often take the next job themselves. The timed
  `item_dry_ready` is not filtered: by then they have moved on to other items.
- **A duration over a day is written with days** — «1 kun 15 soat», not «39 soat 25 daqiqa»
  (`formatRemaining`, identical in backend and frontend).
- **Customer name never stands without a label** (a lone «Sardor Rahimov» line makes the reader ask «bu nima — mijozmi, xodimmi?» — «is this a customer or an employee?»). Always `Mijoz: {{customer}}`, in the body,
  never in the title; likewise «Buyumlar soni: 3 ta», not «3 ta buyum». Guard:
  `notification-messages-coverage.spec.ts` rejects a bare `{{customer}}` and an unlabeled
  leading `{{itemCount}}` segment.
- **Show the customer name only where it is needed.** Needed when the employee will contact
  the customer (new order, assignment, delivery, reminder, payment, debt). Inside
  workshop/warehouse/cash work the order number is enough.

## Adding a message text

1. Add the key to `NOTIFICATION_MESSAGE_KEYS` in `notifications/notification-messages.ts` —
   the router can send only keys of that type (TypeScript).
2. Write the `notif` block in `frontend/src/i18n/locales/*` — **all four locales**.

Guard: `notification-messages-coverage.spec.ts` checks each key exists in all four locales
with a title, and that no dead key (nobody sends it) is left in a locale file. `msg:` values
in the scheduler are compared with the same list. It also FILLS each template with sample
values and catches an adjacent repeated word («so'm so'm») and an unknown `{{parameter}}`;
it checks the renderer does not use `formatMoney`.

## Customer journey: only where it is NEWS to the customer

The customer (company bot or SMS, `notifyCustomer`) gets: driver on the way (name and
PHONE — owner's decision, `comingFacts`; for delivery and on-site too) → **order ready**
(count of live items + remaining amount; a self-pickup customer: «olib ketishingiz mumkin», a delivery customer: «vaqtni kelishish uchun bog'lanamiz») → delivery time set
(ONLY when there is a time) / changed → on the way (with the amount to pay) → completed
(total, paid, debt and DUE DATE in the card — «Jami» AFTER the waiver; with debt the
customer is pointed to the Kabinet; rating buttons, then «Buyurtmani ko'rish»). The debt reminder has the same shape
(debt + due date in the card). The warehouse reminder reaches the customer only on a
self-pickup order.

- **Debt reminder is not sent on the day the due date was SET** (`debtDueSetToday`, source:
  the latest `debt_due` in the audit log), and the «N days before» («N kun oldin») reminder goes at the
  configured HOUR. Before, an order closed with due date "tomorrow" sent «ertaga tugaydi» to
  the owner and customer 5 minutes later (even at night) — about something just agreed.
- **Pickup / on-site-washer time set or changed** (staff edit — `ORDER_UPDATED`,
  `changes.pickupWindow` / `onSiteScheduledAt`) → message to the customer («№ 12: olib ketish vaqti belgilandi / o'zgardi», the time in the fact), only if the item is not yet picked up
  (2026-11-22; it was silent before). «So'rovingiz bo'yicha buyurtma ochildi» also carries the
  agreed time; the lead outcome and this message also appear in the cabinet's «Xabarlar»
  (`kind: 'request' | 'opened'`).
- **Cancellation, failed visit, refund** (2026-11-23; before, `ORDER_CANCELLED` and
  `PAYMENT_REFUNDED` were not routed — nobody was told):
  - cancelled → customer «№ N buyurtmangiz bekor qilindi» (topic `customer_status`; NOT for an
    order cancelled as an entry error — `entry_error`; the reason is never told to the customer),
    and the field employee who holds the job (driver until pickup, delivery driver, on-site
    washer) gets `order_cancelled_field` «borish shart emas»;
  - driver marks «Bajarilmadi» (customer not found) → customer «haydovchimiz sizni topa olmadi, bog'lanamiz» (`customer_pickup`);
  - refund → customer, with the amount (`customer_status`).
- Staff took an ADVANCE from the customer (at pickup or at the workshop desk) → the customer gets the sum, the
  method and who took it, with «Summa siz bergan puldan farq qilsa, bizga ayting» (`notifyCustomerAdvance`;
  owner, 2027-01-02): only the person who gave the money can see that less was written. A later change of the sum
  and a cancellation are sent too — otherwise the sum could be lowered after the message. A change of the method only
  is not news. SMS uses the approved `paid` (advance) and `refund` templates, no new text for Eskiz.
- Customer pays via Click, or a debt payment is accepted → confirmation (`customer_status`,
  `kind: 'paid'`). A cash payment at closing gets NO separate message (the closing message
  suffices).
- Pickup/delivery handed to "customer himself" → the assigned driver gets `pickup_to_customer`
  / `delivery_to_customer` (metadata `previousDriverId` / `previousDeliveryDriverId`).
- Washer/packager removed from the item team or join request rejected → that person
  (`washer_removed` / `washer_join_rejected`, `packager_*`, metadata `workerId`; no message when
  they leave themselves).
- **«Buyurtma ochildi» on every path** (operator by phone, in the shop):
  `SalesFollowUpConversionHandler` → `notifyOrderOpened`, once (`orderOpened:<id>` mark). A
  customer who sent a lead: «So'rovingiz bo'yicha …»; otherwise «№ N buyurtmangiz ochildi».
  Driver cancels the workshop handover → recipients get `intake_handover_undone`.
- **Facts go in the CARD** (`customerFacts` → `fact`/`card`), built per language (dates and
  currency are language-dependent). SMS: one line.
- **«Buyurtma tayyor» comes from `ORDER_STATUS_CHANGED`** (workshop stage → `packaged`,
  `becameReady`), NOT from the item event: `moveOrderItems` logs one event per item and the
  queue runs them after commit, so N items packaged together would send N messages. Before,
  the customer got no such message at all (only the operator).
- **SMS to a customer not linked to the bot** goes only if the company enabled it, and only
  with the templates in `backend/src/modules/sms/customer-sms.ts` (`CUSTOMER_SMS_KINDS`).
  Contract and rules: [eskiz-sms-rules.md](../eskiz-sms-rules.md).

Every new customer message passes three questions: is it news to the customer, does it carry
ambiguous data the owner has not decided, is it noise. That is why these are DELIBERATELY NOT sent:
- **«Sexga qabul qilindi»** — the customer handed the carpet over himself; an intake mismatch
  («kelmadi») would reach him early as «2 ta buyum».
- **«Yetkazishga tayyor» without a time** («yetkazishga tayyor») — repeats «tayyor».
- **A second «tayyor»** — repackaged after rewash is not resent to the customer
  (`wasReadyBefore`, read from the log); the operator still gets it.
- **Ready-by date changed** — the customer is not told.

Guard: `notification-customer-journey.spec.ts`.
