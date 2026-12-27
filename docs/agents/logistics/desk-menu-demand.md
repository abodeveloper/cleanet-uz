# Dispatcher board: menu, problems, driver demand

Applies to: `backend/src/modules/operations/logistics-rules.ts`, `backend/src/modules/operations/logistics-attention*.ts`, `backend/src/modules/dispatch/dispatch-requests.service.ts`, `frontend/src/lib/role-access.ts`, `frontend/src/modules/operations/**`, `frontend/src/pages/operations/**`
Guard specs: `backend/src/modules/operations/logistics-rules.spec.ts`, `backend/src/modules/operations/logistics-attention-notify.spec.ts`, `frontend/src/lib/logistics-menu.spec.ts`
Last verified: 2026-11-30

The dispatcher board is «Operatsiyalar → Logistika → Haydovchilar». The map is in
[driver-tracking-map.md](driver-tracking-map.md); assignment rules in
[dispatch-assignment.md](dispatch-assignment.md).

## Logistics structure (2026-11-02, agreed with the owner — pages are built from it)
- JOB: in the pool → assigned → on the road → at the customer → done / failed.
- CARPET place (with the customer → in the vehicle → in the workshop) is SEPARATE from the job.
- DRIVER has five states: not working, free, busy, paused, at the workshop («Oxirgi buyurtmalar» is
  a mark; «safar» is internal only).
  In code: `driverPresence` and `deskStateLabel`.
- Who holds the job: pool (no minutes or km), route (time, map, order), the current job.
- The system SUGGESTS, a person DECIDES, nothing is blocked.

## Menu: «Sex» vs «Logistika» (2026-11-12, replaces the 2026-11-02 split)
The carpet is INSIDE the workshop vs BETWEEN the workshop and the customer. Before, intake, returned
and workshop handout stood in
«Logistika», so a workshop employee looked for their job in two menus.
- «Sex» (`workshopNavGroup`, `nav.operations`; by permission, not drawn when empty): Sexga qabul →
  Qaytgan buyurtmalar → Yuvish → Qadoqlash →
  Ombor → Sexdan berish.
- «Logistika» (`logisticsNavGroup`): Tayyor buyurtmalar → Haydovchilar → Xarita → Mashinalar.
- ONE map: the «Xaritada» section of «Mashinalar» was removed (`/vehicles?view=map` →
  `/operations/logistics/map`).
  `NavFlags.logisticsMap` gates it; the two new intake pages are under `NavFlags.logisticsPages` —
  web only.
- Each page is separate; nothing is crammed into «Haydovchilar». Guard: `lib/logistics-menu.spec.ts`
  (`frontend/src/lib/role-access.ts`).
- Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section J.

### Intake pages split by where the carpet CAME FROM, not by its fate
(A receiver can change the fate, and the order would jump between pages.)
- «Sexga qabul» — first-time arrivals (`intent=inbound`, `NEW_INTAKE_SQL`; tabs: Yangi olib kelindi,
  Mijoz kutilmoqda).
- «Qaytgan buyurtmalar» (`/returned-orders`, `ReturnedOrdersPage`, permission `canAccessIntake`) —
  everything that went to the customer and
  came back (`intent=came_back`: `rework` + `not_accepted`; tabs: Qayta yuvish, Mijoz olmadi;
  `ops-counts` → `returned`,
  `intake/count` → `cameBack`); the fate is decided HERE: wash queue, warehouse or «Tayyor
  buyurtmalar».
  `/intake?tab=returned|rework` redirects to the new page.

## Problems list on the board
- «Muammolar» has «Bajarilmadi» tiles on TOP (`FailedVisitTile`); the count is in the «Haydovchilar»
  item (red, `ops-counts`);
  there is NO «Bajarilmagan ishlar» page — `/failed-visits` redirects to the board.
- Vehicle problems (`vehicleStatus().attention`: no signal, tracker silent) are also in this list,
  at the end; «Ochish» opens the vehicle page.
- One order — one row (`deskAttention` → `onePerOrder`: a return request first, then the more
  serious). Before, one order made three cards from
  three checks.
- `return_request` rows: «Rad etish» / «Boshqaga berish» —
  [dispatch-assignment.md](dispatch-assignment.md).

## «Bajarilmadi» — customer not found
`POST /orders/:id/visit-failed`, `failPickupVisit`, `VISIT_FAILED_REASONS`,
`orders.visit_failed_at`.
- The office is told as a PROBLEM (`logistics_visit_failed`, `notifyVisitFailed`), not as the routine
  «voz kechdi» (2026-12-27): routine messages are off for the owner and manager, so in a company with
  no operator nobody learned that the customer was not found.
- Taken from the driver; lands on top of «Muammolar» (`FailedVisitTile`, `failedVisits` in the board
  response; result: a new time, an assignment
  or cancel).
- NOT written to the call queue — among ordinary rows it would be lost and not tied to the order (a
  rejected mistake of bot requests).
  It does not sit in the pool. NO pay is recorded (owner decision: if it were paid, false
  «Bajarilmadi» would multiply); the driver does not
  enter the system's "returned" list. If the customer names another time, that is not this — it is
  «Yangi vaqt».

## «Hali kelmagan» ≠ «kelmadi»
`isAwayFromWork`, `driverWorkStartMinute`, `DRIVER_ABSENT_AFTER_MINUTES` = 60 — the board and the
automatic reclaim share ONE rule. Work start comes
from the attendance schedule (a personal schedule wins); without attendance — from the dispatch
hour. Until an hour passes no
«ishda yo'q odamda buyurtma» problem appears; the row is grey «Hali kelmagan · ish 09:00
da» (`deskStateLabel`, web and mobile).
Before, at 07:30 the whole team was a red problem.

## «Nechta haydovchi kerak» (driver demand)
Pure `driverDemand`, `isPendingStop`, `stopCycleMinutes` in `operations/logistics-rules.ts`; board
response `demand`; web `DemandStrip`,
mobile `DemandCard`; text in ONE place — `logistics-board.ts` → `demandText`.
- Owner: demand should be known at ANY time (orders grow during the day); pay is mostly per order,
  so an extra driver is NOT a worry
  (quiet tone).
- Calculation: today's (late, timeless) stops still to be visited × one stop's time ÷ time left
  until dispatch `to`.
- A stop's time comes from the company HISTORY — the gap between a driver's two consecutive visits
  in one day (road + dwell), 30 days, median, ≥ 10 samples
  (else 30 and the screen says «taxminan»).
- State: `short` / `enough` / `surplus` / `idle` / `closed` (< 30 minutes left). It is a SIGNAL, not
  a plan — no capacity or traffic.
- Shortage → dispatchers get `logistics_driver_shortage` (a DECISION — no level; key = day + the
  short count: re-sent only when it grows; with nobody to
  call the `_none` text). The sentence «Haydovchi yetmayapti» is written only when the calculation
  is `short`.

## «Haydovchilarni chaqirish» (`POST /dispatch/call-drivers`, `callDrivers`)
`logistics_drivers_called` goes to active drivers who have not started the duty day and have NOT
left; the system does not choose whom to call — the
driver decides. Once per 15 minutes per company (key in `notification_reminders`).

## Logistics notification keys identify the EVENT
`logisticsAttentionClaimKey` (the key is not cleaned in the database): driver state — one per day;
an order — with its stage; «to'xtashdan qaytmadi» —
with the pause's start time. Before, the key was only `driverId` and «joy kelmayapti» went to each
driver once in their life.

## Who hears about a problem (`LogisticsAttentionNotifier`, 2026-12-27)
- Watchers: `operatorsAndAdmins`. The driver gets their OWN copy (`buildDriverOwnNotification`, key
  `…_mine`, no `watch` — cannot be switched off) for what they can solve: `driver_overdue`,
  `stuck_en_route`, `stuck_in_van`, `pause_overrun`. Not `signal_lost` (it may be the vehicle's
  tracker) and not `stuck_handover` (the workshop's job). A carpet left overnight is found right after
  midnight, so that copy is `quiet`.
- `LOGISTICS_NOTIFY_MAX` limits NEW messages per scan: already sent ones are dropped first
  (`unsent`), the rest wait for the next scan. Before, the list was cut first and the same 12 were
  taken every time — with 55 problems 33 were never announced.
- A delivery agreed for a later day is not `stuck_in_van` today; left overnight it is.
