# Driver arrival and order visits

Applies to: `backend/src/modules/driver-tracking/order-visit*.ts`, `backend/src/modules/driver-tracking/driver-tracking.controller.ts`, `backend/src/modules/orders/active-stop.query.ts`, `frontend/src/modules/orders/utils/driver-stop.ts`, `frontend/src/components/vehicles/OrderVisitLine.tsx`
Guard specs: `backend/src/modules/driver-tracking/order-visit-rules.spec.ts`, `frontend/src/modules/driver-tracking/utils/order-visit.spec.ts`, `frontend/src/modules/driver-tracking/utils/stop-plan.spec.ts`
Last verified: 2026-11-30

Between «Yo'lda» and «Mashinaga oldim / Yetkazildi» the system used to not know
whether the driver actually reached the customer. A visit is now detected from
LOCATION
(`order_visits`, one row = order × `leg` (`pickup` | `delivery`),
`OrderVisitService`;
pure rules in `driver-tracking/order-visit-rules.ts`).

## Detection from location
- Arrived = within 150 m of the customer pin for at least 2 minutes
  (`order-visit-rules.ts`); a traffic light or a neighbouring street is not a
  visit.
- Position source: the tracker of the vehicle in the driver's open assignment
  ([vehicles/assignment-handover.md](../vehicles/assignment-handover.md)),
  otherwise the
  phone (accuracy ≤ 100 m). Nothing is guessed: no position or no customer pin →
  no result.
- A visit is only PROVEN against a proof pin
  ([pin-source-and-service-area.md](pin-source-and-service-area.md),
  "Proof rule"): with an approximate pin «arrived» is not detected from
  location.
- Two paths: live (`scanLive`, every minute — `liveVisitStep`) writes the event
  at once;
  finalizing (`finalizeDue`, `FINALIZE_AFTER_MS` = 30 minutes after the action)
  runs
  `detectVisit` over the whole route, records the distance at action time and
  writes a
  visit the live path missed with `late: true`.

## Event and customer message
- Activity-log event `DRIVER_ARRIVED` (`metadata.leg/distanceM/source/late`).
- The Telegram message «Haydovchi yetib keldi» goes to the customer ONLY on
  delivery and
  ONLY live (`!late`): on pickup the customer already waits at home, and a late
  message
  would be false (agreed with the owner).

## The «Yetib keldim» button (`OrderVisitService.markArrived`)
- `POST /driver-tracking/orders/:id/arrived` (route param `:orderId` in the controller), driver card on web and
  mobile, shared
  hook `useMarkArrived` (Yandex/courier pattern).
- Pressing records the event (`source: 'button'`) and notifies the customer
  IMMEDIATELY;
  location detection (2 minutes) stays as a fallback and sends no second message
  after the button.
- Location is EVIDENCE, not a gate: the distance from the position at the press
  (tracker/phone,
  else the request's) to the confirmed point is stored in
  `order_visits.button_at / button_distance_m` (separate from the GPS visit; the finalizer does not
  overwrite it).
  Farther than 500 m → warning on the order page. Only on the driver's own
  on-the-road
  order, once (`button_at IS NULL`).

## Driver steps (Tookan/Onfleet pattern)
- Rule in ONE pure function: `frontend/src/modules/orders/utils/driver-stop.ts`
  →
  `driverStopState` (web and mobile): «Yo'lda» → (Yetib keldim) → «Mijoz
  oldida».
- In «Yo'lda» the ONLY primary button is «Yetib keldim»; the item form, payment
  and
  «Tezkorga o'tkazish» appear only after arrival.
- «Arrived» = the button OR a location-confirmed visit (`visitArrivedAt`) — the
  board,
  «Diqqat» and the task list share ONE rule.
- The server does NOT reject a door action for "not arrived" (an old mobile app
  must not
  get stuck); the step is a screen concern. On pickup with items already entered
  the stop
  counts as «arrived» («yetib kelgan»; work done halfway must not stop).

## One active stop at a time
(Onfleet: a started task blocks the next until it ends.)
`OrderSupportService.assertNoOtherActiveStop`
(`confirmEnRoute` and `startDelivery`, lock per driver;
`orders/active-stop.query.ts`
`findActiveStopRow(s)` + `sameSpot` — two jobs at the same spot are one visit,
see
[route-plan.md](route-plan.md)).
- Active = pickup «Yo'lda» (not yet taken into the vehicle); on delivery, set
  off (not returned).
- A new time agreed by the driver frees the stop (`leavesCurrentStop`, both legs, 2026-12-27): another
  day, or more than `POSTPONED_STOP_MINUTES` from now. The order goes back to «Mashinada» /
  «Biriktirilgan» and the carpet stays in the vehicle. A nearer time keeps the driver «Yo'lda». Before, the order moved to
  tomorrow kept blocking the next customer.
- Setting off clears the previous visit row of that leg (`forgetPreviousVisit`): the row is one per
  order × leg, so the next trip used to open at «Mijoz oldida» and «Yetib keldim» did not message the
  customer. Not cleared earlier — until then it proves the driver really went.
- The driver CHOOSES the next stop. The dispatcher map shows «Hozir: #7 · 7 daqiqa / Mijoz oldida» and «Keyin: #4, #3» (`driverStopPlan`), the line goes only to
  the current stop.
  If several «Yo'lda» exist from before the rule, the system does not pick one.
- The blocking message names the SECTION of the blocking order («Yetkazib berish → Yo'lda» — «Delivery → On the road»): drivers used to read another section's «Yo'lda 0» and think the message was wrong. The screen also says it BEFORE the press: the tasks summary carries `activeStop` (`findActiveStop`, ONE query with the gate) and on another card «Yo'ldaman» / «Yetkazishni boshlash» is replaced by «Avval #152 ni yetkazing» + «#152 ga o'tish» (web and mobile). History tabs («Sexga qabul qilingan», «Yetkazilgan») show NO count — finished work does not shrink and would read like a queue. «Yetkazishni boshlash» is only in «Mashinada». Guards: `modules/orders/delivery-in-van.spec.ts`, `pages/tasks/pickup-handover.spec.ts`.
- This file is the single owner of the rule; the workshop docs only link here.

## «Mijozga yetib bormadi» (`stuck_en_route`)
Set off but not arrived: `logistics_en_route_minutes`, default 120, configurable
(`backend/src/common/settings/timing-rules.ts`; like Tookan's lateness alert).
Before, «Yo'lda»
signalled only after the agreed time passed, so an order with no time stayed «en
route» for 17
hours.

## «Joy mos emas» is evidence, not a verdict
`isVisitMismatch`: finished, no visit, and farther than `VISIT_MISMATCH_M` (500
m) at action time.
NO notification (GPS errs); only a mark on the order page and on the dispatcher
board.

## No customer pin → suggestion
`suggestStop` (where the driver stood at action time). The operator CONFIRMS
with
«Mijoz joyi qilib saqlash»; it is never written automatically (the driver may
have
stopped at a shop). Moving a saved pin from repeated visits — `learnedSpot`, see
[pin-source-and-service-area.md](pin-source-and-service-area.md). Who may mark
the EXACT
pin (the driver) is also there.

## Screens
- Order details: under the driver row `OrderVisitLine` («Yetib keldi 14:20 · 12 daqiqa turdi»
  + «Xaritada ko'rish» → `/vehicles/:id?date=&at=`, replay from that moment —
  [vehicles/ui-detail-map.md](../vehicles/ui-detail-map.md)).
- Board: `boardVisitLabel` (one function for web and mobile; server
  `boardVisit`).
