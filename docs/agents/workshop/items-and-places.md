# «Buyumlar» and «Joylar»: where every item is

Applies to: `backend/src/modules/operations/workshop-item-list.ts`, `backend/src/modules/operations/workshop-places.ts`, `backend/src/common/utils/item-place.util.ts`, `frontend/src/pages/WorkshopItemsPage.tsx`, `frontend/src/pages/WorkshopPlacesPage.tsx`, `frontend/src/pages/WorkshopItemPage.tsx`
Guard specs: `item-place.util.spec.ts`, `workshop-item-list.spec.ts`, `workshop-items.spec.ts`, `workshop-locations.spec.ts`, `orders-lifecycle.int.spec.ts` («Buyumlar» va «Joyini yozish»)
Last verified: 2026-12-23

Owner, 2026-12-22: phase 3 of the workshop plan. Mockup: `docs/mockups/2026-12-22-buyumlar-joylar.html`.
Question answered: «Bu buyum hozir qayerda va kimda?». Slot layouts and modes are in [physical-slots.md](physical-slots.md).

## Who sees it
- Owner, manager, operator, washer, packager (`canAccessWorkshopItems`). A worker sees the WHOLE workshop, not only their
  line: they look for an item a colleague put away. Their queue stays in the line pages.
- The payload is picked by hand: **no price, no debt, no customer phone**. A washer or packager does not get the start time
  of a colleague's running work (`who.since` is null) — that is a performance figure for the manager.
- `/workshop/items/:id` is the short item page for workers and the operator; the owner and the manager open the full item
  page. A scan opens the same page. An item not in the workshop: «Bu buyum hozir tsexda emas».

## One list, one count
- `loadItemList` feeds both pages and is returned whole; tabs, search, filters and «Yana N ta» work in the browser, so a tab
  count always equals its rows. Rejected: server paging — the counts would need a second query that could disagree.
- `itemFactOf` is shared with «Umumiy», the badge is `orderStateOf` over one item: the three pages cannot disagree.
- Order: most urgent first. Search uses the raw `shortId` (`formatShortId` puts a non-breaking hyphen in it).

## Where an item is (`itemPlaceOf`)
- The place follows the item's stage: intake → drying → rack → warehouse. `stored_at` wins: such an item is in the
  warehouse, not on the rack. An item being washed keeps its intake place; without one it reads «Xodimning qo‘lida».
- The number on a stage tab = the sum of its area cards = the sum of the slots; a code outside the layout is shown under
  «Ro‘yxatda yo‘q joylar».

## «Joyini yozish»
- `setItemPlace` writes the intake, drying or rack place; roles: owner, washer, packager. The manager and the operator see
  the list without the button — they do not stand next to the item. Written to the activity log.
- The server checks the stage: intake only while waiting for washing, drying only when washed and not taken for packing,
  rack only when packed and still in the building.
- «N ta buyumning joyi yozilmagan» counts only items the server would accept (`askedPlaces`): intake and rack when the
  place is `required`, drying also when optional. Not counted: items in work, items being dried again, the warehouse.
  A company that uses no places does not see this block at all — «hammasi yozilgan» would be untrue.

## Old entrances
- «Joylar» on «Yuvish» / «Qadoqlash» opens this page; `?view=locations` and `/workshop-locations` redirect to it. The old
  panel was removed on web (one home per fact); the frozen mobile app still uses its endpoints.
