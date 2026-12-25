# Order type, urgency, queue order, module layout and the ready-by deadline

Applies to: `backend/src/common/utils/order-queue-rank.util.ts`, `backend/src/common/utils/promise-deadline.util.ts`, `backend/src/common/utils/order-ready.util.ts`, `backend/src/common/utils/deadline-urgency.util.ts`, `backend/src/common/services/order-promise.service.ts`, `backend/src/common/settings/work-calendar.ts`, `backend/src/modules/orders/order-support.service.ts`, `frontend/src/modules/orders/utils/queue-rank.ts`, `frontend/src/modules/orders/utils/deadline-urgency.ts`, `frontend/src/modules/orders/utils/promise-preview.ts`, `frontend/src/modules/orders/utils/stage-timeline-builder.ts`
Guard specs: `backend/src/common/utils/order-queue-rank.spec.ts`, `backend/src/modules/notifications/notification-activity-coverage.spec.ts`, `backend/src/common/utils/order-ready.util.spec.ts`, `backend/src/common/settings/work-calendar.spec.ts`, `frontend/src/modules/orders/utils/stage-timeline.spec.ts`, `frontend/src/modules/orders/utils/deadline-urgency.spec.ts`, `frontend/src/modules/orders/utils/promise-work-calendar.spec.ts`
Last verified: 2026-12-22

On-site orders have NO type and NO urgent flag: [intake-and-list.md](intake-and-list.md).
Why behind these rules: [ADR 0006 §9 and §10](../../decisions/0006-workshop-orders.md).

## Type is not urgency
Earlier `orders.priority` (normal/express/urgent) stored two independent concepts in one
column and could not express «standard + urgent» («standart + shoshilinch»). They are now **separate**:
- **`orders.order_type`** (`OrderType`: `standard` | `express`) — the contract with the customer,
  i.e. the DEADLINE. Chosen at intake, rarely changes.
- **`orders.is_urgent`** (bool + `urgent_reason`, `urgent_marked_at/by`) — a dispatcher flag, «deal
  with this right now» («hozir shu bilan shug'ullaning»). INDEPENDENT of the type: a standard order can be urgent. The reason is
  MANDATORY.

**Do not mix them:** urgent does not change the deadline, only the place in the queue. If a new date
was agreed with the customer, change the promise separately.

## Express price (2026-12-01, owner)
`services.express_price_per_unit` — the express price of a WORKSHOP service (`NULL` = the
standard price; the server clears it for on-site-only scope and when equal to standard,
`normalizeExpressPrice`). One rule picks the catalog price: `catalogUnitPrice(service,
mode)` where `mode` is the ORDER itself (`fulfillmentMode` + `orderType`); on-site never
uses it (no type). Every call site that has an order passes the order, not only
`fulfillmentMode`, or an express order is silently priced as standard.
- Frozen at intake like any unit price; the agreed price (`servicePriceRules`) still wins,
  and the create form's «Kelishilgan narx» row shows the express price as its base
  (`catalogForFulfillment(services, mode, orderType)`).
- Type change (admin edit, driver at pickup): `repriceItemsAfterEdit` moves only items
  still at the OLD type's catalog price to the new one; a manual or agreed price is a
  person's decision and stays. Then `recalculateOrderTotal`.
- Rejected: a company-wide «express = +N %» setting — the owner wants a price per
  service, entered next to the standard price, editable per order.
- **A missing express price is said aloud (owner, 2026-12-25).** The field existed, but the owner did not find it and
  every express order silently took the standard price. Now: the services list shows both prices or «Tezkor narxi
  kiritilmagan»; the new-order form shows `ExpressPriceList` when «Tezkor» is chosen (a list, because no service is
  picked at that moment: requested ones first, then by use) and warns, never blocks; templates ask for it too.
- «Bo'shlarini to'ldirish» (`fillExpress`, in `ExtraPricesFields`) fills EMPTY cells once with standard + N %. The percent
  is stored nowhere, so it is not the rejected setting; a price typed by hand is never overwritten.
- Known limit: a company that wants express at the standard price keeps seeing «kiritilmagan»
  (`normalizeExpressPrice` clears an equal price), so that note is muted text, not a warning colour.

## Queue order — one source
- `queueRank` + `queueRankSql` in `common/utils/order-queue-rank.util.ts` and its web/mobile twin
  `frontend/src/modules/orders/utils/queue-rank.ts`. `queueRank` encodes only THREE ranks: urgent
  (0) → express (1) → standard (2).
- The full work order is `applyQueueDeadlineOrder` in `order-query.service.ts`: **urgent → late →
  today → express → standard → nearest deadline** (it calls `queueRankSql` for the first and adds a
  deadline rank). Urgent stands ahead of the deadline: «drop everything and do this» («hamma ishni qo'yib turib shuni qiling»).
- **Exception: items WAITING for a workshop job** (washing, packing, extra work) are ordered by «when must it be started»,
  not by the nearest deadline (owner, 2026-12-22): [../workshop/start-order.md](../workshop/start-order.md).
- A new list must call these, never its own CASE (the order was once three different orders in three
  places).
- `order-queue-rank.spec.ts` reads the whole folder.

## Who can mark urgent
`COMPANY_ACTIONS.ORDER_MARK_URGENT` is a configurable action: default owner + operator; assignable
to manager, operator and driver (the cashier cannot be given it). Endpoint
`PATCH /orders/:id/urgent` with `@RequiresAction`. The four-connection rule of configurable actions
applies (AGENTS.md).

## UI
- Urgent and express are TWO separate badges, one never hides the other (`OrderBadges`,
  `OrderHighlightStrip`).
- There is no separate urgent page. The sidebar «Buyurtmalar» item carries a red badge
  (`NavBadgeKey: 'urgent'`, number from `ops-counts`); `/orders?urgent=true` is linkable. The list
  controls are described in [intake-and-list.md](intake-and-list.md).
- No separate list page: the quick-filter chips on `/orders` are `Hammasi | Shoshilinch | Tezkor | Kechikkan`, plus the red badge on the «Buyurtmalar» sidebar item.

## Orders module — split by stage
`orders.service.ts` once reached 10 800 lines: a file nobody dared to touch. Each file now owns ONE
order stage:

| File | Responsible for |
|---|---|
| `order-support.service.ts` | Calculation SHARED between stages: total, status, team shares, `findOne` |
| `order-query.service.ts` | READ only: lists, queues, counts, detail |
| `order-intake.service.ts` | Intake: pickup, customer brings, hand over to the workshop |
| `order-workshop.service.ts` | Workshop: measuring, washing, drying, packaging, team |
| `order-on-site.service.ts` | On-site washing (at the customer's address) |
| `order-delivery.service.ts` | Delivery, warehouse, return, split |
| `orders.service.ts` | The order itself: open, edit, cancel, urgent |
| `order-label.service.ts` | Item labels and proofs ([workshop/item-labels.md](../workshop/item-labels.md)) |
| `order-contract.service.ts` | Pickup contract photo ([workshop/pickup-handover.md](../workshop/pickup-handover.md)) |
| `driver-route.service.ts`, `driver-trip.service.ts`, `order-stop-route.service.ts` | Driver route, trip and stop sequencing (logistics docs) |

Rules:
- A new method goes to ITS stage file. If unsure, answer «where is the item at this moment?» («buyum shu paytda qayerda?»).
- `order-support.service.ts` is NOT «everything that fits nowhere» («boshqa joyga to'g'ri kelmagan hamma narsa»). Only what TWO or more stages use
  goes there (measured once: 18 of 63 helpers qualified).
- Dependency direction: stages know `support`; `support` does not know the stages. No cycles.
- One controller (`orders.controller.ts`) calls the right service. Routes did not change: the split
  is internal.
- **Drift guards read the whole FOLDER**, not one file (`notification-activity-coverage.spec.ts`,
  `order-queue-rank.spec.ts`). A new service is seen by them automatically. During the split they had gone red with «hodisa yozilmaydi» («no event is written»); a service you split off is picked up by the guard itself — no list to add it to.

## Stage times are restored from the LOG
«Bosqichlar bo'yicha vaqt» (`stage-timeline-builder.ts`) rebuilds item stage times from
`item_status_changed` entries in `order_activity_logs`, NOT from `order_items` columns.
- Why: on a return to rewash `washing_started_at`, `washed_at`, `packaging_started_at`,
  `packaged_at` are CLEARED and `queued_at` is rewritten; the columns keep only the LAST cycle, so
  the first workshop cycle vanished and the screen showed only «Sex (2-tsikli)». The log never
  erases and keeps every transition with the item code (`short_id`).
- `collectItemStageLog(order)` — a `shortId → [{at, status}]` map.
- A stage time inside a window is the LAST transition in that window (raw columns work the same:
  rewritten on every entry).
- Old orders with no log fall back to the raw columns (`filterRawItemToWindow`).
- The first cycle is drawn even without `packaged` (the item may have returned before packaging);
  the window closes at the return time.
- **A new stage timestamp must also be written to the log**, or it disappears from the timeline
  after a rewash (journal writing rules: the notifications docs).

## Ready-by date (`promised_at`, formerly the «promise date» — «va'da muddati») — automatic
Code: `common/utils/promise-deadline.util.ts` + `common/services/order-promise.service.ts`.

**Name and meaning (2026-11-10, agreed with the user).** `promised_at` is by when the carpet must be
packed and READY, NOT the handover deadline. The name «va'da» (promise) was rejected: the customer
is never told that word (the bot says «Tayyor bo'ladi») and a formula sets the date, not a person.
On screen «Tayyor bo'lish muddati» (ru «Срок готовности», en «Ready-by date»); the column name is
historical. The debt-return «va'da sanasi» is a real customer promise and does not change.

- **Ready = `orders.ready_at`** (`common/utils/order-ready.util.ts` → `nextReadyAt`, written by
  `syncOrderStatus`; migration `1793160000000`): all live items are packed or beyond; it is CLEARED
  when it returns to rewash (the deadline counts again); `pending_intake` (returned unaccepted)
  leaves readiness unchanged. Workshop flow only.
- **On a ready order the deadline is FULFILLED:** it does not fall into «Kechikkan» and no deadline
  reminder goes (earlier a carpet waiting in the warehouse was «overdue» every day). A ready order's
  deadline is only the END of the agreed delivery window; with no plan, no deadline. ONE rule:
  backend `effectiveDeadline` (`deadline-urgency.util.ts`) = SQL `effectiveDeadlineSql` (`LEAST`,
  `ready_at`) = web/mobile `resolveEffectiveDeadline` (from the state if `readyAt` is missing in the
  response). Earlier TS took «the nearest» («eng yaqini») and SQL «the plan if present», and looked at the window
  START.
- **«Vaqtida» (on time) = ready moment ≤ deadline**, not closing: a late date chosen by the customer
  is not the workshop's delay (`business_day_stats`, the `late_completion` check — both by DEADLINE day, `due-orders.util.ts` — the
  closed-order mark «Vaqtida tayyorlandi»). An old record without `ready_at` uses closing
  (fallback). Business-stats code: `business-stats.service.ts`.
- **A date moved LATER keeps the first one** (`orders.original_promised_at`, owner 2026-12-22: «eski muddat hisobotda
  qoladi»). Queue, «Kechikkan» and reminders use the new date; «vaqtida» uses `COALESCE(original_promised_at, promised_at)`
  everywhere (business stats, `lateCompletion`, `resolveOrderDeadline` for a closed order) — otherwise moving the date
  erased the delay from the report. One write point, `originalPromiseAfterEdit` in `updateOrderByAdmin`, so every screen
  and the AI action follow it; a split order copies it. Not a move: the first date set at pickup, a type change, a return
  to the first date or earlier. A customer who only wants the carpet LATER needs a delivery time, not a new ready-by
  date. Old orders are not backfilled. Rejected: asking the operator for the reason of the move (nobody would fill it in).
- **A deadline is never born already past:** if the calculation falls before the pickup moment («the
  same day 18:00», carpet at 19:00) — the same hour of the NEXT day.
- Source wording of the example: «o'sha kuni 18:00» (the promise lands on that same day at 18:00, the carpet is taken at 19:00 → the same hour of the next day).
- **Only WORKING days count** (`common/settings/work-calendar.ts`,
  `computePromisedAt(…, calendar)`): «3 days» = 3 working days; a carpet taken on a day off with
  «same day» gets the next working day; a deadline never lands on a day off or holiday. The calendar
  is NOT separate: it is `attendance_rules.workDays/holidays` (shared with attendance); «Sozlamalar → Ish qoidalari → Sexning ish kunlari» (`WorkCalendarCard`; `workCalendar` +
  `workCalendarTouched`, only these two fields are written, `withWorkCalendar`). Never entered
  (`workCalendarOf` → `null`) = every day counts (today's behaviour; otherwise the Mon–Sat default
  would stretch the deadline of a 7-day workshop).
- The calendar is for the AUTOMATIC calculation only: a manually agreed date may be a holiday; the
  form only warns (`isPromiseDayOff`, `promisedAtDayOff`) and does not block (agreed: the customer's
  wish wins). Form text «N ish kuni» (`countsWorkingDays`). Old deadlines are NOT recalculated.
- Not built: fitting the deadline to workload (m², item count, drying) — a separate decision (open
  question).
- The count starts from the day the item is in hand (**`orders.picked_up_at`** — driver collected or
  customer brought it), NOT from order creation.
- **No item in hand, NO deadline** (`promised_at` = null): when the driver arrives is unknown
  beforehand, so an estimated date at intake would be a false promise (and an order not yet reached
  would look «late»). `computePromisedAt` returns `null` without `picked_up_at`, on creation and on
  type change.
- The deadline appears when `picked_up_at` is written (`refreshPromiseAfterIntake`) and
  `PROMISE_RECALCULATED` goes to the log.
- **`promise_manual = true` is never overwritten** (the operator may have agreed another date). With
  a date in the admin edit it becomes `true`; `null` returns to automatic.
- On-site washing adds no days: the promise = `on_site_scheduled_at`
  ([intake-and-list.md](intake-and-list.md)).
- **At intake no date is shown or entered** (it does not exist yet). The form writes only the RULE:
  «Buyum olingandan keyin 4 kun ichida tayyor bo'ladi» (`utils/promise-preview.ts` →
  `promiseLeadDays`; the day count comes from `/orders/form-data` → `promiseRules`). Do not
  hard-code the day count: it is a company setting
  ([workshop/timings-and-readiness.md](../workshop/timings-and-readiness.md)).
- If an empty date field is shown, the operator fills it, `promise_manual` turns on and automatic
  calculation turns OFF when the item is accepted. So manual entry sits behind the button «Boshqa sana kelishildi». In the edit dialog the field is open: changing it there is deliberate.
