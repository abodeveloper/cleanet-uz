# Wash lines and workers with two jobs

Applies to: `frontend/src/modules/services/wash-lines.ts`, `frontend/src/pages/WashLinePage.tsx`, `backend/src/common/utils/workshop-worker.ts`, `backend/src/common/utils/workshop-labor.util.ts`, `backend/src/modules/services/wash-lines.service.ts`, `frontend/src/pages/WashLinesPage.tsx`, `frontend/src/pages/WorkshopLinePage.tsx`, `backend/src/modules/operations/operations.service.ts`
Guard specs: `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («Yuvish bo'limlari va xodim ishlari»), `backend/src/common/utils/workshop-labor.util.spec.ts`
Last verified: 2026-12-15

Why (owner, 2026-12-08): carpets go to the rotor, curtains, pillows and toys go elsewhere, yet
everything was one queue. In the second place ONE person often washes, irons and packs.

Not to be confused: `department` in code is the JOB (`wash` | `pack`, `WorkshopDepartment`);
a wash LINE («bo'lim» in the UI) is the place.

## Wash lines
- Menu: under «Xizmatlar» (`getNavItems`), owner only. Rejected: a button on the wash page alone — the owner could not find it
  (2026-12-08); the button went away with that page (2026-12-15).
- The list lives in `companies.wash_lines`; a service points to one by `services.wash_line_id`. It is set per
  CATEGORY (line dialog, category dialog) and a new or moved type inherits it (`joinCategory`).
- The line of an item is read from its service, never stored on the item: moving a category moves its queue.
- Order type is NOT touched: one order may have items in two lines and is gathered again after packaging.
- A worker's lines — `users.wash_line_ids`; empty = all lines. A service without a line is seen by everyone.
- **No item may be invisible**: a line nobody covers for a job is shown to every worker of that job
  (`visibleWashLines`); the page warns about it. An item whose team includes the worker is always shown.
- One filter for list and counts (`applyWashLines`), the same rule for start/join (`assertWashLine`) and for
  «new work» messages (`workshopRecipients`). Managers, operators and the owner see everything.
- The line NAME is shown where a person decides where an item goes (2026-12-09, owner: «qaysi buyum qayerga
  ketishi ko‘rinmaydi»): the intake card under each service (`mapIntakeOrder` → `washLineName`) and the owner's
  workshop board card. Both resolve it live with `washLineOf`; a line id that no longer exists reads as no line.
- Intake of an order with items in several lines asks one workshop place PER LINE (rules in
  [physical-slots.md](physical-slots.md)).
- `OperationsService.getWorkshop(?washLine=<id>|none)` filters on the SERVER, so counts, queues and the team come from one
  set. With a line chosen the team lists only workers who see that line (`visibleWashLines`), plus anyone already working
  on one of its items.
- **The worker's menu is by LINE, not by job** (owner, 2026-12-15, mockup `docs/mockups/2026-12-15-bolim-sahifasi.png`):
  «Rotor», «Nozik buyumlar» instead of «Yuvish», «Qadoqlash», «Qo‘shimcha ishlar». One page per line
  (`WorkshopLinePage`, `/workshop/line/:lineId`), steps in work order: before-wash works → Yuvish → after-wash works →
  Qadoqlash → Bajarilgan; only steps THIS worker does in this line. No lines in the company → one page «Sex»
  (id `all`); items without a line → «Bo‘limsiz» (`none`), shown only while it has items.
  - Source: `GET /item-works/lines` (`WorkshopLinesService`), used by the menu AND the page. Labor counts come from
    `sideLineCounts`, the list from `findWorkQueue` with `?washLine=`; same conditions, so number = list.
  - Why: one curtain (wash, iron, pack) needed three pages. Rejected the same day: line tabs above the job queue
    (~~`QueueLineTabs`~~, one day live) — a second row of tabs on pages still split by job.
  - A row opens `QueueItemCard` (`embedded`) in a dialog for start, finish and join, so size, price, team, share, place and
    label rules live in one component; the dialog itself is the confirmation, except for an item still drying. Extra
    work starts and finishes in one tap. Undo of a started work stands on the «Hozir siz bajaryapsiz» card.
  - `getNavItems` is shared with the frozen mobile app: lines appear only when `NavFlags.workshopLines` is passed.
    Old addresses go through `WorkshopLineRedirect`.
  - **The office sees the same pages** (phase 2, 2026-12-15): owner, manager and operator get every line and every step in
    «Sex» (`workshopLineItems`); no lines → «Yuvish va qadoqlash» (`nav.workshopFloor`). `OfficeLaborStep`: who works on
    what and for how long, then the queue; «Uzoq turib qoldi» from `isStageStuck`, not for an item still drying.
    «Xodim tayinlash» and «Jamoa» — owner only, as on the server (the old board showed the operator a button that always
    failed). `AssignWorkerDialog` lists the line's workers first with their load across the WHOLE workshop, so a person
    busy in another line does not look free. «Bajarilgan» shows everybody's work, one row per team session.
  - Removed: the team board (~~`OperationsWorkshopPage`~~: tiles, worker cards, «eng band»), the works page
    (~~`ItemWorksPage`~~). `/workshop/wash`, `/pack`, `/works` only redirect. `OperationsService.getWorkshop` stays for
    the assign dialog and the AI assistant. Extra work cannot be assigned by the owner, only returned to the queue.
  - Not built: jobs apply to ALL of a worker's lines («washes in Nozik, only packs in Rotor» cannot be set).
- Each line has its OWN page (2026-12-10, `/workshop/lines/:lineId`, `WashLinePage`; items without a line —
  `LOOSE_LINE`). The list (`WashLinesPage`) is one row per line: item kinds, people count, «Xodim yetishmaydi».
  The page, built on `DetailHeader` / `DetailSection`: «Buyumlar» — every item kind with ITS path
  (`kindPath`: washing, packing and only the extra work written on that kind, «mijoz tanlasa» when not `always`);
  «Joylar» (aside, read-only, edited in the line dialog, rule `areasForLine`); «Xodimlar» (`lineWorkers`, the
  server's `visibleWashLines` / `workAccess` rule; a row opens the worker dialog). Missing staff warns at the top.
  Rejected by the owner the same day, in order: two lists under the cards («Qo‘shimcha ishlar», «Xodimlar» — one
  fact in two places); label/value rows inside a card («dizayn yoqmayabdi umuman»); one path per LINE («ish
  oqimi») — ironing read as a step of every item in the line, but extra work belongs to the item kind. Also
  rejected: merging lines and places into one page — places are a set-once layout with a warehouse tab that belongs
  to no line ([physical-slots.md](physical-slots.md)).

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

