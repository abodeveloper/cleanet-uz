# Lead lifecycle: outcomes, calls, missed calls

Applies to: `backend/src/modules/meta/lead-nudge.service.ts`, `backend/src/modules/order-requests/**`, `backend/src/entities/customer-order-request.entity.ts`, `backend/src/modules/telephony/**`, `backend/src/modules/telegram-bot/customer-bot-request.service.ts`, `backend/src/modules/follow-ups/sales-follow-up-conversion.handler.ts`, `frontend/src/components/order-requests/**`, `frontend/src/modules/order-requests/**`, `frontend/src/modules/telephony-call/**`
Guard specs: `backend/src/modules/order-requests/lead-silence.spec.ts`, `backend/src/modules/order-requests/lead-pipeline.int.spec.ts`, `backend/src/modules/meta/lead-nudge.int.spec.ts`, `backend/src/modules/order-requests/operator-call-requests.int.spec.ts`, `backend/src/modules/order-requests/missed-call-requests.int.spec.ts`, `frontend/src/modules/order-requests/utils/order-request-href.spec.ts`, `frontend/src/modules/telephony-call/incoming-call.spec.ts`, `backend/src/modules/telegram-bot/customer-schedule-copy.spec.ts`
Last verified: 2026-12-26

Read before changing what happens to a lead (`customer_order_requests`, page «Murojaatlar»,
`/order-requests`, module `modules/order-requests`; until 2026-11-18 «Botdan so'rovlar»):
call outcomes, conversion to an order, cancellation, incoming/missed calls. The list and the
workspace are in [inbox-workspace.md](inbox-workspace.md); people and stages in
[people-and-stages.md](people-and-stages.md); decision history in
[ADR 0008 B](../../decisions/0008-leads-notifications.md#b-leads-are-a-separate-table-with-call-outcomes).

## A lead is its own table

A lead lives in `customer_order_requests`, not in the call queue `customer_follow_ups`
(migration `1792670000000` moved the old ones and removed them from the queue). Fields are
STRUCTURED (wash type, services `{id,name}` frozen at submit, location, address, convenient
time, note), shown on screen separately, in four languages.

## Call outcome, never "Reject"

There is NO «Rad etish» button — there is a CALL OUTCOME. The card's single action is
«Qo'ng'iroq qilish»: it sets the "X is calling now" («X hozir qo'ng'iroq qilyapti») mark (`calling_*`, `calling_by_id`,
10 minutes, NOT a lock) and opens the outcome dialog. Closing the dialog WITHOUT an outcome
removes the mark (`DELETE /order-requests/:id/calling`, only your own mark) — otherwise a
customer nobody is talking to looks "busy" for 10 minutes.
- The outcome window (`CallDialog`) is 4 cells — Kelishildi / Keyinroq / Voz kechdi / Javob bermadi (`OutcomeOptionGrid`) — with «Soxta» small below. If the window closes WITHOUT an outcome the «X qo'ng'iroq qilyapti» mark is removed (`DELETE /order-requests/:id/calling`, only one's own mark).

| Outcome | Effect |
|---|---|
| «Kelishildi» | Order form opens with the lead (`customerId`, `phone`, `fulfillmentMode`, `requestId` in the URL). When the order is saved the lead becomes `converted` BY ITSELF (`OrderRequestsService.convertForOrder`, called from the sales-call handler `sales-follow-up-conversion.handler.ts`), and the customer is told the order opened (text: [message-copy-and-journey.md](../notifications/message-copy-and-journey.md), «№ N buyurtmangiz ochildi») |
| «Javob bermadi» | `attempts` + `attempt_log`; customer gets a bot message; after `LEAD_CALL_ATTEMPTS` (company setting, default 3) → `unreachable` + message |
| «Keyinroq» | `callback_at`; when due, the operator who set it gets `order_request_callback` (cron, claim key with the time); reason in `defer_reason` (`FollowUpDeferReason` codes) |
| «Voz kechdi» | `declined` + `decline_reason` code (the company's list, see «Lead settings»); customer gets a polite message |
| «Soxta» | `fake`; the chat is blocked `ORDER_REQUEST_BLOCK_DAYS` (30) days (`blocked_until`: the bot hides «Buyurtma berish» AND the server refuses). The customer created by this lead and without orders is DELETED (`customer_id` → SET NULL; name/number copy stays on the lead); the customer is told nothing. Only the owner lifts the block |
| «Boshqa masala» (`not_order`) | Not about a new order: an existing order, a question, a complaint. Until 2026-11-21 «Buyurtma emas» (the owner did not understand it). Without it operators pressed «voz kechdi»/«soxta» and broke the funnel. Customer is told nothing. Never counts as sales — see [reports-and-marketing.md](reports-and-marketing.md) (`otherMatters`) |

Customer messages carry `meta.textRu`, so they go in the customer's language.

- **The lead is NOT written into the order note.** The order form shows a reference on top
  (`OrderRequestReference`, `GET /order-requests/:id`): service, time, address, customer note.
  The customer note passes only by the deliberate «Izohga qo'shish». Before, the note was
  filled with «Botdan so'rov · … · Olib ketish: Qo'ng'iroqda kelishiladi» and stale text
  stayed on the driver's and washer's card. Order detail shows the origin
  («Botdan so'rov orqali ochilgan», `fromOrderRequest`). Guard: `order-request-href.spec.ts`.
- **«Qachon» says WHOSE time it is** (`orderRequests.whenLabel`): workshop — «Olib ketish»,
  on-site — «Usta kelishi». The bot question is the same (`orderAskWhen(mode)`), and so is the
  employee message. Before, «Qachon: Operator bilan kelishadi» (and in the bot «Qachon qulay?») left it unclear what was asked.
- `new_customer` = the customer was created by this lead (never guessed from time).
- `first_contact_at/by_id` (`first_contact_at` / `first_contact_by_id`) = the first CONVERSATION (later, declined, other
  matter, order opened; NOT an unanswered attempt, NOT «soxta»). Response-time metrics use it.
- **The new customer is created only by Telegram «Raqamni ulashish»**
  (`contact.user_id === from.id`) — a bot-channel limit (phone/Instagram leads follow
  [people-and-stages.md](people-and-stages.md)). One open lead per customer, guarded by an
  advisory lock (double «Yuborish» is safe).

## Who went silent (owner, 2026-12-26, `lead-silence.ts`)
- Before: any open lead untouched for 3 days closed as «mijoz javob bermadi» — even when the OPERATOR had not answered, and a
  Telegram message did not count as activity, so a customer writing today could lose his lead.
- **We owe the customer** (`leadOwedSql`: waits for a reply or a first call, or left his number in Instagram; `callbackOwedSql`: a
  promised call is overdue) → the lead NEVER closes by itself. `owedReminders` tells the owner of the lead (else operators) after
  1 day and again after 3 days, one merged message `order_request_owed`, 9:00–19:00 and only in working hours.
- **The customer is silent** → `LeadNudgeService` sends ONE warm message the next day, 9:00–20:00, before 24 hours pass (Instagram
  forbids automatic messages later). Ready text (`nudgeText`), no model call. Only while the AI runs the talk, the item is known, he
  did not refuse (`refusedIn`), has no open order; once per person in 30 days. Switch: `customerBotSettings.ai.nudge`, on by default.
- Still silent `LEAD_SILENT_DAYS` (company setting, default 3) after the last message → `autoCloseStale` closes it quietly; reason code `silent` («Mijoz jim qoldi») only if
  there was a chat, so the report shows it apart from unanswered calls.
- Rejected: «javob bermasangiz, murojaatingiz yopiladi» — fits a help desk, cools a buyer. Rejected: a nudge while an operator runs
  the talk — they may have agreed by phone.

## Lead settings: «Ish qoidalari → Murojaatlar» (owner, 2026-12-27)
- One page (`LeadRulesCards`, `?tab=rules-leads`) for who takes leads, the reply deadline, customer working hours, staff name in
  replies, how a lead closes and the decline reasons. Before, they were on three pages and the closing numbers were constants. The
  old places keep a link row (`SettingsLinkRow`), never a second control.
- **Numbers** live in `timing_rules`: `lead_call_attempts` (1–10), `lead_silent_days` (2–30; not 1, the nudge goes out the next
  day). `leadSilentDaysSql` reads them in one query for all companies; a broken value means the default. A lowered attempt count
  closes the lead on the NEXT unanswered call, never by itself.
- **Decline reasons** (`companies.lead_decline_reasons`, pure `lead-decline-reasons.ts`): standard ones can be hidden, own ones
  added (`own_…` code, name as typed, no translation). «Boshqa» cannot be hidden. The lead keeps the CODE, so a rename reaches old
  leads and reports; a removed reason stays stored as `removed` for its name, and adding the same name again revives the code.
- ONE list everywhere: the outcome dialog, «Yangi buyurtma» (declined), planned calls and the AI (`pickDeclineReason`). The server
  checks it (`checkDeclineReason`). On screen names come only from `useDeclineReasons`: a raw translation key would show for an own
  reason. The customer AI does not hear own reasons (internal wording).
- Deliberately NOT settings: a lead we owe an answer never closes by itself; the AI is quiet when an operator writes; one open
  lead per person; technical minutes (`missed-call-rules.ts`).

## Where the lead was filled, and who sees it

- **`via` / `submitted_at`** (2026-11-22, owner: "botning o'zi kiritdimi yoki mini app'danmi —
  noma'lum"): `customer_order_requests.via` = `bot` (bot form), `app` (cabinet), `ai` (AI
  draft the customer confirmed with «Yuborish»); empty on old rows — shown as «Telegram»,
  no guessing. `submitted_at` (for an AI lead `created_at` = chat start). `source` is
  unchanged, so filters and funnel are the same. The channel writer is `BotOrderRequestInput.via`
  (required). On screen: header (`requestSourceLabel`), list row, message («Qayerdan: …»,
  `botVia`), and the lead CARD in history (`RequestCardEntry`: items, type, when, address,
  note — where it was submitted). The service line shows ITEM and quantity, the service name
  only when it differs (`services[].itemName` is frozen on the lead; `requestItemText`,
  `requestServiceName`).
- The customer sees their own lead on top of «Buyurtmalarim» in the bot and cancels it
  (`req_x:` callback).
- **Cancel REASON is later and optional** (2026-11-23, agreed with the owner). The lead is
  cancelled AT ONCE, then «Nega bekor qildingiz?» (`rcx:` callback; in the cabinet in place of
  the card). `CUSTOMER_CANCEL_REASONS`: price, time, other place, not needed now, sent by
  mistake + «O'tkazish». `setCancelReason`: only your own, once, within 1 day. A mandatory
  question drove customers out of the chat and left the lead open. In the funnel a
  customer cancel is "lost" and its reason shares one list with operator reasons; «Xato
  yubordim» (`mistake`) NEVER enters the funnel.
- **System-opened leads are invisible to the customer** and do not block ordering in the bot:
  `CUSTOMER_SUBMITTED_SOURCES = ['telegram']` (`pendingRequest`, `submit`, `cancelByCustomer`).

## Operator call = lead; sales calls are merged

`OrderRequestsService.recordOperatorCall` (from `handleOperatorCall`):
- order → the open lead becomes «Kelishildi»; with none, a `source = 'call'` row is created
  (`convertForOrder` in the outbox does not write a second time);
- «Keyinroq» is NOT a sales call but the open lead (time + `defer_reason`; the reminder comes
  from the lead);
- «Rad etdi» → the lead is `declined` (same reason codes).
A person with an open lead never gets a new one — it is written into that one. The AI action
"schedule a call" («qo'ng'iroq rejalashtir») is `schedulePlannedCall`, source `outreach` (nobody spoke, so no first
contact). «Qo'ng'iroqlar → Reja» is NOT in the menu; `/follow-ups/scheduled` redirects to
`/order-requests`. Old open sales calls moved to leads by migration `1793400000000` (the call
itself stays `completed` in history). Quality calls («Sifat qo'ng'iroqlari») stay where they were. The «Keyinroq»
reason is mandatory in the dialog; a nameless person gets an optional name field (`adoptName`,
only for `name_unknown`). Guard: `operator-call-requests.int.spec.ts`.

## IP telephony: call card and unlogged calls

- Incoming call stages (ringing → answered → ended) go through `TelephonyService.announceIncoming`
  to the company channel (`kind: 'call'`: only id, stage, state, operator — NO customer data;
  drivers are on that channel too). The screen (`IncomingCallCard`, `DashboardLayout`) decides
  who sees it (`modules/telephony-call/incoming-call.ts`): while ringing — operator/manager/owner;
  after answer — only who answered; at the end — only who spoke, with «natijani yozing»;
  unanswered — no card (it becomes a lead). Data: `GET /order-requests/call-context/:callId`
  (with permission).
- **Talked but no outcome written** → `MissedCallRequestsService.sweepAnswered`: after 15
  minutes, within 6 hours, talk over 20 seconds; "written" = after the call that person's lead
  got an outcome (`handled_at` / first contact) or an order. The new lead has `source = 'call'`,
  EMPTY first contact (`inboxWaitingSql` — «Javob kutmoqda»), owner = the operator who answered,
  no notification (the card already told). If an open lead exists it only links. Screen:
  «Gaplashildi, natija yozilmagan». No new source: an operator-written `call` always has a
  first contact. Guards: `missed-call-requests.int.spec.ts`, `incoming-call.spec.ts`.

## Missed call → lead

`MissedCallRequestsService` (every minute; rules in `missed-call-rules.ts`; context in
`docs/legacy/lead-marketing-context.md`). Before, a missed Zadarma call was only logged.
- Taken: incoming `missed`, ended more than 3 minutes and less than 2 hours ago (a call
  restored from history must not become work today); skipped if the same number later has an
  ANSWERED call (they called back / the operator did); employee and company own numbers too.
- `source = 'missed_call'`. If the number already has an open lead (the bot's too) NO new one
  opens: `missed_calls` + 1 and the message «Mijoz yana qo'ng'iroq qildi»
  (`missed_call_request_again`, only to the doer). The lock is THE SAME as the bot `submit`
  (`bot-request:<company>:<number>`).
- The call is claimed ATOMICALLY with `telephony_calls.order_request_id`; the telephony module
  does not know order-requests (the queue reads the table).
- **An unknown number is SAVED as a person** (2026-11-19, see
  [ADR 0008 C](../../decisions/0008-leads-notifications.md#c-people-base-is-contact-plus-lead)):
  nameless (`customers.name_unknown`, the number stands in for the name), source `phone`, lead
  `new_customer = true` («Soxta» deletes it). No tenant in the cron, so the person is created
  in the `attach()` transaction under the number lock. `convertForOrder` also searches old
  (person-less) rows by NUMBER and closes ALL of the customer's open leads into that order.
- Message `missed_call_request` (`_new` for an unknown number), topic `followup`.

## «Qo'ng'iroq keldi» (call-start)

(2026-11-21, agreed with the owner.) Customers often see the business on Instagram/Telegram
and then PHONE. Before, an incoming call hit two screens (a person with an open lead →
«Murojaatlar», otherwise the order form, then titled «Mijoz bilan aloqa»), and a number-less Instagram writer who
called became a new person while the Instagram lead stayed «javob kutmoqda». Now the
«Qo'ng'iroq keldi» button in the «Murojaatlar» header (`CallStartDialog`,
`GET /order-requests/phone-lookup`, `POST /order-requests/call-start`):
- number in the base with an open lead → that lead;
- in the base, no lead → a `source = 'call'` lead on that person (operator as owner);
- unknown → today's and yesterday's (Tashkent; by last MESSAGE, else opened) open
  Instagram/Telegram leads WITHOUT a number are offered («Shu odammi?», ≤ 8); «Shu odam» puts
  the number on that lead (`attachPhoneFor`; the server checks the lead has no person and no
  number and the number is not another person's); else nameless person + lead.
- Every case writes `attemptLog` `call_in` («Qo'ng'iroq keldi · X»; in Instagram too), the
  "is calling" mark and first contact (`first_contact_at`).
- **First contact "until the outcome" was tried and REVERTED:** the lead dropped into
  «Javob kutmoqda» and told the operator on the phone «Mijoz 15 daqiqadan beri javob
  kutmoqda» (shown by the owner). The outcome is NOT written here — it is the workspace's
  «Natijani yozish».
- The lock is the bot's `submit` lock (`bot-request:<company>:<number>`). The incoming-call
  card (`incomingCallActionHref`) → `/order-requests?call=<number>&auto=1`: when nothing needs
  choosing the dialog continues by itself. «Mijoz bilan aloqa» was removed from the menu
  (`/orders/new` stays — «Yangi buyurtma» in «Buyurtmalar», a walk-in customer).
- **`/orders/new` only creates an order** (owner, 2026-12-27): its title is «Yangi buyurtma», the same as the button. The old title
  «Mijoz bilan aloqa» and the «Natija» choice (order / later / declined) are gone; a customer who did not order → «Qo'ng'iroq
  natijasini yozish» → `/order-requests?call=<number>&auto=1`, the outcome is written in his lead.
- The outcome dialog preselects nothing; its title follows the channel («Qo'ng'iroq natijasi» /
  «Murojaat natijasi»). Rejected variant: [ADR 0008 D](../../decisions/0008-leads-notifications.md#d-the-inbox-is-the-one-workspace).
