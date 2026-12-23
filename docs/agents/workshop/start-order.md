# What a workshop worker starts first

Applies to: `backend/src/common/utils/item-start.util.ts`, `backend/src/common/utils/item-start.query.ts`, `backend/src/common/utils/workshop-starts.query.ts`, `backend/src/modules/notifications/workshop-start-reminder.ts`, `backend/src/modules/operations/workshop-about.ts`, `frontend/src/pages/workshop/line/AboutPage.tsx`, `frontend/src/pages/dashboard/_components/WorkTodayCard.tsx`, `backend/src/modules/orders/workshop-today.service.ts`, `frontend/src/pages/workshop/line/StartGroups.tsx`, `frontend/src/pages/dashboard/WorkshopWorkerDashboard.tsx`, `backend/src/modules/operations/workshop-mine.ts`
Guard specs: `backend/src/common/utils/item-start.util.spec.ts`, `backend/src/modules/notifications/workshop-start-reminder.spec.ts`, `frontend/src/pages/tasks/start-reason.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («navbat «qachongacha boshlash kerak» tartibida», «xodim bosh sahifasi: …»), `frontend/src/pages/dashboard/_components/worker-home.spec.ts`
Last verified: 2026-12-23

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
- Home block `WorkTodayCard`: total to start today, the four groups, the first item and what is in the person's hands. A
  person with two jobs gets one total. The button opens the queue where that item is first; it does not start the work.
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

## The worker's home page
Owner, 2026-12-22: «bo‘limning ko‘rsatkichlari ularga ko‘rsatilmayabdi». Mockup: `docs/mockups/2026-12-22-xodim-A.png`.
- **One page for every workshop job** (`WorkshopWorkerDashboard`; ~~`WasherDashboard`~~, ~~`PackagerDashboard`~~ and
  ~~`WorksDashboard`~~ are gone on web), top to bottom: own work (`WorkTodayCard`), own lines (`MyLineCards`), orders
  with the nearest date (`MyOrdersCard`), who does what (`TeamNowCard`), own result (`MyResultCard`). Intake, warehouse
  and dispatch cards appear only with that permission.
- Source: `GET /operations/workshop/mine` (`myWorkshop`), washer and packager only. Line numbers come from
  `workshopView`, the same call as the manager's board; «sizniki» marks come from `workshopStartsOf(…).forWorker`, the
  same call as the queue. Never count them a second way.
- **Lines:** only those where the person has a job or an item in hand; two lines are two cards, never one sum (4
  carpets and 4 pillows are different work). A blue frame marks the steps that are the person's own.
- **Orders:** only orders with an item in those lines, but ALL items of the order are shown, also from other lines, so
  it is clear what the order waits for. More than 4 items: same kind and step are grouped with a count.
- **Not sent to a worker, not just hidden:** prices, the customer's phone, colleagues' phones, how long a colleague
  has had an item, who is to blame for a delay. `myWorkshop` picks fields by hand; never return the board's response.
- «In hand» = an approved team row, the same condition as the menu and the «Qo‘limda» page (`IN_HAND_SQL`). «Who does
  what» uses the manager's `holdersOf`, which also covers old items without a team row. Do not merge the two in one place
  only: the home card would then say 2 and the page it opens 0.
- Rejected: two tabs (B: the line's state stayed one tap away and nobody would open it); a path with the person's place
  on it (C: unreadable with two lines or an extra work).

## «Bo'lim haqida»: what a worker must know about their section

Owner, 2026-12-23: does a person attached to a section know what is washed there and what
they earn for it? The queue shows only today's items; the whole path was visible only on
the owner's passport page.

- Page: `AboutPage` at `/workshop/line/:lineId/about` (`ABOUT_STEP`), opened from the line
  card on the home page and from the line page header. Worker only; the office uses the passport.
- Source: `GET /operations/workshop/mine/:lineId/about` (`workshopAbout`), washer and packager
  only. Kinds with sizes and types, the path with own steps in a blue frame, usual times
  (`WorkshopPace`, drying from the catalogue), places, colleagues and their jobs. No price, pay
  or phone. Who does what comes from the same rules as the queues (`workerStepsIn`, `workDoers`).
- Rejected: opening `WashLinesController` to workers — its response also carries settings and
  the staff of other sections.
- A job card shows the pay for that item (`ItemPayRow`, `itemPayOf`): rate × measure × own
  share, the same formula as the account. Hidden when work rates are off, when the rate is
  not set («0 so'm» reads as a penalty), on a colleague's item and in history (the rate there
  is frozen). An extra work brings its rate with the item (`unitPay`), because a fallback
  worker is paid for it without a personal grant.
