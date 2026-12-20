# On-site fulfillment, the orders list, service catalog and order address

Applies to: `backend/src/modules/orders/order-on-site.service.ts`, `backend/src/modules/orders/order-query.service.ts`, `frontend/src/pages/OrdersPage.tsx`, `frontend/src/lib/role-access.ts`, `backend/src/common/settings/service-catalog.ts`, `backend/src/modules/services/**`, `frontend/src/components/services/**`, `frontend/src/components/orders/address/**`, `frontend/src/modules/customers/address-details.ts`
Guard specs: `backend/src/modules/orders/on-site-no-order-type.spec.ts`, `frontend/src/modules/orders/on-site-no-order-type.spec.ts`, `frontend/src/pages/orders-list-views.spec.ts`, `backend/src/common/settings/service-catalog.spec.ts`, `frontend/src/modules/customers/address-details.spec.ts`
Last verified: 2026-11-30

Why behind these rules: [ADR 0006 §11 and §12](../../decisions/0006-workshop-orders.md).
Normal workshop type/urgent/deadline rules: [type-urgency-deadline.md](type-urgency-deadline.md).

## On-site washing has NO type and NO urgent flag
`order_type` is the deadline agreed when the item goes to the WORKSHOP. On-site, the item
goes nowhere: the washer comes to the address and the work starts and ends that day. So
standard/express **does not exist** there — not hidden, ABSENT.
- `orders.order_type` = **NULL** (the column is nullable). A fake `standard` would count on-site in
  the «Tezkor» filter, the queue order and the type breakdown of reports as a workshop order.
- **The promise = VISIT TIME.** `promised_at` mirrors `on_site_scheduled_at` (`onSiteVisitPromise`).
  The day count, `promise_hour` and the `auto_promise_enabled` switch do not apply: there is no
  automation to switch off.
- **`promise_manual` does not work on-site:** `refresh()` deliberately bypasses it, else the
  deadline would freeze at the old date when the visit is moved.
- The server PROTECTS the record: on create the type is silently dropped (an old client sends it
  anyway); on admin edit giving `orderType` / `promisedAt` is a **BadRequest** (silently ignoring
  would suggest «saved» («saqladim»)). The only editable time is the visit.
- **Urgent does not exist either** (`is_urgent` = false). Urgent is a place in the QUEUE; on-site
  there is a VISIT SCHEDULE, where «make it sooner» means moving the visit earlier. Keeping the flag
  would add a second «priority» («ustuvorlik») concept that moves nothing. `PATCH /orders/:id/urgent` on-site →
  **BadRequest**.
- **The washer's queue is by visit time.** `applyQueueRankOrder` is NOT called here (it would
  silently fall back to `createdAt` since `pickup_scheduled_at` is always empty on-site). Order:
  `on_site_scheduled_at` ASC NULLS LAST (`order-on-site.service.ts`).
- **The visit reminder** (`pickupReminders` → «Tashrifgacha … qoldi») also queries
  `on_site_scheduled_at`. Earlier it searched only `pickup_scheduled_at`: the code existed but no
  on-site order ever reached it.
- **No «Topshirish muddati o'tgan».** The deadline signal is about the VISIT («Tashrif bugun» /
  «Tashrif vaqti o'tgan», `DeadlineSource = 'visit'`) and shows only until the washer ARRIVES
  (`picked_up_at` empty). After arrival the mark fades (the visit time naturally stays in the past;
  otherwise «late» would hang forever on a 7-day job). A closed order shows no «vaqtida/kechikib
  topshirildi» either: comparing the end of work with the visit START would always say «late». The
  decision is in ONE place, `resolveOrderDeadline`, so `DeadlineBadge` MUST receive
  `fulfillmentMode` and `pickedUpAt`.
- The same rule on the server: `effectiveDeadlineSql` returns NULL for on-site after arrival
  («Kechikkan» filter and counts); `promiseDeadlineReminders` skips on-site entirely.
- Urgent/express reminders have no on-site branches (and no `*_onsite` message keys).
- The sidebar «Buyurtmalar» red badge is NOT shown to the on-site washer: their list is limited to
  `on_site`, the badge counts workshop orders, so a click would open an empty list.
- In the create form **the fulfillment type is the FIRST question** — a fork that decides which
  questions follow, not one value in a list. Earlier type, urgent and the promise were asked in both
  modes, and the operator saw Visit time next to the promise (filling the promise turned
  `promise_manual` on).
- Not a separate module/entity. Separation happens at the RIGHT places: the service
  (`order-on-site.service.ts`), the list scope (`ordersFulfillmentScope`) and the fork in the intake
  form.

## The orders list — THREE AXES
The list has three axes in order of importance; a lower one works INSIDE the upper:
1. **STAGE** — `Jarayonda | Yopilgan | Hammasi`
2. **TYPE** — `Hammasi | Sexda | Joyida`
3. **ATTENTION** — `Kechikkan | Bugun | Shoshilinch | Tezkor`

**On screen they are NOT equal.** Only the stage is the section switcher
(`segmentTabsShell/List/Trigger`, the house style). The other two are filter selects in the table
card, next to the search (2026-12-18; look: [ui/components.md](../ui/components.md)).
Counts go INTO the option name («Sexda (19)») so they do not disappear.
- **Default view «Jarayonda»** (in progress; the daily user asks «hozir nima bilan ishlayapmiz?» — «what are we working on now?»; closed orders pile up and would bury open work). **Stage is ONE URL parameter** `stage`: empty = in
  progress, `closed`, `all` (`useListFilters` takes only the KEYS, the value comes from the URL; two
  flags made «Hammasi» unselectable because the empty value fell back to the default). `stage` is a
  UI concept; the server gets `open` / `closed`.
- **The open list comes in WORK ORDER** — `applyQueueDeadlineOrder`, not by creation date; a user
  clicking a column overrides it. The archive shows newest first.
- **Chip counts come from `GET /orders/counts`** (`countViews`) and take the SAME filters as the
  list. Each number accounts for the axes ABOVE it, not its own: «Sexda (12)» = 12 in the current
  stage; «Kechikkan (3)» = 3 in the current stage and type. Search, date and **status** are SCOPE,
  not axes: they apply to every count.
- **In the archive the attention select is absent** (a closed order is not «late»). In the on-site
  view «Shoshilinch» and «Tezkor» are absent (both do not exist there).
- `/orders` is NOT split into separate pages: it is the REGISTER, not a work place (work places are
  `/tasks`, `/operations/*`). Splitting would make «#25 where?», «how much debt?» and search look in
  two places. The fulfillment type is a SECTION at the top (tab `Hammasi | Sexda | Joyida`), not a
  dropdown among filters: the status vocabulary, the meaning of the deadline and the column set
  depend on it. The table adapts:
  - the «Tur» column is not drawn in the on-site view; in «Hammasi» an on-site row shows `—`
    (earlier a «Standart» badge showed a non-existent agreement);
  - the «Bajarish turi» column disappears once a mode is selected — for a role-limited employee
    (driver/washer/packager/on-site washer) it was always the same value;
  - the deadline header is «Muddat» ↔ «Tashrif vaqti»; the date on-site is `promised_at` (no
    delivery plan there);
  - mobile filters hide type and urgent on-site (mobile: stage as a chip row, attention in the
    filter sheet).

## Service catalog: service ≠ item, templates, translations (2026-11-22)
`services.item_name` («Gilam») is the ITEM the customer sees: the cabinet («Nimani yuvamiz?»,
prices, order rows), bot lists, the receipt («Gilam · 3 ta»), the label. `services.name` («Gilam
yuvish») is the SERVICE: price, reports, pay tariffs, staff lists, the request the operator sees.
- `services.item_kind` (`SERVICE_ITEM_KINDS`) decides the picture (earlier guessed from
  the name: «Palos» was mistaken).
- The rule is in ONE file, `common/settings/service-catalog.ts` (`serviceItemName`,
  `serviceItemKind`, `localizedService`); for an old service with an empty field, a guess from the
  name. Migration `1793670000000` fills existing ones. **A new «service name for the customer» («mijozga xizmat nomi») place
  takes `localizedService(...).itemName`, not `service.name`.**
- **Variants** (2026-12-08, owner: «bularni turi ko'p ekan») — `services.variant_name` («2 kishilik», «qalin»).
  Each variant stays a service of its own (price, unit, pay tariffs unchanged); services with the same item name
  (`serviceGroupKey`, always from the Uzbek name) are ONE card in the cabinet (`groupServices`, `VariantSheet`).
  `serviceItemName` / `localizedService(...).itemName` already contain the variant in brackets, so the receipt, label,
  bot and lead need nothing extra; a query with its own `select` must include `variantName`. «Tur qo'shish» on
  a category takes the unit, scope and pay tariffs of its first type. Rejected: a separate category table (the item name
  already is the group) and one mixed «tarif» list as in the Mavsum app — size, add-on work and urgency are
  different questions. Add-on work (collecting, laying the carpet) is NOT a variant — see the next point.
- **Size × type** (2026-12-08, owner: a blanket is single, double or for kids, AND thin or thick) —
  `services.size_name` and `services.type_name`. `variant_name` stays the full label composed from them («2 kishilik,
  qalin»), so the receipt, label, bot and old clients read one field as before. All three and their translations are
  written ONLY by `setVariantParts`. Each pair is still a service of its own.
  - The owner edits all prices of a category in «Narxlar» (`ServicePricesDialog`, `PUT /services/category/prices`,
    `updatePrices`): one transaction, an existing pair keeps its id, an emptied one is removed or archived (`removeIn`),
    a new one takes unit, place, add-ons and (if not sent) pay from the most similar type.
    Express and on-site prices are there too (`extraPriceKeys`; empty = the main price; a key not sent is untouched).
    Worker pay is in the same dialog (`ratedCells`): an existing type's pay goes through `changeServiceRates` with
    `rateEffectiveFrom`, only if changed. Order: check (`planPrices`) → pay → prices, so a refused pay saves no price and
    a bad price sends no notice. A service not in the request is untouched.
  - Old rows have no parts: the database cannot know whether a name is a size or a type. `variantParts` guesses only for the
    form; it is stored when the owner saves. Rejected: guessing in the migration.
  - The cabinet asks the size first only if EVERY type has both parts (`groupSizes`); otherwise one list.
  - Rejected: composing the label on every read — a query with its own `select` would forget a part and show two
    services under one name; typing each pair by hand as a flat type (six names for a blanket).
- **The owner's page is by CATEGORY** (2026-12-08, owner about the old form: «adashib ketdim») — card = category,
  rows = types with prices, the same order the customer sees (`GET /services/catalog`, `groupServiceCategories`).
  A category is still NOT a table: it is the services sharing `serviceGroupKey`; its common part (name, picture,
  translation, add-ons) is written to every type at once by `PATCH /services/category` (`updateCategory`, add-on
  ids kept per service by `applyCategoryAddons`). A new or moved type inherits it (`joinCategory`).
  - The form (`ServiceTypeDialog`, `ServiceCategoryDialog`) has OPEN sections, label left and fields right
    (`ServiceFormSection`): where, prices, worker fee, add-ons, description. Only translations and the report name open
    on request. Rejected (owner, 2026-12-08, «umuman yoqmayapti»): folded rows at the bottom — fee and add-ons were hidden.
  - A type row has its own pencil and shows the worker pay (owner only); the whole row opens the same dialog. Rejected
    (owner, 2026-12-08): a row that opens on click with no visible sign.
  - Usual work is added with one click (`ServiceAddonsFields`), other work by name; each row asks when, for which items,
    the customer price and the worker's pay.
  - `services.name` is not asked: `autoServiceName` builds «Ko'rpa yuvish (2 kishilik)» and it follows the category and
    type until the owner types a name («Hisobotdagi nomi»).
  - Look (owner, 2026-12-08: «dumaloqqa urg'u berib yuborgansan», «jadval qilma»): category CARDS with the system's own
    radius, height by content, ONE full-width card per row: the category on top with «Tur qo'shish» and edit, its types below.
    Rejected: two or three card columns, the category on the left with its types squeezed to the right, pill-shaped type buttons, tinted `rounded-2xl` cards, one table for all.
  - A card row is the name, the price and an on/off switch (`useSetServiceActive`, owner 2026-12-08): off hides the type
    from new orders, the bot and the cabinet; accepted items keep their price and worker pay. It sends ONLY `isActive`, so
    rates are not touched. A tap on the row edits, deleting is inside the dialog. Rejected: a bin icon beside
    the price and an inline name field — both «broke» the card.
  - «O'chirish» always works (owner, 2026-12-08: «nega o'chirib bo'lmaydi»): an unused type is deleted, one used in an
    order item or an order's agreed prices/add-ons is ARCHIVED (`services.archived_at`, `removeAll`). Archived is always
    `isActive = false`, so readers of active services need no extra check; lists and report zero rows filter
    `archivedAt`, lookups by id never do (history, payroll, open orders). A whole category: `removeCategory`.
    Restore (`restore`) brings the type back switched OFF — its price may be stale. The name is unique only among live
    services, so the same type can be added again. Rejected: refusing to delete (a dead end), and hiding by the switch
    alone (the type stays in the list forever).
  - A second type in a category must have a name (`variantProblem`); an old unnamed one can still be edited.
  - Rejected: the flat table with «Xizmat nomi», «Buyum nomi» and «Turi» side by side.
- **Add-on services** (2026-12-08, owner) — work the DRIVER does at the customer's home: «Yig'ib olish»
  (`leg: pickup`), «Solib berish» (`leg: delivery`). Defined per service (`services.addons`), workshop only. The choice
  lives on the ORDER per service with name and price frozen (`orders.service_addons`, `freezeOrderAddons`), because
  items are usually written later by the driver. Ticked by the customer in the cabinet (frozen on the lead as
  `services[].addons`, also in `detail`), prefilled for the operator (`picksFromRequest`), editable on the order.
  - **Price: inside the item's `unit_price`**, never a second money line — reports, losses, payroll, receipt and the
    mobile app all compute measure × unit price (`catalogUnitPrice` adds it when given the order).
  - Since 2026-12-11 a company may show works as separate lines and price them per piece — see «How the price is
    counted» in `docs/agents/workshop/extra-works.md`. Per-unit works stay inside `unit_price` there too.
  - An agreed price is about washing: the add-on goes ON TOP (`resolvePriceRules`, `unconditionalOverrides`).
    `service_price_overrides` therefore contains it and `service_price_rules` does not — code that turns
    overrides back into rules must subtract it (`splitItemsIntoSubOrder`).
  - Changing the type or the add-ons of an open order: `repriceItemsAfterEdit` (the add-on difference also
    reaches a hand-typed price).
  - «Odatda qilinadi» works are ticked in advance in the new order form; an empty list means «refused», NULL «not
    asked» (`usual` in `docs/agents/workshop/extra-works.md`).
  - The driver sees only the work of the current leg on the task card (`describeAddons`).
  - Rejected: add-ons as ready-made tariffs (three names for two ticks).
  - The list now also holds WORKSHOP work and work done always, with the doer's pay:
    [workshop/extra-works.md](../workshop/extra-works.md). Everything above is about what the customer picks.
  - Driver and operator percent pay grows with the order total, add-ons included.
- **Translations** — `services.translations` (`{ru:{name,itemName,variantName,description}, en:{…}}`,
  `sanitizeServiceTranslations`): empty = the Uzbek; Uzbek Cyrillic and new alphabet are NOT stored
  — converted automatically (at the end of the cabinet response). Customer path only (cabinet
  language, bot uz/ru); staff UI and printing use the Uzbek name.
- **Without a typed translation — the dictionary** (`ITEM_DICTIONARY`, `dictionaryItemName`: Gilam →
  Ковёр/Carpet, Palos, Ko'rpacha, Parda, Divan …); a name missing from the dictionary stays Uzbek;
  migration `1793680000000` writes the dictionary into existing services. Units are translated too
  (`м`, `м²`, `кг`).
- **Templates** — ready CATEGORIES with their usual types (2026-12-08, owner listed the categories):
  `CATEGORY_TEMPLATES` → flat `SERVICE_TEMPLATES` (`GET /services/templates`, `POST /services/from-templates` — each
  type is an ordinary `create` without a name, so `autoServiceName` applies). Price and staff fee are deliberately
  ABSENT; a description has no promise/deadline/discount/method (guard `service-catalog.spec.ts`).
  - Only what the company lacks (`missingServiceTemplates`): the first type is the usual one and is hidden when
    the category already has an unnamed service; an old separate «Palos» or «Ipak gilam» counts as that type.
  - WHERE it is washed is the company's answer, asked per category on the price step (workshop / on site / both with
    a second price); the template's `scope` only preselects it, so descriptions never name the place. Rejected:
    splitting the list into «Sexda» and «Mijoz manzilida» — «Gilam» appeared twice and a mattress fitted only one.
  - `ServiceTemplatesDialog`: tick → rows where a type is renamed, removed or added (`syncRows` keeps what was typed when
    going back); worker fee the same for all types or separate for each
    (`TemplateRates`; an untouched cell takes the common fee). Rejected: one fee per category — a thick two-person
    blanket is more work than a thin one (owner, 2026-12-08). A template is a start, not a mould (owner, 2026-12-08). The server checks
    every row before saving the first (`createFromTemplates`, `serviceVariantKey`); a renamed type drops the ru/en name.
- **Pictures** — `SERVICE_ITEM_KINDS`, the form list and the drawings (`ServiceArt`) are one list
  (guard `template-kinds.spec.ts`). A new kind also needs `customerItemKind` (order stage scene) and
  `defaultAboutText`.

## Driver: entering items in a dialog (owner, 2026-12-10)
- At the door the items are always editable cards (`PickupItemsPanel`): picture, name with size/type as `Badge`
  (`ServiceName`), size, works with ✓ (`itemWorkNames`), price. A tap opens `ServiceEntryDialog`: type, size or weight,
  extra work, defect and the price calculation (`entryCost`) on ONE screen; saving is immediate. A new item starts with
  the item tile (`ServiceArt` by `itemKind`). Mockup: `docs/mockups/2026-12-11-buyum-oynasi-va-yorliq.png`.
- The WHOLE item card is the tap target: one button stretched over it, photos and label controls above it. The
  number stands before the name (owner, 2026-12-11; rejected: on the right), the price is on the right from `sm` up; a defect is a plain amber line plus small photos (`DefectView` `card`), never a
  box inside the card; a removed item is the same card, faded. Rejected (owner, 2026-12-11, «dizaynga e’tibor
  bermayabsan»): only the top half was a button, so hover painted half of the card.
- In `TaskCardPricingFooter` the note under a sum and the payment method are `hint` of their line
  (`PricingSummaryLine`): «Naqd −100 000» as its own row read as subtracted twice.
- Rejected (owner, 2026-12-11, «juda ham qiyin»): a table plus a separate «Buyumlarni o‘zgartirish» mode, a three-step
  dialog and a final «Buyumlarni saqlash» — five taps to tick one work.
- Every save sends ALL items from the screen, so `useRecordPickupItems` stays pending until the list is refetched: a
  second edit on the old list would delete the item just added.
- Rejected (owner, same day): tiles inline in the line — «modalda bo‘lishi kerak»; items sharing one picture stay
  separate tiles. The operator keeps the searchable list.
- Workshop intake uses the SAME item card and window (owner, 2026-12-12, mockup
  `docs/mockups/2026-12-12-sex-qabul-buyum.png`; replaces «workshop intake keeps the searchable list» of 2026-12-11):
  items are `ItemCard`s (`IntakeItemsPanel`); a customer-brought order is edited by tapping a card, saved at once
  (`useReceiveCustomerIntake`, all lines); a driver-brought one adds an extra item through `ServiceEntryDialog` with
  the note field (`AddItemsAtIntakeLineDto` now takes `addons`, price still from the catalog). Rejected: the
  searchable list and the «Buyumlarni kiritish» dialog — long «Adyol yuvish (2 kishilik, qalin) (dona)» rows, no
  price, no extra work, two buttons named «Buyum qo‘shish».
- A size/type button shows the wash price that button would give, the other choice kept (`pickPrice`, agreed price
  first); nothing while it is not exact — the other question unanswered or the pair missing (owner, 2026-12-12).
  Rejected: «70 000 dan» on every button — numbers everywhere and «dan» unclear.
- Item and type are never joined with «·» there (owner, 2026-12-11). A kg item (curtain) or an unmeasured m² item shows
  the unit price and says when the total appears (`entryCost` → `unitPrice`). Weight per item is OPTIONAL at the
  customer's door, like carpet size (owner, 2026-12-11: «haydovchida tarozi ham bo‘lishi mumkin»): `weight` in
  `RecordPickupLineDto` → `area`; empty → the workshop weighs it. Rejected: only the workshop enters weight. A pending kg item says weight, not size (`pendingText`).
  - Several new items at once (2026-12-11, owner: «hammasini alohida kiritib chiqamanmi»): size, weight and works are
    typed ONCE and go to all; the switch «Har biri alohida» opens a card per item, filled from the common values. An item
    with nothing to differ in (a pillow without works) shows neither. Rejected: a card per item by default — four equal
    carpets meant typing the same size four times.
- With «Har biri alohida» on, each item has its own card (own size and work) plus a «Hammasiga» row
  (`unitsFromLine` → `linesFromUnits`; identical items merge back into one line). Rejected: a
  «n / N» counter — it never said WHICH carpet, and carpets of different sizes could not share a line
  (owner, 2026-12-10). Mockup: `docs/mockups/2026-12-10-har-gilam-alohida.png`.
- An item with paid work shows its price breakdown («15 000 yuvish + 1 000 yig‘ib olish»,
  `priceBreakdownText`, server `itemPaidWorks`) instead of the struck-through «Tizimdagi narx».
- `GET /orders/form-data` ranks services by use (`rankServicesByUse`, `SERVICE_USE_WINDOW_DAYS`).
- A draft edit never sends the item's old price back (`buildPickupPayloadKeepingItems`): it was taken as a manual
  price and stayed when the service or the work changed.

## Address when opening an order — cabinet style (2026-11-22)
`OrderAddressBlock` (`components/orders/address`, «Buyurtma ochish» → address card;
`CustomerLocationPicker` stays on other screens):
- At the top: the addresses the customer saved in the cabinet (`GET /customers/:id/addresses`, one
  tap — the point is `office`, exact); the selected address card (small OSM tile, point state,
  «Xaritada o'zgartirish»); entrance · floor · apartment · landmark in SEPARATE fields; below
  «Haydovchi ko'radi: …».
- The database still holds ONE `address_details` text (`composeAddressDetails` ↔
  `parseAddressDetails`, `modules/customers/address-details.ts`). A full text written by the
  cabinet/bot (with « · ») splits into street and detail via `splitFullAddress` (earlier everything
  sat in «Manzil» and «Mo'ljal» was empty).
- Map pick — `MapPickDialog`: the point is fixed at the centre, the map moves, the name updates
  itself (house number with the street), search on top; no coordinates and no technical text; the
  chosen point is `map` (approximate).
