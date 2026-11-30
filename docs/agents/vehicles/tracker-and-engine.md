# Vehicle GPS tracker pipeline and remote engine control

Applies to: `backend/src/modules/driver-tracking/vehicle-tracking*.ts`, `backend/src/modules/driver-tracking/vehicle-engine*.ts`, `backend/src/modules/driver-tracking/traccar-command.client.ts`, `backend/src/entities/vehicle*.ts`, `deploy/traccar.xml`, `deploy/tracker-relay.mjs`, `frontend/src/modules/driver-tracking/utils/vehicle-state.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-engine.ts`, `frontend/src/components/vehicles/VehicleEngineDialog.tsx`, `mobile/src/features/vehicles/VehicleEngineCard.tsx`
Guard specs: `backend/src/modules/driver-tracking/vehicle-tracking-rules.spec.ts`, `backend/src/modules/driver-tracking/vehicle-engine-rules.spec.ts`, `backend/src/modules/driver-tracking/traccar-command.client.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-state.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-status.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-engine.spec.ts`
Last verified: 2026-11-30

Vehicles are tracked 24 hours by a GPS tracker. Phone-based driver tracking is separate:
[logistics/driver-tracking-map.md](../logistics/driver-tracking-map.md).

## Pipeline
tracker (SIM, 4G) → **Traccar** (`deploy/docker-compose.yml`, `deploy/traccar.xml`; port 5013 — H02,
SinoTrack ST-901) → internal network
`POST /vehicle-tracking/traccar` (JSON forwarding, secret header `X-Tracker-Secret` =
`TRACKER_SECRET`) → `vehicles` (`last_*` = last position) +
`vehicle_location_points`.
- We do NOT write the protocol ourselves: Traccar understands 200+ devices, another brand changes no
  code. Manual device registration in Traccar is
  not required (`registerUnknown`); the vehicle is found in Cleanet by `tracker_id` (the «ID» on the
  label); an unknown tracker is silently dropped.
- With `TRACKER_SECRET` empty no point is accepted and the dialog says «serverda yoqilmagan».
- Traccar's database is a SEPARATE Postgres database and its points are only a buffer
  (`database.historyDays` 7, not backed up; login/password come from the environment, `DATABASE_USER/PASSWORD`; on an existing server a one-off `traccar-db` service creates the second database and leaves an existing one alone; the original is in the Cleanet
  database) — details in `deploy/traccar.xml` and `deploy/GPS-TRACKER-SERVER.md`. H2 is deliberately
  not used (it grows and is not backed up).
- **Two-way relay** (`deploy/tracker-relay.mjs`, agreed with the owner): the tracker packet goes to
  Traccar AND to `TRACKER_MIRROR` (SinoTrack); commands from
  BOTH reach the tracker, so the SinoTrack app still controls the engine, speed alarm and password.
  An action made from SinoTrack is NOT written to the Cleanet
  log (`onCommandResult` ignores a reply with no pending command). The address comes from the
  tracker's `RCONF` reply (ST-901M: `45.112.204.246:8090`); after
  a `.env` change run `up -d`. Setup details: `deploy/GPS-TRACKER-SERVER.md`.
- Points are kept 30 days (`VEHICLE_HISTORY_DAYS`), events 365 (`VEHICLE_EVENT_RETENTION_DAYS`);
  `purgeExpired` in `vehicle-tracking.service.ts`.

## What a vehicle is, and is not
- The «Faqat yo'lda» («only on the road») tracking rule does NOT apply here: a tracker watches company property, not
  a person, and works 24 hours (recommended to the owner; if asked
  otherwise the decision is in `liveRows`).
- **The tracker is OPTIONAL and NOT a field of the vehicle** — an installation record
  (`vehicle_trackers`, `VehicleTracker`: device ID, SIM number,
  `installed_at` / `removed_at`). An open row = installed now; replacing or removing a tracker
  closes the old row (history stays), the last position is cleared. One
  device = one open row platform-wide (unique index). A Traccar point is written through the OPEN
  installation — a removed device's point is not accepted.
- **A vehicle without a tracker is NORMAL** (`noTracker`): not on the map, «Trackersiz» in the list,
  the driver assignment works, it does NOT enter «Diqqat kerak».
  «Ulanmoqda» (tracker present, no signal yet) is normal in the first 24 hours too
  (`TRACKER_CONNECT_GRACE_MS`), after that — attention. Before, no tracker counted as «attention» —
  the owner
  showed this as disorder. The state rule and the filter count live in ONE place
  (`vehicle-status.ts`).
- **Archive, no delete** (`vehicles.archived_at`, `POST /vehicles/:id/archive|restore`): the driver
  assignment closes, the tracker is removed, the route and driver
  history stay. There is NO `/vehicles/archive` route — archived vehicles are opened through the
  archive dialog «Arxivdagi mashinalar» (`VehicleArchiveDialog`, `VehiclesPage` `panel='archive'`).
  Screens: [ui-detail-map.md](ui-detail-map.md).
- Permission `VEHICLE_MANAGE` is in [rules-zones-report.md](rules-zones-report.md).

## What the tracker gives — two directions
1. Position (`POST /vehicle-tracking/traccar`): position, speed (knots → m/s: Traccar speed is in
   KNOTS), course, ACC, spare battery %.
2. EVENT (`POST /vehicle-tracking/traccar/event`, Traccar `event.forward`, same secret): into the
   `vehicle_events` log — `powerCut` (someone may have unplugged the tracker), `sos`,
   `overspeed`, `vibration`, `lowBattery`, `offline` / `online` (`parseTraccarEvent`,
   `VEHICLE_EVENT_KINDS`). Ignition and motion events are deliberately NOT recorded — they
   are computed from points.
- Device state sits in the tracker row (`last_message_at`, `offline_since`, `power_cut_at`,
  `battery_level`) and the panel's «Qurilma» section. Events are kept 365
  days as evidence.
- The day's figures come from points (`drivingStats`: driven / IDLE / engine minutes — `null` when
  ACC is not connected: "0" would lie; `findStops`: stops ≥ 5 minutes
  `MIN_STOP_MINUTES`, a gap of few sent points counts inside a stop) — in the `history` response as
  `stats`, `stops`, `events`. Messages: [rules-zones-report.md](rules-zones-report.md).
- Points: a duplicate is not written (`(vehicle_id, recorded_at)` unique,
  `UQ_vehicle_location_points_time`, `orIgnore`); an old late point from the device's memory does
  not
  move `last_*` back (`isNewerFix` + the database condition); `valid: false` (GPS found no position)
  is not written.

## One driver — ONE position source (`vehicleCoversDriver`, agreed with the owner)
- A driver WORKING in a tracker vehicle (open assignment + last signal newer than 15 minutes) →
  phone tracking stops: `GET /driver-tracking/me` → `track: false`,
  `POST /driver-tracking/points` writes nothing. Both together would give one person as two dots,
  two different km and a phone sitting for nothing; the tracker is more reliable.
- The section is named «Bitta haydovchi — bitta joy manbai» («one driver — one place source»): a driver in a tracked vehicle gets the place from the tracker, the phone is silent.
- The phone is a FALLBACK: a driver with no vehicle, a vehicle with no tracker, or a tracker silent
  for 15 minutes (`TRACKER_SILENCE_FALLBACK_MS`) turns it on by itself, and it
  stops by itself when the signal is back. The mobile app is unchanged — the decision is on the
  server.
- On the map the driver now at the wheel shows THROUGH THE VEHICLE (the phone point is not drawn —
  one person in two places), their orders on the vehicle row.
- **Phone fallback on the MAP too** (`phoneFallback`, `liveRows` → `phoneFallbacks`): in a tracker
  vehicle silent for 15 minutes, the driver phone's last point of today (if newer than the
  tracker's) — the vehicle marker at that place labelled «telefon orqali», in the list «Tracker jim — telefon orqali» (attention). The position decision is ONE function — `vehiclePosition`
  (both maps and the panel); never draw `v.last` directly.
- Why a suggestion "phone and tracker moved together" was deliberately dropped: [ADR
  0004](../../decisions/0004-logistics-vehicles.md) section B.

## Map/list state (`vehicleMapState`, `frontend/src/modules/driver-tracking/utils/vehicle-state.ts`)
A standing vehicle sending little is NORMAL, so «signal uzildi» only for a MOVING vehicle (10
minutes); silence older than one day is always «signal yo'q» (a
"was moving — signal lost" («yurib turgan edi — signal uzildi») from 41 hours ago misleads). Nothing is guessed.

## Remote engine block / resume
Tracker relay (ST-901: yellow wire → 12/24V relay → fuel pump) makes the vehicle unable to start. A
DANGEROUS action, so:
- **A separate permission** `VEHICLE_ENGINE_CONTROL` («Dvigatelni bloklash huquqi»), DELIBERATELY
  separate from `VEHICLE_MANAGE`: default owner only, in settings
  manager only (not the operator — dispatching does not require stopping a vehicle). Four hookups:
  `@RequiresAction` (`POST /vehicles/:id/engine`),
  `canControlVehicleEngine`, `vehicleEngineControllers`, the AI knowledge base. State is visible to
  EVERYONE who sees the vehicle (the operator: "why won't it start?" — «nega o't olmayapti?»).
- **The decision is a pure function** — `driver-tracking/vehicle-engine-rules.ts`
  (`engineCommandBlock`, `engineState`; the web dialog `utils/vehicle-engine.ts`, same numbers —
  guard):
  reason is mandatory (min 3 characters); the tracker is connected (reported within 5 minutes, not
  offline); last position newer than 5 minutes; < 5 km/h = standing;
  5–20 km/h only with a DELIBERATE confirm (`confirmMoving`; theft: slowing at a traffic light); >
  20 — REJECT (the tracker would not do it either, and the command would sit
  as a false "sent"). Repeated block only when no reply came. RESUME is always allowed.
- **The command is NOT queued** (`noQueue`, `TraccarCommandClient`): a block that runs late after
  reconnect would stop the vehicle at an unknown time and place. If the
  tracker is not connected — the SMS path.
- **State is NOT stored on a column** — taken from the last non-failed row of
  `vehicle_engine_commands` (append-only; a failed one is also traced as `failed`):
  `stopPending` → when the tracker's reply arrives (`commandResult`, `event.forward`) `blocked`; no
  reply in 3 minutes → `stopNoReply` («javob bermadi», repeat by SMS is offered).
  Resume does NOT say «yoqildi» without confirmation.
- **"Reply" = the command REACHED the tracker, NOT that the pump is cut:** the screen says «Tracker
  bloklash buyrug'ini qabul qildi» (before «Dvigatel bloklangan» — a user tried
  to start a vehicle shown as blocked), the tracker's own reply text («Tracker javobi: …»,
  `last.result`) and the hint «o't olmasligini tekshiring — o't olsa rele ulanmagan bo'lishi mumkin» (web and mobile). Why: ADR section E.
- **SMS is an EQUAL fallback:** the dialog shows the `940`+password / `941`+password command, the
  SIM number and an `sms:` link; «SMS yubordim» is logged as `manual`
  (`blockedSms`). The password is not stored. The ST-901 ACCEPTS `S20` over GPRS — verified on a
  real device (2026-10-25): the reply is `S20,OK,<time>` (source form `S20,OK,<vaqt>`). «OK» only means the
  tracker's relay output is on; if the vehicle still starts, the relay (yellow wire) is not wired to
  the fuel pump — an installation matter, not software.
- The status line tells the operator to check whether it fails to start («o't olmasligini tekshiring — o't olsa rele ulanmagan bo'lishi mumkin»: if it DOES start, the relay may not be wired).
- `TRACCAR_API_TOKEN` (= Traccar `web.serviceAccountToken`) empty on the server → GPRS is closed
  (`setup.engineGprs`), SMS only. The device is found by ID in the UNFILTERED
  list `GET /api/devices?all=true`. Trackers register themselves (`registerUnknown`) and are
  assigned to nobody: a parameterless request AND one with a `uniqueId`
  filter (Traccar then ignores `all`) came back empty and an online tracker was rejected as
  «serverda hali ko'rinmagan» (409) — fixed twice. When not found, the log
  says how many devices came back (0 — the token is not admin). Guard:
  `traccar-command.client.spec.ts`.
- Notification `vehicle_engine_stopped` / `_resumed` (+ `_sms` text) — no level, to the permission
  holders and the driver now at the wheel, not to whoever acted. The day
  timeline shows every attempt (who, why, result). FULL on mobile too
  (`features/vehicles/VehicleEngineCard.tsx`, the web dialog's rules): during a theft the owner is
  on the phone.
- «Bloklash» is in the «⋯» menu, not a big button (a rare dangerous action must not catch the eye
  daily); when blocked / waiting for a reply the card is coloured and a big
  «Dvigatelni yoqish» shows. Why: ADR section D.
