# What a workshop worker starts first

Applies to: `backend/src/common/utils/item-start.util.ts`, `backend/src/common/utils/item-start.query.ts`, `backend/src/common/utils/workshop-starts.query.ts`, `backend/src/modules/notifications/workshop-start-reminder.ts`, `frontend/src/pages/dashboard/_components/WorkTodayCard.tsx`, `backend/src/modules/orders/workshop-today.service.ts`, `frontend/src/pages/workshop/line/StartGroups.tsx`
Guard specs: `backend/src/common/utils/item-start.util.spec.ts`, `backend/src/modules/notifications/workshop-start-reminder.spec.ts`, `frontend/src/pages/tasks/start-reason.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («navbat «qachongacha boshlash kerak» tartibida»)
Last verified: 2026-12-22

Owner, 2026-12-22: phase 1 of the workshop plan (later: the manager's day page, places, analytics with a forecast).
Who sees which queue: [wash-lines.md](wash-lines.md).

## The rule
Question answered: «Hozir nima qilaman?». Mockup: `docs/mockups/2026-12-22-tsex-vaqtida.html`.
- **One rule** (`itemStartOf` in `item-start.util.ts`): latest start = ready-by date − usual drying − usual work still left
  (`loadWorkshopPace`). Work minutes follow the company's saved hours (`subtractWorkMinutes`), drying runs at night.
- **Four groups, in this order:** `urgent` → `overdue` → `today` (latest start is today or gone) → `later` (no date goes last).
  Inside a group: nearest latest start, then express, rewash, oldest; items of one order stay side by side (`sortByStart`).
  Items still drying are not in the list: nothing can be started on them.
- **A clock time is shown only when it is trustworthy** (`exact`: hours saved AND norms known), rounded DOWN to half an
  hour; otherwise only the day is said. A start time already gone is never printed (`passed`).
- **Same numbers everywhere:** queue (`rankQueue`, response `groups` = the whole queue, not the page), extra works
  (`ItemWorksService`), home block (`GET /item-works/today`, `WorkshopTodayService`) and the messages all use
  `itemStartOf`. Home and messages share `loadWorkshopStarts`; the int spec compares the counts.
- Home block `WorkTodayCard` replaced only the queue and in-progress cards; results and earnings stay. A person with two
  jobs gets one total, the row says «Yuvish 4 ta, Dazmol 1 ta» and opens the most needed place at that group (`?group=`).
- The queue stays SHARED and nothing is locked: the order is advice, the worker may take any card.
- The list is not polled and does not refetch on focus; it refetches when workshop work changes (`OPS_QUERY_KEYS`). An
  item's place depends on a fixed start time, so cards move only when an item is taken, added or changes group.
- **Two messages at most a day, per person** (`workshop-start-reminder.ts`, scheduler `workshopStartReminders`): in the
  morning at `day_reminder_hour` with the count and the first item; later only for `today` items nobody started, 2 hours before the
  latest start, or at 15:00 when the hour is unknown. Not to people who are away, not on a day off, not when there is
  nothing to start. The key is claimed only when a message is really sent.
- Rejected: oldest first (a quilt that dries a day waited behind a carpet that dries 4 hours); nearest ready-by date
  only (same reason: it ignores drying); giving each item to a person automatically (people help each other, and a
  wrong guess stops the work); a message per item (noise).
