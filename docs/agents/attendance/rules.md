# Attendance rules — check-in/out, location, work-start gate, history

Applies to: `backend/src/modules/attendance/attendance.service.ts`, `backend/src/modules/attendance/attendance.controller.ts`, `backend/src/common/settings/attendance-rules.ts`, `backend/src/common/settings/attendance-history.ts`, `backend/src/entities/attendance-*.entity.ts`, `backend/src/modules/orders/order-workshop.service.ts`, `backend/src/modules/orders/order-on-site.service.ts`, `backend/src/modules/orders/order-intake.service.ts`, `backend/src/modules/orders/order-delivery.service.ts`
Guard specs: `backend/src/common/settings/attendance-rules.spec.ts`, `backend/src/modules/attendance/attendance-flow.spec.ts`, `backend/src/modules/attendance/attendance.int.spec.ts` (real Postgres, run it yourself), `backend/src/modules/payroll/daily-work-days.spec.ts`, `frontend/src/modules/attendance/attendance.spec.ts`
Last verified: 2026-12-30

Attendance = «keldim / ketdim» (check-in / check-out) by FACE. The device (kiosk) and the screens are in
[kiosk-and-screens.md](kiosk-and-screens.md). Why each rule exists: [ADR 0009](../../decisions/0009-money-attendance.md)
(sections «Attendance…»). Pay effects of attendance: `docs/agents/payroll/README.md`.

## Basics

- Company setting `companies.attendance_enabled` (default **`false`**). When on, an employee marks arrival and departure with the FACE.
  The face is asked TWICE a day (check-in, check-out), not at every login. Face LOGIN is independent of this setting, but the enrolled face is ONE
  (`user_face_profiles`) and the model is ONE (`FaceAuthService`).
- **Two methods; a company enables one or both** (`rules.methods`; table in `common/settings/attendance-rules.ts`):

| | Own phone (`phone`) | Device at the workshop (`kiosk`) |
|---|---|---|
| Who | the employee, in their own account | identified from the face (1:N, `identifyFace`) |
| Liveness | head-turn challenge (`judgeChallenge`) | automatic only (`judgePresence`) |
| Location | compared with the workshop circle | not asked — the device stands in the workshop |

- **Verdicts are pure functions:** schedule, lateness, location, day state — `common/settings/attendance-rules.ts`; face — `face-auth/face-rules.ts`.
  The record is written in ONE place: `AttendanceService.mark` (phone AND device) — otherwise «kechikdi» would be computed two ways.
- **Challenge table is SEPARATE from login's** (`attendance_challenges`): passing a challenge in `auth_face_challenges` returns a TOKEN, and one table would open
  a passwordless-token path. A face error is 400, NOT 401 — the client signs the employee out on 401.
- **Source field** `check_in_source`: `phone | kiosk | device | manual`. `device` is reserved for external hardware (Hikvision etc.), not yet connected.

## Attendance does NOT block work and does NOT cut pay (by default)

(Ask before changing.) A user who did not mark can still work (`AttendanceReminder` only reminds). Lateness and absence penalties are not written automatically — the
owner decides. By default attendance does not block; if the company turns the gate on — see "Work-start gate" below.
When the company enables `rules.paysWorkDay` (default off), attendance makes an approved check-in day a work day in «faqat ishlagan kuni» pay
(`collectDailyActivityDays`; details: `docs/agents/payroll/README.md`); in the workshop/field it only ADDS, in the OFFICE (operator, manager, cashier) it is the SINGLE source —
an action in the system gives no day (`attendancePaysOfficeFrom`, 2026-11-09). A day worked without marking is entered by the owner from «Belgilamasdan ishlagan».

## Not marking has consequences — two SIGNALS (and an opt-in gate)

1. **Asked when work starts** (`AttendanceWorkNudge`): after washing, packaging, taking an order, on-site work STARTS successfully, if arrival is not recorded — the dialog
   «Kelganingiz hali belgilanmagan» («Ishga keldim» / «Keyinroq», not asked again for one hour — `shouldNudgeWorkStart`, `frontend/src/modules/attendance/work-start-nudge.ts`).
   The signal comes from the shared api layer (`orders.api.ts` → `workStarted` → `announceWorkStarted`), so it is not wired per screen. A NEW "start work" call must also be written
   with `.then(workStarted)`. The work is done first, the request after — it never delays the work.
2. **A FACT for the owner** — the «Belgilamasdan ishlagan» section in «Bugun» (`workedUnmarked`, `isWorkedUnmarked`): that business day the order log has an action
   (`order_activity_logs.performed_by_id`) but no arrival. They count as neither «kelmadi» nor «hali kelmagan», and no «kelmadi» notification goes out — the person was at work.
   The row has «Kelgan vaqtini kiritish»: the dialog opens with «Keldi», the time of the first action is a quick pick (not forced). In the figures the cell appears only when
   non-zero (grid 3 × 2).
   The month says the same (2026-12-29): `workedUnmarked` is decided in `dayView`, `totals.unmarkedDays` is separate from `absentDays` — before, the month called that day «kelmadi». The AI facts read the same totals.
   `created_at` is a timezone-less column: bounds and result are converted with `AT TIME ZONE current_setting('TimeZone')` so the app process's zone does not shift the result.
   Pay-readiness (`assertCanWork`) does NOT look at attendance — a guard checks it.
3. **«Kelmasdan ish boshlab bo'lmaydi» — the company turns it on ITSELF** (`rules.requireCheckIn`, default off; `rules.checkInRoles`, default washer + packager; choice only from
   `ATTENDANCE_GATE_ROLES` — people doing physical work). The verdict is ONE pure function `checkInGate`; in the service `AttendanceService.assertCanStartWork` (reads the STORED role from the database, never the job in hand). The web screens show washer + packager as ONE «Tsex xodimi» (`positionChoices`, owner 2026-12-21: these settings follow the PERSON); storage keeps both keys (the frozen mobile app reads them). An old company with the two saved differently sees two rows «Tsex xodimi (asosiy ishi: …)» and keeps both values until the owner makes them equal — rejected: silent merge (would grant or take away without the owner knowing).
   The scope is deliberately NARROW (agreed with the user: "think hard about where it hits"):
   - BLOCKED only for STARTING work yourself — NINE entry points: `measureAndWash`, `joinWash`, `startPackaging`, `joinPackaging`, `claimOnSite`, `startOnSiteWork`, `joinOnSite`,
     `claimPickup`, `claimDelivery` (guard `attendance-flow.spec.ts`: exactly these nine and nowhere else). Same point as `assertCanWork`.
   - NOT blocked: FINISHING started work (the item would freeze in the flow), assigning someone else, opening an order, payment and drawer (so work does not stop in front of the customer),
     operator/cashier/manager (not on the list).
   - NOT blocked where a person cannot resolve it: face not enrolled or no model, day off/holiday, a day before tracking began, personally exempt. A person who has marked check-out IS
     blocked (they say «qayta keldim»).
   - The way out is NOT a separate "permission": the owner enters the arrival time manually (with a trace), an open check-in appears and work opens.
   - The server rejects with `code: ATTENDANCE_CHECK_IN_REQUIRED` + `reason` (`CHECK_IN_REQUIRED_CODE`); the web interceptor (`axios-instance.ts`) catches it and opens `AttendanceWorkNudge` in
     the "blocker" state, no toast (`isHandledByDialog`). Mobile shows the server text.
   - **The mobile app has NO marking screen yet** — the settings card says so openly: an employee who works from a phone marks on the device or in a browser. Drop that note when a mobile attendance screen exists.
4. **The reminder card shows ONLY around WORK HOURS** (`isReminderTime`): from `rules.reminderLeadMinutes` before work starts (CONFIGURABLE: default 60, 0–240;
   «Sozlamalar → Davomat → Ish vaqti»; arrives via `me.schedule`, an old server has `REMINDER_LEAD_MINUTES`) until work ends, and never on a day the owner set «sababsiz kelmadi».
   The button on the «Davomat» page ignores time (someone arriving early or marking late can still mark).

## Location

**Mismatch → REJECTED (default)** (`rules.locationMode`: `strict` | `review`, `locationRejection`).
- Three flaws and fixes: (1) a vague point (Wi-Fi/antenna, hundreds of metres off) was «Joy aniqlandi» — now worse than 200 m is «Joy aniq emas · ±850 m» and the server calls it `low_accuracy`
  regardless of distance. On an accurate point the mark states the position relative to the workshop, NOT the phone accuracy: «Sex hududidasiz» / «Sexdan 3,1 km uzoqda»
  (`workshopPosition`, workshop point from `me.workshop`). Do NOT bring the accuracy number back into the green mark ("«±47 m»").
  (2) The phone's whole reported error was credited to the employee — now at most `ATTENDANCE_ACCURACY_CREDIT_M` (50 m).
  (3) In strict mode, with no/vague/far location the record is NOT written and the reason is told («350 m uzoqdasiz»). No location is also rejected — otherwise denying the permission bypasses the check.
- The check is in two places (`assertLocation`): when the challenge OPENS (location is sent to `me/challenge` too — the person does not walk through face steps in vain) and in `checkByPhone` BEFORE the attempt
  is counted (the verdict is here). In strict mode the client (`me.locationRequired`) does not open «Boshlash» until location is found. `review` — for buildings with poor GPS: the old way, the owner/manager approves or
  rejects (the switch in «Sozlamalar → Davomat → Sex joyi»). The device does not ask for location.
- Owner evidence on the accuracy figure: the phone-accuracy variant «Joy aniqlandi · ±47 m» («location found, ±47 m») beside the error «3,1 km uzoqdasiz» («you are 3.1 km away») made the owner ask «±47 nima?» («what is ±47?») — never put the accuracy number back on the green mark.

**Location is checked for EVERY position — an exception only from a SETTING** (`rules.locationFreeRoles`, default empty; `isLocationBound(role, freeRoles)`).
- Do NOT bring a role exemption back into code (driver and on-site washer were once hard-coded: `LOCATION_FREE_ROLES`). On an exempt position the location is RECORDED but not judged.
  The choice is «Joyi tekshirilmaydigan lavozimlar» under «Sex joyi» (`ATTENDANCE_LOCATION_ROLES`; no owner — attendance is not asked of them). Washer + packager are one «Tsex xodimi» chip there too.
- An exempt employee is NOT told «sizda joy tekshirilmaydi» (an internal setting), but that location is being recorded is not hidden: the mark says «Joy yozib olinadi».
- **Per employee too** (`users.attendance_schedule.location`: `checked` | `free`, absent = by position) — a personal rule overrides the position setting, in both directions. One decision in ONE place:
  `isLocationBound(role, freeRoles, override)`; in the service `locationBound(ctx, user)`. The choice is in the employee schedule dialog («Joy tekshiruvi» — a THREE-ROW choice; not side-by-side
  segments); in «Xodimlar jadvali» each row shows the effective state in the «Joy» column (with a «shaxsiy» mark); the column exists only when the phone method is on and a workshop point is set.
- A location rule is NOT a schedule (`hasOwnHours`): only that keeps the employee on the "company schedule"; the dialog writes work hours only when TOUCHED.
- An employee stays on the «korxona jadvali» («company schedule») only while no own hours are saved (`hasOwnHours`).
- The position relative to the workshop is frozen AT MARKING (`check_in_meta.zone`, `isInsideWorkshop`) — if the workshop point later changes past days are not re-judged; an old record has only the distance.

## Check-out, lateness, days

- **A forgotten check-out day does NOT disappear** (`missingCheckout`); the owner enters the time with a reason. A second «keldim»: within 15 minutes (`CHECKOUT_UNDO_MINUTES`, in code) — a mistaken
  check-out, undone; later — a real return (its place is judged too: a doubtful return waits for the owner's decision), the gap goes to `attendance_records.breaks` and is subtracted from worked time (`workedMinutes`). Lateness counts from the FIRST arrival, early leave from the LAST departure.
  There is NO "cannot leave within N seconds of arriving" restriction (the 60-second guard was removed): on a phone check-out is a separate button and a face check, on the device `kioskStep`.
- The removed restriction was worded «Kelgandan keyin N soniya ichida ketib bo'lmaydi» («cannot leave within N seconds of arriving»).
- **Work past midnight belongs to the day it started** (2026-12-29, `isOpenCheckIn`, `arrivalWorkDate`). A day shift stays open at NIGHT only: until 06:00 and at least 4 hours before
  the next start (`LATE_NIGHT_END_MINUTE`, `NEXT_SHIFT_LEAD_MINUTES`; a 09:00 start — until 05:00). Before that a person leaving at 00:20 could not check out and the device wrote a new arrival.
  Someone who left and returns the same night, within 8 hours (`SAME_NIGHT_RETURN_MS`), continues yesterday's day (a break). A plain "last 20 hours" window stays rejected (it read the next morning's arrival as a departure).
- **Night shift** (`isOvernight`, end ≤ start): an arrival after midnight goes to the shift that started yesterday (late from ITS start), «ketishi belgilanmagan» appears only after the shift can no longer be closed, and the
  «kelmadi» notice also runs after midnight (`scanBoard` looks at yesterday's board for shifts still going). System actions are assigned to a shift by `activityDayShift`. Pay counts the day by `work_date`, not by the clock of the arrival.
- **Early leave is the SAME rule as lateness** (`earlyLeaveMinutesFor`): within the allowance (e.g. 10 minutes early) — not early; more — the full time left to the end of work is recorded. It must be SHOWN wherever it is
  written: the employee is warned BEFORE pressing (`minutesUntilWorkEnd`), the result screen, the «Izoh» column of the board, the calendar dialog and a separate column in the monthly table. Wherever a verdict
  is recorded there must be a place that shows it — the guard checks it.
- **No row for an absent day** — counted as «kelmadi» (`resolveDayState`). A row exists only when the owner sets a reason (`absence_kind`).
- **No attendance is asked of the owner** (`isAttendanceTracked`); exempting one employee or giving a shift — `users.attendance_schedule`.
- **Counting starts on the enabling day** (`attendance_enabled_at`, `trackingStartDate`): if enabled after work began, that day is not counted either — otherwise the whole team would be «kelmagan» at once.
- **A person added after work started is not counted that day** (`isCounted`, same `trackingStartDate` rule as switching attendance on).
- **Past days are judged by THAT day's schedule** (2026-12-29, `attendance-history.ts`: `companies.attendance_history`, `users.attendance_schedule_history`). Absent and off days have no row, so a changed setting used to rewrite them:
  adding Sunday made every past Sunday «kelmadi», switching attendance off and on erased old absences. Every change is stored from its day; days while attendance was off are not counted. A new place that writes `workDays`/hours must call
  `withHoursChange` / `withUserScheduleChange`. Holidays are NOT in the history (a holiday carries its own date). `attendance_enabled_at` still moves on every switch-on: office pay (`attendancePaysOfficeFrom`) reads it.
- **People who left stay in the past** (`staff`): the month and a past day show anyone with a record in that range, even if dismissed, blocked or exempted later; days outside the employment period are not counted. Notices go only to active people.
- **The schedule is FROZEN at arrival** (`scheduled_*`, `grace_minutes`): changing the setting must not change past verdicts.
- **A day off can be corrected, but only to «keldi»** (the dialog's `offDay`: instead of a «Keldi/Kelmadi» choice — «Dam olish kuni — xodim kutilmagan. Kelib ishlagan bo'lsa, vaqtini kiriting»;
  server: `upsertManual` rejects `absenceKind` on a day off/holiday). A separate `workDay` field: on a day off an arrived person's state is «keldi», yet the day stays a day off.
- **Holidays** (`rules.holidays`, «Sozlamalar → Davomat»): a date and name, company-wide. Nobody is «kelmadi» that day and an arriver is not late (`isWorkDay` checks holidays too). Uzbekistan's fixed-date holidays
  are added with one button (`UZ_FIXED_HOLIDAYS`, identical in backend and frontend — a guard compares); Ramadan and Qurbon hayit move every year, so they are NOT automatic, entered by hand.

## Planned leave (`attendance_leaves`, owner 2026-12-30)

Leave, sickness and an agreed day off are written AHEAD as a range (`AttendanceLeaveService`, pure rules in `common/settings/attendance-leave.ts`), not as daily records: a future day has no record, and an early return would mean deleting rows one by one.
- **Pay is chosen by the owner on EVERY leave** («haq to'lanadi / to'lanmaydi»). No default and no company setting — both were rejected. An employee without a daily rate is not asked (`paid = null`).
- The pay effect is read by payroll itself (`loadLeavePayDays`) — see `docs/agents/payroll/employment-wage.md`.
- **A day the person came is stronger than the leave**: an ordinary day, paid, never late or early (nobody expected them), and the work-start gate does not block. The owner is told once per leave (`attendance_leave_return`) to change the last day; the system does not shorten it by itself.
- State is `excused` on work days; a day off inside the leave stays a day off. Leave wins over «sababsiz»; `upsertManual` refuses an absence reason on a leave day — the leave is the one home of that fact.
- Ranges of one person never overlap (advisory lock). Days up to the last sealed pay day cannot change (`firstChangedLeaveDay`), but the open tail of such a leave can be shortened. Cancelled leaves are kept (`cancelled_at`).
- Writing uses the same right as manual correction (`MANAGER_ATTENDANCE`), nobody writes their own. A manager gets no sums in the preview (they do not see staff pay).
- Workshop team and driver dispatch treat a person on leave as away from the start of the day. An employee's own request is NOT built (later, if asked).
- Guard: `backend/src/modules/attendance/attendance-leave.int.spec.ts` (real Postgres, run it yourself).

## Manual correction, history, permissions

- **Permissions.** `me/*` — everyone. Reads (`today`, `timesheet`, `history`, `photos`, `staff/:userId`) — `@Roles(admin, manager)`. WRITES are gated by `@ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)` (`action-permissions.ts`):
  manual correction `PUT /attendance/records`, the review decision `POST /attendance/records/:id/review`, the staff schedule `PUT /attendance/staff/:userId/schedule` — a manager's write right is CONFIGURABLE. `canManageAttendance`
  (`role-access.ts`) is only the read/menu check. Settings and devices — owner only. Manual correction requires a reason and no time in the future (arrival or departure), the trace is on the row itself (`edited_by_id`, `note`); the source becomes `manual`.
- **The reason is per TIME** (`check_in_meta.note` / `check_out_meta.note` + who and when; `AttendanceEditInfo`). Arrival and departure are two events ("forgot in the morning", "phone off in the evening"). The reason is written only to
  the CHANGED time, so a phone-marked arrival does not turn «manual» when the departure is entered by hand. The correction dialog knows which time changed and asks accordingly; nothing changed → not saved. The common `note` is
  only for an absent day (an old row's note is read as a fallback).
- Reason examples per time: arrival — «belgilashni unutgan» («forgot to mark»), departure — «telefoni o'chgan» («phone was off»). Originally ONE shared note existed and a second correction erased the first one's reason (found by the owner).
- **HISTORY is append-only** (`attendance_events`, `logEvent`). The record (`attendance_records`) keeps only the CURRENT state; EVERY path that changes attendance writes an event — WHO, WHAT, FROM WHAT TO WHAT (`before` / `after`), reason and photo:
  `check_in`, `check_out`, `check_out_undone` (the employee's own), `manual`, `absence`, `removed` (manual), `review_approved` / `review_rejected`. NO FK to the record: history survives a record's deletion (by employee + day).
  A new write path must call `logEvent` — the guard checks the event count and that history is not mutated.
- **A photo belongs to the EVENT** (`photo_id`), not to a side of the record: on a manual time correction the «Surat» next to the current time disappears (no longer that time's), but the original marking's photo stays in HISTORY.
  Photos are deleted only by the company's retention period.
- **Nobody corrects their own attendance** (`assertNotOwnRecord`): a manager marks attendance too; with correction rights they could erase their own lateness. Theirs goes through the owner (correction, location decision, schedule).
  A staff schedule change goes into the audit log (`note: 'attendance_schedule'`).
- **A not-matching face attempt is recorded** (`recordRejectedAttempt`, `face_rejected` in history): someone tried to mark from an employee's account (on the phone). Only for a SECURITY reason (`isSecurityReject`) — a quality error («yuz topilmadi»)
  is not recorded. PHONE only for now: the device has no name picking, so who a non-recognised face claims is unknown. The frame is kept as evidence (up to `REJECTED_PHOTOS_PER_DAY` = 5 per account per day).

## Photos of marking: stored, retention CONFIGURABLE
- Owner wording for the retention setting: «jurnal muddatida sozlansin» («make it follow the journal period»); the company setting is «Sozlamalar → Jurnal muddati». A phone- or device-marked photo is kept so the owner can check «haqiqatan kim belgiladi?» («who really marked it?»).

- `companies.attendance_photo_retention_days` (7–365, default 90; `photoRetentionDays`). Set in «Sozlamalar → Jurnal muddati» (beside other retention periods); the attendance page only names the current period and links to that tab. NO unlimited (0) — it is a face photo.
- Purge uses EACH company's OWN period in one query (`purgeExpired`); the value for `toView` is remembered in `loadCompany` (`attendance_photos`).
- Same rules as face images: shrunk (`shrinkPhoto` → 480 px, no EXIF), in the DATABASE (never in `/uploads`), served only by `GET /attendance/photos/:id` (owner and manager, with a token, `no-store`), not cached on the client
  (`AttendancePhotoLightbox`). ONE frame per marking: the one looking straight on the phone, the recognised frame on the device (held on the ticket until confirmed — `attendance_challenges.photo`, cleared after confirm). Frames of FAILED attempts are not stored.
  A manual time correction deletes that side's photo.
- The employee screens do NOT mention retention (consent text briefly says a photo is taken; the period is in the owner's settings).
