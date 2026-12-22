# Workshop flow — index

Applies to: `backend/src/modules/orders/**`, `backend/src/common/settings/**`, `frontend/src/modules/item-labels/**`, `frontend/src/pages/tasks/**`
Guard specs: none (each file lists its own)
Last verified: 2026-12-23

Workshop = the washing flow where an item leaves the customer and comes back
(`OrderFulfillmentMode.WORKSHOP`); on-site washing is in
[orders/intake-and-list.md](../orders/intake-and-list.md).
Read the file that matches the code you touch. One rule lives in exactly one file;
the reasons («why», rejected variants) are in [ADR 0006](../../decisions/0006-workshop-orders.md).

| File | Read before you touch |
|---|---|
| [item-labels.md](item-labels.md) | QR item labels, proof scans (`useLabelGate`), intake read/accept, label/receipt printing (58×60), `confirmIntake`, wash/pack/dispatch gates |
| [pickup-handover.md](pickup-handover.md) | the signed-contract photo, «Mashinaga oldim», «Sexga topshirish», «Qaytardim», returned-item disposition, driver stage boundaries |
| [physical-slots.md](physical-slots.md) | `field_rules`, `packaging_racks`, drying/workshop/warehouse place layouts, slot pickers and suggestions |
| [warehouse-and-location.md](warehouse-and-location.md) | warehouse page and counts, `stored_at`, retrieval date, item trace, `resolveOrderPhysicalState` |
| [wash-lines.md](wash-lines.md) | wash lines («Rotor», «Nozik buyumlar»), who sees which queue, a worker who both washes and packs, the item's current step (`itemStepOf`) and «Uzoq turib qoldi» |
| [start-order.md](start-order.md) | the order of a worker's queue (latest start, four groups), the worker's home page (`WorkshopWorkerDashboard`), the two «what to start» messages |
| [manager-day.md](manager-day.md) | the manager's page «Tsex → Umumiy»: today / tomorrow, will the order make it, «Yechim tanlash» |
| [week-and-forecast.md](week-and-forecast.md) | «Umumiy» → tab «Tahlil» (arrived / finished, on time, why late) and the block «Keyingi kunlar» |
| [items-and-places.md](items-and-places.md) | «Tsex → Buyumlar» and «Joylar»: every item, its place and holder, «Joyini yozish», the workers' item page |
| [extra-works.md](extra-works.md) | extra work per category («Dazmol», «Chang qoqish», «Ilish»): its queue, gates, who does it, worker and driver pay |
| [timings-and-readiness.md](timings-and-readiness.md) | `timing-rules.ts`, drying queue, reminders, `company-readiness.ts`, `assertCanWork`, the owner checklist |

Related, other folders:
- Ready-by date, urgent, queue order, order list: [orders/README.md](../orders/README.md).
- Cash/money rules: the money docs; permissions (`COMPANY_ACTION_CATALOG`): the permissions doc;
  driver route screens: the logistics docs.
