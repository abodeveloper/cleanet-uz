# Attendance kiosk, screens and notifications

Applies to: `backend/src/modules/attendance/attendance-kiosk.controller.ts`, `backend/src/modules/attendance/attendance-kiosk.service.ts`, `backend/src/modules/attendance/attendance-notifier.service.ts`, `frontend/src/pages/KioskPage.tsx`, `frontend/src/pages/AttendancePage.tsx`, `frontend/src/components/attendance/**`, `frontend/src/modules/attendance/**`
Guard specs: `backend/src/common/settings/attendance-rules.spec.ts`, `backend/src/modules/attendance/attendance-flow.spec.ts`, `frontend/src/modules/attendance/attendance.spec.ts`, `frontend/src/modules/notifications/lib/notification-people.spec.ts`
Last verified: 2026-12-30

Rules for check-in/out itself: [rules.md](rules.md). Why: [ADR 0009](../../decisions/0009-money-attendance.md) (sections «Attendance kiosk…» and «Attendance screens…»).
After changing a screen, VIEW it (headless screenshot — AGENTS.md).

## Kiosk (`/kiosk`, NOT in the menu) — the tablet at the door

It is NOT an employee session: its key (`x-kiosk-token`, hash in the database) can call only `attendance/kiosk/*`. The kiosk does not use the shared `api` client (`modules/attendance/api/kiosk.api.ts`):
its 401 means "the device is disabled", not "the session ended".
- Why the kiosk is paired by a code and not by staff login: the owner got confused («yangi xodim profili yarataymi?» — «shall I create a new employee profile?») and typing the manager's password on a workshop screen is unsafe. The 401 text is «qurilma o'chirilgan» (device disabled), never «sessiya tugadi» (session ended).

**Paired with a PAIRING CODE** (`attendance-kiosk.service.ts`; code 8 characters, 10 minutes, single-use, hashed; plus a QR):
- the owner on their own computer: «Qurilma qo'shish» → name → code; on the tablet `/kiosk` is opened and the code entered (`POST /attendance/kiosk/pair`, separately and tightly rate-limited);
- the dialog waits for the tablet to connect itself (the list refreshes every 3 seconds); it has COPY and OPEN link buttons (the link with the code fills the code in when opened on the tablet);
- the code is a hash, it cannot be shown again: after the dialog closes the «Ulash kodi» button on a «Ulanmoqda» row issues a NEW code (`POST /attendance/kiosks/:id/pairing`, `renewPairing` —
  the old one stops working); only for a NOT-yet-connected device, otherwise a second tablet could pair under a working device's name. An expired code is renewed on THE SAME row (a new device row is not opened each time);
- an issued code is remembered in page MEMORY (`issued`, never on disk): a reopened dialog shows THAT code with its remaining time; a new code only if there is none or it expired (after a page refresh).

**An unrecognised face is NOT guessed** (`unknown` / `ambiguous`): the person looks again («Tanilmadi — kameraga to'g'ri qarang»); 3 failures within 2 minutes (`MAX_MISSES` 3): «yuzingiz kiritilmagan bo'lishi mumkin — rahbarga ayting».

**There is NO picking a name from a list — and do not bring it back.** `kiosk/staff` and `kiosk/verify` are removed; the guards are `attendance-flow.spec.ts` and the frontend `attendance.spec.ts`.

**No «keldim / ketdim» CHOICE on the device.** The SERVER derives the direction from the database (`nextDirection` → `openRecord` → `isOpenCheckIn`): `/kiosk/confirm` IGNORES the client `direction` (the field stays in the DTO for old pages).
An open check-in is TODAY's, a night shift's (started yesterday, end + 6 hours) or, at night only, a day shift that ran past midnight (see rules.md); a plain "last 20 hours" window would write tomorrow's arrival as «ketdi».
- Evidence for the direction rule: with both buttons on screen the owner pointed out «bazadan o'zi bilmaydimi?» («does it not know from the database itself?») — a wrong «ketdim» tap recorded an arrived person as left. A plain «oxirgi 20 soat» window would have recorded the next day's arrival as «ketdi».

**The step is ONE pure function — `kioskStep`** (the ticket and `/kiosk/confirm` both call it, so screen and server never disagree):
- **arrival** — written by ITSELF after 5 seconds;
- **departure — NEVER by itself**, only by a button; before work ends: «Ish tugashiga … bor — erta ketish yoziladi»;
- **looking again** — within `rules.repeatMinutes` of an arrival or departure (CONFIGURABLE: default 30, 1–240 minutes, «Sozlamalar → Davomat → Qurilmalar → Takror belgilashdan himoya»; shown only when the device
  is enabled) a recognised face writes NOTHING: «Kelganingiz 09:00 da belgilangan», the screen closes itself (8 seconds); the server rejects a confirm too. For someone really leaving after arriving, that screen has «Ishdan ketyapman» — it opens the normal departure
  step (with the early-leave warning), so departure is written by TWO deliberate presses. The server accepts that only in this state (`kioskConfirmDirection`: a requested `direction` never changes the step otherwise).

**The confirm screen** is the `confirm` step of `KioskPage` (not a separate component): at the top the person's ENROLLED face photo (they check themselves), the name and this step; on error «Bu men emas».
The photo is served only with a valid ticket (`GET /attendance/kiosk/ticket/:ticket/photo`, `no-store`, blob) — the ticket is issued only when the face matches, so choosing a name can never open someone else's photo.
Employee screens do not mention retention (see rules.md).
- Owner evidence: «izoh ko'payib ketgan» («too many notes») — hence no retention notes on employee screens.

**The device obeys the subscription state.** `kiosk/*` is an open (`@Public`) route, so `CompanySubscriptionGuard` skips it — hence `AttendanceKioskService` checks `companyAccess.getSnapshot` itself (`getSnapshot` →
`SubscriptionBlockedException`): not `FULL` → recognition and writing stop with 402, the same rule as phone marking.
- `AttendanceKioskService.context` itself checks `companyAccess.getSnapshot` (the route is public, so the guard does not).

## Pages (`/attendance`, `NavFlags.attendance`)

`/attendance`: «Mening davomatim» (card + month) for an employee; «Bugun» and «Oy bo'yicha» for the owner and manager. «Sozlamalar → Davomat» (`?tab=attendance`). The menu item shows only when `NavFlags.attendance === true`
(a client that does not pass the flag — mobile, no screen yet — does not show it). The shared pure layer is `frontend/src/modules/attendance` (time in Tashkent, not browser zone). Screens are about the VERDICT in words, not diagrams (3 redesigns rejected).

**Second tab is «Oy bo'yicha», NOT «Tabel».** The key in code stays `timesheet` (`?view=timesheet` is an internal key) — only the visible name changed. Any other doc text that says "timesheet" means this tab.

**One verdict card on both tabs** (`AttendanceVerdictCard` + `PeriodSwitcher`): period picker on top (framed `‹ | name | ›`), the verdict with a status icon below, at ORDINARY heading size (not `3xl`). It states "counting starts tomorrow"
on the enabling day: «Davomat bugun yoqildi — sanoq ertadan boshlanadi»; no paging before the enabling day, and no «kechikdi» verdict that day (`trackedFrom`; `mark` → `counted`).
**Figures are UNDER the verdict, in `MetricCard` cells** (not strung with `·` in the text). «Bugun» (`todayMetrics`): Keldi / Kechikdi / Erta ketdi / Kelmadi + today «Hali kelmagan», on a past day «Ketish belgilanmagan». Monthly (`monthMetrics`):
four defect types, each with «N xodimda», plus «Belgilamasdan ishlagan» only when there is one (light yellow cell in the calendar, so it is not read as lateness). Zero is drawn too (grey) so cells do not jump. The cells count EXACTLY the types the verdict counts — they are its PROOF, not a diagram.
- The cells count EXACTLY the kinds the verdict counts: earlier, under «6 tasida kamchilik bor» («6 have a problem») only absent + late (3 + 2) were listed, while early-leavers and unmarked departures were not.
- Source of the framed picker: `‹ | nom | ›` (previous | period name | next). The owner's reaction to the older layout: «judayam xunuk va tushunarsiz» («very ugly and unclear»; a five-column table with «—» cells plus a 31-column dot grid) and «yozuvlar juda katta, tartib yo'q» («text too big, no order»; `3xl` text with arrows glued to it).

**«Bugun»:** one-sentence verdict on top; below ONE table (Xodim / Keldi / Ketdi / Ishladi / Izoh) with STATE section headers (`ATTENDANCE_GROUPS`, `attendanceGroup`): people awaiting the owner's action are first, and the action is IN THE ROW («Tasdiqlash»,
«Sabab qo'yish», «Vaqtni kiritish»). A row with no times (absent, excused, day off) has ONE sentence (`colSpan`) instead of three empty cells. No separate filter, line or status mark.
- A full day opens from «Bugun» (`PersonDayDialog`): the name, the row menu's «Kunni to'liq ko'rish» and the «Yuz mos kelmagan urinish» mark all open EXACTLY the monthly dialog with that day selected (times, method, location and map, photo, reason, history).
  NO second copy is written — month data is fetched and that component opens. A rejected-face attempt shows a red mark and leads to that day's history (`?view=timesheet&user=&date=`).
- Owner evidence for opening the full day in place: «to'liq imkoniyat yo'q» («no full view») — it used to need a switch to another tab and a re-search of the employee. No second copy was written; the month data is fetched and the same component opens.
- **A day with no recorded check-out: the dialog asks ONLY the departure** (`AttendanceEditTarget.focus = 'checkout'`): title «Ketish vaqtini kiritish», ONE day card on top (name · date, two cells: «Keldi 09:25 · Telefonda» a fact and «Ketdi — : — · belgilanmagan»
  that fills after entry), one field (cursor there), the quick pick «Ish tugashi — 18:00» (from the employee's schedule; not forced), the reason field visible at once. The general dialog is behind «Boshqa narsani tuzatish».
  Setting «18:00» for everyone at once is deliberately NOT done — the system would invent work hours (pay depends on them).

**Monthly («Oy bo'yicha»):** month verdict (`monthVerdict`) on top, then ONE row per employee: the month in words (`personMonthNotes`) and four figures (days came, lateness, absent, worked time); people with defects first. NO list of days:
clicking a row opens the employee's month as a PLAIN CALENDAR (`AttendanceMonthDialog`), the same shape as the «Ishlagan kunlari» calendar on the staff page (`WorkerActivityDaysCard`) — compact filled cells, today as a corner dot; a day is selected,
what happened is under it in words, with the «Tuzatish» button. «Ishlagan kunlari» (Natijalar) and the attendance calendar are NOT merged: one is "which day counted for pay", the other "when came and left".
- **Month defects are CHIPS, not colored text** (`MonthNoteChips`: soft background + colored dot). Figures that have a column in the monthly table (absent, lateness, early leave) are NOT repeated in the chip (`IN_COLUMNS`) — only column-less defects; the employee
  dialog and «Mening davomatim» show all.
- **A day off is a STRIPED background in the calendar** (`OFF_CLASS`), a holiday — a blue dot under it; both in the legend. NOT a full color: a colored cell is a verdict, a day off is a schedule. If someone worked that day off, a normal «keldi» cell is drawn.
- **Calendar and history are ONE component** (`AttendanceMonthCalendar`, `AttendanceHistoryList`): the owner's monthly dialog and the employee's «Mening davomatim» use it — the only difference is `viewer` (`manager`: correction and photos; `self`: read-only).
- **A selected day has TWO blocks:** "how it is now" (Keldi / Ketdi / Ishladi, each time with its own method and reason) and a SEPARATE «O'zgarishlar tarixi» (closed by default, requested when opened; open at once on a manually changed day). History is a timeline: hour, a dot
  (green — own, yellow — manual, red — delete/reject), WHO did what in one sentence; no repeats (when the employee marks, the time is not rewritten; deletion is one struck-through row). Opens in «Mening davomatim» with `GET /attendance/me/day-history` (who changed what when and why;
  photos are NOT given — they are the owner/manager right).
- Earlier the employee page was a plain list of dates — rejected as «judayam yomon» («very bad»). «hozir qanday» means «how it is now». The history inside the day card looked «tartibsiz» («messy»), hence the separate block.
- **A day card's time line has a fixed order** (`DayDetail` → `line`): label | time on the left and actions («Xarita», «Surat» — one neutral chip) on the RIGHT; below at full width method · place, the manual-correction reason and at the end the verdict mark (late — on «Keldi»,
  early leave — on «Ketdi»). Do not put actions in a separate column — it squeezes text into two lines.
- Earlier everything sat on one row and wrapped messily when it did not fit («har xil joylashtirilgan, juda xunuk» — «placed all differently, very ugly»). Do not put actions in a separate column: it squeezes the text into two lines.
- **Where it was marked is visible** (`AttendanceRecordView.checkInPlace` / `checkOutPlace`, `placeText`, `AttendancePlaceDialog`): in the calendar dialog next to each time «Telefonda · sexdan 932 m uzoqda» (outside the workshop — yellow); the owner and manager have a «Xarita» button:
  the point, the phone error and the workshop circle (`GET /attendance/workshop`). In the «Bugun» table an employee who marked outside the workshop has a neutral line «Belgilangan joy: …» — information, not a verdict. The map LABELS what is what (not a colored legend below): outside the workshop — the workshop mark, the
  marked point, a dotted line with the distance («3,1 km»); inside — only the circle and the point. The summary on top is one line (yellow — outside). Leaflet: the dialog is drawn late in a portal (container `useState` ref); bounds with `toBounds` — `circle.getBounds()` fails on an unplaced map.
- **The workshop is marked ON A MAP** (`WorkshopLocationPicker`, Leaflet + OpenStreetMap — same library as the customer location): a click or drag sets the point, the circle redraws live. NO latitude/longitude fields, on purpose.
- Change-history line example: «Keldi: 11:02 → 09:03» (time, who, the change).
- Old map-less version rejected by the owner as «judayam sodda» («far too simple»): the owner does not know coordinates but recognises the building on a map; latitude/longitude fields are deliberately absent.
- «Mening davomatim» card (`AttendanceMyCard`): one-sentence status, the single big action and three figures (Keldi / Ketdi / Ishladi).
- **«Sozlamalar → Davomat» is TOPIC CARDS, short text** (`Section`, `AttendanceSettingsTab.tsx`): each topic its own card — mark, name, ONE line of explanation, controls below: state → marking method → work hours (+ holidays) → workshop location → pay → devices → staff.
  A card that is not needed is NOT drawn («Sex joyi» only if the phone method is on; «Qurilmalar» — with the repeat interval — only for the device method). A two-state choice is a two-row choice (`ChoiceRow`: «Joy mos kelmasa» → rad etiladi / rahbar ko'rib chiqadi), not a switch with changing text.
  Position chips: selected is dark with a mark, unselected is bordered. The header card carries only an ACTION-requiring warning; «Yuzlarni kiritish» leads to the staff table below. A NEW setting goes into its own card with a one-line note.
- **«Xodimlar jadvali» figures are CLICKABLE CHIPS** (not a sentence): «Hammasi · Yuzi kiritilmagan (sariq) · Shaxsiy jadval · Joyi tekshirilmaydi · Davomatdan ozod»; clicking filters the table; a chip with 0 is not drawn. The «Yuzlarni kiritish» link enables this filter. The name search and position picker are on ONE row and only
  when there are more than `STAFF_SEARCH_MIN` (8) employees.
- **The schedule column has ONE shape in every row** (the settings staff table, the staff page): the effective time and days (`weekdaysText` — «Du–Sha», broken «Du, Chor, Ju»). Company-schedule rows are muted; a personal schedule has a «shaxsiy» mark and only the DIFFERING part is dark (`scheduleDiff`).
  The «Shaxsiy jadval» filter counts by the same rule.
- Notes: `PersonCell` / `roleToneClass` — the role is a coloured badge, not grey text under the name (same as other lists in the project).
- **The staff page also has a «Davomat» tab** (`/users/:id`, `UserAttendancePanel`; owner and manager; when attendance is on): the employee's rules (work hours, location check, face) with «Tahrirlash» (`AttendanceScheduleDialog`) and their month (`AttendanceMyMonth person=` — the same calendar as
  «Oy bo'yicha», with correction). Data from `GET /attendance/staff/:userId`: company settings are open only to the owner, a manager edits the schedule. The profile tab has `UserFaceCard` (owner only, `useStaffFace` dialogs).
- The two tabs are different questions and are NOT merged: «Ishlagan kunlari» answers «qaysi kun ish haqiga sanaldi» («which day was counted for pay») and the attendance calendar answers «qachon keldi-ketdi» («when did they come and go»).
- A lateness text is hours and minutes (`durationText`): «1 soat 51 daqiqa», not «111 daqiqa». The result screen's direction is FROZEN when the dialog OPENS — after marking `next` flips and the title would turn «Ishdan ketdim».

## Notifications (`AttendanceNotifier`, topic `attendance`)

Two audiences, by the usual rule:
- WATCHERS (owner and manager, `watch: true`, "problem" level — can be turned off): `attendance_late`, `attendance_early_leave`, `attendance_absent`. The absent come as ONE list (a message per person would be noise); each employee is counted once a day
  (`attAbsent:<user>:<day>`), later checks send only the new ones.
- A DECISION is needed (no level — always arrives): `attendance_review_pending` (location suspicious), `attendance_face_rejected` (face did not match, one per hour).
- To the EMPLOYEE: `attendance_reminder` (work started, not marked — once a day, within 3 hours of work start), `attendance_checkout_reminder` (arrived, but 30 minutes after work end still no departure — once a day, `checkoutReminderDue`; not on a night shift; the text
  is not a command: «Ishni tugatgan bo'lsangiz…» — the person may be working extra) and `attendance_changed` (attendance was manually changed: who and why).
- The reminder and «kelmadi» come from TIME (`scanAbsences`, every 5 minutes) — not from a queue, with their own `claim` key. The «kelmadi» message is 30 minutes after the permitted time: the person may be on the way.
- A failed notification does NOT fail the action (`send` swallows the error) — attendance is already written. An employee does not receive a watcher message about themselves.
- The actor is POSITION + NAME (`employeeRole` + `employee`, renderer `actorText`; Telegram/push `actorLabelUz`; also in `docs/agents/notifications/`). Late/early messages also state the SCHEDULE: «Keldi: 09:25 · Ish boshlanishi: 09:00».
- **The absent are a LIST, not commas** (`data.people: [{name, role}]` → `peopleLines`, at most `NOTIFICATION_PEOPLE_MAX`, the rest «… va yana N kishi»). `data.people` is general: any new message with a list of people should use it. A person working unmarked is NOT in the list (`workedUnmarked`).

- Planned leave: the employee gets `attendance_leave_set`, `attendance_leave_changed`, `attendance_leave_cancelled` (dates as digits, so one text works in four languages); owner and manager get `attendance_leave_return`.

## Leave screens

`UserLeavesCard` + `LeaveDialog` on the staff page, «Davomat» tab, above the month. The result (days, sum, return date) comes from the server BEFORE saving; «Saqlash» stays off until pay is chosen. «Bugun» has its own group «Ta'tilda va sababli» and the verdict adds «N kishi ta'tilda yoki sababli». The calendar cell is light blue (excused days too). Drawing: `docs/mockups/2026-12-30-tatil.html`.

## Not done yet

Mobile app screen (the menu item does not show on mobile — `NavFlags.attendance` is not passed), exporting the monthly table to Excel, a lunch break (not subtracted from worked time), external hardware (`device`).
