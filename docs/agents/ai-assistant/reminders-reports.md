# Reminders, reports that arrive by themselves, the «Eslatmalar» list

Applies to: `backend/src/modules/ai-assistant/actions/reminder-rules.ts`, `backend/src/modules/ai-assistant/actions/report-rules.ts`, `backend/src/modules/ai-assistant/actions/assistant-reminder.service.ts`, `backend/src/modules/ai-assistant/actions/assistant-report.service.ts`, `backend/src/modules/ai-assistant/actions/assistant-alerts.service.ts`, `backend/src/entities/assistant-reminder.entity.ts`, `frontend/src/modules/ai-assistant/alerts.ts`, `frontend/src/components/ai/AssistantAlertsList.tsx`, `frontend/src/components/ai/AssistantReminderDialog.tsx`
Guard specs: `backend/src/modules/ai-assistant/actions/reminder-rules.spec.ts`, `backend/src/modules/ai-assistant/actions/report-rules.spec.ts`, `backend/src/modules/ai-assistant/actions/assistant-reminder.int.spec.ts`, `frontend/src/modules/ai-assistant/alerts.spec.ts`
Last verified: 2026-12-24

The one-off reminder (`remind_me`), order and metric watches and the action cards:
[`actions-alerts.md`](actions-alerts.md).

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
- **`paid` target** (2026-12-25, «№ 12 to'lansa ayt»): money, not a status — `PAID_SQL` (a waived rest
  counts, a zero total does not). Works on a closed order with debt; washers and packagers are refused.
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
