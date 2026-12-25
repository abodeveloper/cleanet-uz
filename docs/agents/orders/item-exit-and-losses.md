# Items leaving an order (terminal items) and loss cases

Applies to: `backend/src/common/enums/index.ts`, `backend/src/common/utils/order-items.util.ts`, `backend/src/modules/orders/order-support.service.ts`, `backend/src/modules/orders/order-intake.service.ts`, `backend/src/modules/orders/order-delivery.service.ts`, `frontend/src/modules/orders/utils/terminal-item.ts`, `backend/src/modules/losses/**`, `backend/src/entities/order-item-loss-case.entity.ts`, `frontend/src/pages/LossesPage.tsx`, `frontend/src/pages/LossCaseDetailPage.tsx`
Guard specs: `frontend/src/pages/tasks/terminal-items-visible.spec.ts`, `backend/src/modules/notifications/notification-terminal-items.spec.ts`, `backend/src/modules/losses/loss-case-flow.spec.ts`, `frontend/src/pages/losses-page.spec.ts`
Last verified: 2026-12-25

Why behind these rules: [ADR 0006 §13 and §14](../../decisions/0006-workshop-orders.md).
The permissions `INTAKE_CONFIRM`, `WAREHOUSE_DISPATCH`, `ORDER_ITEM_REMOVE`, `LOSS_RESOLVE` are in
the permissions doc.
- Full action names: `COMPANY_ACTIONS.ORDER_ITEM_REMOVE` and `COMPANY_ACTIONS.LOSS_RESOLVE` are configurable actions (default owner only; the operator or manager can be granted them in settings).

## An item LEAVES the order but stays in history
Two ways: `cancelled` and `lost`. Both are **terminal**.
- Single source: `common/enums` → `TERMINAL_ITEM_STATUSES` + `isTerminalItemStatus()`. New code that
  checks item status calls it, never its own list.
- A terminal item:
  - **does not count** — `recalculateOrderTotal` skips it, the customer does not pay for it;
  - **does not block closing** — `syncOrderStatus` counts only LIVE items (earlier
    `every(s => COMPLETED)` left an order open forever because of one left item);
  - **is absent from queues** — queues filter on exact statuses; no extra filter needed.
- If ALL items leave, the order itself becomes `cancelled` by the system (`cancelled_by_id` and
  `cancel_reason_category` stay empty). **The last or only item CAN be marked lost** (`markItemLost`,
  `markItemMissingAtDispatch`; owner's decision 2026-12-25). Earlier the server said «cancel the order
  instead», and a lost single carpet got no case, no compensation and no penalty. CANCELLING the last
  item is still refused (cancel the order: the reason category is asked there), and so is «kelmadi» at
  intake: there the owner marks it on the order page. Rejected: keep the order open until the case
  closes (needs a new order state in every list and queue).
- Money already taken for such an order is not refunded by itself: the order page and a toast say how
  much the cashier must give back (`warnOverpaid`, `orderDetail.cancel.refundDue`).
- The system cancel writes NO `ORDER_CANCELLED`: the customer must not get «buyurtmangiz bekor qilindi»
  about a lost carpet; a person tells them. The field worker on the way still gets «Borish shart emas»
  (`fieldOnTheWay`). The Kabinet and the bot do show the order as cancelled. In the cancel report the
  reason is `item_missing`, not «eski yozuv».
- `cancelOrder` leaves a `lost` item `lost`: its case is still open, and overwriting it with `cancelled`
  hid «Topildi». When found, an order cancelled BY A PERSON stays cancelled (the item becomes
  `cancelled`, the case closes as found); an order cancelled by the system reopens.

**Three things are deliberately SEPARATE** (for a lost item):
1. **Item** — `lost`, with `lost_from_status`. When found it returns to EXACTLY that stage
   (`/orders/items/:id/found`).
2. **Customer** — no charge for a lost item (automatic). Compensation is separate:
   `ExpenseCategory.COMPENSATION` («Mijozga tovon») — a cash-place expense, visible in the finance
   report. There is NO «company owes the customer» («korxona mijozga qarzdor») balance, deliberately (it would change debt
   accounting everywhere).
3. **Staff** — liability is a separate `StaffLiability` penalty (`StaffPenaltyType.LOST_ITEM`) set
   by the admin.

- Report: **Hisobotlar → Moliya → Topilmagan buyumlar** (`GET /reports/losses`), net loss = compensation −
  penalty. Money is linked to the LOSS CASE (below).
- **Work already done is KEPT.** A washer who washed the carpet did the work: `work_log` stays
  `COUNTED` (`order_item_work_logs`). Liability for the loss is another matter; the two are not mixed.
- **An overpayment is NOT refunded automatically.** When an item leaves, the total drops and the
  customer may have overpaid. The response returns `overpaidAmount`: the system SHOWS it but no
  money leaves the cash place unnoticed by the admin. A refund goes through the existing «refund»,
  by the admin's decision.

## At intake: «KELMADI» is not delete
When what the driver wrote and what reached the workshop disagree, the receiver has
`PATCH /orders/items/:id/not-arrived` (`order-intake.service.ts`).
- No delete button: this is not an entry mistake but a mismatch between TWO PEOPLE, and the receiver
  cannot tell three possibilities apart (driver wrote it wrong / lost on the road / the customer
  took it back). A delete button would turn a LOST carpet into a «mistaken entry» in one tap —
  traceless, and done by the person with the least information.
- The receiver's job is to REPORT: the item becomes `lost` (`lost_from_status = pending_intake`);
  the message goes FIRST to the **driver** (still near, the item may be in the van):
  `ORDER_ITEM_NOT_ARRIVED`, a separate event type from `ORDER_ITEM_LOST` (different audience); if it
  turns up in the van, «Topildi» returns it to EXACTLY the awaiting-intake state; whether it is a
  mistaken entry or a real loss is decided by the OWNER.
- The control message names BOTH people: «Qabul qilmoqda: …» (the actor) and «Olib kelgan: …» (the
  driver, `data.driverRole/driverName`): the owner can call both from the message (the code that
  builds it lives in `notification-router.service.ts`).
- **The owner has TWO decisions** (in the `lost` item menu): **«Topildi»** (found: back to its
  previous stage) and **«Xato yozuv edi — bekor qilish»** (it was a mistaken entry: no such item at
  all). Without the second a mistaken entry would hang as «lost» forever and dirty the loss report.
  On cancel the `lost_*` traces are cleared and `cancelled_from_status` keeps the REAL stage (not
  `lost`). It works on a COMPLETED order too (the other carpets are usually delivered first), and then
  neither total nor status is recalculated. The same button is on the case page (`canMarkMistake`).
- Permission is `INTAKE_CONFIRM` (no separate action; whoever can accept can record the mismatch).
  It is deliberately narrow: only at `pending_intake` and only for this reason. The last item
  awaiting intake cannot be marked «kelmadi»: nothing arriving at all is another event.
- **At workshop dispatch «TOPILMADI»** (not found) is the pair of this logic: the carpet should be
  on the rack/in the warehouse but is not at pick-up. `PATCH /orders/items/:id/missing-at-dispatch`,
  permission `WAREHOUSE_DISPATCH` (the person who dispatches). The status goes to `lost` AT ONCE (no
  ghost inventory); compensation/blame later in `/losses`; the case kind is `missing_at_dispatch`.
  No wait before admin confirmation: a «suspect» («shubha») state would falsely show «ready».
- **EXTRA at intake: here ADDING is allowed** (`POST /orders/:id/items/at-intake`,
  `ORDER_ITEM_EXTRA_ARRIVED`). The rule is reversed on purpose: for a missing item there are three
  possibilities the receiver cannot tell apart, but for an extra item the carpet PHYSICALLY stands
  here — if not added it is not tracked at all (not washed, not counted, nobody responsible). Adding
  breaks nothing: the entry goes to the log and the owner can cancel later. The receiver gives only
  the SERVICE and the COUNT; the price comes from the catalog (a commercial decision is not changed
  in the workshop), size optional.
- `deleteOrderItem` is only for a `pending` item (an «entered by mistake» row). An item with work
  started is NOT deleted but CANCELLED, else the trace of who/when/why would vanish
  (`orders.service.ts`; permission `ORDER_ITEM_REMOVE`).

## A terminal item does not vanish from the row
On the intake card, the order page and the **ready-order card** it stays drawn (struck through) with
a red mark; otherwise the person who marked it thinks «nothing happened» and the action would not
differ from delete. The header count is of LIVE items («Qadoqlangan buyumlar (3)» must not contain
the cancelled one). The frontend single source is `modules/orders/utils/terminal-item.ts`: never
hand-write `'lost' || 'cancelled'` (this very duplication made one table follow the rule and another
not). Guard `terminal-items-visible.spec.ts`.

**A mark alone is NOT enough — it must say WHAT HAPPENED (IMPORTANT).** Earlier one red chip said
«Kelmadi» for EVERY `lost`, even for an item lost after being washed and packed, and the reason was
invisible. The user: «is it lost, mistaken at intake, or cancelled?» (the red chip did not say «NIMA BO'LDI» — «what happened») — three different events under
one mark. The difference IS in the data, so nothing is guessed. Single source:
`resolveTerminalItem(item)` in `modules/orders/utils/terminal-item.ts`:

| State | Mark | Colour | Known from |
|---|---|---|---|
| `not_arrived` | «Sexga kelmadi» | yellow | `lost_from_status = pending_intake` |
| `lost` | «Yo'qolgan» | red | lost from another stage |
| `cancelled` | «Bekor qilingan» | neutral | `item_status = cancelled` |

- **Colour tells the states apart.** Painting a cancelled item red would give a false «problem» («muammo bor»)
  signal (nothing is lost). Not-arrived is not red either: it is not a loss, it is a mismatch
  between two people's records, still being checked.
- **The REASON is always written** («Sabab: …», `TerminalItemNote`): only it separates «entered by
  mistake» («xato kiritilgan») from «left in the van» («mashinada qolib ketdi»). A label-less text would read as a continuation of the mark, so it
  has a label.
- **The lost-from stage name comes from the status dictionary** (`explainFrom` → `{{stage}}`). If
  the stage is unknown `explain` is used, so an unfilled `{{stage}}` never shows.
- **The amount IS drawn and marked «hisobga kirmaydi» (not counted)** (`TerminalItemLineTotal`).
  Earlier it looked normal and the table lied: four rows did not add up to «Yakuniy summa». Hiding
  it entirely is wrong too: negotiating compensation asks «how much was this item?» («bu buyum qancha turardi?»).
- **The price card follows the same rule** (`OrderPricingCard`): it is about money, so «not counted»
  must answer first there.
- Mobile: the card total is computed by mobile itself, so a removed item must not enter the sum (web takes `subtotalAmount` from the backend, which is already right). Mobile item rows were not marked at all (`TaskItemsPriceBlock`, `OnSiteTaskCard`): the driver saw a carpet that never arrived like a live item and tried to take it.
- **The reason must be in the QUEUE response too** — no matter how many texts the frontend has, an
  empty field stays empty: queue mappings sent only `itemStatus`. Single source:
  `terminalItemFields(item)` in `common/utils/order-items.util.ts` adds `lost_from_status`,
  `lost_reason`, `cancel_reason` ONLY for a terminal item (three empty fields on every live item
  would bloat the response). A new queue calls this helper.

## A per-ORDER condition is written over LIVE items (IMPORTANT)
Single source: `liveOrderItems(items)` in `common/utils/order-items.util.ts` (frontend: `liveItems`
in `modules/orders/utils/terminal-item.ts`). `syncOrderStatus` already works this way; elsewhere
forgetting it makes **status and actions contradict**.

Two dangerous shapes — both break on a terminal item:
```ts
items.every((i) => i.itemStatus === X)   // all are not X
items.some((i) => i.itemStatus !== X)    // some is not X
```
One cancelled item caused:
- the «order ready» notification to be switched off entirely (a dead branch);
- «assign the delivery driver» («Yetkazish haydovchisini tayinlash») to be blocked with «all items must be packed» (server and button);
- on-site start/cancel and the re-visit window to be blocked; editing item rows at intake to be
  blocked;
- the split condition «at least one item must remain» («kamida bitta buyum qolsin») to be satisfied falsely.

**Exception:** checks over items the user PICKED EXPLICITLY (`dto.itemIds`): a picked cancelled item
is an error there and the message is right.
Guards read the source text, look for the two shapes and require them to be over
`liveOrderItems(...)`: `notification-terminal-items.spec.ts` (backend, the whole `modules/orders`
folder) and `terminal-items-visible.spec.ts` (frontend).

## Loss cases — a CASE, not a state
**UI name: «Topilmagan buyumlar»** (one case: «topilmagan buyum ishi»), owner's choice 2026-12-25;
earlier «Yo'qotishlar» / «yo'qotish ishi». That word also meant money loss and a lost customer. Rejected:
«Yo'qolgan buyumlar» (an item that never arrived is often not lost), «Buyum qidiruvi» (hides the money
part). Routes, tables, enums and translation keys keep `loss*`.

`item_status = lost` only says «the item is not in the flow» («buyum oqimda yo'q»). The work after it — who searches,
until when, is compensation paid, is someone to blame — lived nowhere: the item left the queues and
the loss sat «unresolved» («hal qilinmagan») for months. The user: «there is no part that works with lost items».

So loss is a separate table: `order_item_loss_cases` (`OrderItemLossCase`). The item columns
`lost_*` stay: they record the EVENT, the table records the WORK.
- **The case opens automatically**, never by hand: when an item is marked `lost`
  (`LossCaseKind.LOST`) and when «kelmadi» is recorded at intake (`NOT_ARRIVED`).
  `LossCaseService.open/closeFromFlow` is deliberately small and called INSIDE that business
  TRANSACTION (else the half-state «item lost, no case» — «buyum yo'qolgan, lekin ishi yo'q»). The link is one-way: the order stages know
  the loss case, never the reverse (`modules/losses` does not import `modules/orders`).
- **Two outcomes come from the ITEM:** «Topildi» returns the item to the flow, «xato yozuv edi»
  cancels it. Both close the case themselves, so `/losses/:id/resolve` REJECTS them
  (`LossCaseOutcome.FOUND`): otherwise the case would close «found» while the carpet is still lost
  in the system. The decisions that stay on the page are `COMPENSATED` and `WRITTEN_OFF`.
- **Found AFTER a manual close also counts:** `closeFromFlow` takes the LATEST case, open or not, and
  sets `FOUND`. Earlier it looked only for an open one, so a carpet back in the flow stayed «tovon
  to'lanmaydi» in the report. The old decision stays in the case history (`LOSS_CASE_RESOLVED`).
- **«Topildi» permission is `LOSS_RESOLVE`, NOT `ORDER_ITEM_REMOVE`.** It does not REMOVE the item,
  it RETURNS it to the flow: whoever searches must be able to record the find without the «delete
  this row» («bu qatorni o'chirish») right. Both actions default to the same (owner only), so nothing changes for an
  unconfigured company. The two items in the item menu are under SEPARATE gates
  (`actions.markItemFound` ↔ `actions.removeItem`); «xato yozuv edi — bekor qilish» stays on the
  removal right.
- **The outcome and the CONCLUSION are mandatory, money never.** The compensation amount is agreed
  with the customer and the blame is not known at once; if demanded, staff would type a number
  without thinking and the report would be false. A case staying `open` is normal.
- **A case is assigned to NOBODY, deliberately.** Earlier there was «O'zimga olish» and the status
  went to `investigating`, but assigning moved NOTHING: the same person searches anyway and the
  decision stays with everyone holding `LOSS_RESOLVE`; the status showed a button press, not a stage
  (the user called it «extra»). Removed with it: the `assignee_id` column,
  `LossCaseStatus.INVESTIGATING`, `POST /losses/:id/assign`, the `LOSS_CASE_ASSIGNED` event and the
  «Mas'ul yo'q: N» chip. The responsibility trace stays at closing (`closed_by_id` and the log); the
  open case is in the list and the sidebar badge, OLDEST on top.
- **«WHERE and WHEN» («QAYERDA va QACHON») in the list itself (IMPORTANT).** Earlier the card had only the opened date and
  the searcher did not know where to start (the user: «nothing about WHEN the item was lost»). The
  exact moment does not exist and cannot; an INTERVAL does:
  - `lastSeenAt` / `lastSeenStatus` / `lastSeenByName` — the last transition where the item was
    PHYSICALLY worked on (log: `item_status_changed`). Delivery PLANNING
    (`packaged|pending_storage|in_storage` → `ready_for_delivery`) is deliberately excluded: the
    operator does not see the carpet, only a time is agreed. Earlier, with
    `to_status = from_status`, exactly this plan appeared as «last seen» («oxirgi ko'rilgan»).
  - `openedAt` — the moment it was MARKED lost.
  - Both shown side by side; the stage name comes from `lastSeenStatus` (the status dictionary). The
    detail adds «buyum shu ikki vaqt orasida yo'qolgan», else two dates read as contradictory. An
    old item with no log returns an empty `lastSeenAt` and the text SAYS so; nothing is guessed.
- **Money links to the CASE, not the item:** `expenses.loss_case_id` and
  `payroll_adjustments.loss_case_id` (`expenses.order_item_id` is kept deliberately for old records
  only). If an item is found and lost again there are two cases, and only this column tells which
  compensation belongs to which. Net loss = compensation − penalty; `getLosses` reports on this
  table too.
- **Who may write the money is decided by the server** (`canWriteMoney`, `canModify` in
  `LossesService.detail`): a manager with `LOSS_RESOLVE` runs the case, but expense and penalty
  endpoints refuse that role, so the buttons are hidden and one line says who writes it.
- **Net loss shows recorded money for ANY outcome** (`netLossState`), found included: paid compensation
  does not come back, and the report counts it. «Tovon to'lanadi» without an amount says so instead of
  «Zarar yo'q». After `FOUND` / `ENTRY_ERROR` a wrong penalty can still be cancelled.
- **The investigation deadline is configurable** — `loss_investigation_days` (default 3; an
  exception to «defaults equal today's behaviour»: the reminder is a new capability, switched off
  with 0). With 0, `due_at` is NOT written and the scheduler does not see the case, but the case
  still opens. The reminder claim key is `lossOverdue:<case_id>:<date>`, so changing the setting
  does not resend. Overdue, closed and reopened messages open the CASE (`/losses/:id`), not the list.
- **A notification on ONE event** (`loss_case_resolved`) and on the overdue-case reminder. «Case
  opened» («Ish ochildi») is deliberately absent: `ORDER_ITEM_LOST` / `ORDER_ITEM_NOT_ARRIVED` already go, a second
  message would be noise. The overdue reminder has no WATCH variant (`_watch`): nobody is assigned,
  so «whom do we wait for?» («kimni kutamiz?») never arises; one text for everyone.
- Setting UI: «Sozlamalar → Ish qoidalari → Topilmagan buyum ishini yuritish huquqi» (permission
  `LOSS_RESOLVE`: default owner only, a manager can be granted it).

**Page `/losses`** — three sections (`Ochiq | Yopilgan | Hammasi`), default open cases. It is
deliberately separate from the report (**Hisobotlar → Moliya → Topilmagan buyumlar**): the report says
«what did it cost over a period» («davr ichida qancha turdi?»), `/losses` is a queue. **The work place is `/losses/:id`** (NOT a
modal): compensation, penalty, trace and closing are there. A manually closed case (`compensated` /
`written_off`) can be **reopened** to fix compensation/penalty; a reason is mandatory and the old
outcome stays in the log. A case closed from the item flow («Topildi» / «xato yozuv») cannot be
reopened this way. A modal would be confusing; item detail is about measurements/team/history, so it
has only a short block + «Ishni ochish». The same logic as `/orders` (register) vs
`/tasks` (work place). The sidebar badge counts open cases (`ops-counts` → `losses`,
`lossesOverdue`): a loss sits in nobody's queue, without a badge the case would be invisible.
