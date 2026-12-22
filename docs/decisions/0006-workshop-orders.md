# 0006 — Workshop and orders: decision log

- Date: 2026-11-30 (decisions dated inside each section; split out of `workshop-flow.md` and `orders.md`)
- Status: accepted
- Decided by: product owner (users' feedback quoted where it drove the decision)

One section per decision, in the layout of `0000-template.md` (Context / Decision /
Rejected alternatives / Consequences). The rules themselves live in
`docs/agents/workshop/` and `docs/agents/orders/`; they link here for the «why».

## 1. Item labels and proofs: every handover is proved, and a proof is used once
**Context.** A label is required when the setting is on. Users found that enabling it left orders
still at the customer's home without labels; they refused a «continue without a code» path; they
asked for READ and ACCEPT to be separate at intake.
**Decision.**
- Required = the item was touched after `item_labels_enabled_at` or has not reached the workshop yet
  (`picked_up_at` empty).
- QR damaged → type the label code (a random 6-character `label_code`, not `short_id`).
- Reprint is one item at a time with a NEW code (`reissue`); one button («Yangi yorliq» merged into
  «Qayta chop etish»); the label has no «1/4» count.
- The driver prints and sticks the label at the customer's but does not scan; the proof is the scan
  at workshop intake.
- Intake: reading writes nothing, then a card with «Ha, shu buyum» / «Mos emas». Later steps have no
  «Ha» (12 items = 12 extra taps); a match proves at once with a 5-second undo.
- Wash/pack START, storage, dispatch, `load`, delivery are proved; dispatch is two-sided; proof is
  consumed (`consume`, in the action's own transaction).
- The item scanner button is «Buyumni tekshirish».
**Rejected alternatives.**
- «Kodsiz davom etish»: an unwashed carpet would turn «yuvildi».
- Typing `short_id` as the fallback: it is visible on screen, so it does not prove the carpet is in
  hand.
- Submit on Enter only for the code field: invisible to users; `Tasdiqlash` and a result under the
  field instead.
- Condition «created after enabling» alone: it skipped orders opened earlier but still at the
  customer's.
- Scanning the label the driver already holds: «maqsadi nima?» — it proves nothing; `pickup-scan`
  stays but has no UI caller.
- One-sided dispatch scanner: «berdim» could be faked; two records show who holds a lost carpet.
- A scan at wash/pack FINISH: the item is in that person's hands and the old label stays inside the
  pack (agreed with the user).
- 15-minute reusable proof: a cancelled and restarted wash passed without a scan.
- «Ha» at every later step; a carpet list inside `ItemLabelChecklist` (one carpet in two places); an
  item scan that jumps to the order; the name «topish» (find) — the item is in the scanner's hand.
- Two reprint buttons («Qayta chop etish» / «Yangi yorliq»): users were confused.
**Consequences.** `assertItemProof` / `assertOrderProof` / `assertReleaseProof` /
`assertIntakeReady` on the server (also in `updateItemStatus` via `proofStepForStatus`); a wrong
code outside our alphabet never counts. Guards `item-label-rules.spec.ts`, `item-labels.spec.ts`,
`item-whereabouts.spec.ts`.

## 2. Label and receipt design: rejected variants
**Context.** Labels print on a 58×60 mm thermal printer; users judged several layouts and the
receipt wording («content juda yomon»).
**Decision.** Two item labels (intake without count/price; final with `5/6`, price, total and a
renewed code); a 58×60 receipt with labelled rows, price rows per price, discount lines with their
source, and an order label at dispatch.
**Rejected alternatives.**
- Page 58×40: the receipt would not fit.
- «Olingan» (unclear) → «Qabul sanasi». A single «Narx: 15 000» (unclear) → the price CALCULATION «6
  m² × 15 000 so'm».
- A black strip and a phone number in the header; a stacked variant of the right column («juda xunuk»); wide row spacing; a small video inside the camera dialog («juda oddiy»); «2x3 m = 6 m²»
  (redundant: the unit appears once).
- Arial brand line («oddiy»); Jakarta (it mixed Cyrillic names) → Inter 800.
- «Ism · sana» on one line (which date?); one «18 m²» row for carpets of different prices (it hides
  the price); wording «Jami / To'lanadi / Qoldiq» → «Xizmatlar», «Jami to‘lov», «To‘landi», «To‘lash
  kerak».
- A single «Chegirma» (source unknown) → «Chegirma 10%», «Chegirma», «Qo'shimcha chegirma» (waiver;
  the user chose the name).
- The order label with numbers at packing (payment/waiver would change later) → at dispatch; the
  first plain variant (two bold rows) «umuman yoqmadi».
**Consequences.** One function for the totals (`customerTotals` + `withPendingWaivers`) shared with
the bot and the cabinet; `BRAND_FONT`; browser print through `printItemLabels`.

## 3. Handovers are two-sided; the pickup contract is a photo
**Context.** Pressing «Sexga topshirish» or «Qaytardim» does not mean the carpet left the van;
earlier a mistaken press left it with nobody in the system. The contract was a user agreement: a
setting, mandatory, every order, the blank belongs to the company.
**Decision.** The order goes to `pending_intake` but stays on the driver's list until
`confirmIntake`; the driver can undo (`PICKUP_HANDOVER_UNDONE`, `RETURN_HANDOVER_UNDONE`). A return
goes where it came from; the disposition is computed once (`finalDisposition`). The signed contract
is a photo (`order_contract_photos`), never in `/uploads`, with a skip reason «Mijoz imzolamadi».
**Rejected alternatives.**
- Detaching the driver on press: the carpet is nowhere in the system.
- Showing unconfirmed handovers in «Topshirildi»: the order would be in two sections.
- Asking the workshop place for «Omborga qo'yish»: the choice and the question disagreed.
- Backend always requiring the workshop place: it errored on a field absent on screen.
- A hard block at the customer's door: same pattern as «Printer ishlamadi» — work continues, a
  marker is written.
**Consequences.** `needsIntakeLocation` repeats the frontend rule on the backend; memory of the last
warehouse place is one step only (`releasedStorageFields`). Guards `pickup-handover.spec.ts`,
`return-handover.spec.ts`, `order-contract.spec.ts`. Driver stage tabs and the one-active-stop rule
moved to the logistics docs.

## 4. Slot picking: suggest, show the reason, never force
**Context.** Free-text racks («2-qator», «2 qator», «II») made searching impossible. Racks, drying
place and workshop place share one model.
**Decision.**
- The company describes its rack once (`grid` default, or `linear`); the packager picks one ready
  slot; the model lives in one file (`slot-layouts.ts`) so the two copies cannot drift apart.
- The count per slot follows the PHYSICAL state; `packaging` is not counted.
- The suggestion is the LAST placed rack of the order; it is preselected but not forced; its reason
  is always written (`rackPicker.suggestedSelected`).
- Warehouse places are linear with no express mark; drying/workshop places are always linear with an
  optional express mark that is not a ban; express OR urgent gets an express slot suggestion (the
  deliberate merge of «express ≠ urgent», about the physical place).
**Rejected alternatives.**
- Busy-blocking a slot: several carpets fit one slot.
- The FIRST placed rack as the suggestion: the person would be sent to the full rack again.
- Forcing the suggestion: the slot may be full and people would pick a false slot.
- Showing the hint only when «selected ≠ suggested»: exactly the preselected case stayed unexplained
  («A1 ni kim tanladi?»).
- A row gutter on a linear rack, or «A1» for it: invents a non-existent dimension.
- A ban on «tezkor uchun» slots: «a place exists but you cannot use it».
- Giving the first express slot: everything piles on A and B–C stay empty.
- A «tezkor» mark on warehouse places: express is about work SPEED, the warehouse is where a
  finished item waits.
- Saving an express mark outside the layout; clearing old places when the layout shrinks (the carpet
  still stands there).
**Consequences.** `normalizePackagingRack` / `assertRackSlot` on the server; places outside the
layout come back in `outside`. Requiredness is in the service, never `@IsNotEmpty` in a DTO. Guards
`slot-layouts.spec.ts` (both).

## 5. Warehouse: a physical state, planning does not take the item out
**Context.** When the operator plans delivery the status becomes `ready_for_delivery` but the carpet
stays on the rack. Earlier `assignDeliveryDriver` cleared `warehouse_location`, the dispatch queue
showed no rack number, and the warehouse page lost the order at once. The card also showed two
contradictory deadlines.
**Decision.**
- «Omborda» = `stored_at IS NOT NULL` and `workshop_released_at IS NULL`; clearing only when the
  item physically leaves (`clearedStorageFields()`); `RETRIEVED_FROM_STORAGE` at dispatch.
- One retrieval date (`resolveRetrievalDate` / `effectiveRetrievalSql`): the plan replaces the
  estimate, the estimate stays as a muted trace «Taxminiy edi: …».
- The warehouse page has two sections (`pending_storage` / `in_storage`), both visible to everyone
  who can open the page.
- Work cards show only the CURRENT place, detail screens show all.
**Rejected alternatives.**
- Filtering by status: the order would vanish from the warehouse on planning.
- `warehouse_location` as the signal: the place field can be off while the carpet is on the rack;
  the stale packaging rack would look «current».
- One mixed list with a «Holat» dropdown: nobody knew which row to place without reading cards.
- Scope by ROLE (`role === 'packager'`): the permission comes from the setting; a settings-assigned
  packager landed on an empty page.
- The wording «buyurtma ombordan chiqariladi» (a false report of finished work) and «javon» in
  warehouse sentences (it also means `packaging_rack`).
- Dropping the estimate when a plan appears: the entered decision should stay in history.
- Showing all three places on work cards: they bury the answer to «where do I take it from?».
**Consequences.** Counts and list share `applyWarehouseScope`; the queue response carries
`deliveryScheduledAt` and `deliveryDriverName`. Guards `warehouse-sections.spec.ts`,
`return-handover.spec.ts`, `warehouse-retrieval.spec.ts`, `warehouse-location.spec.ts`.

## 6. «Where is the order now» is its own axis, shown calmly
**Context.** The user called the screen «chalkashlik»: only the status badge was drawn and the
warehouse place appeared nowhere. The root cause was a pair, `collectOrderPhysicalLocations` +
`OrderPhysicalLocationList`: written for the warehouse row but never CALLED; item rows were
deliberately muted as «moved to the warehouse», while the row that should replace them did not
exist. Both pieces were deleted.
**Decision.** `resolveOrderPhysicalState(order)` is the single source (web and mobile); text speaks
for the ORDER («Buyurtma omborda»); the place is a separate chip; the row is not painted; the mobile
tone is not `warning`.
**Rejected alternatives.**
- Item-level wording («Buyum hozir — Omborda: A»): the answer is order-level; the user called it a
  mistake.
- Appending the place as «: A» (the eye could not separate it) or a comma list for several racks
  (unreadable).
- A painted row: the page already has a red «shoshilinch» banner, a second coloured block would
  compete.
- A yellow banner on mobile: an order in the warehouse is normal work, not a problem.
**Consequences.** Guard `order-physical-state.spec.ts` checks the logic, that both detail screens
draw the line, and that the dead component has not returned; the i18n block rejects item words.

## 7. Timings are configurable, drying is also a queue rule, urgent has its own threshold
**Context.** Drying time, reminder lead and express wait differ per company.
**Decision.** `COMPANY_TIMINGS` in `timing-rules.ts`; defaults equal today's behaviour
(`drying_hours` = 0). Exceptions: the automatic promise (`standard_lead_days`, `express_lead_days`,
`promise_hour`, switched off by `auto_promise_enabled`) and `loss_investigation_days`, new
capabilities. The scheduler opens its query window on the widest setting and filters each order by
its own company's limit.
**Rejected alternatives.**
- Delaying only the «ready» message: the packager would pack a wet item from the list; hence
  `applyDryingFilter` + `ensureDried`.
- One shared express/urgent threshold: urgent would lose its meaning (`urgent_wait_minutes`,
  `urgent_stage_minutes` 10/25 vs 20/45).
- A reminder claim key that depends on the setting: changing the setting would resend.
**Consequences.** Guards `timing-rules.spec.ts` (urgent threshold smaller),
`workshop-gates.spec.ts`.

## 8. Readiness: only what the database can prove; block at the point of harm
**Context.** A company used to start work unconfigured: a staff member with no pay plan silently got
a ZERO rate and a service with a zero tariff wrote a zero washer fee; the tariff freezes into
`work_log` at work END, so it could not be fixed later.
**Decision.**
- Block at the point of harm, when work STARTS (`assertCanWork`, `assertCanOpenOrder`), only for NEW
  team members; the owner is not checked.
- «Configured» = `compensation_plans.configured_at`.
- The owner checklist lists only items whose state the DB shows.
**Rejected alternatives.**
- A whole-company block: one new employee would stop the workshop.
- A check at work END: the block would freeze a washed carpet in the flow.
- Three mechanisms to close items whose defaults already work, one after another, all rejected by
  the user («bazada nima sozlangani aniq emasmi?»): a «Ko'rib chiqdim» button; a named confirmation
  like «Kassa bo'sh edi» (`setup_reviewed`); a «save pressed» mark (~~`savedSection`~~). The error
  was in the ITEMS (a default is also a setting, they have no «unconfigured» state), not in the
  mechanism; the items were removed.
- Row existence as «configured»: `syncPlanBase` writes a zero-rate row itself.
**Consequences.** Guards `pay-readiness.spec.ts`, `readiness.spec.ts`; migration
`1792460000000-CompanyReadiness` marks existing plans configured.

## 9. The ready-by date: name, meaning and calculation
**Context.** Decision of 2026-11-10 with the user. `promised_at` is by when the carpet must be
packed and READY, not the handover deadline.
**Decision.** The screen says «Tayyor bo'lish muddati» (ru «Срок готовности», en «Ready-by date»);
the column name is historical. Ready = `orders.ready_at`; a ready order's deadline is fulfilled;
«vaqtida» = ready moment ≤ deadline; the count starts from `picked_up_at`; only working days count
(`attendance_rules.workDays/holidays`); a manual date (`promise_manual`) is never overwritten; at
intake only the rule is shown.
**Rejected alternatives.**
- The name «va'da»: the customer is never told that word (the bot says «Tayyor bo'ladi») and a
  formula sets the date, not a person.
- An estimated date at intake: a false promise, and an order not yet reached would look «late».
- «Eng yaqini» on TS vs «reja bori» on SQL, and looking at the window START (they disagreed): one
  rule in three twins.
- On time = closing: a customer-chosen late date is not the workshop's delay.
- A separate work calendar: it is shared with attendance. Blocking manual holiday dates: the
  customer's wish wins; the form only warns.
- Recalculating old deadlines; always-on calendar for a company that never entered one (the Mon–Sat
  default would stretch a 7-day workshop).
- Fitting the deadline to workload (m², item count, drying): not built, an open question for a
  separate decision.
**Consequences.** Guards `order-ready.util.spec.ts`, `work-calendar.spec.ts`,
`deadline-urgency.spec.ts`, `promise-work-calendar.spec.ts`.

## 10. Type and urgency are separate; one queue order; the orders module is split; stage times come from the log
**Context.** `orders.priority` (normal/express/urgent) mixed contract (deadline) with dispatch
attention and could not say «standard + urgent». `orders.service.ts` had reached 10 800 lines. A
rewash clears the stage columns.
**Decision.** `order_type` and `is_urgent` are separate columns; one queue source (`queueRankSql`,
`applyQueueDeadlineOrder`); stages split into services (support knows nothing of stages); stage
times are restored from `order_activity_logs`.
**Rejected alternatives.**
- Keeping `orders.priority`; urgent changing the deadline (it only changes the queue position).
- A per-list CASE (the order was three different orders in three places).
- Putting everything that fits nowhere into `order-support.service.ts` (measured once: 18 of 63
  helpers were truly shared).
- Reading stage times from item columns: only the LAST cycle survives a rewash.
**Consequences.** Drift guards read the whole folder (`notification-activity-coverage.spec.ts`,
`order-queue-rank.spec.ts`); `stage-timeline.spec.ts`.

## 11. On-site washing has no type, no urgent flag and no module of its own
**Context.** `order_type` is the deadline agreed when an item goes to the workshop; on-site nothing
goes anywhere.
**Decision.** `order_type` = NULL, urgent absent, the promise mirrors the visit time
(`onSiteVisitPromise`), the washer's queue is by `on_site_scheduled_at`, the deadline signal is
about the visit and fades on arrival. The server raises BadRequest on edits of type/urgent/promise.
The fulfillment type is the FIRST question of the form.
**Rejected alternatives.**
- A fake `standard`: «Tezkor» filter, queue and report breakdowns would count on-site as workshop.
- Keeping the urgent flag: a second «priority» that moves nothing (on-site has a visit schedule).
- Silently ignoring edits: it suggests «saved».
- `applyQueueRankOrder` for the washer: the list would fall back to `createdAt`.
- «Topshirish muddati o'tgan» and «vaqtida/kechikib topshirildi» for on-site: «late» would hang
  forever on a 7-day job; end of work vs visit START is always «late».
- A new «tashrif o'tkazib yuborildi» notification: the user described the red mark as enough
  («yuvuvchiga eslatib turadigan»).
- A separate module/entity: money, customer, pay, cash, reports and notifications are identical in
  both modes, splitting would duplicate the finance layer. Separation happens in the service, the
  list scope and the intake fork.
**Consequences.** Guards `on-site-no-order-type.spec.ts` (backend and frontend).

## 12. The orders list: three axes, stage first; `/orders` stays a register; service ≠ item
**Context.** Three filter dimensions need not look equal; users scan daily for «what are we working
on now?».
**Decision.** Axes STAGE → TYPE → ATTENTION; only the stage is a section switcher; counts in option
names; the default view «Jarayonda»; the open list in work order. `/orders` is the register (work
places are `/tasks`, `/operations/*`). Separately: `services.item_name` (the ITEM the customer sees)
vs `services.name` (the SERVICE for price/reports/pay), because names used to be guessed («Palos»
was mistaken).
**Rejected alternatives.**
- Three chip rows: four control rows above the table («filtr sho'rvasi»).
- Two stage flags: «Hammasi» could not be selected (the empty value fell back).
- Default «Hammasi» or by creation date: closed orders pile up and bury open work; yesterday's late
  order would sit below today's new one.
- Splitting `/orders` into pages: «#25 qayerda?», «qarzi qancha?» and search would look in two
  places.
- A type dropdown inside filters: the status vocabulary, deadline meaning and columns depend on it.
- Showing the «Standart» badge on-site: it showed a non-existent agreement.
**Consequences.** Guard `orders-list-views.spec.ts`; the service-catalog rule is
`common/settings/service-catalog.ts` (guard `service-catalog.spec.ts`).

## 13. Terminal items: they stay in history and say what happened
**Context.** An item may leave the flow (`cancelled`, `lost`). One red «Kelmadi» chip used to cover
every `lost`; the user: «bu yo'qolganmi, qabulda adashib kiritilganmi yoki bekor qilinganmi?».
**Decision.** `TERMINAL_ITEM_STATUSES` is the single source; a terminal item does not count, does
not block closing and is absent from queues; it stays drawn with a mark from `resolveTerminalItem`
(«Sexga kelmadi» yellow, «Yo'qolgan» red, «Bekor qilingan» neutral) plus a labelled reason; the
amount is drawn with «hisobga kirmaydi»; a per-order condition is written over `liveOrderItems`.
**Rejected alternatives.**
- A delete button for «kelmadi»: a lost carpet would become a traceless «mistaken entry» in one tap
  by the person with the least information.
- Forbidding extra items at intake: the carpet is physically there; unlisted it is not washed, not
  counted, nobody responsible (ADDING is allowed, the owner can cancel).
- Red for cancelled or not-arrived: a false «problem» signal.
- Hiding the amount: the compensation talk asks «how much was it?»; leaving it plain: the table
  lied.
- A «company owes the customer» balance (it would change debt accounting everywhere); mandatory
  compensation or blame at the loss dialog (a careless number, a false report);
  `expenses.order_item_id` / `payroll_adjustments.order_item_id` as the money link (superseded by
  `loss_case_id`).
- Marking mobile item rows: mobile is frozen (no new work).
**Consequences.** `terminalItemFields`, `liveOrderItems` helpers; guards
`terminal-items-visible.spec.ts`, `notification-terminal-items.spec.ts`.

## 14. Loss cases: a case, not a state; no assignee; money links to the case
**Context.** `lost` only said «not in the flow»; the work after it lived nowhere and cases sat
«unresolved» for months («yo'qolgan buyum bilan ishlaydigan qism yo'q»).
**Decision.** Table `order_item_loss_cases`, opened and closed inside the business transaction
(`LossCaseService.open/closeFromFlow`), one-way dependency; two outcomes come from the item, two
stay on the page (`COMPENSATED`, `WRITTEN_OFF`); `LOSS_RESOLVE` is separate from
`ORDER_ITEM_REMOVE`; a case is assigned to nobody; the money links via `loss_case_id`; «where and
when» is an interval (`lastSeen*` and `openedAt`).
**Rejected alternatives.**
- «O'zimga olish» + `investigating`, with `assignee_id`, `POST /losses/:id/assign`,
  `LOSS_CASE_ASSIGNED` and the «Mas'ul yo'q: N» chip: it moved nothing, the status showed a button
  press; the user called it «ortiqcha».
- `/losses/:id/resolve` accepting «found»: the case would close while the item stays lost.
- A modal work place (cramped; item detail is about measurements/team/history); merging with the
  finance report (the report says «what did it cost», `/losses` is a queue).
- Showing only the opened date: the searcher did not know where to start.
- Taking delivery PLANNING as «last seen» (`to_status = from_status`).
- A «case opened» notification (noise next to `ORDER_ITEM_LOST` / `ORDER_ITEM_NOT_ARRIVED`) and a
  `_watch` variant of the overdue reminder.
- Money on the item: a re-lost item makes two cases and only the case column tells which
  compensation is whose. A mobile result dialog (compensation/penalty need the money records);
  mobile only reads and does «Topildi».
**Consequences.** Guards `loss-case-flow.spec.ts`, `losses-page.spec.ts`; the badge counts open
cases (`ops-counts` → `losses`, `lossesOverdue`).
