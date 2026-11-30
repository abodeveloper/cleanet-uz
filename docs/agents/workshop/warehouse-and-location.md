# Warehouse state and «where is the order now»

Applies to: `backend/src/modules/orders/order-query.service.ts`, `backend/src/modules/orders/order-workshop.service.ts`, `backend/src/common/utils/order-storage.util.ts`, `frontend/src/modules/orders/utils/order-physical-state.ts`, `frontend/src/modules/orders/utils/physical-locations.ts`, `frontend/src/modules/orders/utils/warehouse-retrieval.ts`, `frontend/src/pages/WarehousePage.tsx`, `frontend/src/pages/tasks/WarehouseCards.tsx`, `frontend/src/components/orders/PhysicalLocationList.tsx`
Guard specs: `frontend/src/pages/warehouse-sections.spec.ts`, `backend/src/modules/orders/return-handover.spec.ts`, `backend/src/common/utils/order-storage.util.spec.ts`, `frontend/src/modules/orders/utils/warehouse-location.spec.ts`, `frontend/src/modules/orders/utils/warehouse-retrieval.spec.ts`, `frontend/src/modules/orders/utils/order-physical-state.spec.ts`
Last verified: 2026-11-30

Where the warehouse PLACE codes come from (linear, no express mark):
[physical-slots.md](physical-slots.md). Why behind these rules: [ADR 0006 §5 and
§6](../../decisions/0006-workshop-orders.md).

## Planning delivery does NOT take the item out of the warehouse (IMPORTANT)
When the operator plans delivery the status becomes `ready_for_delivery`, but the carpet
is still ON THE RACK: the person who dispatches from the workshop takes it out later.
- «Omborda» (in storage) is a PHYSICAL state, not a status. The signal is `stored_at IS NOT NULL`
  AND `workshop_released_at IS NULL` (completed/cancelled orders excluded); the single scope is
  `applyWarehouseScope` in `order-query.service.ts`. The counts use the same rule: if list and
  counts drifted, the screen would show «0» with rows in the list.
- The signal is `stored_at`, NOT `warehouse_location`: the place field may be switched off in the
  company settings, then the place is empty while the carpet still stands on the rack. (The old
  wording `warehouse_location IS NOT NULL` was wrong.)
- The `RETRIEVED_FROM_STORAGE` event is written at workshop dispatch (`workshopReleasedAt`), NOT at
  planning; the item is taken from the rack exactly then (guard `return-handover.spec.ts`).
- Warehouse traces are NOT cleared at planning. Earlier `assignDeliveryDriver` wiped
  `warehouse_location` and the dispatch queue showed no rack number. Clearing happens only when the
  item PHYSICALLY leaves: at workshop dispatch (`workshopReleasedAt`) and when the customer collects
  it themselves — via `clearedStorageFields()` in `common/utils/order-storage.util.ts` (see also
  `releasedStorageFields`, [pickup-handover.md](pickup-handover.md)).
- Occupancy of a warehouse place follows the same physical rule (place written,
  `workshop_released_at IS NULL`), never a status filter.

## Card and dialog wording
- The card says «Yetkazish rejalashtirilgan — sexdan berilguncha omborda turadi»: no further action
  is expected from the warehouse person.
- The scheduling dialog hint (`tasks.warehouse.scheduleHint`): «buyum omborda qoladi — haydovchi
  kelganda sexdan beriladi».
- Both texts say OMBOR (warehouse), never «javon» (rack): «javon» also means the packaging rack
  (`packaging_rack`), a second meaning that blurs where the item is. Texts do not name roles (who
  dispatches comes from the `WAREHOUSE_DISPATCH` setting). Why: earlier it said «buyurtma ombordan
  chiqariladi», a false report of finished work.

## Warehouse page: TWO sections
- `pending_storage` («Omborga qo'yish»: the queue to act on; the sidebar badge counts this) and
  `in_storage` («Omborda»: stock on the racks; delivery is planned when the customer asks) are
  separate sections. The default section is the placing queue. Earlier both were one list told apart
  only by a «Holat» dropdown. The placer has no section choice: their job is only to place.
- Section counts (`GET /orders/warehouse/counts` → `pendingStorage`, `inStorage`) are INDEPENDENT of
  the status filter; the deadline counts (`overdue/today/upcoming`) are computed INSIDE the chosen
  section — otherwise switching section would change the other's count.
- Both sections are visible to EVERYONE who can open the page. Who put an item on the rack must also
  be able to find it there. Earlier scope was by ROLE (`role === 'packager'`) although the
  permission comes from the SETTING: a washer with the same permission saw both, a settings-assigned
  packager landed on an empty page. Guard `frontend/src/pages/warehouse-sections.spec.ts`. Section
  enums: `pending_storage`, `in_storage` in `common/enums/index.ts`.

## One retrieval date: the plan replaces the estimate (IMPORTANT)
The warehouse card carries two dates: `expected_retrieval_at` — the ESTIMATE entered at storing
(«mijoz bir hafta ichida oladi»), and `delivery_scheduled_at` — the exact time AGREED with the
customer. The estimate is not deleted once a plan exists (the entered decision stays in history), so
earlier the card showed two contradictory deadlines («Olib berish: 12-sentabr» next to a driver
booked for 10 September).
- Decision in ONE place: `frontend/src/modules/orders/utils/warehouse-retrieval.ts` →
  `resolveRetrievalDate` (web and mobile share it) and its SQL twin `effectiveRetrievalSql` in
  `order-query.service.ts` = `COALESCE(delivery_scheduled_at, expected_retrieval_at)`. Filter,
  counts, order, and the deadline chips («Kechikkan/Bugun/Kelgusi») all run on this expression.
- A superseded estimate does not vanish: it stays as a muted trace («Taxminiy edi: …»), like the
  physical-location list, so a moved date is visible but not equal to the current date.
- The warehouse queue response therefore also returns `deliveryScheduledAt` and
  `deliveryDriverName`; without them the frontend decision would be a dead branch (the field always
  empty, the estimate shown). The scheduling dialog is prefilled with the estimate (the operator
  talks with the customer about that date) but not forced.
- Order detail has a WAREHOUSE BLOCK: place, reason for storing, estimated retrieval date. The
  estimate is a separate row only when NO plan exists; once a plan exists it drops into the muted
  note of the «Yetkazish vaqti» row (`resolveRetrievalDate`).

## Where the item has been (trace) vs where it is (work cards)
- `collectItemPhysicalLocations` returns ALL places (workshop place, drying place, rack) and marks
  only the CURRENT one `current: true`. Earlier it dropped every place not matching the current
  stage, so after packaging the workshop and drying places vanished. On screen the current place
  gets a dot and strong colour, past ones are muted (`PhysicalLocationList`).
- On WORK cards («Tayyor buyurtmalar», warehouse, driver) only the CURRENT place shows: the person's
  one question is «where do I take the carpet from?» («gilamni qayerdan olaman?»). Three places in one row («Sexdagi qabul joyi:
  A1 · Quritish joyi: 2-qator · Qadoqlash javoni: A2») bury the answer. Cards use
  `currentItemPhysicalLocations` (`ReadyOrderItemsSummary`); order detail and the item page show ALL
  («where has it been?» — «buyum qayerlardan o'tgan?»).
- An item in the warehouse has NO current place: it was moved from the packaging rack to the
  warehouse rack, so the old rack cannot be sent to. `packaging_rack` stays in the list as a trace
  but not `current`; the warehouse place is an order-level row of its own. Guard
  `warehouse-location.spec.ts`.
- «In the warehouse» is `stored_at`, NOT the place (`isOrderInWarehouse` in
  `order-physical-state.ts`: `storedAt` is the signal and `warehouseLocation` a fallback). With the
  place field off, going by place alone would show the stale PACKAGING rack as current and send the
  person to an emptied cell. `collectItemPhysicalLocations` takes `orderStoredAt` and calls the same
  function; the backend `applyWarehouseScope` reads the same column.

## «Where is the order now»: an axis separate from status
`status` gives the next STEP, not the physical place: one `ready_for_delivery` hides three physical
states (on the rack / in the warehouse / dispatched), and a warehouse order may have a plan or not.
A plan does not take the item off the rack.
- Source heading: «BUYURTMA HOZIR QAYERDA» («WHERE THE ORDER IS NOW») — an arrow SEPARATE from status.
- Single source: `frontend/src/modules/orders/utils/order-physical-state.ts` →
  `resolveOrderPhysicalState(order)` (web and mobile). Returns `place` (`warehouse` |
  `packaging_rack` | `released`), `locations` and `deliveryPlanned`. `null` = no answer at order
  level: on-site orders, closed orders, or a workshop stage where the place is at ITEM level (shown
  in the item table).
- Empty `locations` is normal (place field off): the screen says «joy belgilanmagan» (place not
  set), better than the false impression «the carpet is in the workshop» («Gilam sexda»).
- A rack may hold several places — ALL are returned (one would hide where half the order is).
- An item in `packaging` is NOT counted on the rack (still in the packager's hands), same as
  `RACK_PLACED_STATUSES`.
- Which hint shows is decided in the same file (`physicalStateHintKey`), not on screen, else web and
  mobile would read one order differently.
- Text speaks for the ORDER («Buyurtma omborda»), not the item: the answer is order-level and an
  order has several items (item-level places are in the item table). The i18n guard rejects the
  words «buyum / буюм / предмет / item» in this block.
- The place is a separate CHIP (`A`, `A1`, `A2`), not appended to the text; the row is NOT painted
  (plain card, colour only on the icon wrapper and chip), because the page already has a red
  «shoshilinch» banner. On mobile the tone is not `warning`: an order standing in the warehouse is
  normal work.
- Screens: web — the line under the status badge (`OrderPhysicalStateLine`); mobile — a `Callout`
  under the state card.
- Guard `order-physical-state.spec.ts`: logic, that both detail screens draw the line, and that the
  dead warehouse component (~~`collectOrderPhysicalLocations`~~ + ~~`OrderPhysicalLocationList`~~)
  has not come back.
- Why the dead pair was deleted: it was written for the warehouse row but never CALLED, item rows were deliberately dimmed as «omborga ko'chgan» («moved to the warehouse»), and the row that should have appeared in their place did not exist.
