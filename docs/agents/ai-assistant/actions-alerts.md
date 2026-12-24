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
- **Spoken phrases** (`actions/spoken-phrases.spec.ts`, 2026-12-25): real wordings per action plus questions
  that must NOT become an action. A new action adds its phrases there. Polite forms («tasdiqlang») are
  reduced to the plain verb in `foldText`, once for every action.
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
| `assign_driver` | owner, manager, operator | manager: `MANAGER_ORDERS`; the stage decides the service: pickup, delivery (once packed) or on-site washer |
| `reschedule_order` | owner, manager, operator | manager: `MANAGER_ORDERS`; time of the pickup, delivery or visit; see «Moving the time» |
| `change_order` | owner, manager, operator | manager: `MANAGER_ORDERS`; ready-by date or express/standard; see «Deadline, type and complaints» |
| `close_complaint` | owner, manager | manager: `MANAGER_CUSTOMERS`; `QualityComplaintsService.resolve` |
| `lead_outcome` | owner, manager, operator | manager: `MANAGER_CUSTOMERS`; `OrderRequestsService.outcome`; see «Call results» |
| `decide_request` | owner, manager, operator, cashier | money switch; who may decide WHICH request comes from the pending list itself; see «Deciding expenses and write-offs» |
| `mark_absent` | owner, manager | manager: `MANAGER_ATTENDANCE`; `AttendanceService.upsertManual` |
| `assign_lead` | owner, manager, operator | manager: `MANAGER_CUSTOMERS`; an operator gives only their own or a free request |
| `add_order_note` | owner, manager, operator | manager: `MANAGER_ORDERS`; via `updateOrderByAdmin` («Buyurtmani tuzatish» roles) |
| `remind_me` | every staff role | for oneself; for a colleague only the `message_staff` roles, checked again on execution |
| `message_staff` | owner, manager, operator, cashier | office roles only |
| `tell_office` | everyone but the owner | a problem goes to managers and the owner (a customer problem — to operators first); recipients are shown on the card |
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
- **Never through AI:** salary payout, refunds, day close, drawer transfers,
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

## Moving the time and assigning by stage (2026-12-24)

«№ 12 ni ertaga soat 15 ga ko'chir». Pure rules in `actions/schedule-rules.ts`, execution in
`AssistantScheduleActionsService` through the screen's services (`updateOrderByAdmin`,
`assignDeliveryDriver`, `assignOnSiteWasher`), so the journal and messages are the same.

- **No model:** the date comes from the employee's own words. A wrong date sends a driver to a closed
  door and nobody notices until then. The card shows the new AND the current time.
- **`legOf` decides the stage** from the order status, with the limits of those services; «yetkazish»
  or «olib kelish» in the text only confirms it. An order still in the workshop is refused with the
  reason. The stage is checked again on confirmation.
- **`readEither`** reads a message in both scripts and keeps the reading that understood MORE words.
  Taking the first that found a time turned «завтра в 15:00» into today 15:00.

## Deadline, type and complaints (2026-12-24)

«№ 12 muddatini 28-dekabrga sur», «№ 12 ni tezkor qil», «№ 5 shikoyatini yop: qayta yuvib berdik».
Rules in `actions/order-change-rules.ts`, execution in `AssistantChangeActionsService` through
`updateOrderByAdmin` and `QualityComplaintsService.resolve`. No model.

- Checked BEFORE `parseReschedule`: «muddatini ertaga ko'chir» is the ready-by date, not a delivery time.
- Only a day said → the company's ready-by hour (`OrderPromiseService.rules`). A ready order and an
  on-site order are refused with the reason.
- The card says what the screen does silently: a type change reprices catalog-price items, and a new
  deadline is NOT sent to the customer.
- A complaint is never closed with a guessed solution: not said → asked; «asossiz» needs a note.

## Absence and handing over a request (2026-12-25)

«Umid bugun kelmaydi, kasal», «Kamola murojaatini Jasurga ber». Rules in `actions/staff-day-rules.ts`,
names in `actions/people-in-text.ts`.

- Absence is refused when a check-in exists, at proposal AND confirmation: `upsertManual` would erase the
  arrival time. Today or yesterday only; the reason is asked, never guessed (it changes pay and reports).
- «Mijoz kelmadi» names no employee → an ordinary question, no card.
- Rejected: changing a customer's address from chat — the map pin stays at the old place and the driver
  follows the pin.

## Deciding expenses and write-offs (owner 2026-12-25: «roziman»)

«Bekzodning benzin chiqimini tasdiqla», «№ 12 kechishini rad et: mijoz pul beraman degan». A money action
(`MONEY_ACTION_TYPES`): the same owner switch, one card — one execution. Rules in
`actions/approval-rules.ts`, work in `AssistantApprovalActionsService`.

- **The right is the list.** `ExpensesService.listDecidable` returns only what THIS person may decide:
  company cash — whoever holds it (cash rule 2), pocket money — `EXPENSE_APPROVE`; write-offs — owner and
  cashier. The list is read again on confirmation, with the amount. `approvals_pending` counts from it too.
- The sentence only says WHICH request; amount and person come from the database. Another person named →
  nothing is chosen even if a single request is waiting.
- «Hammasini tasdiqla» is refused: one card per request. Rejecting needs a reason after a colon.
- The card states the effect: company cash counts as handed out; a rejected write-off is charged to the
  employee as a penalty.
- Checked in `baseKind` before money commands: «85 ming benzin chiqimini tasdiqla» used to read as a NEW
  expense.

## Call results (2026-12-25)

«Kamola javob bermadi», «ertaga soat 11 da qayta qo'ng'iroq qil dedi», «voz kechdi, qimmat ekan».
Rules in `actions/lead-outcome-rules.ts`, execution in `AssistantLeadActionsService`. No model: the result
goes into the operator's own numbers.

- The person is matched only among OPEN requests (`matchLeads`). A surname that does not match means
  ANOTHER person: on the database copy «Kamola Saidova» (already closed) was written to «Kamola Nazarova».
  Several matches → the last 4 digits are asked.
- «Qayta qo'ng'iroq» counts as a conversation, so the words must say so («dedi», «so'radi»). «Kamolaga
  ertaga qo'ng'iroq qo'y» stays a plan (`schedule_call`).
- The card names the attempt number; if a colleague logged one meanwhile, the card is refused, otherwise
  a click could close the request unexpectedly. One card, one execution (`AssistantActionUseService`).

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

## Role test of 2026-12-25 (59 real questions, eight roles)
Owner asked to widen the assistant for every role overnight. What real questions showed, and the fix:
- **«Mashinam buzildi», «mijoz uyida yo'q», «kela olmayman», «shampun tugadi»** got advice only; the office never knew.
  `parseOfficeReport` → card `tell_office` UNDER the normal answer (`officeCard`); the model is told about the card in
  advance. «Rahbarga ayt: …» is the card at once. A conditional («buzilsa nima qilaman») is a question, no card.
  Rejected: sending without the button; letting field staff write to any colleague.
- **Expense by a driver / washer** was refused although the screen lets every role write one. Now allowed; it is always
  their own money awaiting approval (`FIELD_ROLES`, the service rule is unchanged).
- **«Telefonini ber»** got the last four digits, because phones never go to the model. `AssistantContactService` answers from
  the database without the model (roles of `GET customers`); the assistant's turns are redacted before they return to
  the provider.
- **«Qachon tayyor bo'ladi?»** — `order_lookup` had no promised date and no pickup window at all; it now has both, with a
  «passed» mark.
- **Debt of a customer without closed debt** — unpaid sums of open orders instead of «not found».
- **An operator without `promotions_manage`** sees the promotions in force (what a customer may be told), never the results.
- **Suggestions** the role cannot do, or fake reports («topshirdim»), are dropped (`suggestionsFor`).
- «Umidga ayt … tugatsin» reaches Umid as «tugating» (`toYou`).
- Assigning without a name lists the names; an on-site order says that a washer, not a driver, is assigned.
