# Logistics — index

Applies to: `backend/src/modules/dispatch/**`, `backend/src/modules/operations/**`, `backend/src/modules/orders/driver-route.service.ts`, `frontend/src/pages/tasks/**`, `frontend/src/pages/operations/**`
Guard specs: none
Last verified: 2026-11-30

Logistics covers everything between the workshop and the customer: where a driver is, when a stop
may happen (the agreed time window), the day's route and trips, who gets which order, the
dispatcher board and the customer's pin. Vehicles (GPS tracker, assignment, engine) are in
[../vehicles/README.md](../vehicles/README.md). Rationale and rejected variants:
[ADR 0004](../../decisions/0004-logistics-vehicles.md). Terms (route, trip, pool, visit): [../glossary.md](../glossary.md).

| File | When to read |
|---|---|
| [driver-tracking-map.md](driver-tracking-map.md) | Changing how a driver's phone location is tracked, the map state, or road distance (OSRM). |
| [arrival-visits.md](arrival-visits.md) | «Yetib keldim» button, location-detected visits, the one-active-stop rule, «yetib bormadi». |
| [time-windows.md](time-windows.md) | Pickup/delivery agreed time range, lateness, reminders, `TimeWindowField`. |
| [route-plan.md](route-plan.md) | The route estimate, ordering, hybrid route rule, one-day route, workshop stop, same-spot visits. |
| [trips-duty-screens.md](trips-duty-screens.md) | Trips, pauses, «Mashina to'ldi», the duty day, the driver «Hozir» / «Reja» screens. |
| [dispatch-assignment.md](dispatch-assignment.md) | Assigning orders to drivers (`manual` / `suggest` / `auto`), hand-back, hand-over, the automatic tick. |
| [vehicle-breakdown.md](vehicle-breakdown.md) | «Mashina buzildi», unsafe and minor faults, moving carpets on board to another driver, who gets the pickup pay then. |
| [desk-menu-demand.md](desk-menu-demand.md) | The dispatcher board, «Sex» / «Logistika» menu, «Bajarilmadi», «nechta haydovchi kerak». |
| [pin-source-and-service-area.md](pin-source-and-service-area.md) | Customer map pin source (approximate / exact), service area, address search, the «Yo'l» button links. |

Boundaries: the order's cash and pay are not here (see money / payroll docs); workshop labels and
shelves are in the workshop docs; who may do what is in the permission docs.
