# Vehicle notifications, rules, zones and the monthly report

Applies to: `backend/src/common/settings/vehicle-rules.ts`, `backend/src/modules/driver-tracking/vehicle-notifier.service.ts`, `backend/src/modules/driver-tracking/vehicle-zone*.ts`, `backend/src/modules/driver-tracking/vehicle-report.service.ts`, `backend/src/entities/vehicle-zone.entity.ts`, `backend/src/entities/vehicle-day-stat.entity.ts`, `frontend/src/components/vehicles/VehicleRulesDialog.tsx`, `frontend/src/components/vehicles/VehicleZonesDialog.tsx`, `frontend/src/components/vehicles/VehicleReportView.tsx`, `frontend/src/modules/driver-tracking/utils/vehicle-report.ts`
Guard specs: `backend/src/common/settings/vehicle-rules.spec.ts`, `backend/src/modules/driver-tracking/vehicle-zone-rules.spec.ts`, `backend/src/modules/driver-tracking/vehicle-rules.dto.spec.ts`, `backend/src/modules/driver-tracking/vehicle-tracking-rules.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-report.spec.ts`
Last verified: 2026-11-30

## Permission `VEHICLE_MANAGE` («Mashinalarni boshqarish huquqi»)
Default owner + manager, the operator through settings. Covers: add, edit, archive, assign a driver,
rules and the recipients of vehicle notifications. Viewing — whoever sees
logistics; a driver always chooses their own vehicle
([assignment-handover.md](assignment-handover.md)). The four hookups of a configurable action are
the cross-cutting rule in
`AGENTS.md`; here the recipients are `NotificationRecipientsService.vehicleManagers` and the menu
gate is `canManageVehicles`. The separate engine permission is in
[tracker-and-engine.md](tracker-and-engine.md).

## Notifications (`VehicleNotifier`, topic `vehicles`)
Audience — `VEHICLE_MANAGE` holders, NOT the operator (they do not decide on vehicles; the owner
pointed out "why to the operator?" — «nega operatorga?»). The messages and rules are described under «Mashina xabarlari va qoidalari» («Vehicle messages and rules»).
- ALWAYS delivered (no level — a theft/abuse sign): `vehicle_power_cut` (Traccar `powerCut` event;
  an event older than 1 hour sends nothing) and `vehicle_after_hours`.
- «Muammo» level (`watch`): `vehicle_offline` (`offline_since` over 1 hour — the scheduler every 5
  minutes, one per silence), `vehicle_overspeed` (+ an EXECUTOR copy to the driver
  THEMSELVES), `vehicle_driver_conflict`.
- When another person takes a vehicle (`assignInTx` → `AssignChange`): `vehicle_taken` to the
  displaced driver; to the owners ONLY if they are on the road (`driverRoadOrders` > 0) — an
  ordinary swap would be noise. Sent AFTER the commit; if it fails the queue does not roll back.
- Engine messages: [tracker-and-engine.md](tracker-and-engine.md).

## Company rules (`companies.vehicle_rules`, `common/settings/vehicle-rules.ts`, `GET|PUT /vehicles/settings`)
UI: «Qoidalar» on the vehicles page → `VehicleRulesDialog`. Four blocks (`DEFAULT_VEHICLE_RULES`):
- `afterHours` — «Ish vaqtidan tashqari harakat» (own hours — DELIBERATELY separate from attendance:
  a driver leaves earlier, and a company without attendance has none at all;
  default off, `07:00`–`21:00`);
- `speedLimit` — «Tezlik chegarasi» (20–200 km/h, default off, 80);
- `returnToBase` — «Kechqurun bazaga qaytmadi» (default off, time `21:00`);
- `assignment` — `presenceRadiusM` (default 300; 0 = off, otherwise 100–2000 m) and `requestTtlMin`
  (default 30; 5–240): ALWAYS on (a deliberate exception to "defaults are today's
  behaviour"), see [assignment-handover.md](assignment-handover.md); in the dialog «Qoidalar → Mashina olish».
- The three alert rules are OFF by default. The verdict is a pure function (`judgeVehicleFix`, only
  when moving ≥ 5 km/h) run when a tracker point arrives (`checkFixAlerts`): a point
  older than 10 minutes sends nothing; speed — one per vehicle per 15 minutes, after-hours — one per
  day (claim key). A violation also lands in the timeline as an EVENT
  (`overspeed`, `afterHours` — the second is written by Cleanet, not the tracker).
- **Overspeed freezes the LIMIT into the event** (`vehicle_events.detail` = `speedLimit.kmh` at that
  moment): the screen says «43 km/soat · chegara 40 km/soat» (`overspeedText`, web and
  mobile). Taking the current setting would later show a contradiction like «43 · chegara 70». An
  event with no recorded limit (old / told by the tracker itself) shows the speed only.
  On mobile, tapping the notification opens that vehicle. Guard:
  `common/settings/vehicle-rules.spec.ts`.
- An old client does not send `returnToBase`: `saveSettings` takes an unsent rule from the stored
  value (optional in the DTO).

## Zones (`vehicle_zones`, `VehicleZoneService`, pure `driver-tracking/vehicle-zone-rules.ts`)
Agreed with the owner: shape — a CIRCLE (not a polygon), the only notification — the evening «bazaga
qaytmadi», the «Sex» zone comes from the workshop point BY ITSELF.
Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section F.
- Radius 30–1000 m (`ZONE_RADIUS_MIN_M`, `ZONE_RADIUS_MAX_M`), at most 30 per company (`ZONES_MAX`).
  «Baza» (`is_base`) — where the vehicle must stay in the evening.
- **«Sex» zone (`kind = 'workshop'`) — ONE per company, created BY ITSELF** (when a workshop point
  exists, on reading the list; unique index), always a base, not deletable,
  radius `WORKSHOP_ZONE_RADIUS_M` = 150. The centre is NOT stored — read every time from
  `attendance_rules.location` (the workshop point is the ONE place; description:
  [logistics/pin-source-and-service-area.md](../logistics/pin-source-and-service-area.md)); the
  screen shows only radius and name (`WorkshopLocationPicker pointLocked`). If the point moves,
  the old state (`vehicle_zone_states`) is cleared — no false «chiqdi».
- **Entered / left** on every tracker point (`onFix`, from `ingestTraccar`), into `vehicle_events`
  as `zoneEnter` / `zoneExit`, `detail` = the zone NAME at that time (history stays
  right after a rename). GPS wobbles at the edge, so `zoneStep`: enter = 2 consecutive points inside
  the radius; leave = 2 consecutive points OUTSIDE the radius by 30 m
  (`ZONE_EXIT_MARGIN_M`); the first observation gives no event; a late old point does not revert the
  state (`fix_at`). The event sends NO notification (noise all day) — an ordinary
  timeline row («Sex hududiga kirdi»), not a «!» on the map.
- **«Kechqurun bazaga qaytmadi»** — `vehicle_rules.returnToBase`: every 10 minutes, within 3 hours
  after the time (`isReturnCheckTime`; past midnight → that evening, `returnCheckDay`):
  a tracker vehicle's LAST position is inside no base (30 m reserve) → ONE message per company
  `vehicle_not_returned` (no level, to `VEHICLE_MANAGE` holders; the list in `data.people`, each row
  with distance from base and the stale-signal time). All on base → no message and rechecked during
  the window (a later departure shows too); once sent, one per day (claim). A company with no
  base gets no verdict — the dialog warns.
- Screen: «Hududlar» (`VehicleZonesDialog`, permission holders only); dotted purple circles on maps
  (web `FleetMap`, mobile `FleetMapView`), legend `zone`. Mobile is VIEW only.
  Guards: `vehicle-zone-rules.spec.ts`, `vehicle-rules.spec.ts`.

## Monthly report — from daily SUMS (`VehicleReportService`)
`GET /vehicles/report?month=`; page section «Xaritada | Hisobot» → `/vehicles/report`,
`VehicleReportView`.
- Location points live 30 days, but a month's figure is needed longer: a finished day is aggregated
  into `vehicle_day_stats` PER DRIVER (`driver_id` empty = nobody assigned): every night at
  01:30 (BEFORE cleanup — cron `30 1 * * *`, `materializePending`, the last 2 days again for late
  points) and the missing days when the report opens. Today is computed live, not stored.
- The split is a pure function (`summarizeDayByDriver`): a point goes to whoever was driving then,
  km and time INSIDE a piece — a jump between two drivers is added to nobody; total = sum of
  rows.
- The report opens with a VERDICT («3 ta mashina 1 240 km yurdi» + violations,
  `vehicleReportVerdict`), then four figures and two tables (vehicles, drivers; unassigned km — a
  separate
  yellow row). Idle shows «—» when there is no ACC. Days before the calculation started are not
  guessed — `dataFrom` says it. Violations come from `vehicle_events` (365 days).
- Guards: `vehicle-tracking-rules.spec.ts` (`summarizeDayByDriver`),
  `frontend/src/modules/driver-tracking/utils/vehicle-report.spec.ts`.
