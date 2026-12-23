# Wash lines and workers with two jobs

Applies to: `backend/src/common/utils/item-step.util.ts`, `frontend/src/modules/services/wash-lines.ts`, `frontend/src/pages/WashLinePage.tsx`, `frontend/src/pages/ServicesPage.tsx` (`?edit=`), `backend/src/common/utils/workshop-worker.ts`, `backend/src/common/utils/workshop-labor.util.ts`, `backend/src/modules/services/wash-lines.service.ts`, `backend/src/migrations/1798100000000-MultiJobPolicy.ts`, `frontend/src/pages/WashLinesPage.tsx`, `frontend/src/pages/WorkshopLinePage.tsx`, `backend/src/modules/operations/operations.service.ts`
Guard specs: `backend/src/common/utils/item-step.util.spec.ts`, `backend/src/modules/orders/orders-lifecycle.int.spec.ts` («Yuvish bo'limlari va xodim ishlari»), `backend/src/common/utils/workshop-labor.util.spec.ts`
Last verified: 2026-12-22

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
  - «Asosiy» (`LineOverview`) is for the office only, top to bottom as in mockup `2026-12-20-sex-1` (owner,
    2026-12-20): «E’tibor kerak» (`AttentionList`), the path as cards + by-kind table (`ItemStatusBoard`), who does what
    now + free / away people. A card opens the job page; «Qurimoqda» opens `DryingDialog`, because it counts ALL drying
    items while the pack page lists only its own. By-kind table: a dash = this kind has no such step at all, 0 = it has
    one but nothing is there. Removed the same day, facts moved: the job cards with three numbers (→ path cards), the
    «uzoq turganlar» / «qayta yuvish» number cards (→ signals, summary line), the busiest-worker cards (→ who does what).
    A worker has their own «Asosiy» (`WorkerOverview`) at the same address, without names to blame, prices or phones
    ([start-order.md](start-order.md)).
  - Office job page (`OfficeBoard`): the team board — a card per worker with the items in hand (`ItemChip`: intake place,
    duration, share), then «Navbatda», «Bajarilgan». On **pack** also «Qurimoqda» (`DryingOfficeBoard` /
    `stage=drying` → `ItemChip`; pack `stage=queue` excludes drying). Not a department — visibility for the
    packager (owner, 2026-12-17; wash-page tab and thin custom drying rows rejected the same day).
    «Xodim tayinlash» and «Jamoa» — owner only, as on the server. `AssignWorkerDialog` lists the line's workers
    first with their load across the WHOLE workshop.
  - Worker job page (`WorkerQueue`): queue → in hand → done, every item as the FULL `QueueItemCard`. On **pack**
    tabs follow «Qurimoqda» → «Qadoqlash kerak» → «Qadoqlanmoqda» → done; page **opens on «Qadoqlash kerak»**.
    «Qurimoqda» is a **table** (`DryingPanel`, `stage=drying`); rows sort soonest first.
    **UI signals** (beside the `item_dry_ready` notification): compact pill chips (not cards —
    rejected, owner, 2026-12-17) for soon (≤30 min) / drying / no-timer (no «ready» since 2026-12-20: a dried
    item is already in the queue), zeros kept so
    the strip does not vanish; tap filters. Pack `stage=queue` excludes drying
    items so the same carpet is not in two tabs. Each drying row has **«Qadoqlashni boshlash»**
    (no separate «quridi» status — starting pack is the human check; early pack asks
    «qurigani aniqmi?», same as `QueueItemCard`; time is a reminder, not a gate — owner, 2026-12-17).
    Usual drying minutes differ by item kind (`defaultDryingMinutesFor`), editable in category.
    What must be filled in (size, price, helpers, drying place, rack) is asked in the dialog of the
    button that needs it — start / finish washing, start / finish packing (owner, 2026-12-15). The
    button always opens the dialog; what is missing is said next to the confirm button. Join requests
    stay on the card: they wait for an answer.
  - Worker menu (`workerLineItems`): a pinned group per line, «Asosiy» first, also with one job (owner, 2026-12-23;
    before that one line with one job was the job itself), and ONE entry per line in the phone's bottom bar (`NavGroup.mobileItem`); the jobs are the row on top of the page
    (`JobRow`). Before 2026-12-20 one line with several jobs put each job in the bottom bar; with «Qo‘limda» they
    no longer fit there.
  - **«Qo‘limda»** (`HandStep`, `/workshop/line/:lineId/hand`; owner, 2026-12-20) — everything the worker is working on
    in this line now, whatever the job: washing, ironing, packing, first taken on top. Only for a worker with several
    jobs in the line; with one job «Yuvilmoqda» is the same list. Before 2026-12-23 the
    line opened on it; now it opens on «Asosiy». The count
    (`WorkshopLineView.hand`) and the lists (`mine` in `WorkQueueQueryDto`) share `IN_HAND_SQL`: a helper's item is
    in hand, a join request that nobody approved is not.
  - **Path row** (`ItemPathRow`, server `itemPathOf`): every card shows the path of THIS item, not of its kind — two
    curtains in one order may differ. A passed stage lists only work that was really done; an item that came out dry
    has no «Quritish».
  - **«Tugatib, dazmolni boshlash»** (`useNextJob`, server `nextJobOf` + `nextJobView.mine`): the finish dialog offers
    the next job when the same person may do it — washing → ironing, washing → packing, ironing → packing. Not for a
    wet item, and not into washing (it starts with size and helpers). Two ordinary requests, one after the other: if
    the second is refused (attendance, pay rate), the first is still done and the item waits in the next queue. The
    packing scan, if required, comes BEFORE both. Rejected: one combined endpoint — it would repeat every check of both.
    The person who has just finished gets no «buyum kutmoqda» notification (`notDoer`).
  - **Rejected by the owner the same day** (live for a few hours): one page per line with all jobs as tabs and items as
    short rows opened in a dialog. It mixed washing with packing and hid the intake place, the time in work and who does
    what — «hech narsani ko‘rib bo‘lmaydi». Do not shorten these cards again. Also rejected: line tabs above the job queue
    (~~`QueueLineTabs`~~).
  - `getNavItems` is shared with the frozen mobile app: lines appear only when `NavFlags.workshopLines` is passed.
    `/workshop/wash`, `/pack`, `/works` go through `WorkshopLineRedirect` to the line with a queue.
  - «Uzoq turib qoldi» — `itemDelay` (below).
- Each line has its OWN page (2026-12-10, `/workshop/lines/:lineId`, `WashLinePage`; items without a line —
  `LOOSE_LINE`). The list (`WashLinesPage`) is one row per line: item kinds, people count, «Xodim yetishmaydi».
  The page, built on `DetailHeader` / `DetailSection`: «Buyumlar» — every item kind with ITS path
  (`kindPath`: washing, packing and only the extra work written on that kind, «odatda» / «mijoz tanlasa» when not `always`);
  «Joylar» (aside, read-only, edited in the line dialog, rule `areasForLine`); «Xodimlar» (`lineWorkers`, the
  server's `visibleWashLines` / `workAccess` rule; a row opens the worker dialog). Missing staff warns at the top.
  Rejected by the owner the same day, in order: two lists under the cards («Qo‘shimcha ishlar», «Xodimlar» — one
  fact in two places); label/value rows inside a card («dizayn yoqmayabdi umuman»); one path per LINE («ish
  oqimi») — ironing read as a step of every item in the line, but extra work belongs to the item kind. Also
  rejected: merging lines and places into one page — places are a set-once layout with a warehouse tab that belongs
  to no line ([physical-slots.md](physical-slots.md)).

Extra work («Dazmol») is a separate mechanism: [extra-works.md](extra-works.md).

## Where is the item now — one resolver (owner, 2026-12-20)
One page showed «Yuvilmoqda 0» and «4»: the board, the queues, the menu and the AI each worked the step out alone.
- **`itemStepOf`** (and its SQL twin `ITEM_STEP_SQL`) is the only answer: `ITEM_STEPS`. `findWorkQueue`, the menu
  counts (`sideLineCounts`), `getWorkshop`, the extra-work list and the AI tool all read it. A guard in
  `item-step.util.spec.ts` keeps the old building blocks out of other files; the twins are compared on a real
  database in `orders-lifecycle.int.spec.ts` («buyum bosqichi»). It is NOT a stored status (why:
  [extra-works.md](extra-works.md)).
- Counts come from ITEMS, never from the team list: `steps`, `byKind`. An item in work with nobody on it is in
  `unheld` → «Xodimi yozilmagan»; a worker who is blocked or lost the permission but still holds an item stays on the
  board (`inactive`) and is not offered for new work. Rejected: hiding them — the item vanished from the numbers.
- **Stuck** = `itemDelay(...).late`, see «What is late» below. Waiting is counted from `stepReadyAt` (dried / the last
  extra work done), so drying is not a delay.
- **History for norms:** `order_item_work_logs.ready_at` / `started_at` (`workSpan`) — waited and worked time per
  person, kind and job. A rewash wipes the item's own times, the log stays. Old rows were filled only where the
  match is certain; NULL = unknown, never zero.
- Company or line set to «separate» while someone has both jobs: `policyConflicts` names them on the passport and the
  list. Rejected: removing the permission automatically (the owner decides which job stays) and refusing the switch
  (a new line where everyone has `all` could never be set up).
- **Drying comes BEFORE the extra work** (owner, 2026-12-20): a wet curtain is not ironed. A washed item is `drying`
  while `isDryingNow` (until `dryReadyAt`; with a drying place but no usual time — until someone takes it), then
  `after_work` if a work is pending, else `pack_queue`. When the time is up it moves to the next queue by itself. A work
  that has STARTED means the item is dry: it never falls back (undoing the start deletes the row, so it dries again).
  A drying item is listed on the page of its NEXT job only (`DRYING_FOR_SQL`): ironing or packing, never both.
  Rejected: ironing first (the old order — the page offered wet curtains), and a dried item staying in «Qurimoqda»
  until taken (the queue looked empty while work was waiting). Still a reminder, not a gate.
- **«Quruq chiqdi» / «Ho‘l»** — the worker says it in the finish-wash dialog (`CompleteWashDto.dry`), asked only where
  the kind has a drying time or drying places are used. Dry → `dryReadyAt = washedAt`, no drying place, the next job at
  once. The flag missing (mobile, scanner) means wet. Rejected: a setting per kind — the same curtain comes out dry or
  wet depending on the machine.
- **A wet item always has a drying place, or says it has none** (owner, 2026-12-22: «quritishga qo‘yyapman deydi,
  lekin joyga joylashtirmayapti»). When the line's drying stage is «not asked» but the kind has a drying time,
  `dryingAreasFor` still offers the «Umumiy» places as OPTIONAL (company mode `off` stays off). The card shows
  «Joyi yozilmagan» instead of passing the intake place off as the current one; the place can be written or changed
  while the item is `washed` (`DryingPlaceButton`, `setDryingPlace`). The intake place then reads
  «Yuvishdan oldingi joyi». Rejected: making it required there — the owner had switched the question off for the
  line, and an update must not block workers.
- After «Yuvishni boshlash» / «Qadoqlashni boshlash» the page opens the in-hand tab, as ironing already did: the card
  leaves the queue and looked lost. Every start / finish dialog names the item (service, short id).
- «Bosqichlar bo‘yicha vaqt» (order and item page, `stage-timeline-types.ts` → `pickDry`, `pickExtraWork`,
  `pickPackQueue`; 2026-12-22): the time after washing is split into «Quritish» → «Qo‘shimcha ish» → «Qadoqlash
  navbati». Drying ends at `dryReadyAt` or when someone takes the item, as in `isDryingNow`; each rewash cycle reads its
  own drying time from the activity log (`metadata.dryReadyAt`). The workshop block stays open while any item is in work.
- Packing progress: drying items and items waiting for an extra work are counted apart (`drying`, `inWork` in
  `OrderItemStageProgress`), not as «qadoqlashga tayyor». «Qadoqlash kutmoqda» counts from `itemDelay().since`.
- Mockup: `docs/mockups/2026-12-20-sex-buyum-yoli.html`.

## What is late — norms and signals (owner, 2026-12-20)
Every item had one flat limit (1.5 h in work, 3 h waiting) and the AI check had its own 12–24 h: the same item was
«stuck» on the screen and fine in the AI summary.
- **Norm** (`loadWorkshopPace` → `buildWorkshopPace`) = the MEDIAN of the company's own last 60 days per item kind + job
  (extra work by name, `paceWork`), worked and waited time apart. A team item is one sample. Below `PACE_MIN_SAMPLES`
  there is no norm: the flat `STUCK_DEFAULT` applies and the text never says «odatda». Cached five minutes per company.
  Average rejected: one item left open overnight moved it.
- **Late** (`stuckLimit`) = twice the norm. The waiting limit never exceeds the flat 3 h: if ironing always waits five
  hours, five hours must not become «normal» and silence the signal. Working time may exceed the flat one (a mattress).
- **Night does not count** (`workMinutesBetween`), for history and for live items alike. Hours and days come from what
  the company SAVED in attendance rules (`workClockOf`); nothing saved = every hour counts. The 09–18 attendance default
  is not used: nobody chose it, and a night workshop would go silent. Drying runs at night. The time SHOWN is clock time.
- A drying item without a drying time is late after a day (`DRYING_FORGOTTEN`), else it would lie there unseen.
- **One loader** (`loadWorkshopItems`) feeds the board, «Umumiy» and the AI check `stuckStages`; intake and storage keep
  their own AI limits (not workshop jobs). AI severity is «critical» only past a day — limits are now in hours.
- **Signals** are decided on the server (`lineSignals`, `orderSignal` in `workshop-signals.ts`), worded on the client
  (`workshop-attention.ts`). Waiting items are GROUPED by kind and job; items in work are listed one by one. People who
  could do the job are named with what they do now (`loadWorkshopTeam`); «ishda yo‘q» only when attendance is on and the
  person is not working on an item.
- **«Tsex → Umumiy»** (`/workshop/overview`): the cut is the ORDER, not the item — day tabs, order state, «Yechim tanlash»:
  [manager-day.md](manager-day.md). A line's «N ta masala» there = the rows on its «Asosiy».
- No push notifications for these signals: they are the manager's screens. The WORKER gets two
  messages: [start-order.md](start-order.md).

## Why items wait — «AI xulosasi» (owner, 2026-12-20)
The last block of «Asosiy» (`LineBriefCard`, `GET /ai/insights/workshop?washLine=`). «E’tibor kerak» says what is wrong NOW;
this says what is USUALLY wrong in this line, why, and what may help.
- **Rules find the cause, AI only words it.** `loadWorkshopAnalysis` → `analyzeLine` (`workshop-analysis.ts`) returns facts;
  the card, the AI text and the chat tool `workshop_analysis` all read that one result. Rejected: letting the model look for
  the cause — it named a different one each time.
- **Same history as the norms** (`readWorkshopHistory`), last `ANALYSIS_DAYS` FULL days. Today is excluded so the numbers do
  not change during the day. Only items recorded from washing to packing, washed once; at least `ANALYSIS_MIN_ITEMS` of a
  kind, otherwise `thin` («Xulosa uchun ma’lumot hali kam») — that is what every company sees until history collects.
- **Averages here, medians in the norms — on purpose.** The sentence «9 soat, shundan 5 soat» needs parts that add up, and
  medians do not. Forgotten items (4× the median) are dropped first. Values are rounded once, on the server (`roundMinutes`).
- **The queue** = the job that cost the line the most waiting in total (wait × items), only from an hour and a quarter of the
  time without drying. Drying is never called waiting.
- **A few stuck items are not a queue** (`queue.few`, 2026-12-23): when the usual (median) wait is under an hour, the card
  says how many items got stuck and how long the rest usually wait, and gives no advice about people. Before, 13 of 155
  carpets lying for two days read «navbat 1 soat 40 daqiqa, yana bir kishiga ruxsat bering», while half of them waited
  under 40 minutes. The status stays `queue`, so an older open page still draws the card.
- **No drying time set for the kind** (`services.drying_minutes`) → the journal writes «ready» at the moment of washing, so the
  wait for the next job also holds the drying. It is never named as a queue: status `unclear`, the card gives the time and asks
  to enter the drying time (`set_drying`). When it is entered, items washed before the first recorded drying are left out
  (`separateDrying`). Rejected: trusting `ready_at` as is — a carpet drying for two days became «packing queue, allow one more
  packer».
- **Absence** is stated only with real evidence: attendance on, one person does most of that job, two or more days away, five
  items on both sides, at least 1.5× longer. The text gives both numbers and does not blame. Work recorded on a day = present.
- **Advice** (`grant`) only when exactly ONE person is allowed to do the job: the least loaded person of the same line who
  really worked in the period. In a `separate` line wash/pack is never advised to the same person.
- Owner and manager see people; the operator gets the same card without absence and advice (attendance is closed to them).
- AI off, budget spent, model failed or the text rejected → the same facts in words (`workshopBriefText`), in four locales.
  With AI off the title is «Xulosa» and there is no «Savol berish».

## Line passport (setup, owner 2026-12-16; IA 2026-12-17)
One place to configure a line: `/workshop/lines/:lineId` (`WashLinePage`). The list
(`/workshop/lines`, menu and title «Tsex sozlamalari», owner 2026-12-21) is the entry —
three tabs: **Bo‘limlar** (line cards: item pictures, people, job counts, warnings on the
card), **Xodimlar** (company-wide jobs matrix, read-only; a column name opens the line) and
**Joylar** (`?tab=places`: `WorkshopPlaces` + `WarehousePlaces`, moved out of Settings on
2026-12-21; old `/settings?tab=rules-places` links redirect). Places stay off the line page
(2026-12-10): a place is shared by lines and the warehouse belongs to none. The warehouse
now saves with its own request (`saveWarehouse`, only `fieldRules.warehouse_location` and
`warehouseLocations`); the big Settings form no longer sends either, or its stale copy
would overwrite the new value. Mockup: artifact
«Tsex sozlamalari — maket». Line names read as phrases: «Rotorda yuviladigan buyumlar»,
«Nozik buyumlar» (placeholder and empty-state examples).

Three blocks on the passport (fact lives in ONE place):
1. **Items and path** — each category shows `kindPath` plus its drying time (wash → drying → extra works → pack).
   «Yo‘l» opens `ItemPathDialog` (owner, 2026-12-20): the steps in order, drying on/off with its time, and when each
   workshop work is done (always / usually / on request). It saves through the same category request
   (`categoryFormValues`); price, pay, adding a work and deleting stay in `ServiceCategoryDialog`, one button away.
   Rejected: opening the full dialog at once — the path was lost among names and translations. No hop to `/services`.
   Catalog still owns addons; the owner edits without leaving the line. Rejected
   (2026-12-17): sending the owner to Xizmatlar for path — broke the «one setup
   place» model. `/services?edit=` remains a deep-link fallback.
2. **Xodimlar** (`LineStaff`) — each person's jobs in this line are toggle buttons that
   save at once (owner 2026-12-21; before, every change opened `WashLineWorkerDialog`
   and the line could not be read at a glance). «Xodim qo‘shish» lists workshop staff
   with no job here and opens their dialog. The **multi-job policy** for THIS line lives
   here as two options (radio / `ChoiceRow`).
3. **Places** — intake / drying / rack (aside; edited in `WashLineDialog`).

`WashLineDialog` keeps name, category membership and places only. Rejected: putting
policy back in the dialog — it mixed «where items go» with «who may combine jobs».

## Multi-job policy (owner, 2026-12-16)
«Can one worker do several jobs?» — two levels:
- Company default: `companies.default_work_policy` (`'separate' | 'anyone'`, default `'anyone'`).
  Set only on the «Bitta navbat» page of a company with no lines (owner 2026-12-21: the
  question lived in two places). The server still
  applies it to a line with `null`; the line page shows that value as chosen, and a click
  writes it to the line. `PUT /wash-lines/default-policy` stays for old clients.
- Per line: `wash_lines[].multiJobPolicy` — `null` = use company default.
- Labels (owner 2026-12-21): `separate` — «Yo‘q, alohida odamlar» (for a large workshop),
  `anyone` — «Ha, belgilanganiga qarab» (small workshop). Rejected: ~~«Ajratilgan» /
  «Ruxsat bo‘yicha»~~ — they did not answer the question above them.
- **Jobs belong to the PERSON, the policy is only a limit** (owner, 2026-12-20): in one line one person may do everything while
  another only irons. So `anyone` does not say ~~«Bir kishi»~~ (it read as «one person does it all»).
  `separate` is about wash + pack only, never about extra works. An ironing-only person counts as staff of the line and may
  be advised for another job (`canTakeJob`).
- **Strict:** `setWorker` refuses a NEW wash+pack pair on the same line when the effective policy is
  `separate` (`BadRequestException`, not a warning). A pair saved before the policy was switched on does not block a change
  in another line; the dialog and the passport show it (`isSeparateLine`, `policyConflicts`). Reason: large rotor line vs small-items
  line where 1–2 people must do everything.
- Migration: `MultiJobPolicy1798100000000`. UI: only the passport Staff block.
  `PUT /wash-lines/default-policy` (before `:id`) has no screen now.
  Pickers use `ChoiceRow` via `PolicyOption` (single-choice radio; owner 2026-12-17:
  checkboxes were wrong). Not `ChoiceCards` or a 3-button grid.

## Permissions: line × job
Owner, 2026-12-15: «one person may wash, iron and pack, or a separate person irons — if permission is given».
- `users.workshop_jobs` — `{ wash?: 'all' | lineId[], pack?: … }`. A missing job = not allowed. NULL = the owner has not set
  it: the role's own job in every line, so a new worker works at once. Extra work — `users.workshop_works`.
- Read only through `workshopJobsOf`, `workshopSidesOf`, `visibleWashLines`. All lines ticked is saved as `'all'`, so a line
  opened later is theirs too. Deleting a worker's only line keeps the job and drops the limit. At least one job is required.
- UI: toggles on the line page (`LineStaff`); the «Xodimlar» tab (`WorkshopJobsTable`) only shows them, a column name
  opens the line; no lines → one column «Bitta navbat», and its page carries the policy question (it writes the
  company default — the only place it can be set then). A «works in no section» warning from the mockup cannot
  happen: NULL means «the main job everywhere» and at least one job is required.
- Replaced ~~`wash_line_ids`~~ and ~~`workshop_extra_jobs`~~: two separate lists, every job applied to all lines of the worker
  («only washes in Rotor, does everything in Nozik» could not be set). `WorkshopJobs1798000000000` carries permissions over.
  A local database on `DB_SYNCHRONIZE` does not run it: run the migration before the new code starts, or permissions reset.
- A changed role clears them. The session user gets the list as `workshopJobs`.
- `actAsWorkshop` swaps the role of the acting user to the role of the job being done. All older role checks
  (team member, lead, journal, rewash source) then hold without branches. Every wash/pack method of
  `OrderWorkshopService` starts with it, `updateItemStatus` too; the endpoints are open to both roles.
- Pay follows the work log role: each job is paid at its own service rate (`washerRate`, `packagerRate`). The plan
  dialog shows both columns (`dualLabor` in the plan response).
- Incentives, action grants and rulebook sections follow the JOB (`workshopActingRoles`, owner
  2026-12-21): a washer who packs takes part in the packaging plan. See «Tsex xodimi» below.
- Only the owner changes lines and jobs: an extra job is also extra pay.
- Known risk, accepted: when one person washes and packs, nobody else checks the washing.

## Report «Ish turi bo‘yicha» (owner, 2026-12-21)
- Hisobotlar → «Xodimlar bo‘yicha» shows, above «Lavozim bo‘yicha», one table per type of work: Yuvish, Qadoqlash,
  each extra job from the company catalog («Dazmol»), and Joyida yuvish in «Umumiy». Columns: items done, m² (the
  person's share), per day (days the person did THAT job), rewash %. Frontend `WorkforceJobSections`.
- Grouped by the work log's own type (`w.role`, extra by `w.work_id`), never by the person's role: in a small
  workshop one person washes and packs and must show in both. Rows come from the logs (`workforceJobRows`), not the
  staff list, so a cashier who washed is listed too; a person with no work in the period is not listed.
- No money here — pay stays in «Lavozim bo‘yicha» behind `staffPay`. Same period and counting rules as the rest of
  the report, so a person's jobs add up to their `itemsCounted` / `itemsReturned` (`workforce-jobs.int.spec.ts` checks
  the sums against the raw log count). Rewash % is shown for washing, packing and on-site washing — the penalty is
  split between washer and packer (`distributeRewashEventAmount`); extra work shows «—»: its logs are returned too
  (`markWorkCompletionsReturned`) but no blame goes there.
- The «Bajarilgan ishlar» and «Qayta yuvish» cards count from these rows too (they used to filter by role and
  disagreed with the tables).
- Rejected: replacing the washer/packager role tabs — they carry pay, comparison and per-role summaries that have no
  other home yet. Revisit after the «Tsex xodimi» role merge.

## «Tsex xodimi» — one position on the web (owner, 2026-12-21)
- Owner: «in a big workshop washer and packer are separate people, in a small one it is often one person — but the
  big ones still need the statistics apart». So the web shows ONE position «Tsex xodimi» where a person's position is
  shown (staff list chip and badge, profile, header menu, attendance, pay and account lists), and the person's
  form asks «Asosiy ishi»: Yuvish / Qadoqlash. Statistics stay apart by the work log (report «Ish turi bo‘yicha»).
- The stored role does not change: `washer` / `packager` is now read as the MAIN JOB — what a person with no jobs
  set (`workshop_jobs` NULL) does in every section. Frontend `modules/users/position.ts` (`positionKey`,
  `roleFromPosition`, `countsByPosition`), labels `useLabels().positions`, colour `positionToneClass`, form part
  `RoleField`. Picking «Tsex xodimi» again keeps the current main job — a role change clears section jobs.
- Staff list chip «Tsex xodimi» sends `role=workshop`; the server reads it as `role IN (washer, packager)`
  (`UsersListQueryDto`, `users-workshop-filter.int.spec.ts`), so paging stays on the server. The real roles are
  still accepted (mobile app).
- `roles` (Yuvuvchi / Qadoqlovchi) stays where the text is about the JOB: work history, actor in logs, rewash
  source, report role tabs and CSV.
- Step 1 (2026-12-21): action grants «Tsexga qabul» / «Ombor va berib yuborish», incentive plans and
  rulebook sections follow the job — rule «money, plan, rule and grant follow the JOB; attendance, AI
  and penalty types follow the PERSON». Step 2 (2026-12-21): attendance chips and AI role limits
  show one «Tsex xodimi» (`positionChoices`; storage keeps both keys); penalty types were already
  the same for both. Step 3 (2026-12-21): report «Lavozim bo‘yicha» has one «Tsex xodimi» tab (`positionKey`;
  cards from `workshopSummary`, the same sums as the server's `buildRoleSummaries`) and the finance «pay structure»
  chart one «Tsex xodimi» slice — a washer who packs was filed under «Yuvuvchi» by stored role. Pay itself already
  follows the job: each work log is paid by its own type (`logMeasureAndEarn(…, log.role, …)`). The server still
  returns `roleSummaries.washer/packager` and `structure.byRole.washer/packager` (frozen mobile).
- Rejected: a new `workshop_worker` role in the enum — the frozen mobile app and ~800 role checks would break, and
  the job split for statistics would be lost; renaming both labels everywhere — work history would no longer tell
  who washed and who packed.

## Rejected
- A third order type (a mixed order would need two receipts and two deliveries).
- A «rotor washer» role (lines differ per company; one person may work in both).
- One shared packaging for all lines (the first proposal) — the small-items line packs itself.
- `COMPANY_ACTION_CATALOG` for the extra job: it grants by role, this is per person.

