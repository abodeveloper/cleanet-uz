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
- A service without a line is seen by everyone who does that job.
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
- **The menu is by LINE, and inside a line each job is its OWN page** (owner, 2026-12-15): «Asosiy», «Yuvish», «Qadoqlash»;
  an extra work («Dazmol») only in the menu of a worker allowed to do it (`WorkshopLinePage`, `/workshop/line/:lineId/:step?`).
  No lines in the company → the same pages directly in the menu (id `all`); items without a line → «Bo‘limsiz» (`none`),
  shown only while it has items.
  - Source: `GET /item-works/lines` (`WorkshopLinesService`), used by the menu AND the pages. Labor counts come from
    `sideLineCounts`, the list from `findWorkQueue` with `?washLine=`; same conditions, so number = list.
  - «Asosiy» (`LineOverview`) is for the office only: numbers per job, who does what now (item, place, how long), free
    staff (`useLineTeam` — a person busy in ANOTHER line is not free), stuck, rewash, busiest. A worker has no such page
    and lands on the first job with a queue (`GET /operations/workshop` is closed to workers).
  - Office job page (`OfficeBoard`): the team board — a card per worker with the items in hand (`ItemChip`: intake place,
    duration, share), then «Navbatda», «Bajarilgan». «Xodim tayinlash» and «Jamoa» — owner only, as on the server.
    `AssignWorkerDialog` lists the line's workers first with their load across the WHOLE workshop.
  - Worker job page (`WorkerQueue`): queue → in hand → done, every item as the FULL `QueueItemCard`.
    The card only SHOWS; what must be filled in (size, price, helpers, drying place, rack) is asked in the dialog of the
    button that needs it — start / finish washing, start / finish packing (owner, 2026-12-15). The button always opens the
    dialog; what is missing is said next to the confirm button. Join requests stay on the card: they wait for an answer. A worker with one line
    sees «Yuvish», «Qadoqlash» directly in the menu; with several, a pinned group per line and one entry per line in the
    phone's bottom bar (`NavGroup.mobileItem`), with the jobs as buttons on the page.
  - **Rejected by the owner the same day** (live for a few hours): one page per line with all jobs as tabs and items as
    short rows opened in a dialog. It mixed washing with packing and hid the intake place, the time in work and who does
    what — «hech narsani ko‘rib bo‘lmaydi». Do not shorten these cards again. Also rejected: line tabs above the job queue
    (~~`QueueLineTabs`~~).
  - `getNavItems` is shared with the frozen mobile app: lines appear only when `NavFlags.workshopLines` is passed.
    `/workshop/wash`, `/pack`, `/works` go through `WorkshopLineRedirect` to the line with a queue.
  - «Uzoq turib qoldi» — `isStageStuck`. The free-staff line does not list people who only iron yet.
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

## Permissions: line × job
Owner, 2026-12-15: «one person may wash, iron and pack, or a separate person irons — if permission is given».
- `users.workshop_jobs` — `{ wash?: 'all' | lineId[], pack?: … }`. A missing job = not allowed. NULL = the owner has not set
  it: the role's own job in every line, so a new worker works at once. Extra work — `users.workshop_works`.
- Read only through `workshopJobsOf`, `workshopSidesOf`, `visibleWashLines`. All lines ticked is saved as `'all'`, so a line
  opened later is theirs too. Deleting a worker's only line keeps the job and drops the limit. At least one job is required.
- UI: «Kim nima qila oladi» tab on `/workshop/lines` (`WorkshopJobsTable`) and `WashLineWorkerDialog`; no lines → one column.
- Replaced ~~`wash_line_ids`~~ and ~~`workshop_extra_jobs`~~: two separate lists, every job applied to all lines of the worker
  («only washes in Rotor, does everything in Nozik» could not be set). `WorkshopJobs1798000000000` carries permissions over.
  A local database on `DB_SYNCHRONIZE` does not run it: run the migration before the new code starts, or permissions reset.
- A changed role clears them. The session user gets the list as `workshopJobs`.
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

