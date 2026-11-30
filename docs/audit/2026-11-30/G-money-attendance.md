# Audit G — money.md, kassa-model.md, attendance.md

Repo HEAD d87809f2. Source prefixes: `M` = docs/agents/money.md, `K` = docs/agents/kassa-model.md, `A` = docs/agents/attendance.md.
Target shorthand (full paths in "Proposed files"):
- C = money/cash-model.md · P = money/places.md · D = money/day-close.md · O = money/owner-account.md · S = money/screens.md
- AR = attendance/rules.md · AK = attendance/kiosk.md · AS = attendance/screens-notifications.md
- ADR-n = decision records (titles in "DECISION_WHY candidates")
- "dup(K)" = already stated in kassa-model.md.

## Audit

| # | Source (file:line) | Unit (short Uzbek title) | Bucket | Evidence | Target | Notes |
|---|---|---|---|---|---|---|
| M01 | M:5-11 | Kassalar: daftar `place_id` kassa izi | ACTIVE_REFERENCE | backend/src/entities/ledger-entry.entity.ts:69 | P | +why («Ilgari naqd bitta edi», «Inkassatsiya») -> ADR-1 |
| M02 | M:12-27 | Kassa — JOY, odam emas | ACTIVE_INVARIANT | money.controller.ts:135 (`POST drawers`); migrations/1792420000000-MergeCashierDrawers.ts | P | +why (Poster/iiko, «avtomatik kassa»). First half dup(K) rule 1. `keepWithMe` sentence = removed-feature note (0 grep hits) -> ADR-1 |
| M03 | M:28-34 | Rahbar kassasi — ODAM bo'yicha | ACTIVE_INVARIANT | entities/money-place.entity.ts:26 (`UQ_money_places_owner`); money-place-resolver.service.ts:83 | P | +why (bitta umumiy kassa edi) |
| M04 | M:35-37 | Faqat egasi boshqaradi | REDUNDANT | money-place-rules.ts:36-49 | P | Same as M:298 «Huquqlar BITTA joyda»; keep only M:298 |
| M05 | M:38-42 | Bitta rahbarli korxonada nom o'zgarmaydi | ACTIVE_INVARIANT | money-place-rules.ts:62 `placeUserName` | P | |
| M06 | M:43-45 | Kun yopishda «Qaysi rahbarga» (`handoverToPlaceId`) | STALE_OR_CONTRADICTS_CODE | cash-close.service.ts:62-63 (only in interface, never read); M:75-77 says it is ignored | — | Contradicts M:62-78. `defaultOwnerCash` now only used by `ensurePlaces` (money-places.service.ts:671) |
| M07 | M:46-49 | Sobiq rahbar kassasi egasiz qilinadi | ACTIVE_INVARIANT | money-places.service.ts:94 `ensurePlaces`; cash-integrity.spec.ts:78 | P | Behaviour of orphaning UNVERIFIED (only existence of `ensurePlaces`/spec seen) |
| M08 | M:50-51 | Migratsiya 1792470000000 (eng eski rahbar) | DECISION_WHY | migrations/1792470000000-OwnerCashPerAdmin.ts | ADR-1 | Migration history, not a runtime rule |
| M09 | M:52-61 | Bank va Click — kerak bo'lganda | ACTIVE_INVARIANT | money-places.service.ts:679-680; money.controller.ts:128 (`POST bank`); migration 1792440000000 | P | +why (bo'sh «Bank 0 so'm») |
| M10 | M:62-78 | Kunni yopish va pul topshirish ALOHIDA | ACTIVE_INVARIANT | cash-close.service.ts:62 (`handoverAmount` unused); entities/cash-close-record.entity.ts:119 | D | +why (rahbar yopsa pul o'ziga o'tardi); «tugma faqat bugun» rule keep |
| M11 | M:79-85 | Kunlar ZANJIR (`laterClosedDate`) | ACTIVE_INVARIANT | cash-close.service.ts:139,234,454; money-places.spec.ts:360-363 | D | +why |
| M12 | M:86-88 | Qayta ochilgan kun YANGIDAN sanaladi | ACTIVE_INVARIANT | cash-close.service.ts:244 (`countedCash = null`); migrations/1792490000000-CashCloseCountNullable.ts | D | |
| M13 | M:89-93 | Jami pul ostida kutilayotgan o'tkazma ko'rsatilmaydi | ACTIVE_REFERENCE | UNVERIFIED (CashboxesPage.tsx not opened) | S | |
| M14 | M:94-109 | Xodimdan qabul qilingan pul alohida | ACTIVE_INVARIANT | reports/payment-source.ts; cash-close.service.ts:420; components/finance/StaffCashStrip.tsx:16; frontend modules/money/movement-text.ts:5 | D | +why |
| M15 | M:110-118 | «Oylik» chiqimi — HISOBLASH | ACTIVE_INVARIANT | ledger.service.ts:247 `SALARY_ACCRUAL` | O | Also payroll.md domain; keep only the «kassadan chiqmagan» display rule |
| M16 | M:119-129 | Rahbar kassasi kunlik YOPILMAYDI | ACTIVE_INVARIANT | cash-close.service.ts:114-115 (non-CASH_DRAWER rejected) | D | +why (715 000 kamomad) |
| M17 | M:130-136,152-155 | Kassa ekranlari XULOSANI so'z bilan aytadi | DECISION_WHY | — | ADR-2 | «KO'RIB tekshir» sentence duplicates AGENTS.md «Ish tartibi» (interfeys o'zgarsa) |
| M18 | M:137-144 | «Yopilgan kunlar» ro'yxati hukmi | ACTIVE_REFERENCE | frontend modules/reports/close-day-verdict.ts (+spec); components/finance/CashCloseHistory.tsx:23 | S | |
| M19 | M:145-148 | Yopilgan kun sahifasi: NATIJA katta | DECISION_WHY | close-day-verdict.spec.ts | ADR-2 | |
| M20 | M:149-150 | Ochiq kun: SANASH formasi birinchi | ACTIVE_REFERENCE | pages/finance/CashClosePage.tsx:135 `countFirst` | S | |
| M21 | M:151-153 | Bajarib bo'lmaydigan tugma ko'rsatilmaydi | ACTIVE_REFERENCE | components/finance/TodayCashCard.tsx:58 `notClosedWatch` | S | |
| M22 | M:157-165 | «Kunlik yopish» sahifasi shakli | DECISION_WHY | — | ADR-2 | Keep one line: ogohlantirishlar faqat BUGUNGI ochiq kunda -> S |
| M23 | M:166-168 | Kamomad — HOLAT emas, ISH | ACTIVE_REFERENCE | — | D | +why |
| M24 | M:169-170 | Farq bilan yopishda SABAB majburiy | ACTIVE_INVARIANT | cash-close.service.ts:174-175 | D | |
| M25 | M:171-173 | Kamomadda rahbarga xabar | ACTIVE_INVARIANT | money-places.service.ts:533; cash-shift.service.ts:276 | D | |
| M26 | M:174-189 | «Yopilgan kunlar» sahifasi (menyu, yo'l, redirect) | ACTIVE_REFERENCE | App.tsx:535-539 (route + `/reports/cash-closes` redirect); CashClosePage.tsx:87-90 (`?view=history` redirect); reports.controller.ts:136 | S | +why («Tarix» tab rad etilgan). Overlaps M18 -> merge |
| M27 | M:190-191 | Foyda-zararda `CASH_OVER_SHORT` | ACTIVE_INVARIANT | reports.service.ts:5231-5238 | D | |
| M28 | M:192-199 | Javobgarlik `payroll_adjustments.cash_close_id` | ACTIVE_INVARIANT | entities/payroll-adjustment.entity.ts:85; payroll/adjustment-removal.spec.ts:63 | D | |
| M29 | M:200-202 | Menyu: Moliya / Ish haqi guruhlari | REDUNDANT | frontend lib/role-access.ts:436,467 | — | Code makes it obvious |
| M30 | M:203-208 | Naqd yozuvga aktyor (`createdById`) uzatiladi | ACTIVE_INVARIANT | ledger.service.ts:451-452 (cash place stamp); cash-integrity.spec.ts | C | Also in .claude/rules/money.md (first bullet) — single source: kassa-model (cash-model) |
| M31 | M:209-214 | O'tkazma IKKI TOMONLAMA | ACTIVE_INVARIANT | money.controller.ts:184-206; money-places.service.ts:324 `assertAvailable` | P | |
| M32 | M:215-219 | «KASSA MODELI» sarlavha/qisqacha | REDUNDANT | kassa-model.md:1-6 | — | Pointer duplicate |
| M33 | M:220-231 | 0-qoida (pulni faqat kassir) | REDUNDANT | money-place-rules.ts:95 | — | dup(K) K:15-34. Only unique bits: identifier names -> move into cash-model «Kod xaritasi» |
| M34 | M:232 | 1-qoida | REDUNDANT | — | — | dup(K) K:38-41 |
| M35 | M:233-241 | 2-qoida (beruvchi tasdiqlaydi) | REDUNDANT | expenses.controller.ts:143 `PATCH :id/cash-ack`; expense-model.spec.ts:20,28 | — | dup(K) K:43-50; add endpoint/identifiers to cash-model |
| M36 | M:242-245 | 3-qoida (keyin ko'rib chiqish) | REDUNDANT | expenses.controller.ts:127 `PATCH :id/check`; entity expense.entity.ts:87-91 | — | dup(K) K:52-57 |
| M37 | M:246-258 | 4-qoida (yopilgan kun = sanoq) | REDUNDANT | expenses.service.ts:405 `assertCashDayOpen`; expense.entity.ts:105,112 | — | dup(K) K:59-67; K lacks identifiers (`cash_close_id`, `voided_close_id`, `allowClosedDay`, `corrections.remaining`) -> move to cash-model |
| M38 | M:259-260 | 5-qoida (kutilayotganlar) | REDUNDANT | — | — | dup(K) K:69-72 |
| M39 | M:261-288 | 6-qoida (smena topshirish) | REDUNDANT | cash-shift.service.ts:73 (`enabled` >= 2 kassir); money.controller.ts:214-242 | — | dup(K) K:74-86; K lacks identifiers (`CashShiftService`, `deriveFromCashShift`, `penaltyStaff`/`sharedDay`) -> move to cash-model |
| M40 | M:289-297 | «Boshqa himoyalar» paragrafi | ACTIVE_INVARIANT | money-places.service.ts:291,370 (`notifySafely`); money-transfer-notification.ts:15; entities/money-transfer.entity.ts:21 | P | Last 5 lines = `ownerMoveHint` duplicate of K:147-159 -> REDUNDANT part; rest keep |
| M41 | M:298-305 | Huquqlar BITTA joyda | ACTIVE_INVARIANT | money-place-rules.ts:35-50,128-139 | P | Single source for M:35 |
| M42 | M:306-318 | Kunlik yopish — KASSA bo'yicha; davr qulfi | ACTIVE_INVARIANT | common/services/period-lock.service.ts:42; money-places.spec.ts:127 | D | «Pul chiqarish endpoint orqaga moslik» UNVERIFIED |
| M43 | M:319-330 | Boshlang'ich qoldiq (opening) | ACTIVE_INVARIANT | ledger.service.ts:897 `deriveFromOpening`; money.controller.ts:85 | P | +why |
| M44 | M:331-339 | Boshlang'ich qoldiq — bir martalik sozlash (UI) | DECISION_WHY | — | ADR-2 | |
| M45 | M:340-350 | «Kassalar» sahifasi shakli | ACTIVE_REFERENCE | CashboxesPage.tsx:324 `PlaceTile`; components/finance/MoneyPlaceOptionLabel.tsx | S | Condense; +why |
| M46 | M:351-362 | «Pul qoldiqlari» sahifasi YO'Q | STALE_OR_CONTRADICTS_CODE | `CashboxDebts` 0 hits in repo; debts now in components/finance/OwnerAccountCard.tsx:61; redirect App.tsx:448-450 OK; LedgerHealth.tsx exists | S | Rewrite identifiers; +why -> ADR-2 |
| M47 | M:363-374 | Qayta qurish kassani KO'CHIRMAYDI | ACTIVE_INVARIANT | entities/payment.entity.ts:119 (`update:false`); ledger.service.ts:451-452; cash-integrity.spec.ts:31 | P | +why |
| M48 | M:375-380 | Cash-flow manba bo'yicha SOF | ACTIVE_INVARIANT | ledger.service.ts:1041 `getCashFlow` | O | |
| M49 | M:381-395 | Rahbar pul oladi/kiritadi | ACTIVE_INVARIANT | money.controller.ts:153,160; ledger.service.ts:918 `deriveFromOwnerMovement`; cash-close.service.ts:378 | O | +why («Chiqim» yo'li foydani buzardi) |
| M50 | M:396-410 | «Rahbar hisobi» alohida sahifa | ACTIVE_REFERENCE | App.tsx:384-385; mobile/app/finance/owner.tsx exists | S | `CashboxDebts` stale (see M46); +why |
| M51 | M:407-410 | `OwnerAccountCard` bo'sh pul ustuni | REDUNDANT | components/finance/OwnerAccountCard.tsx:40 | — | Merge into M50 |
| M52 | M:411-423 | `MoneyHero` vizual tili | DECISION_WHY | components/finance/MoneyHero.tsx:15 | ADR-2 | «gradient hero bachkana», `showHelp={false}` (PageHeader.tsx:42) |
| M53 | M:424-444 | Kassa TARIXI (`PlaceStatementService`) | ACTIVE_REFERENCE | reports/place-statement.service.ts:62; reports.controller.ts:145; modules/money/movement-text.ts | S | +why («besh ustunli jadval»); invariant: tarix balansga teng |
| M54 | M:445-448 | Boshlang'ich qoldiq BIRINCHI harakatdan oldin | ACTIVE_INVARIANT | money-places.service.ts:906 | P | |
| M55 | M:449-459 | «Olish mumkin» — BO'SH PULDAN | ACTIVE_INVARIANT | money.controller.ts:103; entities/company.entity.ts:407 `owner_reserve` | O | +why («oy foydasi» yolg'on) |
| M56 | M:460-464 | Pul harakati TOIFALAR bo'yicha (ДДС) | ACTIVE_REFERENCE | reports.service.ts:4943 | O | |
| M57 | M:465-478 | «Qanday ishlaydi?» moliya yo'riqnomasi | ACTIVE_REFERENCE | components/finance/MoneyGuideButton.tsx:27; modules/money/money-guide.ts; money-guide.spec.ts | S | +why |
| M58 | M:479-485 | Bildirishnoma mavzu `cashbox` | ACTIVE_REFERENCE | money-transfer-notification.ts:12-22; role-access.ts:92 `moneyIncoming` | P | |
| M59 | M:486-499 | Kartalar va «pul qayerdan» | ACTIVE_INVARIANT | expense.entity.ts:78; employee-payment.entity.ts:38; ledger.service.ts:117 `sourceLine`; expenses.service.ts:425 `assertUsableSource` | P | |
| M60 | M:500-519 | Kartaga o'tkazma = qo'lda Click + karta | ACTIVE_INVARIANT | payment.entity.ts:102; payments/dto/payment.dto.ts:30 `TenderLineDto`; money-places.spec.ts:493; money.controller.ts:52 (`GET cards`) | P | |
| M61 | M:520-531 | Click → bank tushumi | ACTIVE_INVARIANT | money-places.service.ts:811,854; money.controller.ts:171 | P | |
| M62 | M:533 | Sahifa/guard ko'rsatkichi | ACTIVE_REFERENCE | money-places.spec.ts | P | |
| K01 | K:1-11 | Sarlavha, holat, «Nega kerak» | DECISION_WHY | cash-scenarios.int.spec.ts | ADR-1 | Keep 1-line status |
| K02 | K:15-26 | 0-qoida + rol jadvali | ACTIVE_INVARIANT | money-place-rules.ts:95-102 (`isCashReceiver`) | C | **Single source** vs money.md M33 and .claude/rules/money.md |
| K03 | K:28-34 | Kassirsiz sex ishlamaydi (istisno yo'q) | ACTIVE_INVARIANT | common/settings/company-readiness.ts:127,229 | C | |
| K04 | K:36 | Sarlavha «Besh qoida» (ichida 6 ta) | STALE_OR_CONTRADICTS_CODE | K:74 rule 6; M:215 says «OLTI» | C | Heading internally inconsistent; rename |
| K05 | K:38-41 | 1-qoida: pul qayerda tursa | ACTIVE_INVARIANT | money-place-resolver.service.ts | C | |
| K06 | K:43-50 | 2-qoida: beruvchi tasdiqlaydi | ACTIVE_INVARIANT | expense-model.spec.ts:20,28; expenses.service.ts:261 `statusFor` | C | |
| K07 | K:52-57 | 3-qoida: keyin ko'rib chiqish | ACTIVE_INVARIANT | expenses.controller.ts:127 | C | |
| K08 | K:59-67 | 4-qoida: yopilgan kun = sanoq | ACTIVE_INVARIANT | cash-scenarios.int.spec.ts:300-359; cash-integrity.spec.ts | C | |
| K09 | K:69-72 | 5-qoida: kutilayotganlar bitta ro'yxat | ACTIVE_REFERENCE | — | C | UI behaviour, UNVERIFIED |
| K10 | K:74-86 | 6-qoida: smena topshirish | ACTIVE_INVARIANT | cash-scenarios.int.spec.ts:511-578; cash-shift.service.ts:73 | C | |
| K11 | K:90-117 | Holatlar jadvali (24) | ACTIVE_INVARIANT | cash-scenarios.int.spec.ts (39 `it`) | C | Test titles use older numbering (e.g. test 14 = «Xato yozuv», doc 14 = summa xato) — exact row↔test mapping UNVERIFIED |
| K12 | K:121-143 | «Hozirgidan nima o'zgaradi» | STALE_OR_CONTRADICTS_CODE | `pendingCashOut` removed (cash-integrity.spec.ts:38 asserts absent); `awaiting_cash_ack` 0 hits | ADR-1 | Migration-plan language («Olib tashlanadi/Qo'shiladi»); status-name bullet (K:141) keep in C |
| K13 | K:147-161 | O'tish: `ownerMoveHint` bir martalik savol | ACTIVE_REFERENCE | money.controller.ts:117; money-places.service.ts:708; entity money-place.entity.ts:88; cash-scenarios.int.spec.ts:456-501 | C | |
| K14 | K:165-174 | «Ish tartibi (tasdiqdan keyin)» | STALE_OR_CONTRADICTS_CODE | K:171 says «21 holat»; table has 24 (K:92-117); all steps done | legacy | Completed plan |
| K15 | K:178-183 | 2026-10-07 «Pul o'zimda qoldi» olib tashlandi | DECISION_WHY | `keepWithMe` 0 hits | ADR-1 | |
| A01 | A:5-11 | Davomat yoqilsa: yuz kuniga 2 marta | ACTIVE_INVARIANT | entities/company.entity.ts:378 | AR | |
| A02 | A:13-20 | Ikki usul jadvali (phone / kiosk) | ACTIVE_INVARIANT | common/settings/attendance-rules.ts (`methods`); kiosk.service.ts:356 `identifyFace` | AR | |
| A03 | A:22-44 | Qurilma: ULASH KODI bilan ulanadi | ACTIVE_INVARIANT | attendance-kiosk.service.ts:47-50 (10 min, 8 belgi), :152 `renewPairing`; attendance-kiosk.controller.ts:24,45 | AK | +why (rahbar parolini planshetga yozish). Link copy/open buttons = UI trivia -> drop |
| A04 | A:45-53 | Ismni ro'yxatdan TANLASH YO'Q | DECISION_WHY | controller has only pair/info/identify/ticket photo/confirm (kiosk.controller.ts:45-90) | AK / ADR-3 | Rule stays 1 line: «tanlash endpointi yo'q — qaytarma»; `kiosk.api.ts` own client rule keep |
| A05 | A:54-65 | Qurilmada yo'nalishni SERVER aniqlaydi | ACTIVE_INVARIANT | attendance.service.ts:903 `nextDirection`; attendance-rules.ts:976,(`kioskConfirmDirection`) | AK | +why |
| A06 | A:66-86 | `kioskStep`: kelish 5s / ketish tugma / qayta qarash | ACTIVE_INVARIANT | attendance-rules.ts:976,127 (`repeatMinutes` 30); frontend pages/KioskPage.tsx:43,54-56 | AK | MAX_MISSES 3 / 2 min also verified |
| A07 | A:87-93 | Tasdiq ekrani `KioskConfirm` va rasm | STALE_OR_CONTRADICTS_CODE | `KioskConfirm` frontend identifier 0 hits (only backend `KioskConfirmDto`); confirm is a state in pages/KioskPage.tsx:32; photo endpoint kiosk.controller.ts:72 OK | AK | Fix component name |
| A08 | A:90-93 | Xodim ekranlarida saqlash muddati izohi YO'Q | DECISION_WHY | — | ADR-4 | «90 kun» wording stale (configurable, see A25) |
| A09 | A:94-98 | Hukm sof funksiyada; yozuv BITTA joyda (`mark`) | ACTIVE_INVARIANT | attendance-rules.ts; face-auth/face-rules.ts | AR | `AttendanceService.mark` existence UNVERIFIED by grep |
| A10 | A:99-108 | Davomat ishni TO'SMAYDI va pulni KESMAYDI | ACTIVE_INVARIANT | role-pay.ts:45; payroll/daily-work-days.spec.ts:12,34; attendance-rules.spec.ts:713 | AR | Tension with A14 (opt-in gate does block) — reword to «standartda to'smaydi». +why |
| A11 | A:109-122 | Signal 1: ish boshlanganda so'raladi (WorkNudge) | ACTIVE_INVARIANT | frontend modules/attendance/work-start-nudge.ts:23; components/attendance/AttendanceWorkNudge.tsx:65 | AR | |
| A12 | A:123-134 | Signal 2: «Belgilamasdan ishlagan» + `created_at` TZ | ACTIVE_INVARIANT | attendance-rules.ts (`isWorkedUnmarked`); attendance.service.ts:1355,1411 (`AT TIME ZONE`) | AR | pay-readiness «davomatga qaramaydi» guard UNVERIFIED (pay-readiness.spec.ts has no attendance match) |
| A13 | A:135-160 | Signal 3: «Kelmasdan ish boshlab bo'lmaydi» | STALE_OR_CONTRADICTS_CODE | attendance-flow.spec.ts:255-275 lists 9 gated entry points incl. `claimDelivery`; doc says «sakkiz joy» | AR | Rule otherwise verified: code `ATTENDANCE_CHECK_IN_REQUIRED` (http-exception.filter.spec.ts:66), `app-toast.ts:2 isHandledByDialog`; mobile has no attendance screen (mobile/app) |
| A14 | A:161-168 | Eslatma kartasi faqat ish vaqti atrofida | ACTIVE_INVARIANT | frontend modules/attendance/attendance-text.ts:388,397 | AR | |
| A15 | A:169-194 | Joy mos kelmasa RAD (strict) | ACTIVE_INVARIANT | attendance-rules.ts:656,705 (`ACCURACY_CREDIT_M`=50); attendance.service.ts:735 `assertLocation` | AR | +why (3 kamchilik) |
| A16 | A:195-214 | Belgilash JOYI ekranda ko'rinadi | ACTIVE_REFERENCE | attendance.service.ts:129,281; attendance-rules.ts:701 | AS | +why; Leaflet `toBounds` gotcha keep |
| A17 | A:215-239 | Joy HAMMA lavozimda; istisno sozlamadan | ACTIVE_INVARIANT | attendance-rules.ts:80,369 (`hasOwnHours`); user.entity.ts:159 | AR | +why; «UCH QATORLI tanlov» UI -> ADR-4 |
| A18 | A:240-250 | Ketishni unutgan kun / qayta «keldim» 15 daq | ACTIVE_INVARIANT | attendance-rules.ts:929 (`CHECKOUT_UNDO_MINUTES`=15), :776 | AR | 60 s to'siq olib tashlangan -> why |
| A19 | A:251-257 | Erta ketish kechikish bilan BIR XIL | ACTIVE_INVARIANT | attendance-rules.ts:587 | AR | |
| A20 | A:258-259 | Kelmagan kun uchun qator YO'Q | ACTIVE_INVARIANT | attendance-rules.ts:783; entities/attendance-record.entity.ts:52 | AR | |
| A21 | A:260-261 | Rahbardan davomat so'ralmaydi | ACTIVE_INVARIANT | attendance-rules.ts:397 | AR | |
| A22 | A:262-264 | Sanoq yoqilgan kundan | ACTIVE_INVARIANT | attendance-rules.ts:877; company.entity.ts:386 | AR | |
| A23 | A:265-266 | Jadval kelgan paytda MUZLATILADI | ACTIVE_INVARIANT | attendance-record.entity.ts:48,94 | AR | |
| A24 | A:267-289 | Surat saqlanadi, muddati SOZLANADI | STALE_OR_CONTRADICTS_CODE | doc `GET /attendance/records/:id/photo/:side`; code `GET attendance/photos/:id` (attendance.controller.ts:204; frontend attendance.api.ts:69) | AR | Rest verified: company.entity.ts:447 (default 90), attendance-rules.ts:157 (7–365), service.ts:324 `shrinkPhoto`; +why |
| A25 | A:290-294 | Sinov jadvali kirishnikidan ALOHIDA | ACTIVE_INVARIANT | entities/attendance-challenge.entity.ts:17-21 | AR | «400 emas 401» UNVERIFIED |
| A26 | A:295-300 | Ruxsat: qat'iy rollar, sozlanadigan amal EMAS | STALE_OR_CONTRADICTS_CODE | attendance.controller.ts:178-181,187-190,228-231 use `@ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)`; common/permissions/action-permissions.ts:100,183 | AR | Menejer yozish huquqi endi sozlanadi |
| A27 | A:301-306 | Sex joyi XARITADA belgilanadi | DECISION_WHY | components/attendance/WorkshopLocationPicker.tsx | ADR-4 | |
| A28 | A:307-311 | Kechikish soat va daqiqa bilan | REDUNDANT | frontend attendance-text.ts:94 (`durationText`) | — | Code obvious; keep the «next muzlatiladi» gotcha 1 line in AS |
| A29 | A:312-322 | Qo'lda tuzatish sababi HAR VAQTNING o'zida | ACTIVE_INVARIANT | attendance.service.ts:153 `AttendanceEditInfo` | AR | +why |
| A30 | A:323-330,335-339 | TARIX faqat qo'shiladi (`attendance_events`) | ACTIVE_INVARIANT | entities/attendance-event.entity.ts:28,51-53; attendance.service.ts:388 | AR | +why; no-FK rule keep |
| A31 | A:331-334 | Surat HODISAGA tegishli | STALE_OR_CONTRADICTS_CODE | entities/attendance-photo.entity.ts:23 confirms event-owned; but «faqat muddat (90 kun)» contradicts A24 (configurable) | AR | Replace «90 kun» with «korxona muddati» |
| A32 | A:340-345 | O'z davomatini o'zi tuzatmaydi | ACTIVE_INVARIANT | attendance.service.ts:1533 `assertNotOwnRecord` | AR | |
| A33 | A:346-350 | Manba maydoni `check_in_source` | REDUNDANT | attendance-rules.ts:20 (enum incl. `'device'`) | — | Enum obvious; keep 1 line «device band qilingan» |
| A34 | A:351-357 | UI: `/attendance`, `NavFlags.attendance` | ACTIVE_REFERENCE | role-access.ts:895-897 | AS | |
| A35 | A:358-375 | «Sozlamalar → Davomat» mavzu-kartalar | DECISION_WHY | components/attendance/AttendanceSettingsTab.tsx | ADR-4 | Keep rule: kerak bo'lmagan karta chizilmaydi |
| A36 | A:376-386 | «Xodimlar jadvali» BOSILADIGAN CHIP | DECISION_WHY | AttendanceSettingsTab.tsx:328,909 (`STAFF_SEARCH_MIN`=8) | ADR-4 | |
| A37 | A:387-393 | Tab nomi «Oy bo'yicha», «Tabel» EMAS | DECISION_WHY | i18n/locales/uz-latn.ts:16217; key `timesheet` | ADR-4 | Keep: URL `?view=timesheet` ichki kalit |
| A38 | A:394-402 | «Bugun»/«Oy bo'yicha» — XULOSA va SO'Z (MUHIM) | DECISION_WHY | — | ADR-4 | |
| A39 | A:403-407 | Xulosa kartasi ikkala tabda BITTA | ACTIVE_REFERENCE | AttendanceVerdictCard.tsx; AttendanceTimesheet.tsx:39,73 | AS | |
| A40 | A:408-417 | Raqamlar MetricCard (`todayMetrics`/`monthMetrics`) | ACTIVE_REFERENCE | AttendanceTodayBoard.tsx:157; AttendanceTimesheet.tsx:110 | AS | Rule: kataklar xulosa sanagan turlarni sanaydi |
| A41 | A:418-427 | «Bugun»: BITTA jadval, holat bo'limlari | ACTIVE_REFERENCE | AttendanceTodayBoard.tsx:458 (`ATTENDANCE_GROUPS`) | AS | |
| A42 | A:428-439 | Ketishi belgilanmagan kun: oyna FAQAT ketish | ACTIVE_REFERENCE | AttendanceRecordDialog.tsx:61; AttendanceMyMonth.tsx:95 | AS | «18:00 ni hammaga qo'yish YO'Q» invariant keep |
| A43 | A:440-446 | Oy kamchiliklari CHIP | DECISION_WHY | MonthNoteChips.tsx; AttendanceTimesheet.tsx:34 (`IN_COLUMNS`) | ADR-4 | |
| A44 | A:447-453 | «Bugun»dan kun TO'LIQ ochiladi | ACTIVE_REFERENCE | AttendanceTodayBoard.tsx:593 `PersonDayDialog` | AS | Rule: ikkinchi nusxa yozma |
| A45 | A:454-461 | «Oy bo'yicha»: oy xulosasi + qator + kalendar | ACTIVE_REFERENCE | AttendanceTimesheet.tsx:109; AttendanceMonthDialog.tsx:43 | AS | |
| A46 | A:462-470 | Dam olish kunini tuzatish — faqat «keldi» | ACTIVE_INVARIANT | attendance.service.ts:589 (`workDay`), upsertManual :1521 (rejects absence on off day — exact line UNVERIFIED) | AR | |
| A47 | A:471-476 | Dam olish kuni chiziqli fon | DECISION_WHY | AttendanceMonthCalendar.tsx:46 `OFF_CLASS` | ADR-4 | |
| A48 | A:477-481 | Kalendar va tarix BITTA komponent (`viewer`) | ACTIVE_REFERENCE | AttendanceMonthCalendar.tsx:327; AttendanceHistoryList.tsx:45 | AS | |
| A49 | A:482-488 | Tanlangan kun ikki blok | DECISION_WHY | — | ADR-4 | |
| A50 | A:489-495 | Kun kartasi vaqt qatori tartibi | DECISION_WHY | — | ADR-4 | |
| A51 | A:496-497 | Xodimning bugungi kartasi | REDUNDANT | AttendanceMyCard.tsx:60 | — | Component obvious |
| A52 | A:498-499 | Rol rangli belgi (`PersonCell`) | REDUNDANT | components/common/PersonCell used in AttendanceMonthDialog.tsx:2 | — | Generic UI convention |
| A53 | A:500-504 | Sanoq boshlanmagan kun | REDUNDANT | dup of A22 (attendance-rules.ts:877) | — | Only UI sentence «sanoq ertadan» -> A39 |
| A54 | A:506-526 | Bildirishnomalar (turlar, auditoriya, claim) | ACTIVE_INVARIANT | attendance-notifier.service.ts:164,184,202,236,251; attendance-rules.ts:829 (30 min); `scanAbsences` service.ts:1199 | AS | |
| A55 | A:527-529 | Xodim — LAVOZIM + ISM | REDUNDANT | docs/agents/notifications.md:233 | — | Already in notifications.md |
| A56 | A:530-536 | Kelmaganlar — RO'YXAT (`data.people`) | ACTIVE_REFERENCE | frontend notifications/lib/notification-people.spec.ts | AS | Generic; notifications.md may host |
| A57 | A:537-546 | Yuz MOS KELMAGAN urinish yoziladi | ACTIVE_INVARIANT | attendance.service.ts:434 `recordRejectedAttempt`, :426 `REJECTED_PHOTOS_PER_DAY`=5 | AR | |
| A58 | A:547-550 | Xodim O'Z tarixini ko'radi | ACTIVE_REFERENCE | attendance.controller.ts:93 `me/day-history` | AS | |
| A59 | A:551-557 | Bayram kunlari | ACTIVE_INVARIANT | attendance-rules.ts:140 `UZ_FIXED_HOLIDAYS` | AR | |
| A60 | A:558-565 | Qurilma obuna holatiga bo'ysunadi | ACTIVE_INVARIANT | attendance-kiosk.service.ts:243-252 (`getSnapshot` -> `SubscriptionBlockedException`) | AK | |
| A61 | A:566-573 | Jadval ustuni HAMMA qatorda bir xil | DECISION_WHY | AttendanceSettingsTab.tsx:473 | ADR-4 | |
| A62 | A:574-585 | Xodim sahifasida ham «Davomat» tabi | ACTIVE_REFERENCE | components/attendance/UserAttendancePanel.tsx:113; attendance.controller.ts:218; components/users/UserFaceCard.tsx:16 | AS | |
| A63 | A:586-589 | Hali qilinmagan | ACTIVE_REFERENCE | mobile/app has no attendance screen (ls) | AS | Mobil to'xtatilgan (AGENTS.md) |
| A64 | A:591-592 | Guardlar | ACTIVE_REFERENCE | attendance-rules.spec.ts, attendance-flow.spec.ts, frontend attendance.spec.ts exist | all A | Move into each target's "Guard specs" |

Counts: 141 units (M 62, K 15, A 64) — ACTIVE_INVARIANT 64, ACTIVE_REFERENCE 30, DECISION_WHY 20, REDUNDANT 17, STALE_OR_CONTRADICTS_CODE 10.

## STALE_OR_CONTRADICTS_CODE

- **M:43-45 (M06)** — claim: «Kun yopishda bir nechta rahbar bo'lsa «Qaysi rahbarga» tanlanadi (`handoverToPlaceId`)». Code: `handoverToPlaceId`/`handoverAmount` only declared in `SaveCashCloseInput` (backend/src/modules/reports/cash-close.service.ts:62-63), never read; M:75-77 itself says they are ignored. Proposal: delete the bullet; keep only the «DTO'da qoldi, e'tiborga olinmaydi» note in D.
- **M:351-407 (M46, M50)** — claim: «Qarzlar» qatori = `CashboxDebts`. Code: `CashboxDebts` has 0 hits in backend/frontend/mobile; debts now rendered in `frontend/src/components/finance/OwnerAccountCard.tsx:61` (`cashboxes.debts.fromCustomers`). Proposal: rewrite identifier to `OwnerAccountCard`; `LedgerHealth` (components/finance/LedgerHealth.tsx) and `/finance/ledger` redirect (App.tsx:448-450) are correct.
- **K:36 (K04)** — heading «Besh qoida» lists rules 1–6; M:215 calls it «OLTI qoida». Proposal: rename to «Olti qoida (1–6)».
- **K:121-143 (K12)** — «Olib tashlanadi: `pendingCashOut`…, `awaiting_cash_ack`» is a migration plan. `pendingCashOut` is gone (asserted absent, cash-integrity.spec.ts:38); `awaiting_cash_ack` 0 hits. Proposal: move to ADR-1; keep only K:141-143 status names in C.
- **K:165-174 (K14)** — «Ish tartibi»: step 5 says «21 holat» but table has 24 rows (K:92-117) and all steps are done. Proposal: legacy.
- **A:87 (A07)** — «Tasdiq ekrani (`KioskConfirm`)»: no such frontend component (only `KioskConfirmDto` backend, attendance-kiosk.controller.ts:22); confirm is a state of `frontend/src/pages/KioskPage.tsx:32`. Proposal: rewrite to `KioskPage` «confirm» qadami.
- **A:135-160 (A13)** — «TO'SILADI faqat … sakkiz joy … claimPickup» and guard «aynan shu sakkiz joy». backend/src/modules/attendance/attendance-flow.spec.ts:255-275 lists NINE (adds `['order-delivery','claimDelivery']`). Proposal: rewrite list to nine.
- **A:267-289 (A24)** — photo endpoint `GET /attendance/records/:id/photo/:side`. Code: `@Get('photos/:id')` (attendance.controller.ts:204), client `/attendance/photos/${photoId}` (frontend/src/modules/attendance/api/attendance.api.ts:69). Proposal: rewrite endpoint.
- **A:295-300 (A26)** — «Hozircha qat'iy rollar, sozlanadigan amal emas». Code: manual correction, review and staff schedule are `@ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)` (attendance.controller.ts:178-181, 187-190, 228-231; action-permissions.ts:100,183) — menejer yozish huquqi sozlanadi. Proposal: rewrite; reads (`today`, `timesheet`, `history`, `photos`, `staff/:userId`) remain `@Roles(admin, manager)`; also `canManageAttendance` (role-access.ts:887) is only the read/menu check.
- **A:331-334 (A31)** — «Suratlar faqat muddat (90 kun) bo'yicha o'chiriladi» contradicts A:267 (muddat 7–365, default 90: attendance-rules.ts:157, company.entity.ts:447). Proposal: say «korxona muddati».
- **A:90-93 (A08)** — «Suratning 90 kun saqlanishi…» same staleness (muddat endi sozlanadi). Proposal: ADR-4 only.
- **A:99 vs A:135 (A10)** — heading «Davomat ishni TO'SMAYDI» is superseded by opt-in `requireCheckIn` gate (attendance-rules.spec.ts:598-614). Proposal: reword «standartda to'smaydi; korxona yoqsa — A13».

## REDUNDANT

- **M:35-37 (M04)** — dup of M:298-305 «Huquqlar BITTA joyda» (single source: P, keep M:298 form).
- **M:200-202 (M29)** — menu groups are obvious from frontend/src/lib/role-access.ts:436,467.
- **M:215-288 (M32-M39)** — 0-qoida + 6 rules + «Boshqa himoyalar» tail duplicate docs/agents/kassa-model.md:15-86 (+K:147-159 for `ownerMoveHint`). **Single source: kassa-model.md (becomes money/cash-model.md).** Before deleting, move the code identifiers that only money.md has (endpoints `PATCH /expenses/:id/cash-ack|check`, `cash_close_id`/`voided_close_id`/`allowClosedDay`, `CashShiftService`/`deriveFromCashShift`/`penaltyStaff`) into a short «Kod xaritasi» section of cash-model.
- **.claude/rules/money.md vs kassa-model.md** — the 4-bullet «Eng ko'p buziladiganlari» repeats K rules 0/4 and M:203 (aktyor). Single source: cash-model; keep .claude/rules/money.md as the path-scoped pointer (≤ 15 lines: bullets are fine as trigger, but cite cash-model sections instead of restating `isCashierHeld` semantics). Payroll bullet stays (payroll.md owns details).
- **M:51 (M51)** — `OwnerAccountCard` paragraph repeats M:396-410.
- **M:130-136, M:152-155 (M17)** — «Ekranni o'zgartirganda KO'RIB tekshir» duplicates AGENTS.md «Ish tartibi».
- **A:307-311 (A28)**, **A:346-350 (A33)**, **A:496-499 (A51, A52)**, **A:500-504 (A53)** — code/enum/shared component obvious; A53 duplicates A:262-264.
- **A:527-529 (A55)** — duplicates docs/agents/notifications.md:233 (Aktyor — LAVOZIM + ISM).
- **A:99-104 (A10) vs payroll.md** — paysWorkDay/`collectDailyActivityDays` details live in payroll.md (cited by the doc itself); keep one pointer line.

## DECISION_WHY candidates

**ADR-1 — Kassa modeli: kassa = joy, pulni faqat kassir qabul qiladi** (2026-10-06/07): M:5-11, M:12-27 (Ilgari avtomatik kassa; `keepWithMe`), M:28-34 (bitta umumiy Rahbar kassasi), M:50-51, M:52-61 (Bank/Click har korxonada edi), K:1-11, K:121-143 (olib tashlanadigan mantiq), K:178-183 («Pul o'zimda qoldi»), M:62-78 «Ilgari ikkalasi bitta tugmada», M:86-88, M:363-374 (kassa rol bo'yicha aniqlanardi), M:381-395 (Chiqim orqali pul olish), M:449-459 («oy foydasi − olingan»), M:520-531 (Click qoldig'i cheksiz).
**ADR-2 — Moliya ekranlari: xulosa so'z bilan, raqam isbot; vazmin oq karta**: M:130-136, M:145-148, M:157-165, M:174-189 (Tarix tab → Yopilgan kunlar), M:331-339, M:351-362 (Pul qoldiqlari sahifasi), M:411-423 (MoneyHero, gradient rad), M:424-444 (bank-ilovasi uslubi), M:396-406 (Rahbar hisobi alohida).
**ADR-3 — Davomat kioski: ulash kodi, ismni tanlash yo'q, yo'nalishni server aniqlaydi**: A:22-44 («rahbar paroli planshetda»), A:45-53 (1:1 yumshoq chegara), A:54-65 (ketish o'zi yozilmaydi).
**ADR-4 — Davomat: signal, to'siq emas; joy standartda rad; ekranlar XULOSA va so'z**: A:99-134 (to'siq→2 signal), A:169-194 (strict default), A:215-239 (rol istisnosi koddan sozlamaga), A:240-250 (60 s to'siq olib tashlangan), A:267-289 (surat saqlash+muddat sozlanishi), A:90-93, A:301-306 (xaritada joy tanlash), A:358-402 (mavzu-kartalar, chip, «Oy bo'yicha», xulosa-so'z), A:440-446, A:471-476, A:482-495, A:566-573.

## Proposed files

Overview rule: every invariant lives in exactly one file; code identifiers merged from money.md into cash-model. NOTE for AGENTS.md owner: `backend/src/agent-docs.spec.ts:41-46` only checks flat `docs/agents/*.md` (sub-directories are invisible to the orphan guard, and AGENTS.md path check at :33-39 needs every cited path to exist) — new sub-dir files must be linked from AGENTS.md by full path (`docs/agents/money/places.md`), and the flat `money.md`/`kassa-model.md`/`attendance.md` should become index stubs or be removed together with the AGENTS.md rows.

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| docs/agents/money/cash-model.md (kassa-model.md + identifiers from money.md:215-297, M:203) | `backend/src/modules/ledger/**`, `backend/src/modules/expenses/**`, `backend/src/modules/payments/**`, `backend/src/modules/reports/cash-close*`, `backend/src/common/settings/company-readiness.ts` | `backend/src/modules/ledger/cash-scenarios.int.spec.ts`, `cash-integrity.spec.ts`, `backend/src/modules/expenses/expense-model.spec.ts` | ~170 (rules 0–6 + 24-row table + «Kod xaritasi» + `ownerMoveHint` o'tish) | Before any change to who may receive/give cash, expense approval states, closed-day corrections, shift handover |
| docs/agents/money/places.md (M01-M03,M05,M07,M09,M31,M40,M41,M43,M47,M54,M58-M61) | `backend/src/modules/ledger/{money-places,money-place-resolver,money-place-rules,ledger,cash-shift}*.ts`, `backend/src/entities/{money-place,money-transfer,payment,ledger-entry}.entity.ts`, `backend/src/modules/payments/**`, `frontend/src/modules/money/**` | `backend/src/modules/ledger/money-places.spec.ts`, `cash-integrity.spec.ts` | ~210 | Touching money places (kassa/rahbar kassasi/bank/Click/karta), transfers, opening balance, ledger rebuild, card/Click payment lines |
| docs/agents/money/day-close.md (M10-M12,M14,M16,M23-M28,M42) | `backend/src/modules/reports/cash-close*.ts`, `backend/src/modules/reports/payment-source.ts`, `backend/src/common/services/period-lock.service.ts`, `backend/src/entities/cash-close-record.entity.ts`, `frontend/src/pages/finance/CashClosePage.tsx`, `frontend/src/components/finance/CashClose*.tsx` | `backend/src/modules/reports/cash-close-shortage.spec.ts`, `frontend/src/modules/reports/close-day-verdict.spec.ts` | ~120 | Touching kunlik yopish, kamomad/izoh/jarima, reopen/chain, xodim qo'lidagi pul |
| docs/agents/money/owner-account.md (M15,M48,M49,M55,M56) | `backend/src/modules/ledger/owner-money.service.ts`, `backend/src/modules/reports/reports.service.ts` (cash-flow/P&L), `frontend/src/pages/finance/OwnerAccountPage.tsx`, `frontend/src/components/finance/Owner*.tsx` | `backend/src/modules/ledger/cash-integrity.spec.ts` | ~80 | Rahbar pul olish/kiritish, «olish mumkin», cash-flow/ДДС, oylik accrual displayi |
| docs/agents/money/screens.md (M13,M18,M20-M22,M26,M45,M46,M50,M53,M57) | `frontend/src/pages/finance/**`, `frontend/src/components/finance/**`, `frontend/src/modules/money/**` | `frontend/src/modules/money/money-guide.spec.ts`, `transfer-lines.spec.ts`, `frontend/src/modules/reports/close-day-verdict.spec.ts` | ~110 | Editing moliya ekranlari/yo'riqnoma/kassa tarixi (chiziladigan va yashiriladigan bloklar) |
| docs/agents/attendance/rules.md (A01,A02,A09-A15,A17-A26,A29-A32,A46,A57,A59 + A24/A26/A13 rewrites) | `backend/src/modules/attendance/attendance.service.ts`, `attendance.controller.ts`, `backend/src/common/settings/attendance-rules.ts`, `backend/src/entities/attendance-*.entity.ts`, `backend/src/modules/orders/order-{workshop,on-site,intake,delivery}.service.ts` (gate) | `backend/src/common/settings/attendance-rules.spec.ts`, `backend/src/modules/attendance/attendance-flow.spec.ts`, `backend/src/modules/payroll/daily-work-days.spec.ts` | ~230 | Any change to check-in/out rules, location verdict, work-start gate, photos/history, manager permissions |
| docs/agents/attendance/kiosk.md (A03,A05,A06,A60 + A07 fix) | `backend/src/modules/attendance/attendance-kiosk.{controller,service}.ts`, `frontend/src/pages/KioskPage.tsx`, `frontend/src/modules/attendance/api/kiosk.api.ts` | `attendance-rules.spec.ts` (`kioskStep`), `attendance-flow.spec.ts`, `frontend/src/modules/attendance/attendance.spec.ts` | ~90 | Editing the eshik oldidagi planshet: ulash, tanish, tasdiq, qayta qarash |
| docs/agents/attendance/screens-notifications.md (A16,A34,A39-A42,A44,A45,A48,A54,A56,A58,A62,A63) | `frontend/src/components/attendance/**`, `frontend/src/pages/AttendancePage.tsx`, `frontend/src/modules/attendance/**`, `backend/src/modules/attendance/attendance-notifier.service.ts` | `frontend/src/modules/attendance/attendance.spec.ts`, `frontend/src/modules/notifications/lib/notification-people.spec.ts` | ~120 | Editing Davomat sahifalari (Bugun / Oy bo'yicha / Mening davomatim) va davomat bildirishnomalari |
| docs/decisions/00NN-kassa-modeli.md … 00NN-davomat-*.md (ADR-1…4) | — | — | ~4 × 60 | Why a rule exists / which variants were rejected |
| legacy: K12 (partial), K14 | — | — | — | docs/legacy/ |

Estimated totals: money 533+183 = 716 lines -> ~690 kept across 5 files (+ ADRs, minus ~330 REDUNDANT/DECISION_WHY); attendance 592 -> ~440 across 3 files (+ ADR-3/4).
