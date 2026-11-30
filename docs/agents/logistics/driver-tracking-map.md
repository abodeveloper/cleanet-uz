# Driver location tracking and the dispatch map

Applies to: `backend/src/modules/driver-tracking/driver-tracking*.ts`, `backend/src/modules/driver-tracking/routing*.ts`, `frontend/src/modules/driver-tracking/**`, `frontend/src/components/operations/DriversMap.tsx`, `frontend/src/pages/operations/LogisticsMapPage.tsx`, `mobile/src/features/tracking/**`
Guard specs: `backend/src/modules/driver-tracking/driver-tracking-rules.spec.ts`, `backend/src/modules/driver-tracking/routing-rules.spec.ts`, `frontend/src/modules/driver-tracking/utils/web-track.spec.ts`, `frontend/src/modules/driver-tracking/utils/driver-freshness.spec.ts`, `frontend/src/modules/driver-tracking/utils/eta.spec.ts`
Last verified: 2026-11-30

A driver's position comes from the Cleanet app on their phone. The GPS tracker
installed in a vehicle is a separate source
([vehicles/tracker-and-engine.md](../vehicles/tracker-and-engine.md));
the map draws both. Owner, manager and operator see drivers at
«Operatsiyalar → Logistika → Xaritada» (`/operations/logistics/map`,
`LogisticsMapPage` → `DriversMap`). `?view=map` on `/operations/logistics`
(`OperationsLogisticsPage`) is only a legacy redirect; do not document or link it as the route.

## When a driver is tracked («A variant» — "variant A", agreed with the owner)
- Track ONLY while the driver is on the road: `OrderQueryService.driverRoadOrders`
  (pickup: `en_route` + `in_van`; delivery: `in_van` + `en_route`).
- The stages use EXACTLY the same filter as the driver task lists
  (`applyDriverTasksPhaseFilter`). A second rule would hide an order that shows
  «Yo'lda» in the task list.
- «Assigned» («Tayinlangan») orders do not count. If the whole shift ("variant B", «B variant») is ever needed,
  only this one decision changes.
- Handed to the workshop (`pending_intake` + `pickup`) and «qaytardim»
  (`return_handed_at`) orders stay in the task list (the driver can still cancel)
  but are NOT on the road: tracking stops and the driver shows as free to the
  dispatcher. Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section B.
- A long wait is `stuck_handover`; «signal yo'q» is never raised at these steps (`isTracked`).
- A driver in a vehicle WITH a tracker: the phone stays silent and the tracker gives
  the position — see [vehicles/tracker-and-engine.md](../vehicles/tracker-and-engine.md)
  ("One driver, one position source").

## The server decides, the phone only executes
- The phone polls `GET /driver-tracking/me` every 45 s, on returning to the app and
  after every successful action.
- `POST /driver-tracking/points` writes NOTHING when the driver is not on the road
  and returns `track: false`; the background task then stops itself.
- Only exception: the late tail of a trip (within 20 minutes of the last point,
  internet was down) — `acceptTrackBatch`, `DRIVER_TRACK_CONTINUATION_MS`.
- Rules are pure functions in `modules/driver-tracking/driver-tracking-rules.ts`
  (cleaning, acceptance, distance — an inaccurate point or an impossible jump is
  not added to km).
- Table `driver_location_points` (append-only), kept 30 days
  (`DRIVER_TRACK_RETENTION_DAYS`, `purgeExpired` runs nightly in `driver-tracking.scheduler.ts`).
  Do not restate the 30-day retention elsewhere; vehicle points use the same number.

## Web tracking (browser, page open)
- `useWebDriverTracking` in `DashboardLayout`; pure rules in
  `modules/driver-tracking/utils/web-track.ts`. Lets the dispatcher see a driver in
  a company with no tracker and no mobile app installed.
- Same `GET /driver-tracking/me` (45 s). When `track` is true: `watchPosition`; a point
  every 30 s or 50 m; queue flushed every 30 s to `POST /driver-tracking/points` with
  `source: 'web'` (queue ≤ 200, kept while offline). Silent if permission is denied.
- It is NOT background tracking: it stops when the page closes or the screen turns off.
  Hence the point source is stored (`driver_location_points.source`, migration
  `1793210000000`) and BROWSER silence never raises «signal yo'q»
  (`lastSeenSource !== 'web'` in `logistics-rules.ts`) — it is not a fault.
- Specs: `web-track.spec.ts`, `operations/logistics-rules.spec.ts`
  ([desk-menu-demand.md](desk-menu-demand.md)).

## Mobile tracking (mobile is FROZEN, 2026-11-01 — do not extend)
- `features/tracking`: `expo-task-manager` background task (`defineTask` at module
  level, imported by `_layout.tsx`), queue in AsyncStorage, rationale dialog BEFORE
  the background permission.
- Expo Go cannot run the background task (foreground `watchPositionAsync` only); a real
  build is needed (Android `.apk`; iOS — TestFlight/Ad Hoc with an Apple Developer account). Identifier `uz.cleanet.app` — changing it breaks updates of an installed app.

## Map state (`driverMapState`, web and mobile)
- `live` (on the road, position newer than 3 minutes — `DRIVER_LIVE_FRESH_MS`),
  `stale` (position stopped arriving — «N daqiqadan beri»), `noSignal` (on the road,
  no point today), `idle` (not on the road — normal). Nothing is guessed.
- Needs-attention rows sort to the top. The map does NOT move on refresh (fit only on first load).
- The company marker is shared with the customers map (`components/maps/map-markers.ts`).

## The dispatch map is the dispatcher's workspace — and the SAME map as «Mashinalar»
`DriversMap` → `FleetMap` + a `dispatch` layer: `MapPerson` (driver with phone),
`MapTarget` (order marker), `MapLink` (dotted line and distance). Add anything
logistics-specific to `dispatch`; never write a second map component.
Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section C.

On screen:
- counters on top (Yo'lda · Bo'sh · Navbatda · Signal yo'q);
- two tabs on the right: «Haydovchilar» (card: state, place name, orders and
  distance to the customer, e.g. «3,9 km · 7 daqiqa») and «Navbat» (the pool: orders NOT
  given to a driver, `pool`; when one is selected the nearest free drivers show with a green dotted
  line);
- on the map an assigned order is a blue «#151», a pool order yellow, an urgent one red;
  a driver on the road → customer is a blue dotted line.
- The map is created BEFORE the markers (otherwise the markers added on first draw are
  dropped and appear 30 s later); the initial fit excludes the workshop.

## Distance is by ROAD (`RoutingService`, `routing-rules.ts`)
- OSRM `table`: the whole matrix in ONE request, 3-minute cache, ~55 m grid.
  `ROUTING_URL` empty → OpenStreetMap public server; `off` → disabled.
- If the service does not answer: straight line × 1.3 estimate with `approx: true`, shown
  as «≈». Pure rules in `routing-rules.ts`.
- The pool is `OrderQueryService.dispatchPoolOrders` — EXACTLY the same filter as the
  driver tasks «Navbat» (`applyDriverTasksPhaseFilter`, `pool`).
- Nearest drivers: `GET /driver-tracking/pool/:orderId/nearest` (drivers with no road
  order and a known position; the vehicle's position when in a vehicle).
- Assigning from the map: «Hammasini boshqasiga berish» is in
  [dispatch-assignment.md](dispatch-assignment.md).
