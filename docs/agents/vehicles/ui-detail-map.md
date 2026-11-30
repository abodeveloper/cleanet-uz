# Vehicle screens: list, detail page, map drawing, texts, place names

Applies to: `frontend/src/pages/vehicles/**`, `frontend/src/components/vehicles/**`, `frontend/src/modules/driver-tracking/utils/**`, `backend/src/modules/driver-tracking/geo-place*.ts`, `backend/src/modules/driver-tracking/geo.controller.ts`, `mobile/app/vehicles/**`, `mobile/src/features/vehicles/**`
Guard specs: `frontend/src/modules/driver-tracking/utils/route-style.spec.ts`, `frontend/src/modules/driver-tracking/utils/route-playback.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-timeline.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-attention.spec.ts`, `frontend/src/modules/driver-tracking/utils/vehicle-map-legend.spec.ts`, `frontend/src/modules/driver-tracking/utils/plate-number.spec.ts`, `frontend/src/modules/driver-tracking/utils/place-name.spec.ts`, `backend/src/modules/driver-tracking/geo-place-rules.spec.ts`
Last verified: 2026-11-30

Mobile is FROZEN (2026-11-01 — no new work); the mobile notes below are only for parity. Data rules
are in the sibling files ([tracker-and-engine.md](tracker-and-engine.md),
[assignment-handover.md](assignment-handover.md), [rules-zones-report.md](rules-zones-report.md)).

## The vehicles section («Operatsiyalar → Mashinalar»)
- Routes (`frontend/src/App.tsx`): `/vehicles` and `/vehicles/report` (`VehiclesPage`) and
  `/vehicles/:id` (`VehicleDetailPage`). Rules, zones and the archive are DIALOGS of the page
  (`panel` = `rules` | `zones` | `archive`) — there is no `/vehicles/archive` route. View: whoever
  sees the logistics map; add and edit: owner and
  manager (`canManageVehicles`).
- Same shape as other pages: `PageHeader` + «Mashina qo'shish» button, four `MetricCard`s — «Jami
  mashinalar», «Harakatda», «To'xtab turibdi», «Diqqat kerak» (a click FILTERS both the list and the
  map; count and filter come from one rule — `matchesVehicleFilter`), below two sections «Ro'yxat | Hisobot». The map is NOT here — it is «Logistika → Xarita» (one in the system); do not return a
  map
  to the main view.
- **The list is a TABLE** (`VehicleTable`: vehicle, state, who is driving, tracker; «⋯» at the row
  end — edit, attach tracker, change driver — «haydovchini almashtirish», archive). State and tracker are a coloured DOT
  (`StatusDot`):
  live states (moving, online, waiting for signal) blink (`animate-ping`, absent under
  `motion-reduce`), a problem is yellow and still; the tracker is a «● Onlayn / Oflayn» chip
  (`TrackerPill`); the vehicle icon is a
  circle (state colour; the arrow only on the map); an attention row has a light-yellow background.
  A row click opens the vehicle's OWN PAGE.
- Action dialogs live in ONE place (`VehicleActionDialogs`) — the table and the page both open it.
  **Edit and tracker are SEPARATE dialogs:** «Tahrirlash» is only name and number
  (`VehicleFormDialog`); «Tracker biriktirish / almashtirish» is its own (`VehicleTrackerDialog`:
  current tracker, new ID and SIM, «Trackerni yechish»). The tracker stays an optional step only in
  «Mashina qo'shish».
- State text is in ONE place (`modules/driver-tracking/utils/vehicle-status.ts`: `text` — full,
  `short` — list); the logistics map uses it too. On mobile and web the same shared functions
  (`vehicleStatus`, `vehicleDurationText`, `kmText`) make both say the same. The menu item shows
  only when `NavFlags.vehicles === true` (web and mobile — `MOBILE_NAV_FLAGS`,
  `mobile/src/lib/nav.ts`).
- Mobile (`mobile/app/vehicles/`): list (map + filter + state), vehicle (day: route on the map, four
  figures, timeline; driver and «Almashtirish»; device) and the monthly report — VIEW and driver
  change only;
  add / edit / archive / rules / tracker steps are on web (mobile says so openly). The map is
  Leaflet inside a WebView (`FleetMapView`, the same path as customer-location picking).
- Why this layout (three rejected arrangements): [ADR
  0004](../../decisions/0004-logistics-vehicles.md) section D.

## Vehicle detail page — NOW and DAY HISTORY, never mixed
Structure agreed with the owner (web `VehicleDetailBody`, mobile `app/vehicles/[id].tsx` — the same
order; web `VehicleDetailPage`: left the day's route on the map, right state, day figures, who is
driving, device). Before, the day picker stood mid-column, some blocks below showed the chosen day
and others the present; picking yesterday put «Hozir haydayapti» next to yesterday's list and the
map showed
yesterday's route with today's marker.
- **NOW** (independent of the day picker): state sentence → «Nima qilish kerak» if there is a
  problem → who is driving → engine.
- **«Nima qilish kerak» — from fact, no guessing** (`vehicleAttention`, web and mobile): power cut
  before silence → «kimdir o'chirgan bo'lishi mumkin»; cut while moving; battery was low; no other
  reason
  visible → «SIM'da internet/balans» + copy the SIM number. No problem → nothing is drawn. A call to
  the driver is NOT repeated on the card (it is in the driver row below). A tracker that has not
  sent a signal yet is not
  here (the connect steps explain).
- **DAY HISTORY** — the day picker is in the HEADER and affects only this section and the map:
  figures (one sentence for an idle day — `isIdleDay`), who drove, the timeline (more than 5 →
  «Hammasini ko'rsatish»).
  ‹ Bugun › goes back up to 30 days (`VEHICLE_HISTORY_DAYS`); «Kim haydadi» also follows the chosen
  day; a vehicle change returns the day to today.
- The day's four figures (`VehicleDaySection`, i18n `stat`): «Yurgani», «Yo'lda», «Dvigatel yoniq
  turdi» (yellow when over 30 minutes), «Harakat oralig'i» (`dayWorkSpan`: first trip start – last
  trip end; not point-based, the
  tracker sends at night too).
- In a past day there is NO live marker on the map — only that day's route and a label on top «Kecha · 23,4 km».
- The «Qurilma» block is CLOSED and opens only on a problem (`deviceNeedsAttention`: offline, power
  cut within the last day, battery < 20%). `power_cut_at` is not cleared — an old cut must not keep
  the section open forever.
- The button says what it DOES: «Haydovchi belgilash» (none) / «Haydovchini almashtirish» (one
  exists), `vehicles.driverAction.*`; a lone «Almashtirish» beside «Trackerni almashtirish» did not
  say what changes. With no driver
  the screen says WHY it matters (km is written to that person). The unassigned km row:
  [assignment-handover.md](assignment-handover.md).
- Timeline (`buildTimeline`, shared layer; no «onlayn» row — it only closes an offline): trip
  («08:05–08:42 · 11,8 km · eng yuqori 72 km/soat», `findTrips` — between stops, shorter than 0,3 km
  is not a trip), stop (yellow when the
  engine is on) and event in ONE time line. Row = icon + MARK: coloured circle (trip — primary, stop
  — grey, engine-on stop — yellow, block — red), title, time on the right, chips below (duration,
  «maks. 55 km/soat»,
  «Dvigatel yoniq turdi»). The list is NEWEST FIRST; the section title in i18n is still «Kun
  xronologiyasi» (a rename to «Voqealar ro'yxati» was never done — do not claim it).
  When collapsed (`collapseTimeline`, web and mobile) it shows the newest 5 IN SEQUENCE; the count
  of hidden attention rows sits on the button («Hammasini ko'rsatish (24) · 3 tasi diqqat talab
  qiladi», `hiddenNotableCount`,
  yellow) — attention rows jumping in from below broke the time.

## Map drawing (web `FleetMap`, mobile `FleetMapView` — one logic)
- **Legend «Belgilar» is ALWAYS full** (`MAP_LEGEND_VEHICLE` + `MAP_LEGEND_MARKS`; web panel
  bottom-left on the map — collapsible and remembered in the browser; mobile BELOW the map;
  `VehicleMapLegend`). A legend that
  adapts to the map was tried and rejected (the reference looked different each day, the meaning of
  «!» was known only when it first appeared). Hovering a mark (tapping on mobile) gives detail: stop
  time and duration, event
  name and time, A/B time, workshop. Group «Yurgan yo'li» (`MAP_LEGEND_ROUTE`).
- Mobile colours = web (`vehicle-colors.ts`): standing grey, no signal yellow, connecting blue;
  route green, «P» a white circle (before, mobile had another scheme — one legend meant two things).
- Route start **A**, end **B** (direction visible); B only for a past day (today the last point is
  the vehicle itself).
- «Butun yo'lni ko'rsatish» fits the DAY route only (today — with the current position); «Hammasini
  ko'rsatish» (the whole fleet + workshop) is only on the fleet map — before, the vehicle page also
  fitted
  the whole fleet and the workshop and the map jumped elsewhere. Extra room on the left for an open
  «Belgilar» panel.
- When the day changes the map refits to the new route (`routeKey`). Mobile `FleetMapView` does the same as the web
  map: persistent `markers`, `glide`, and a `lowzoom` class inside the WebView.
- Full screen (web — top-right button, Esc; portal into `body`, else the card's `sticky` layer would
  not cover the side menu; mobile — a corner button, a big sheet). The day label (`caption`) and
  «Belgilar» stay in full screen.
- **Live follow (today):** the day route refreshes every 10 s (a past day is not requested), its end
  joins the vehicle's current position (`liveRoute`) — else the marker detaches from the line and
  sits "ahead". A moving vehicle's marker
  has a course arrow (`course`); the «Kuzatib borish» button moves the map after the vehicle.
- **The route is coloured by SPEED** (`utils/route-style.ts`: `routeSegments`, `routeArrows`,
  `nearestRoutePoint`; one pure file used by web and mobile): segments on a white casing
  (`ROUTE_CASING_COLOR`):
  slow (< `SLOW_KMH` = 15 km/h) yellow, normal green, faster than the speed limit
  (`history.speedLimitKmh`; when the rule is off `DEFAULT_FAST_KMH` = 90) red. A white direction
  arrow about every 1 km — spacing by scale
  (400 m … 6 km) so a far zoom does not make a "barbed wire" («tikanli sim»); hovering the line shows «12:04 · 52 km/soat» (nearest point). Guard: `route-style.spec.ts`.
- Owner remarks that shaped the route and replay drawing: «strelkadan keyin xunuk» (ugly after the arrow), «Qayta ko'rish yaxshi qurilmagan» (replay is badly built), «yo'l yaxshi chizilmayapti — SinoTrack'da zo'r» (the route is not drawn well — great in SinoTrack), «hover'da tezlik, batareya» (speed and battery on hover).
- **Marker = a CIRCLE** with a rotating navigation arrow inside while moving, the vehicle icon when
  standing; under it the plate (`formatPlate`); hover → card (`vehicleTooltipHtml`). A triangle
  glued to a square must not return.
- **The map must not look "frozen" («qotib turibdi»)**: markers are created ONCE and glide to the new position over
  1,2 s on every refresh (10 s) — `glideMarker`, `GLIDE_MS` = 1200; a jump over 3 km (`GLIDE_MAX_M`
  = 3000) is immediate. The icon is swapped only
  when state/selection/direction changes (`iconKey`). Fleet map top-left «● Jonli · 4 soniya oldin»
  (`LiveBadge`, `liveUpdatedAt` = `dataUpdatedAt`; older than 1 minute → yellow «Yangilanmayapti»;
  its width is FIXED to the longest text so it does not wiggle).
  The initial fit is for VEHICLES only (a workshop in another city would shrink vehicles to dots).
  Below zoom 11 the plate is not written (neighbours overlap), always on the selected one.
- **Hover = our own CARD** (class `vehicle-tip`, `index.css`): name and plate, state as a coloured
  dot badge, rows with icons — place (street bold, mahalla grey), driver, battery (colour by %).
  Colours from theme tokens (dark mode: tooltip in card colour).
  Other marks (stop, event, A/B, route line, workshop, zone) use the SAME style — `mapTipHtml` +
  `MAP_TIP` (class `map-tip`). Do not return to a grey «A · B · C» string. The dispatch map uses
  `mapTipHtml` too (`DriversMap`).
- Map inside a Card with a margin (`Card p-1.5` + `ring-1`), a place block with a margin and the
  icon in a light-green square. Controls: ONE column top-right (full screen, whole route, follow),
  «▶ Qayta ko'rish» — a separate button top-left.
  Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section D.

## Route replay (`route-playback.ts`; web `RoutePlaybackBar` inside the map — full screen too; mobile `RoutePlaybackControls` below the map)
- ▶/⏸, speed, current time and km/h in the route colour (`speedBand`), the passed part a dark line;
  own slider (`playback-range`, day start/end below).
- Speed is ONE button «1× → 4× → 12×» (`PLAYBACK_SPEEDS` = `{slow: 1, normal: 4, fast: 12}` — the
  keys keep the old names). «Sekin / O'rta / Tez» labels are DELIBERATELY absent: they clashed with
  the map's «Sekin (tirbandlik)» and read as vehicle speed.
- Clicking a timeline row jumps replay to EXACTLY that moment (`nearestPointIndex`) — «14:20 da qayerda edi?» in one click. Mobile has no slider (no new native module): a progress line and ±1
  minute buttons.
  Guards: `route-playback.spec.ts`, `vehicle-timeline.spec.ts`, `vehicle-attention.spec.ts`,
  `vehicle-state.spec.ts`.

## Vehicle texts — change only AMBIGUOUS words
The owner: "«Salt turish» — what does it mean, unclear" («Salt turish degani nima — tushunarsiz»). Current words (i18n `vehicles.*`): «Salt
turish» → **«Dvigatel yoniq turdi»** (hint: the vehicle stood still — fuel wasted); the day-card
«Dvigatel ishladi»
was REMOVED (it was driven + idling time; "what is the difference?" — «ikkovining farqi nima?») — replaced by «Harakat
oralig'i» (`dayWorkSpan`); it was called «Ish vaqti» before ("looks like a strict schedule" — «qat'iy jadvaldek tuyuladi»; it is a
fact, not an assigned hour). State is
«Harakatda» (not «Yuryapti») and «To'xtab turibdi» (not «Turibdi») — a pair; «Quvvat uzildi» →
«Tracker quvvatdan uzildi»; «Zaxira batareya» → «Tracker batareyasi». The code name is still old
(`idle`).
«Onlayn / Oflayn», «Yurgani», «Yo'lda», «Xronologiya», «Tebranish» are CLEAR and the owner asked not
to change them: replace a term only when it is truly ambiguous, not all at once. Why: ADR section D.

## Plate (`PlateNumber`, `formatPlate`)
Stored without spaces (`85A141AA`); on screen `PlateNumber` everywhere (web
`components/vehicles/PlateNumber.tsx`, mobile `features/vehicles/PlateNumber.tsx`): white
background, black frame, region code on the left, a flag and «UZ» on the
right — white in every theme (a real plate is). The split is ONE rule —
`modules/driver-tracking/utils/plate-number.ts` → `formatPlate` (individual `85 A 141 AA`, legal
`01 123 ABC`, anything else unchanged); inside text `vehicleTitle`
(«Damas · 85 A 141 AA»); in a message text the backend `plateText` (same rule, tested). Never print
the raw `plateNumber` on screen (the owner called it ugly).

## Place names («Ko'cha, mahalla, shahar») — reverse geocoding
Like SinoTrack: «Orzu ko'chasi, Xoncharbog' mahallasi, Navoiy shahri» (`POST /vehicles/places`,
`usePlaceNames`) on the state card (web and mobile) and the timeline stop row.
- Source: OpenStreetMap Nominatim, cached IN THE DATABASE per ~55 m cell (0,0005°; `geo_places`,
  `GeoPlaceService`, `placeKey`); an un-asked cell queues in the background (at most one request per
  second, with
  `User-Agent`); if the answer is `pending` the client asks again after 3 s. The client cell rule
  (`snap`) MUST equal the backend `placeKey`. When the rule changes, clear the cache with a
  migration
  (`GeoPlacesStreet`, `GeoPlacesRefresh`).
- **The street is taken at TWO precisions** (`mergeAddresses`): Nominatim takes the street from the
  nearest OBJECT, often unnamed — `zoom=17` landed on a nameless narrow street inside a mahalla,
  `zoom=18` on a house with no
  street in Chilonzor; so first 18, and if no street — 17. Cyrillic names are transliterated
  (`toLatin`: «Навоий Тумани» came out mixed). The name is a pure function (`shortPlaceName`):
  street, mahalla (`residential` →
  `neighbourhood` → … village), city (district if none); at most three parts. If no name arrives, no
  place is stated.
- **TWO lines on screen** (`splitPlaceName`, web and mobile): street bold, below «mahalla · shahar»
  grey, each cut to one line (full name in `title`). On the state card the place is a SEPARATE block
  (a long name wrapped under the
  icon next to the state sentence); in the timeline the line under the stop title (inside a chip it
  overflowed); the map card is at most 260 px and wraps. Address length varies — apply the same rule
  at any new place.
- Overpass (nearest NAMED street) was considered and not used: unreachable from the dev environment
  and Nominatim at two precisions found the street at all test points.
- Reverse names use ONLY Nominatim (`geo-place.service.ts`, `geo-place-rules.ts`). Do not conclude
  that Google/Yandex is unused: ADDRESS SEARCH uses Yandex Suggest/Places/Geocoder with an OPTIONAL
  key
  (`YANDEX_GEOCODER_API_KEY`) —
  [logistics/pin-source-and-service-area.md](../logistics/pin-source-and-service-area.md) ("Address
  search"). Paid and licence-limited Google/Yandex geocoding is not used for NAMES.
  Guards: `geo-place-rules.spec.ts`, `place-name.spec.ts`.
