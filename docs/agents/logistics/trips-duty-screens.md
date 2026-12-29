# Driver trips, pauses, duty day and the driver screens

Applies to: `backend/src/modules/orders/driver-trip.service.ts`, `backend/src/modules/orders/trip-state.query.ts`, `backend/src/modules/orders/trip-rules.ts`, `backend/src/modules/dispatch/driver-duty.service.ts`, `backend/src/modules/driver-tracking/driver-duty.ts`, `frontend/src/modules/orders/utils/driver-now.ts`, `frontend/src/modules/orders/hooks/useDriverFlow.ts`, `frontend/src/pages/DriverPlanPage.tsx`, `frontend/src/pages/tasks/DriverNowView.tsx`, `frontend/src/pages/tasks/DriverWorkBar.tsx`, `frontend/src/pages/tasks/DriverDutyRow.tsx`, `frontend/src/pages/tasks/DriverTripBar.tsx`
Guard specs: `backend/src/modules/orders/trip-rules.spec.ts`, `frontend/src/modules/orders/utils/driver-now.spec.ts`
Last verified: 2026-11-30

Glossary: trip (safar) = one outing from the workshop; route (reys) is the day's stop plan
([route-plan.md](route-plan.md)). Driver texts never say «safar» («Yo'ldasiz», «keyingi reys»).

## Trip (`driver_trips` + `driver_trip_pauses`, `DriverTripService`)
Pure rules in `orders/trip-rules.ts`; state from ONE query, `trip-state.query.ts`; migration
`1793000000000`
(`1793000000000-DriverTrips`). Before, there was no trip concept: when the vehicle filled up and
returned to
the workshop, or the driver went for fuel, times were still computed "from now, in sequence" («hozirdan ketma-ket») and the
dispatcher got a false «yetib bormadi».
- A trip STARTS by itself — the first «Yo'ldaman» / «Yetkazishni boshlash» (`ensureStarted`, same
  transaction).
- It ENDS by itself when the vehicle is empty (`endIfVanEmpty` — after a handover and after the last
  delivery).
  A trip left open yesterday does NOT count as open today (`isTripOpenToday`).
- Before the trip it is a PLAN: «Bugungi reja», «Hozir chiqsangiz … tugatasiz».
- «Sexga qaytaman» (vehicle full): the rest go to the NEXT trip; calculation starts from the
  workshop, after the
  handover (`WORKSHOP_HANDOVER_MINUTES`); at the workshop «Mashinadagilarni topshirish» is ONE
  action
  (`completePickupAll`, each is a normal `completePickup`).
- The route end gets «sexga ~HH:MM» (`returnAt`).
- A carpet loaded at the workshop is NOT a trip — the driver is still in the workshop; the trip
  starts when they set
  off to the first stop. A driver actually on the road but with no record: the trip is RESTORED
  (`loadOrInferTripState`; `driver-duty.service.ts`) — otherwise «To'xtash» would never show for a
  driver who set off
  before the feature existed.
- Panel `DriverTripBar` (web `pages/tasks`, mobile `features/tasks`); shown in plan state too and
  says when the trip
  will start (when it was hidden the driver could not find the button).
- «Ishdan ketdim» and the vehicle «Topshirish» CLOSE the trip (`endTripForDay` →
  `closeOpenVehicleShift`) and it is
  not restored the same day — the «bugun boshqa ishlamaydi» state. No night shift, so a trip is per day.
  Vehicle side: [vehicles/assignment-handover.md](../vehicles/assignment-handover.md).

## «To'xtash» (pause)
- «Ta'mir» is chosen through «Mashina buzildi» → «O'zim tuzataman» since 2026-12-29
  ([vehicle-breakdown.md](vehicle-breakdown.md)), not in this dialog.
- Reason (fuel / lunch / repair / other) + estimated time (5–180, `trip-rules.ts`): the route shifts
  by the minutes
  left; the dispatcher shows no «yetib bormadi» or «signal yo'q» (`logisticsAttention` → `paused`).
- It ENDS ITSELF — forgetting «Davom etish» is normal (agreed with the owner): a work action
  («Yo'ldaman», «Mashinaga
  oldim», «Yetib keldim», handover, delivery — `endOpenPause`) or MOVEMENT (after the PLANNED time
  ends, at least 3
  minutes later, tracker/phone ≥ 3 m/s — `pauseMoveCheckFrom`, `settlePauseByMovement`, on read).
  Movement
  inside the plan is part of the pause (driving to a shop too).
- A pause is not tied to a trip: an empty driver can take it (`openForPause`); after it an empty
  trip closes
  (`closeEmptyTrip`, the screen returns to plan) and it works while returning to the workshop (the
  return continues after).
- Extending: the «Uzaytirish» DIALOG (time left, +10/15/30/60 and the new estimated departure time;
  `pause/extend`, total ≤ 360) — one button in the panel, not a row of buttons.
- After plan + 15 minutes (`PAUSE_OVERRUN_GRACE_MINUTES`, `pauseStatus`) silence ENDS: the
  dispatcher gets `pause_overrun`
  («Bekzod to'xtashdan qaytmadi — Yoqilg'i, 15 daqiqa edi, 40 daqiqa o'tdi», notification
  `logistics_pause_overrun`) and the normal «yetib bormadi» / «signal yo'q» return. Board: under the
  driver
  «To'xtashda: Yoqilg'i · 8 daqiqa qoldi / oshdi» (`openPausesForCompany`, `drivers[].pause`).

## Return to the workshop with a REASON
`TRIP_RETURN_REASONS` (vehicle full, work time over, other; `driver_trips.return_reason`). «nosoz»
is deliberately
absent: a broken vehicle cannot drive to the workshop; every fault goes through «Mashina buzildi»
([vehicle-breakdown.md](vehicle-breakdown.md)). The dialog
has icon cells like the pause. Driver panel «Sexga qaytyapsiz: Mashina to'ldi», board «Sexga qaytyapti: …»
(`returningTripsForCompany`, `drivers[].returning`). The reason is optional — old mobile apps do not
send it.

## «Mashina to'ldi» (`POST /orders/driver/route/van-full`, `users.driver_route.vanFull`, per day)
Capacity is unknown to the system, so the driver says it on the workshop card. What stays in the
workshop leaves the
route (`leftAtWorkshop`, cancel on top of «Hozir»); until the vehicle empties the system gives it no
new work of any
kind (`ctx.loadFull`); the flag drops by itself when it empties. A system-given and unloaded order
returns to the pool
through `releaseNotLoaded` ([dispatch-assignment.md](dispatch-assignment.md)); a dispatcher-given
one stays.

## Driver screens: «Hozir» and «Reja», NO type tabs (2026-10-30, agreed with the owner)
The old Pickup/Delivery tabs and their 10 stage tabs were removed: the driver thinks "what do I do
now", not "which stage" («qaysi bosqich?»).
- Menu: Bosh sahifa (day summary, SEPARATE, not mixed), «Hozir» (`/tasks`, `DriverNowView`) and
  «Reja» (`/tasks/plan`,
  `DriverPlanPage`, mobile tab `plan`: Bugun, Ertaga, Keyinroq, Vaqtsiz, Navbat, Xarita). History is
  «Natijalarim».
- Other drivers appear only as a COUNT (`otherDriversToday`); no customer or money data is given.
- Old `/tasks?phase=…&stage=…` links go to the new place through `legacyDriverTaskHref`
  (`driver-now.ts`, web and mobile).
- If the workshop is the first stop the items to take are open — «Qabul qildim» is on them. With
  carpets to hand over in
  the vehicle the route still shows the WORKSHOP stop («Sex — 1 ta topshirish, 2 ta olish»); the
  button is there
  ([route-plan.md](route-plan.md)). Guard: `driver-now.spec.ts`.
- Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section H.

## «Hozir» is ONE question: what do I do now (2026-11-12)
- The earlier variant «to'rt raqam + besh bosqichli chiziq + uch tab» («four numbers + a five-stage line + three tabs») was cancelled: on a phone «Yetib keldim» sat at 1286 px, off-screen.
- On top `DriverWorkBar`: duty day, road state and vehicle in ONE compact row; «Oxirgi buyurtmalar»,
  «Ishni tugatish»,
  «To'xtash», «Sexga qaytaman» and the vehicle sit behind «⋯» (opens a full panel + «Yig'ish»). The
  full panel opens
  ITSELF when an action is expected: duty not started, on a pause, returning to the workshop, a
  vehicle request, a
  carpet in the vehicle from last night.
- Below it `DriverRouteView view="work"`: the current job (or the route's first) with its primary
  button on the first
  screen, «Keyin — bugungi reys (N)», then «Bugun olib kelinadi». «Mashinamda» is a row that opens
  below, not a tab.
- Home STAYS (owner's demand) but does not repeat «Hozir»: the state sentence + «Ishga o'tish»,
  «Bajarildi» / «Qoldi»
  (`driverTodayKeys` — same source as «Hozir»), pay, and ONLY existing problems (unhanded money, a
  late delivery,
  a carpet in the vehicle from last night).
- «Reja → Navbat» has no deadline chips (`DriverTasksList hideUrgency`).

## Day stages — one sequence (`driverFlowStep`, `useDriverFlow`)
Loading → Route → On the road → To the workshop → Done (2026-10-30).
- The owner rejected the earlier layout: «reja ham, hozir ham chalkash» («both the plan and now are confusing»).
- A trip starts ONLY with «Yo'lga chiqish» (the route's first customer, `firstRouteStop`) or the
  card's «Yo'ldaman».
  When all carpets are taken the Route stage opens itself. With an empty vehicle: «Olmasdan chiqish»
  (`skip`,
  `loadDone`, with a warning); the rest go to the next trip.
- If «Yo'ldaman» is cancelled and nothing was done in the trip the trip closes
  (`closeIfNotDeparted`) and the driver
  returns to Route; an item written beforehand does not block cancelling, only «Mashinaga oldim»
  does.
- While returning to the workshop the current job is the handover.
- Code state: the web uses ONLY the hook `useDriverFlow` (`DriverTaskCard.tsx`). The web stage bar
  `frontend/src/pages/tasks/DriverFlowBar.tsx` has no importer (dead code, the bar was removed from
  the screen); the
  mobile app has its own `DriverFlowBar` (`mobile/src/features/tasks/DriverFlowBar.tsx`, frozen).
  There is no
  «Keyingi manzillar» tab. Do not describe a web stage bar.

## Duty day («Ishni boshlash»)
- ONE driver button — `DriverDutyRow` (web; first row of «Bugungi ishim», web and mobile).
  Attendance is a REPORT to the
  owner; starting work is a SIGNAL to the system — one action for the driver.
- With attendance on the button asks for a face (`AttendanceCheckScreen`); if the face or location
  fails —
  «Belgilamasdan boshlash»: work does NOT stop and the owner sees «Belgilamasdan ishlagan». Location
  check is removed
  from settings for a driver who leaves from home (`locationFreeRoles` or per employee). Attendance
  rules:
  see the attendance docs (face/place).
- Where work started (`driver_duty_days.start_lat/lng`, or the attendance place) is the start of the
  route calculation
  (`startPoint`); the driver is not assumed to be «sexdasiz».
- DUTY DAY — the system gives work ONLY to it (`driver_duty_days`, migration `1793040000000`;
  functions in
  `driver-tracking/driver-duty.ts`; `GET /dispatch/duty/me`, `POST …/duty/start|end`; Tookan/Onfleet
  «On duty»).
  Automatic dispatch and the suggestion check `isOnDuty`: duty started, came to attendance, or has a
  carpet in hand.
  Taking a vehicle or any action is an assumption: the board shows «ishda» but the system gives
  nothing
  (`not_started` — «Ishni boshlamagan»).
- With attendance on, «Ishga keldim» opens the duty day BY ITSELF and «Ishdan ketdim» closes it (no
  two buttons);
  on web the button leads to attendance, on mobile (no check-in screen yet) it is a plain button.
  «Ishni tugatish» =
  the effect of «Ishdan ketdim»: the trip and vehicle assignment close.
- A person who is working must NOT look «not started» (in production a driver on a trip showed «Ish kuningiz hali boshlanmagan» next to «Safarda · 20:38 dan beri»). The driver's OWN work action opens the duty
  day: setting off
  (`DriverTripService.ensureStarted` → `'trip'`), taking a vehicle themselves or their request being
  approved
  (`'vehicle'`). A vehicle assigned by the owner or left from last night does NOT open it. With no
  record but on a trip,
  `myDuty` restores the duty day from the trip start (`loadOrInferTripState`).
- Screen key `['orders','driver-duty']` under orders — the row refreshes at once after a work
  action.
- Duty hours, the 04:00 day change and when the screen allows work outside hours:
  [dispatch-assignment.md](dispatch-assignment.md).
