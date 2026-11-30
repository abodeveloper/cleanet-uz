# Audit A — docs/agents/payroll.md (1 824 qator)

Method: all 427 backticked identifiers + 59 spec filenames + 25 migrations cited in the doc were grepped (code ground truth). All specs and migrations exist; 6 identifiers missing (see STALE). Target dir prefix for all "Target" cells: `docs/agents/payroll/` unless noted. Bucket abbreviations are spelled out in full.

Target keys: **overview**, **work-pay**, **account-statement**, **account-screens**, **employment-wage**, **rate-changes**, **incentives**, **sealing-adjustments**, **payout-payday**, **rewash**, **legacy** (= `docs/legacy/payroll-monthly-advance.md`), **ADR-Pn** (see ADR section), **drop**.

## Audit

| # | Source (file:line) | Unit (short Uzbek title) | Bucket | Evidence (path:line or UNVERIFIED) | Target file | Notes |
|---|---|---|---|---|---|---|
| 1 | payroll.md:1-4 | Sarlavha + ko'chirma izohi | REDUNDANT | header = AGENTS.md:113 jadval qatori | drop | file self-describes |
| 2 | :6-9 | «Ish haqi (payroll)» ko'rsatma: o'z-o'ziga havola | REDUNDANT | AGENTS.md:113 ("payroll.md — modules/payroll…") | drop | file refers to itself |
| 3 | :10-18 | Har doim amal qiladigan 4 invariant | ACTIVE_INVARIANT | payroll-math.ts:99 `computeAccountBalance`; date-range.util.ts:51 `businessDayEdge`; payroll-adjustment.entity.ts:152 `cancelled_at` | overview | bullet 3 (single gate) duplicates AGENTS.md:89-90 — keep ONE copy in overview, AGENTS line stays as index |
| 4 | :20-25 | Bosh sahifada «Sof foyda» YO'Q | ACTIVE_INVARIANT +why | frontend/src/modules/payroll/pay-period.spec.ts:68-79 (`not.toContain('netProfit')`) | overview | cited guard path `modules/payroll/pay-period.spec.ts` is frontend-only (no backend file); fix path. Money.md:152,415 mention TodayCashCard separately (no overlap of the rule) |
| 5 | :27 | H2 «Ish haqi davri — kun chegarasi» | ACTIVE_REFERENCE | — | overview | heading |
| 6 | :29-33 | Chegara — biznes kuni, `businessDayEdge` | ACTIVE_INVARIANT | date-range.util.ts:51; common/utils/business-day-edge.spec.ts | overview | |
| 7 | :35-44 | Mijoz kalendar kunini yuboradi | ACTIVE_INVARIANT +why | frontend/src/modules/payroll/period-boundary.spec.ts exists; backend business-day-edge.spec.ts | overview | "Ilgari … 05:00" paragraph -> ADR-P1 |
| 8 | :46-50 | Davr sanasi aniq (Bugun/Ertaga emas) | ACTIVE_INVARIANT | frontend/src/lib/format-date.absolute.spec.ts; `formatDateAbsolute` in AttendanceMonthCalendar.tsx:103 | account-screens | |
| 9 | :52 | H3 «Yopilgandan KEYIN tushgan haq yo'qolmaydi» | ACTIVE_REFERENCE | — | work-pay | heading (title is misleading — it is "which day each pay type is recorded") |
| 10 | :54-61 | Sex ishi — ish tugagan kuni (`work_log.completedAt`) | ACTIVE_INVARIANT +why | payroll.service.ts:2941 `log.completedAt` filters; migration 1792220000000-WorkPayOnWorkDone; backend work-pay-on-work-done.spec.ts (not cited in doc) | work-pay | add the uncited spec as guard |
| 11 | :63-73 | Qayta yuvish: summa avtomatik qaytariladi | ACTIVE_INVARIANT | order-support.service.ts:303 `reverseWorkPayForReturn`; order-delivery.service.ts:688 `markWorkCompletionsReturned`; entity order-item-work-log.entity.ts:175 | work-pay | related to rewash.md (jarima) — keep here, cross-link |
| 12 | :75-78 | Haydovchi % va operator komissiyasi — buyurtma yakunlanganda | ACTIVE_INVARIANT +why | payroll.service.ts:6402 `addDriverTripFees`; `ord.completedAt` UNVERIFIED line | work-pay | "soxta buyurtma" rationale -> ADR-P3 |
| 13 | :80-97 | Haydovchi SAFAR summasi (safar kuni, muzlatiladi) | ACTIVE_INVARIANT | order.entity.ts:525-528 `pickup/delivery_fee_payroll_id`; order-intake.service.ts:1688 `freezeOrderPickupPercent`; backend driver-trip-fee.spec.ts (uncited) | work-pay | add uncited guard |
| 14 | :99-108 | Yopish preview: pastki chegara YO'Q (`paidAt IS NULL`) | ACTIVE_INVARIANT | payroll.service.ts:5340-5404 `includePaid`, :5473 | work-pay | |
| 15 | :110-113 | Yakunlanmagan buyurtma ogohlantirishi | ACTIVE_INVARIANT | payroll.service.ts:7918 `getPendingCompletionStats` | work-pay | |
| 16 | :115-121 | Kunlik asosiy haq — kun bo'yicha, bir marta | ACTIVE_INVARIANT | payroll.service.ts:5000 `isBusinessDayCovered`, :5468 `markDay`; role-pay.ts:45 | work-pay | "davr kun OXIRIDA yopiladi" consequence valid; sealing is now automatic |
| 17 | :123 | H3 «Xodim hisobi JONLI» | ACTIVE_REFERENCE | — | account-statement | heading |
| 18 | :125-130 | Qoldiq = accrued + pending + cho'ntak − berilgan | ACTIVE_INVARIANT | payroll-math.ts:99; live-balance.spec.ts | account-statement | formula duplicates item 3 line 1 — keep full version here, one-liner in overview |
| 19 | :132-140 | `pending` — formulaning to'la a'zosi | ACTIVE_INVARIANT +why | payroll.service.ts:1675 `pendingByWorker`; payroll-math.ts:99 | account-statement | "minus bugun, plyus oy oxirida" history -> ADR-P1 |
| 20 | :142-145 | Yopish qoldiqni o'zgartirmaydi | ACTIVE_INVARIANT | live-balance.spec.ts; payroll-close-scheduler.spec.ts | account-statement | |
| 21 | :147-155 | `resolveOpenPeriod` oynasi (o'tgan oy boshidan) | ACTIVE_INVARIANT | payroll.service.ts:1626-1663 (previousMonthStartKey) | account-statement | duplicates item 99 (MIN of groups) — merge: keep as one unit |
| 22 | :157-162 | Ro'yxat va tafsilot bir oynadan | ACTIVE_INVARIANT | payroll.service.ts:1675 `pendingByWorker`, :2015 | account-statement | guard live-balance.spec.ts |
| 23 | :164-186 | Ekran: OYLIK KO'CHIRMA, besh so'z | DECISION_WHY | payroll-adjustment/statement: account-statement.ts:137 `buildAccountStatement`; frontend account-statement.ts | account-screens | rule part ("faqat 5 so'z: Ish/Mukofot/Jarima/Xarajat qaytariladi/Berildi", naqd mukofot `paidOut` bitta qator) stays; "Ilgari uch xil ko'rinish…" -> ADR-P2 |
| 24 | :188-193 | Yagona manba: account-statement.ts, endpointlar | ACTIVE_REFERENCE | payroll.controller.ts:417 `me/statement`, :455 `accounts/:workerId/statement` | account-statement | |
| 25 | :195-207 | INVARIANT: oy boshi + qatorlar = oy oxiri | ACTIVE_INVARIANT | account-statement.ts:381 `reconcileEvents`; payroll.service.ts:2520 `loadAccountCore`; spec account-statement.spec.ts | account-statement | |
| 26 | :209-215 | «Nimadan daromad» — buyurtma + ish turi (`orderRefs.lines`) | ACTIVE_REFERENCE | payroll.service.ts:236 `orderRefs`; frontend account-statement.ts:235 `groupWorkLines` | account-screens | |
| 27 | :217-221 | «Ish haqi» qatori yig'ilgan (`openWorkDays`) | STALE_OR_CONTRADICTS_CODE | `openWorkDays` — 0 hits in repo; real: `openRows`/`WorkOrderCards` AccountStatementView.tsx:198,1218 | account-screens | rename identifier or drop |
| 28 | :223-232 | Kunlik maosh va ish haqi — IKKI qator | ACTIVE_REFERENCE | AccountStatementView.tsx (totals.salary/earned) UNVERIFIED line | account-screens | rationale -> ADR-P2 |
| 29 | :234-241 | Oylik maosh kunlarga bo'linadi, bitta blok | ACTIVE_REFERENCE | frontend account-statement.ts `salaryBlocks` (AccountStatementView.tsx:77) | account-screens | applies to legacy `monthly`/`daily_fixed` blocks; `fixedDailyBlocks` covers new world; condense |
| 30 | :243-250 | «Yakunlanishi kutilmoqda» — faqat haydovchi/operator | ACTIVE_INVARIANT | payroll.service.ts:3149 `pendingWorkOf` | account-statement | |
| 31 | :252-260 | Hisob sahifasi: qoldiq + IKKI TAB | ACTIVE_REFERENCE | AccountStatementView.tsx:139 `ACCOUNT_TABS = ['statement','terms']` | account-screens | "ko'chirma so'zi ekranda yo'q" rule keep |
| 32 | :262-277 | Tafsilot sahifaning o'zida, oyna YO'Q | ACTIVE_INVARIANT | WorkOrderCards.tsx:18; `WorkPayDialog` 0 hits; guard pay-terms.spec.ts | account-screens | duplicates general UI rule in AGENTS/conventions? (not found there) — keep once |
| 33 | :279-285 | Hisob tarixi har qatori yig'iladi | ACTIVE_REFERENCE | AccountStatementView.tsx:363 `rowText`, :1306 `DETAIL_ICON` | account-screens | |
| 34 | :287-298 | Mukofot/jarima qatori — manbasi bilan | ACTIVE_REFERENCE | payroll.service.ts:483 `adjustmentDetails`; AdjustmentRowPanel.tsx; adjustment-row-detail.spec.ts | account-screens | |
| 35 | :300-303 | Tarif izohi haqiqiy shartni aytadi | ACTIVE_REFERENCE | CompensationPlanCard `roleHintKey` UNVERIFIED | account-screens | tiny; condense |
| 36 | :305-316 | «Tarif» — hisob sahifasida qoldiqdan keyin | ACTIVE_REFERENCE | AccountPlanCard.tsx:20; `payoutLine` AccountPlanCard.tsx:7; pay-terms.ts:14 | account-screens | |
| 37 | :318-321 | Tab nomi «Tarif», «Maosh sharti» emas | DECISION_WHY | — | ADR-P2 | naming only |
| 38 | :323-330 | Hisob tepasi — qoldiq + IKKI QATOR (`HeroFact`) | ACTIVE_REFERENCE | AccountStatementView.tsx:645 `HeroFact` | account-screens | "ilgari ikki karta" -> ADR-P2 |
| 39 | :332-337 | Katta raqam = hozirgi qoldiq; oy raqamlari faqat oy | ACTIVE_INVARIANT +why | AccountStatementView.tsx:867 `MonthTile` | account-screens | |
| 40 | :339-350 | Eski oklad (`monthly`) — meros kod, forecast | STALE_OR_CONTRADICTS_CODE | payroll.service.ts:3371 `payoutWithForecast` exists but only monthly legacy; WageType.MONTHLY "faqat tarix" compensation-plan.entity.ts:18-20 | legacy | live plans converted by migration 1792240000000; not an active path |
| 41 | :352-376 | Davr — TO'LOV DAVRI (haftalik, dushanba–yakshanba) | ACTIVE_INVARIANT +why | payout-rhythm.util.ts:291 `weeklyPeriodContaining`; payroll.service.ts:1838 `resolveViewPeriod`; guards payout-period.spec.ts, fixed-daily-blocks.spec.ts | account-statement | "Ilgari … shanba–juma" -> ADR-P11 |
| 42 | :378-388 | «Mening statistikam» ham shu davrda | ACTIVE_INVARIANT | payroll.controller.ts:361 `me/pay-period`; hooks.ts:317 `useMyPayPeriod` | account-statement | |
| 43 | :390-409 | Ro'yxat va xodim sahifasi — bitta davr qoidasi | ACTIVE_INVARIANT | payroll.service.ts:1700 `periodSummaries`; account-statement.ts:247 `summarizePeriod`, :278 `summarizeMonths`; guards account-statement.spec.ts, period-summary.spec.ts | account-statement | |
| 44 | :411-417 | Oy bo'limi — kartochkalar (`MonthTile`) | ACTIVE_REFERENCE | AccountStatementView.tsx:867 | account-screens | |
| 45 | :419-422 | Qator amallari — ochilgan qator ichida | ACTIVE_REFERENCE | AccountStatementView.tsx:1149 `RowTrail` | account-screens | |
| 46 | :424-426 | Telefonda: summa va ⌄ sarlavha qatorida | REDUNDANT | mobile paused (AGENTS.md:~22, 2026-11-01); mobile/app/my-account.tsx exists | drop | mobile-only layout detail |
| 47 | :428-434 | Kunlik tafsilot oynasi yo'q; kvitansiyada tiyin yo'q; `workDays` | ACTIVE_INVARIANT | payroll-math.ts:66 `prorateMonthlyBase` | account-screens | "tiyin" rule only legacy monthly |
| 48 | :436-440 | Guardlar ro'yxati (statement) | ACTIVE_REFERENCE | account-statement.spec.ts (backend+frontend) | account-statement | merge into "Guard specs:" header |
| 49 | :442 | H3 «ISH DAVRI» | ACTIVE_REFERENCE | — | employment-wage | heading |
| 50 | :444-449 | Asosiy maosh ish davrlari ichidagi kunlar uchun | ACTIVE_INVARIANT | modules/payroll/employment.ts (`isEmployedOn`); entity employment-period.entity.ts:9 | employment-wage | |
| 51 | :451-460 | Nega bir nechta davr | DECISION_WHY | migration 1792150000000-EmploymentPeriods | ADR-P10 | |
| 52 | :462-478 | Bloklash ≠ bo'shatish; amallar (yaratish/bo'shatish/qayta olish/tuzatish) | ACTIVE_INVARIANT | users.controller.ts:73 `:id/employment`; employment.ts:61 `validateSpans`, :101 `firstChangedDay` | employment-wage | |
| 53 | :480-482 | Davri yo'q xodim — xotirada ochiq davr | ACTIVE_INVARIANT | payroll.service.ts:2068 `spansOf` | employment-wage | |
| 54 | :484-485 | O'zgaruvchi haq davrga bo'ysunmaydi | ACTIVE_INVARIANT +why | UNVERIFIED (behavioral; employment-period.spec.ts guard) | employment-wage | |
| 55 | :487-496 | Ekranda: EmploymentCard, mobil EmploymentSection, guardlar | ACTIVE_REFERENCE | EmploymentCard.tsx:47; mobile/app/users/[id].tsx:48; spec users/employment.spec.ts | employment-wage | |
| 56 | :498-528 | Ish haqi o'zgarishining YAGONA eshigi | ACTIVE_INVARIANT +why | payroll.service.ts:4667 `updateCompensationPlan`; users.service.ts:757 `syncPlanBase` (create only :521); users.module.ts:21-23 PayrollModule import; user.dto.ts:77 no `monthlySalary`; guard pay-change-entry-point.spec.ts | employment-wage | "Ilgari yana ikkita yo'l…" -> ADR-P8; also in AGENTS.md:89 (index) |
| 57 | :530-535 | `settleUnpaidWorkPay` paytni qaytaradi | ACTIVE_INVARIANT | payroll.service.ts:4469 | employment-wage | |
| 58 | :537-545 | H3 «Tarif o'zgarishi EKRANDA» muqaddima | DECISION_WHY | — | ADR-P8 | "foydalanuvchi … deb ko'rsatgan" |
| 59 | :547-555 | Yagona manba base-rate-history.ts, bitta blok | ACTIVE_REFERENCE | frontend base-rate-history.ts:100,141; BaseRateHistoryBlock.tsx:6 | employment-wage | |
| 60 | :557-573 | Summa ostida sana, yig'ilgan tarix, kelajak banner, `/me/base-rates`, `1970-01-01` | ACTIVE_INVARIANT | payroll.controller.ts:307 `me/base-rates`; base-rate-history.spec.ts | employment-wage | `1970-01-01` repeated at :1307 (item 111) — keep one |
| 61 | :575-594 | Asosiy maosh — hammada kunlik stavka (WageType jadvallari) | ACTIVE_INVARIANT | compensation-plan.entity.ts:18-28 (MONTHLY/DAILY/NONE/DAILY_FIXED); role-pay.spec.ts:20-27 | employment-wage | opening quote -> ADR-P4 |
| 62 | :596-609 | Rahbarga ish haqi hisoblanmaydi | ACTIVE_INVARIANT +why | role-pay.ts:114 `isPayrollStaff`; payroll.service.ts:1190 `assertPayrollRecipient` msg; migration 1793150000000-RemoveOwnerPayroll | employment-wage | overlaps money.md:381-396 (rahbar pul olishi) — only cross-link |
| 63 | :611-614 | Menejer sexda ishlamaydi | ACTIVE_INVARIANT | `workshop-labor.util.ts` UNVERIFIED path (git grep not run on file) | employment-wage | also affects workshop-flow; check overlap |
| 64 | :616-623 | Ofisda «ishlagan kun» = tizimda amal | ACTIVE_INVARIANT | payroll.service.ts:572 `OFFICE_ACTIVITY_ROLES` | employment-wage | |
| 65 | :624-625 | Oy uzunligi: stavka × kalendar kun (±3%) | ACTIVE_INVARIANT | role-pay.ts:33 `CALENDAR_DAYS_PER_MONTH = 30` | employment-wage | |
| 66 | :626-627 | Kelmagan kun («har kuni») — jarima; davomat pulni kesmaydi | ACTIVE_INVARIANT | UNVERIFIED (behavioral); duplicates attendance.md:~125 ("Davomat ishni to'smaydi va pulni kesmaydi") | employment-wage | partial overlap with attendance.md — keep one-liner + link |
| 67 | :628-636 | Ofisda davomat — yagona manba | ACTIVE_INVARIANT | attendance-rules.ts:66 `attendancePaysOfficeFrom` | employment-wage | overlaps attendance.md:~128-140 ("Belgilamaslik OQIBATSIZ…"). Payroll side only |
| 68 | :637-652 | Sex/maydonda davomat faqat QO'SHADI | ACTIVE_INVARIANT | role-pay.ts:45; payroll.service.ts:5468; daily-work-days.spec.ts | employment-wage | overlap with attendance.md `paysWorkDay` — payroll copy stays, attendance links |
| 69 | :653-656 | Avans YO'Q (oklad yo'q) | ACTIVE_INVARIANT | payroll.service.ts:1195-1221 (avans faqat MONTHLY) | employment-wage | |
| 70 | :657-659 | Qaror SERVERDA — `applyPlanDto` rad etadi | ACTIVE_INVARIANT | payroll.service.ts:4567 | employment-wage | AGENTS.md "Qaror SERVERDA" generic; payroll-specific stays |
| 71 | :660-661 | Lavozim o'zgarsa `convertBaseWage` | ACTIVE_INVARIANT | role-pay.ts:161 | employment-wage | |
| 72 | :663-671 | Migratsiyalar DailyFixedWageType / DailyRateForAll + lokal enum eslatma | ACTIVE_REFERENCE | migrations 1792230000000, 1792240000000 exist; local-enum tip duplicates AGENTS.md:~96 ("DB_SYNCHRONIZE… enum migratsiya") | employment-wage | keep only the `ALTER TYPE … 'daily_fixed'` one-liner |
| 73 | :673-687 | Sex ishi — FAQAT birlik tarifi, «Narx ulushi» yo'q | ACTIVE_INVARIANT +why | migration 1792200000000-DropPercentPayModel; guard no-percent-pay-model.spec.ts | employment-wage | rationale (chegirma jazolaydi) -> ADR-P5 |
| 74 | :689-696 | Haydovchi/operator foizi tegilmagan; legacy `percent` o'qiladi | ACTIVE_INVARIANT | payroll.service.ts:4932 `tariffMeasureAndEarn` (legacy shox comment); orders `snapshotWorkCompletionRates` order-support.service.ts:227 | employment-wage | |
| 75 | :701-707 | H3 «Ish TARIFI o'zgarishi» muqaddima | DECISION_WHY | — | ADR-P8 | "ertalabki gilam 1500, kechqurungisi 1700" story |
| 76 | :709-713 | Yagona eshik: `pay-rate-change.service.ts` (3 kirish) | ACTIVE_INVARIANT | payroll.controller.ts:99-126; AGENTS.md:89-90 | rate-changes | |
| 77 | :715-722 | Qachondan: `now|tomorrow|date`, ertadan; scheduler | ACTIVE_INVARIANT | rate-change-rules.ts:22-23; pay-rate-change.scheduler.ts:20 EVERY_MINUTE; entity pay-rate-change.entity.ts:16 | rate-changes | |
| 78 | :723-728 | Kimga: workRateEntries/diffWorkRates | ACTIVE_INVARIANT | payroll.service.ts:4183 `workRateEntries`, :4179 | rate-changes | |
| 79 | :729-741 | Pasaytirish «hozirdan» emas; `correctable` | ACTIVE_INVARIANT | pay-rate-change.service.ts:50 `hasReduction`, :727 `isCorrection`; controller :158 `rate-changes/correctable`; spec rate-effective-correction.spec.ts | rate-changes | |
| 80 | :742-754 | Rejalashtirilgan hisobga olinadi (`submitChange`, supersede) | ACTIVE_INVARIANT | pay-rate-change.service.ts:682, :827 `supersede`; rate-change-flow.spec.ts | rate-changes | |
| 81 | :755-761 | Hamma manba BIRGA `recomputeAll` | ACTIVE_INVARIANT | pay-rate-change.service.ts:873 `recomputeAll`, :1254 `netDiffs` | rate-changes | |
| 82 | :762-765 | Faqat o'zgargan maydon rejaga tushadi | ACTIVE_INVARIANT | UNVERIFIED (behavioral; rate-change.spec.ts) | rate-changes | |
| 83 | :766-769 | Xabar `pay_rate_changed/cancelled`, `pay_base_changed` | ACTIVE_REFERENCE | notifications messages (UNVERIFIED line) | rate-changes | notification coverage guards in notifications.md |
| 84 | :771-782 | Ekranda: RateEffectivePicker, PendingRateChanges, migratsiya, guardlar | ACTIVE_REFERENCE | RateEffectivePicker.tsx, PendingRateChanges.tsx, WorkRateHistoryBlock.tsx exist; migration 1792140000000 | rate-changes | `useInDialog()` styling detail -> drop |
| 85 | :784-796 | RAG'BAT: to'rt o'lchov (metric/scope/period/reward_kind) | ACTIVE_INVARIANT | incentive.entity IncentiveRewardKind incentive-rule.entity.ts:34,68; incentive-catalog.ts | incentives | |
| 86 | :798-802 | Bir o'rinda BITTA arxivlanmagan qoida | ACTIVE_INVARIANT | incentive-catalog.ts:54 `incentiveSlotKey`; incentives.service.ts:205 `assertSlotFree` | incentives | |
| 87 | :804-808 | Davr bir butun — `snapPeriodStart` | ACTIVE_INVARIANT | incentive-math.ts:443 | incentives | |
| 88 | :810-812 | Haydovchi hajmi — safar (olib kelish/yetkazish) | ACTIVE_INVARIANT | UNVERIFIED line (`contributions`); also :1013 repeats (item 118) | incentives | merge with item 118 |
| 89 | :814-823 | Ekranda birlik va davr PARAMETR; guard | ACTIVE_REFERENCE | migrations 1792250000000, 1792260000000; incentive-dimensions.spec.ts | incentives | |
| 90 | :824-828 | Yuqoriroq pog'ona kamroq bermaydi | ACTIVE_INVARIANT +why | incentive-math.ts:45 `tierOrderIssue`; incentives.service.ts:202 `cleanTiers` | incentives | |
| 91 | :830-834 | Hisoblash usuli formada TANLANMAYDI (bitta narx) | ACTIVE_INVARIANT | incentives.service.ts:235,274,289,351 force `FLAT` | incentives | merge with item 117 |
| 92 | :836-840 | Misol bloki — oraliqlar (`RulePreview`) | ACTIVE_REFERENCE | IncentiveRuleDialog.tsx:461 | incentives | |
| 93 | :842-850 | Jamoa qat'iy summa — umumiy pul, bo'linadi | ACTIVE_INVARIANT | UNVERIFIED line (`rewardKindKey`, incentive-math) | incentives | |
| 94 | :852-864 | Hafta/oy bo'linmaydi — KEYINGI davrdan | ACTIVE_INVARIANT +why | incentives.service.ts:299 `undoIfRevert`; `IncentivePeriodStartPicker.tsx:23` | incentives | |
| 95 | :866-882 | Arxivlash davr oxirida; arxivdan chiqarish | ACTIVE_INVARIANT +why | incentive-math.ts:455 `archiveEndDay`; incentives.service.ts:257 `assertNotArchived`, :505 `runsOn`; IncentiveRestoreDialog.tsx:27 | incentives | Stripe model reference -> ADR-P6 |
| 96 | :884-910 | Joyi `/incentives`, SOZLAMALAR EMAS | ACTIVE_REFERENCE +why | App.tsx:137 redirect `?tab=incentives`; :625-634 routes; role-access.ts:407 `canManageIncentives` | incentives | "Ilgari … 5 800 px" -> ADR-P6; mobile bullet drop |
| 97 | :912-915 | Demo `db:seed-incentives` | ACTIVE_REFERENCE | backend/package.json:37 | incentives | |
| 98 | :917-923 | «Quyidagi qoidalar jamoa+kunlik misolida» + yagona manba | ACTIVE_REFERENCE | incentives.scheduler.ts:19 EVERY_5_MINUTES | incentives | |
| 99 | :925-933 | Hajm — ish haqi to'lanadigan yuvishlar (qayta yuvish ham sanaladi) | ACTIVE_INVARIANT +why | UNVERIFIED line (incentives.service SQL); incentive-math.spec.ts | incentives | |
| 100 | :934-946 | «Har bir xodim kamida» — qat'iy m², default 30 | ACTIVE_INVARIANT +why | incentive-rule-version.entity.ts:62-68 `min_measure` default 30; migration 1792180000000 | incentives | two-stage-percent history -> ADR-P6 |
| 101 | :947-948 | Qo'shimcha «+200 so'm/m²» (mutlaq emas) | ACTIVE_INVARIANT | UNVERIFIED | incentives | |
| 102 | :949-964 | Hisoblash usuli versiyada SOZLANADI (flat/bracket/excess jadvali) | STALE_OR_CONTRADICTS_CODE | superseded by :830 and :1005; incentives.service.ts:235,274,289,351 always `FLAT`; migration 1792270000000-IncentiveFlatOnly.ts:1-30; enum keeps legacy values incentive-rule-version.entity.ts:8-12 | legacy | keep only "legacy versions still carry bracket/excess; server writes FLAT" one-liner |
| 103 | :965-971 | Pog'ona zinasi `selfLadder`, chiziqda belgilar | ACTIVE_REFERENCE | frontend progress.ts:81 `selfLadder`; IncentiveProgressBar.tsx:4 `progressMarkers` | incentives | |
| 104 | :972-978 | Versiyalar (`incentive_rule_versions`), pasaytirish | ACTIVE_INVARIANT | incentive-math.ts:509 `isVersionReduction`; entity exists | incentives | |
| 105 | :979-982 | Kun natijasi bir marta, muzlatiladi | ACTIVE_INVARIANT | entity incentive_days noyob (rule_id, day_key) UNVERIFIED unique line | incentives | |
| 106 | :983-992 | Pul — o'z KUNIGA mukofot (`incentive_award_id`) | ACTIVE_INVARIANT +why | order-item-work-log.entity.ts:88; incentive-award.entity.ts:14-16; incentive-bonus-pay.spec.ts | incentives | `bonus_unit_rate` still in entity (order-item-work-log.entity.ts:78) but unread — matches doc |
| 107 | :993-998 | Bekor qilish — ikki tomonlama | ACTIVE_INVARIANT | payroll.controller.ts:491 `cancelAdjustment`; adjustment-removal.ts:24 | incentives | |
| 108 | :999-1002 | Xabarlar (`payroll` mavzusi) | ACTIVE_REFERENCE | UNVERIFIED | incentives | notifications.md coverage |
| 109 | :1003-1004 | Progress endpoint | ACTIVE_REFERENCE | UNVERIFIED line | incentives | |
| 110 | :1005-1008 | Hisoblash usuli — FAQAT `flat` | ACTIVE_INVARIANT | migration 1792270000000-IncentiveFlatOnly.ts:1-30 | incentives | merge items 91+110 |
| 111 | :1009-1012 | Shaxsiy maqsad — pog'ona YO'LAGI | ACTIVE_REFERENCE +why | IncentiveMilestoneTrack.tsx:25 | incentives | "izoh yozilmaydi" is a UI copy rule |
| 112 | :1013 | Haydovchi o'lchovi — «safar» | REDUNDANT | duplicate of :810-812 (item 88) | incentives | merge |
| 113 | :1014-1019 | Rahbar bosh sahifasi — XULOSA | ACTIVE_REFERENCE | IncentiveDashboardSummary.tsx:31; guard progress.spec.ts | incentives | |
| 114 | :1021-1033 | Boshlanmagan qoida ≠ kelgusi o'zgarish | ACTIVE_INVARIANT | incentives.service.ts:264 `notStartedVersion`, :301 `writeVersion` | incentives | |
| 115 | :1035-1042 | Qoida oynasi: jonli gap, `INCENTIVE_EFFECTIVE_COPY_NEW/_EDIT` | ACTIVE_REFERENCE | incentive-copy.ts:5,16,25 | incentives | |
| 116 | :1044-1049 | Nazorat izi + migratsiya + guardlar | ACTIVE_REFERENCE | migration 1792160000000; specs exist | incentives | |
| 117 | :1051-1067 | Maosh TURI o'zgarganda sana qisilmaydi | ACTIVE_INVARIANT +why | payroll-math.ts:242 `normalizeBaseEffectiveFrom`; `askMonth` 0 hits | employment-wage | `askMonth` identifier STALE (see STALE list); rule stays |
| 118 | :1069-1087 | «Qachondan» — har doim bitta savol, bitta joyda | ACTIVE_INVARIANT | CompensationPlanDialog.tsx:662 `anyDirty`, :676 `unifiedDay`, :689 `structureChanging`, :692 `baseRateMissing`; month-select.spec.ts:70 | employment-wage | |
| 119 | :1089-1097 | Kartadagi shart — BUGUNGI holat (`getCompensationPlan`) | ACTIVE_INVARIANT | payroll.service.ts:3931 | employment-wage | |
| 120 | :1099-1111 | Xodimda bir vaqtda BITTA kelgusi shart | ACTIVE_INVARIANT +why | `UpcomingPlanChange.tsx`; pay-rate-change.service updateCompensationPlan BadRequest UNVERIFIED line | employment-wage | |
| 121 | :1113-1126 | Kelajakdagi shart — bitta bekor qilish | ACTIVE_INVARIANT | payroll.service.ts:3891 `cancelUpcomingBaseRate`; controller :187 `DELETE plans/:workerId/upcoming/:day` | employment-wage | |
| 122 | :1128-1140 | H3 Oylar AVTOMATIK muhrlanadi — qo'lda yopish yo'q | ACTIVE_INVARIANT +why | payroll-close-scheduler.spec.ts:99,161; `/payroll/finalize` 0 hits; migration 1792070000000 | sealing-adjustments | "PAYROLL_CLOSE" intentionally absent (ok). rationale -> ADR-P1 |
| 123 | :1142-1145 | `PayrollCloseScheduler` har soat | ACTIVE_INVARIANT | payroll-close.scheduler.ts:66 `EVERY_HOUR`; messages `payroll_closed_auto` notification-messages.ts:313 | sealing-adjustments | |
| 124 | :1147-1166 | Haftalik jadvalda to'lov davri bo'yicha guruhsiz | ACTIVE_INVARIANT +why | payroll-close.scheduler.ts:318 `weeksToSeal`; payroll.service.ts:8249 `firstMonthPart`; weekly-seal.spec.ts | sealing-adjustments | |
| 125 | :1168-1178 | Har guruh o'z tarixi bo'yicha muhrlanadi | ACTIVE_INVARIANT | payroll.service.ts:1608 `lastSealedDayKey`; scheduler :139 key `payrollSeal:${payGroup}:${monthKey}:${todayKey}` | sealing-adjustments | |
| 126 | :1180-1186 | Ochiq oyna ENG ORQADA qolgan guruh bo'yicha (MIN) | ACTIVE_INVARIANT | payroll.service.ts:1639-1646 (`reduce` min) | account-statement | duplicate of item 21 — merge into ONE unit |
| 127 | :1188-1197 | Qolgan tafsilotlar (partial, 12 oy, claim kaliti `payrollSeal:<oy>:<kun>`) | STALE_OR_CONTRADICTS_CODE | claim key now `payrollSeal:${payGroup}:${monthKey}:${todayKey}` (payroll-close.scheduler.ts:139) — contradicts :1172 in same doc | sealing-adjustments | rewrite bullet 4; rest (`partial`, 12 oy) UNVERIFIED |
| 128 | :1199-1203 | Kassa kuni qulfi muhrlashni to'smaydi | ACTIVE_INVARIANT | payroll-close-scheduler.spec.ts:99 `not.toContain('periodLock.assertOpen')` | sealing-adjustments | |
| 129 | :1205-1214 | Varaqani BEKOR QILISH YO'Q | ACTIVE_INVARIANT +why | payroll-close-scheduler.spec.ts:161 `not.toContain('voidOne(')` | sealing-adjustments | |
| 130 | :1216-1222 | Nega avtomatik (sanoat tajribasi: Gusto/1C) | DECISION_WHY | — | ADR-P1 | |
| 131 | :1224-1229 | Yopadigan narsa yo'q oy jim; DRAFT saqlanmaydi; `TenantContext.run` | ACTIVE_INVARIANT | scheduler :164,:193 `hasSomethingToClose`; payroll.entity.ts:13-14 DRAFT enum | sealing-adjustments | |
| 132 | :1230-1238 | Muhr — PUL HOLATI EMAS | ACTIVE_INVARIANT +why | guard activity-days-no-paid-state.spec.ts | sealing-adjustments | |
| 133 | :1240-1246 | Sahifa `/payroll` — Oylik varaqalar (arxiv) | ACTIVE_REFERENCE | App.tsx:454-466 routes | sealing-adjustments | |
| 134 | :1248-1291 | Mukofot va jarima — BITTA daftar + yo'q qilish jadvali | ACTIVE_INVARIANT | adjustment-removal.ts:24; payroll-adjustment.entity.ts:152 | sealing-adjustments | table of sources is partly in money/kassa docs (cash_close_id) — keep, cross-link |
| 135 | :1293-1305 | Ish tariflari o'chirilsa to'lanmagan haq yoziladi | STALE_OR_CONTRADICTS_CODE | cites `settleWorkPayBeforeRatesOff` — 0 hits (git grep); real: `settleUnpaidWorkPay` payroll.service.ts:4469, :4707; spec work-rates-off-settle.spec.ts:17 | sealing-adjustments | rule valid; identifier wrong; also duplicates item 56/57 (same function) |
| 136 | :1307-1310 | `1970-01-01` — sana emas | REDUNDANT | duplicate of :570 (item 60) | employment-wage | merge |
| 137 | :1312-1318 | `pending_bonus` o'chirildi | DECISION_WHY | live-balance.spec.ts:50-59 guards absence; entity has no column | ADR-P1 | guard enough; one-line note |
| 138 | :1320-1327 | `staff_liabilities` OCHIQ shoxi qoldirilgan | ACTIVE_REFERENCE | enums/index.ts:404-409 `StaffLiability*`; payroll.service.ts:6026 `staffLiabilityRepo.find`; migration 1788910000000 | sealing-adjustments | |
| 139 | :1329-1337 | To'lov JADVALI — uch tushuncha jadvali | ACTIVE_INVARIANT | payroll-settings.entity.ts:194 `workPayoutRhythm` (col `work_only_payout_rhythm` :188) | payout-payday | |
| 140 | :1339-1353 | Jadval `workPayoutRhythm`, tarix (nega shunday) | ACTIVE_REFERENCE +why | payout-rhythm.util.ts:116 `payoutComponents`; frontend `mergePayoutParts` AccountStatementView.tsx:70 | payout-payday | history paragraph -> ADR-P7 |
| 141 | :1355-1366 | Hisob-kitob o'zgarmagan; `payable`/`nonAdvance` | ACTIVE_INVARIANT | payroll.service.ts:2330 `payoutSplit`, :2347-2349 `nonAdvance`, :2425 | payout-payday | |
| 142 | :1367-1372 | Ekranda bitta jadval; guardlar | ACTIVE_REFERENCE | payout-rhythm.spec.ts (both) | payout-payday | |
| 143 | :1374-1386 | Xodimga qo'lda ritm tanlovi OLIB TASHLANDI | DECISION_WHY | compensation-plan.entity.ts:81-87 `payout_rhythm` column still exists (unread) | ADR-P7 | invariant "DTO'da payoutRhythm yo'q, ustun o'qilmaydi" keep one line in payout-payday |
| 144 | :1388-1392 | «Eslatma»: AVANS bo'limlari eski oklad uchun | STALE_OR_CONTRADICTS_CODE | doc's own banner; payroll.service.ts:3452-3470 returns null unless MONTHLY | legacy | banner is the supersession marker for items 145-153 |
| 145 | :1394-1411 | Avans qoidasi serverda ham (`assertPaymentTypeAllowed`) | ACTIVE_INVARIANT | payroll.service.ts:1195 (only MONTHLY plans get ADVANCE); frontend payment-kinds.ts; guard payment-record.spec.ts; `isAdvancePayout` account-statement.ts:571 | legacy | live only for legacy MONTHLY plans; keep 3-line pointer in payout-payday |
| 146 | :1413-1415 | Pul berish nazorat jurnaliga tushadi | ACTIVE_INVARIANT | payroll.service.ts:1243-1250 `this.audit.record(… EMPLOYEE_PAYMENT, CREATE)` | payout-payday | |
| 147 | :1417-1424 | Kassada naqd yetmasa — ogohlantirish, to'siq emas | STALE_OR_CONTRADICTS_CODE | claim "kassaga boshqa joydan pul qo'yish hali tizimda yo'q" contradicts money.md (rahbar kassasidan topshirish, `money_transfers`, `OwnerMoneyService`); i18n key `payroll.accounts.payDialog.cashShort` uz-latn.ts:4269 exists | payout-payday | rule (warn only) valid; rewrite rationale |
| 148 | :1426-1432 | Pul qayerdan berildi (`source_place_id`) | REDUNDANT | money.md:489-494 (same `source_place_id`, `assertUsableSource`, `defaultMoneySource`) | drop | keep 1 cross-link line |
| 149 | :1434-1444 | Xarajat qaytarish taqsimoti to'lov turiga bo'ysunadi | ACTIVE_INVARIANT | expense-reimbursement.service.ts:39 `reallocate` (reimbursement-type rows first) | payout-payday | |
| 150 | :1446-1454 | Avans — FAQAT oklad xodimda | STALE_OR_CONTRADICTS_CODE | no non-MONTHLY plan can exist after migration 1792240000000; code branch payroll.service.ts:1214-1221 | legacy | |
| 151 | :1455-1481 | «Oylik» faqat o'tgan oy uchun, ortig'i AVANS; yakuniy hisob | STALE_OR_CONTRADICTS_CODE | payroll.service.ts:3452 `salariedPayoutDue` (MONTHLY only), `splitSalaryPayment` payroll-math.ts:287 | legacy | |
| 152 | :1483-1487 | Hisob tarixida avans qatori; oylikchi tepasida | STALE_OR_CONTRADICTS_CODE | monthly-only | legacy | |
| 153 | :1489-1491 | Ritm hech narsani qayta hisoblamaydi | ACTIVE_INVARIANT | payout-rhythm.util.ts:~108-116 | payout-payday | |
| 154 | :1493-1505 | Yagona manba `payout-rhythm.util.ts`; `semi_monthly` olib tashlangan | ACTIVE_INVARIANT | payout-rhythm.util.ts:140 `resolvePayoutRhythm`, :166 `isPayoutDue`; enums/index.ts:795 SEMI_MONTHLY kept; migration 1792110000000 | payout-payday | |
| 155 | :1507-1527 | Sahifa `/payroll/payday` — Maosh berish | ACTIVE_REFERENCE +why | payday-reason.ts:52,117 `paydayReasons`,`paydayToday`; PaydayPage.tsx; App.tsx:457 | payout-payday | rejected 1st version story -> ADR-P7 |
| 156 | :1529-1539 | Demo `db:seed-payday`, `PAYDAY_DEMO_MARKER` | ACTIVE_REFERENCE | backend/package.json:36; seed.service.ts:419 | payout-payday | |
| 157 | :1541-1549 | Ro'yxat BUGUNNI VA KECHIKKANNI ham biladi | ACTIVE_INVARIANT +why | payout-rhythm.util.ts:208 `previousPayoutDay`; payout-overdue.spec.ts | payout-payday | |
| 158 | :1551-1560 | Bugun to'lov kuni bo'lsa ham oldingisi tekshiriladi (`missedDay`) | ACTIVE_INVARIANT | UNVERIFIED line (`missedDay`/`missedCount` exist money-health-rules.ts:197 consumer) | payout-payday | |
| 159 | :1562-1566 | Kunlik ritmda kechikish tushunchasi yo'q | ACTIVE_INVARIANT | payout-rhythm.util.ts:208 (`previousPayoutDay` null for daily) per payout-overdue.spec.ts:40 | payout-payday | |
| 160 | :1568-1586 | Summa — bugun beriladigani; davr oxiri har qism ritmidan | ACTIVE_INVARIANT | payout-rhythm.util.ts:237 `payoutPeriodEndDay`; pay-compute-cost.spec.ts | payout-payday | |
| 161 | :1588-1607 | Hisob narxi — takroriy yukni oshirma (3 qoida) | ACTIVE_INVARIANT | payroll.service.ts:440 `PayComputeContext`, :2460 `loadPayContext`; pay-compute-cost.spec.ts | account-statement | |
| 162 | :1610-1640 | Xodimning shaxsiy sahifalari — IKKITA (`/my-account`, `/my-work`) | ACTIVE_INVARIANT +why | App.tsx:252-267 redirects (`my-pay`, `my-penalties`, `my-stats`); `/my-reports` → MyReportsPage.tsx redirects to `/my-account`; `getMyPenalties` removed (rewash-penalty.spec.ts:153-156) | account-screens | "Uber/Bolt model" -> ADR-P2; mobile redirects exist mobile/app/my-pay.tsx etc. |
| 163 | :1643-1663 | Rahbar uchun XODIM KARTASI (`/users/:id` tablari) | ACTIVE_INVARIANT | role-access.ts:247 `canOpenWorkerCard`; EmployeeAccountPanel.tsx:36; WorkerResultsPanel.tsx:33; EmployeeAccountDetailPage.tsx:13 redirect; worker-card.spec.ts | account-screens | |
| 164 | :1665-1691 | «Qayta yuvish» sahifasi `/rewash` | ACTIVE_INVARIANT | App.tsx:629; role-access.ts:1286; rewash-overview.service.ts; guards rewash-overview.spec.ts, rewash-page.spec.ts | rewash | |
| 165 | :1693-1699 | Odatiy qoida «Limit + jarima», 100 ta ishda 2 bepul | ACTIVE_INVARIANT | rewash-penalty.rules.ts:48-50 defaults; rewash-rule.dto.ts:18 only PER_RETURN/FREE_QUOTA; `effectiveRewashMode` :60 | rewash | note: payroll-settings.entity.ts:20-22 comment still says "kalendar oyi" (code comment drift, not doc) |
| 166 | :1701-1722 | Limit — OXIRGI N TA ISH, oy emas | ACTIVE_INVARIANT +why | rewash-rule-version.entity.ts:41,50 `free_quota`,`window_size`; order-item-work-log.entity.ts:147 `rewash_window_ordinal`; rewash-window.ts:22; migration 1792590000000 | rewash | |
| 167 | :1724-1728 | Sanoq — QAYTARISH bo'yicha | ACTIVE_INVARIANT +why | rewash-window.ts:22 | rewash | |
| 168 | :1730-1733 | Jarima faqat SHU qaytarishga (`latestReturn`) | ACTIVE_INVARIANT +why | rewash-penalty.rules.ts:188 | rewash | |
| 169 | :1735-1740 | Sahifa nega jarima yo'qligini aytadi | ACTIVE_REFERENCE | rewash-overview.ts:190 `rewashChargeStatus` | rewash | |
| 170 | :1742-1768 | Qoida VERSIYALANADI (bir oy, bitta qoida) | ACTIVE_INVARIANT +why | rewash-rule.service.ts:109 `rewashCountFrom`, :293 `isLocked`; controller :77-93 `rewash/rule`, `rewash/rule/pending`; migration 1792300000000; rewash-rule.spec.ts | rewash | |
| 171 | :1770-1775 | O'zgarish xodim foydasiga bo'lsa darhol | ACTIVE_INVARIANT | rewash-rule.service.ts:148 `isRewashChangeFavourable` | rewash | |
| 172 | :1777-1793 | Xodim pul tomonini biladi (`rewash_charged`, xabarlar, MyRewashCard) | ACTIVE_REFERENCE | enums/index.ts:683 `REWASH_CHARGED`; controller :70 `rewash/me`; MyRewashCard.tsx:30; rewash-notify.spec.ts; migration 1792310000000 | rewash | |
| 173 | :1795-1809 | Xodim ekranlari: bosh sahifa «hozir», IncentiveStrip, MyTodayCard | ACTIVE_REFERENCE | IncentiveStrip.tsx:19; DriverDashboard.tsx:16 | account-screens | mobile references -> drop |
| 174 | :1811-1823 | Qayta yuvish sabablari — faqat yuvish sifati | ACTIVE_INVARIANT +why | enums/index.ts:881-899 `REWASH_CATEGORIES`, `LEGACY_REWASH_CATEGORIES`; guard orders/rewash-categories.spec.ts | rewash | |

Unit totals by bucket: see end of report.

## STALE_OR_CONTRADICTS_CODE

- **L217 `openWorkDays`** — claim: "Ish haqi qatori YIG'ILGAN (`openWorkDays`)". Evidence: `git grep openWorkDays` → 0 hits in backend/frontend/mobile; real state is `openRows` + `WorkOrderCards` (AccountStatementView.tsx:198, :1218). Proposal: rewrite identifier (keep collapse rule).
- **L1065 `askMonth`** — claim: dialog `askMonth` asks for a day when wage type changes. Evidence: 0 hits; CompensationPlanDialog.tsx:676 `unifiedDay`, :689 `structureChanging`. Proposal: rewrite to current names.
- **L1298 `settleWorkPayBeforeRatesOff`** — Evidence: 0 hits; function is `settleUnpaidWorkPay` (payroll.service.ts:4469, called :4707; spec work-rates-off-settle.spec.ts:17). Also the same behavior is already described at L498-535 (items 56-57). Proposal: rewrite name, merge with L530 unit.
- **L949-964 reward-mode table ("SOZLANADI", bracket/excess, `flat` default)** — superseded by L830 and L1005 in the same doc; code always writes `FLAT` (incentives.service.ts:235,274,289,351), migration 1792270000000-IncentiveFlatOnly.ts:1-30 migrated bracket/excess. Proposal: move table to legacy/ADR; keep one line "legacy versions may carry bracket/excess; never written".
- **L1195 claim key `payrollSeal:<oy>:<kun>`** — Evidence: payroll-close.scheduler.ts:139 uses `payrollSeal:${payGroup}:${period.monthKey}:${todayKey}` (and `payrollSeal:week:${from}:${todayKey}` :114); doc L1172 already says per-group. Proposal: delete L1195 bullet text, keep L1172 form.
- **L339-350, L1388-1487 (monthly/avans/forecast/yakuniy hisob)** — doc's own banner (L1388-1392) says legacy; WageType.MONTHLY is "faqat tarix" (compensation-plan.entity.ts:18-20), migration 1792240000000 converted all live plans, `salariedPayoutDue` returns null unless MONTHLY (payroll.service.ts:3452-3470), `assertPaymentTypeAllowed` allows ADVANCE only for MONTHLY (:1195-1221). Code remains → move prose to `docs/legacy/payroll-monthly-advance.md`; leave 4-line pointer ("monthly plans cannot be created; code kept for old plans").
- **L1417-1424 cash-shortage rationale** — claim "kassaga boshqa joydan pul qo'yish hali tizimda yo'q". Evidence: money.md describes rahbar→kassir topshirish, `money_transfers`, `OwnerMoneyService` (money.md:381-396). Proposal: rewrite rationale; behavior (warn, don't block; i18n `payroll.accounts.payDialog.cashShort` uz-latn.ts:4269) is correct.
- **L25 guard path** — `modules/payroll/pay-period.spec.ts` exists only in frontend (frontend/src/modules/payroll/pay-period.spec.ts:68-79); no backend file. Proposal: write full path.
- **L559 "CLAUDE.md: «Tafsilot sahifaning o'zida, oyna YO'Q»"** — points at CLAUDE.md section which now lives in this same file (L262). Proposal: replace with in-file cross-link.
- **L8-9 self-reference** — "Batafsil qoidalar: docs/agents/payroll.md" inside payroll.md. Proposal: delete.
- (code-comment drift, not doc) payroll-settings.entity.ts:20-22 still says rewash window = "kalendar oyi"; doc L1701 + rewash-rule-version.entity.ts:50 `window_size` are correct. Proposal: fix the entity comment when editing code.

Checked and NOT stale (were suspected): `/my-reports` — App.tsx:269-271 still has a route, but `MyReportsPage.tsx` is `<Navigate to="/my-account">` so the doc's "redirects" is correct; `PAYROLL_CLOSE` and `/payroll/finalize`/`voidOne` absent on purpose (guards payroll-close-scheduler.spec.ts:99,161); `getMyPenalties` absent on purpose (rewash-penalty.spec.ts:153-156); `pending_bonus` absent on purpose (live-balance.spec.ts:50-59).

## REDUNDANT

- L1-4, L6-9 header and self-referencing intro — AGENTS.md:113 already indexes this file.
- L15-16 "Pulga tegadigan sozlama faqat `updateCompensationPlan`/`PayRateChangeService`" — AGENTS.md:89-90 (same sentence); L498-528 is the detailed owner. Keep detailed in employment-wage, AGENTS line stays as index.
- L424-426 mobile row layout — mobile development paused (AGENTS.md "Mobilga yangi ish yozilmaydi"); same for mobile-only sentences at L314, L490-491, L1688, L1795-1809 ("mobil"). Keep only shared-module facts.
- L1013 haydovchi o'lchovi «safar» — duplicates L810-812.
- L1180-1186 MIN-of-groups window — duplicates L147-155 (`resolveOpenPeriod`); merge into one unit in account-statement.md.
- L1307-1310 `1970-01-01` — duplicates L570.
- L1426-1432 "Pul qayerdan berildi" — money.md:489-494 already states `employee_payments.source_place_id`, `assertUsableSource`, `defaultMoneySource`.
- L663-669 local-enum `ALTER TYPE` tip — AGENTS.md "DB_SYNCHRONIZE … enum qiymati migratsiyada" (keep only the one-line command for `daily_fixed`).
- L626-627, L628-652 attendance side of office pay — attendance.md already covers `paysWorkDay`/"davomat pulni kesmaydi"; keep payroll-side consumer rule, cross-link.
- L530-535 vs L1293-1305: both describe `settleUnpaidWorkPay` (merge).

## DECISION_WHY candidates

Proposed ADRs (docs/decisions/, numbering after 0002):
- **ADR-P1 «Qoldiq jonli; muhr pul holati emas; qo'lda yopish va varaqani bekor qilish yo'q»** — L35-44 (calendar-day vs 05:00), L132-145 ("minus bugun, plyus oy oxirida"), L1128-1140, L1205-1222 (sanoat tajribasi Gusto/1C), L1230-1238 (kalendar «To'langan» rad), L1312-1318 (`pending_bonus`).
- **ADR-P2 «Xodim hisobi: oylik ko'chirma, bitta pul sahifasi + bitta natija sahifasi»** — L164-186 (uch ko'rinish → ko'chirma), L223-241 (kunlik vs ish haqi), L252-260/318-337 (tab nomi «Tarif», katta raqam), L1610-1640 (Uber/Bolt/Yandex Pro), L1643-1651.
- **ADR-P3 «Qaysi kunga yoziladi: ish tugagan kuni (sex), yakunlanganda (haydovchi %, operator)»** — L54-61, L75-78 (soxta buyurtma xavfi).
- **ADR-P4 «Oklad olib tashlandi — hammada kunlik stavka; rahbar va menejer qoidalari»** — L575-584, L596-614, L616-623 (kamchilik ochiq aytilgan), L624 (±3%).
- **ADR-P5 «Narx ulushi (percent) modeli olib tashlandi»** — L673-687.
- **ADR-P6 «Rag'bat: tarifdan ajratilgan, o'z kuniga mukofot, faqat flat, davr bo'linmaydi, joyi /incentives»** — L784-790 (modellar), L824-828, L852-864, L866-882 (Stripe), L884-910, L934-946 (foizli minimum rad etilgan), L949-964 (bracket default rad), L983-992, L1021-1033.
- **ADR-P7 «To'lov jadvali — hammaga bitta korxona sozlamasi; xodimga ritm yo'q; Maosh berish sahifasi»** — L1339-1353 tarix, L1374-1386, L1507-1527 (birinchi versiya rad).
- **ADR-P8 «Tarif/maosh o'zgarishi: yagona eshik, ertadan, bir manba, bitta kelgusi shart»** — L506-535, L537-545, L701-707, L742-761, L1069-1087, L1099-1126.
- **ADR-P9 «Qayta yuvish: limit — oxirgi N ish, versiyalangan qoida, sabab faqat sifat»** — L1701-1708 (oy-limit rad), L1724-1733, L1742-1768, L1811-1823.
- **ADR-P10 «Ish davrlari (`employment_periods`), bloklash ≠ bo'shatish»** — L451-460.
- **ADR-P11 «Haftalik to'lov davri = dushanba–yakshanba»** — L352-376 ("shanba–juma" tarixi).

## Proposed files

Prefix `docs/agents/payroll/`. Estimates are after dropping REDUNDANT/STALE and moving DECISION_WHY out. An `index.md`-style pointer stays in `AGENTS.md` table (row `payroll.md` → `payroll/overview.md`).

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| `docs/agents/payroll/overview.md` | `backend/src/modules/payroll/**`, `backend/src/common/utils/date-range.util.ts`, `backend/src/common/settings/role-pay.ts`, `docs/agents/payroll/**` | `common/utils/business-day-edge.spec.ts`; `modules/payroll/payroll-routes.spec.ts`; frontend `modules/payroll/period-boundary.spec.ts`, `pay-period.spec.ts`, `lib/format-date.absolute.spec.ts` | ~90 | Before touching ANY payroll code: the 4 invariants, Toshkent biznes kuni, one-gate rule, file map to the other 9 docs |
| `docs/agents/payroll/work-pay.md` | `backend/src/modules/payroll/payroll.service.ts` (`computeEmployeePay`, `addDriverTripFees`, `markDay`, `getPendingCompletionStats`), `backend/src/modules/orders/order-support.service.ts`, `order-delivery.service.ts`, `order-item-work-log.entity.ts` | `payroll/work-pay-on-work-done.spec.ts`, `payroll/driver-trip-fee.spec.ts`, `payroll/payroll-math.spec.ts`, `payroll/pay-compute-cost.spec.ts` (move to account-statement) | ~120 | Changing which day/amount a washer/packager/driver/operator earns; rewash pay-back; daily base "once" rule |
| `docs/agents/payroll/account-statement.md` | `backend/src/modules/payroll/account-statement.ts`, `payroll-math.ts`, `payroll.service.ts` (`getStatement`, `getAccounts`, `resolveOpenPeriod`, `loadPayContext`), `common/utils/payout-rhythm.util.ts` (weekly period), `payroll.controller.ts` (`me/*`, `accounts/*`) | `payroll/account-statement.spec.ts`, `payroll/live-balance.spec.ts`, `common/utils/payout-period.spec.ts`, `payroll/pay-compute-cost.spec.ts`; frontend `payroll/account-statement.spec.ts`, `period-summary.spec.ts`, `fixed-daily-blocks.spec.ts` | ~190 | Touching balance, statement rows, pay period/`?month=`, open-window logic, or adding a heavy recompute |
| `docs/agents/payroll/account-screens.md` | `frontend/src/components/payroll/**`, `frontend/src/pages/Employee*Page.tsx`, `pages/MyAccountSelfPage.tsx`, `pages/MyWorkPage.tsx`, `pages/me/**`, `components/reports/Worker*Panel.tsx`, `modules/payroll/**` (UI-free layer), `frontend/src/modules/users/**` | frontend `payroll/pay-terms.spec.ts`, `adjustment-row-detail.spec.ts`, `users/worker-card.spec.ts`, `components/payroll/my-rewash-card.spec.ts` | ~170 | Editing hisob/«Hisobim»/«Natijalarim»/xodim kartasi UI: five-word vocabulary, collapse-not-modal, tabs, redirects |
| `docs/agents/payroll/employment-wage.md` | `backend/src/modules/payroll/employment.ts`, `modules/users/employment.service.ts`, `common/settings/role-pay.ts`, `entities/compensation-plan.entity.ts`, `payroll.service.ts` (`updateCompensationPlan`, `applyPlanDto`, `cancelUpcomingBaseRate`), `frontend/src/components/payroll/CompensationPlanDialog.tsx`, `frontend/src/modules/payroll/base-rate-history.ts` | `payroll/employment-period.spec.ts`, `users/pay-change-entry-point.spec.ts`, `payroll/base-rate-history.spec.ts`, `payroll/wage-type-by-role.spec.ts`, `common/settings/role-pay.spec.ts`, `payroll/daily-work-days.spec.ts`; frontend `users/employment.spec.ts`, `payroll/wage-type-by-role.spec.ts` | ~230 | Changing wage type, ish davri, tarif/maosh plan edits, office/shop attendance pay, rahbar/menejer pay exclusion |
| `docs/agents/payroll/rate-changes.md` | `backend/src/modules/payroll/rate-change/**`, `payroll.controller.ts` (`service-rates`, `settings`, `plans`, `rate-changes/*`), `frontend/src/modules/payroll/rate-changes.ts`, `components/payroll/RateEffectivePicker.tsx`, `PendingRateChanges.tsx`, `WorkRateHistoryBlock.tsx` | `payroll/rate-change/rate-change.spec.ts`, `rate-change-flow.spec.ts`, `payroll/rate-effective-correction.spec.ts`; frontend `payroll/rate-changes.spec.ts` | ~120 | Any edit of ish tarifi/foiz/service-rates or its scheduling/notifications |
| `docs/agents/payroll/incentives.md` | `backend/src/modules/incentives/**`, `entities/incentive-*.entity.ts`, `frontend/src/modules/incentives/**`, `components/incentives/**`, `pages/Incentives*Page.tsx` | `incentives/incentive-math.spec.ts`, `incentive-dimensions.spec.ts`, `payroll/incentive-bonus-pay.spec.ts`; frontend `incentives/progress.spec.ts` | ~240 | Any rag'bat rule/period/version/award change |
| `docs/agents/payroll/sealing-adjustments.md` | `backend/src/modules/payroll/payroll-close.scheduler.ts`, `payroll.service.ts` (`finalize`, `lastSealedDayKey`, adjustments, `settleUnpaidWorkPay`), `adjustment-removal.ts`, `entities/payroll*.entity.ts`, `frontend/src/pages/PayrollPage.tsx` | `payroll/payroll-close-scheduler.spec.ts`, `weekly-seal.spec.ts`, `adjustment-removal.spec.ts`, `work-rates-off-settle.spec.ts`, `activity-days-no-paid-state.spec.ts`, `live-balance.spec.ts`, `bonus-cash-payout.spec.ts` | ~190 | Touching oylik varaqa muhrlash, mukofot/jarima/bekor qilish, to'lanmagan haqni hisobga yozish |
| `docs/agents/payroll/payout-payday.md` | `backend/src/common/utils/payout-rhythm.util.ts`, `payroll.service.ts` (`payoutSplit`, `recordPayment`, `updatePayment`), `expenses/expense-reimbursement.service.ts`, `frontend/src/pages/PaydayPage.tsx`, `modules/payroll/payday-reason.ts`, `payout-rhythm.ts`, `components/finance/RecordEmployeePaymentDialog.tsx` | `common/utils/payout-rhythm.spec.ts`, `payout-overdue.spec.ts`; `payroll/payment-record.spec.ts`; frontend `payroll/payout-rhythm.spec.ts`, `payday-reason.spec.ts`, `payment-kinds.spec.ts` | ~170 | Changing to'lov jadvali, Maosh berish ro'yxati/kechikkan, pul berish oynasi, xarajat qaytarish taqsimoti |
| `docs/agents/payroll/rewash.md` | `backend/src/modules/payroll/rewash-*.ts`, `entities/rewash-rule-version.entity.ts`, `common/enums/index.ts` (`REWASH_CATEGORIES`), `frontend/src/pages/RewashPage.tsx`, `components/payroll/RewashRuleDialog.tsx`, `MyRewashCard.tsx` | `payroll/rewash-overview.spec.ts`, `rewash-rule.spec.ts`, `rewash-notify.spec.ts`, `rewash-penalty.spec.ts` (uncited in doc); `orders/rewash-categories.spec.ts`; frontend `pages/rewash-page.spec.ts`, `components/payroll/my-rewash-card.spec.ts` | ~200 | Changing qayta yuvish jarima/limit/versiya/sabablar, rewash page or staff notifications |
| `docs/legacy/payroll-monthly-advance.md` | (legacy; code: `payroll.service.ts` `salariedPayoutDue`, `assertPaymentTypeAllowed`, `payoutWithForecast`; frontend `payment-kinds.ts`) | `payroll/payment-record.spec.ts`; frontend `payroll/payment-kinds.spec.ts` | ~140 (moved, not deleted) | Only if you must touch old `monthly` plans / avans / yakuniy hisob; also holds bracket/excess incentive table |
| `docs/decisions/00NN-payroll-*.md` (11 ADRs P1–P11) | — | — | ~25–40 each | Why a rule exists / which alternative was rejected |

Estimated total after split: ~1 760 lines of active rules across 10 files + ~140 legacy + 11 short ADRs. No target exceeds 250 lines; max risk is `incentives.md` (~240, stays under the 350 cap; if it grows split `incentives-ui.md`).

## Counts

Total units: 174 table rows. By bucket (row label authoritative, "+why" rows counted in their dominant bucket): ACTIVE_INVARIANT 106 (about 30 of them carry "+why" rationale to move into ADRs), ACTIVE_REFERENCE 43, DECISION_WHY 8, REDUNDANT 6 (plus the merge-redundancies in the REDUNDANT section), STALE_OR_CONTRADICTS_CODE 11 (rows 27, 40, 102, 127, 135, 144, 147, 150, 151, 152 and the `now|tomorrow` row is in rate-changes as INVARIANT; plus 3 nits listed under STALE: guard path, CLAUDE.md pointer, self-reference).
