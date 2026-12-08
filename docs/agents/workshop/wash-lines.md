# Wash lines and workers with two jobs

Applies to: `backend/src/common/utils/workshop-worker.ts`, `backend/src/common/utils/workshop-labor.util.ts`, `backend/src/modules/services/wash-lines.service.ts`, `frontend/src/pages/WashLinesPage.tsx`
Guard specs: `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («Yuvish bo'limlari va xodim ishlari»), `backend/src/common/utils/workshop-labor.util.spec.ts`
Last verified: 2026-12-08

Why (owner, 2026-12-08): carpets go to the rotor, curtains, pillows and toys go elsewhere, yet
everything was one queue. In the second place ONE person often washes, irons and packs.

Not to be confused: `department` in code is the JOB (`wash` | `pack`, `WorkshopDepartment`);
a wash LINE («bo'lim» in the UI) is the place.

## Wash lines
- Menu: under «Xizmatlar» (`getNavItems`), owner only; the «Bo‘limlar» button on the wash and pack pages stays. Rejected:
  the button alone — the owner could not find it (2026-12-08).
- The list lives in `companies.wash_lines`; a service points to one by `services.wash_line_id`. It is set per
  CATEGORY (line dialog, category dialog) and a new or moved type inherits it (`joinCategory`).
- The line of an item is read from its service, never stored on the item: moving a category moves its queue.
- Order type is NOT touched: one order may have items in two lines and is gathered again after packaging.
- A worker's lines — `users.wash_line_ids`; empty = all lines. A service without a line is seen by everyone.
- **No item may be invisible**: a line nobody covers for a job is shown to every worker of that job
  (`visibleWashLines`); the page warns about it. An item whose team includes the worker is always shown.
- One filter for list and counts (`applyWashLines`), the same rule for start/join (`assertWashLine`) and for
  «new work» messages (`workshopRecipients`). Managers, operators and the owner see everything.

Extra work («Dazmol») is a separate mechanism: [extra-works.md](extra-works.md).

## Two jobs
- `users.workshop_extra_jobs` adds the OTHER job to the role (washer + `pack`, packager + `wash`). Cleared when the
  role changes.
- `actAsWorkshop` swaps the role of the acting user to the role of the job being done. All older role checks
  (team member, lead, journal, rewash source) then hold without branches. Every wash/pack method of
  `OrderWorkshopService` starts with it, `updateItemStatus` too; the endpoints are open to both roles.
- Pay follows the work log role: each job is paid at its own service rate (`washerRate`, `packagerRate`). The plan
  dialog shows both columns (`dualLabor` in the plan response).
- Incentives still look at the ROLE: a washer who packs does not take part in the packaging plan.
- Only the owner changes lines and jobs: an extra job is also extra pay.
- Known risk, accepted: when one person washes and packs, nobody else checks the washing.

## Rejected
- A third order type (a mixed order would need two receipts and two deliveries).
- A «rotor washer» role (lines differ per company; one person may work in both).
- One shared packaging for all lines (the first proposal) — the small-items line packs itself.
- `COMPANY_ACTION_CATALOG` for the extra job: it grants by role, this is per person.

## Not done yet
- Drying time per line: `drying_hours` is still one per company.
