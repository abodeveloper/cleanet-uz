# Item labels (QR), proof scans and label printing

Applies to: `backend/src/modules/orders/order-label.service.ts`, `backend/src/modules/orders/item-label-rules.ts`, `backend/src/modules/orders/orders.controller.ts`, `frontend/src/modules/item-labels/**`, `frontend/src/components/item-labels/**`, `frontend/src/lib/print-item-labels.tsx`
Guard specs: `backend/src/modules/orders/item-label-rules.spec.ts`, `frontend/src/modules/item-labels/item-labels.spec.ts`, `frontend/src/modules/item-labels/item-whereabouts.spec.ts`
Last verified: 2026-11-30

On screen the word is always «buyum» (item), never «gilam» (carpet): quilts and
curtains get labels too. Why behind most rules below: [ADR 0006 §1 and
§2](../../decisions/0006-workshop-orders.md).

## When a label is required
- `companies.item_labels_enabled` (default off; off = the flow does not change).
- An item is covered when it was physically touched after `item_labels_enabled_at`:
  the order was opened after it, the item was picked up after it, or it has not
  reached the workshop yet (at the customer or in the van, `picked_up_at` empty).
  Items already in the workshop must not freeze. Rule: `OrderLabelService.required`;
  the comparison runs in SQL on `created_at` (timestamp without time zone).
  Why: checking only the creation date («ochilgan sana») skipped orders opened before enabling but still at the
  customer's home.
- The driver card shows the label block at the «Mashinada» (in van) stage too.
- An item without a label (old item) and an order that is not `required` are not touched.

## No «continue without a code»
- There is NO «Kodsiz davom etish» (continue without code) path and it must not return.
  If the QR is damaged, the code printed on the label is typed in. Why: an unwashed carpet would
  turn «yuvildi» (washed).
- The code is NOT `short_id`: `short_id` is visible on screen, so typing it does not prove the item
  is in hand.
- `order_items.label_code`: random, 6 characters (alphabet and length in `item-label-rules.ts`),
  `select: false`, returned only when printing. The QR holds only this code; name and phone are
  plain text on the label.
- Method (`scan` / `manual`), printing and wrong codes are logged in `item_label_events`. A scanner
  types like a keyboard; the method is derived from typing speed and goes ONLY into the trace.
- The code field has a `Tasdiqlash` button and the result under the field (submit-on-Enter alone was
  invisible to users). After an error the manually typed code stays.
- Wrong-code limit is a company setting: `item_label_bad_limit` (0 = off, default 10) and
  `item_label_bad_window_minutes` (default 10), requested by users.
- A QR that is not ours never reaches the server and does NOT count as a wrong attempt
  (`isLabelCodeShape`).

## Printing and reissue
- Labels print ONCE and ALL together. A reprint is ONE item at a time and ALWAYS with a NEW code
  (`reissue`); the old code dies. Why: two labels with one code could stick to another carpet.
- One button only (the former «Qayta chop etish» / «Yangi yorliq» pair confused users).
- On an item not yet scanned at first intake a reprint is free (`canReprintFreely`, printer
  failure). Otherwise it needs the configurable action `ITEM_LABEL_REISSUE` plus a reason. Default:
  owner only; manager and operator can be granted it in settings. The check depends on state, so it
  lives in the service. No notification, no recipient list.
- A scanned item cannot be marked «Kelmadi» (not arrived; the server also refuses). The label of a
  terminal item errors (`labelScanProblem`). The label has no «1/4» count: the printed number would
  lie once an item is missing or added.
- The system does not know if the printer produced paper (only that printing was sent), so after
  printing it asks «Yorliqlar chiqdimi?»; «Qayta chop etish» reprints everything with new codes.
- Today printing goes through a browser window; the single connection point is `printItemLabels` (a
  portable printer plugs in there). Web first (owner decision), mobile later.

## Pickup: the driver prints at the customer's home
- Labels never print by themselves (owner, 2026-12-11): at the door the driver first sees every item in «Hammasi
  to‘g‘rimi?» (`PickupItemsPanel`) and only «To‘g‘ri, N ta yorliq chiqarish» prints. With labels off the same window
  confirms «Mashinaga oldim». Rejected: a print button above a list nobody had checked yet.
- `useLabelPrinting`: the one path for print, reprint, «Yorliqlar chiqdimi?» and «Printer ishlamadi».
- `ItemLabelChecklist stage="pickup"` (in the van) and `assertCanLabel`: own order only, until handed to the
  workshop. The driver sticks the label but does NOT scan it: a label already in hand can be scanned
  too, so it proves nothing. The proof is the scan at workshop intake. The `pickup-scan` endpoint
  stays, with no UI caller.
- A damaged label: «⋯» on the item row → «Yorliqni qayta chop etish» (one item, new code), also at
  the «Mashinada» stage.
- «Mashinaga oldim» (picked up into the van) requires every item label PRINTED or reported with the
  reason «Printer ishlamadi» (`assertPickupReady`, `label_skipped_at`, `POST /labels/skip`). Work
  does not stop in front of the customer; it is marked, and a label-less item still cannot pass
  workshop intake.
- Editing the item lines after printing KEEPS the labels (2026-12-10). Each edit line carries
  `itemId`; `recordPickupItems` updates that item in place via `planPickupItems`, so its id,
  `shortId` and label code survive. Only removed items die; new lines get new numbers from
  `highestItemIndex` (not the count, which would repeat a number after a gap). Rejected: the old
  delete-and-recreate save — every stuck label turned into «topilmadi» after any edit.
- What the label SAYS changed (service, size, weight — `labelOutdated`): the driver's item stays with its number and
  defect photos, but `label_printed_at` is cleared while the code remains; the checklist returns `stale`, the card shows
  «Yorliq eskirgan» with «Yangi yorliq», and «Mashinaga oldim» waits for it (owner, 2026-12-11). Extra work and price
  are not on the first label, so they never make it stale. Driver only (`relabel`): the workshop re-measures anyway and
  the final label carries the real size; there a printed item whose service changes is replaced and
  `voidedLabelItemIds` warns first.
  The workshop intake edit (customer brings the carpet, `receiveCustomerAtIntake`) uses the
  same `planDraftItems` (2026-12-10). Editing its item cards (`IntakeItemsPanel`) is NOT gated by unscanned
  labels: fixing a wrongly entered service comes before the scan.

## Proof steps
- `order_items.label_proofs` (JSONB): step → `{at, by}` (`LabelProof`), 15 minutes (`LABEL_PROOF_MINUTES`),
  `POST /orders/:id/labels/proof`.
- Steps (`item-label-rules.ts`): `wash_start` and `pack_start` (per item), `storage`, `dispatch`,
  `load`, `delivery` (per order). There is NO scan at wash/pack FINISH: the item is still in that
  person's hands and the old label stays inside the pack (agreed with the user).
- The check is on the SERVER: `assertItemProof` / `assertOrderProof`, also in `updateItemStatus`
  (`proofStepForStatus`); otherwise `PATCH items/:id/status` would pass without a scan.
- Workshop dispatch is TWO-sided: the workshop scans `dispatch`, the driver `load`, each for
  themselves (`assertReleaseProof`). A one-sided scanner was rejected: «berdim» could be faked, and
  for a lost carpet two records show who has it.
- `wash_start` / `pack_start` are PERSONAL (2026-12-23): only the person who scanned may start. Before, a
  neighbour's scan let someone else start without touching the item.
- Paying at hand-over asks for the SAME scan (2026-12-23): `collectOnDelivery` and `collectAtCounter` in
  `OrderDeliveryService`. The app always sends the payment with the hand-over, and that path used to skip
  the scan, the map pin and the assigned-driver check. `collectFromCustomer` alone no longer closes an
  order that is on the way.
- Proof is ONE-TIME: `assertItemProof` / `assertOrderProof` return it, `consume` erases it in the action's
  OWN transaction, last. A refused form (wrong size, sum too big) keeps the proof: before 2026-12-23 it was
  erased first and the person had to scan again for a typo. The screen asks again
  before every action (the earlier attempt's `proofSteps` do not count). The 15-minute TTL stays but
  a proof is consumed on use. Why: earlier a proof was reusable for 15 minutes, so a cancelled and
  restarted wash passed without a scan.
- The workshop intake gate is `assertIntakeReady` (`confirmIntake`). The mark `intake_scanned_at` is
  cleared after intake, so a returned carpet is scanned again.
- New action? Add: the step, the server check, `useLabelGate`, `itemLabels.step.*`.

## Intake: READ and ACCEPT are separate
- Reading a code calls `POST /orders/:id/labels/intake-check` and writes NOTHING. The screen shows
  the item CARD (№, name, size via `itemMeasure`, the same function as the label, customer) and two
  buttons: «Ha, shu buyum» (`intake-scan`; with a USB scanner Enter on an empty field) and «Mos
  emas» (`intake-mismatch`: trace `mismatch`, no intake; a new label is offered).
- Another order, already accepted, or an item not awaiting intake is not an error but a separate
  card.
- While a decision is pending the camera does not read (`paused`); the camera panel lists
  «Qolganlar»; sound is `scanSound`. UI: `use-intake-review.ts`, `IntakeScanReview.tsx`.

## Later steps (`useLabelGate`): no «Ha»
- Deliberate: the label was verified at intake; 12 items would mean 12 extra taps.
- `proof-check` (writes nothing) → on a match `proof` at once and a 5-second «№ … skanerlandi · Xato
  edi» (`proof/undo`, trace `proof_undo`).
- Another order / another item (`wrong_item`) / terminal item: the scanner stops (`ScanStopCard`,
  shared with intake). «Allaqachon» (already) is not a blocker (the label stays in the frame).
- `useLabelGate`: the scan button comes BEFORE, the confirm dialog AFTER (an open dialog would not
  focus the code field).

## UI components
- `ItemLabelChecklist`: overall state, print, scan; it does NOT list carpets (one carpet in two
  places). `ItemLabelRowControls`: the badge and the «⋯» menu on the «Buyumlar» row (reprint,
  «Kelmadi»).
- `ItemScanButton` (header): after a scan it does NOT navigate to the order. `ItemFoundDialog` says
  what the item is, where it is BY THE SYSTEM and who has it. The button is named «Buyumni
  tekshirish», never «topish» (find): the item is in the scanner's hand. If «Tizim bo'yicha» differs
  from the physical place a misplaced item shows; then «Buyum sahifasi» / «Buyurtmani ochish». The
  decision is the pure `resolveItemWhereabouts`: physical marks (in van, on rack, in warehouse, left
  the workshop), not status. Guard `item-whereabouts.spec.ts`. Since 2026-12-23 a scan by a washer,
  packager or operator opens `/workshop/items/:id` ([items-and-places.md](items-and-places.md)), never the order.
  Rejected: the dialog for them too — it reads the full item, which they may not see, and ended as «topilmadi».
- Phone: camera button beside the code field (`CameraScanDialog`, `jsqr`): fullscreen scanner
  (frame, moving line, result, `n / m`, torch, «Qo'lda kiritish»), stays open; the camera opens only
  over HTTPS.
- Settings «Namunani ko'rish» (`LabelPreviewButton`, `LabelPreviewDialog`): all three labels, test
  print.
- Not built yet: direct Bluetooth printing, an owner screen for the label trace (roadmap
  unverified).

## Label printing (58×60 mm, browser print)
Single entry point `printItemLabels`; page `@page` 58×60 (was 58×40; the receipt must fit). Brand
line in the app font Inter 800 (`BRAND_FONT`); printing waits for the font (Arial after 1.5 s
offline). Every label carries the company logo and name (no phone), black and white on the thermal
printer. Rejected variants: [ADR 0006 §2](../../decisions/0006-workshop-orders.md).

**Two item labels.**
- First (intake): company, `short_id`, QR, customer, phone, item, size. No count and no price (they
  still change).
- Final (offered as a button after packaging — `offerFinalLabel`, a message that stays until tapped; owner,
  2026-12-11, it used to print by itself; `finalLabel`, `final_label_at`): the same rows plus
  `5/6`, price and total. The code is RENEWED, later steps scan the one on the pack, the old label
  stays inside.
- Layout, three tiers: top the brand («5/6» at the right); middle QR + big № + customer (phone at
  intake) + «Qabul sanasi» (`picked_up_at`; today when printed at the customer's home); below the
  line the ITEM name and size, on the final label the price CALCULATION («6 m² × 15 000 so'm») and
  «Summa» in a frame.
- Item name comes from the service name (`itemNameFromService`: «Gilam yuvish» → «Gilam»). Intake
  label rows: «№», «Mijoz:», «Tel:», «Buyum:», by unit «2 × 3 = 6 m²» / «Soni: 1 dona» / «Og'irligi: 5 kg»; dense rows, black only.

**Order receipt (58×60).**
- Top: «Mijoz» and «Chek sanasi» on LABELLED rows; service heading with item name and count («Gilam
  · 3 ta»); below it rows PER PRICE («2 ta · 12 m² × 15 000 … 180 000», «1 ta · 6 m² × 20 000 …»).
  If space runs out a multi-price service collapses to one row, then «Yana N ta xizmat»
  (`summaryLinesHtml`).
- Discount WITH its source (`customerDiscountLines`): «Chegirma 10%», «Chegirma» (amount),
  «Qo'shimcha chegirma» (waiver; name chosen by the user). The bot and the customer cabinet use the
  same function.
- Payment method («To‘landi (naqd)»), date and time, «To‘lash kerak» in a frame. Wording:
  «Xizmatlar» (before discount), «Jami to‘lov», «To‘landi», «To‘lash kerak».
- Date format «3-noyabr 2026» (`printDate`); one apostrophe form (`typeset`: «Ko'rpa» → «Ko‘rpa»).

**Order label** (printed at workshop DISPATCH, so numbers are the latest; not at packing, because
payment/waiver would change later). One per pack, in the item-label style: «№ 12» and «3 ta buyum»,
customer, below a dashed line Xizmatlar and Chegirma (only if present), Jami to‘lov, To‘landi (no
«so'm»), at the bottom a framed big «To‘lash kerak … so‘m» or «To'liq to'langan»: the driver
collects exactly this. Numbers follow ONE rule with the bot (`customerTotals` +
`withPendingWaivers`: a waiver is also «Chegirma»). `GET /orders/:id/labels/order-summary`; prints
itself at dispatch / customer pickup; reprint from the card. The item list does not fit: each item's
price is on its own label.
