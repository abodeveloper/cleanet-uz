# Lead inbox: the one workspace for customer work

Applies to: `backend/src/modules/order-requests/request-inbox.ts`, `backend/src/modules/order-requests/lead-pipeline.ts`, `backend/src/modules/order-requests/order-requests.service.ts`, `backend/src/modules/order-requests/order-requests.controller.ts`, `backend/src/modules/telegram-bot/telegram-chat.*`, `backend/src/modules/notifications/notification-recipients.service.ts`, `backend/src/modules/order-requests/lead-overview.ts`, `backend/src/modules/order-requests/reply-deadline.ts`, `frontend/src/modules/notifications/lead-signal*.ts`, `frontend/src/pages/OrderRequestsPage.tsx`, `frontend/src/pages/leads/**`, `frontend/src/pages/dashboard/OperatorHome.tsx`, `frontend/src/components/order-requests/**`, `frontend/src/modules/order-requests/**`, `frontend/src/lib/role-access.ts`
Guard specs: `backend/src/modules/order-requests/request-inbox.int.spec.ts`, `backend/src/modules/order-requests/lead-pipeline.int.spec.ts`, `backend/src/modules/order-requests/callback-reminder.spec.ts`, `backend/src/modules/order-requests/missed-call-requests.int.spec.ts`, `frontend/src/modules/order-requests/utils/inbox-row-state.spec.ts`, `frontend/src/modules/order-requests/utils/conversation.spec.ts`, `frontend/src/modules/order-requests/utils/quick-replies.spec.ts`, `frontend/src/modules/order-requests/utils/lead-overview.spec.ts`, `frontend/src/modules/order-requests/utils/my-todo.spec.ts`, `backend/src/modules/order-requests/reply-deadline.spec.ts`, `backend/src/modules/order-requests/operator-call-requests.int.spec.ts` («javob muddati signallari»), `frontend/src/modules/notifications/lead-signal-rules.spec.ts`
Last verified: 2026-12-27

Read before changing the «Murojaatlar» list (`/order-requests`), scope/view tabs, assignment,
who gets a lead notification, when the AI goes quiet, quick replies, or the menu group. What a
call outcome does: [request-lifecycle.md](request-lifecycle.md). Instagram internals:
[meta-instagram.md](meta-instagram.md).

## ONE place for customer work

«Murojaatlar» (`/order-requests`) is the single workspace (2026-11-19, agreed with the owner;
Kommo "Chat inbox" + Bitrix24 "leadless plain CRM" pattern). RULE: a new channel or view of the
CONVERSATIONS is added to THIS page, never as a separate menu item (control is separate, next section). Before adding a page, show the whole menu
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
- «Kundalik ish»: «Murojaatlar» (for owner and manager a group of three pages, for the operator one item; shown when `NavFlags.orderRequests === true` — every company
  since 2026-11-19, via `useOrderRequestsEnabled`; mobile passes no flag), «Mijozlar», «Baho va
  shikoyatlar», «Telefoniya» (ONLY when connected, `NavFlags.telephony`). The operator's order is by
  work: leads, rating calls, orders, ready orders, customers.
- «Marketing»: «Reklama» (owner, manager), «Aksiyalar» (`promotions_manage`), «E'lonlar» and the
  «SMS» submenu (owner; a permitted manager sees only «Xabarnomalar»).
- «Hisobotlar»: «Murojaatlar bo'yicha» (`/customer-results`), «Baholar bo'yicha» (`/reports/ratings`).
- «Shaxsiy» (operator, manager): own pay and results come after the work.

Phone bottom bar: `getMobileTabs` picks the role's main work pages (owner and manager: «Murojaatlar» → the overview, in
place of «Tahlil», 2026-12-26); it used to take the first
ungrouped items, so an operator had «Hisobim» and «Natijalarim» there and no lead page.
Rejected: ~~`customerWorkNavGroup`~~, one group for everything (2026-11-21 to 2026-12-23) — work,
ads, SMS settings and reports in one list, «operators do not know their work»; the section name
«Reklama va xabarlar».

Not in the menu: the call log (`/follow-ups/logs`, on the customer card), `/conversations` →
`/order-requests?channel=instagram`; an incoming call goes through «Qo'ng'iroq keldi».

## Work and control are different pages

(2026-12-26, owner: «tepada ikkita bir-biriga bog'liq bo'lmagan narsa bitta tabda». Mockup
`docs/mockups/2026-12-26-murojaatlar-tuzilish.html`, approved.) The tab row mixed a list filter (whose) with two other
screens (stages, team); on a phone those two were hidden inside the filter. Now, for owner and manager:
- **«Umumiy holat»** `/order-requests/overview` (`LeadOverviewPage`): the title is the answer (how many customers need one, the
  longest wait), then «Qaror kerak» (`leadDecisions`, pure): nobody took them → give to an operator; an employee offline for
  `AWAY_MINUTES` whose customers wait → give to someone else; late replies and overdue promised calls of people at work. Someone who
  works on time is NOT listed. Then «Kimda qancha» (`LeadTeamTable`) and today against yesterday at the same hour, taken
  from the report (`useLeadResultsReport`, period today), not from a second query. The menu name is not plain «Umumiy»:
  «Tsex» has one, and two equal names make the AI's page links ambiguous (`assistant-pages-sync.spec.ts`).
- **«Suhbatlar»** `/order-requests`: the list and the conversation. Tabs are only «kimniki». The operator has the
  group with two pages: «Suhbatlar» and «Bosqichlar» (2026-12-27).
- **«Bosqichlar»** `/order-requests/stages` (`LeadStagesPage`): the board; a card says how long the customer waits. The conversion
  percent left it: a result belongs to the report. Dragging is deliberately ABSENT — the stage moves when an outcome is written.
  Counts come from SQL (`lead-board.ts`); before, only the newest 300 leads were counted and a big company saw wrong numbers.
  An operator may open it (owner, 2026-12-27): «Meniki» = his own plus the new ones nobody took, «Hammasi» = the company.
Old `?mode=team|stages` links redirect.

**ONE number: «javob kerak»** (`inboxNeed`, `counts.todo`) = waiting + due, per scope. The menu badge, the tabs, both home pages
and the overview read it; the operator's badge = mine + unowned (unowned due calls included). Before, one operator saw 11 (menu),
7 (tab, all open), 3 and 33 (home) at the same time: 33 counted every open lead as a «callback». Tabs no longer show the number of
open leads. `OPEN_LEADS_SQL` groups by `inboxGroupSql`, so the team table cannot count a call twice when the customer has
also written.

### The operator's home
`OperatorHome` (mockup `docs/mockups/2026-12-27-operator-2-*.png`, owner 2026-12-27). Order: `DashboardHero` (greeting, the most
urgent job as the title, «Yangi buyurtma» and «Qo'ng'iroq keldi») → waiting customers (`OperatorTodo`, one button per row: he wrote
last → write, otherwise → call) → **«Murojaatlarim»** stage cards (`GET /order-requests/my-stages`, same SQL as «Bosqichlar» → «Meniki»;
a card opens `/order-requests/stages?stage=…`; «Yangi» is shared: nobody took them) → **«Buyurtmalarim»** (`OwnOrdersCard`,
`GET /orders/my-attention`: `ownOrderCounts` + `ownOrdersAttention`, one row per order with its worst reason; a card narrows the list
in place, so the number and the list cannot differ) → shared work, today's result, pay.
- **Rejected 2026-12-27:** the 2026-12-26 version without the hero and the number cards («they give an operator nothing to do») —
  the owner: a bare list. The numbers are now the operator's OWN, not the company's.
- An overdue order gets **«Yangi kun belgilash»** (`NewReadyDayDialog` → `promisedAt`, same hour; three nearest WORKING days). The
  first date stays in the report (`original_promised_at`). A bare «Qo'ng'iroq qilish» left the agreed day with no place to write it.
- `/orders?mine=true` — only the orders the asking person created (the server takes the person from the token).

### An empty tab says who has the leads
(2026-12-27, owner: an operator saw «Hammasi 0» while two leads were open.) A tab shows its number only when somebody needs an answer; the
line above the list says both numbers (need an answer, open in total). With an empty tab `LeadHoldersPanel` (`GET /order-requests/inbox/holders`,
`leadHolders`) lists AI, nobody, then up to five employees with the most leads. No open lead at all — the ordinary empty scene.

## One list: SCOPE is the tab, STATE is a heading

(2026-12-25, mockup approved by the owner: `docs/mockups/2026-12-25-mijoz-bilan-ishlash.html`, screens 1 and 2.
Before: two tab rows, six state tabs; the operator searched which tab had work, and on a phone the tabs took the screen.)
`request-inbox.ts`; `GET /order-requests/inbox?view=active|closed&scope=&channel=&q=&limit=`, counts `…/inbox/counts`.

- **`view=active` is every open lead in work order** (`INBOX_GROUPS`: waiting, due, working, ai, later); each row carries
  `inbox.group` and the page draws a heading when it changes. `inboxGroupSql` computes it from ready columns; it must equal
  `inboxViewWhere` — compared in `request-inbox.int.spec.ts` (`openIds` checks it in every scenario).
- **Filters sit under one button** (`InboxFilter`: channel, closed, owner, assign several): a bottom sheet on a phone, a popover
  on desktop. 
- Old links with `?view=waiting|due|…` still open the page: everything except `closed` means the open list.
- **Where the page opens** (2026-12-23, `inboxStart`, `counts.start`): on the work the menu number
  counts. Operator: own waiting, own due, then unowned waiting; owner/manager: «Hammasi». Applied once,
  only when the URL has no choice, then written to the URL so the list does not jump while working.
  On a desktop the first waiting (or due) conversation is opened at once and written to the URL; opening does not claim it.
  Before, the operator always landed on «Meniki» and saw «no one is waiting» under a menu number of 4.
- **Scope — whose** (`INBOX_SCOPES`): Meniki · Mas'ulsiz · Hammasi. The tabs stand on top of the LIST they filter, never beside the
  title: the page top is only title, description and buttons (owner, 2026-12-27). Without work the operator gets
  «Meniki», owner/manager «Hammasi»; the «Mas'ul» filter only in «Hammasi».
- **State — what to do** (`INBOX_VIEWS`, still used for counts, home page and old links: `waiting`, `due`, `later`, `ai`, `working`, `closed`).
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
- **Channel is a FILTER** (`INBOX_CHANNELS`: Telegram, Instagram, Qo'ng'iroq). Never a separate page.
- **Response deadline** — over = red, almost over = yellow; when exactly: «Response-speed alert» below.
- **Menu badge** is computed on the server by role (`inboxCounts.badge`): operator — own
  and unowned (waiting + due); owner/manager — the whole company.

Guards: `request-inbox.int.spec.ts` («doira va holat», views, channels, bot AI chat → lead →
request), `inbox-row-state.spec.ts`.

## Layout

(2026-12-25, same mockup.)
- **One conversation** (`ConversationPanel`, pure `buildConversation`): Instagram, Telegram, calls, attempts and internal notes in
  ONE timeline; every message shows its channel and who wrote it. Rejected: ~~`InstagramChatPanel`~~ and ~~`RequestTimelinePanel`~~
  behind channel tabs — what the customer said in one channel was invisible in the other, so the operator asked again.
- **Where the reply goes** — `replyChannel`: the channel the customer wrote from last, if it can be written to. It FREEZES once
  typing starts, so a message arriving elsewhere cannot redirect a ready reply. Instagram outside 24 hours is disabled with the reason.
- **One input row** (`ChatComposer`): «+», channel, text, send. AI draft, quick replies («/»), internal note, «AI'ga qaytarish»
  are under «+». When nothing can be written to, the row itself is an internal note and the reason stands above it.
- **Three buttons, no «Olish», no «Natijani yozish»**: «Buyurtma ochish», «Keyinroq» (callback or no answer), «Yopish» (declined,
  other matter, fake) — `CallDialog` with `intent`. Whoever replies, calls or records an outcome owns the lead (server). Opening a
  dialog does NOT claim it: with `intent` it does not mark a call, otherwise «Bekor qilish» left an owner behind.
- **Person column** (`RequestWhoFacts`): bonus, gift, debt, open order, phone (or a field to write it), then what they want,
  reminders, the rest («Qo'shimcha»). Data only in a single lead response (`GET /order-requests/:id` → `profile`), never in the list.
- **Phone: three full screens** — list, chat, person (`?id=`, `?person=1`); opening pushes history, so the phone's Back works; the
  bottom bar is hidden in chat. Below `xl` the person is behind the strip above the chat.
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
- **A strip above the conversation** (`WaitStrip`) appears when the response deadline is almost over (yellow) or has passed (red).

## Lead status and owner

Status (`lead-pipeline.ts`, `leadStage` = SQL `leadStageSql`): Yangi → AI gaplashyapti
(`bot_chat` or Instagram AI wrote) → Ishlanmoqda (`owner_id` or `first_contact_at`) → Keyinroq →
Yopilgan. The name is NOT tied to a channel («Qo'ng'iroqqa tayyor» removed). The hot/warm/cold
category was REMOVED (column and migration `1793500000000`): it changed no action — do not
bring it back. Owner: a reply, call or outcome takes an unowned lead
(first wins). A final outcome comes ONLY from a human; automatic is only "order opened"
and the CUSTOMER silent for the set number of days (`autoCloseStale`, see «Who went silent» in
[request-lifecycle.md](request-lifecycle.md)). If a number the AI found matches another
customer, `customer_match_check` → «Shu odammi?».

- **Assign** — `POST /order-requests/:id/assign` (`AssignRequestMenu`): an operator gives their
  own or unowned lead, owner/manager any; the receiver is an active operator/manager/owner and
  gets `order_request_assigned`.
- **Auto-assign** — `companies.lead_auto_assign` (default off; «Ish qoidalari → Murojaatlar →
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

(Rebuilt 2026-12-26, owner: «signallar qayerda berilishi ham noma'lum».) One rule for the colour on screen and for the messages:
`reply-deadline.ts` turns «waiting since» into two moments, and every list row, team line and board card carries them.
- **The deadline** is `timing_rules.lead_response_minutes` («Mijozga javob muddati», 0–240, 0 = off), default 15 since 2026-12-26.
  Before, the default was 0 and nobody had turned it on. The settings form saves every timing, so a stored 0 was only a
  copy of the old default: migration `LeadResponseDefaultOn1800300000000` removed it.
- **Only working hours count** (`replyTimes`): bot hours, days off and holidays; without hours 9:00–20:00. A customer who writes at
  night is due after the opening, not «10 hours late». Rejected: colouring by plain elapsed time — every morning opened red.
- **`warnAt`** (5 minutes before the end, `warnLead`) → `order_request_soon` to the person responsible (`forLead`); yellow.
  **`replyBy`** → `order_request_late` to the person responsible (2026-12-27; an owner or manager who holds the lead gets only the next one),
  and `order_request_slow` to owner and manager, opens the overview; red. It never rings before the operator was told.
  Own customer — at once; unowned ones go to every operator, so at most one message per quarter of an hour.
- **Once per wait** (`orderReqSoon:` / `orderReqSlow:` + lead + since): a customer who waits again in the middle of a talk signals again.
  One merged message per person per run; to owner and manager at most one per quarter of an hour, the rest go into the next one.
- **No signal when somebody is working on it** (`LEAD_SIGNALS_SQL`): tried to call, a call without a saved result, a reply after the
  promised time. A promised call has no «soon» (its reminder is the callback one), only «late». Older than 2 days → `owedReminders`.
- The owner turns the late message off for themselves in the personal notification settings («muammo» level) — no second switch.
- **In the browser** (`leadSignalOf`, `useRealtimeStream`): a message about a lead refreshes lists and counts at once, rings
  (`ringOnce`: one of several open windows) and stays 15 seconds with a button. A watcher's copy (`watch` in the stream) does not ring;
  neither does the conversation already open on screen. The tab title shows the count (`tabTitle`), also while the window is in the
  background. The sound is switched per device in the bell panel. A new lead message type goes into `lead-signal-rules.ts` (guard:
  `lead-signal-rules.spec.ts`).
- **The operator also hears** (2026-12-27): `order_request_taken` (someone else took, gave away or released their lead; many at once — only
  the first reaches the phone), `order_request_silent` (the customer went silent and the lead closed; quiet), `ai_lead_started` (AI began with a
  new customer; quiet, one row), `own_order_rating_low`, and every working morning `operator_day_start` (`OperatorDayService`: own waiting customers,
  today's calls, own orders; nothing to do — no message). Guard: `operator-signals.int.spec.ts`.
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
  language; owner and manager — name only). Switch: `customerBotSettings.staffName`, on by default, «Ish qoidalari →
  Murojaatlar». The database keeps the text WITHOUT the signature (AI memory and learning read it).
- Taking a lead from «Mas'ulsiz» (first reply or call) moves the operator to «Meniki» with the lead still open; a link with `?id=` opens «Hammasi».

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

## Speed in a large company (measured 2026-12-27)
Tried on a copy with 60 000 leads (3 000 open), 120 000 messages and 40 operators; every lead page answers under 0.6 s.
- **Postgres JIT is off for the app** (`database.config.ts`, guard `database.config.spec.ts`). The inbox SQL has many nested
  subqueries; past a cost limit Postgres compiled them first, which took 2–20 s per query and the pages never opened.
- A person's earlier lead is looked up by customer, chat or Instagram id: each needs its index (`LeadPersonIndexes1800500000000`).
  Without them `returnToPreviousOwner` read every lead of the company once a minute (11 s, now 0.02 s).
- A new condition on leads or messages: check it with that much data, not on the demo company.
