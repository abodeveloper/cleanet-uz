# Physical-location fields and slot layouts (rack, drying, workshop, warehouse)

Applies to: `backend/src/common/settings/place-areas.ts`, `backend/src/modules/services/place-areas.service.ts`, `backend/src/common/utils/intake-place.util.ts`, `backend/src/common/settings/field-rules.ts`, `backend/src/common/settings/slot-layouts.ts`, `frontend/src/modules/orders/utils/slot-layouts.ts`, `frontend/src/pages/tasks/QueueItemCard.tsx`, `backend/src/modules/orders/order-query.service.ts`
Guard specs: `backend/src/common/settings/place-areas.spec.ts`, `backend/src/modules/services/place-areas.int.spec.ts`, `backend/src/common/settings/slot-layouts.spec.ts`, `frontend/src/modules/orders/utils/slot-layouts.spec.ts`
Last verified: 2026-12-09

An item changes hands at three points and each asks «where was it put?» («qayerga qo'yildi»; the source doc calls this «jismoniy joy» — physical places). Not every
company needs this, so each field's mode is configurable: **off / optional / required**.
The settings UI paths («Sozlamalar → Ish qoidalari → …») are listed in the conventions doc, not
here.
Why behind the slot rules: [ADR 0006 §4](../../decisions/0006-workshop-orders.md).
- Settings UI: «Sozlamalar → Ish qoidalari → Qadoqlash javoni».

## Field modes
- Single source: `backend/src/common/settings/field-rules.ts` (`COMPANY_FIELD_DEFAULTS`). Stored in
  `companies.field_rules` (JSONB).
- Defaults: `intake_location`, `drying_location`, `packaging_rack` and `warehouse_location` are all
  **required** (asked). The company may turn them off or make them optional.
- Workshop place — at intake, by INTAKE AREA of the item's line (see «Place areas» below). All items in the
  «Umumiy» area → ORDER level (`orders.intake_location`), as before. Otherwise each item gets its own place and area
  (`order_items.intake_location`, `intake_area_id`; `areaLocations` in the confirm request). Always read it through
  `intakePlaceOf` / `intakePlaceSql` (item, else order): slot counts, the slot filter and every list use it. One
  place typed on the order page means «all here» and clears the item places. Rejected: always storing it per item —
  a single-line order would show an empty place on the order card; asking per LINE (#219) — lines sharing one
  intake place got redundant fields (owner, 2026-12-09). The frozen mobile app sends one place.
- Rack number `order_items.rack_number` — at the end of packaging, ITEM level.
- Warehouse place `orders.warehouse_location` — when placing in the warehouse.
- Trap: requiredness is decided in the service by `companyFieldRules.normalize(...)`, NOT in the
  DTO. A `@IsNotEmpty` in a DTO breaks the setting. The frontend only shows/hides
  (`lib/field-rules.ts`); the decision is always on the server.

## One slot model for rack and drying place
Rack and drying place share ONE model, so both live in `slot-layouts.ts`: slot codes,
occupancy, the «outside the layout» rule and the picker component (`SlotPicker`) are
shared. Two copies would drift apart.

## Packaging rack (`companies.packaging_racks`, JSONB)
Free-text rack numbers made every packager write their own way («2-qator», «2 qator», «II»).
Now the company describes its rack once and the packager picks ONE of the ready places.

The rack has two kinds and the kind is configurable (`mode`):

| Mode | Setting | Slot code |
|---|---|---|
| `grid` — matrix (**DEFAULT**) | `{rows, columns}` — 3×4 = 12 slots | A1, A2 … C4 |
| `linear` | `{rows}` = number of slots (`columns` always 1) | A, B, C … |

- In a matrix the row is a letter: a two-number code «3-2» does not say which is the row. A linear
  rack has NO row concept, so no digit in the code: «A1» would invent a dimension. Hence
  `normalizeRackSlot` demands each mode's own shape: `A1` is rejected for linear, a lone `A` for a
  matrix.
- A missing `mode` key means `grid`. Before layouts only the matrix existed, so old records read
  correctly.
- Single source: `backend/src/common/settings/slot-layouts.ts`; its web/mobile twin is
  `frontend/src/modules/orders/utils/slot-layouts.ts`. Default `rows: 0` = **layout not configured**
  (today's behaviour): the rack stays free text. The layout does NOT make the field required;
  requiredness is still `field_rules.packaging_rack`.
- Drawn two ways: matrix as a grid with row letters, linear as a wrapping simple list. A row gutter
  on a linear rack would show a structure that does not exist (`rackSlotRows` deliberately returns
  an empty array for linear; the list comes from `rackSlotList`).

**A slot never becomes «busy».** Several carpets fit one slot, so the choice is not blocked; only
the count of items per slot is shown (`GET /orders/packaging-racks`). The count follows the PHYSICAL
state: `RACK_PLACED_STATUSES` (packaged / pending_storage / ready_for_delivery), the order not
dispatched (`workshop_released_at IS NULL`) and not moved to the warehouse
(`warehouse_location IS NULL`; the warehouse rack is another place). `packaging` is deliberately NOT
counted: even with a preset rack the item is still in the packager's HANDS; counting it would answer
«is the slot busy?» falsely (the person's own item as «A1 · 1 ta»).

**An order may stand on SEVERAL racks.** A big order does not fit one cell, so the queue response
carries TWO fields:
- `orderRacks` — ALL racks holding the order's OTHER items (`{code, itemCount}`, without the current
  item). All are marked on the grid and listed in text («A1 (2 ta), A2 (3 ta)»). Showing one would
  hide where half the order is.
- `orderRackNumber` — the suggestion: the LAST placed rack. The first one would be wrong: if the
  order moved A1 → A2 (A1 full), the person would be sent to the full rack again.

The suggestion is preselected but NOT forced (the slot may be full; forcing makes people pick a
false slot).
- The REASON of a preselected place is always written. Earlier the hint appeared only when «selected
  ≠ suggested» («tanlangan ≠ taklif»), i.e. exactly NOT in the preselected case, and the packager asked «who chose A1?»
  (`rackPicker.suggestedSelected`).
- The suggestion is NOT kept in component state (`rack === null` = «the person has not chosen yet»);
  otherwise it goes stale when the neighbouring item is packed.
- The server does not trust the client: `normalizePackagingRack` checks mode and grid (`a1` → `A1`);
  `assertRackSlot` checks only the grid on calls where the rack is optional (start packaging, admin
  fix). A code outside the grid saved silently would put the item «in» a non-existent place.
- Shrinking the size or SWITCHING mode does NOT clear old places: the carpet physically stands there
  (matrix → linear leaves every `A1` outside the layout). They return in the response `outside` list
  and the picker shows them as «sxemadan tashqarida» (outside the layout).
- Guards: the backend spec; the frontend spec also checks that place-entry screens use the
  `SlotPicker` shell (a raw `Input` would let people type free text again and the backend would
  reject it).

## Drying place and workshop place: LINEAR + «tezkor uchun»
(Source heading: «Quritish joyi va sexdagi joy» — drying place and workshop place, «sexdagi joy».)
Drying place (`companies.drying_locations`) and workshop intake place
(`companies.intake_locations`) are picked like the rack model. Both are the SAME:
cleaning `sanitizeExpressSlots`, picker `SlotPicker`, settings card `ExpressSlotsCard`;
deliberately in one place, else rules drift. Two differences from the rack:

1. **No view choice: always linear.** These racks have no floors; `sanitizeExpressSlots` forces
   `linear` even if a client sends `grid`, and settings show no mode choice. An invented choice
   would mislead.
2. **A slot can be marked «tezkor uchun»** (for express; `express: ['A','B']`). It is NOT a ban: a
   standard order may be put there too, it just is not suggested; an express order may go elsewhere.
   A ban would create «a place exists but you cannot use it» («joy bor, lekin ishlatolmaysan»).

**Express AND urgent — both.** If `order_type = 'express'` OR `is_urgent = true`, an express slot is
suggested: both mean «this must leave sooner» and an urgent standard order must not wait for drying.
This is the DELIBERATE merge point of «express ≠ urgent» (see
[type-urgency-deadline.md](../orders/type-urgency-deadline.md)): here it is about the PHYSICAL
place, not deadline or queue. On screen `QueueItemCard` passes `isUrgent: item.orderIsUrgent`.

**Suggestion order for drying** (`QueueItemCard`):
1. the item's own place (so it does not vanish when the dialog reopens);
2. the place where the order's other item is drying (`orderDryingLocation`): items stay together;
3. if express/urgent — `suggestExpressSlot`: the EMPTIEST of the express slots. Giving the first
   would pile everything on A and leave B–C empty.

**No second step for the workshop place:** it is per order, or per wash line of the order, so
«where is the other item?» («boshqa buyum qayerda») is meaningless. The only suggestion comes from the express slot
(single-place dialog only).

**Occupancy by physical state.** Drying: only `washed` (the item goes to drying at wash end and is
taken when packaging starts). Workshop place: `queued` and `washing` (unaccepted is not yet placed;
washed has moved to drying). Although the workshop place is often at order level, occupancy is counted per
ITEM: carpets stand on the rack, not orders.

**An express mark outside the layout is NOT saved:** if the slot count shrinks, «F» never shows
while settings pretend something is there. Old records ON the slot itself are untouched (the item
physically stands there).

## Warehouse places: LINEAR, no express mark
`companies.warehouse_locations` is linear too (A, B, C …), with NO «tezkor uchun» mark,
deliberately: express is about the SPEED of the work, while the warehouse is where a finished item
lies until the customer comes; speed no longer exists there.
- So the suggestion has one source: `previous_warehouse_location`, when the item RETURNED from the
  warehouse. It is not forced either: the old place may be occupied.
- The warehouse rack is drawn by `WarehousePlaces` (no express marks) with the shared
  `slot-panels` parts; ~~`LinearSlotsCard`~~ was removed when places moved to «Tsex sozlamalari»
  (2026-12-21). Intake and drying places are `WorkshopPlaces` area cards.
- Occupancy of warehouse places (physical state) and trace rules:
  [warehouse-and-location.md](warehouse-and-location.md).

## Place areas per wash line (owner, 2026-12-09) — built (phases 1–4)
Decided with the owner before code; build in phases, one PR each, mockup first for screens
(`docs/mockups/2026-12-09-joy-hududlari.html`).
- Built (phase 1): `common/settings/place-areas.ts` (`stageAreas`, `areaForLine`, `sanitizeLinePlaces`),
  `companies.place_areas`, `wash_lines[].places`, owner-only `PlaceAreasService`
  (`GET /place-areas`, `POST|PUT|DELETE /place-areas/:stage[/:id]`, `PUT /place-areas/lines/:lineId`).
  Editing the «Umumiy» area writes the old columns (`intake_locations`, `drying_locations`,
  `packaging_racks`, `field_rules`). Since 2026-12-09 this API is the ONLY writer of those columns:
  the company form (`authApi.updateMyCompany`) sends only `warehouse_location`, and `CompaniesService`
  merges `fieldRules` instead of replacing it (a stale form copy used to overwrite the areas silently).
- Built (phase 2, drying + rack): the item stores WHICH area its place is in (`order_items.drying_area_id`,
  `rack_area_id`; null = «Umumiy»). Every write goes through `CompanyFieldRulesService.normalizeAreaPlace` /
  `assertAreaSlot` (mode and layout of the item's line area; a line with «not asked» writes nothing).
  Occupancy (`getDryingLocations` / `getPackagingRacks`, `?areaId=`), the workshop place list
  (`areaId`, `slotAreaName`) and the «where does the order's other item dry/stand» suggestion all stay inside one
  area. Queue cards carry `dryingArea` / `rackArea` (`null` = not asked; absent = old payload → company rule).
  UI: «Tsex sozlamalari → Joylar» (was Settings → «Sexdagi joylar» until 2026-12-21) → `WorkshopPlaces`, exactly the approved mockup (`docs/mockups/2026-12-09-joy-hududlari.png`,
  screen 1): stage tabs Qabul / Quritish / Qadoqlash javoni / Ombor; each stage lists its places as cards,
  «Umumiy …» first, each with mode, spots and «Ishlatadi» (lines). The wash line dialog picks the place.
  Rejected (owner 2026-12-09, «hech nimani tushunmadim»): the first build kept the old mode rows and scheme
  cards on top and added a separate «Bo‘limlar uchun joy hududlari» card under them — one fact in three
  places. The UI never says «hudud»: the owner says «qabul joyi / quritish joyi / javon».
- Built (2026-12-09, owner: «qishki quritish joyi — ham unisiga, ham bunisiga»; mockup
  `docs/mockups/2026-12-09-joylar-v2.png`):
  - **Switch a place off** (`PlaceArea.active === false`, card switch «Ishlatilmoqda»): not offered, new
    writes rejected by `normalizeAreaPlace` / `assertAreaSlot`; items already there stay. Lines keep the
    mark, so turning it back on needs no line edit. «Umumiy» has no switch — its «So‘ralmaydi» mode does that.
  - **Several places per line for drying and rack** (`MULTI_PLACE_STAGES`; `wash_lines[].places.drying` is a
    list, order = suggestion order). `areasForLine` drops switched-off places and falls back to «Umumiy» when
    none is left. The worker picks the place (`dryingAreaId` / `rackAreaId` in the DTOs, `AreaSlotPicker`);
    without it (old client, mobile) the first place is used. Required if ANY listed place is required.
  - «Not asked» on the drying stage means «not required» for kinds that dry (2026-12-22, `dryingAreasFor`; why:
    [wash-lines.md](wash-lines.md)).
  - **Intake stays ONE place per line** — rejected: several intake places per line, the intake dialog groups
    items by place and the group would become ambiguous.
  - A packer finishing without a new rack keeps the rack written at start even if that place was switched off
    since (`completePackaging`) — the item is physically there.
- Built (phase 3a, intake): `placeIntakeItems` groups intake items by `serviceAreas(..., 'intake')`; occupancy
  `getIntakeLocations(?areaId)`; intake cards carry `intakeArea`; the dialog shows one field per area
  (`areaGroups`), a single field when everything is «Umumiy». Settings and the line dialog have the «Qabul» stage.
  The order page offers «Tayyorini yetkazish» (opens the existing split with ready items) when some items are
  ready and others still in the workshop. Drying time (per item kind): [timings-and-readiness.md](timings-and-readiness.md).
- **Intake place PER ITEM** (owner, 2026-12-12, mockup `docs/mockups/2026-12-12-qabul-joyi.png`): the intake dialog
  (`IntakePlaceRows`) lists each area's items, same item names as one row, and each row picks its own slot; the
  request sends `itemLocations` ({itemId: slot}, `placeIntakeItems`). All «Umumiy» and one slot → order level as
  before; otherwise each item keeps its own place. A slot may list item names (`ExpressSlotLayout.kinds`, edited in
  the place dialog, «Qabul» stage only): that slot is PRESELECTED for those items, never a ban; one name — one slot
  (`sanitizeExpressSlots`). Express/urgent orders get the express slot first, then the kind slot. Rejected: ONE slot
  per area group — curtain and blanket were written to one slot and where each really stood was lost; learning the
  last used slot — an invisible rule («why B?»).
- **A slot offers only the area's own items** (owner, 2026-12-15): the item list in the place dialog comes from the
  lines that use this intake area (`intakeAreaItemNames`); «Umumiy» also gets items without a line and lines whose
  area is switched off. An area no line uses yet offers every workshop item. Rejected: the whole catalog — «Gilam» in
  «Nozik qabuli» could be marked but never took effect, because the carpet goes to another area.
- **A place is always shown with its area name** (owner, 2026-12-15): «Nozik qabuli · C», because two areas may both
  have «C» and the order page collapsed them into one. Every response that carries an item's place also carries
  `intakeAreaName` / `dryingAreaName` / `rackAreaName` (`placeAreaNames`, `loadPlaceAreaNames`; null = «Umumiy», the
  code alone); screens join them through `placeWithArea`. Notifications
  about drying carry the ready text (`dryingPlaceLabel`). In the intake dialog with several groups the common one is
  titled «Umumiy qabul» (`placeAreas.defaultName.intake`); a single group keeps «Sexdagi qabul joyi». Rejected: the
  field label next to a place name — it read like a different kind of thing. While a required place is missing, the
  reason stands beside the disabled button (`ConfirmDialog` `confirmHint`).
- **Workshop map per area** (2026-12-10): Sex → Yuvish / Qadoqlash → Joylar showed only the «Umumiy» map —
  items in other areas were missing from it, and a slot filter mixed «A» of two areas. Now the panel
  (`WorkshopLocationsPanel`) shows standard segment tabs of the stage's areas when there is more than one,
  with item counts from `getWorkshopLocationCounts` (`areas`, same filter as the list, so a tab's count matches
  the opened list). A switched-off area is a tab only while items are still in it. The selected area goes to
  the map and to the list (`areaId`). One area — no tabs and no list filter.
- **Deleting a place moves its items to «Umumiy»** (2026-12-10; `PlaceAreasService.removeArea` clears the
  item's area column, same rule as lines). Before, the items pointed at a missing area and no map showed them;
  `1797600000000-ItemAreaOrphans` cleared those left over. Rejected: refusing to delete a place with items —
  the manager would have to move them one by one; a code missing from the «Umumiy» layout still shows in the
  map's «outside the layout» part.
- Known gap: the frozen mobile app validates nothing itself; the server checks its value against the item's
  area, so a code from the «Umumiy» layout can be rejected for a line with its own area. Accepted — no mobile work.
- `WashLinesService.save` keeps a line's `places` when it is renamed.
- One new concept, the **area** («hudud»): one physical place in the workshop for one stage (intake,
  drying, packaging rack), with its own slot layout, express slots and **its own off/optional/required
  mode** (owner: per area, not one company mode). Each wash line picks, per stage, an area or «not asked».
  Shared = two lines pick the same area; separate = each its own. Start state: one «Umumiy» area per stage
  used by every line — exactly today's behaviour; the frozen mobile app keeps writing to it.
- Rejected: a separate layout per line plus a «make shared» switch — two concepts, and «two lines share, the
  third is separate» could not be expressed.
- Intake asks one place PER AREA, not per line: lines sharing the intake area get one field. This replaces
  the per-line fields built in #219 (owner: one receiver puts everything in one intake place).
- A place is stored as area + code («Nozik quritish · A»): two areas may both have «A». Occupancy maps,
  suggestions («where does the order's other item dry») and express slots work inside one area.
- Warehouse stays ONE, order level (owner).
- Partial delivery when one line is ready is allowed (owner: curtains needed sooner, carpets can wait) —
  reuse the existing order split (`splitOrder`), no new mechanism. The dispatch card lists each line's rack.
- ~~Drying time per line~~ — moved to the item kind the same day (`Service.dryingMinutes`, see timings-and-readiness.md).
- Phases: 1) areas + settings, no visible change; 2) line ↔ area, pickers/occupancy per area; 3) intake per
  area + dispatch rack list + split hint; 4) drying time per line.

**«Joy so'ralsin» is a switch, not a place** (owner, 2026-12-09). In the line dialog each stage has its own
switch; off stores `none` (`AREA_NOT_ASKED`) as before. The places stay visible but dimmed, so the dialog
height does not jump when it is toggled (owner: «qimirlab ketyabdi»). Rejected: «Joy so'ralmaydi» as one
more chip among the places — it read like a place that could be picked together with others.
Mockup: `docs/mockups/2026-12-09-quritish-vaqti.png`.

**Own slot names** (owner, 2026-12-09). A layout may carry `names` (`SlotLayout.names`, by slot order; empty
= the letter). The name IS the slot code: `slotCodes` returns it, items store it, occupancy and input match it
case-insensitively through `slotKey`. Duplicates (with another name or an unnamed slot's letter) are dropped
by `sanitizeSlotLayout`, and the area dialog refuses them. Renaming a slot moves the items now standing there
to the new name (`PlaceAreasService.renameSlots`, same statuses as occupancy; one CASE, so a swap works);
history is untouched. «Tezkor uchun» marks follow the slot position in the dialog. Rejected: a display name
over a hidden letter — staff say the name, and two values for one slot would get mixed up.
Every slot map response (intake, drying, rack, warehouse) must carry `names`: the screen rebuilds codes from the
layout (`slotCodes`), so without it staff saw «A», and a named slot's items and count disappeared (2026-12-15).
