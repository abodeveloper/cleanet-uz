# Dispatch: assigning orders to drivers

Applies to: `backend/src/common/settings/dispatch-rules.ts`, `backend/src/modules/dispatch/**`, `backend/src/modules/orders/driver-return.ts`, `backend/src/modules/operations/driver-presence.query.ts`, `frontend/src/modules/dispatch/**`, `frontend/src/modules/operations/index.ts`, `frontend/src/components/settings/DispatchSettingsCard.tsx`, `frontend/src/pages/tasks/TransferRequestsCard.tsx`
Guard specs: `backend/src/common/settings/dispatch-rules.spec.ts`, `backend/src/modules/dispatch/order-dispatch.int.spec.ts`, `backend/src/modules/operations/logistics-rules.spec.ts`, `frontend/src/modules/dispatch/utils/dispatch-text.spec.ts`
Last verified: 2026-11-30

Model agreed with the owner: `common/settings/dispatch-rules.ts` holds the setting AND the pure
rules; module
`modules/dispatch`; migration `1793020000000-OrderDispatch`. Before, the pool was a "first to press
wins" race («kim birinchi bossa»),
the notification went to ALL drivers, and the delivery pool was silent. Why:
[ADR 0004](../../decisions/0004-logistics-vehicles.md) section I.

## Module layout (`modules/dispatch`)
- `order-dispatch.service.ts` — ONLY system dispatch (tick, evaluation, suggestion, reclaim).
- `driver-duty.service.ts` — the driver's duty day (`/dispatch/duty/*`,
  [trips-duty-screens.md](trips-duty-screens.md)).
- `dispatch-requests.service.ts` — requests between people (calling drivers, return request and its
  rejection).
- `dispatch-day.queries.ts` — «today» queries (done count, schedule end, `dutyDayStart`) so both
  services read one source.

## Method and constraints (company setting)
`companies.dispatch_rules`, «Sozlamalar → Ish qoidalari», `DispatchSettingsCard`,
`GET|PUT /dispatch/settings`, saving is
owner-only. Settings card: each rule is a row (mark, name, one-line note, − N + on the right), under
it the note
«Tizim kimga beradi».
- Method: `manual` (DEFAULT — today's behaviour), `suggest` (suggestion in the assign dialog),
  `auto` (the system assigns).
- `offersFrom` — «Buyurtma berish boshlanishi» (07:00): the SYSTEM does not assign before it.
- **Constraints bind only the system plan, NEVER a person** (owner: "force majeure happens, work
  must not be blocked" — «fors-major bo'ladi, ish to'silmasin»): a
  driver takes from the pool any time, a dispatcher assigns.
- `from`/`to` — «Mijozlarga borish vaqti», NOT the driver's work hours: no hard stop at the hour;
  the range applies only to
  an order with no agreed time (`visitWindow`); an agreed time wins. An out-of-hours order (agreed
  06:00 or 22:00) is not
  given by the system (`isOffHoursOrder`): the driver takes it from the pool; `to` = `00:00` means
  until midnight;
  `off_hours_order_open`, if nobody takes it `off_hours_order_unclaimed` to dispatchers, the morning
  one the previous
  working day (`offHoursNoticeDue`); a vehicle with an order on the road raises no «ish vaqtidan tashqari» or «bazaga qaytmadi».
- **A carpet stays in the vehicle when work ends** (`carpetsInVan`): not blocked (the workshop may
  be closed), the dialog
  warns, the vehicle assignment is NOT closed (`closeOpenVehicleShift`, `closeStaleAssignments`),
  next morning `driverFlowStep`
  → `return` («Avval sexga topshiring») and `stuck_in_van` + `overnight` — serious, re-sent.
- **The screen does not block off-hours work** (`offHoursWork`, `isDutyActive`): with the duty day
  closed the buttons are open
  for 4 hours; «Ishga keldim» far from the workshop may be rejected; setting off opens the duty day
  by itself.
- The duty-day date and the trip change at 04:00 (`dutyDateOf`, `isTripOpenToday`). The route day
  changes at 04:00
  (`ROUTE_DAY_START_MINUTES` in `time-window.util.ts`; only for an exact-time order; report, cash
  and pay days do not change);
  the range crosses midnight. «Today» in driver work (done count, «mashina to'la», route order,
  closed trip) starts at 04:00 —
  `routeDayKey` / `dutyDayStart`.
- Driver time comes out of pay (`hasFixedHours`, NO separate flag): one paid only per order chooses
  and presses «Oxirgi buyurtmalar»
  (`driver_duty_days.last_orders_at`) themselves; monthly/daily — the attendance schedule; an order
  that does not fit work
  hours is not given (`windowWithinShift`); the button is available 1 hour before the end.
- Equal road → fewer done today goes first (`DONE_WEIGHT_MINUTES`).
- TWO limits (`capacitySkip`, automatic only — in a suggestion the dispatcher deliberately gives
  more):
  `pickupAhead` (default 4) — pickups not yet taken into the vehicle («oldinda»), one is taken → the
  next;
  `deliveryPerTrip` (default 5) — deliveries whose carpet is in the workshop («bir safarga»). An old
  `maxOpen` reads as
  `pickupAhead` (the DTO accepts it, ignores it). Vehicle CAPACITY is unknown: `deliveryPerTrip` is
  a MAXIMUM, not a quota; guessing the
  carpet count from customer history is a future stage.

## Not loaded at the workshop → back to the pool (`releaseNotLoaded`, pure `leftAtWorkshop`)
A system-given (`auto`) order whose workshop handout has not started; the driver took OTHER things
from the workshop after it was given
(`workshop_released_at`) and 10 minutes (`DISPATCH_LOAD_GRACE_MINUTES`) have passed. Trace:
`order_driver_returns.reason = 'not_loaded'`;
`declinedBy` counts it only until that driver's trip closes (it may fit next loading). Pool card: «… sexdan olmadi».

## Move to a newly arrived driver (`rebalance`, pure `rebalanceWorth`)
Only DELIVERY, only `auto`, carpet on the rack and the order was given BEFORE the last work day
started; score ≥ 15 minutes better and it must not
add lateness (no «sizdan olindi» message for every small difference). A pickup is NOT moved (the
driver may have already called the
customer) — the board gives a `pickup_imbalance` recommendation: ≥ 3 waiting pickups
(`PICKUP_IMBALANCE_MIN`) with a working driver and
another working driver free; the action is on the driver panel.

## WHO GAVE IT — the center of the rule
`orders.pickup_assign_source` / `delivery_assign_source`: `manual` | `auto` | `claim`.
- Empty + a driver = an old record, read as the DISPATCHER's (`effectiveAssignSource` — untouched
  when in doubt).
- Writers: dispatcher assignment and the choice at intake — `manual` (only when the driver CHANGES;
  editing the time does not pin);
  taking from the pool / «Yetkazishni boshlash» / accepting a hand-over offer — `claim`; automatic —
  `auto`
  (`opts.source` of `assignDriver` / `assignDeliveryDriver`).
- Shown on the board (`assignSource`), the driver card and the panel: «Tizim berdi» / «Dispetcher biriktirgan»
  (`assignSourceKey`; self-taken has no mark).

## Driver hands an order BACK (`driver-return.ts`, `handBackBlock`)
- Only while the carpet is not in hand (pickup `pending`; delivery on the rack and workshop handout
  not started).
- A dispatcher-assigned order cannot be handed back by the driver: 403 and a «Qaytarish so'rovi»
  (`POST /dispatch/orders/:id/return-request`, `driver_return_request` to dispatchers).
- Reason (`DRIVER_RETURN_REASONS`: vehicle full, won't make it, far, customer named another time,
  other — comment mandatory) comes as the
  BODY of the old `release-claim` endpoints (an old app sends empty — accepted).
- Trace `order_driver_returns`: the system does NOT re-give that order to them (`declined`);
  «mashina to'la» — no pickup until the trip
  closes; the owner counts. Dispatcher message with the reason (`pickup_released` / new
  `delivery_released` — before, a driver who gave up a
  delivery got «sizdan olindi» themselves).
- The request is PERSISTED (`order_return_requests`, migration `1793030000000`, one open per order):
  on the board «Hal qilish kerak»
  `return_request` offers «Rad etish» (`POST /dispatch/return-requests/:id/reject`, with a comment,
  `driver_return_rejected` to the driver)
  or «Boshqaga berish» (plain assignment — once the order moves the request drops itself: only one
  still with that driver and not in hand
  shows). Before, it was a notification and was lost.

## Driver → driver HANDOVER (`OrderTransferService`, `order_transfer_requests`, `/dispatch/transfers…`)
- Only to a colleague working today and able to accept (in suggestion order), 15 minutes, one open
  offer per order.
- The order STAYS with the giver until accepted (money-handover pattern); accepting is a plain
  `assignDriver` (log, «sizdan olindi — endi
  Sardor»). State is re-checked at accept; an offer for an order moved another way disappears from
  the list.
- A dispatcher-assigned order cannot be given; a driver CANNOT ASK another driver for theirs
  (deliberately — the «tortib olish» "taking away" dispute).
- Screen: `TransferRequestsCard` above the tasks (web and mobile).
- A broken vehicle has its own path that also moves carpets on board: [vehicle-breakdown.md](vehicle-breakdown.md).
- «Hammasini boshqasiga berish» (driver panel, `AssignDriverDialog bulk`, `useAssignMany`): the driver
  cannot continue —
  EVERY transferable order goes to the chosen driver in one action (each through the ordinary assign
  path — same rule and log; one failing does
  not stop the rest, the reason is told). What moves — `canHandOff`: assigned/pool and a pickup
  «Yo'lda» (carpet still with the customer).
  A carpet IN the vehicle does NOT move (it is physically there; the dialog says «Mashinada qoladi: #…»). A «Yo'lda» order given to
  another returns to `pending` and `pickup_en_route_at` is cleared — the new driver presses
  «Yo'ldaman» (else a trip they did not start and the
  one-active-stop gate would land on them).

## «Bugun ishda» — `driverPresence` (one rule with the logistics board)
Also knows the work day ENDED: the trip closed with `checkout` / `released` and no vehicle or action
since → `left` (`source: 'trip'`). Light query:
`operations/driver-presence.query.ts` (`driverPresenceMap`, `poolNotifyDriverIds`). Pool
notification (`new_order_open`, new `delivery_pool_open`) goes
only to those working; nobody working → everyone.

## Suggestion / choice (`OrderDispatchService.evaluate`, pure `pickDriver`, `rankDriverOptions`)
- The order is tried on each working driver's TODAY route (`DriverRouteService.stopsFor` — workshop
  stop and segments;
  `OrderStopRouteService.routeCost`). Score = extra DRIVING time (not waiting: a free driver would
  not take an evening order to "wait") + workload
  (`LOAD_WEIGHT_MINUTES` = 8 × open) + extra lateness of others. If a new lateness would appear it
  is not auto-given.
- An overdue order's own lateness is ignored (late whoever gets it); tomorrow's order is not added
  to today's route (`laterDay` — only workload).
- Text is ONE pure function: `modules/dispatch/utils/dispatch-text.ts` (`suggestionLine`, web and
  mobile). The road matrix is warmed in one
  request (`warm`); if the road service fails it is not retried for 1 minute
  (`RoutingService.downUntil`) — else the dialog waited 10+ seconds.

## Automatic tick (`DispatchScheduler`, every minute, only `auto` companies, within hours)
- First, TODAY's `auto` / `claim` orders of a driver who left / has not shown up an hour after work
  start return to the pool (dispatcher-assigned
  stay — board `absent_holds`); then the pool (urgent → express → deadline, at most 15) is given.
- If it cannot give, the reason is in `orders.dispatch_block` and on the pool card («Tizim bermadi: …» — `no_driver`, `no_location`, `late`, `busy`,
  `near_deadline` — a driver returned it and under an hour is left: not silently re-given). On
  assignment the dispatcher notification is the same
  («Tayinlagan: Tizim (avtomatik taqsimlash)»).
- Tick rules (2026-11-12, pure — `dispatch-rules.ts`, int-test
  `dispatch/order-dispatch.int.spec.ts`): order by `sweepOrder` (never-checked
  first, then the oldest check; the 15-limit applies only to road calculation — before, 15
  un-giveable orders blocked the ones behind);
  a blocked order is rechecked once per `DISPATCH_RECHECK_MINUTES` (3) with road calculation
  (`recheckDue`), a new one at once; if the road service is on
  but the distance came out approximate the system does NOT give — `no_route` (`routeCost().approx`,
  `RoutingService.enabled`; with
  `ROUTING_URL=off` approximate is expected), the suggestion shows «≈» before km.
- Reclaim `reclaimDue`: «kelmadi» counts from each driver's OWN work start (`driverWorkStartMinute`,
  same as the board); a self-chosen driver's own
  claim (`claim`) returns only when THEY finish work.

## Board bits
Header «Taqsimlash: Tavsiya» (a link to settings for the owner); pool card shows who returned today
and why (`returned`); those not working are one
collapsed «Ishda emas: N kishi» row. «Nechta haydovchi kerak» is in
[desk-menu-demand.md](desk-menu-demand.md).
