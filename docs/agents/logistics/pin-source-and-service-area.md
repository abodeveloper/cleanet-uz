# Customer pin source, service area and navigation links

Applies to: `backend/src/common/utils/pin-source.util.ts`, `backend/src/common/settings/service-area.ts`, `backend/src/common/settings/service-area.query.ts`, `backend/src/common/settings/navigation-app.ts`, `backend/src/modules/driver-tracking/geocode.service.ts`, `backend/src/modules/driver-tracking/order-visit-rules.ts`, `frontend/src/lib/geocode.ts`, `frontend/src/modules/customers/pin-source.ts`, `frontend/src/modules/customers/here-position.ts`, `frontend/src/modules/customers/service-area.ts`, `frontend/src/components/customers/CustomerLocationLinks.tsx`, `frontend/src/components/customers/CustomerLocationPicker.tsx`, `frontend/src/components/settings/ServiceAreaCard.tsx`
Guard specs: `backend/src/common/utils/pin-source.util.spec.ts`, `backend/src/modules/customers/customer-location-patch.spec.ts`, `backend/src/modules/orders/logistics-assignment-guards.spec.ts`, `backend/src/modules/driver-tracking/order-visit-rules.spec.ts`, `backend/src/common/settings/service-area.spec.ts`, `backend/src/modules/driver-tracking/geocode-rules.spec.ts`, `backend/src/modules/driver-tracking/yandex-geocode-rules.spec.ts`, `frontend/src/modules/customers/pin-source.spec.ts`, `frontend/src/modules/customers/here-position.spec.ts`, `frontend/src/modules/customers/service-area.spec.ts`, `frontend/src/lib/navigation-links.spec.ts`
Last verified: 2026-11-30

## Pin SOURCE — an approximate pin must not look exact
Text (address + landmark) is for people, the pin is for the road, and the pin's SOURCE is recorded.
Street names that do not match OpenStreetMap are
NORMAL. Before, every map pin counted as "exact": a street chosen from address search put the pin in
the MIDDLE of the street, visit proof and the
«joy mos emas» mark worked on that guess, and the driver could not see the difference ("approximate
or exact — the driver does not know").
Why: [ADR 0004](../../decisions/0004-logistics-vehicles.md) section K.

Single source: `backend/src/common/utils/pin-source.util.ts` (`PIN_SOURCES`, `CLIENT_PIN_SOURCES`,
`APPROX_PIN_SOURCES`; the customer channel sends
only `search`/`map`/`visit`/`office`); web/mobile mirror
`frontend/src/modules/customers/pin-source.ts`. Columns `customers.location_source`,
`orders.service_pin_source` (migration `1793170000000-PinSource`).

| Source | Who / from where | Level | Visit proof |
|---|---|---|---|
| `search` | operator picked from address search | APPROXIMATE | no |
| `map` | operator placed / moved on the map | APPROXIMATE | no |
| `field` | driver marked at the customer | exact | not for this order, later yes |
| `customer` | customer sent from the bot | exact | yes |
| `visit` | where the driver worked (from a visit) | exact | yes |
| `office` | operator DELIBERATELY pressed «Aniq joy deb belgilash» | exact | yes |
| `null` | old pin with no source | exact | yes |

- **A pin set from the office is USUALLY A GUESS — "exact" only with a deliberate mark** (`office`).
  `search` and `map` never make
  it exact by themselves (owner: "I only marked a slightly different place — that does not mean
  exact"). But the operator may know an exact place (the
  customer sent a location in Telegram/WhatsApp, clarified together on a call, a known place): then
  the «Aniq joy deb belgilash» inside the approximate
  note (owner: «operator ham aniq manzilni kiritishi mumkin-ku» — the operator can enter an exact address too). The mark is OPTIONAL and reversible («Taxminiyga qaytarish»); moving the pin drops it by
  itself (`map`). Another person's pin is not confirmed
  by the operator and no confirm step is added.
- The note text is IMPERSONAL («Haydovchi aniq joyni mijoz oldida belgilaydi…») — the person typing
  is the operator; «Operator belgilagan» only on the
  driver card.
- Form field `locationSource` (`FORM_PIN_SOURCES` — `office` too, so it shows when reopened); not
  added to the zod schema → dropped. If the pin stays in place and
  only the mark changes it is still sent (`pinDeclarationChanges`).
- **Editing the address TEXT does not erase an EXACT pin** (agreed with the owner): a spelling fix
  must not lose a customer-sent or map-placed pin. Only an
  APPROXIMATE pin from search depends on the text — it is cleared. When an exact pin stays:
  «Xaritadagi nuqta o'zgarmadi. Boshqa joy bo'lsa — ro'yxatdan tanlang
  yoki xaritada belgilang» (`pinKept`); choosing a new result replaces it. Before, every letter
  erased the pin.
- **An office save does not break an exact pin** — `staffPinSource`: if the pin MOVES, the request's
  source (office guess; from a visit — `visit`) and who marked it are
  cleared; if it STAYS, source and marker are unchanged — exception: making an approximate one
  `office`, and taking one's own `office` mark (the form re-sends the
  unchanged pin; a driver- or customer-set place must not fall to "approximate"). A new path that
  writes a pin must call this function.
- When a card pin is copied to an order its source moves too (`buildOrderServiceAddressSnapshot`).
- **No place is asked from the customer in the bot during intake — deliberately** (owner decision
  2026-11-11): the operator on the phone saying "open the bot" («botni oching»)
  prolongs the call, the button would exist only for bot-connected customers, and the driver marks
  the exact place at the door. «Mijozdan botda so'rash» was built and
  removed; do not bring it back. The bot asks for location only when the customer orders from the
  bot ITSELF. Why: ADR section K.

### Proof rule
`isProofPin` = SQL `proofPinSql` (`order-visit.service` → `verifiedPin`): with an approximate pin
«arrived» is NOT detected from location and
«joy mos emas» does not appear — the driver presses «Yetib keldim»
([arrival-visits.md](arrival-visits.md)). On an approximate pin the visit spot is a
SUGGESTION to the operator («Mijoz joyi qilib saqlash» → `visit`).

### The EXACT pin is marked by the DRIVER (agreed with the owner, 2026-11-11)
"The operator only takes part at the start, at order intake — the driver goes to take the item and
knows the exact address."
- A driver (on-site washer) can correct ANY pin (the operator's guess too) on an open order assigned
  to them; the pin gets `field` — EXACT; who marked it is in
  `*_unverified_by_id` (historical name).
- It is NOT visit proof for THIS order (`ORDER_PIN_SELF`, `CARD_PIN_SELF` — the card pin set by that
  driver after the order opened): otherwise
  they would prove their own «yetib keldi» by standing there; on later orders it is an ordinary
  exact pin (`isProofPin`, `placedThisOrder` in `pin-source.util.ts`).
- The operator's «Nuqtani tasdiqlash» and the «allaqachon bor — operatorga ayting» gate are REMOVED.
  The old pin stays in the log.
- Where it is saved: the order itself if it has its own address (`pinTarget`), otherwise the
  customer card.
- Driver card on an approximate pin: action block «Nuqta taxminiy … Aniq joyni belgilash»
  (`markExactPin`); in the dialog «Shu yerda turibman — joyni
  belgilash» (phone GPS) and the map (`fieldMode` — the «taxminiy» and service-area notes are
  hidden).

### What the driver card says (`pinNoteKey`, `CustomerLocationLinks`)
Approximate — yellow «Nuqta taxminiy — operator belgilagan …»; customer-sent — «Joyni mijozning o'zi yuborgan»; driver-marked — «Haydovchi mijoz oldida belgilagan»;
operator-marked — «Aniq joy — operator mijoz bilan aniqlashtirgan»; an old pin has NO note (a note
on every card would be "exact" noise). A collapsed route card shows
«Nuqta taxminiy» under the address. Response: `customer.locationSource` / `locationApprox`
(`taskCustomerLocation`).

### «Shu yerda turibman» — phone AND vehicle tracker
Pure rule `modules/customers/here-position.ts` → `pickHerePosition`, server
`GET /driver-tracking/me/vehicle-position`.
- The tracker gives where the VEHICLE stands (in a narrow neighbourhood it stays on the main road,
  not at the house) and is OPTIONAL (no tracker, silent, driver
  without a vehicle): the server returns only an open-assignment, newer than 3 minutes and STANDING
  vehicle point.
- Order: phone within ±30 m → phone; otherwise the tracker (if within phone circle + 100 m); only an
  inaccurate phone → yellow warning («±300 m — ochiq joyga chiqing
  yoki nuqtani suring»); nothing → blocked. The thresholds are 30/50/100 m in `here-position.ts`.
- The button takes ONE path with the map's GPS button (`applyCoords` — pin, label and «Manzil»
  update together; a separate path left the address at the old
  place). The circle is the phone's REAL accuracy.
- Location off / no permission: steps by platform (Android / iPhone) and it retries by itself when
  the screen is back: a browser CANNOT open the phone's
  «Joylashuvni yoqing» system dialog (only an installed app can). Saving is never blocked — the pin
  can always be set on the map by hand.

### Learning from visits (Veho «learned geocodes», pure `learnedSpot` in `order-visit-rules.ts`)
- The finalizing pass records where the driver stood at action time even on a «joy mos emas» visit
  (`suggest_*`; before, only when there was no pin).
- On an EXACT card pin only a RELOCATE suggestion is shown: around the newest of the latest
  mismatched visits (`LEARN_CLUSTER_M` = 100 m) at least
  `LEARN_MIN_ORDERS` = 2 DIFFERENT orders and the centre farther than 500 m from the pin →
  `relocate` («Oxirgi 2 ta buyurtmada haydovchi … har safar bir joyda ish
  qilgan»). A single visit is NOT evidence (a shop, GPS).
- Never moved automatically — the operator sees it on the map and presses «Nuqtani shu yerga ko'chirish» (`visit` source); after the move the suggestion drops.
  An order with its own address is not counted. On screen `RelocatePinHint` (`OrderVisitLine`) —
  also on a pickup row before the visit, so it is fixed before the
  driver goes.

## Service area — a circle around the workshop, does NOT block staff
Before, address search for «Navoiy ko'chasi» returned another city's street and the bot accepted a
location from anywhere. Pattern from other
systems' docs (CleanCloud, Housecall Pro, Shopify, Redbox — 2026-11-11): the area limits the
CUSTOMER channel, never a job a staff member opened by hand — it only
tells. Why: ADR section L.

Single source: `backend/src/common/settings/service-area.ts` (`sanitizeServiceArea`,
`serviceAreaCheck`, `serviceAreaSearchBox`); web/mobile mirror
`frontend/src/modules/customers/service-area.ts`. Stored in `companies.service_area` (JSONB
`{radiusKm, outside}`, migration `1793180000000-CompanyServiceArea`).
- **Shape — ONE circle, the centre is NOT stored:** the company's single point
  `attendance_rules.location` (the workshop point) — the ONE description of the
  workshop point; other docs link here (vehicle zones:
  [vehicles/rules-zones-report.md](../vehicles/rules-zones-report.md)). No postcode (not used in
  Uzbekistan); a drawn shape and several zones are deliberately absent (per-zone price / road fee is
  a separate decision).
- **No radius = no area** (`radiusKm: null`, `DEFAULT_SERVICE_AREA`): the system does not invent a
  boundary it does not know. Without a workshop point there is also
  no verdict; `/companies/branding` sends the area only when it WORKS (`serviceAreaView`: radius +
  centre), else `null`.
- **Staff — a warning, not a barrier:** under the form map «Nuqta sexdan 350 km uzoqda — xizmat
  hududidan tashqarida. Manzil to'g'ri bo'lsa davom eting»
  (`CustomerLocationPicker`, `useServiceArea`); saving stays open. The server does NOT check the
  area on the staff path.
- **Customer channel (bot, Cabinet) — the company chooses** (`outside`): `flag` (DEFAULT) —
  accepted, and on the «Murojaatlar» card under the address
  «Xizmat hududidan tashqarida · sexdan 48 km» (`outsideAreaKm`); `reject` —
  `CustomerBotRequestService.submit` returns `outside_area`: in the bot
  `orderOutsideArea` (with a phone), in the Cabinet `code: OUTSIDE_SERVICE_AREA`. Only if the
  customer SENT a place — no verdict without one.
- Distance is a straight line (haversine, not by road) — the settings card says so. UI: «Sozlamalar → Ish qoidalari → Logistika → Xizmat hududi»
  (`ServiceAreaCard`, a form field — saved with the page).

## Address search (`GeocodeService.search(q, near)`, `areaFor`)
- Search starts INSIDE the area: Nominatim `viewbox` + `bounded`, Yandex `bbox` (priority only — the
  result is cut on our side). The box is the area's
  radius + a margin: `reach = radius + max(5, 20% of radius)` km (`serviceAreaSearchBox`) — at least
  5 km, so a border address also shows. If nothing is found inside — plain search (a far
  address is found; the form warns).
- The cache key includes the area (one company's results must not show for another city's company).
  The company area stays in memory 1 minute: a radius change reaches
  search that late. The cache TTL is 30 days; Nominatim runs at most one request per second, shared
  with place names
  ([vehicles/ui-detail-map.md](../vehicles/ui-detail-map.md)).
- Providers: with an optional key (`YANDEX_GEOCODER_API_KEY`) the search uses Yandex Suggest +
  Places + Geocoder; no key / error / empty → Nominatim. Never called from
  the client directly (rate-limit and cache are on the server). Reverse place NAMES use only
  Nominatim.

## «Yo'l» button — Yandex or Google (company setting)
`companies.navigation_app` (`yandex` | `google`, default `yandex`; `DEFAULT_NAVIGATION_APP` in
`common/settings/navigation-app.ts`) — a DELIBERATE exception to the
"defaults are today's behaviour" rule, agreed with the owner: drivers in Uzbekistan mostly use
Yandex; before, Google opened. «Sozlamalar → Ish qoidalari»,
to every role via `/companies/branding`, on the client `useNavigationApp()`.
- It is a LINK to an external app, not Cleanet's internal map (that stays OpenStreetMap), so no key,
  limit or licence. Why not Yandex inside:
  [ADR 0004](../../decisions/0004-logistics-vehicles.md) section A.
- Links live in ONE place — `frontend/src/lib/geocode.ts` (`buildRouteLink`, `buildPlaceLink`,
  `buildAddressSearchLink`, `buildNavigatorAppLink`; mobile through
  `~/lib/geocode`). Mobile with Yandex tries `yandexnavi://` (Navigator) first, web link if refused;
  `canOpenURL` is deliberately NOT used (on iOS, unlisted, it is
  always `false`).
- Guard `lib/navigation-links.spec.ts` rejects a hard-coded Google/Yandex map address on staff
  screens (web + mobile); the customer Mini App is excluded.
- Guard `driver-tracking/order-visit-rules.spec.ts` carries the case «tashrifdan o'rganish» (learning a pin from a visit).
