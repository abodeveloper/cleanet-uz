# «Mashina buzildi»: vehicle faults and moving carpets that are on board

Applies to: `backend/src/modules/dispatch/breakdown.service.ts`, `backend/src/modules/operations/vehicle-breakdown.ts`, `backend/src/modules/driver-tracking/vehicle-fault.query.ts`, `backend/src/modules/orders/pickup-payee.ts`, `frontend/src/pages/tasks/breakdown/**`, `frontend/src/pages/operations/logistics/BreakdownHandOffDialog.tsx`, `frontend/src/pages/operations/logistics/ManyNewTimesDialog.tsx`, `frontend/src/components/vehicles/VehicleFaultCard.tsx`
Guard specs: `backend/src/modules/operations/vehicle-breakdown.spec.ts`, `backend/src/modules/dispatch/breakdown.int.spec.ts`
Last verified: 2026-12-29

Before (until 2026-12-29) a breakdown was a «Ta'mir» pause: nobody was told, and a carpet already in
the van could not go to another driver.

## One button, four answers
«Mashina buzildi» sits with the trip actions behind «⋯» on «Hozir» (`DriverTripBar`). The answer decides who
is told (owner's rule 5 of 2026-12-27: affects work / safety / no effect):

| Answer | Stored as | Who acts |
|---|---|---|
| «O'zim tuzataman» | a pause, reason `repair` | the driver; the usual pause overrun rule |
| «Yura olmayman» | `vehicle_faults.kind = 'stuck'` | the office at once, owner after 30 minutes |
| «Yuradi, lekin xavfli» | `unsafe` | `VEHICLE_MANAGE` holders and the owner at once, NO office step |
| «Kichik nosozlik» | `minor` | nobody is told; it stands on the vehicle page |

- «Ta'mir» is no longer offered in «To'xtash» on the web (one fact, one home); the reason stays valid for
  old rows and the frozen mobile app.
- A second report while one is open changes it (`unsafe` → `stuck`), it does not add a row.

## Three ends, closed separately (`vehicle_faults`)
They do not happen at the same time, so one «closed» flag would lie:
- `fixed_at` — «Tuzaldi»: the driver who reported it or a `VEHICLE_MANAGE` holder. Until then a
  `stuck` / `unsafe` vehicle cannot be taken or assigned (`brokenVehicleIds`).
- `driver_freed_at` — the driver took another vehicle or goes on in their own («Mashinasiz»). The orders
  stay with them, they move the carpets themselves. A broken vehicle lifts the `roadOrders` block of
  `leaveBlock`: before, a stranded driver could not take another vehicle at all.
- `desk_closed_at` — there was nobody to give to and every waiting customer got a new time.

While `blocksDriver` holds, the system gives the driver no work (skip reason `vehicle_broken`).

## On the board (`breakdownWork`)
- `vehicle_broken` — carpets on board without a rescuer, and stops ahead. Primary action: «Boshqasiga berish»;
  when no other driver is at work — «Yangi vaqt berish» (`hasRescuer`), the small-company case.
- `vehicle_rescue` — a colleague was chosen and has not taken the carpets. It is THEIR problem first, then
  office after 15 minutes, then the owner, as every driver problem.
- `vehicle_unsafe` — waits for «Yurmasin» (becomes `stuck`) or «Sekin tsexga qaytsin» (carpets come back in the
  same vehicle, only the stops ahead are given away).
- The broken driver's orders do not also appear one by one as late: they have one cause and one button.
- The first message does not wait for the 5-minute scan: `BreakdownService` runs `scanCompany` at once, so
  text, claim key and «hozir kimda» stay in one place.

## Moving carpets on board (`cargo_handoffs`)
The office chooses, the receiver confirms at the van: «Yo'ldaman» → ticks what fits → «Oldim». Until
«Oldim» the order stays with the first driver. What did not fit is `left` and returns to the office as a new
event. With item labels on, each order is scanned (proof step `handoff`).
- Not `order_transfer_requests`: that is an OFFER between drivers for an order not yet in hand and expires in 15 minutes.
- Only for an open `stuck` fault. Other hand-overs keep the old rule: a carpet in the van does not move.
- An «on the road» delivery goes back to «Mashinada»: the new driver presses «Yo'ldaman» themselves.
- Rejected (owner, 2026-12-29): the driver asks a colleague directly — only the office sees everyone's load.

## Pay: the pickup belongs to whoever took the carpet from the customer
Owner, 2026-12-29. `orders.driver_id` moves to the receiver (whose van it is in), and
`orders.pickup_collector_id` keeps the first driver. Pay, driver results and incentives read
`pickupPayeeId` / `pickupPaidTo` / `PICKUP_PAYEE_SQL`; never `driver_id` alone for pickup pay.
Delivery pay is unchanged: whoever hands it to the customer. The carrier in between gets no separate pickup pay.
A transferred pickup cannot be «undone» from the van (`undoPickupInVan`): it would move the pay.
