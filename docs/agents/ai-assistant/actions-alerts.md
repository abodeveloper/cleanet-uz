# AI actions, watches, reminders and the alerts list

Applies to: `backend/src/modules/ai-assistant/actions/**`, `backend/src/entities/assistant-watch.entity.ts`, `backend/src/entities/assistant-reminder.entity.ts`, `backend/src/entities/assistant-metric-watch.entity.ts`, `frontend/src/modules/ai-assistant/actions.ts`, `frontend/src/modules/ai-assistant/alerts.ts`, `frontend/src/modules/ai-assistant/alerts-api.ts`, `frontend/src/components/ai/AssistantActionCard.tsx`, `frontend/src/components/ai/AssistantAlertsList.tsx`
Guard specs: `backend/src/modules/ai-assistant/actions/assistant-action.spec.ts`, `backend/src/modules/ai-assistant/actions/assistant-watch.spec.ts`, `backend/src/modules/ai-assistant/actions/assistant-reminder.spec.ts`, `backend/src/modules/ai-assistant/actions/metric-watch-rules.spec.ts`, `frontend/src/modules/ai-assistant/actions.spec.ts`
Last verified: 2026-11-30

Why proposals + signed tokens and why explicit requests run WITHOUT the model:
[ADR 0005](../../decisions/0005-ai-assistant.md#ai-actions-are-proposals-executed-only-after-confirmation-explicit-requests-never-wait-for-the-model).
Which permission gates an action: [permissions-and-rules.md](../permissions-and-rules.md).

## Actions are PROPOSALS; execution only after CONFIRMATION (`actions/`)

On an action question (`isActionRequest`) the model proposes; the server validates (role, company
permission, order state) and returns a confirmation card with a SIGNED token. «Bajarish» →
`POST /ai/assistant/actions/confirm` → an ORDINARY service method (`OrdersService.setUrgent`,
`FollowUpsService.scheduleSalesCall`) — the same permission and journal as the screen.

- The token IS the proposal (no state in the database): `sub` (only that employee), `cid`, the
  parameters; secret `JWT_SECRET:ai-action`; TTL 15 minutes (`ACTION_TOKEN_TTL_SEC`); the role is
  RE-checked on execution.
- The model cannot invent ids: an order/customer comes only from a number in the question or data
  fetched for this answer (schema `enum`).
- `scheduleSalesCall` does NOT write to the call JOURNAL — nobody spoke, the entry would be false
  evidence. Since 2026-11-19 it opens a LEAD (`schedulePlannedCall`, source `outreach`); a person
  with an open lead gets no new one. An answer to an action request is not cached.
- Card text is ONE for web and mobile (`frontend/src/modules/ai-assistant/actions.ts`); the web
  card state is kept in thread history. The WAITING card stands out and a resolved one is quiet
  (when both were the same green, you could not tell which one awaits a click).
- **New action:** type and roles in `assistant-actions.ts` (`ASSISTANT_ACTION_TYPES`,
  `ASSISTANT_ACTION_ROLES`), validation `validate`, execution `confirm`, card text in four locales
  (`assistant.actions.*`).

### Action table (source: `ASSISTANT_ACTION_TYPES`)

Roles are the first sieve (`ASSISTANT_ACTION_ROLES`); a manager is additionally gated by
`ASSISTANT_MANAGER_GATE` in `assistant-action.service.ts`. Re-read the code, not this table, when
they differ.

| Action | Roles (first sieve) | Extra gate / note |
|---|---|---|
| `mark_urgent` | owner, manager, operator, cashier | real right = company setting `ORDER_MARK_URGENT`, checked at proposal AND execution; `clear: true` removes urgency |
| `schedule_call` | owner, manager, operator | manager: `MANAGER_CUSTOMERS`; ≤ 10 customers (`SCHEDULE_CALL_MAX`) |
| `watch_order` | every staff role (since 2026-12-24) | watch changes nothing; a field role watches only orders it can open (`roleSeesOrder`) |
| `assign_driver` | owner, manager, operator | manager: `MANAGER_ORDERS`; same as the screen's `PATCH /orders/:id/driver`; pickup driver |
| `add_order_note` | owner, manager, operator | manager: `MANAGER_ORDERS`; via `updateOrderByAdmin` («Buyurtmani tuzatish» roles) |
| `remind_me` | every staff role | for oneself; for a colleague only the `message_staff` roles, checked again on execution |
| `message_staff` | owner, manager, operator, cashier | office roles only |
| `watch_metric` | owner, manager | money metrics only for those who see money (`roleSeesMetric`) |
| `stop_metric_watch` | every staff role | name is historical; stops only the user's OWN items |
| `record_expense` | owner, manager, operator, cashier | money (below); `ExpensesService.create` |
| `receive_debt` | cashier only (rule 0) | money (below); `PaymentsService.repayDebt` |
| `send_pay_link` | owner, manager, operator, cashier | money (below); manager: `MANAGER_ORDERS`; Click checkout + bot |
| `create_order_draft` | owner, manager, operator | manager: `MANAGER_ORDERS` AND `MANAGER_CUSTOMERS`; the intake path `FollowUpsService.handleOperatorCall`, order WITHOUT items; see «Order actions» |
| `cancel_order` | owner, manager, operator | manager: `MANAGER_ORDER_CANCEL`; `OrdersService.cancelOrder` (same as the screen's `POST :id/cancel`); reason required, paid or closed orders refused before the card; see «Order actions» |

## Money actions (owner 2026-12-07: «Ha, qur»)

`MONEY_ACTION_TYPES` — `AssistantMoneyActionsService`, rules in `money-action-rules.ts`:

- **Off by default** — the owner turns them on in «Sozlamalar → AI yordamchi»
  (`companies.ai_money_actions`, migration `1796100000000`); checked at proposal AND execution.
- **No model.** Amount, method and category come from the employee's OWN words
  (`parseMoneyRequest`, `parseMoneyAmounts`); no amount or two amounts — no card, the reason is
  said. The model never drafts these types (filtered out of its list). Rejected: a model amount
  shown on the card — people press «Bajarish» without reading the number.
- **Only commands enter the action flow** (`isMoneyCommand`: an amount, or an order number for a
  link, and not a question). Money words in the action pattern sent «bu oy qancha xarajat bo'ldi?»
  past the tool loop and spoiled analytics answers.
- **The answer is a template, no model and no knowledge search** (`directAnswerText`): «check the
  card — nothing is written until you press». In a live test the writer model copied the card into a
  table, said «chiqim yozilmoqda» and added unrelated expense figures — on money that confusion is
  dangerous. It also took 10–17 s; now ~1 s and free. A refusal from the screen's service (e.g. the
  owner's own money must go through «Pul kiritish») becomes the reason, not a failed answer.
- **One card, one execution**: the token carries a `jti`; `assistant_action_uses` (PK = `jti`) is
  written BEFORE the service call; a second press hits the key («allaqachon bajarilgan» — only on a
  duplicate key, not on any insert error). A failed call deletes the mark so the card can be
  retried; a failure AFTER the service succeeded keeps it (2026-12-22: it used to delete it, so a
  second press could take the money twice). One place: `AssistantActionUseService`. `ref_id` keeps
  what was created.
- **Customer payment is not an expense** (2026-12-22): «№ 12 uchun 200 000 to'landi» is recognised
  as `order_payment` and refused with a pointer to the order page. It used to produce an EXPENSE
  card. Rejected for now: receiving an open order's payment through AI — a new money action needs
  the owner's decision.
- **Debt by number, phone or name** (2026-12-22): cashiers say «Kamola qarzidan 200 ming berdi». If
  several customers share the name, the only one who owes is taken; otherwise the assistant asks.
- Amounts understand Cyrillic Uzbek and spoken numbers («ellik ming», `spokenAmountsToDigits`);
  phone numbers, order numbers and counts («3 ta», «5 kg») are not amounts.
- **The screen's service does the work**, so cash rules hold unchanged: `ExpensesService.create`
  (rule 2 — a non-cashier's expense waits for «Pul berildi»), `PaymentsService.repayDebt`
  (cashier, not above the debt, oldest orders first), Click checkout + `CustomerPayLinkService.send`.
  Salary is refused (`ExpenseCategory.SALARY`); card/transfer debt payments go to the cashier screen.
- **Never through AI:** salary payout, refunds, day close, drawer transfers, waiver approval,
  voiding entries, pay settings.

## Direct commands: money and orders (2026-12-22)

`directCommandOf` (`direct-command.ts`) is the ONLY place that decides whether a message is a money,
create-order or cancel-order command; the chat (`directAnswerText`) and `propose` both use it.
Reminders, notes, staff messages, watches and urgency win over it («№ 12 izohiga yoz: 200 000
to'landi» is a note). Text is compared through `foldText` (Cyrillic, apostrophes).

- **Something missing → one question, not a refusal.** `ProposeOutcome.ask` (`ASK_IDS`, 4 languages);
  the next message continues the command because the previous answer is recognised by its exact text
  (`askIdOf`) — no server state, so it works in the web chat and in Telegram. Changing an ask text
  breaks only the dialogs open at that moment.
- «unga», «shu mijoz» — phone, name or order number from the last two exchanges only.

## Order actions (2026-12-22)

`AssistantOrderActionsService`, rules in `order-action-rules.ts`. Rejected: the model picks the
customer and service from lists (the 2026-12-15 version) — it saw only the 20 newest customers, real
phrases were not recognised, and the writer model answered «men buyurtma yaratmayman».

- **Create goes through `handleOperatorCall`, without items**, exactly like the screen: sizes are
  unknown at that point. `OrdersService.create` with a service and quantity ALWAYS failed for m²
  services («o'lcham kiritilishi shart») and left the open lead unclosed. The stated items go into
  the order note; address and time go into their own fields (see the dialog below).
- Customer: phone or name through `AssistantCustomerFinderService` — whole words only, an unmatched
  surname means another person; several → asks with the last 4 digits. Not in the database → the name
  is asked and a new customer is created together with the order (source `unknown`; promo SMS consent
  is NOT recorded — nobody asked).
- If the service fails after the order was saved, the saved order is returned — a retry must not
  open a second one.
- Cancel: without a reason the assistant asks for it (the command text itself used to be saved as the
  reason); `cancelCategoryOf` infers the category, shown on the card.

### Create-order dialog (owner 2026-12-22: «ai o'zi kerakli ma'lumotni so'rab yaratsin»)

Staff retell the customer's words («901112233 gilamlarini yuvdirmoqchi ekan»), often without a
command verb and without all the facts. `createOrderAt` recognises such phrases; `ASK_IDS` lists the
questions; the chain is rebuilt from chat history on every message (`directCommandOf`), nothing is
stored on the server.

- **Order of questions:** who (phone or name; a mistyped phone is quoted back) → the name, only if it
  is not on file → ONE question with everything still missing (items, address, pickup or visit time)
  → card. Rejected: one question per field — five turns for what staff say in one sentence.
- **Unknown never blocks.** «bilmayman» opens the order anyway and the card lists what was not given.
  «manzilini aytmadi» skips only the address (`unknownFields`). No name → the customer is saved under
  the phone with `nameUnknown`, like a missed call. Carpet sizes are never asked: they are measured at
  intake.
- **Who decides what.** The model only SPLITS the employee's words into name, items, address, time and
  note (`extract`); phone numbers are cut out first. Every piece must consist of the employee's own
  words (`grounded`), otherwise it is dropped; time is read by rules (`parseWindow`), the customer
  comes from the database. If the model fails or the limit is spent, `ruleDetails` does the split.
  Rejected: letting the model fill the order — an invented address sends a driver to the wrong house.
- Address: new customer → the customer card; existing customer with another address → this order only
  (`handleOperatorCall` rules). On-site visits take only an exact time; a day or a range goes into the
  note, no hour is made up. A past or non-existing date is asked again.
- **After the card** a plain sentence corrects it («vaqti ertaga 15:00») and a new card appears.
  Two cards must not open two orders: `openedWithin` refuses the older card, and a correction written
  after the press names the opened order. The comparison runs on the database clock because
  `created_at` has no time zone.
- The card warns when the customer already has an order waiting for pickup and when the stated name
  differs from the one on file.
- «bekor qil», «keyin ochamiz» as an answer stop the dialog (`stopped`) without calling the model. A
  question in the middle («necha pul bo'ladi?») does not lose the order: the next concrete detail
  continues it.

## Telegram staff bot (2026-12-22)

`TelegramAiChatService`: every call runs in `TenantContext` and only with a full subscription (the
HTTP interceptor and guard do not cover the bot — almost every action failed with «Korxona konteksti
topilmadi»). The full action text is in the message (a button cut at 40 characters could hide the
amount), buttons carry a nonce so an old message cannot run the new action, and the last six
exchanges are kept in the session for follow-up answers.

## Explicit requests run WITHOUT the model

- «shoshilinch» intent (`URGENT_INTENT`) plus an order number in the question → the card is built
  without waiting for the model's reply (Gemini quota 429 used to make the proposal vanish and the
  AI answer «taklif qila olmadim» with no reason).
- When no card appears the REASON goes into the prompt (`ProposeOutcome.rejected`: no permission,
  number not stated, not found, already urgent, closed) and the AI states exactly that.
- If the model fails and there is neither card nor reason: «Amalni hozir tayyorlab bo'lmadi» (the
  answer model must not fill the gap with a lie). If the writer model fails the card is not lost
  (`actionFallbackText` — template answer).

### One clear request skips the model completely (2026-12-22)

`proposeExplicit` runs before anything else: one request, no «?», no «va», no line break
(`isSingleRequest`). Card or reason comes from rules and the answer is the same template as for
money (`directAnswerText`); three model calls (plan, action, text) used to take seconds and die
with the quota. Anything unclear returns `null` and goes the usual way. Parsers live in
`actions/explicit-actions.ts`, spoken time in `actions/action-when.ts`:

- A date that was said is never dropped: «25-dekabr soat 10 da» used to become the nearest 10:00.
  An impossible or past date gives no card at all; a day without an hour means 09:00.
- «№ 9 izohiga yoz: …» is a note (only `#` was read, so it became a message to staff called
  «№ 9 izohi»).
- Cyrillic requests are parsed in Latin, but the note or message keeps the writer's script
  (`parseAnyScript` → `restoreScript`).
- A call: the customer is found in the database by name or phone (before — only among links of the
  same answer), the hour from the message (before — always 10:00).
- A named driver who is not found never turns into «the nearest driver».
- «Qarzdorlarni menga ayt» is a data question, not an action (`TELL_ME`).

## `watch_order` — order watch

(«#151 30 daqiqa shu holatda tursa xabar ber», «#151 holati o'zgarsa xabar ber»)

- Table `assistant_watches` (`AssistantWatchService`, migration `1792755000000`): on confirmation
  the order state is FROZEN; checked every minute; the watch closes ATOMICALLY
  (`resolved_at IS NULL` — two processes cannot send one message twice).
- `stays`: when time is up and the state is the same → notify; if it already moved → silent
  (`passed`). `changes`: on a state change, up to 7 days (`WATCH_CHANGES_DAYS`).
- Duration 5 minutes … 7 days (`WATCH_MIN_MINUTES`, `WATCH_MAX_MINUTES`); an out-of-range request is
  STATED on the card («1 daqiqa» → 5).
- Type and duration come from the employee's OWN words (`parseWatchRequest`); «o'tsa» is
  deliberately not «o'zgarsa» («30 daqiqa o'tsa ham…» is `stays`).
- Message `assistant_watch`, topic `assistant_watch`, ONLY to the requester and WITHOUT `watch` level
  — it is their own request, a personal setting must not mute it. One open watch of a kind per person per
  order (a new one → `replaced`).
- **Elapsed time is computed in the database:** `created_at` has no time zone; read in JS it came
  out 5 hours too many in Tashkent.

## Stage D — three more money-free actions (2026-11-14)

- `add_order_note` (owner, manager — `MANAGER_ORDERS` —, operator): the note is appended as a NEW
  line at the END of the order note (old text is kept, ≤ 2000) through `updateOrderByAdmin` — same
  journal. Not proposed for a closed order.
- `remind_me` (EVERY staff role, washer and driver too): «30 daqiqadan keyin / soat 15:00 da eslat».
  Time by `resolveReminderTime` (minutes or Tashkent hour; a past hour → tomorrow; 1 minute …
  `REMIND_MAX_DAYS`, otherwise the card states the REASON). The employee's OWN words win over the model's
  («ertaga»/«indinga» too — `dayOffset`): DeepSeek wrote «soat 18:00 da» as `minutes: 0` and the
  reminder was rejected. The prompt gets ready Tashkent text, not UTC ISO (`tashkentWhen` — «bugun 12:19»). «Bajarish» (`actions/confirm`) is open to EVERY staff role — the action role is checked in
  the service (it was 4 roles and a driver could not confirm a reminder). Table
  `assistant_reminders` (`AssistantReminderService`, migration `1793320000000`), every minute;
  claim and read in ONE `UPDATE … RETURNING` + `FOR UPDATE SKIP LOCKED` (in Postgres TypeORM returns
  `[rows, count]` — read as a plain array the message crashed with an empty `company_id`). Message
  `assistant_reminder`, owner only.
- `message_staff` (owner, manager, operator, cashier): an internal message to an ACTIVE employee
  (`assistant_staff_message`, «Operator Ali xabar yubordi»); the employee only from the prompt list
  (`enum`), re-checked on execution.
- All three are built from an explicit request WITHOUT the model (`parseReminderRequest`,
  `parseNoteRequest`, `parseStaffMessage` — the name from the list, only when exactly one matches):
  in a live test on 2026-11-15 the plan model returned 429 and the AI lied «eslatma o'rnata olmayman».
- Both new message types sit in topic `assistant_watch`. Guard: `assistant-reminder.spec.ts`.

## Repeating reminders, reminders for a colleague, «when it is ready» (2026-12-24)

Owner: «turli xil eslatmalarni qayta ishlab notification bera olishi kerak». Pure rules in
`actions/reminder-rules.ts`, no model: a model turning «har dushanba» into a one-off would go
unnoticed. Guards: `actions/reminder-rules.spec.ts`, `actions/assistant-reminder.int.spec.ts`.

- **Repeat** (`REMINDER_REPEATS`: every day, every working day, every week, every month). The row stays
  open; the claiming `UPDATE` moves `due_at` itself (`NEXT_DUE_SQL`), so two processes cannot send
  twice and a stopped server sends one message, not a pile. Monthly keeps the said date in
  `repeat_day` (31 → 28 February → 31 March). A working-day repeat is silent on days off
  (`isWorkingDate`). «Har 2 soatda» is refused with the reason, never set as a one-off.
- **No expiry.** Rejected: ending after 30 days like a metric watch — «har oyning 5-sida» would die
  after one message. It stops by the button in the message, the list, chat, or when the person (or
  the colleague who set it) is no longer active.
- **For a colleague** («Umidga ertaga 9 da eslat: …»): only when the name stands right before «eslat»;
  «Sardorga qo'ng'iroq qilishni eslat» is a reminder for oneself. `user_id` receives it,
  `created_by_id` set it. Both see it; only the author edits it, and it counts towards the author's
  `ALERTS_MAX_OPEN`. The receiver may delete it: otherwise a colleague's daily repeat could not be
  stopped by the person who gets it.
- **Postpone**: «eslatmani 1 soatga sur» (`proposeMove`: one open reminder, or one matched by a word of
  its text, otherwise it asks). For a repeating one the whole series moves, and the card says so.
  A delivered reminder has «1 soatdan keyin yana eslat» (`POST …/alerts/reminder/:id/snooze`).
- **`reaches` watch** («№ 12 tayyor bo'lganda ayt»): `REACH_STATUSES` lists what counts as reached,
  later stages included, because a company without a warehouse skips some. A cancelled order also
  notifies: the awaited stage will never come. Different stages of one order are separate watches.

## Reports that arrive by themselves (2026-12-24)

«har kuni soat 19 da bugungi tushumni yubor»: `assistant_reminders.report` holds a `REPORT_KINDS` key;
rules in `actions/report-rules.ts`, numbers in `AssistantReportService`. Same row, list, card, repeat,
postpone and stop button as a reminder.

- **Numbers are read at the moment of sending, without the model**, from the screen services.
  Rejected: letting the model write the message — a paid call per person per day and it may invent a
  number nobody checks. The list of kinds is closed; an unknown subject is refused with the list of
  what this person can get.
- **The role is checked twice:** at the proposal and at sending, with the CURRENT role from the
  database (`REPORT_ROLES`). Money in the day result goes to the owner only (`HEALTH_AREAS_BY_ROLE`).
- The proposal builds the report once: if it cannot exist (attendance is off) the reason is said
  instead of a card. At sending `ReportUnavailable` is silent.
- A plain question («bugungi tushumni ayt») is not a report: a repeat, or a time together with
  «yubor», is required. A condition («1 mln dan kam bo'lsa ayt») stays a metric watch.
- Messages are `assistant_report_*` templates in the four locales; sums come raw and are grouped in
  `render-notification.ts`.

## Own reminders and watches: view and delete (2026-11-15)

Two places: the «Eslatmalar» list (below) and the chat: tool `my_alerts` («qanday eslatmalarim bor?», every employee) and
the delete action (historical name `stop_metric_watch`, params `watches` + `reminders` +
`orderWatches`; own items only).

- What gets deleted comes from the words, WITHOUT the model (`ALERT_STOP_INTENT`, `proposeStop`):
  an order number → that watch; a metric name → that metric; «eslatma» → reminders only;
  «kuzatuv» → watches only. A request with a time («soat 10 da #12 ni bekor qilishni eslat») is a
  NEW reminder, not a delete.
- Removing urgency is `mark_urgent` + `clear: true` (`URGENT_CLEAR_INTENT`; only the server sets
  `clear`, the model's is dropped); execution is the screen's `setUrgent(isUrgent: false)`.
- Home-page summary income/earnings only for owner and cashier (same rule as `canAccessFinance`) —
  before, the AI told the manager the income. Raw sums from tool results («150000.00 so'm») are
  cleaned before they reach the model (`tidyMoney`).

## «Eslatmalar» list (ChatGPT «Tasks» pattern, agreed 2026-11-15)

- In the thread column of the AI panel a second tab «Eslatmalar (N)» (`AssistantHistoryPanel` →
  `AssistantAlertsList`, store `sideTab`): reminders, order watches and metric watches — what, next
  check, until when, delete in one click. API `GET /ai/assistant/alerts`,
  `DELETE /ai/assistant/alerts/:kind/:id` (`AssistantAlertsService`, own items only); pure text
  `modules/ai-assistant/alerts.ts` (`alertText`).
- **Add and edit a reminder in the list** (2026-12-24): `POST /ai/assistant/alerts/reminder`,
  `PATCH …/alerts/reminder/:id` (`checkReminder`: same limits as in chat; own and unsent only),
  dialog `AssistantReminderDialog`. It works without the model, so it does not use up questions.
  Watches are still created only in chat: their condition is said in words. The row says what it is
  about and opens it (`alertHref`: order or lead). Delete asks for confirmation, like a chat.
  «Allaqachon tugagan» is said only on a 404; a load error is not shown as an empty list.
- After execution a confirmation card has «Bekor qilish» (the result carries `alertId` →
  `actionUndoOf`, the card gets `undo`); a «har kuni» metric message has «Kuzatuvni to'xtatish»
  (`data.alertKind/alertId`, `AlertStopButton` in `NotificationBell.tsx`).
- At most `ALERTS_MAX_OPEN` (20) open per employee — a reason in the proposal, `assertCanAdd` on
  confirmation. A «har kuni» watch ending after 30 days sends `assistant_metric_ended` (it used to
  stop silently). Durations: reminder up to `REMIND_MAX_DAYS`, order watch 5 minutes … 7 days,
  metric watch once or 30 days.
- **Message text: the NEW state goes in the TITLE** (`assistant_watch_changed`: «Buyurtma #16: Sexga qabul kutmoqda», body «Avvalgi holati: … · Mijoz: …»; the old «#1 holati o'zgardi» hid the main
  fact — where it moved — in the body). A reminder's title is the text itself («Eslatma: …»). The
  same reminder is not set twice within 10 minutes.
- Dark mode: the notifications panel's unread row has a stronger background (`dark:bg-primary/[0.10]`).

## Stage E — METRIC watch (2026-11-14)

«bugungi tushum 1 mln dan kam bo'lsa ayt», «har kuni soat 18 da yangi buyurtmalar 20 tadan kam
bo'lsa ayt», «tushum kuzatuvini to'xtat». Actions `watch_metric` and `stop_metric_watch` (owner,
manager; income/expense only for one who sees the money area — `roleSeesMetric`, at proposal,
confirmation and every check).

- **WITHOUT the model:** metric, threshold, direction, hour and «har kuni» come from the employee's
  OWN words (`metric-watch-rules.ts` → `parseMetricWatch`; «1 mln», «500 ming», «1 000 000», «20
  ta»; the hour is not taken as a threshold). A model reading «1 mln» as 1 is the likeliest silent
  error, so these two types are never given to the model schema. An order number → `watch_order`.
- Only DAILY counts and sums (same source as `business_day_stats` — same number as «Tahlil»), no
  percentages. «Kam bo'lsa» is always true at day start, so it is checked at ONE hour (the stated
  one or 20:00; if past, from tomorrow); «oshsa» during the day, at the first crossing.
- Once or every day (30 days); one open watch per person per metric (`replaced`).
- Table `assistant_metric_watches` (`AssistantMetricWatchService`, migration `1793330000000`), every
  5 minutes, one `range()` per company; the day is marked ATOMICALLY (`last_day IS DISTINCT FROM`);
  if the number cannot be fetched the day is NOT marked (retry next tick); no verdict on a day off or
  holiday (`isWorkingDate`).
- Message `assistant_metric_watch`, only to the requester; key `assistant_metric_{below|above}_{money|count}`
  (the currency word is in the template); `data.metric` code is translated on screen.
  Guard: `actions/metric-watch-rules.spec.ts`.
