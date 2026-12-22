# Order activity log and event outbox

Applies to: `backend/src/common/services/order-activity-log.service.ts`, `backend/src/common/outbox/**`, `backend/src/modules/notifications/notification-outbox.handler.ts`, `backend/src/modules/notifications/notification-scheduler.service.ts`, `backend/src/modules/notifications/reminder-batch.ts`, `backend/src/modules/platform-outbox/**`, `frontend/src/modules/orders/utils/order-activity.ts`, `frontend/src/modules/orders/utils/order-changes.ts`, `frontend/src/components/orders/activity-type-icon.ts`
Guard specs: `backend/src/modules/notifications/notification-activity-coverage.spec.ts`, `backend/src/migrations/migration-enum-sync.spec.ts`, `frontend/src/modules/orders/utils/order-activity-coverage.spec.ts`, `backend/src/common/outbox/outbox.int.spec.ts`, `backend/src/modules/notifications/reminder-batch.spec.ts`, `backend/src/modules/notifications/followup-reminder.spec.ts`
Last verified: 2026-11-30

Read before adding an `OrderActivityType`, writing an activity-log entry, a new
outbox consumer, or a timed reminder. Topic/level rules: [topics-and-watch-levels.md](topics-and-watch-levels.md).
Message text: [message-copy-and-journey.md](message-copy-and-journey.md).

## Writing the order activity log (`order_activity_logs`)

The log is evidence in disputes. Every entry answers three questions: WHO, WHAT,
FROM WHAT TO WHAT.

- **Never write a status change by hand.** `moveOrderItems` (item level) and
  `syncOrderStatus` (order level) write `ORDER_STATUS_CHANGED` with
  `fromStatus` / `toStatus` themselves. Pass the actor: `syncOrderStatus(orderId, user)`;
  without it "who" stays unknown.
- **Changes have one shape:** `metadata.changes = { field: { from, to } }`, built by
  `diffFields` in `common/utils/field-diff.util.ts`. Never log only the new value.
  The frontend draws it with one shared renderer (`utils/order-changes.ts`); field
  names come from `orderDetail.changeFields.*`.
- **Pick the exact event type.** Customer refused → `RETURNED_FROM_DELIVERY`;
  sent back for rewash → `RETURNED_FOR_REWASH`. Never log them as `INTAKE_PENDING`
  (that mistake left notification branches dead). Why: [ADR 0008 F](../../decisions/0008-leads-notifications.md#f-outbox-enum-backfill-and-committed-values).
- **Business change inside a transaction → `log(input, manager)`.** Otherwise a
  rollback leaves a phantom entry.
- **Retention:** `order_history_retention_days`, default **0 = unlimited**. Deliberately
  separate from `audit_retention_days` (audit logs, default 365).
- **IP / device are never passed by hand.** `TenantInterceptor` puts them into
  `TenantContext` at request start and `log()` reads them. They show **only** on the
  owner's «Nazorat jurnali → Buyurtmalar» page: `findByOrderId` strips them because
  order detail is open to every role.

Guard: `notification-activity-coverage.spec.ts` — every event the notification router
expects is actually written (no dead branches).

## New event type must ALSO go into a migration (IMPORTANT)

`activity_type` is a Postgres enum. Locally `DB_SYNCHRONIZE=true` lets TypeORM fix the
type from code, so a forgotten migration is invisible in dev. On a migrated database the
value is missing and the log INSERT fails — the whole action rolls back, not just the log.
Production incident list and rationale: [ADR 0008 F](../../decisions/0008-leads-notifications.md#f-outbox-enum-backfill-and-committed-values)
(`order_item_lost`, `order_item_found`, `order_item_not_arrived`,
`order_item_extra_arrived`, `order_item_cancelled`, `payment_refunded`,
`priority_changed`, `on_site_rewash_requested`, and `subscription` in `domain_audit`
were fixed by `1790900000000-EnumValueBackfill`).

- Shape: `ALTER TYPE ... ADD VALUE IF NOT EXISTS '<code>'`; `down()` NEVER removes it
  (removing an enum value makes existing rows unreadable).
- Guard: `migrations/migration-enum-sync.spec.ts` searches the migrations text for
  EVERY entity enum value declared with `enum:` (all database enums, not only
  `OrderActivityType`) and fails if one is missing.

## Showing the history on screen

A logged event does not render itself. A new `OrderActivityType` value needs THREE
updates, otherwise the raw key (`order_item_lost`) shows:

1. `frontend/src/modules/orders/utils/order-activity.ts` → `describeOrderActivity`
   `case` (detailed text: WHO, WHAT, FROM WHAT TO WHAT). The `default` branch falls back
   to `auditHub.orders.activity.<type>`, so the short name is **mandatory for every
   type** and the detailed text is optional.
2. `frontend/src/i18n/locales/*` — **all four locales**: `orderDetail.activity.*`
   (detail) and `auditHub.orders.activity.*` (short name in the log column).
3. `frontend/src/components/orders/activity-type-icon.ts` — icon (mobile re-exports it
   from `mobile/src/lib/activity-type-icon.ts`).

Rules:
- **Money through `moneyLabel()`.** `metadata.amount` arrives as «150000.00»; raw it
  prints «To'lov qabul qilindi: 150000.00».
- **Optional part through `segment()`** (` · sabab: …`). Missing data drops the part, so
  no key per combination.
- **Do not talk about absent data.** A fresh order often has no items yet (the driver
  brings them): never write "0 items" — use `orderCreatedEmpty`.
- **Add date fields to `DATE_FIELDS`** in `order-changes.ts`, else `metadata.changes`
  shows a raw ISO string.

Guard: `order-activity-coverage.spec.ts` reads the backend enum, actually RENDERS every
type, fails on a raw key, empty text or unfilled `{{parameter}}`, and checks the short
name exists in all four locales. Runs in `npm test` and `npm run build`.

## Event outbox (delivery guarantee)

Work triggered by an event (notification, quality call, sales conversion) runs from the
**database queue**, not from an in-process event. When a row lands in
`order_activity_logs`, a row also lands in `event_outbox` — **in the same transaction**.
"Event logged but work not done" cannot happen.

Two paths run a row and both claim it ATOMICALLY (`pending → processing`), so a job never
runs twice:
- **fast path** — `OutboxEventsListener`, right after commit;
- **fallback path** — `OutboxService.drainDue()`, every minute.

Each CONSUMER gets its own row (`consumer`): notification, quality call, sales
conversion. One failing does not affect the others; only the failed one is retried.

**Adding a consumer** (`common/outbox/outbox-consumer.ts`):
1. Add the key to `OutboxConsumer` and the events it wakes on to `OUTBOX_CONSUMER_TRIGGERS`
   (`'all'` or a list).
2. Implement and export `OutboxHandler` in your own module.
3. Add it to the `OUTBOX_HANDLERS` list in `OutboxModule`.
4. Add the value to `event_outbox_consumer_enum` in a migration.

**A handler MUST be idempotent** — the queue delivers at least once, sometimes more. Never
swallow errors inside a handler: the queue catches, records and retries. A `try/catch` that
swallows makes the queue pointless.

On error the row stays `pending` and retries with backoff 1 / 5 / 15 / 60 / 360 minutes;
after the attempts run out it stays `failed` (never deleted).

Practical rules:
- Calling `activityLogService.log()` queues the work by itself — do not `emit` by hand and
  do not hang a new `@OnEvent` listener (it runs outside the queue, no guarantee).
- Message not delivered? Look first at the super admin page «Hodisa navbati»
  (`/platform/outbox`): status, attempt count and last error; after fixing the cause,
  re-queue from there. Why it exists: [ADR 0008 F](../../decisions/0008-leads-notifications.md#f-outbox-enum-backfill-and-committed-values).
  Since 2026-12-05 (owner) the page is NOT in the super admin menu — it is empty almost
  always; a failed row shows as the «Bajarilmagan fon ishi» card in the super admin home
  «Nazorat navbati» (`SuperAdminDashboard`, only when `failed` > 0), and «Platforma jurnali»
  links to it. Rejected: deleting the page — nothing else shows what was not delivered.
- A retry never duplicates a message: a partial unique index on
  `notifications.source_activity_id` enforces it in the database. A new internal message
  path must pass that key.
- Workshop «what to start» messages (`workshop_start_today`, `workshop_start_late`): rules in
  [../workshop/start-order.md](../workshop/start-order.md). Staff Telegram gets a button to the page (`staffLinkButton`).
- Timed reminders (scheduler) do NOT go through the outbox: they come from time, not an
  event, and dedupe with their own `claim()` key.
- **One message per person per kind per scan** (2026-11-23, owner: "bir paytda bo'lsa ham
  2 ta bo'lib kelyapti"). `scan()` collects staff messages (`deliverStaff`) and merges them
  at the end with `batchStaffNotifications` (`reminder-batch.ts`): one stays unchanged,
  several become `msg: 'reminder_batch'` with `batchKind`, a count and a list
  (`data.people`: «№ 10 · Mijoz»); `type` and `watch` are kept. Customer messages do not
  wait. The quality call has its own collector (`followUpReminderNotification`). For a new
  timed reminder call `deliverStaff` and add its kind to `REMINDER_BATCH_KINDS` plus
  `notif.fmt.batch.<kind>` in all four locales.
