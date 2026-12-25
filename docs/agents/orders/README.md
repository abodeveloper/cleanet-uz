# Orders — index

Applies to: `backend/src/modules/orders/**`, `backend/src/modules/promotions/**`, `backend/src/modules/losses/**`, `frontend/src/modules/orders/utils/**`, `frontend/src/pages/OrdersPage.tsx`
Guard specs: none (each file lists its own)
Last verified: 2026-11-30

The order itself: type, urgency, deadline, the list, on-site fulfillment, items that
leave, losses. The physical workshop flow (labels, handovers, places, timings) is in
[../workshop/README.md](../workshop/README.md). Reasons and rejected variants:
[ADR 0006](../../decisions/0006-workshop-orders.md).

| File | Read before you touch |
|---|---|
| [type-urgency-deadline.md](type-urgency-deadline.md) | `order_type` vs `is_urgent`, `queueRank`, `applyQueueDeadlineOrder`, the `modules/orders` service split, stage timeline, `promised_at` / `ready_at`, work calendar |
| [new-order-form.md](new-order-form.md) | The new-order form (`CreateOrderPage`): order of questions, estimated items (`expected_items`), price panel, promo check, open-order warning |
| [intake-and-list.md](intake-and-list.md) | on-site orders (no type, no urgent), the `/orders` three axes and counts, the service catalog (`item_name` vs `name`, templates, translations), the order address block |
| [item-exit-and-losses.md](item-exit-and-losses.md) | `TERMINAL_ITEM_STATUSES`, «kelmadi» / «topilmadi», extra items at intake, `liveOrderItems`, `resolveTerminalItem`, `order_item_loss_cases`, `/losses` |
| [split-and-repeat.md](split-and-repeat.md) | Order split (advance, discount, address, pay), double presses, `SerialWritesInterceptor`, `OnePerRequest`, a new write endpoint |
| [promotions.md](promotions.md) | «Aksiya»: promo code, channel bonus, `computeOrderTotals` (manual vs promo), `orderPayBase` (staff percent before promo), limits, order split |
| [bonus.md](bonus.md) | «Bonus»: customer so'm balance, cashback, Kabinet and birthday gifts, `settleOrderBonus` (bonus lowers the order total, never touches cash) |

Rule of thumb: any condition over an order's items goes through `liveOrderItems`;
any new queue or list calls `queueRankSql` / `applyQueueDeadlineOrder` (items waiting
for a workshop job — `rankQueue`); any new
«customer-facing service name» uses `localizedService(...).itemName`.
