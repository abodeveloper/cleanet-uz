# Tasdiq ro'yxati — REDUNDANT va STALE (2026-11-30 auditi)

Har band hisobotdan SO'ZMA-SO'Z olingan (manba: shu papkadagi `<guruh>.md`). Standart qaror — hisobotdagi taklif. Rad etmoqchi yoki o'zgartirmoqchi bo'lgan bandingiz ID sini yozing (masalan `B-S4: legacy emas, o'chirilsin`).

Jami: STALE 95 ta, REDUNDANT 80 ta.

## A · STALE_OR_CONTRADICTS_CODE (A-payroll.md, 11 ta)

- **A-S1** — **L217 `openWorkDays`** — claim: "Ish haqi qatori YIG'ILGAN (`openWorkDays`)". Evidence: `git grep openWorkDays` → 0 hits in backend/frontend/mobile; real state is `openRows` + `WorkOrderCards` (AccountStatementView.tsx:198, :1218). Proposal: rewrite identifier (keep collapse rule).
- **A-S2** — **L1065 `askMonth`** — claim: dialog `askMonth` asks for a day when wage type changes. Evidence: 0 hits; CompensationPlanDialog.tsx:676 `unifiedDay`, :689 `structureChanging`. Proposal: rewrite to current names.
- **A-S3** — **L1298 `settleWorkPayBeforeRatesOff`** — Evidence: 0 hits; function is `settleUnpaidWorkPay` (payroll.service.ts:4469, called :4707; spec work-rates-off-settle.spec.ts:17). Also the same behavior is already described at L498-535 (items 56-57). Proposal: rewrite name, merge with L530 unit.
- **A-S4** — **L949-964 reward-mode table ("SOZLANADI", bracket/excess, `flat` default)** — superseded by L830 and L1005 in the same doc; code always writes `FLAT` (incentives.service.ts:235,274,289,351), migration 1792270000000-IncentiveFlatOnly.ts:1-30 migrated bracket/excess. Proposal: move table to legacy/ADR; keep one line "legacy versions may carry bracket/excess; never written".
- **A-S5** — **L1195 claim key `payrollSeal:<oy>:<kun>`** — Evidence: payroll-close.scheduler.ts:139 uses `payrollSeal:${payGroup}:${period.monthKey}:${todayKey}` (and `payrollSeal:week:${from}:${todayKey}` :114); doc L1172 already says per-group. Proposal: delete L1195 bullet text, keep L1172 form.
- **A-S6** — **L339-350, L1388-1487 (monthly/avans/forecast/yakuniy hisob)** — doc's own banner (L1388-1392) says legacy; WageType.MONTHLY is "faqat tarix" (compensation-plan.entity.ts:18-20), migration 1792240000000 converted all live plans, `salariedPayoutDue` returns null unless MONTHLY (payroll.service.ts:3452-3470), `assertPaymentTypeAllowed` allows ADVANCE only for MONTHLY (:1195-1221). Code remains → move prose to `docs/legacy/payroll-monthly-advance.md`; leave 4-line pointer ("monthly plans cannot be created; code kept for old plans").
- **A-S7** — **L1417-1424 cash-shortage rationale** — claim "kassaga boshqa joydan pul qo'yish hali tizimda yo'q". Evidence: money.md describes rahbar→kassir topshirish, `money_transfers`, `OwnerMoneyService` (money.md:381-396). Proposal: rewrite rationale; behavior (warn, don't block; i18n `payroll.accounts.payDialog.cashShort` uz-latn.ts:4269) is correct.
- **A-S8** — **L25 guard path** — `modules/payroll/pay-period.spec.ts` exists only in frontend (frontend/src/modules/payroll/pay-period.spec.ts:68-79); no backend file. Proposal: write full path.
- **A-S9** — **L559 "CLAUDE.md: «Tafsilot sahifaning o'zida, oyna YO'Q»"** — points at CLAUDE.md section which now lives in this same file (L262). Proposal: replace with in-file cross-link.
- **A-S10** — **L8-9 self-reference** — "Batafsil qoidalar: docs/agents/payroll.md" inside payroll.md. Proposal: delete.
- **A-S11** — (code-comment drift, not doc) payroll-settings.entity.ts:20-22 still says rewash window = "kalendar oyi"; doc L1701 + rewash-rule-version.entity.ts:50 `window_size` are correct. Proposal: fix the entity comment when editing code.

## A · REDUNDANT (A-payroll.md, 10 ta)

- **A-R1** — L1-4, L6-9 header and self-referencing intro — AGENTS.md:113 already indexes this file.
- **A-R2** — L15-16 "Pulga tegadigan sozlama faqat `updateCompensationPlan`/`PayRateChangeService`" — AGENTS.md:89-90 (same sentence); L498-528 is the detailed owner. Keep detailed in employment-wage, AGENTS line stays as index.
- **A-R3** — L424-426 mobile row layout — mobile development paused (AGENTS.md "Mobilga yangi ish yozilmaydi"); same for mobile-only sentences at L314, L490-491, L1688, L1795-1809 ("mobil"). Keep only shared-module facts.
- **A-R4** — L1013 haydovchi o'lchovi «safar» — duplicates L810-812.
- **A-R5** — L1180-1186 MIN-of-groups window — duplicates L147-155 (`resolveOpenPeriod`); merge into one unit in account-statement.md.
- **A-R6** — L1307-1310 `1970-01-01` — duplicates L570.
- **A-R7** — L1426-1432 "Pul qayerdan berildi" — money.md:489-494 already states `employee_payments.source_place_id`, `assertUsableSource`, `defaultMoneySource`.
- **A-R8** — L663-669 local-enum `ALTER TYPE` tip — AGENTS.md "DB_SYNCHRONIZE … enum qiymati migratsiyada" (keep only the one-line command for `daily_fixed`).
- **A-R9** — L626-627, L628-652 attendance side of office pay — attendance.md already covers `paysWorkDay`/"davomat pulni kesmaydi"; keep payroll-side consumer rule, cross-link.
- **A-R10** — L530-535 vs L1293-1305: both describe `settleUnpaidWorkPay` (merge).

## B · STALE_OR_CONTRADICTS_CODE (B-logistics.md, 13 ta)

- **B-S1** — **L22 — logistics-dispatch.md:228-236 «Tartibni haydovchi tanlaydi va istalgan payt almashtiradi (`DriverRouteMode` …, tanlov `users.driver_route` da eslab qolinadi)».** Shu hujjat :209-226 («GIBRID… pastdagi «tartibni haydovchi tanlaydi» ni ALMASHTIRADI») o'zi almashtirgan. Kod: `backend/src/modules/orders/driver-route.service.ts:176-184` (`setMode` hech narsa qilmaydi, «tanlov e'tiborsiz»), `:380-389` (`loadPref` doim `DEFAULT_DRIVER_ROUTE_MODE`), `backend/src/modules/orders/trip-rules.ts:23` (`'delivery_first'`). Kod izohlari ham eskirgan (`driver-route.service.ts:60-62`, `backend/src/entities/user.entity.ts:138`). **Taklif:** rewrite — faqat qoladigan faktlar (mixed ro'yxat, `planGroupedRoute`, `stopMinutesByLeg`, kalit `phase:orderId`); `PUT /orders/driver/route/mode` «eski mobil uchun no-op» deb belgilash.
- **B-S2** — **L21/L28 — `betterMode`:** :218-220 «`betterMode` taklifi yo'q» vs :306-309 «Boshqa tartib kamroq kechiktirsa — aytiladi (`summary.betterMode`)». Kod: `backend/src/modules/orders/order-stop-route.service.ts:287,343,924` hisoblaydi (faqat `leg==='mixed'`), `frontend/src/modules/orders/utils/driver-route-plan.ts:249-256` «O'tish» faktini chizadi — lekin rejim almashtirish no-op (L22). **Taklif:** kodda `betterMode` o'lik yoki ziddiyatli — avval kod bilan hal qilish (o'chirish), keyin hujjatda bitta tasdiq; hozircha UNVERIFIED qilib belgilash.
- **B-S3** — **L19 — logistics-dispatch.md:191-201 «Kun BOSQICHLARI… `DriverFlowBar`, web va mobil».** Web: `git grep DriverFlowBar -- frontend` faqat `frontend/src/pages/tasks/DriverFlowBar.tsx:13` (importer yo'q — dead code); mobil ishlatadi (`mobile/app/(tabs)/tasks.tsx:179`). Shu hujjat :182-183 «ekrandan olib tashlangan, hook qoladi» deydi. «Keyingi manzillar tabi faqat Yo'lda bosqichida» — tur tablari olib tashlangan (:158). **Taklif:** hook (`useDriverFlow`) qoidalarini qoldirish, bar/tab tavsifini o'chirish; web `DriverFlowBar.tsx` ni kod tomondan tozalash (alohida vazifa).
- **B-S4** — **V4 — vehicles-tracking.md:13 «`/operations/logistics?view=map`»:** hozirgi marshrut `frontend/src/App.tsx:555` `operations/logistics/map` (`LogisticsMapPage`); `?view=map` faqat eski havola (`OperationsLogisticsPage.tsx:130`). Rewrite.
- **B-S5** — **V24 — vehicles-tracking.md:193-196 «`/vehicles/archive`»:** `App.tsx:559-570` da bunday marshrut yo'q; arxiv — `VehicleArchiveDialog` (`VehiclesPage.tsx:82,215`). Rewrite: «arxiv dialogi».
- **B-S6** — **V22 / V36 — «SALT turish», «Yuryapti/Turibdi», 4-raqam «dvigatel»:** shu hujjat :521-538 ularni almashtirgan va i18n tasdiqlaydi (`uz-latn.ts:239,284-287,310-311`: «Dvigatel yoniq turdi», «Harakatda», «To'xtab turibdi», `workSpan`). Rewrite eski bandlarni yangi lug'at bilan.
- **B-S7** — **V68 — vehicles-tracking.md:511-519 «tezlik (sekin/o'rta/tez)»** vs `RoutePlaybackBar.tsx:30` «1× → 4× → 12×, Sekin/O'rta/Tez ATAYLAB yo'q» (shu hujjat :584 ham shunday) va `route-playback.ts:6` (`PLAYBACK_SPEEDS`). Rewrite.
- **B-S8** — **V75 — vehicles-tracking.md:578 «avval «Xronologiya»… endi «Voqealar ro'yxati»»:** tartib (eng yangisi tepada) kodda bor (`vehicle-timeline.ts:87`), lekin i18n sarlavha hamon «Kun xronologiyasi» (`uz-latn.ts:382`) — qayta nomlash amalga oshmagan. Rewrite: nomni kodga moslash.
- **B-S9** — **V80 — vehicles-tracking.md:620-623 «Google/Yandex geokoderi pullik… ishlatilmagan»:** joy NOMI (reverse) uchun to'g'ri (`geo-place.service.ts` faqat Nominatim), lekin manzil QIDIRUVI Yandex Geocode/Places/Suggest ni ixtiyoriy kalit bilan ishlatadi (`geocode.service.ts:53-57`, `backend/.env.example:70`). Hujjatlarda Yandex geokoder qo'llanishi umuman tushuntirilmagan (G18 faqat `bbox` aytadi). Rewrite + qo'shish.
- **B-S10** — **G8 — geo-locations.md:86-88 «`enableNetworkProviderAsync`»:** kodda yo'q (mobile/ va frontend/ grep). O'chirish.
- **B-S11** — **G10 — geo-locations.md:91-92 «Reys vaqti taxminiy nuqtada ham hisoblanadi»:** `driver-route.service.ts:278-279` taxminiy nuqtali olib kelishni reysdan chiqaradi (`loose`); GIBRID (logistics :209) shuni aytadi. O'chirish yoki «faqat yetkazish».
- **B-S12** — **G21 — geo-locations.md:161-163 «Tekshirilmagan: reject yo'li …»:** sanasiz QA eslatmasi; hujjat o'rniga TODO/spec. O'chirish.
- **B-S13** — **V30 (kichik):** :256 «ikkalasi ham standartda O'CHIQ» — `vehicle-rules.ts` da 4 ta blok (`speedLimit`, afterHours, `returnToBase`, `assignment`); `assignment` (300 m / 30 min) standartda YOQIQ. Aniqlashtirish.

## B · REDUNDANT (B-logistics.md, 15 ta)

- **B-R1** — **V7 (:47-48)** «telefon JIM» — V33 (:292) bilan bir qoida, pointer. -> bir joyga.
- **B-R2** — **V37 (:347)** «Nuqtalar 30 kun» — V8 (:58-59) va V21 (:170) da bor.
- **B-R3** — **V39 (:357-362)** Traccar bazasi — `deploy/GPS-TRACKER-SERVER.md:20` va `deploy/traccar.xml:22-25`.
- **B-R4** — **V40 (:363-369)** Relay (qisman) — `deploy/GPS-TRACKER-SERVER.md:22,156`, `deploy/.env.example:44`.
- **B-R5** — **V57 (:468)** «Bir sutkadan eski jimlik» — V35 (:311) bir funksiya (`vehicleMapState`).
- **B-R6** — **V61 (:483)** `collapseTimeline` — V75 (:578) ikkinchi yarmi.
- **B-R7** — **V100 (:743)** Hududlar ekrani — fayl nomi o'zi ayon.
- **B-R8** — **V112 (:826)** `GET /vehicles/visits/order/:orderId` — `vehicle-tracking.controller.ts:399`.
- **B-R9** — **L39 (:402)** `TimeWindowBadge` matnlari — kod/i18n.
- **B-R10** — **L61 (:627)** Taxta sarlavhasi — kod/i18n.
- **B-R11** — **V25 (:197-203)** «to'rt ulash» — `docs/agents/action-permissions.md` / AGENTS.md («Sozlanadigan amal — to'rt ulash»).
- **B-R12** — **V105 (:778)** «Bir vaqtda BITTA faol manzil» — `docs/agents/workshop-flow.md:409` ham aytadi; L28 (:294) `assertNoOtherActiveStop` ni qayta tilga oladi -> T8 yagona.
- **B-R13** — **V41** «Ishdan ketdim» safar/navbat yopiladi — logistics-dispatch.md:332, :598-601 da qaytariladi (V41 yagona).
- **B-R14** — **Sex nuqtasi «yagona joy»** — vehicles-tracking.md:717 (V96), geo-locations.md:132 (G15), `docs/agents/customer-bot.md:378-382`: T15 yagona tavsif, qolganlari havola.
- **B-R15** — **V110 (:805)** haydovchi belgilagan nuqta isboti emas — G6 (:60) va `pin-source.util.ts:20-24` izohi bilan bir xil.

## C · STALE_OR_CONTRADICTS_CODE (C-ai-permissions.md, 11 ta)

- **C-S1** — **ai-assistant.md:294-302** — "19 ta tekshiruv". Kod: `AI/health/business-health.service.ts:166` `checks()` — 29 noyob id (stuck_stage, overdue_open, … lead_conversion, lead_response, missed_callbacks, loss_reason, customer_queues). Taklif: raqamni olib tashlash ("tekshiruvlar ro'yxati `checks()` da"); lead_*/customer_queues tekshiruvlarini HC fayliga qo'shish (hujjatda yo'q).
- **C-S2** — **ai-assistant.md:583-602 (+603-609)** — amallar ro'yxati to'liq emas: `ASSISTANT_ACTION_TYPES` (AI/actions/assistant-actions.ts:16-25) da `assign_driver` bor (rollar: :51; `MANAGER_ORDERS` gate assistant-action.service.ts:137; tool tavsifi assistant-tool.definitions.ts:384); hujjatda umuman tilga olinmagan. "Dastlab IKKI amal edi" ham tarixiy. Taklif: AC fayliga to'liq 9 ta amal jadvali (kod+rol+gate) yozish.
- **C-S3** — **ai-assistant.md:130-140 / 181** — `PlatformAiTasksCard` komponenti kodda yo'q: AI ishlari bo'limi `frontend/src/components/platform/PlatformAiTab.tsx` ichida (grep `AiTaskChoice` L34,210,591,699). Taklif: nomni `PlatformAiTab` ga to'g'rilash.
- **C-S4** — **ai-assistant.md:154** — "bitta `OverrideRow` naqshi": `OverrideRow` nomi faqat role-pay.ts:214 (`ServiceRateOverrideRow`, boshqa narsa); `CompanyAiCard.tsx` da topilmadi. Taklif: iborani o'chirish.
- **C-S5** — **ai-assistant.md:~64** — "jurnal (`ai_assistant_logs`) bir haftada tozalanadi": muddat `platform_settings.ai_assistant_log_retention_days` (default 7, sozlanadi, 0 = tozalanmaydi — platform-settings.entity.ts:329; ai-assistant-log.service.ts:120-125). Taklif: "default 7 kun, platforma sozlamasi" deb yozish.
- **C-S6** — **ai-assistant.md:760** — "Keyingi bosqich: pul amallari (qaror kerak)" — status eslatma, kodda pul amali yo'q (assistant-actions.ts). Taklif: ADR ga ko'chirish ("pul amallari ochiq savol") yoki o'chirish.
- **C-S7** — **ai-assistant.md:794-800** — "Ikkala guard ham build (prebuild) …" to'g'ri, lekin `rich-ui-sync.spec.ts` (A49) frontend `npm test` da, backend prebuild ro'yxatida emas (`test:ai-sync` regex `.*-sync\.spec\.ts`, faqat `backend/src/modules/ai-assistant/` ichida). Taklif: qaysi guard qayerda ishlashini aniq yozish.
- **C-S8** — **action-permissions.md:70-77** — "«Omborda» … `warehouse_location IS NOT NULL AND workshop_released_at IS NULL`": kod `stored_at` + `workshop_released_at` (backend/src/modules/orders/order-query.service.ts:3124-3135, izohda "Belgi `warehouse_location` EMAS, `stored_at`"). Hujjatning o'zi ichida ham zid: docs/agents/workshop-flow.md:528. Taklif: rewrite → `stored_at`.
- **C-S9** — **action-permissions.md:63-68** — "`audit-format.ts`" noaniq: haqiqiy fayl `frontend/src/pages/company-detail/audit-format.ts:23-24` (eski kodlarni o'qiydi). Backenddagi `assistant-audit-format.ts` boshqa. Taklif: to'liq yo'l.
- **C-S10** — **action-permissions.md:31-40** — "Beshta amal … qolgan to'qqiztasi" — 5 ta `manager_*` ✓ (action-permissions.ts:96-100), "to'qqiztasi" tekshirilmadi: UNVERIFIED; guruhlar soni 8 ✓.
- **C-S11** — **internal-rules.md:117-118 / 94-96** — "Mobil faqat o'qiydi": `mobile/app/rules.tsx` bor, lekin mobil ishlab chiqish to'xtatilgan (AGENTS:"Mobilga yangi ish yozilmaydi") — qarama-qarshilik emas, faqat status; mobile/ qoidalarini `docs/agents/mobile.md` ga yig'ish.

## C · REDUNDANT (C-ai-permissions.md, 10 ta)

- **C-R1** — ai-assistant.md:5-27 (A1-A4) — `.claude/rules/ai-knowledge.md:13-25` aynan shu to'rt qoidani (faktlar avto, tushuntirish qo'lda, enum ro'yxati, guard + `test:ai-sync`) takrorlaydi. Qoldirish: KS faylda faqat RULE ga havola + RULE da yo'q chuqur tafsilot (system-facts mexanikasi).
- **C-R2** — ai-assistant.md:775-779 va 794-800 (A74, A77) — RULE:19-21 va RULE:23-25. Yagona uy — RULE (path-scoped, avtomatik yuklanadi).
- **C-R3** — ai-assistant.md:18-23 "yangi amal → kim qila oladi" ↔ RULE:22 va action-permissions.md:27 (4-band).
- **C-R4** — internal-rules.md:48-52 (R7) ↔ action-permissions.md:47-53 (P4) ↔ workshop-flow.md:570 ↔ AGENTS "Matnda rol nomi yozilmaydi": yagona uy PERM.
- **C-R5** — internal-rules.md:85-87 (R12): RULES_EDIT — PERM P2 (to'rt ulash) ostida; katalogda action-permissions.ts:72.
- **C-R6** — action-permissions.md:78-80, 93-105 ↔ workshop-flow.md:341-351 (ombor izlari/olib berish sanasi) va :383 (pending_storage ↔ in_storage): ombor bo'limi qoidalarini bitta uyga yig'ish.
- **C-R7** — ai-assistant.md:371-390 (topilma matni) — umumiy matn qoidalari (raqam, davr, «№») `.claude/skills/cleanet-copy` va AGENTS (buyurtma raqami) bilan kesishadi; AI-ga xos qismi (sinceText, trend yorlig'i) qoladi.
- **C-R8** — ai-assistant.md:445-470 (tool ro'yxati: nomi, ma'nosi) — `AI/tools/assistant-tool.definitions.ts` (tool tavsiflari) ko'rsatadi; invariantlar (manba ekran servislaridan; faqat rahbar/menejer) qoladi.
- **C-R9** — ai-assistant.md:733-760 (xato turi, /assistant sahifasi o'lchamlari "4.1rem", ✏️ ↻) — UI detali, kod/komponentlar ko'rsatadi.
- **C-R10** — ai-assistant.md:689-695 oxirgi gap (qorong'i rejim `ring-1 ring-border`) — bildirishnomalar paneli UI, `docs/agents/notifications.md` yoki kod.

## D · STALE_OR_CONTRADICTS_CODE (D-orders-workshop.md, 10 ta)

- **D-S1** — **wf:36-37** «`ITEM_LABEL_REISSUE` (default rahbar + menejer)» — `action-permissions.ts:145-148`: `defaultRoles: [COMPANY_ADMIN]`, assignable MANAGER/OPERATOR; menejer standartda o'chiq (manager group `:221`). Proposal: rewrite to «default faqat rahbar; menejer/operatorga sozlamadan».
- **D-S2** — **wf:378-420 (Haydovchi bo'limlari)** — «tab tartibi», «Menda/Mashinada tablari», «tarix tablari son ko'rsatmaydi». Code: `fe:pages/TasksPage.tsx:44-52` (driver → `DriverNowView`, no tabs), `fe:pages/tasks/DriverNowView.tsx`; `logistics-dispatch.md:158-170` states «tur tablari YO'Q». Backend `stage` filters (`pool/assigned/en_route/in_van`, `order-query.service.ts:1670`) remain. Proposal: keep stage-boundary semantics (pickup_in_van_at, workshop_released_at) in T3, delete tab-order/tab-count prose; point to logistics-dispatch.md.
- **D-S3** — **wf:696-703 (Rahbar ro'yxati uch daraja)** — omits blocker `cashier` and optional `workshop_location` (`company-readiness.ts:126-137, 229-258`); text says optional = Click, bot, haydovchi only. Proposal: rewrite to «keys/levels: see `READINESS_KEYS`; cashier is a blocker (kassa-model.md 0-qoida)».
- **D-S4** — **or:236-240** «ORDER_MARK_URGENT … kassirga ham berish mumkin» — `action-permissions.ts:128-133`: assignable = MANAGER, OPERATOR, DRIVER; kassir yo'q («kassir kerak emas»). Proposal: rewrite.
- **D-S5** — **or:242-249 (### UI)** — «tez-filtr chiplari Hammasi|Shoshilinch|Tezkor|Kechikkan» is superseded by the three-axis section in the same doc (or:181-187) and `OrdersPage.tsx:375` («oddiy tanlov»). Delete chip bullet; keep OrderBadges/OrderHighlightStrip line and `?urgent=true` (works: OrdersPage.tsx:198-211).
- **D-S6** — **or:251-265** module table — lists 7 services; `ls` shows also `order-label`, `order-contract`, `driver-route`, `driver-trip`, `order-stop-route`. Also «10 800 qator»/«63 → 18» are historical. Proposal: add the 5 rows, drop the measurements to ADR.
- **D-S7** — **or:317-322** «expenses.order_item_id / payroll_adjustments.order_item_id bog'laydi» — superseded by or:561 and `expense.entity.ts:43-45` («`order_item_id` ataylab saqlanadi (eski yozuvlar)»); `loss_case_id` is the live link. Proposal: delete (keep only #169).
- **D-S8** — **or:21-28** (imprecision) — `queueRank` encodes only urgent → express → standard (3 ranks, `order-queue-rank.util.ts:22-26`); «kechikkan → bugun → eng yaqin muddat» is `applyQueueDeadlineOrder` (`order-query.service.ts:3246`). Proposal: rewrite to name both functions.
- **D-S9** — **wf:2/wf:288 (cross-refs to CLAUDE.md)** — «CLAUDE.md dagi «tezkor ≠ shoshilinch»» now lives in orders.md (T7); update pointer. Also wf:641 «Batafsil: «Buyurtma turi, shoshilinch va va'da»» → T8.
- **D-S10** — **wf:60 `isLabelCode`** — real function `isLabelCodeShape` (`item-label-rules.ts:79`); wf:111 (`Begona QR serverga bormaydi…(isLabelCode)`). Proposal: fix name.

## D · REDUNDANT (D-orders-workshop.md, 11 ta)

- **D-R1** — wf:264-267, wf:661-662 — UI-path lines duplicate conventions.md («Ish qoidalari» besh bo'lim) → drop.
- **D-R2** — wf:330-340, wf:341-350 — ombor «jismoniy holat» + «REJALASHTIRISH olib qo'ymaydi» already in **action-permissions.md:70-91** (same facts: `warehouse_location IS NOT NULL AND workshop_released_at IS NULL`, RETRIEVED_FROM_STORAGE on release). Pick ONE home (T5) and delete the other; action-permissions.md should keep only `WAREHOUSE_DISPATCH` and the `warehouse-sections` bo'limlar rule if desired (flag to coordinator: that file is not mine).
- **D-R3** — wf:404-407 — «Hozir» soni → logistics-dispatch.md:182-186.
- **D-R4** — wf:408-420 — `assertNoOtherActiveStop` / bitta faol manzil → logistics-dispatch.md («Bir vaqtda BITTA faol manzil», `findActiveStopRows`). Verified code `order-support.service.ts` + `active-stop.query.ts`.
- **D-R5** — wf:592-597 ombor bloki ≈ wf:351-377.
- **D-R6** — wf:599-601, or:474-478, or:606-609 — guard lists → header «Guard specs».
- **D-R7** — wf:603 «qaror serverda» generic → AGENTS.md «Qaror SERVERDA» (keep only the @IsNotEmpty trap).
- **D-R8** — or:89 (≈ or:113-116), or:153-154 (absence of removed keys), or:213-214, or:446-450, or:491-493 (ORDER_ITEM_REMOVE in action catalog), or:579-583 (LOSS_RESOLVE in catalog), or:600-605 (mobile frozen — AGENTS.md, mobile.md).
- **D-R9** — or:323-327 duplicates or:528-531.
- **D-R10** — wf:725-730 mobile readiness path → mobile.md / frozen.
- **D-R11** — Matnda rol nomlanmaydi (wf:~570) → AGENTS.md «Matnda rol nomi yozilmaydi» + action-permissions.md:50-53.

## E · STALE_OR_CONTRADICTS_CODE (E-customer-sms.md, 17 ta)

- **E-S1** — **customer-cabinet.md (mehmon rejimi, ~l.21):** «u bilan FAQAT beshta ochiq endpoint: me, catalog, locale, geo/search, geo/reverse» — `backend/src/modules/customer-app/customer-app.spec.ts:190-199` mehmon uchun 10 yo'l (announcements, announcements/:id, announcements/:id/seen, catalog, geo/reverse, geo/search, locale, me, telegram/link/code, telegram/link/verify). Taklif: rewrite — «ruxsat ro'yxati guard'da», raqamni yozma.
- **E-S2** — **sms-kabinet-web.md:242-244 (guard):** «tokensiz faqat to'rt kirish yo'li» — `customer-app.spec.ts:171-176` oltita (`login/code, login/telegram, login/telegram/poll, login/verify, session, web`). Rewrite.
- **E-S3** — **customer-bot.md:332 (Portfolio):** «menyuda «🖼 Ishlarimiz» (Narxlar yonida, qatorda 2 ta)» — `telegram-customer-copy.ts:179-181` «Ishlarimiz menyuda EMAS — «Narxlar» xabari ostida»; `customerKeyboard` (:177-190) da WORKS tugmasi yo'q; shu doc :80 to'g'ri aytadi. Rewrite.
- **E-S4** — **customer-cabinet.md:~259 / :274:** «Hozir qo'shadi faqat xodim … (Kabinet «Profil → Oila a'zolari»)» — mijoz kod bilan qo'shadi (`customer-app.controller.ts:407-418`, `customer-app-login.int.spec.ts:112`), alohida «Oila a'zosi» bo'limi olib tashlangan (shu doc «2026-11-28»). Rewrite.
- **E-S5** — **customer-cabinet.md:190 («to'rtta» til):** `telegram-locale.ts:22` `APP_LOCALES` = uz, ru, uz-cyrl, uz-new, en (5). Shu doc :202 `uz-new` ni qo'shadi. Rewrite.
- **E-S6** — **customer-cabinet.md:~125 (Til — uz/ru):** yuqoridagi bilan; menyu «Men» → «Profil» (doc :112 o'zi); kirish qismi (l.5-10) «Men (o'rtada +)» eskirgan.
- **E-S7** — **customer-cabinet.md:~204 (Manzillarim «yangi jadvalsiz»):** `entities/customer-address.entity.ts:14` jadval bor, doc :204 o'zi `customer_addresses` deydi. Delete eski gap.
- **E-S8** — **customer-cabinet.md:5-10 («bildirishnomalar chatda qoladi»):** ALMASHTIRILGAN «Xabarlar» lentasi bilan (`customer-feed.service.ts:13,141`). Rewrite intro.
- **E-S9** — **customer-bot.md:431-436 (3-bosqich «hozircha qilma»):** jonli operator yozishmasi bor — `telegram-chat.service.ts:45,253`; doc :583-596. Sarlavha «hech narsa yozmaydi» ham AI murojaat/handoff yozishi bilan mos emas. Rewrite.
- **E-S10** — **customer-bot.md:573:** «Jonli sinov production'da…» — vaqtinchalik status, UNVERIFIED. Delete.
- **E-S11** — **customer-cabinet.md «ca-preview» (~l.236):** `frontend/src/ca-preview.*` yo'q (git ls-files). Delete.
- **E-S12** — **sms-kabinet-web.md:123:** «Test hisobda faqat … production shartnoma … tasdig'idan keyin» — holat eskirgan (shartnoma 24.11, promo yuborilmoqda). UNVERIFIED -> tekshirib legacy.
- **E-S13** — **eskiz-sms-rules.md:129:** «Reklama yo'li (yuqorida) qurilguncha — umuman yo'q» — yo'l qurilgan (`modules/promo-sms`). Rewrite tense.
- **E-S14** — **sms-kabinet-web.md:92 «VAQTINCHA SINOV — OLIB TASHLANSIN»:** kod hamon bor (`customer-sms.ts:519`, default YOQIQ). Hujjat to'g'ri, lekin bu — ochiq TODO; `customer-sms.service.ts:60` log matni `=1` deydi (nomuvofiq). Rewrite: «Ochiq texnik qarz» bo'limiga, ADR emas.
- **E-S15** — **customer-bot.md:117 («Til tugmasi menyuda emas»):** faqat bog'langan mijoz; `prospectKeyboard` da `LANGUAGE` bor (`telegram-customer-copy.ts:206-212`). Aniqlashtir.
- **E-S16** — **customer-bot.md:91:** «Guard: … Guard: … Quyidagi qoida endi STATUS BILDIRISHNOMALARIGA:» — tahrir qoldig'i, kontekst yo'q. Rewrite.
- **E-S17** — **customer-bot.md:124 (migratsiya eksport qoidasi):** kodi to'g'ri (`migration-exports.spec.ts`), lekin soha noto'g'ri — conventions/db hujjatiga ko'chiring.

## E · REDUNDANT (E-customer-sms.md, 13 ta)

- **E-R1** — B25 — «Bitta 1–5 shkala hamma joyda» = B23 («Natijalar … 1–5, rozi=4–5»); bir qoida.
- **E-R2** — B49 — `contact-links-form.ts` web/mobil: fayl nomi koddan; mobil to'xtatilgan (AGENTS.md).
- **E-R3** — B50/C24 — Kabinet «Aloqa» ikonkalari: customer-cabinet.md:240 da ham; bitta nusxa.
- **E-R4** — B79, B84 — `ai:dialogs` ikki marta (B53 da bor).
- **E-R5** — S1, S2 — sms-kabinet-web.md:7-31: butun abzas eskiz-sms-rules.md:16-117/118-135 dagi qoidalarni takrorlaydi (reklama, rozilik, balans, xabarnoma, xizmat yo'li taqiqi).
- **E-R6** — E6 — eskiz-sms-rules.md:94 «Rozilik qayerda so'raladi» = sms-kabinet-web.md:7 («so'raladi: botda yuqori bahodan keyin…»).
- **E-R7** — S13 — parol kodi limit (5) S4 da.
- **E-R8** — S17 — «Bitta o'chirgich» S11 da.
- **E-R9** — Eskiz moderatsiya yo'riqnomasi sub-bullet S5 (sms-kabinet-web.md:~55) = eskiz-sms-rules.md:173-181.
- **E-R10** — B40 / B41 — `customerTotals`/`withPendingWaivers` workshop-flow.md:82 da bir qatorda ham.
- **E-R11** — B43 — «sex nuqtasi yagona joy» geo-locations.md:133 da ham.
- **E-R12** — B71 — `leadNeedOf` leads-inbox.md:360 da ham (qisqa).
- **E-R13** — AGENTS.md/conventions: B4 qismidagi «defaultlar bugungi xatti-harakat» (umumiy qoida CLAUDE.md'dan AGENTS/conventions'ga).

## F · STALE_OR_CONTRADICTS_CODE (F-leads-notifications.md, 14 ta)

- **F-S1** — **n:102-109 (N-19)** «Ikonka: `NotificationBell.tsx` `TYPE_ICON`». Kod: `TYPE_ICON` — `frontend/src/modules/notifications/notification-icons.ts:94`. Proposal: rewrite yo'l.
- **F-S2** — **n:224-225 (N-42)** «SMS — Eskiz… (pastda «SMS — Eskiz.uz»)». Bu hujjatda bunday bo'lim yo'q; endi `docs/agents/sms-kabinet-web.md`. Proposal: delete.
- **F-S3** — **n:360-361 (N-65)** «SMS faqat to'rt shablonda». Kod: `CUSTOMER_SMS_KINDS` 12 tur (`customer-sms.ts:47-59`). Proposal: rewrite → «faqat `customer-sms.ts` shablonlari» + havola.
- **F-S4** — **l:43-45 (L-10)** Ochiq ro'yxat tartibi / `counts.due`; superseded: `INBOX_VIEWS` (`request-inbox.ts:30`), badge `inboxCounts` (`order-requests.service.ts:1025-1046`). Proposal: delete.
- **F-S5** — **l:228-234 (L-40)** «`LeadFunnelSection` … «Hisobotlar → Mijozlar» ichida». Komponent yo'q; `/reports/customers` → `/customer-results` (`App.tsx:493`); `lead-funnel` endpoint bor (`reports.controller.ts:229`). Proposal: rewrite (voronka qoidalari L4 da, joyi «Natijalar»).
- **F-S6** — **l:235-238 (L-41)** Menyu ro'yxati to'liq emas: guruhda E'lonlar va SMS xabarnoma ham (`role-access.ts:510-518`). Proposal: rewrite.
- **F-S7** — **l:364-374 (L-52)** «Menda», «Jarayonda (… gacha Hammasi ochiq)» ko'rinishlari; kodda `waiting, due, later, ai, working, closed` (`request-inbox.ts:30-37`), `request-inbox.ts:19` «Menda … olib tashlangan». Hujjat o'z L-46 bilan zid. Proposal: delete/merge.
- **F-S8** — **l:436-448 (L-59)** «Ro'yxat | Jamoa» vs l:497 «Ro'yxat | Bosqichlar | Jamoa» (`InboxBoardView`, `InboxTeamView`, controller `board`/`inbox/team`). Proposal: bitta variantga keltir.
- **F-S9** — **l:521-527 (L-63)** «Yangi buyurtma» menyu bandi → «Mijoz bilan aloqa»; o'zi «2026-11-21 dan menyuda YO'Q». Proposal: delete.
- **F-S10** — **l:537-539 (L-64)** «Hali YO'Q: … odam kartalarini birlashtirish» — bor (`order-requests.controller.ts:353`, customers merge). Proposal: delete.
- **F-S11** — **l:568-569 (L-65)** «Instagram Direct'ga yozganlar aniqlanmaydi — Meta (3-bosqich)» — referral bilan hal (l:572, `marketing-attribution.ts:117`). Proposal: rewrite.
- **F-S12** — **l:147-148 (L-30)** `LEAD_MARKETING_CONTEXT.md` — fayl endi `docs/legacy/lead-marketing-context.md`. Proposal: havolani yangila yoki o'chir.
- **F-S13** — **l:22, 64 (L-17)** «mijozga «#N buyurtma ochildi»» — loyihada «№ N» (CLAUDE.md: buyurtma raqami). Proposal: matnni «№ N» ga.
- **F-S14** — **l:142-143 (L-29)** «Jonli Zadarma bilan sinalmagan» — holat izohi, tekshirib bo'lmaydi. Proposal: delete.

## F · REDUNDANT (F-leads-notifications.md, 6 ta)

- **F-R1** — N-20, N-45, N-47, N-48, N-49, N-51, N-55 (+N-53 qisman): `.claude/skills/cleanet-copy/SKILL.md` (:28-29, :33-36, :90-96, :128) da bor. Variant: qoidalarni N4 da qoldirib skill'dan havola qil, yoki skill'ni yagona manba qil (zero-overlap: bittasini tanla).
- **F-R2** — L-13, L-15, L-54, L-56: sof UI tafsiloti — komponent nomi/kod ko'rsatadi (`OutcomeOptionGrid`, `request-parts.tsx`).
- **F-R3** — L-17 ← N-61/L-4 (shu xabar); L-19 ← L-47 (forLead).
- **F-R4** — L-26 ↔ L-49 (`order_request_slow` ikki joyda); L-48 ↔ L-79 (AI jim — ikki joyda) — birlashtirish.
- **F-R5** — N-8/N-10/N-16/N-21/N-67 — guard qatorlari: har fayl boshidagi «Guard specs:» ga ko'chiriladi.
- **F-R6** — AI-lead_results (L-43) qisman `docs/agents/ai-assistant.md` ga tegishli — dup tekshirilsin (UNVERIFIED).

## G · STALE_OR_CONTRADICTS_CODE (G-money-attendance.md, 12 ta)

- **G-S1** — **M:43-45 (M06)** — claim: «Kun yopishda bir nechta rahbar bo'lsa «Qaysi rahbarga» tanlanadi (`handoverToPlaceId`)». Code: `handoverToPlaceId`/`handoverAmount` only declared in `SaveCashCloseInput` (backend/src/modules/reports/cash-close.service.ts:62-63), never read; M:75-77 itself says they are ignored. Proposal: delete the bullet; keep only the «DTO'da qoldi, e'tiborga olinmaydi» note in D.
- **G-S2** — **M:351-407 (M46, M50)** — claim: «Qarzlar» qatori = `CashboxDebts`. Code: `CashboxDebts` has 0 hits in backend/frontend/mobile; debts now rendered in `frontend/src/components/finance/OwnerAccountCard.tsx:61` (`cashboxes.debts.fromCustomers`). Proposal: rewrite identifier to `OwnerAccountCard`; `LedgerHealth` (components/finance/LedgerHealth.tsx) and `/finance/ledger` redirect (App.tsx:448-450) are correct.
- **G-S3** — **K:36 (K04)** — heading «Besh qoida» lists rules 1–6; M:215 calls it «OLTI qoida». Proposal: rename to «Olti qoida (1–6)».
- **G-S4** — **K:121-143 (K12)** — «Olib tashlanadi: `pendingCashOut`…, `awaiting_cash_ack`» is a migration plan. `pendingCashOut` is gone (asserted absent, cash-integrity.spec.ts:38); `awaiting_cash_ack` 0 hits. Proposal: move to ADR-1; keep only K:141-143 status names in C.
- **G-S5** — **K:165-174 (K14)** — «Ish tartibi»: step 5 says «21 holat» but table has 24 rows (K:92-117) and all steps are done. Proposal: legacy.
- **G-S6** — **A:87 (A07)** — «Tasdiq ekrani (`KioskConfirm`)»: no such frontend component (only `KioskConfirmDto` backend, attendance-kiosk.controller.ts:22); confirm is a state of `frontend/src/pages/KioskPage.tsx:32`. Proposal: rewrite to `KioskPage` «confirm» qadami.
- **G-S7** — **A:135-160 (A13)** — «TO'SILADI faqat … sakkiz joy … claimPickup» and guard «aynan shu sakkiz joy». backend/src/modules/attendance/attendance-flow.spec.ts:255-275 lists NINE (adds `['order-delivery','claimDelivery']`). Proposal: rewrite list to nine.
- **G-S8** — **A:267-289 (A24)** — photo endpoint `GET /attendance/records/:id/photo/:side`. Code: `@Get('photos/:id')` (attendance.controller.ts:204), client `/attendance/photos/${photoId}` (frontend/src/modules/attendance/api/attendance.api.ts:69). Proposal: rewrite endpoint.
- **G-S9** — **A:295-300 (A26)** — «Hozircha qat'iy rollar, sozlanadigan amal emas». Code: manual correction, review and staff schedule are `@ManagerGate(COMPANY_ACTIONS.MANAGER_ATTENDANCE)` (attendance.controller.ts:178-181, 187-190, 228-231; action-permissions.ts:100,183) — menejer yozish huquqi sozlanadi. Proposal: rewrite; reads (`today`, `timesheet`, `history`, `photos`, `staff/:userId`) remain `@Roles(admin, manager)`; also `canManageAttendance` (role-access.ts:887) is only the read/menu check.
- **G-S10** — **A:331-334 (A31)** — «Suratlar faqat muddat (90 kun) bo'yicha o'chiriladi» contradicts A:267 (muddat 7–365, default 90: attendance-rules.ts:157, company.entity.ts:447). Proposal: say «korxona muddati».
- **G-S11** — **A:90-93 (A08)** — «Suratning 90 kun saqlanishi…» same staleness (muddat endi sozlanadi). Proposal: ADR-4 only.
- **G-S12** — **A:99 vs A:135 (A10)** — heading «Davomat ishni TO'SMAYDI» is superseded by opt-in `requireCheckIn` gate (attendance-rules.spec.ts:598-614). Proposal: reword «standartda to'smaydi; korxona yoqsa — A13».

## G · REDUNDANT (G-money-attendance.md, 9 ta)

- **G-R1** — **M:35-37 (M04)** — dup of M:298-305 «Huquqlar BITTA joyda» (single source: P, keep M:298 form).
- **G-R2** — **M:200-202 (M29)** — menu groups are obvious from frontend/src/lib/role-access.ts:436,467.
- **G-R3** — **M:215-288 (M32-M39)** — 0-qoida + 6 rules + «Boshqa himoyalar» tail duplicate docs/agents/kassa-model.md:15-86 (+K:147-159 for `ownerMoveHint`). **Single source: kassa-model.md (becomes money/cash-model.md).** Before deleting, move the code identifiers that only money.md has (endpoints `PATCH /expenses/:id/cash-ack|check`, `cash_close_id`/`voided_close_id`/`allowClosedDay`, `CashShiftService`/`deriveFromCashShift`/`penaltyStaff`) into a short «Kod xaritasi» section of cash-model.
- **G-R4** — **.claude/rules/money.md vs kassa-model.md** — the 4-bullet «Eng ko'p buziladiganlari» repeats K rules 0/4 and M:203 (aktyor). Single source: cash-model; keep .claude/rules/money.md as the path-scoped pointer (≤ 15 lines: bullets are fine as trigger, but cite cash-model sections instead of restating `isCashierHeld` semantics). Payroll bullet stays (payroll.md owns details).
- **G-R5** — **M:51 (M51)** — `OwnerAccountCard` paragraph repeats M:396-410.
- **G-R6** — **M:130-136, M:152-155 (M17)** — «Ekranni o'zgartirganda KO'RIB tekshir» duplicates AGENTS.md «Ish tartibi».
- **G-R7** — **A:307-311 (A28)**, **A:346-350 (A33)**, **A:496-499 (A51, A52)**, **A:500-504 (A53)** — code/enum/shared component obvious; A53 duplicates A:262-264.
- **G-R8** — **A:527-529 (A55)** — duplicates docs/agents/notifications.md:233 (Aktyor — LAVOZIM + ISM).
- **G-R9** — **A:99-104 (A10) vs payroll.md** — paysWorkDay/`collectDailyActivityDays` details live in payroll.md (cited by the doc itself); keep one pointer line.

## H · STALE_OR_CONTRADICTS_CODE (H-auth-conventions-platform.md, 7 ta)

- **H-S1** — **mob:19-21** «backend shartnomasi yoki menyu o'zgarsa web va mobil BIR VAQTDA yangilanadi» — shu faylning mob:7-11 («mobilni qo'lda to'g'rilash ham shart emas») va AGENTS.md («Mobilga yangi ish yozilmaydi») supersedes. Taklif: o'chirish.
- **H-S2** — **mob:29-32** (`useRealtimeStream.ts`) — fayl endi `frontend/src/modules/notifications/hooks/useRealtimeStream.tsx`; `useAuthMutations.ts` o'z joyida. Xuddi shu eskirgan nom `mobile/AGENTS.md:42` va `mobile/metro.config.js:28` da ham. Taklif: bitta joyda (mobile/AGENTS.md) `.tsx` ga to'g'rilash, mobile.md dan o'chirish.
- **H-S3** — **auth:44-46** `FacePhotoDialog` — kodda yo'q; haqiqiy `frontend/src/components/face-auth/FacePhotoLightbox.tsx` (useStaffFace.tsx:87). Endpoint `GET /face-auth/users/:id/photo` → kodda `users/:userId/photo` (face-auth.controller.ts:93). Taklif: nomni to'g'rilash (kichik).
- **H-S4** — **conv:20-24** «Docker compose loyiha nomi ham `cleanet` (volume `cleanet_uploads`)» — faqat `deploy/docker-compose.yml:14 name: cleanet`; ildizdagi `docker-compose.yml` da `name:` yo'q (konteyner `cleanet-postgres`, DB `cleanet_erp`); `cleanet_uploads` literal emas. Taklif: «deploy/docker-compose.yml» deb aniqlashtirish.
- **H-S5** — **conv:33-39** «hamma tilda, hamma ekranda, Telegram/push va AI» — SMS istisno (`backend/src/modules/sms/customer-sms.ts:150 smsOrderNo` → «#12434»; AGENTS.md buni aytadi, bu paragraf aytmaydi). Taklif: istisnoni qo'shib qayta yozish.
- **H-S6** — **conv:57-59** «qo'lda yozilgan «so'm» li kod joylari hali eski» — o'tkinchi TODO (sanasi/soni yo'q; UNVERIFIED). Taklif: aniq ro'yxat bilan issue yoki o'chirish.
- **H-S7** — (Zaif) **auth:217-221** legacy-token ustuni: kod hamon o'qiydi (jwt.strategy.ts:71,93; sessions.service.ts:246), lekin hujjat o'zi «ortiqcha bo'ladi» deydi — token TTL 7d (jwt.config.ts:44). Taklif: ACTIVE_REFERENCE sifatida qisqartirish; tozalash alohida topshiriq.

## H · REDUNDANT (H-auth-conventions-platform.md, 6 ta)

- **H-R1** — conv:6 → AGENTS.md:3. conv:26 → AGENTS.md «Tuzilma». conv:40 → AGENTS.md «Matn o'zbekcha». conv:72 → mobile/AGENTS.md:113-114 (generik). conv:200 → AGENTS.md «Ish tartibi» (headless skrinshot, reduced-motion).
- **H-R2** — conv:113 → docs/agents/leads-inbox.md:51,348 («Murojaatlar — BITTA joyi»).
- **H-R3** — conv:151 (domen→rasm ro'yxati) → kodning o'zi: `frontend/src/components/illustrations/scene-rules.ts` (`emptyDomainFor`, `DOMAIN_PREFIXES`) + scene-rules.spec.ts.
- **H-R4** — pl:27 (resize-image) → `frontend/src/lib/resize-image.ts` kodining o'zi.
- **H-R5** — **Yagona manba (AGENTS.md ↔ conv):** «№ 12» — tafsil `ui/i18n-brand.md` da, AGENTS.md da bir qator + havola; «uz-New fayli yo'q / to'rt lokal / `t()` defaultValue» — tafsil `ui/i18n-brand.md`, AGENTS.md da qisqa. `InfoCallout` AGENTS.md da YO'Q (dublikat emas, faqat `ui/ui-components.md` da). Auth: AGENTS.md «Yuz modellari repoda yo'q» ↔ auth:136-141 → qolsin auth da, AGENTS.md bir qator.
- **H-R6** — **mobile.md ↔ mobile/AGENTS.md (barchasi mobile/AGENTS.md da to'liqroq):**
