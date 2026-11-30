# 0009 — Money and attendance: why the rules are what they are

- Date: 2026-11-30 (decisions themselves date from 2026-10 to 2026-11; the dated ones say so)
- Status: accepted
- Decided by: project owner (approved the docs split of 2026-11-30; each section records the user feedback that drove the rule)

Rationale moved out of `docs/agents/money/*` and `docs/agents/attendance/*`; those files keep the rule and link here.
Layout per section: Context / Decision / Rejected alternatives / Consequences.

## Cash model: rule 0, only a cashier receives money
- **Context:** (2026-10-06, rule 0 added 2026-10-07) cash rules had grown patch on patch: «tasdiq» meant three things, one unconfirmed expense was subtracted and another not, money the owner received sat in a box yet was booked to «Rahbar kassasi». The books were right but nobody could follow them.
- **Decision:** one rule 0 + six rules + a 24-row scenario table ([cash-model.md](../agents/money/cash-model.md)); the table is tested on real Postgres by `cash-scenarios.int.spec.ts`. The giver of money approves; the owner reviews later; a closed day's cash is the count.
- **Rejected:** keeping «Tasdiqlanmagan chiqim kassadan ayiriladi» and its exceptions (~~`pendingCashOut`~~, permission to write into a closed day on approval); owner PRE-approval of company-money expenses (replaced by later review, `EXPENSE_APPROVE` became «ko'rib chiqish»); a separate ~~`awaiting_cash_ack`~~ flag (it is `pending` itself); an exception for a workshop without a cashier ("an exception is where errors enter").
- **Consequences:** old entries unchanged, the rule applies to new movements only; the owner gets a one-time `ownerMoveHint` question. The «Pul o'zimda qoldi» mark (~~`keepWithMe`~~, removed 2026-10-07) existed so the owner could accept money ("box or pocket?"); once the owner stopped receiving money the question vanished, and the mark beside «Kassaga: 135 000» had visibly confused users. The word «Tasdiqlanmagan» is retired. Plan and work-order text: [legacy](../legacy/kassa-model-history.md).

## A cash place is a place, not a person
- **Context:** cash used to be one per company: a cashier-to-owner handover was booked as «Inkassatsiya» to the BANK and "which money is where?" had no answer. Then every cashier got an AUTOMATIC drawer, producing several virtual drawers over one physical box; users were confused ("which drawer is this money in?").
- **Decision:** money goes where it physically is (`MoneyPlaceResolver`; Poster, iiko and 1C:УНФ work the same). Additional drawers are opened only manually by the owner (`POST /money/drawers`).
- **Rejected:** automatic per-cashier drawers; the ~~`keepWithMe`~~ flag (see the first section).
- **Consequences:** migration `1792420000000-MergeCashierDrawers` merges old automatic drawers into «Asosiy kassa» by a confirmed transfer and ARCHIVES them (history and old closes kept).

## Owner cash is per person
- **Context:** there was ONE shared «Rahbar kassasi»; with two owners "which money is whose?" had no answer. Cashiers share one box, owners do not — each one's money is in their own pocket.
- **Decision:** one owner cash per owner (`money_places.user_id`, index `UQ_money_places_owner`), created on first access; the name carries the person only when several exist.
- **Rejected:** splitting the old shared balance between owners — it would be a guess.
- **Consequences:** migration `1792470000000-OwnerCashPerAdmin` assigns the old shared cash to the company's OLDEST active owner.

## Bank and Click are opened on demand
- **Context:** they used to exist in every company: a workshop with no account number saw an empty «Bank — 0 so'm», and a bank-paid expense that was not entered made the bank balance a lie, corrupting "total money" and "free money".
- **Decision:** always only «Asosiy kassa» and «Rahbar kassasi»; the first online Click payment opens Click and Bank, a company with an account number gets Bank via «Bank qo'shish».
- **Rejected:** keeping both always present.
- **Consequences:** migration `1792440000000-HideUnusedBankClick` archives never-used Bank/Click.

## Close and handover are separate actions
- **Context:** both were one button (`handoverAmount`). When an owner closed the day, money jumped to their own cash at once (they control both sides); on reopening the handover remained and the drawer showed "should be: 0" — a user called it an "inconsistency". The button on an old day also falsely suggested "I give that day's money".
- **Decision:** `save()` hands nothing over; handover is the ordinary two-way «Pul topshirish»; the button shows only TODAY; `reopen()` clears the count and reverses only the difference record.
- **Rejected:** keeping the combined action; deleting `handoverAmount` / `handoverToPlaceId` from the DTO.
- **Consequences:** old mobile apps still send the fields; a strict DTO would reject the request and a cashier could not close the day, so they stay and are ignored. A reopened day counts afresh because the old count was compared with new books and showed a false «ortiqcha» (migration `1792490000000`).

## Days form a chain
- **Context:** any past day could be reopened and closed with another sum; the opening money of later closed days shifted and their differences became false — a user noticed it himself.
- **Decision:** only the LAST closed day can be reopened; an earlier day cannot be closed once a later one is (`laterClosedDate`).
- **Rejected:** free reopening of any past day.
- **Consequences:** the correction mechanism («Yopilgan kunni tuzatish») makes reopening rare.

## Staff-held money is shown apart
- **Context:** money confirmed into a drawer vanished into the plain «Naqd kirim» of the day and cashiers asked "where is the money I took from the driver?"; the owner lacked an answer to "where is the money?" from «Kassalar».
- **Decision:** one rule `isCollectedByStaff`; a «Haydovchi va xodimlardan qabul qilingan» row, a «Xodimlar qo'lida — N kishi» row.
- **Rejected:** folding it into «Naqd kirim».
- **Consequences:** the payment title comes from `payments.type` so a debt payment differs from an at-pickup payment.

## Owner cash is not closed daily
- **Context:** an owner opening «Kunlik yopish» got a form to close their own cash; entering a sum produced "715 000 so'm kamomad — hali hech kimdan undirilmagan". A user: "what shortage can owner cash have?" — rightly.
- **Decision:** close applies to workshop drawers only; the page opens the workshop drawer for an owner, `save()` rejects owner cash.
- **Rejected:** closing owner cash.
- **Consequences:** a difference in owner money is an owner-account matter («Pul olish / kiritish»); old records stay and can be reopened.

## Shortage is a job, not a state
- **Context:** a difference was recorded and then nothing worked with it; the user: "I cannot analyze which day had a shortage".
- **Decision:** mandatory reason, owner notification, profit-and-loss line, optional liability link `payroll_adjustments.cash_close_id` (same logic as loss cases).
- **Rejected:** a bare state; an Excel export of day close (it repeated the ten rows on screen, headers hard-coded Uzbek); mobile history (analysis is done on a computer).
- **Consequences:** guard `cash-close-shortage.spec.ts`.

## Opening balance is a one-time setup
- **Context:** a company starting on the system already holds money; unwritten, the first salary drives the drawer negative and the first close shows money as «ortiqcha». It appeared in three places on the drawer page (header button, a mark under the balance, a history row) and a user asked "this always shows, isn't it only at the start?".
- **Decision:** ledger debit place / credit `OPENING_EQUITY` (not income); corrected with a reversing entry on the SAME date; dated BEFORE the place's first movement (`firstMovementBefore`); on screen only a history row and the owner's «⋯» menu.
- **Rejected:** dating a correction on the correction day (balance would move and look like income); showing it in the places list.
- **Consequences:** mobile is read-only, entry is on the web.

## Rebuild does not move the cash place
- **Context:** the drawer was stored nowhere and derived on rebuild from the employee's CURRENT role: when a cashier changed role, old receipts jumped to «Asosiy kassa» and closed days stopped matching.
- **Decision:** the drawer is stamped on the payment (`payments.cash_place_id`, `update: false`, raw `UPDATE`); `rebuild()` remembers each source's drawer (`cashPlaceHint`).
- **Rejected:** deriving from the actor's role.
- **Consequences:** order: previous ledger row → remembered drawer → actor role; guard `cash-integrity.spec.ts`.

## The owner takes and puts money outside expenses
- **Context:** such an action did not exist: money from the cashier reached «Rahbar kassasi» and stayed forever, and the only way out was writing an «Chiqim», which wrongly lowers profit.
- **Decision:** `owner_movements`, neither expense nor income (place ↔ `OWNER_EQUITY`). Taking more than profit is NOT blocked: the owner decides when to take, the system shows.
- **Rejected:** the «Chiqim» route; a block on "more than profit".
- **Consequences:** never deleted, cancelled with a reason.

## «Olish mumkin» comes from free money
- **Context:** it used to be "this month's profit − taken" and lied: salary expense is booked when a period closes (weekly/monthly rhythm does not match the calendar month) while revenue is booked when money arrives, so month profit jumped; profit is not money.
- **Decision:** money in hand − owed to employees − unconfirmed expenses − `companies.owner_reserve`; no period; Click and customer debts excluded. Matches small-business practice: only what exceeds obligations and reserve is the owner's.
- **Rejected:** a profit-based figure.
- **Consequences:** every row links to its source in `OwnerAccountCard`.

## Click settlement is recorded with its commission
- **Context:** the Click balance grew without bound and the commission appeared nowhere.
- **Decision:** the owner enters two numbers from the bank statement (amount reached the bank, commission), booked in ONE transaction (`settleClick`).
- **Rejected:** blocking a settlement above the balance — it only warns, because old card-less manual Click entries sit on this account too.
- **Consequences:** Click is removed from transfer/salary/expense pickers and rejected by the server.

## «Kassalar» shows the total only when all balances are visible
- **Context:** a half sum would be a false "the company has this much".
- **Decision:** the total appears only for roles that see every balance; a hidden-balance Click is not drawn; place rows are compact.
- **Rejected:** a partial total.
- **Consequences:** setup actions live on the place history page — hanging them on list cards buried the main figure.

## Money screens state the verdict in words, numbers are the proof
- **Context:** the user said of «Yopilgan kunlar» and the day page "I understand nothing" — rightly: four number cards and a three-money-column table made a good day look like a shortage day; the owner had to work out "what should I do?" himself. The closed-day page showed 930 000 big, the shortage in a small grey mark, and 980 000 below.
- **Decision:** a sentence first, the proof beneath; one pure function `closeDayVerdict`; the closed-day page leads with the RESULT; the open day leads with the COUNT (`countFirst`); an impossible button is not shown (`notClosedWatch`). «Kunlik yopish» is one control row → `MoneyHero` → two columns (it used to be eight separate blocks: big tabs, a date row, picker and «Pul topshirish» beside the number, a deleted form, a note, a shortage block).
- **Rejected:** returning to a table; calling a fully explained difference «mos».
- **Consequences:** guard `close-day-verdict.spec.ts`; after any screen change VIEW it (AGENTS.md) — "clear in code" cannot be judged from code.

## «Yopilgan kunlar» is its own page
- **Context:** it was first a «Tarix» tab inside «Kunlik yopish» (mixed with daily work), then moved under «Hisobotlar» — the user rejected both.
- **Decision:** a page under «Kunlik yopish» in the «Moliya» menu; each page answers one question; old `?view=history` and `/reports/cash-closes` redirect.
- **Rejected:** the tab; the reports placement.
- **Consequences:** guard `closeDaysSummary` in `close-day-verdict.spec.ts`.

## «Pul qoldiqlari» is merged into «Kassalar»
- **Context:** a separate page repeated the total of «Kassalar» with less detail and the owner got "how much money do I have?" from two menu items.
- **Decision:** its unique parts moved (debts row to `OwnerAccountCard`, ledger check `LedgerHealth` to the bottom, owner only); `/finance/ledger` redirects.
- **Rejected:** keeping two pages; a broad check text — the check wording is deliberately narrow because it compares only income, employee debt, opening balance and cash difference.
- **Consequences:** «Qayta hisoblash» needs confirmation (it deletes and rebuilds the whole ledger) and is web-only.

## «Rahbar hisobi» is a separate page
- **Context:** profit, taken money and debts used to sit in «Kassalar» and the owner history in a «Topshirishlar» tab; the user: "unrelated things are mixed".
- **Decision:** `/finance/owner` holds them; «Kassalar» answers only "where is the money"; `LedgerHealth` appears only on a difference.
- **Rejected:** the mixed layout.
- **Consequences:** mobile `app/finance/owner.tsx` is read-only.

## Money pages use the quiet `MoneyHero`
- **Context:** a green-gradient hero was tried and the user found it "bachkana" (childish): a huge number and white-translucent buttons drew attention away on a working page. Two help buttons in a header squeezed the top.
- **Decision:** a quiet white card; ONE «Qanday ishlaydi?» button (`showHelp={false}` on `PageHeader`).
- **Rejected:** the gradient hero.
- **Consequences:** each page's most important figure is on top.

## Place history is drawn like a bank app
- **Context:** the user: "how did these amounts get into the cashier's drawer — nothing explains it"; the first version was a five-column table (same name each row, in/out only by color) and "I don't like the design at all".
- **Decision:** a day-grouped list with a direction mark, amount and «Qoldiq: …»; transfers show the counterparty; one pure `describeMovement`.
- **Rejected:** the five-column table; two generic «o'tkazma» rows.
- **Consequences:** invariant history = balance; a card list row stays compact because setup actions hanging on a card buried the main figure.

## The money guide is organised by situation
- **Context:** the user: "the cashier takes money from the driver and then what — explained nowhere".
- **Decision:** `MoneyGuideButton` by situation, opened from a header button; data in `modules/money/money-guide.ts`.
- **Rejected:** an always-visible block at the top of the page (removed: noise).
- **Consequences:** a new money flow adds a situation in four languages; guard `money-guide.spec.ts`.

## Attendance kiosk: pairing code
- **Context:** the owner used to log in on the tablet itself with their own password — a user was confused ("create a new employee profile?"), and typing the owner's password on a workshop screen is unsafe.
- **Decision:** the owner issues a pairing code (8 characters, 10 minutes, single-use, hashed) with a QR; the tablet enters it at `/kiosk`. Renewing the code of an unconnected row reuses that row; the issued code is held in page memory (`issued`) so a reopened dialog does not restart the 10-minute count and kill a code being typed.
- **Rejected:** owner login on the tablet; a new device row per expired code; renewing a CONNECTED device (a second tablet would pair under a working device's name).
- **Consequences:** the code cannot be shown again after the dialog closes.

## Attendance kiosk: no name picking
- **Context:** picking a name used to exist; the face was then compared with a SOFTER threshold (1:1, 0.4; identification 0.5), so someone resembling a colleague could mark in his name, and the whole staff list was visible at the door. The user rejected it.
- **Decision:** `kiosk/staff` and `kiosk/verify` are removed; an unrecognised face is never guessed; a photo is served only with a ticket issued on a matching face.
- **Rejected:** a name picker, in any form.
- **Consequences:** guards `attendance-flow.spec.ts` and frontend `attendance.spec.ts`.

## Attendance kiosk: the server derives the direction
- **Context:** both buttons «keldim» and «ketdim» were on screen; a user: "doesn't it know from the database?" — a mistaken «ketdim» marked a person who had just arrived as left. Departure used to be written by itself too, so an employee looking at the camera again after arriving became «ketdi» at once.
- **Decision:** the server decides (`nextDirection`); `kioskStep` is one function; departure only by button; a recognised face within `rules.repeatMinutes` writes nothing («Qayta qarash oralig'i» was renamed because users did not understand it).
- **Rejected:** a client-chosen `direction`; a plain "last 20 hours" open-check-in window.
- **Consequences:** `kioskConfirmDirection` accepts the client direction only in the "leaving after arrival" state.

## Attendance: not marking has consequences — signals, not a gate
- **Context:** (agreed with the user) a hard gate was deliberately avoided: a switched-off phone, an unrecognised face, wrong GPS or an offline tablet would stop the whole workshop while a driver is on the road. But a rule without consequence dies in a week or two.
- **Decision:** two signals — asked when work starts (`AttendanceWorkNudge`), and a FACT for the owner («Belgilamasdan ishlagan»). An opt-in gate `checkInGate` (`rules.requireCheckIn`) with a deliberately narrow scope. Lateness/absence penalties are never automatic — the owner decides.
- **Rejected:** a hard gate for everyone; counting an unmarked worker as absent (they were at work).
- **Consequences:** the earlier wording "attendance does NOT block" now reads "by default"; the gate list is guarded (nine entry points).

## Attendance: location mismatch is rejected by default
- **Context:** a record used to be always accepted into `review_status = pending`; the user tested on a phone: "it takes the wrong location and does not check — if wrong it must not be taken". Three flaws: a vague point counted as «Joy aniqlandi»; the phone's whole reported error was credited to the employee ("±180 m" let a person 250 m away pass); and no-location bypassed it.
- **Decision:** strict by default (`rules.locationMode`), accuracy credit capped at `ATTENDANCE_ACCURACY_CREDIT_M` (50 m), a vague point (>200 m) is `low_accuracy`, a missing location is also rejected. Checked in two places (`assertLocation`) so a person does not do face steps in vain.
- **Rejected:** showing the accuracy number in the green mark (users asked "what is ±47?"); `review` as default (kept for poor-GPS buildings).
- **Consequences:** the mark states the position relative to the workshop, not the phone accuracy.

## Attendance: location exemption from a setting, not code
- **Context:** a driver and an on-site washer were hard-coded free (`LOCATION_FREE_ROLES`); the user: "do not decide in code — check them too, and a setting if not needed".
- **Decision:** `rules.locationFreeRoles` (default empty) + a per-employee `users.attendance_schedule.location` override; an exempt employee's location is recorded but not judged. A location rule is not a schedule (`hasOwnHours`), otherwise changing location would detach and freeze the schedule from the company's. The per-employee choice is a three-row choice because side-by-side segments hide the selection and cut long names.
- **Rejected:** a role exemption in code; telling an exempt employee «sizda joy tekshirilmaydi» (an internal setting, extra text).
- **Consequences:** the mark says «Joy yozib olinadi» (it used to be a vague «Joy aniqlandi»).

## Attendance: the 60-second check-out guard was removed
- **Context:** a forgotten check-out used to vanish and the lost time was added to worked time (a user found it); a "cannot leave N seconds after arriving" guard ran AFTER face steps and returned the person to «Qayta urinish» without a reason.
- **Decision:** a second «keldim» within 15 minutes (`CHECKOUT_UNDO_MINUTES`) undoes the mistaken departure; later it is a return and the gap goes to `breaks`.
- **Rejected:** the 60-second guard.
- **Consequences:** early leave is the same rule as lateness and must be shown wherever recorded — it was once written to the database and shown nowhere (a user found it).

## Attendance: photo retention is configurable
- **Context:** frames were not stored at all at first; the user wanted "the photo at that moment, by phone or device" so the owner can check "who really marked". Retention was hard-coded 90 days; the user: "make it configurable in the journal period".
- **Decision:** `companies.attendance_photo_retention_days` 7–365 (default 90), in «Sozlamalar → Jurnal muddati»; no unlimited (it is a face photo); a manual time correction removes that side's photo (it no longer belongs to that time). A photo belongs to the EVENT (`photo_id`), so the original marking's photo stays in history.
- **Rejected:** a code constant; an unlimited option.
- **Consequences:** `purgeExpired` runs per company in one query.

## Attendance: employee screens carry no retention note
- **Context:** the user: "notes have multiplied".
- **Decision:** the retention period is stated only in the owner's settings (not the marking screen, not the consent text, which briefly says a photo is taken). The "90 days" wording is stale anyway — the period is configurable.
- **Rejected:** a retention hint on marking.
- **Consequences:** none beyond keeping it out of employee screens.

## Attendance: the workshop is marked on a map
- **Context:** latitude/longitude fields existed and the user rejected them as "too simplistic": an owner does not know coordinates but recognises their building on a map.
- **Decision:** `WorkshopLocationPicker` (Leaflet + OpenStreetMap, same library as customer location): click or drag, live circle.
- **Rejected:** coordinate fields.
- **Consequences:** none.

## Attendance: settings are topic cards
- **Context:** one «Qoidalar» card had long explanations on the left, controls on the right and chips on top repeating what was below; the user: "extra words, redo it completely". Selected position chips were grey on grey.
- **Decision:** a card per topic with ONE line of explanation; unneeded cards not drawn; a two-state choice as a two-row `ChoiceRow`.
- **Rejected:** a switch with changing text; grey-on-grey chips.
- **Consequences:** a new setting goes into its own card.

## Attendance: staff table figures are clickable chips
- **Context:** the header said "12 employees tracked · 1 personal schedule · 1 exempt" — the reader had to find them in the rows by eye, and the most needed figure (faces not enrolled) was missing.
- **Decision:** chips «Hammasi · Yuzi kiritilmagan · Shaxsiy jadval · Joyi tekshirilmaydi · Davomatdan ozod» that filter the table; zero chips not drawn; search and position picker only above `STAFF_SEARCH_MIN` (8) employees (in a small workshop they only take space).
- **Rejected:** the sentence.
- **Consequences:** the «Yuzlarni kiritish» link enables the filter.

## Attendance: the tab is «Oy bo'yicha», not «Tabel»
- **Context:** «Tabel» is an accounting/HR term (табель учёта рабочего времени); a workshop head uses the page, and «Bugun | Tabel» did not read evenly (one is time, one a document name). The user asked and it was agreed.
- **Decision:** the visible name is «Oy bo'yicha»; the code key stays `timesheet` (`?view=timesheet`).
- **Rejected:** «Tabel».
- **Consequences:** docs say "timesheet" only for this tab.

## Attendance: «Bugun» and «Oy bo'yicha» are a verdict and words, not diagrams
- **Context:** redrawn three times, rejected each time: (1) a five-column table full of «—» plus a 31-column dot grid — "very ugly and unclear"; (2) a colored day line, share line, filter buttons and a per-employee day strip — "I don't understand the yellow-green things, separate days per row confuse, elements have multiplied". The verdict was also `3xl` with arrows glued to the text — "writing too big, no order".
- **Decision:** one verdict card, figures in `MetricCard` cells under it (the user asked), «Bugun» as one table with state sections and the action IN the row; sections that were separate cards made text float mid-screen, aligned columns were preferred. The first table was rejected precisely for being full of «—». Cells count EXACTLY the types the verdict counts (earlier "6 have defects" showed only absent + late, 3 + 2).
- **Rejected:** diagrams; filter, line and status mark.
- **Consequences:** do not return to the rejected shapes.

## Attendance: month defects are chips
- **Context:** "2 kun kelmadi 1 kun ketishi belgilanmagan 1 kun sababli" was coloured text separated by spaces — where one ends was unclear ("I don't like the design").
- **Decision:** `MonthNoteChips` (soft background + coloured dot); counts that have a column in the monthly table are not repeated (`IN_COLUMNS`).
- **Rejected:** coloured text.
- **Consequences:** the employee dialog and «Mening davomatim» show everything.

## Attendance: a day off is a striped background
- **Context:** a day off looked like future days (muted numeral): "is it a non-working day or did they not come yet?" (the user pointed it out).
- **Decision:** `OFF_CLASS` stripes, a holiday has a blue dot, both in the legend; NOT a full colour (a coloured cell is a verdict, a day off is a schedule); a worked day off draws a normal «keldi» cell. Correcting a day off allows only «keldi» ("Kelmadi" was meaningless and made false absent days in the month).
- **Rejected:** a full colour fill.
- **Consequences:** the separate `workDay` field.

## Attendance: a selected day has two blocks
- **Context:** history inside the day card looked "disordered".
- **Decision:** "how it is now" plus a separate «O'zgarishlar tarixi» timeline (hour, dot, one sentence, no repeats). The employee page used to be a date list ("very bad").
- **Rejected:** history inside the card; a date list.
- **Consequences:** history opens at once on a manually changed day.

## Attendance: the day card's time line has a fixed order
- **Context:** everything was set in one line and wrapped at random when it did not fit ("laid out differently, very ugly").
- **Decision:** label | time left, actions («Xarita», «Surat») right; method · place, reason and the verdict mark below at full width.
- **Rejected:** a separate actions column (squeezes text to two lines).
- **Consequences:** none.

## Attendance: the schedule column has one shape in every row
- **Context:** one row had time+days, another only time, another the words «Korxona jadvali» (a user noted it).
- **Decision:** `weekdaysText` («Du–Sha», broken «Du, Chor, Ju»); company rows muted; a personal row shows «shaxsiy» and only the DIFFERING part dark (`scheduleDiff`); the «Shaxsiy jadval» filter counts the same way.
- **Rejected:** mixed shapes.
- **Consequences:** none.

## Attendance: manual-correction reason is per time; history is append-only
- **Context:** the record had ONE common note, so a second correction erased the first reason (a user found it); and when the owner corrected a time, the employee's own marked time vanished without a trace (found too). Arrival and departure are two events ("forgot in the morning", "phone off in the evening").
- **Decision:** reasons in `check_in_meta.note` / `check_out_meta.note` with who and when; `attendance_events` records who, what, before/after, reason and photo for EVERY changing path, with no FK to the record.
- **Rejected:** one note on the record; history stored on the record.
- **Consequences:** a new write path must call `logEvent`; the guard checks the event count and immutability.
