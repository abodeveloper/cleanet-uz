# Trace G — money, cash model, attendance

Applies to: `docs/agents/money/**`, `docs/agents/attendance/**`, `docs/decisions/0009-money-attendance.md`
Last verified: 2026-11-30

Every unit of `G-money-attendance.md` exactly once. Target paths are under `docs/agents/` unless stated; ADR = `docs/decisions/0009-money-attendance.md`.

| Unit ID | Source line | Target |
|---|---|---|
| M01 | M:5-11 | money/places.md; ADR «A cash place is a place, not a person» |
| M02 | M:12-27 | money/places.md; ADR «A cash place is a place, not a person» + «Cash model: rule 0…» (`keepWithMe`) |
| M03 | M:28-34 | money/places.md; ADR «Owner cash is per person» |
| M04 | M:35-37 | dropped REDUNDANT (G-R1); kept in money/places.md «Permissions» (+ owner-only notification line) |
| M05 | M:38-42 | money/places.md |
| M06 | M:43-45 | money/day-close.md (G-S1: bullet deleted, only the «ignored» DTO note kept) |
| M07 | M:46-49 | money/places.md |
| M08 | M:50-51 | ADR «Owner cash is per person» (migration history) |
| M09 | M:52-61 | money/places.md; ADR «Bank and Click are opened on demand» |
| M10 | M:62-78 | money/day-close.md; ADR «Close and handover are separate actions» |
| M11 | M:79-85 | money/day-close.md; ADR «Days form a chain» |
| M12 | M:86-88 | money/day-close.md; ADR «Close and handover are separate actions» |
| M13 | M:89-93 | money/owner-and-screens.md («Kassalar» page) |
| M14 | M:94-109 | money/day-close.md; ADR «Staff-held money is shown apart» |
| M15 | M:110-118 | money/owner-and-screens.md |
| M16 | M:119-129 | money/day-close.md; ADR «Owner cash is not closed daily» |
| M17 | M:130-136,152-155 | ADR «Money screens state the verdict in words…» (G-R6: «KO'RIB tekshir» sentence dropped, AGENTS.md owns it); rule in money/owner-and-screens.md |
| M18 | M:137-144 | money/owner-and-screens.md |
| M19 | M:145-148 | money/owner-and-screens.md; ADR «Money screens state the verdict in words…» |
| M20 | M:149-150 | money/owner-and-screens.md |
| M21 | M:151-153 | money/owner-and-screens.md |
| M22 | M:157-165 | money/owner-and-screens.md; ADR «Money screens state the verdict in words…» |
| M23 | M:166-168 | money/day-close.md; ADR «Shortage is a job, not a state» |
| M24 | M:169-170 | money/day-close.md |
| M25 | M:171-173 | money/day-close.md |
| M26 | M:174-189 | money/owner-and-screens.md; ADR ««Yopilgan kunlar» is its own page» |
| M27 | M:190-191 | money/day-close.md |
| M28 | M:192-199 | money/day-close.md |
| M29 | M:200-202 | dropped REDUNDANT (G-R2); a one-line menu note kept in money/owner-and-screens.md |
| M30 | M:203-208 | money/cash-model.md (rule 1 «PASS the actor»); money/places.md («Rebuild…» edit/reverse) |
| M31 | M:209-214 | money/places.md («Transfer — TWO-WAY») |
| M32 | M:215-219 | dropped REDUNDANT (G-R3 pointer duplicate) |
| M33 | M:220-231 | dropped REDUNDANT (G-R3); identifiers moved to money/cash-model.md (Rule 0) |
| M34 | M:232 | dropped REDUNDANT (G-R3); money/cash-model.md rule 1 |
| M35 | M:233-241 | dropped REDUNDANT (G-R3); identifiers moved to money/cash-model.md rule 2 |
| M36 | M:242-245 | dropped REDUNDANT (G-R3); identifiers moved to money/cash-model.md rule 3 |
| M37 | M:246-258 | dropped REDUNDANT (G-R3); identifiers moved to money/cash-model.md rule 4 |
| M38 | M:259-260 | dropped REDUNDANT (G-R3); money/cash-model.md rule 5 |
| M39 | M:261-288 | dropped REDUNDANT (G-R3); identifiers moved to money/cash-model.md rule 6 |
| M40 | M:289-297 | money/places.md («Other safeguards»); `ownerMoveHint` tail → money/cash-model.md «Existing companies» |
| M41 | M:298-305 | money/places.md («Permissions») |
| M42 | M:306-318 | money/day-close.md («Close is PER CASH PLACE») |
| M43 | M:319-330 | money/places.md («Opening balance»); ADR «Opening balance is a one-time setup» |
| M44 | M:331-339 | money/owner-and-screens.md; ADR «Opening balance is a one-time setup» |
| M45 | M:340-350 | money/owner-and-screens.md («Kassalar» page); ADR «Kassalar shows the total only when all balances are visible» |
| M46 | M:351-362 | money/owner-and-screens.md (G-S2: `CashboxDebts` → `OwnerAccountCard`); ADR «Pul qoldiqlari is merged into Kassalar» |
| M47 | M:363-374 | money/places.md («Rebuild does NOT move…»); ADR «Rebuild does not move the cash place» |
| M48 | M:375-380 | money/owner-and-screens.md |
| M49 | M:381-395 | money/owner-and-screens.md; ADR «The owner takes and puts money outside expenses» |
| M50 | M:396-410 | money/owner-and-screens.md (G-S2); ADR «Rahbar hisobi is a separate page» |
| M51 | M:407-410 | dropped REDUNDANT (G-R5); merged into M50 in money/owner-and-screens.md |
| M52 | M:411-423 | money/owner-and-screens.md; ADR «Money pages use the quiet MoneyHero» |
| M53 | M:424-444 | money/owner-and-screens.md; ADR «Place history is drawn like a bank app» |
| M54 | M:445-448 | money/places.md («Opening balance») |
| M55 | M:449-459 | money/owner-and-screens.md; ADR «Olish mumkin comes from free money» |
| M56 | M:460-464 | money/owner-and-screens.md |
| M57 | M:465-478 | money/owner-and-screens.md; ADR «The money guide is organised by situation» |
| M58 | M:479-485 | money/places.md («Other safeguards», topic `cashbox`) |
| M59 | M:486-499 | money/places.md («Cards and where the money came from») |
| M60 | M:500-519 | money/places.md («Card transfer = manual Click + card») |
| M61 | M:520-531 | money/places.md («Click → bank settlement»); ADR «Click settlement is recorded with its commission» |
| M62 | M:533 | money/places.md + Guard specs of all money files |
| K01 | K:1-11 | ADR «Cash model: rule 0…»; money/cash-model.md (status line) |
| K02 | K:15-26 | money/cash-model.md («Rule 0») |
| K03 | K:28-34 | money/cash-model.md («Rule 0») |
| K04 | K:36 | money/cash-model.md («Six rules», G-S3: heading says six) |
| K05 | K:38-41 | money/cash-model.md (rule 1) |
| K06 | K:43-50 | money/cash-model.md (rule 2) |
| K07 | K:52-57 | money/cash-model.md (rule 3) |
| K08 | K:59-67 | money/cash-model.md (rule 4) |
| K09 | K:69-72 | money/cash-model.md (rule 5) |
| K10 | K:74-86 | money/cash-model.md (rule 6) |
| K11 | K:90-117 | money/cash-model.md («Scenario table», all 24 rows) |
| K12 | K:121-143 | docs/legacy/kassa-model-history.md (K:123-139 verbatim, G-S4); ADR «Cash model: rule 0…»; status names (K:141-143) in money/cash-model.md |
| K13 | K:147-161 | money/cash-model.md («Existing companies») |
| K14 | K:165-174 | docs/legacy/kassa-model-history.md (G-S5, verbatim) |
| K15 | K:178-183 | ADR «Cash model: rule 0…» (~~`keepWithMe`~~) |
| A01 | A:5-11 | attendance/rules.md («Basics») |
| A02 | A:13-20 | attendance/rules.md («Basics» table) |
| A03 | A:22-44 | attendance/kiosk-and-screens.md; ADR «Attendance kiosk: pairing code» |
| A04 | A:45-53 | attendance/kiosk-and-screens.md (1-line rule); ADR «Attendance kiosk: no name picking» |
| A05 | A:54-65 | attendance/kiosk-and-screens.md; ADR «Attendance kiosk: the server derives the direction» |
| A06 | A:66-86 | attendance/kiosk-and-screens.md (`kioskStep`); ADR «Attendance kiosk: the server derives the direction» |
| A07 | A:87-93 | attendance/kiosk-and-screens.md (G-S6: `KioskPage` confirm step) |
| A08 | A:90-93 | ADR «Attendance: employee screens carry no retention note» (G-S11); attendance/rules.md (last bullet) |
| A09 | A:94-98 | attendance/rules.md («Basics») |
| A10 | A:99-108 | attendance/rules.md («does NOT block…», G-S12 reworded, G-R9 pointer to payroll); ADR «Attendance: not marking has consequences…» |
| A11 | A:109-122 | attendance/rules.md (signal 1); ADR «Attendance: not marking has consequences…» |
| A12 | A:123-134 | attendance/rules.md (signal 2) |
| A13 | A:135-160 | attendance/rules.md (signal 3, G-S7: nine entry points) |
| A14 | A:161-168 | attendance/rules.md (signal 4, reminder card) |
| A15 | A:169-194 | attendance/rules.md («Location»); ADR «Attendance: location mismatch is rejected by default» |
| A16 | A:195-214 | attendance/kiosk-and-screens.md («Where it was marked is visible») |
| A17 | A:215-239 | attendance/rules.md («Location is checked for EVERY position»); ADR «Attendance: location exemption from a setting, not code» |
| A18 | A:240-250 | attendance/rules.md («Check-out, lateness, days»); ADR «Attendance: the 60-second check-out guard was removed» |
| A19 | A:251-257 | attendance/rules.md (early leave) |
| A20 | A:258-259 | attendance/rules.md |
| A21 | A:260-261 | attendance/rules.md |
| A22 | A:262-264 | attendance/rules.md |
| A23 | A:265-266 | attendance/rules.md |
| A24 | A:267-289 | attendance/rules.md («Photos…», G-S8: `GET /attendance/photos/:id`); ADR «Attendance: photo retention is configurable» |
| A25 | A:290-294 | attendance/rules.md («Basics», challenge table) |
| A26 | A:295-300 | attendance/rules.md («Permissions», G-S9: `@ManagerGate(MANAGER_ATTENDANCE)`) |
| A27 | A:301-306 | attendance/kiosk-and-screens.md («workshop is marked ON A MAP»); ADR «Attendance: the workshop is marked on a map» |
| A28 | A:307-311 | dropped REDUNDANT (G-R7); frozen-direction gotcha kept as 1 line in attendance/kiosk-and-screens.md |
| A29 | A:312-322 | attendance/rules.md («Manual correction…»); ADR «Attendance: manual-correction reason is per time…» |
| A30 | A:323-330,335-339 | attendance/rules.md («HISTORY is append-only»); ADR «Attendance: manual-correction reason is per time…» |
| A31 | A:331-334 | attendance/rules.md («A photo belongs to the EVENT», G-S10) |
| A32 | A:340-345 | attendance/rules.md |
| A33 | A:346-350 | dropped REDUNDANT (G-R7); 1 line kept in attendance/rules.md (`check_in_source`, `device`) |
| A34 | A:351-357 | attendance/kiosk-and-screens.md («Pages») |
| A35 | A:358-375 | attendance/kiosk-and-screens.md; ADR «Attendance: settings are topic cards» |
| A36 | A:376-386 | attendance/kiosk-and-screens.md; ADR «Attendance: staff table figures are clickable chips» |
| A37 | A:387-393 | attendance/kiosk-and-screens.md; ADR «Attendance: the tab is Oy bo'yicha, not Tabel» |
| A38 | A:394-402 | attendance/kiosk-and-screens.md; ADR «Attendance: Bugun and Oy bo'yicha are a verdict and words…» |
| A39 | A:403-407 | attendance/kiosk-and-screens.md (verdict card) |
| A40 | A:408-417 | attendance/kiosk-and-screens.md (`MetricCard`) |
| A41 | A:418-427 | attendance/kiosk-and-screens.md («Bugun») |
| A42 | A:428-439 | attendance/kiosk-and-screens.md (departure-only dialog) |
| A43 | A:440-446 | attendance/kiosk-and-screens.md; ADR «Attendance: month defects are chips» |
| A44 | A:447-453 | attendance/kiosk-and-screens.md (`PersonDayDialog`) |
| A45 | A:454-461 | attendance/kiosk-and-screens.md (monthly) |
| A46 | A:462-470 | attendance/rules.md («A day off can be corrected, but only to keldi») |
| A47 | A:471-476 | attendance/kiosk-and-screens.md; ADR «Attendance: a day off is a striped background» |
| A48 | A:477-481 | attendance/kiosk-and-screens.md |
| A49 | A:482-488 | attendance/kiosk-and-screens.md; ADR «Attendance: a selected day has two blocks» |
| A50 | A:489-495 | attendance/kiosk-and-screens.md; ADR «Attendance: the day card's time line has a fixed order» |
| A51 | A:496-497 | dropped REDUNDANT (G-R7); the card's one-line summary kept in attendance/kiosk-and-screens.md |
| A52 | A:498-499 | dropped REDUNDANT (G-R7; generic `PersonCell` convention) |
| A53 | A:500-504 | dropped REDUNDANT (G-R7; duplicate of A22); «sanoq ertadan» sentence in attendance/kiosk-and-screens.md |
| A54 | A:506-526 | attendance/kiosk-and-screens.md («Notifications») |
| A55 | A:527-529 | dropped REDUNDANT (G-R8; owned by docs/agents notifications); 1-line pointer kept in attendance/kiosk-and-screens.md |
| A56 | A:530-536 | attendance/kiosk-and-screens.md («Notifications», `data.people`) |
| A57 | A:537-546 | attendance/rules.md (`recordRejectedAttempt`) |
| A58 | A:547-550 | attendance/kiosk-and-screens.md (`me/day-history`) |
| A59 | A:551-557 | attendance/rules.md (holidays) |
| A60 | A:558-565 | attendance/kiosk-and-screens.md (subscription) |
| A61 | A:566-573 | attendance/kiosk-and-screens.md; ADR «Attendance: the schedule column has one shape in every row» |
| A62 | A:574-585 | attendance/kiosk-and-screens.md (staff page tab) |
| A63 | A:586-589 | attendance/kiosk-and-screens.md («Not done yet») |
| A64 | A:591-592 | Guard specs headers of attendance/rules.md and attendance/kiosk-and-screens.md |
