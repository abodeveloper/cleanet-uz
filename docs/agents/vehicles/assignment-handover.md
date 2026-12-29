# Vehicle ↔ driver: taking, requests, handover, end of shift

Applies to: `backend/src/modules/driver-tracking/vehicle-assignment*.ts`, `backend/src/modules/driver-tracking/vehicle-shift.ts`, `backend/src/modules/attendance/attendance.service.ts`, `backend/src/entities/vehicle-assignment.entity.ts`, `backend/src/entities/vehicle-handover-request.entity.ts`, `frontend/src/components/vehicles/MyVehicleStrip.tsx`, `frontend/src/components/vehicles/VehiclePickDialog.tsx`, `frontend/src/components/vehicles/VehicleDriverDialog.tsx`, `frontend/src/components/vehicles/VehicleDriverSection.tsx`, `frontend/src/modules/driver-tracking/utils/vehicle-pick.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-handover.ts`, `frontend/src/modules/attendance/work-start-nudge.ts`
Guard specs: `backend/src/modules/driver-tracking/vehicle-assignment-rules.spec.ts`, `backend/src/modules/driver-tracking/vehicle-tracking-rules.spec.ts`, `backend/src/modules/driver-tracking/vehicle-shift.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-pick.spec.ts`
Last verified: 2026-11-30

Owner: "the driver can be changed from anywhere, nothing is taken into account". Before, a driver
took a busy vehicle without asking its holder (even one on the road
with a carpet), claimed any vehicle as "mine" («meniki») from home, and the owner swapped without a reason. Now
(Samsara / Wialon / Fleetio pattern, agreed). Why:
[ADR 0004](../../decisions/0004-logistics-vehicles.md) section F.

## A driver is NOT permanently bound to a vehicle — a TIME LOG
`vehicle_assignments`, `VehicleAssignment`. One vehicle is driven by several people in a day, and
when a driver is sick another takes it (the owner's example); that is why
`vehicles.driver_id` was removed.
- An open row (`ended_at IS NULL`) = who is driving now; one per vehicle, one per driver (partial
  unique indexes).
- Changing — `POST /vehicles/:id/driver` (`assignDriver`, under the vehicle lock): the old row
  closes, and the driver's row on another vehicle too; nothing is deleted.
- Vehicle panel: «Hozir haydayapti · 10:30 dan beri» + «Almashtirish» (`VehicleDriverSection`,
  whoever sees the vehicle — the operator too) and «Bugun kim haydadi»: interval,
  driver, km — the day's route is split by the log (`splitRouteByDrivers`).
- Km with nobody assigned is a SEPARATE yellow row «Haydovchisiz» with the note «Bu vaqtda tizimda haydovchi belgilanmagan edi» (an unauthorised drive must not be hidden;
  "when no driver was marked" («Haydovchi belgilanmagan paytda») alone was unclear). The vehicle form has NO driver field.
- Report counterpart (`driver_id` empty = nobody assigned):
  [rules-zones-report.md](rules-zones-report.md).

## Rules are pure; the service is `VehicleAssignmentService`
Pure: `driver-tracking/vehicle-assignment-rules.ts` (`presenceCheck`, `pickDecision`,
`requestApprovers`, `canDecideRequest`, `managerAssignBlock`, `closesAtDayEnd`).
The service was split from `VehicleTrackingService`: ALL queue changes go through ONE `assignInTx`,
under the vehicle lock — the guard checks it.

## Taking by oneself — only if
The vehicle is free or already theirs, its permanent driver is NOT someone else, and the driver is
NEXT TO THE VEHICLE (phone position within
`vehicle_rules.assignment.presenceRadiusM` of the tracker point; default 300 m — a DELIBERATE
exception to "defaults are today's behaviour"; 0 = not checked;
at most 100 m of the phone's error counts). On a vehicle with no tracker or one that sent no
position it is not checked (nothing to compare).

## Otherwise a REQUEST (`vehicle_handover_requests`)
Reasons: busy (`occupied`), foreign (`foreign`), far (`far`) or position unknown (`noLocation`) — in
the last two work is NOT blocked, a person decides.
- Approvers: the current driver, the permanent driver, or a `VEHICLE_MANAGE` holder; the permission
  is re-checked AT DECISION time.
- TTL `requestTtlMin` (default 30; setting range 5–240); after it `expired` (every minute) and the
  requester is told. A driver has one open request; when one is approved the
  other requests on that vehicle become `superseded`.
- `POST /vehicles/mine` blocked is NOT an error — `outcome.status = 'blocked'` with a reason (the
  dialog offers «So'rov yuborish»): an error response's fields do not reach the
  frontend (axios passes only the text).

## Owner replacement
Reason is mandatory (`reason` / `end_reason` on the queue row); taking from a driver who has an
order on the road needs `confirmRoadOrders` (the dialog previews the count from
`useDriversLive`, the server rechecks with 409). Both drivers are notified (`vehicle_assigned`,
`vehicle_taken` + reason). `source` on the row: `self` | `request` | `manager`.
- **Permanent driver** (`vehicles.default_driver_id`) — one permanent vehicle per driver; in the
  morning their own vehicle is first and needs no request (`POST …/defaults`).
- **«Kechasi haydovchida qoladi»** (`vehicles.keeps_overnight`) — a driver who takes it home: the
  assignment is NOT closed at day end (`closeStaleAssignments`) or at «Ishdan ketdim»
  (`closeOpenVehicleShift(..., 'dayEnd')`), is not in the «bazaga qaytmadi» list, and the evening
  drive is written to that driver. «Topshirish» (`explicit`) always closes. An unmarked
  vehicle taken home gives the evening «bazaga qaytmadi» signal (correct).
- **A silent tracker's old point is NOT proof** (`trackerIsStale`: offline over 30 minutes or no
  message for 3 hours) → `presence = 'stale'`, block `trackerStale`, with a request. The
  criterion is the tracker's CONTACT, not point age: an online tracker on a standing vehicle sends
  little, and that is normal.
- **A vehicle with an order on the road cannot be left** (`leaveBlock`): «Topshirish», «Mashinasiz»
  and moving/requesting another vehicle — the carpet is in this vehicle. The block
  `roadOrders` is not lifted by a request (`blockAllowsRequest`); the way out is finishing the order
  or an owner replacement. A BROKEN vehicle is the exception
  ([logistics/vehicle-breakdown.md](../logistics/vehicle-breakdown.md)). «Ishdan ketdim» in attendance does not obey this.
- **Assignment TRACE** (`vehicle_assignments`: `start_check`, `start_distance_m`, `end_source`,
  `end_lat/lng`, `end_away_m`, migration `1792890000000-VehicleAssignmentAudit`):
  the position check at taking (`skipped` — no tracker, not checked) and the handover position
  (tracker, else phone; distance from base — `VehicleZoneService.awayFromBase`). A handover
  outside the base → `vehicle_released_away` («muammo», `VEHICLE_MANAGE`; not for a «kechasi uyda»
  vehicle, i.e. `keeps_overnight`). In «Kim haydadi» the trace is a chip (`shiftTrace`, web and mobile):
  suspicious yellow, the rest muted.

## The driver chooses — «Bugun qaysi mashinadasiz?» (web AND mobile, one rule)
`GET|POST /vehicles/mine`, `POST /vehicles/mine/release`.
- Asked once, after the day's FIRST WORK action (`announceWorkStarted` in the shared api layer — the
  same signal as attendance); does NOT block work.
- Whether to ask is decided on the server (`shouldAskVehicle`): a vehicle exists, no open
  assignment, and no answer today (`users.vehicle_answered_on` — «Mashinasiz» is also an
  answer, else web and phone would ask repeatedly).
- The last driven vehicle is preselected (`suggestVehicleId`); a busy vehicle can also be chosen
  (who is driving is recorded and moves to them); a «Mashinasiz» option (own car /
  on foot) exists — else people would pick a false vehicle. The order is shared
  (`orderPickOptions`).
- **Dialogs take TURNS** (`holdWorkNudge` / `whenWorkNudgeIdle`, `work-start-nudge.ts`): if the
  attendance dialog is open, the vehicle question shows after it closes.
- On the tasks screen top: «Bugungi ishim» — vehicle and TRIP in ONE card (`MyVehicleStrip` +
  `DriverTripBar embedded`, web and mobile; before, two panels filled the top). The vehicle row
  is compact (name, number, «08:10 dan beri»); tapping opens a SHEET: «Boshqa mashinaga o'tish»,
  «Mashinani topshirish» (with confirm). There is NO separate page (the vehicle is asked at work
  start; drivers do not enter a page); requests (sent / received) stay open on the card.
- An un-handed-over assignment closes ITSELF at the END of that day (`closeStaleAssignments`, every
  10 minutes) — else tomorrow's «kim haydadi» would be false.
- Screens: driver — `VehiclePickDialog` / `VehiclePickSheet` (self-takable → «Olish», busy/foreign →
  «So'rov yuborish» + note, blocked → the reason) and «Mashinam» with the request they sent and
  those received («Berdim» / «Rad etish»); owner — the permanent driver on the vehicle page, open
  requests («Tasdiqlash»), the replace dialog with a reason. Status text in ONE place
  (`modules/driver-tracking/utils/vehicle-handover.ts`, web and mobile). Setting: «Qoidalar →
  Mashina olish» ([rules-zones-report.md](rules-zones-report.md)).

## «Ishdan ketdim» also closes the vehicle assignment (the single owner of this rule)
The self-marked check-out in attendance (`AttendanceService.mark`, `direction === 'out'`). ONE
function with «Topshirish»: `driver-tracking/vehicle-shift.ts` → `closeOpenVehicleShift`,
which also clears today's «qaysi mashinadasiz?» answer — when the person returns and starts work the
question appears again. A plain function, not a Nest service: attendance cannot import
`DriverTrackingModule` (Orders → Attendance → … a cycle). A check-out the owner entered by hand for
a past day does NOT touch today's assignment. Guard: `vehicle-shift.spec.ts`.
The trip side: [logistics/trips-duty-screens.md](../logistics/trips-duty-screens.md).
