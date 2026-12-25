# Lead inbox: the one workspace for customer work

Applies to: `backend/src/modules/order-requests/request-inbox.ts`, `backend/src/modules/order-requests/lead-pipeline.ts`, `backend/src/modules/order-requests/order-requests.service.ts`, `backend/src/modules/order-requests/order-requests.controller.ts`, `backend/src/modules/telegram-bot/telegram-chat.*`, `backend/src/modules/notifications/notification-recipients.service.ts`, `frontend/src/pages/OrderRequestsPage.tsx`, `frontend/src/components/order-requests/**`, `frontend/src/modules/order-requests/**`, `frontend/src/lib/role-access.ts`
Guard specs: `backend/src/modules/order-requests/request-inbox.int.spec.ts`, `backend/src/modules/order-requests/lead-pipeline.int.spec.ts`, `backend/src/modules/order-requests/callback-reminder.spec.ts`, `backend/src/modules/order-requests/missed-call-requests.int.spec.ts`, `frontend/src/modules/order-requests/utils/inbox-row-state.spec.ts`, `frontend/src/modules/order-requests/utils/lead-steps.spec.ts`, `frontend/src/modules/order-requests/utils/quick-replies.spec.ts`
Last verified: 2026-12-25

Read before changing the «Murojaatlar» list (`/order-requests`), scope/view tabs, assignment,
who gets a lead notification, when the AI goes quiet, quick replies, or the menu group. What a
call outcome does: [request-lifecycle.md](request-lifecycle.md). Instagram internals:
[meta-instagram.md](meta-instagram.md).

## ONE place for customer work

«Murojaatlar» (`/order-requests`) is the single workspace (2026-11-19, agreed with the owner;
Kommo "Chat inbox" + Bitrix24 "leadless plain CRM" pattern). RULE: a new channel or view is
added to THIS page, never as a separate menu item. Before adding a page, show the whole menu
block and the table of company states (nothing / bot / AI / Instagram / telephony). Why and the
rejected four-place layout: [ADR 0008 D](../../decisions/0008-leads-notifications.md#d-the-inbox-is-the-one-workspace).

**Every interested person is a lead**, whatever the channel: bot lead (`telegram`); AI chat in
the bot (`bot_chat` — even without a submitted lead, but since 2026-11-22 ONLY for a sales
interest or when a human is needed: `leadNeedOf`, `TelegramChatService.ensureLead`, after the AI
reply; no new lead when the chat or customer already has an open one; when the customer later
submits, THAT row becomes `telegram` — `submit`); Instagram; missed call; operator call and
planned call.

**Menu places** (owner, 2026-12-23; `customerNavItems`, `marketingNavItems`, `reportsNavGroup`).
Customer work has no group of its own; every item sits by WHAT it is:
- «Kundalik ish»: «Murojaatlar» (shown when `NavFlags.orderRequests === true` — every company
  since 2026-11-19, via `useOrderRequestsEnabled`; mobile passes no flag), «Mijozlar», «Baho va
  shikoyatlar», «Telefoniya» (ONLY when connected, `NavFlags.telephony`). The operator's order is by
  work: leads, rating calls, orders, ready orders, customers.
- «Marketing»: «Reklama» (owner, manager), «Aksiyalar» (`promotions_manage`), «E'lonlar» and the
  «SMS» submenu (owner; a permitted manager sees only «Xabarnomalar»).
- «Hisobotlar»: «Murojaatlar bo'yicha» (`/customer-results`), «Baholar bo'yicha» (`/reports/ratings`).
- «Shaxsiy» (operator, manager): own pay and results come after the work.

Phone bottom bar: `getMobileTabs` picks the role's main work pages; it used to take the first
ungrouped items, so an operator had «Hisobim» and «Natijalarim» there and no lead page.
Rejected: ~~`customerWorkNavGroup`~~, one group for everything (2026-11-21 to 2026-12-23) — work,
ads, SMS settings and reports in one list, «operators do not know their work»; the section name
«Reklama va xabarlar».

Not in the menu: the call log (`/follow-ups/logs`, on the customer card), `/conversations` →
`/order-requests?channel=instagram`; an incoming call goes through «Qo'ng'iroq keldi».

## Two axes: SCOPE and VIEW

(2026-11-21, owner: "menda 8 ta bor, lekin qaysi bosqichda bilmayman".)
`request-inbox.ts`; `GET /order-requests/inbox?view=&channel=&q=`, counts `…/inbox/counts`.

- **Where the page opens** (2026-12-23, `inboxStart`, `counts.start`): on the work the menu number
  counts. Operator: own waiting, own due, then unowned waiting; owner/manager: «Hammasi». Applied once,
  only when the URL has no choice, then written to the URL so the list does not jump while working.
  Before, the operator always landed on «Meniki» and saw «no one is waiting» under a menu number of 4.
- **Scope — whose** (`INBOX_SCOPES`): Meniki · Mas'ulsiz · Hammasi. Without work the operator gets
  «Meniki», owner/manager «Hammasi»; the «Mas'ul» filter only in «Hammasi».
- **View — what to do** (`INBOX_VIEWS`: `waiting`, `due`, `later`, `ai`, `working`, `closed`).
  Open views do NOT overlap (`inboxViewWhere`, precedence order); counts are inside the scope
  and add up to the scope count. Legacy `?view=mine|open` links still parse
  (`LEGACY_INBOX_VIEWS`). The «Menda» and «Jarayonda» tabs were REMOVED — do not bring them back
  (they sat among status tabs and counts overlapped; the old «Hammasi ochiq» label is gone too).
  - **Javob kutmoqda** (`inboxWaitingSql`, per channel): Instagram — first message after our
    reply; `bot_chat` — the AI could not answer the last question; bot lead and missed call —
    nobody has talked yet. LONGEST WAITING on top.
  - **Vaqti keldi** — `callback_at` reached. **AI gaplashyapti** (`inboxAiActiveSql`; the
    Instagram rule `aiShouldAnswer` is equal in an int test) — and when the AI is silent for
    more than `AI_REPLY_GRACE_MINUTES` (3) the lead moves to «Javob kutmoqda». **Yopilgan**.
  - Row status word comes from the same rule (`inboxRowState`, frontend) — a stage word
    («Ishlanmoqda») is not shown in the «Javob kutmoqda» tab.
- **Channel is a FILTER** (`INBOX_CHANNELS`: Telegram, Instagram, Qo'ng'iroq), the chip only for
  a channel that has leads. Never a separate page.
- **Response deadline** — `lead_response_minutes` (over = red, half = yellow; 0 = no color).
- **Menu badge** is computed on the server by role (`inboxCounts.badge`): operator — own
  (waiting + due) and unowned waiting; owner/manager — the whole company.
- A selected lead missing from the list shows which section it is in (`NotInListBar`).

Guards: `request-inbox.int.spec.ts` («doira va holat», views, channels, bot AI chat → lead →
request), `inbox-row-state.spec.ts`.

## Layout

(2026-11-20, owner: "UI UX joylashuv, boshqarish to'g'ri yechim berilmagan" (UI/UX layout and controls have no right solution).)
- Views are segment tabs at the page top WITH counts (not a dropdown — «Menda (2)» was
  invisible); channel is a select beside them. List rows carry NO chips: the wait (colored only
  when overdue), one status word, the owner.
- **Instagram chat status lives ONLY on the line above the chat** (`ChatStateBanner`: cannot write
  → call; AI is not answering; AI / operator). Duplicate warnings below and at the input are
  removed; when writing is impossible the input opens on «Ichki izoh» itself and the header call
  button hides.
- **Middle by channel:** Instagram — the chat (`InstagramChatPanel fill`: reply, internal note,
  «/» quick replies, AI mode); other — history (`RequestTimelinePanel`: opened, the bot AI chat
  — read only, `GET :id/bot-chat`; missed calls, attempts, internal notes) with the same
  `ChatComposer` for the Telegram reply (see Telegram chat below). The main action is
  «Qo'ng'iroq qilish» (`tel:`, works without IP telephony). Plain bot messages of a Telegram
  customer are not stored as chat (only `telegram_chat_messages`). Internal note = `order_request_notes` (given to neither customer nor AI).
- **One input** (`ChatComposer`): tabs «Mijozga yozish» / «Ichki izoh» always on top; when writing
  is impossible the reason and «Qo'ng'iroq qilish» are inside the tab. The AI panel shows only
  when the bot can answer.
- **Right column** — "where it stands, who is this, what they want" («qayerda turibdi, kim bu, nima xohlaydi») (2026-11-20, owner saw
  production: "hech narsaga javob olib bo'lmaydi"): ONE sentence on top
  (`modules/order-requests/utils/request-state.ts` → `requestState`: callback time passed / later;
  customer waiting N — the AI stopped or handed off; AI is talking; talked — outcome not
  written; color only on delay), then owner and the main button («Keyingi qadam»: «Olish» or
  «Natijani yozish»; «Qachon» with an exact date); «Kim bu» (`RequestWhoFacts`: stage, last
  order, debt and its due date, how they heard — «So'ralmagan» if not asked, rating, contact),
  data only in a single lead response (`GET /order-requests/:id` → `profile`), never in the
  list; «Nima xohlaydi». «Mijoz kartasi» sits in the column header.
- **AI status is TRUE:** when the AI stopped by limit/error, or a customer message is
  unanswered for more than 3 minutes, the header says «AI javob bermayapti» (`aiIssue`:
  `limit`/`failed` from the lead's mark — a limit is not written to the journal; `unanswered`).
  An operator-written call lead belongs to the writer (`ownerId`). If the customer's last message
  names a day clearly («yaxshisi ertaga») the AI draft replaces the day written (`dayNamedIn`;
  «hozir» is not a day). If the AI writes «kelishdik / договорились» it is a false claim
  (`DONE_CLAIM_RE`).
- **Owner menu** (`RequestOwnerMenu`: release — «Bo'shatish» —, give to another), the reminder under it. «Belgilash»
  in the list assigns several at once (`BulkAssignBar`, each through the ordinary `assign` path).
- **«Kelishildi» opens the order form in a SIDE PANEL** (`OrderFormSheet`,
  `CreateOrderPage embedded`); outcome and channel are not asked again; after saving the next
  lead opens (before: leave the page, show the outcome again, go to the order page).
- **Lead stage steps** (`LeadStageSteps` on top: Yangi › Ishlanmoqda › Keyinroq › Buyurtma ochildi
  / Buyurtmasiz yopildi; pure rule `utils/lead-steps.ts`), the stage word in the list row. Owner
  and manager get «Ro'yxat | Bosqichlar | Jamoa» (`mode`: `list`, `stages`, `team`).
  - **«Bosqichlar»** → `InboxBoardView` (`GET /order-requests/board?days=7`: open — by `leadStage`,
    closed — by outcome; ≤ 30 cards per column; dragging is deliberately ABSENT — the stage moves
    by itself when an outcome is written).
  - **«Jamoa»** (`?mode=team`, `InboxTeamView`, `GET /order-requests/inbox/team`): a summary
    sentence first, then each owner's row — open, waiting (`inboxWaitingSql` — ONE rule with the
    list, equal in an int test), the longest wait, overdue callbacks; an employee with no leads
    also shows (zero). «Ko'rish» → the list with the owner filter (`?owner=<id>|none`).
  Guard: `lead-steps.spec.ts`.

## Lead status and owner

Status (`lead-pipeline.ts`, `leadStage` = SQL `leadStageSql`): Yangi → AI gaplashyapti
(`bot_chat` or Instagram AI wrote) → Ishlanmoqda (`owner_id` or `first_contact_at`) → Keyinroq →
Yopilgan. The name is NOT tied to a channel («Qo'ng'iroqqa tayyor» removed). The hot/warm/cold
category was REMOVED (column and migration `1793500000000`): it changed no action — do not
bring it back. Owner: «Olish» from the queue (first wins); a call/outcome/Instagram reply takes
an unowned lead itself. A final outcome comes ONLY from a human; automatic is only "order opened"
and 3 days inactive (`autoCloseStale`, `unreachable`). If a number the AI found matches another
customer, `customer_match_check` → «Shu odammi?».

- **Assign** — `POST /order-requests/:id/assign` (`AssignRequestMenu`): an operator gives their
  own or unowned lead, owner/manager any; the receiver is an active operator/manager/owner and
  gets `order_request_assigned`.
- **Auto-assign** — `companies.lead_auto_assign` (default off; «Ish qoidalari → Kim nima qiladi →
  Murojaatlarni kim oladi»), `autoAssignTick` every minute: a waiting / due, unowned lead the AI
  is not talking, to the operator who was in the system in the last 20 minutes (`last_seen_at`)
  with the fewest open leads; atomic (`owner_id IS NULL`), message `order_request_assigned`. If
  nobody is at work it stays in the queue.
- **Reminder on a lead** — `assistant_reminders.request_id` (the existing cron sends it; click
  opens the lead); NOT the callback time (that is «Keyinroq»).

## Who gets the lead message: `forLead`

One rule (`NotificationRecipientsService.forLead`, 2026-11-21): an owner who is active — ONLY
them; none — the operators (on a new lead owner/manager are watchers); no operator — owner and
manager. Bot lead, Instagram (new and continuing), a Telegram message, an AI handoff, missed/
repeat call and callback reminder all use it. Before, an Instagram continuation went to the last
writer and a reminder to whoever pressed «Keyinroq» — after reassignment the old person still got
it. The message link opens the lead itself (`?id=`). For any new lead message take recipients from
this function. Guard: `missed-call-requests.int.spec.ts` («forLead»). Plain `bot_order_request`
needs no separate rule — it goes through `forLead`.

## AI goes quiet once a HUMAN takes the lead (`humanTookOver`)

(2026-11-21, agreed with the owner.) SQL `humanTookOverSql` sits inside `instagramAiActiveSql` /
`botAiActiveSql` (equal in an int test). A human took it when: first contact (call, chat reply),
«Olish» / assign (`owner_at`), or an outcome (`handled_at`) — if after «AI'ga qaytarish». Before,
the AI was quiet only when the operator wrote in the chat: after a phone «keyinroq» the customer
wrote again and the AI answered unaware of the call, with no message to the owner. Now:
- the customer message goes to the owner (`forLead`); the first line on screen says «javob
  kutmoqda» (`requestState`; «Keyinroq» only when the customer is not waiting);
- a human reply in the chat closes the overdue-«Keyinroq» warning (`order_request_slow`);
- while the AI is quiet, «yetkazdim» to the customer: Telegram — the bot template
  `forwardedToOperator` (owner was messaged and did not write in the chat within 10 minutes;
  NOT written into the chat); Instagram — NONE (every outgoing message there would hide the lead
  from «Javob kutmoqda»).
Instagram-specific pause/resume mechanics: [meta-instagram.md](meta-instagram.md).

## Response-speed alert and callback reminder

- **`timing_rules.lead_response_minutes`** (default 0 = off, range 0–240; «Muddat va eslatma sozlamalari → Eslatmalar»): a new `telegram`/`missed_call` lead left untalked this many minutes
  → ONE merged message `order_request_slow` to owner and manager (watcher, «muammo» level), once per
  lead (`orderReqSlow:<id>`), quiet outside operator working hours (`customerSchedule.openNow`), a
  lead older than 2 days is not taken.
- **Overdue «Keyinroq»** is part of the same warning (`alertSlowFor`): this many minutes after
  `callback_at` with no `handled_at`; the key is separate for each new time. Setting off → no
  message.
- **Callback reminder → ONE message** (2026-11-22, `callbackReminderNotification`): one person at a
  tick with one lead — name and phone (`order_request_callback`); several — one
  `order_request_callbacks` (count, `data.people`, «Vaqti keldi» opens). No reminder for «Hozir»
  planned for yourself (`schedulePlannedCall` takes the claim key at once). Owner: "6 ta mijozga 6
  ta xabar — shovqin". Guard: `callback-reminder.spec.ts`.

## Telegram chat and lead merge (2026-11-20)

- A reply to a Telegram customer from Cleanet: `telegram_chat_messages` (customer, AI, operator;
  `TelegramChatService`, `GET|POST /order-requests/:id/telegram`, `…/telegram/ai`). When an
  operator writes, the AI is quiet in that chat (`botAiActiveSql`), back with «AI'ga qaytarish»; in
  a company with the AI off the customer gets «operatorga yetkazdim» and the operator gets
  `telegram_message` (one per 10 minutes). Plain text (no HTML), ≤ 3500.
- **ONE PERSON — ONE LEAD:** a new Telegram/Instagram message joins the person's open lead (when the
  customer is known). If a number attaches later and two remain — `GET :id/duplicates`,
  `POST :id/merge` (one person, both open; two different chats or IG accounts are refused):
  chat, notes, reminders, calls move; empty fields are filled; the other becomes `merged`
  (`merged_into_id`) and is absent from lists and the funnel. With both channels the middle has
  Instagram/Telegram tabs. (Customer-card merging: [people-and-stages.md](people-and-stages.md).)

## One person writing in two places, and who answered (2026-12-25)
- `TelegramChatService.openRequest` looks by chat, then by PERSON (linked Telegram or the `kabinet:` key). Before, a
  person with an open browser-Kabinet chat who wrote on Telegram got no lead at all: no operator saw the message.
- A real Telegram chat replaces the `kabinet:` key on the lead (the operator can answer there), never the other way.
  The thread, last message and waiting time read the chat OR `request_id`.
- Waiting (`inboxWaitingSql`) counts Telegram and Instagram messages on a lead of ANY source: a message added to a phone
  lead used to stay invisible.
- «Boshqa odam» (`confirmMatch`) unlinks the card but keeps the typed number in an internal note. Rejected: leaving it in
  `customer_phone` — the lead would be closed by the card owner's order (matching is by number).
- Every staff reply shows its author (`sentBy`, `ChatAuthorLine`); a reply typed in the Instagram app has no author and
  says so. The customer sees «Dilnoza Yusupova, operator:» on top (`replySignature`, both channels, in the customer's
  language; owner and manager — name only). Switch: `customerBotSettings.staffName`, on by default, «Mijoz boti →
  Buyurtma va vaqt». The database keeps the text WITHOUT the signature (AI memory and learning read it).
- «Olish» from «Mas'ulsiz» moves the operator to «Meniki» with the lead still open; a link with `?id=` opens «Hammasi».

## One person, one lead: when leads join by themselves (2026-12-25, owner's phase 2)
One merge rule for the screen and the system: `backend/src/modules/order-requests/lead-merge.ts`.
- **Trusted** — a number shared in Telegram, confirmed by SMS, or the caller's number: `joinKnownPeople` (every minute)
  ties a guest chat to its person and joins the person's open leads. The lead with an owner stays, else the latest one.
- **A typed number** (Instagram) may belong to a relative: the operator confirms «Shu odammi?» and the leads join at that
  moment (`joinPersonLeads`). A number typed by the operator joins at once.
- Never joined by the system: an unconfirmed match, leads of two operators, two different Telegram or Instagram accounts.
  They keep the «yana bitta ochiq murojaati bor» prompt. A browser-Kabinet chat is not a second account.
- The customer's own form beats what the AI guessed from the chat; the place is taken whole (text and point from ONE
  lead); promo code, announcement, article and both comments survive. The joined lead becomes `telegram`: the customer
  sees the request in the app only for that source.
- A request from the app or bot fills the person's open lead of any source (`CustomerBotRequestService.submit`): the
  owner stays, missed attempts restart, and the lead waits again (`submitted_at`) even if it was answered before.
- **«Keyinroq» does not hide a new message:** anything written after the agreement puts the lead into «Javob kutmoqda».
- **Reply channel:** a customer linked to the bot can be answered on Telegram from a phone or Instagram lead
  (`replyChatId`); the chat is stored on the lead with the first reply. When Instagram's window is closed the banner
  offers «Telegramdan yozish». The AI stays quiet there until the customer writes.
- **Returning customer:** a waiting, unowned lead goes to the operator who closed the person's last one within
  `PREVIOUS_OWNER_DAYS`, if at work now, once per lead (`returnToPreviousOwner`). Not tied to `lead_auto_assign`.
- Bot notices («so'rovingiz yopildi») go only to people who wrote to the bot or sent a request.
- A two-channel lead opens on the channel that waits (`channelWaiting`), the other tab gets a dot; the tab is chosen once
  per opening, so the screen does not jump after a reply.
- Not built: one timeline for both channels (tabs stay), AI memory across channels (phase 5).

## Quick replies (2026-11-20, owner: "mukammal emas")

ONE place for both chats (Instagram and Telegram): `ChatComposer` `quick` — chips (most used
first, per browser) and «/» search in both; Enter selects, does not send. In the text `{ism}`,
`{korxona}`, `{telefon}`, `{ish vaqti}` are filled on click (`utils/quick-replies.ts` →
`fillQuickReply`; unknown name — dropped with the comma; an unprovided value stays in the text);
data from `GET /instagram/quick-replies/vars` (phone = `customer_phone`, NOT Cleanet's `phone`;
working hours from the bot settings, two languages). Optional `textRu` for a customer writing
Russian (`customerLang`). Storage `companies.quick_replies`. An empty list shows 6 samples
(`QUICK_REPLY_SAMPLES`; price and deadline are never written — guard); the input has «Tez javob qilib saqlash» (owner, manager); the edit button shows when Instagram OR the bot is on. Guard:
`quick-replies.spec.ts`.
