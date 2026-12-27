# Notification topics and personal watch levels

Applies to: `backend/src/modules/notifications/notification-topics.ts`, `backend/src/modules/notifications/notification-levels.ts`, `backend/src/modules/notifications/notifications.service.ts`, `backend/src/modules/notifications/notification-settings.service.ts`, `backend/src/modules/notifications/notification-router.service.ts`, `frontend/src/modules/notifications/**`, `frontend/src/components/notifications/**`, `mobile/app/settings/my-notifications.tsx`
Guard specs: `backend/src/modules/notifications/operator-tab.spec.ts`, `backend/src/modules/order-requests/operator-signals.int.spec.ts`, `backend/src/modules/notifications/notification-topics-coverage.spec.ts`, `backend/src/modules/notifications/notification-levels.spec.ts`, `frontend/src/modules/notifications/watch-levels.spec.ts`
Last verified: 2026-11-30

Read before adding a notification type, topic, or watch level. Text of the message:
[message-copy-and-journey.md](message-copy-and-journey.md). Delivery:
[activity-log-and-outbox.md](activity-log-and-outbox.md).

## Topic completeness

Every notification that can be sent MUST belong to a **topic** on the
«Sozlamalar → Bildirishnomalar» page (`notification-topics.ts`).

A type without a topic is dead in two places: the company cannot switch it off, and
`maybeSendStaffTelegram` does **not send it to Telegram at all** (it exits at once when
`topicForType` returns null; `notification-settings.service.ts` holds the setting side).

**Adding a notification — do all three:**
1. Add `type → topic` to `TOPIC_BY_TYPE` (create a new topic if none fits).
2. Add a description to the topic's `examples` list. **`id` is mandatory** — the
   translation binds to it (`notificationSettings.examples.<id>`).
3. Write it in **all four locales** (`i18n/locales/*`): `notificationSettings.topics.<key>`
   for a new topic, `notificationSettings.examples.<id>.{text,who,when}` per example.
   Icon: `TYPE_ICON` in `frontend/src/modules/notifications/notification-icons.ts`;
   emoji: `notification-emoji.ts`.

`t()` takes no `defaultValue` here (the project's own i18n, `i18n/useTranslation.ts`, returns the key itself when a translation is missing, so `t(key, { defaultValue })` gives no fallback and the raw key shows on screen;
«notificationSettings.topics.quality» once showed on screen) — see the `cleanet-copy`
skill (`.claude/skills/cleanet-copy/SKILL.md`).

Guard: `notification-topics-coverage.spec.ts` checks (a) every `type: event.activityType`
branch in the router, every literal `type: '...'` and every customer-bound `customer_*`
topic is in the map; (b) every example has an `id`; (c) **all four locale files** carry the
topic name and the example translation.

## Personal setting: the WATCHER copy

Why this layer exists: [ADR 0008 A](../../decisions/0008-leads-notifications.md#a-watcher-copy-is-a-personal-setting).
Each employee tunes only the WATCHER copy of a message (the copy sent because they
oversee, not because it is their task).

**Single source:** `notifications/notification-levels.ts` (`WATCH_LEVEL_BY_TYPE`, role
defaults `ROLE_DEFAULTS`). Storage: `users.notification_prefs` (JSONB, `select: false`) —
only levels that DIFFER from the default; empty = role default (an improved default
updates untouched people automatically). Mirrors: `frontend/src/modules/notifications/watch-levels.ts`.

| Level | Examples | Owner | Manager | Operator / cashier |
|---|---|---|---|---|
| (NOT in the list) — decision needed | waiver request, money handed over, cash difference, complaint, security | always | always | always |
| `problem` | item not arrived / lost, returned, express stalled, ready-by date passed | on | on | on |
| `workshop` | arrived at workshop, washed, packaged, put in warehouse | off | on | on |
| `routine` | driver picked up, delivered, payment, order closed, reminders | off | off | on |

Table matches `ROLE_DEFAULTS` (owner: `problem` on, `workshop`/`routine` off; manager:
`problem` + `workshop` on; every other role: all on).

- **`RoutedNotification.watch`** = "this copy goes to a watcher" («bu nusxa kuzatuvchiga»). Router:
  `addWatchers(result, ids, base, doers?)`; scheduler: `watch: true`. The filter lives in
  ONE place: `NotificationsService.deliver` → `personalChannels`. A copy without the mark
  (the doer) and a type without a level are NEVER filtered — switching off the message
  about your own task would stop the work.
- **One person can be watcher and doer** (manager does intake personally; owner decides a
  loss). That is the `doers` parameter of `addWatchers`: a doer in the list is NOT marked.
- **One choice on screen, not two switches:** «O'chiq / Faqat ilovada / Telefonga ham»
  (phone = push + Telegram). "In-app off, phone on" is meaningless — the server also
  switches it off (`sanitizeWatchPreferences`, phone ⊂ in-app).
- The company setting stays a CEILING: a topic the company turned off is not re-enabled by
  a personal setting. (UNVERIFIED: exact order of the ceiling check — only the `deliver`
  flow was read.)
- Shown only to watcher roles (`canTuneWatchNotifications`: owner, manager, operator,
  cashier). UI: «Sozlamalar → Bildirishnomalarim» (`?tab=my-notifications`,
  `MyNotificationsTab`). The menu label is SHORT on purpose — the full «Mening
  bildirishnomalarim» is cut off in the narrow column, so it appears only as the page
  title. Mobile: `app/settings/my-notifications.tsx` — editable there too (the phone rings
  there). Shared pure logic: `modules/notifications/watch-levels.ts`.

**Adding a notification:** write the copy for the operator/owner list with `addWatchers`
and add the type to `WATCH_LEVEL_BY_TYPE`. If it needs the owner's DECISION, do NOT put it
in the list (it always arrives). Guards: `notification-levels.spec.ts` (checks from source
text that every router branch with a watcher list uses `addWatchers`),
`watch-levels.spec.ts`.

## The operator's bell: «Menga tegishli» / «Umumiy»

(2026-12-27, owner: «operatorlar bilib turishi kerakku o'zlarini ishlariga tegishli qismni». An operator had 50 unread
messages, all about logistics and the workshop, none about their own customers.)
- Rule: `sharedForOperator` (`operator-tab.ts`), written once at delivery into `notifications.shared`. Mine = the operator does the
  work, or a `problem` in an order THEY opened. Shared = every other watcher copy. An order opened by the owner or the bot belongs to no
  operator, so its problem stays «mine» for all of them.
- `shared` is true only for operators, so `unreadCount` needs no role: the bell counts «mine». Other roles keep «Hammasi / O'qilmagan».
- A shared message is `quiet` in the stream: no toast, no sound. The phone follows the personal watch levels as before.
- **`repeatKey`** — a lasting state (`driver_shortage`, `promise_overdue`, `ai_lead_started`) updates ONE row instead of adding rows and
  does not go to the phone again; `data.times` counts today's repeats. Only for operators unless `repeatFor: 'all'`: the owner's
  messages did not change.
- **`quiet`** on the routed message — bell only: no toast, push or Telegram.
- Rejected: hiding logistics messages from operators (in many companies they dispatch).

A new signal, summary or overview for owner and manager: ask who DOES the work and whether they know.

## Checklist for a new notification

- [ ] Type is in `TOPIC_BY_TYPE`; the topic's `examples` entry has an `id`.
- [ ] `notificationSettings.topics.<key>` and `notificationSettings.examples.<id>.{text,who,when}`
  exist in `uz-latn`, `uz-cyrl`, `ru`, `en`.
- [ ] Icon in `TYPE_ICON`, emoji in `notification-emoji.ts`.
- [ ] Watcher copy written with `addWatchers`; type added to `WATCH_LEVEL_BY_TYPE` unless it
  needs the owner's decision.
- [ ] Message key added per [message-copy-and-journey.md](message-copy-and-journey.md).
- [ ] `npx jest src/modules/notifications` (backend) and `npx vitest run src/modules/notifications`
  (frontend) are green.

## Common mistakes

- Sending a staff Telegram for a type that has no topic: it is silently dropped.
- Writing a doer's own-task message through `addWatchers`: the doer would then be filtered by
  the personal setting. Doers are never marked `watch`.
- Giving the owner a "decision needed" message a level: it must always arrive, so it stays out
  of `WATCH_LEVEL_BY_TYPE`.

## Logistics problems go up step by step
Not to every watcher at once: the responsible person first, then the office, then the owner —
[../logistics/desk-menu-demand.md](../logistics/desk-menu-demand.md) («Who hears about a problem»).
