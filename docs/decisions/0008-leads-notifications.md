# 0008 — Leads and notifications: decision log

- Date: 2026-11-30 (collects decisions dated 2026-11-18 … 2026-11-23)
- Status: accepted
- Decided by: the owner (rahbar) and the user, per section below; consolidated during the agent-docs split

One `##` section per decision. The rules themselves live in `docs/agents/leads/` and
`docs/agents/notifications/`; they link here for the "why". A new rule goes into the area file with
its date; a decision that crosses areas gets a section here.

## A. Watcher copy is a personal setting

**Context.** The owner got ordinary process messages («haydovchi buyurtmani oldi») all day and the
important ones drowned. The company topic switch did not help: switching a topic off also switched it
off for the DOER of the step. On 2026-11-23 the owner also complained: «bir paytda bo'lsa ham 2 ta bo'lib kelyapti» (two copies of the same reminder in one moment).

**Decision.** A second layer: each employee tunes only the WATCHER copy of a message
(`users.notification_prefs`, levels `problem` / `workshop` / `routine`, role defaults), as one choice
«O'chiq / Faqat ilovada / Telefonga ham». The company setting stays a ceiling. The scheduler merges
one person's reminders of one kind in one scan into one message (`batchStaffNotifications`).

**Rejected alternatives.**
- Only the company topic switch — kills the doer's copy too; stopping the doer's message stops work.
- Two separate switches (in-app, phone) — «in-app off, phone on» is meaningless; one choice with
  phone ⊂ in-app instead.
- The full label «Mening bildirishnomalarim» in the menu — it is cut off in the narrow column; the
  menu uses the short «Bildirishnomalarim» and the full title only on the page.
- Several identical messages per scan — noise; the owner: "6 ta mijozga 6 ta xabar — shovqin".

**Consequences.** Doer copies and level-less types are never filtered; a decision-needed message
stays out of the level list so it always arrives. Guards: `notification-levels.spec.ts`,
`watch-levels.spec.ts`, `reminder-batch.spec.ts`.
Rules: [topics-and-watch-levels.md](../agents/notifications/topics-and-watch-levels.md).

## B. Leads are a separate table with call outcomes

**Context.** A bot lead used to go into the call queue `customer_follow_ups`, mixed with the
operator's own callbacks; service, address and time were squeezed into one Uzbek note line and the
label showed as a raw key. The user rejected it. A single «Rad etish» button also mixed five different
situations and left the customer in the dark.

**Decision.** A lead is its own table and page (`customer_order_requests`, «Murojaatlar»), with
STRUCTURED fields and a CALL OUTCOME instead of "reject" («Kelishildi», «Javob bermadi», «Keyinroq»,
«Voz kechdi», «Soxta», «Boshqa masala»). Sub-decisions:
- the lead is NOT written into the order note, only shown as a reference — the note used to carry
  «Botdan so'rov · … · Olib ketish: Qo'ng'iroqda kelishiladi» and stale text stayed on the driver's
  and washer's card;
- «Qachon» names whose time it is («Olib ketish» / «Usta kelishi») — «Qachon: Operator bilan kelishadi»
  left unclear what was asked;
- the cancel reason is asked AFTER the immediate cancel and is optional (2026-11-23, agreed with the
  owner) — a mandatory question drove customers out of the chat and left the lead open;
- `not_order` is shown as «Boshqa masala» (until 2026-11-21 «Buyurtma emas», the owner did not
  understand it) and never counts as sales — without it operators pressed «voz kechdi»/«soxta» and
  corrupted the funnel.

**Rejected alternatives.** A lead in the callback queue; a «Rad etish» button; a lead copied into the
order note; a mandatory cancel reason; counting «Boshqa masala» in the funnel.

**Consequences.** Migration `1792670000000` moved the old rows and removed them from the queue.
Guards: `order-request-href.spec.ts`, `operator-call-requests.int.spec.ts`, `lead-funnel.int.spec.ts`.
Rules: [request-lifecycle.md](../agents/leads/request-lifecycle.md).

## C. People base is contact plus lead

**Context.** On 2026-11-18 a customer existed only with an order. The owner then said: «qiziqqan odamni o'zimizda olib qolishimiz kerak» (we must keep an interested person).

**Decision.** (2026-11-19) HubSpot "contact + deal": every interested person is SAVED in `customers`
and never disappears (only «Soxta» deletes); every interest is a lead. The stage is computed from
orders, not stored. An unknown phone number becomes a nameless person (`name_unknown`). There is NO
separate "contact addresses" table: the «Bog'langan» line is built from Telegram and the leads'
Instagram accounts.

**Rejected alternatives.**
- "A customer exists only with an order" (2026-11-18) — REPLACED by this decision.
- A stored stage column — would drift from orders and from the «Tahlil» lapsed rule.
- A `contact addresses` table — premature; to be revisited when WhatsApp is added.

**Consequences.** "New customers" counts the first order in the period (`FIRST_ORDER_SQL`), one rule
for the report, «Tahlil» and the total. Merging two cards is owner-only. Guards:
`customer-stage.util.spec.ts`, `customer-merge.int.spec.ts`.
Rules: [people-and-stages.md](../agents/leads/people-and-stages.md).

## D. The inbox is the one workspace

**Context.** Customer work was split over four places — «Murojaatlar» (stage tabs + hot/warm/cold),
«Yozishmalar» (the same leads in another view), AI conversations, «Qo'ng'iroqlar». The owner rejected
it (2026-11-19): «hamma narsa chalkashib ketgan, issiq/iliq tushunilmaydi». Later the «Menda» and
«Jarayonda» tabs sat among status tabs and their counts overlapped (2026-11-21: «menda 8 ta bor, lekin
qaysi bosqichda bilmayman»). An incoming call also hit two screens (a form or the inbox).

**Decision.** «Murojaatlar» is the ONE place (Kommo "Chat inbox" + Bitrix24 "leadless plain CRM").
A new channel or view is added to this page, not as a menu item. Two axes: scope (whose) × view (what to
do), non-overlapping. The hot/warm/cold category and the «Menda» / «Jarayonda» tabs were removed.
«Qo'ng'iroq keldi» leads into the same inbox; the stage moves by itself on an outcome.

**Rejected alternatives.**
- Four separate menu places for one job.
- Hot/warm/cold category — changed no action; column and migration `1793500000000` removed.
- «Menda» and «Jarayonda» tabs — overlapping counts; do not bring back.
- First contact recorded "until the outcome" on «Qo'ng'iroq keldi» — tried and REVERTED: the lead fell
  into «Javob kutmoqda» and told the operator who was on the phone «Mijoz 15 daqiqadan beri javob
  kutmoqda».
- A separate «Mijoz bilan aloqa» form for incoming calls (removed from the menu 2026-11-21).
- Dragging cards on the «Bosqichlar» board — the stage moves when an outcome is written.

**Consequences.** Before adding a page show the full menu block and the company-state table (nothing /
bot / AI / Instagram / telephony). Guards: `request-inbox.int.spec.ts`, `lead-pipeline.int.spec.ts`,
`inbox-row-state.spec.ts`. Rules: [inbox-workspace.md](../agents/leads/inbox-workspace.md),
[request-lifecycle.md](../agents/leads/request-lifecycle.md).

## E. Marketing and Instagram scope

**Context.** Instagram and ads were designed step by step with the owner (2026-11-19/20). The owner
does not run ads himself, so there is no test account; client companies' ad accounts would need
`ads_read` Full Access, App Review and business verification.

**Decision.**
- Instagram target analysis (pulling spend and metrics from Meta) is POSTPONED (2026-11-20); spend is
  entered by hand.
- WhatsApp is NOT needed for now (owner, 2026-11-20); if needed later: Meta Tech Provider status and
  WhatsApp permissions for other companies' numbers.
- An Instagram sender has no phone: the lead opens without a person and an operator types the number
  (2026-11-19).
- An AI handoff is only a MARK, the AI continues the chat; the model failing tells the customer once.
- The Meta App Secret is set through the super admin panel, not the server `.env` (2026-11-19).

**Rejected alternatives.**
- Silencing the AI on handoff — in live testing a customer asking a discount wrote «nega jim bo'lib qoldingiz?».
- Automatic AI resume after an operator wrote — the operator may have left saying «hozir aniqlab aytaman».
- `HUMAN_AGENT` (7-day reply window) — deliberately not used; 24 hours only.
- Guessing a campaign for an unknown ad — the owner links it once (`UnlinkedAdsCard`).
- Allowing «Kelishildi» without a number on Instagram — the lead would not close after the order opens.

**Consequences.** Spend is manual and never hits the cash register. Guards: `meta-webhook-rules.spec.ts`,
`instagram-inbox.int.spec.ts`, `instagram-ai-rules.spec.ts`. Rules:
[meta-instagram.md](../agents/leads/meta-instagram.md),
[reports-and-marketing.md](../agents/leads/reports-and-marketing.md).

## F. Outbox, enum backfill and committed values

**Context.** Three production problems shaped the notification plumbing:
1. Event work ran from an in-process event, so «event logged, work not done» was possible, and a
   failed delivery was only written to the log and lost.
2. A new `activity_type` value forgotten in a migration is invisible locally (`DB_SYNCHRONIZE=true`),
   but on a migrated database the log INSERT fails and the whole action rolls back. That is why
   `order_item_lost`, `order_item_found`, `order_item_not_arrived`, `order_item_extra_arrived`,
   `order_item_cancelled`, `payment_refunded`, `priority_changed`, `on_site_rewash_requested` and
   `subscription` (in `domain_audit`) did not work in production until `1790900000000-EnumValueBackfill`.
3. The listener re-reads the order on another connection and does not see uncommitted values: a fully
   paid order was announced as «qarz bilan yopildi — Qarz: 142 500».
Also: a customer-refused return was logged as `INTAKE_PENDING`, leaving the notification branches dead.

**Decision.** Work comes from the database queue (`event_outbox`, written in the same transaction),
claimed atomically, retried with backoff, visible and re-queueable on super admin «Hodisa navbati»
(`/platform/outbox`). Every new enum value goes into a migration (`ADD VALUE IF NOT EXISTS`, never
removed in `down()`). Amounts, debt and item counts are taken from `event.metadata` (`metaNum`,
`metaCount`), the order row is only a fallback. Exact event types (`RETURNED_FROM_DELIVERY`,
`RETURNED_FOR_REWASH`).

**Rejected alternatives.**
- In-process `@OnEvent` listeners — outside the queue, no guarantee.
- Trusting `DB_SYNCHRONIZE` — hides the missing migration.
- Removing an enum value in `down()` — makes existing rows unreadable.
- Reading money from the order row in the listener — shows pre-commit values.
- Swallowing errors in a handler — makes the queue pointless.

**Consequences.** Handlers must be idempotent. `notifications.source_activity_id` has a partial unique
index so a retry never duplicates a message. Guards: `migration-enum-sync.spec.ts`,
`notification-activity-coverage.spec.ts`, `order-activity-coverage.spec.ts`, `outbox.int.spec.ts`,
`notification-order-closed.spec.ts`. Rules:
[activity-log-and-outbox.md](../agents/notifications/activity-log-and-outbox.md),
[message-copy-and-journey.md](../agents/notifications/message-copy-and-journey.md).
