# Driver route plan (estimate, order, one-day route)

Applies to: `backend/src/modules/orders/driver-route.service.ts`, `backend/src/modules/orders/order-stop-route.service.ts`, `backend/src/modules/orders/same-spot.ts`, `backend/src/modules/orders/trip-rules.ts`, `backend/src/modules/driver-tracking/routing-rules.ts`, `frontend/src/modules/orders/utils/driver-route-plan.ts`, `frontend/src/modules/orders/utils/route-day.ts`, `frontend/src/modules/orders/utils/same-spot.ts`, `frontend/src/pages/tasks/DriverRouteView.tsx`, `frontend/src/pages/tasks/RoutePlanHeader.tsx`, `frontend/src/pages/tasks/DriverStopCompact.tsx`, `frontend/src/pages/tasks/WorkshopStopCard.tsx`
Guard specs: `backend/src/modules/orders/best-route.spec.ts`, `backend/src/modules/driver-tracking/routing-rules.spec.ts`, `backend/src/modules/dispatch/order-dispatch.int.spec.ts`, `frontend/src/modules/orders/utils/route-day.spec.ts`
Last verified: 2026-11-30

The route (glossary: route = the day's stop plan, `driver_route`) is one list of today's stops for
a driver. Trips, pauses and the driver screens are in
[trips-duty-screens.md](trips-duty-screens.md);
who gets which order is in [dispatch-assignment.md](dispatch-assignment.md).

## Hybrid route rule (2026-11-12, agreed with the owner)
- The backbone is DELIVERIES (address and time are firm). A pickup enters the route only with an
  EXACT
  pin; a pickup with an APPROXIMATE pin (`search`/`map`) or NO pin is NOT in the route:
  `DriverRouteService.todayStops` → `loose`; the response carries the `loose` keys and the screen
  shows «Bugun olib kelinadi» under the route (no time, no number, «qo'ng'iroq qilib boring»).
  Reason: in carpet washing the pickup pin is often the operator's guess; «~19:35 yetib borasiz» and
  «Optimal tartib» on it were false. Pin sources:
  [pin-source-and-service-area.md](pin-source-and-service-area.md).
- Stage, «qolgan manzil» and «Yo'lga chiqish» come from route + `loose` (`driverTodayKeys`).
- Dispatch: a pickup with an approximate pin is given by WORKLOAD, not by road (`pickLooseDriver`;
  `approxPin` in
  the suggestion); no pin stays `no_location`.
- «Yo'l-yo'lakay» (on the way) adding currently means only a same-spot visit (an exact-pin pickup
  comes after
  deliveries).
- The order choice is REMOVED: the route is always "delivery first" («avval yetkazish»; `DEFAULT_DRIVER_ROUTE_MODE` =
  `'delivery_first'` in `trip-rules.ts`). `loadPref` ignores any saved value;
  `PUT /orders/driver/route/mode`
  (`setMode`) stays for old mobile apps and is a no-op (the choice is ignored). The «Optimal tartib»
  button is hidden (`RoutePlanHeader hideOptimize`); «Tavsiyani qo'llash» remains. Code comments in
  `driver-route.service.ts` and `entities/user.entity.ts` about a saved `users.driver_route` choice
  are outdated.
- The removed choice was `DriverRouteMode`: «avval yetkazish» (delivery first, the DEFAULT, since deliveries usually go in the morning), mixed, and «avval olib kelish» (pickup first); it was remembered in `users.driver_route`.
- `betterMode` (as it is now): `OrderStopRouteService` still computes `summary.betterMode` /
  `otherModeGain`
  (only when `leg === 'mixed'`) and `driver-route-plan.ts` still draws a «mode» fact («Aralash
  tartibda 1 ta mijozga kamroq kechikasiz») with «O'tish» to the other mode («Aralash» / «Avval yetkazish») that calls
  `onSwitchMode` → `setDriverRouteMode` → the no-op above. Known inconsistency; do not build on it
  and do
  not delete it without an owner decision (2026-11-30: docs follow the code).
- Guard: `dispatch/order-dispatch.int.spec.ts` («gibrid reys»).

## The route is ONE list (web `DriverRouteView view=current|next|plan`, mobile `DriverRouteMixedList`)
- Server `DriverRouteService` (`GET|PUT /orders/driver/route`, `PUT …/route/mode`,
  `POST …/route/optimize`,
  `POST …/route/plan`): today's stops of both kinds (`pickupRouteStops` / `deliveryRouteStops`; the
  active
  customer is excluded — the route starts where they finish), key `phase:orderId`; the order is kept
  only
  for THAT day (`day`). Migration `1793010000000-DriverRoute`.
- Optimization `planGroupedRoute` (`routing-rules.ts`, pure): each group runs `planTimedRoute`; the
  next
  starts from the previous group's LAST stop and time. Each stop has its OWN dwell time
  (`serviceMin`
  array; pickup measures longer) — the fact says «yetkazishda ~8, olib kelishda ~12 daqiqa»
  (`stopMinutesByLeg`).
- The «Tartib va vaqt qanday hisoblanadi?» note has its own items in the route
  (`routeHowItems(…, mixed)`:
  route order, going to another customer, each kind's dwell, no dragging).
- Guard: `routing-rules.spec.ts` («guruhli reys»).

## Estimate on the driver screen (`OrderStopRouteService.estimate`)
- `POST /orders/driver/{pickup|delivery}-stops/plan`: the client sends the order AS SHOWN (an
  unsaved drag
  must also compute right); the calculation is the same `simulateRoute` as «Optimal tartib».
- Each card: BIG number (①②, the first marked «Keyingi»), «~19:35 yetib borasiz · 4,2 km» and a
  feasibility
  mark (makes it / short on time / «… kech yetasiz»). On top the summary «8 manzil · 66 km · oxirgisiga ~21:52»
  and where the calculation starts (vehicle / phone / workshop).
- The «can't make it» warning comes from this estimate, even if «Optimal tartib» was not pressed.
  Text lives in
  ONE place: `modules/orders/utils/driver-route-plan.ts` (web and mobile). No pin → no estimate
  («Xaritada nuqta yo'q»).
- Before, the card showed only a small grey «3 / 8» (stop N of 8); the owner said the stops «shunchaki ketma-ket turadi» — just stand in a row.
- The estimate updates every 1 minute on the road, otherwise every 2 minutes (and at once after
  every action);
  it works even for a single stop. Lateness is NOT told to the operator/customer automatically — a
  separate decision.
- Dwell is NOT hard-coded: the median of the company's last 30 days of `order_visits` (arrived →
  left/action,
  records over 2 hours ignored), pickup and delivery SEPARATE, at least 5 visits
  (`STOP_SERVICE_MIN_SAMPLES`), bounded 3–45
  minutes; fewer → 10 (`STOP_SERVICE_MIN`) and the text says «~10» (not an average) —
  `stopServiceMinutes`, `OrderStopRouteService.serviceMinutes`, 1-hour cache. «Optimal tartib» uses
  the same
  number. Traffic is NOT counted (OpenStreetMap road time).

## Header, facts, how-it-is-calculated
- Header is a plain sentence, rules go on separate lines below (`routeHeadline`, `routeFacts`,
  `routeHowItems`; web `DriverTasksList`, mobile `DriverRouteOptimizeBar` — identical):
  «Bugungi reys: 8 ta mijoz» / «Hammasini taxminan 00:57 da tugatasiz · jami 73,3 km yo'l».
- Facts: where the calculation started («hozirgi joyingizdan» / «mashinangiz turgan joydan» /
  «joyingiz noma'lum — sexdan»), dwell per customer, which order was used (card 1, 2, 3 … or the
  usual one).
- NEVER say WHO set the order: on delivery the system numbers the cards from the workshop, so
  «o'zingiz belgilagansiz» would be false. Collapsible «Tartib va vaqt qanday hisoblanadi?» has 5
  items.
- Km on a card names its source: first «sexdan / joyingizdan 11,6 km», the rest «oldingi mijozdan …»
  (`routeStopLine` + `from`).
- Removing the source line was rejected too: «qayerdan hisoblanayotgani muhim» («where it is calculated from matters»).
- After «Optimal tartib»: loading on the button, then ONLY what changed, in header language («0,5 km
  kam yurasiz,
  kechikish 55 daqiqa kamayadi») or «allaqachon eng qulay edi»; no «yangilandi» toast (it would
  contradict).
- Why these wordings: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section H.

## Order row vs the system RECOMMENDATION
- `summary.recommended`, `routeGain` (pure), `routeOrderFact`: the estimate request also computes
  `planTimedRoute`
  (no extra map request). Best → «Kartadagi 1, 2, 3 … navbati — eng qulay tartib» (✓); otherwise «…
  eng qulayi
  emas: tizim tavsiyasi bilan 14,8 km kam yurasiz, 35 daqiqa erta tugatasiz» + «Tavsiyani qo'llash».
- Manual reorder (drag, «Reysda yuqoriga/pastga») gives the toast «Tartib saqlandi — vaqtlar qayta hisoblandi».
- Comparison order: number of late customers → total late minutes (an hour late matters even with
  equal
  count) → km/time. A recommendation that increases lateness is never "better"; a trivial difference
  (< 2 km and < 10 minutes) is not mentioned.
- «Optimal tartib» uses the SAME `recommended` (both orders computed at once); comparing two
  separate estimates
  showed a past time as «9 daqiqa kech tugatasiz».
- The recommendation is STABLE (`bestRoute`, `order-stop-route.service.ts`): `planTimedRoute` is
  approximate and
  depends on the starting order. Built from several starts (current, reversed, by deadline),
  improved until it stops,
  and taken over the CURRENT order only if clearly better; both «Optimal tartib» and the estimate
  recommendation use
  it. Guard: `orders/best-route.spec.ts`.
- «Ulgurmaysiz» list (`routeLateItems`, web and mobile): one ROW per order: #number and name,
  «Kelishilgan: … · Yetib borasiz: …», red «… kech» and a «Qo'ng'iroq» button. Mobile `Callout` has an optional
  `children` for it.

## The route starts AFTER the current customer
`activeLead`, `findActiveStopRow` (ONE query with the one-active-stop gate — «bir vaqtda bitta mijoz», one customer at a time — `active-stop.query.ts`;
[arrival-visits.md](arrival-visits.md)). Before, the «Menga biriktirilgan» route assumed the driver goes straight to
customer 1 and
ignored the one «Yo'lda» → times were 20–40 minutes early. Now: arrived (button or location) →
remaining dwell,
otherwise road to them + dwell; later stops start from THAT point and time (`summary.activeStop`,
`from: 'active'`).
Screen: «Hozirgi mijoz #284 tugagach hisoblandi (~14 daqiqa qoldi)», card «hozirgi mijozdan 9,9 km».
An
active customer without a pin → no estimate, and it says so.
- «Hozir» block above the route (`useActiveDriverStop`, web `DriverRouteView`, mobile
  `DriverRouteMixedList`):
  the on-the-road / at-customer order (`activeStop`) is a FULL card on top, «Keyin — bugungi reys»
  below. If the
  route has no other stop — «bugungi reysdagi oxirgi manzil».
- Bypassing the order = pressing «Yo'ldaman» / «Yetkazishni boshlash»: the stop becomes active,
  leaves the route and
  the REST are reordered from there. This is SERVER-side (`DriverRouteService.get`): when the queue
  BASIS
  (`basis` — active customer + set of stops) changes the queue rebuilds itself, whichever
  screen/device pressed. Only
  if the driver has not dragged the queue manually (`manual`); otherwise their order is untouched.

## One route = ONE day
- `route-day.ts` → `groupByRouteDay`; server mirror `time-window.util.ts` → `routeDayOf`; the guard
  (`route-day.spec.ts`) compares them. The day = the Tashkent day the agreed window starts; already
  past = TODAY
  (late, on top); no time = separate, not in the route. The route day changes at 04:00
  (`ROUTE_DAY_START_MINUTES`,
  [dispatch-assignment.md](dispatch-assignment.md)).
- DAY CHIPS «Bugun 4 · Ertaga 4 · Keyinroq 1 · Vaqtsiz 1»: ONE day at a time; «Bugun» always (empty
  →
  «Bugun reys yo'q» + a button to the next day), others only when orders exist. Sequential sections
  were rejected.
- Header, estimate, km, «Ulgurmaysiz» and «Optimal tartib» exist only for «Bugun»; other days show a
  note row and
  numberless collapsed cards. The server also orders only today's stops, the rest follow in the
  previous order
  (`optimizePickupStops` / `optimizeDeliveryStops`). Route tabs load everything in ONE page
  (`limit: 100`) or the
  chip counts would be half.
- After hours (`summary.afterHours`, attendance `workStart`/`workEnd`): the rules list shows «Hozir ish vaqtidan tashqari…»; the estimate still starts from now. Why a day, not the whole list: ADR section H
  (ertangi mijozga
  «~01:11 yetib borasiz»).

## Workshop stop «Sex — N ta gilamni olish» (`WORKSHOP_STOP_ID = 'workshop'`)
- Deliveries due today whose carpet is still in the WORKSHOP («Menda»: `ready_for_delivery`,
  `workshop_released_at IS NULL` — `heldDeliveryRouteStops`) enter the route through ONE workshop
  stop (dwell
  `WORKSHOP_HANDOVER_MINUTES`), not as separate stops; later deliveries are computed from the
  workshop at that time.
- Order uses a SEGMENT (`segment`; `bestRoute` never leaves a segment): trip not started — workshop
  0, rest 1 (to the
  workshop first in the morning); on a trip — vehicle contents and pickups 0, workshop 1,
  workshop-held 2. A pickup at the same
  place as a workshop delivery moves to 2 (one visit). While returning to the workshop, or with no
  workshop point: no stop.
- Only a SCHEDULED delivery lands here (scheduling is after packaging) — there is no "not ready" («tayyor emas»)
  state. The card
  shows each order's warehouse place or rack (`workshopPickupPlaces`) and a note; «Qabul qildim» is
  pressed on every card.
  Web `WorkshopStopCard` (`pages/tasks`), mobile `features/tasks`.
- Card text counts ORDERS, not carpets («Sexdan olish — 2 ta buyurtma»), says WHY («Bu yetkazishlar sizda, gilamlari hali sexda»), and when the calculation starts at the workshop shows «Reys sexdan boshlanadi» (not «~16:25 yetib borasiz · sexdan 0 km»)
  (`workshopStopLine`),
  place labels («Javon D2» / «Ombor A», `workshopPickupPlaceLabels`); the note says who hands over
  and where
  «Qabul qildim» is, with no role name («sexdagi xodim»).

## One VISIT for several jobs at one spot (`same-spot.ts`, backend and `modules/orders/utils`)
- `SAME_SPOT_METERS` = 60 (guard checks both are equal). Returning clean and taking dirty is normal
  in carpet
  washing; "delivery first" used to put them at positions 1 and 5 (+17 km).
- `bestRoute` plans same-spot jobs as ONE stop (dwell adds up, window = the strictest, the chosen
  kind's order first
  inside); the one-active-stop gate lets the second job at that spot through
  (`assertNoOtherActiveStop` →
  `findActiveStopRows` + `sameSpot`; the card too — `activeStop.lat/lng`); the list groups them in
  one frame
  «Bitta tashrif — shu manzilda 2 ta ish» (`groupSameVisits`, web and mobile).
- Moving: card «Reysda yuqoriga/pastga» (`onRouteMove`, saved into the shared order); cards show the
  kind mark (`showPhase`).
- Vehicle CAPACITY is unknown to the system — the driver says it with «Mashina to'ldi» (see
  [trips-duty-screens.md](trips-duty-screens.md)).

## Collapsed cards (the owner's chosen variant)
- «Keyingi» (the first) is fully open, the rest collapsed — `DriverStopCompact` (web `pages/tasks`,
  mobile
  `features/tasks`): position, estimate, agreed time + address, «Qo'ng'iroq» and «Navigatsiya», ↑/↓.
  Tapping opens
  it; an open card has «Yig'ish». An open card in the route has no «Sizga biriktirilgan» banner (all
  is the driver's);
  the items table is folded into one «Buyumlar (N) · summa» row (open at the customer — for defect
  photos).
- Eight stops were ~5700 px, now ~2100 px. Only in route stages (`isDriverRouteStage`); other lists
  unchanged.
- Card face: a plain arrow only (`ExpandToggle`: no background, a SQUARE button on hover; frame and
  round hover rejected).
  Drag/move is NOT on the card face: on desktop drag with ⠿ on the left, in an open card «Reysda
  yuqoriga / pastga».
  On hover ONLY a shadow (a grey background merges the card into the page; a border colour change
  hides the
  urgent/express red/yellow line). Why: ADR section H.

## «Optimal tartib» (`planTimedRoute`, `StopWindow {open, close, exact}`)
Stops are put at the cheapest place in deadline order: number of late → total lateness → shift of an
exact time →
route end. Arriving before the range start WAITS (no early arrival); «kun davomida» goes where the
road is cheapest;
the 30-minute grace of an exact time is deliberately not spent in the plan. Before, time was a point
and the range
start a hard deadline, so «kun davomida» always came out "can't make it".
