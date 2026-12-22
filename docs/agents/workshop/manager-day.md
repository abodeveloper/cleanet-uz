# The manager's day — «Tsex → Umumiy»

Applies to: `backend/src/modules/operations/workshop-order-state.ts`, `backend/src/modules/operations/workshop-overview.query.ts`, `backend/src/modules/operations/workshop-signals.ts`, `frontend/src/pages/WorkshopOverviewPage.tsx`, `frontend/src/pages/workshop/overview/**`, `frontend/src/modules/operations/workshop-day.ts`
Guard specs: `backend/src/modules/operations/workshop-order-state.spec.ts`, `backend/src/modules/operations/workshop-signals.spec.ts`, `frontend/src/modules/operations/workshop-day.spec.ts`, `frontend/src/modules/operations/workshop-attention.spec.ts`, `frontend/src/pages/workshop/overview/new-time.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («Umumiy» va signallar)
Last verified: 2026-12-23

Owner, 2026-12-22: phase 2 of the workshop plan. Mockup: `docs/mockups/2026-12-22-rahbar-kuni.html`.
Question answered: «Bugun nima ulgurmaydi va nima qilaman?». Top to bottom: the verdict, «Qaror kerak», «Keyingi kunlar»,
orders by day, «Bo‘limlar». This is the tab «Bugungi ish»; the tab «Tahlil» and «Keyingi kunlar» are in
[week-and-forecast.md](week-and-forecast.md).

## State of an order
- **One state per order**, decided on the server (`orderStateOf`): the verdict, the tabs and the badge all count the same
  rows. It is SEPARATE from the signal: `orderSignal` answers «partial» before it looks at the deadline, so an order with a
  part ready since yesterday may be overdue at the same time. The row title follows the state; the signal only decides
  that the order is listed. The menu badge = the rows of «Qaror kerak».
- **Day** (`orderDueOf`): business day of `effectiveDeadline`. Promised for today 12:00 and it is 14:00 → «overdue», not
  «today», so «Bugun N ta» + «muddati o‘tgan» = the count of the tab «Bugun va kechikkan».
- **«… gacha boshlansin»** comes only from items that WAIT for a job (`workshopStartsOf`), with the rule of
  [start-order.md](start-order.md): the hour only when it is exact, otherwise «bugun». An item already in work or drying
  is never told to start. «Shoshilinch» is a separate badge and does not change the state — otherwise an urgent order due
  next week would read «start today».
- **«Hozircha ulguradi»** is a promise, so it needs a known norm for every remaining job and no job running longer than
  usual (a job past its norm counts as 0 minutes left); otherwise «Ish ketyapti» or
  «Navbatda turibdi». `earliestReady` is a LOWER bound (remaining norms + drying, no queueing, unknown work = 0): it may
  say «will not make it», never «will make it». Its hour («Eng ertasi bilan …») is shown only when every norm is known:
  in a new company it read «ertaga 03:11 da tayyor bo‘ladi».
- «Ertangi N ta buyurtmani ham bugun boshlash kerak» counts later days too: a blanket that dries for two days starts today.

## «Yechim tanlash»
- **No new action.** Three existing ways in one window (`SolveDialog`): deliver the ready part (`?split=1` on the order
  page), a new ready-by date (`admin-details`), assign a worker (the same dialogs as on the line page).
- **Only what is possible** (`solveOptions`): split — some item is `isSplittable`; new date — not when the deadline is the
  agreed delivery time (moving `promised_at` would change nothing), the window says so; assign — an item waits for a job.
  Split and date need the office right on orders, assigning is the owner's. Nothing possible → the button opens the order.
- **New date**: the hour of the old deadline, from tomorrow the first day the work can make. The earliest time is shown but
  never filled in as the promise: it is a lower bound. Too early → a warning, not a ban. The first date stays in reports
  (`original_promised_at`, [../orders/type-urgency-deadline.md](../orders/type-urgency-deadline.md)).
- The customer is NOT messaged; the window says so and has a call button. Rejected: an automatic SMS — the new time is
  agreed by voice, a message before the talk would announce a delay nobody has confirmed.

## Orders list
- One row per place: «2 ta gilam tayyor, javonda A4» and «1 ta gilam qadoqlanmoqda» are two rows (`parts`). Before
  2026-12-22 there was a column per line with «Gilam 1/3» and one state — it did not say where the other two were.
- «Qismi tayyor» and «Ikki bo‘limda» filter INSIDE the chosen day and count inside it. Old links `?tab=due|partial|split`
  still open.
