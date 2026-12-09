# Physical-location fields and slot layouts (rack, drying, workshop, warehouse)

Applies to: `backend/src/common/utils/intake-place.util.ts`, `backend/src/common/settings/field-rules.ts`, `backend/src/common/settings/slot-layouts.ts`, `frontend/src/modules/orders/utils/slot-layouts.ts`, `frontend/src/pages/tasks/QueueItemCard.tsx`, `backend/src/modules/orders/order-query.service.ts`
Guard specs: `backend/src/common/settings/slot-layouts.spec.ts`, `frontend/src/modules/orders/utils/slot-layouts.spec.ts`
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
- Workshop place — at intake. ORDER level (`orders.intake_location`), EXCEPT when the order spans several wash
  lines: then each line's items get their own place (`order_items.intake_location`, `lineLocations` in the
  confirm request; owner, 2026-12-09 — the carpet stands by the rotor, the curtain elsewhere). Always read it
  through `intakePlaceOf` / `intakePlaceSql` (item, else order): slot counts, the slot filter and every list use
  it. One place typed on the order page means «all here» and clears the item places. Rejected: always storing it
  per item — a single-line order would show an empty place on the order card. The frozen mobile app sends one
  place and keeps the old behaviour.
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
- All three linear racks are drawn by one component (`LinearSlotsCard`; in the warehouse
  `withExpress={false}`).
- Occupancy of warehouse places (physical state) and trace rules:
  [warehouse-and-location.md](warehouse-and-location.md).
