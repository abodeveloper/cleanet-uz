# 0004 — Logistics and vehicles decision log

- Date: 2026-11-30 (log assembled; each decision carries its own date where it was known)
- Status: accepted
- Decided by: project owner — the decisions below were agreed with the owner during the
  work; "the owner" quotes come from those conversations

Rules live in `docs/agents/logistics/` and `docs/agents/vehicles/`; this file keeps the
WHY and the rejected variants so nobody re-proposes them. One `##` section per decision.

## A. Maps: internal OpenStreetMap, external «Yo'l» button defaults to Yandex

### Context
Drivers in Uzbekistan mostly use Yandex navigation; the «Yo'l» button used to open Google.
The question came up whether the internal maps should also move to Yandex.

### Decision
`companies.navigation_app` defaults to `yandex` — a DELIBERATE exception to the "defaults
are today's behaviour" rule, agreed with the owner. The button is only a LINK to an external
app, so there is no key, limit or licence. The internal maps stay on OpenStreetMap / Leaflet
(`FleetMap`).

### Rejected alternatives
- Moving the internal map to Yandex: the free Yandex API is forbidden for commercial use and
  for systems behind a login, a paid licence is about 195 000 ₽/year, and every map component
  would exist in two copies.
- Keeping Google as the default: it contradicts what drivers actually use.

### Consequences
Defaults differ from "today's behaviour" in this one setting. Links are built in one file
(`frontend/src/lib/geocode.ts`), guarded by `navigation-links.spec.ts`.
Rule: [pin-source-and-service-area.md](../agents/logistics/pin-source-and-service-area.md).

## B. Driver position: only on the road; phone silent in a tracker vehicle

### Context
Tracking a driver's phone all shift would also follow them at home. Before the fix, an order
handed to the workshop kept the driver "on the road" forever when the workshop did not confirm
intake (the phone tracked even at home). A tracker and a phone together drew one person twice.

### Decision
"Variant A" (agreed with the owner): track ONLY while on the road (`driverRoadOrders`, the same
filter as the task list); workshop-handed (`pending_intake`) and «qaytardim» orders are not on the
road. A driver working in a tracker vehicle is covered by the tracker (`vehicleCoversDriver`); the
phone is a fallback after 15 minutes of tracker silence (`TRACKER_SILENCE_FALLBACK_MS`). The vehicle
alerts are keyed by EVENT (`logisticsAttentionClaimKey`: driver state once a day, an order with its
stage, a pause with its start time). The driver's vehicle has no separate page: it is asked at work
start and shown in «Bugungi ishim» (`MyVehicleStrip`).

### Rejected alternatives
- "Variant B" — the whole shift: privacy and battery cost, and phone-at-home noise.
- Suggesting "phone and tracker moved together" and taking the phone then: it would require both
  sources always on; the driver chooses their vehicle themselves anyway. Removed on purpose.
- Notification key only `driverId`: «joy kelmayapti» went to each driver once in their life.
- A separate vehicle page for the driver: drivers never open it.

### Consequences
The decision is on the server; the mobile app did not change. Switching to "variant B" changes one
place (`driverRoadOrders`).
Rules: [driver-tracking-map.md](../agents/logistics/driver-tracking-map.md),
[tracker-and-engine.md](../agents/vehicles/tracker-and-engine.md).

## C. One map component for the dispatcher and for the vehicles

### Context
The logistics map was a separate old map that lacked every improvement made on «Mashinalar»:
smooth gliding, cards, place names, «● Jonli». The owner rejected it.

### Decision
`DriversMap` is `FleetMap` plus a `dispatch` layer (`MapPerson`, `MapTarget`, `MapLink`).
Logistics-specific drawing goes into `dispatch`; no second map is written.

### Rejected alternatives
A second, logistics-only map component: improvements would have to be made twice and drift apart.

### Consequences
Any map improvement reaches both screens. One map in the menu («Logistika → Xarita»).

## D. Vehicle screens: UI decisions and rejected variants

### Context
Most vehicle-screen decisions came from the owner's reactions to concrete screens.

### Decision
- Vehicles section: a table (`VehicleTable`) + `PageHeader` + four `MetricCard`s, a separate detail page
  (`VehicleDetailPage`); dialogs for edit, tracker, driver, rules, archive. Edit and tracker are
  SEPARATE dialogs (the old one dialog opened for both — "does not address its task").
- Vehicle detail: NOW and DAY HISTORY never mix (before, the day picker stood mid-column and yesterday
  sat next to today's driver and marker); structure in `VehicleDetailBody`.
- «Bloklash» in the «⋯» menu, not a big button; a blocked state shows a coloured card and a big
  «Dvigatelni yoqish».
- The button names its action: `vehicles.driverAction.*` («Haydovchi belgilash» / «Haydovchini almashtirish»).
  A lone «Almashtirish» next to «Trackerni almashtirish» did not say what changes (the owner).
- Timeline rows are icon + MARK (coloured circle, title, time, chips) — before, one string
  «To'xtash · 30 daqiqa · dvigatel yoniq» broke «km/soat» across lines (`vehicle-timeline.ts`).
- Vocabulary: only an AMBIGUOUS word is replaced (the owner: «Salt turish» unclear; but «Onlayn / Oflayn»,
  «Yurgani», «Yo'lda», «Xronologiya», «Tebranish» are clear and must stay). The list is in
  [ui-detail-map.md](../agents/vehicles/ui-detail-map.md).
- Map pattern (SinoTrack; the owner: "ugly after the arrow", "replay is not well built", "the route is not
  drawn well", "it says where it is — village, mahalla", "speed and battery on hover"): route by speed,
  place in words.
- Marker is a CIRCLE (`vehicleTooltipHtml`, `formatPlate` plate under it); a square with a glued triangle must not return.
- Map inside a Card with a margin (`Card p-1.5` + `ring-1`): a borderless map merged into the page background.
- Controls: ONE column top-right; «▶ Qayta ko'rish» alone top-left.

### Rejected alternatives
- Three rejected arrangements of the vehicle page: a modal inside the map; list + a separate page;
  map + right panel (list, vehicle and form in one narrow panel — "confusing, everything crammed into one
  place, it should be a table").
- A legend that adapts to the map (the reference looked different every day).
- Playback speed labels «Sekin / O'rta / Tez» (clash with the map's «Sekin (tirbandlik)»).
- A grey «A · B · C» hover string; a rename of every term at once.

### Consequences
Rules are in the vehicle docs; this section is only the reasoning. The copy rules of
`cleanet-copy` also apply to these texts.

## E. Engine block: a "reply" is not "blocked"; GPRS and SMS; no command queue

### Context
Blocking the engine is dangerous. A user once tried to start a vehicle the screen showed as
"Dvigatel bloklangan" and it started. The relay (yellow wire) may simply not be wired to the fuel pump.

### Decision
- A tracker "reply" means the command REACHED the tracker, not that the pump is cut: the screen says
  «Tracker bloklash buyrug'ini qabul qildi», shows the tracker's own reply and «o't olmasligini tekshiring».
- SMS (`940`+password / `941`+password) is an EQUAL fallback. The ST-901 accepts `S20` over GPRS —
  verified on a real device on 2026-10-25 (reply `S20,OK,<time>`).
- `TRACCAR_API_TOKEN` requires an UNFILTERED device list (`GET /api/devices?all=true`): trackers register
  themselves and belong to nobody, and a filtered request came back empty — the online tracker was rejected as
  «serverda hali ko'rinmagan» (409). Fixed twice.
- The command is never queued (`noQueue`): a delayed block would stop the vehicle at an unknown time and place.

### Rejected alternatives
"Dvigatel bloklangan" as soon as the reply arrives (false certainty); queueing for a disconnected tracker.

### Consequences
State is derived from `vehicle_engine_commands`, not a column. Guards: `vehicle-engine-rules.spec.ts`,
`traccar-command.client.spec.ts`. Rule: [tracker-and-engine.md](../agents/vehicles/tracker-and-engine.md).

## F. Vehicle ↔ driver: self-take, request, reason; zones are circles

### Context
The owner: "the driver can be changed from anywhere, nothing is taken into account". Before, a driver took a busy
vehicle with a carpet on the road, claimed any vehicle from home, and the owner swapped without a reason.
A vehicle is driven by several people in a day and when a driver is sick another takes it.

### Decision
- Samsara / Wialon / Fleetio pattern: self-take only next to the vehicle, otherwise a request; the owner replaces with a
  mandatory reason. The driver link is a TIME LOG (`vehicle_assignments`), not a `driver_id` column.
- The self-take radius defaults to 300 m (`presenceRadiusM`) — an exception to "defaults are today's behaviour".
- Zones (`vehicle_zones`): shape is a CIRCLE; the only message is the evening «bazaga qaytmadi»; the «Sex» zone comes from the
  workshop point by itself (agreed with the owner).

### Rejected alternatives
A polygon zone; a notification on every enter/exit (all-day noise); a permanent vehicle–driver binding.

### Consequences
Queue changes all go through `assignInTx` under the vehicle lock. Rules:
[assignment-handover.md](../agents/vehicles/assignment-handover.md),
[rules-zones-report.md](../agents/vehicles/rules-zones-report.md).

## G. The agreed time is a RANGE, not a point

### Context
Customers say «kun davomida», «soat 14 gacha», «2 bilan 5 orasida». The old single hour field made the operator type a
random hour: a «kun davomida» order set to 10:00 and visited at 15:00 counted as "5 hours late" in logistics, the
on-time report and AI analysis.

### Decision
A range with lateness from the END (Onfleet `completeAfter/Before`, Routific, Yandex Routing, Urbantz all do so):
`*_scheduled_at` start, `*_window_end`, `*_window_kind`.

### Rejected alternatives
A point with a fixed grace; a guessed hour for «kun davomida».

### Consequences
Every lateness calculation uses `windowDeadline`; ordering is by the deadline. Rule:
[time-windows.md](../agents/logistics/time-windows.md).

## H. Driver screens: «Hozir» / «Reja», route display, card text

### Context
The driver thinks "what do I do now", not "which stage". The old screens were Pickup/Delivery tabs with 10 stage tabs; the
first «Hozir» variant (four numbers + a five-stage line + three tabs) was cancelled on 2026-11-12 because the
«Yetib keldim» button sat at 1286 px on a phone, off-screen.

### Decision
- «Hozir» and «Reja» without type tabs (2026-10-30, agreed with the owner); «Hozir» is ONE question (2026-11-12) — `DriverWorkBar` +
  `DriverRouteView view="work"`.
- Day stages as one sequence (the owner rejected "plan and now are both confusing") — `driverFlowStep`, `useDriverFlow`; the web bar
  `DriverFlowBar` was later removed from the screen, the hook stayed.
- The route header is a plain sentence, rules on separate lines (`routeHeadline`, `routeFacts`); the order is never attributed to
  anyone («o'zingiz belgilagansiz» would be false when the system numbered it).
- Card text counts ORDERS, not carpets (`workshopStopLine`) — the owner called the old text confusing.
- Collapsed route cards (`DriverStopCompact`): the owner's chosen variant (~5700 px → ~2100 px for eight stops); a plain arrow
  (`ExpandToggle`); hover only a shadow.

### Rejected alternatives
- Header shorthand «7 manzil · ≈57 km · oxirgisiga ~00:37» and one crammed line «Sexdan hisoblandi · har manzilda ~10 daqiqa ·
  km — oldingi manzildan» ("not understandable"); removing the data (the "where from" matters).
- «Yo'l: 60,4 → 59,9 · oxirgisiga: 01:07 → 01:07» as an optimisation result.
- Sequential day sections instead of day chips ("not good").
- A framed or round hover, two big ↑↓ + the word «Ochish», a framed vertical ↑/↓ group + a round arrow; a hover that greys the
  background (the card would merge into the page) or changes the border colour (the urgent/express red/yellow line would vanish — a real bug).

### Consequences
Rules: [trips-duty-screens.md](../agents/logistics/trips-duty-screens.md), [route-plan.md](../agents/logistics/route-plan.md).

## I. Dispatch model: method, WHO GAVE IT, constraints never stop a person

### Context
The pool was a "first to press wins" race, the message went to ALL drivers, and the delivery pool was silent.

### Decision
- Method is a company setting: `manual` (default) / `suggest` / `auto` (`companies.dispatch_rules`).
- Constraints bind only the system plan, never a person — the owner: "force majeure happens, work must not be blocked".
- WHO GAVE IT (`*_assign_source`: `manual` | `auto` | `claim`) is the center of the rule: a dispatcher's assignment is never
  silently undone.

### Rejected alternatives
Hard hour limits that block a driver or a dispatcher; the old race.

### Consequences
Rule: [dispatch-assignment.md](../agents/logistics/dispatch-assignment.md). Guard: `dispatch-rules.spec.ts`,
`order-dispatch.int.spec.ts`.

## J. Menu: «Sex» (carpet inside the workshop) vs «Logistika» (between workshop and customer)

### Context
2026-11-02 split: intake, returned and workshop handout sat in «Logistika», so a workshop employee looked for their job in two menus.

### Decision
2026-11-12 (agreed with the owner, REPLACES the 2026-11-02 split): «Sex» = carpet inside the workshop; «Logistika» = carpet between the workshop and
the customer; one map. The logistics structure of 2026-11-02 (job / carpet place / driver state / who holds it) still holds.

### Rejected alternatives
Intake pages split by the carpet's FATE (a receiver can change the fate and the order would jump from page to page) — they split by where it came from.

### Consequences
Rule: [desk-menu-demand.md](../agents/logistics/desk-menu-demand.md). Guard: `lib/logistics-menu.spec.ts`.

## K. Customer pin source (approximate vs exact); no place asked from the customer during intake

### Context
Every map pin used to count as exact; a street picked from search placed the pin in the MIDDLE of the street, and visit proof and
the «joy mos emas» mark worked on that guess.

### Decision
The pin's SOURCE is recorded; approximate pins never prove a visit. A pin from the office is usually a guess ("I only marked a slightly
different place — that does not mean exact"); the operator may deliberately mark it «Aniq joy deb belgilash» ("the operator can also enter an exact
address"). The DRIVER marks the exact place at the door. On 2026-11-11 the owner decided the bot does NOT ask the customer for a place during intake:
on the phone the operator saying "open the bot" prolongs the call, the button would exist only for bot-connected customers, and the driver knows the exact address.

### Rejected alternatives
«Mijozdan botda so'rash» — built and REMOVED; do not return. An operator confirm step for another person's pin («Nuqtani tasdiqlash») — removed.

### Consequences
Rule: [pin-source-and-service-area.md](../agents/logistics/pin-source-and-service-area.md). Guard: `pin-source.util.spec.ts`.

## L. Service area: a circle, limits the customer channel, never staff

### Context
Address search for «Navoiy ko'chasi» returned another city's street and the bot accepted a location from anywhere.

### Decision
Pattern taken from CleanCloud, Housecall Pro, Shopify and Redbox docs (2026-11-11): the area limits the CUSTOMER channel; a job a staff member opened by hand
is only warned about. Shape — one circle around the workshop point; a drawn shape and several zones are deliberately absent.

### Rejected alternatives
Postcode areas (not used in Uzbekistan); drawn polygons; zone-based price / road fee (a separate decision); blocking staff.

### Consequences
`outside: flag | reject` per company. Rule: [pin-source-and-service-area.md](../agents/logistics/pin-source-and-service-area.md).
