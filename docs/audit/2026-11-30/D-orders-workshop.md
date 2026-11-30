# Audit D — docs/agents/workshop-flow.md (738 l.) + docs/agents/orders.md (634 l.)

Prefixes: `be:` = `backend/src/`, `fe:` = `frontend/src/`. Source column: `wf` = workshop-flow.md, `or` = orders.md. Targets are listed in "Proposed files" (T1..T11). Spec existence for every cited guard was checked with `git ls-files`.

## Audit

| # | Source | Unit | Bucket | Evidence | Target | Notes |
|---|---|---|---|---|---|---|
| 1 | wf:5-16 | Yorliq yoqilsa majburiy, `required()` | ACTIVE_INVARIANT | be:modules/orders/order-label.service.ts:86-95 (created_at / picked_up_at / status IN pending,in_transit,pending_intake) | T1 | +why ("foydalanuvchi topgan") |
| 2 | wf:18-27 | «Kodsiz davom etish» YO'Q, label_code | ACTIVE_INVARIANT | be:modules/orders/item-label-rules.ts:14-15 (alphabet, len 6); be:entities/order-item.entity.ts:52 (select:false); be:entities/company.entity.ts:322-326 (limit 10 / window 10) | T1 | +why. `isLabelCode` → real name `isLabelCodeShape` (item-label-rules.ts:79) |
| 3 | wf:29-39 | Qayta chop etish, yangi kod (reissue) | ACTIVE_INVARIANT | be:common/permissions/action-permissions.ts:145-148; be:modules/orders/item-label-rules.ts:79 | T1 | +why. Sub-claim "default rahbar + menejer" is STALE (see STALE list #1) |
| 4 | wf:41-51 | Haydovchi yorliqni mijoz uyida chiqaradi | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:1476 (pickup-scan endpoint kept), :1488 (labels/skip); fe: no UI caller of pickup-scan (only `pickupScanned` type, modules/item-labels/types.ts:10) | T1 | +why; `assertPickupReady`, `label_skipped_at` (entities/order-item.entity.ts:78) |
| 5 | wf:53-64 | Ikki yorliq (qabul / yakuniy) tuzilishi | ACTIVE_REFERENCE | fe:lib/print-item-labels.tsx:141-150 (BRAND_FONT Inter, @page 58x60) | T2 | +why (many "rad etilgan" variants) |
| 6 | wf:66-76 | Buyurtma cheki (58×60) | ACTIVE_REFERENCE | fe:lib/print-item-labels.tsx:40 printDate, :51 typeset, :227 summaryLinesHtml; be:modules/customer-app/customer-app.service.ts:87-92 customerTotals | T2 | +why (chek so'zlari rad etilgan ro'yxati) |
| 7 | wf:77-86 | Buyurtma yorlig'i (sexdan berishda) | ACTIVE_REFERENCE | be:modules/orders/orders.controller.ts:1556 (order-summary) | T2 | +why |
| 8 | wf:87-98 | Bosqichlar — ISBOT, ikki tomonlama berish | ACTIVE_INVARIANT | be:modules/orders/item-label-rules.ts:26-57 (steps wash_start,pack_start,storage,dispatch,load,delivery); be:modules/orders/order-label.service.ts:587-596 assertReleaseProof | T1 | +why |
| 9 | wf:99-107 | Qabulda O'QISH va QABUL alohida | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:1440,1452,1464 (intake-scan/check/mismatch) | T1 | |
| 10 | wf:108-114 | Keyingi bosqichlarda «Ha» YO'Q | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:1574,1586 (proof-check, proof/undo); fe:components/item-labels/useLabelGate.tsx:179 ScanStopCard | T1 | +why |
| 11 | wf:115-121 | Isbot BIR MARTALIK, assertIntakeReady | ACTIVE_INVARIANT | be:modules/orders/item-label-rules.spec.ts:142-144 (consumeProofs); order-label.service.ts:539,606; LABEL_PROOF_MINUTES=15 still TTL (item-label-rules.ts:37) | T1 | +why. Not contradictory: 15 min TTL + consumed once |
| 12 | wf:122-127 | UI komponentlar katalogi, kamera, Whereabouts, «keyingisi» | ACTIVE_REFERENCE | fe:modules/item-labels/item-whereabouts.spec.ts exists; fe:components/item-labels/CameraScanDialog.tsx:3 (jsqr) | T1 | condense to a component list; roadmap sentence ("Bluetooth printerga…") UNVERIFIED → move to backlog/ADR |
| 13 | wf:129-155 | Olib ketishda SHARTNOMA (rasm) | ACTIVE_INVARIANT | be:modules/orders/order-contract.service.ts:23-25 (5 photos, 1800px); orders.controller.ts:1500-1553; be:modules/orders/order-contract.spec.ts | T3 | +why |
| 14 | wf:157-171 | Joy maydonlari rejimi off/optional/required, defaultlar | ACTIVE_INVARIANT | be:common/settings/field-rules.ts:27-34 | T4 | |
| 15 | wf:173-178 | Joylar sxemasi — umumiy model | ACTIVE_REFERENCE | be:common/settings/slot-layouts.ts:9 | T4 | |
| 16 | wf:180-215 | Qadoqlash javoni: grid/linear, default rows:0 | ACTIVE_INVARIANT | be:common/settings/slot-layouts.ts:43,131,163 | T4 | +why |
| 17 | wf:211-216 | Ekranda ikki xil chiziladi | ACTIVE_REFERENCE | fe:modules/orders/utils/slot-layouts.ts (rackSlotRows/rackSlotList; identifiers exist) | T4 | UI detail, one line |
| 18 | wf:217-228 | Joy BAND bo'lib qolmaydi, RACK_PLACED_STATUSES | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:145-149 (PACKAGED,PENDING_STORAGE,READY_FOR_DELIVERY), :313 route packaging-racks | T4 | |
| 19 | wf:229-241 | Buyurtma bir nechta javonda (orderRacks / orderRackNumber) | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:191,386-438 | T4 | |
| 20 | wf:242-246 | Oldindan tanlangan joy sababi yoziladi | DECISION_WHY | fe: i18n `rackPicker.suggestedSelected` exists | ADR-1 | copy rule; keep one line in T4 |
| 21 | wf:247-250 | Taklif komponent holatida saqlanmaydi (rack===null) | ACTIVE_INVARIANT | fe:pages/tasks/QueueItemCard.tsx:198 | T4 | |
| 22 | wf:251-256 | Server mijozga ishonmaydi (normalizePackagingRack) | ACTIVE_INVARIANT | identifiers exist (git grep) | T4 | |
| 23 | wf:257-263 | Kichraytirilganda eski joylar tozalanmaydi (`outside`) | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:386,438 occupiedOutsideSlots | T4 | |
| 24 | wf:264-267 | Sozlamalar UI yo'li + guardlar | REDUNDANT | UI path = conventions.md «Ish qoidalari» bo'limlari; guards → header "Guard specs" | T4 | keep only guard list |
| 25 | wf:269-275 | Quritish/sexdagi joy — shared sanitizeExpressSlots | ACTIVE_INVARIANT | identifiers exist (sanitizeExpressSlots, ExpressSlotsCard) | T4 | |
| 26 | wf:277-281 | Ko'rinish tanlovi YO'Q, har doim chiziqli | ACTIVE_INVARIANT | be:common/settings/slot-layouts.ts:196-210 (`mode:'linear'`) | T4 | |
| 27 | wf:282-287 | «tezkor uchun» TAQIQ EMAS | ACTIVE_INVARIANT | fe:modules/orders/utils/slot-layouts.spec.ts:106-110 | T4 | |
| 28 | wf:288-294 | Tezkor VA shoshilinch ikkalasi | ACTIVE_INVARIANT | fe:pages/tasks/QueueItemCard.tsx:717 (isUrgent: item.orderIsUrgent) | T4 | +why; refers to CLAUDE.md «tezkor ≠ shoshilinch» (now T7) |
| 29 | wf:295-302 | Quritishda taklif tartibi | ACTIVE_INVARIANT | fe: orderDryingLocation, suggestExpressSlot (modules/orders/index.ts:252) | T4 | |
| 30 | wf:303-306 | Sexdagi joyda 2-qadam YO'Q | ACTIVE_INVARIANT | orders.intake_location at order level (entities) | T4 | |
| 31 | wf:307-313 | Bandlik jismoniy holat (washed / queued,washing) | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:452-467 (WASHED) | T4 | queued/washing half UNVERIFIED |
| 32 | wf:314-318 | Sxemadan tashqari tezkor belgisi saqlanmaydi | ACTIVE_INVARIANT | sanitizeExpressSlots (slot-layouts.ts) | T4 | |
| 33 | wf:319-329 | Ombor joylari — chiziqli, tezkorsiz | ACTIVE_INVARIANT | be:common/settings/slot-layouts.ts:264-265 | T4 | +why |
| 34 | wf:330-340 | Ombor bandligi jismoniy holat, LinearSlotsCard | REDUNDANT | same rule in action-permissions.md:70-80 (REJALASHTIRISH… «Omborda» bo'limi JISMONIY holat) | T5 | merge with #35 |
| 35 | wf:341-350 | Ombor izlari rejalashtirilganda tozalanmaydi | ACTIVE_INVARIANT | be:common/utils/order-storage.util.ts:15 clearedStorageFields, :76-83; be:modules/orders/order-delivery.service.ts:148 (comment), :1419; order-workshop.service.ts:310 | T5 | overlaps action-permissions.md:70 → one home (T5) |
| 36 | wf:351-377 | Olib berish sanasi BITTA (resolveRetrievalDate) | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:3223-3225 COALESCE; fe:modules/orders/utils/warehouse-retrieval.spec.ts | T5 | +why |
| 37 | wf:371-377 | Ombor navbati javobida deliveryScheduledAt/DriverName | ACTIVE_INVARIANT | identifiers exist in order-query.service.ts | T5 | |
| 38 | wf:378-383 | Haydovchi bo'limlari (tab) — nega ajratildi | STALE_OR_CONTRADICTS_CODE | fe:pages/TasksPage.tsx:44-52 (driver → DriverNowView, no tabs); logistics-dispatch.md:158-170 («tur tablari YO'Q») | — | see STALE #2 |
| 39 | wf:384-389 | Olib kelish/yetkazish bosqich zanjiri + chegara | ACTIVE_REFERENCE | fe:pages/tasks/DriverRouteView.tsx:68 (phase/stage in_van), be:order-query.service.ts:1670 applyDriverTasksPhaseFilter | T3 | keep as data semantics (stage = backend filter), not UI tabs |
| 40 | wf:391-392 | Tab tartibi ataylab boshqacha | STALE_OR_CONTRADICTS_CODE | same as #38 | — | delete |
| 41 | wf:394-395 | «Menda» / «Mashinada» ta'rifi | ACTIVE_REFERENCE | semantics still in backend stage filter; tab labels gone | T3 | condense |
| 42 | wf:397-403 | «Mening vazifalarim» soni = ochiq tablar yig'indisi | ACTIVE_INVARIANT | be:modules/orders/driver-tasks-badge.spec.ts:13-21 | T3 | driver menu now uses «Hozir» count (fe:lib/use-nav-badges.ts:154); consumers of pickupTasks+deliveryTasks UNVERIFIED |
| 43 | wf:404-407 | Haydovchida menyu «Hozir» soni | REDUNDANT | logistics-dispatch.md:182-186 («Bosh sahifa … driverTodayKeys») ; fe:lib/use-nav-badges.ts:154 | — | drop |
| 44 | wf:408-420 | Bir vaqtda bitta mijoz (assertNoOtherActiveStop) | REDUNDANT | logistics-dispatch.md:~302 and «Bir vaqtda BITTA faol manzil»; be:modules/orders/driver-tasks-badge.spec.ts:24-39 | — | «tarix tablari son ko'rsatmaydi» half is STALE (tabs gone); link to logistics file |
| 45 | wf:421-428 | Sexga TOPSHIRISH ikki tomonlama (undo) | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:900; enums/index.ts:689 PICKUP_HANDOVER_UNDONE | T3 | +why |
| 46 | wf:429-443 | «Topshirildi» = qabul qilingan; bekor qilish sharti; picked_up_at tozalanadi | ACTIVE_INVARIANT | be:modules/orders/order-intake.service.ts:1813,1831 (pickedUpAt = null) | T3 | |
| 47 | wf:445-456 | Qaytarish ham ikki tomonlama (return_handed_at) | ACTIVE_INVARIANT | be:orders.controller.ts:1231; order-delivery.service.ts:563 RETURN_HANDOVER_UNDONE; entities/order.entity.ts:704 | T3 | +why |
| 48 | wf:458-464 | Qayerdan chiqqan bo'lsa o'sha yerga (jadval) | ACTIVE_INVARIANT | be:modules/orders/return-handover.spec.ts:121-125 | T3 | |
| 49 | wf:466-472 | Joy o'sha taqdirning joyi (ombor → DARROV IN_STORAGE) | ACTIVE_INVARIANT | be:modules/orders/return-handover.spec.ts | T3 | +why |
| 50 | wf:474-480 | «Sexdagi joy» faqat Qayta yuvishga | ACTIVE_INVARIANT | be:modules/orders/order-intake.service.ts:543-546 needsIntakeLocation | T3 | |
| 51 | wf:482-485 | Yakuniy taqdir BIR MARTA (finalDisposition) | ACTIVE_INVARIANT | be:modules/orders/order-intake.service.ts:537-542 | T3 | |
| 52 | wf:486-492 | warehouse_location tozalanadi, previous_ eslab qolinadi | ACTIVE_INVARIANT | be:common/utils/order-storage.util.ts:76-83 releasedStorageFields | T3 | |
| 53 | wf:493-498 | Eski joy BAND bo'lishi mumkin — majburlanmaydi | ACTIVE_INVARIANT | fe:pages/tasks/return-flow.spec.ts | T3 | |
| 54 | wf:500-510 | Buyum qayerlardan o'tgani ko'rinadi (current:true) | ACTIVE_INVARIANT | fe:modules/orders/utils/physical-locations.ts:148; fe:components/orders/PhysicalLocationList.tsx | T5 | +why |
| 55 | wf:511-520 | ISH JOYI kartasida faqat JORIY joy | ACTIVE_INVARIANT | fe:pages/tasks/taskCardParts.tsx:50,816 currentItemPhysicalLocations | T5 | |
| 56 | wf:521-527 | Ombordagi buyumda hech bir joy JORIY emas | ACTIVE_INVARIANT | fe:modules/orders/utils/warehouse-location.spec.ts | T5 | |
| 57 | wf:528-537 | Ombordaligi belgisi `stored_at`, JOY EMAS | ACTIVE_INVARIANT | fe:modules/orders/utils/order-physical-state.ts:97-105 (`storedAt \|\| warehouseLocation`); entities/order.entity.ts:680 | T5 | doc slightly overstated: location is a fallback signal, not ignored |
| 58 | wf:538-551 | «Buyurtma hozir qayerda» intro + o'lik kod tarixi | DECISION_WHY | fe:modules/orders/utils/order-physical-state.spec.ts:231-233 (asserts removal) | ADR-2 | rule part stays in T5 |
| 59 | wf:553-572 | resolveOrderPhysicalState — yagona manba, null holatlar | ACTIVE_INVARIANT | fe:modules/orders/utils/order-physical-state.ts:97-145 | T5 | |
| 60 | wf:573-582 | Matn BUYURTMA nomidan (i18n guard «buyum») | ACTIVE_INVARIANT | spec file exists; the i18n «buyum/буюм» guard itself UNVERIFIED (grep of spec showed no such assertion in first hits) | T5 | verify before keeping the guard claim |
| 61 | wf:583-591 | Joy alohida CHIP, qator bo'yalmaydi | DECISION_WHY | UI choice; no code evidence needed | ADR-2 | one-line rule in T5 |
| 62 | wf:592-597 | Buyurtma tafsilotida OMBOR BLOKI | REDUNDANT | duplicates #36 last paragraph (resolveRetrievalDate) | T5 | merge |
| 63 | wf:599-601 | Guard: order-physical-state.spec.ts | REDUNDANT | guard listing → header | T5 | |
| 64 | wf:603-605 | Majburiylik serverda companyFieldRules.normalize | ACTIVE_INVARIANT | be:common/settings/field-rules.ts:94; generic "qaror serverda" = AGENTS.md | T4 | keep only the @IsNotEmpty trap |
| 65 | wf:607-617 | Sozlanadigan MUDDATLAR + defaultlar | ACTIVE_INVARIANT | be:common/settings/timing-rules.ts:52-71 (drying 0, 60/15, 20/45, 10/25, lead 3/1, hour 18 …) | T6 | |
| 66 | wf:619-625 | Quritish: item_drying / item_dry_ready | ACTIVE_INVARIANT | be:modules/notifications/notification-scheduler.service.ts:188,1174 | T6 | |
| 67 | wf:626-629 | Scheduler bir tikda barcha korxona (forCompanies) | ACTIVE_INVARIANT | CompanyTimingsService exists; scheduler:76 MAX_REMINDER_LEAD_MINUTES=720 | T6 | |
| 68 | wf:630-631 | Claim kaliti sozlamaga bog'liq emas | ACTIVE_INVARIANT | be:modules/notifications/notification-scheduler.service.ts:539,549 | T6 | |
| 69 | wf:632-637 | Quritish NAVBAT ham (applyDryingFilter, ensureDried) | ACTIVE_INVARIANT | be:order-query.service.ts:2036,2105,2787; order-workshop.service.ts:160,1145; be:modules/orders/workshop-gates.spec.ts:21,31 | T6 | add workshop-gates.spec.ts to guards (not cited in doc) |
| 70 | wf:639-643 | Shoshilinch — tezkordan ALOHIDA chegara | ACTIVE_INVARIANT | be:common/settings/timing-rules.ts:55-58 | T6 | |
| 71 | wf:645-653 | Va'da muddati sozlamalari, applyLeadDaysInvariant | ACTIVE_INVARIANT | timing-rules.ts:65-67,191,212; be:entities/company.entity.ts:215 | T6 | cross-ref to T8 |
| 72 | wf:655-659 | Kunga bog'liq eslatmalar (*_notice_days, soat) | ACTIVE_INVARIANT | timing-rules.ts:35-50 | T6 | |
| 73 | wf:661-662 | Sozlamalar UI: Muddat va eslatma | REDUNDANT | conventions.md «Ish qoidalari» beshta bo'lim | — | drop |
| 74 | wf:664-667 | Sozlanmasligi kerak bo'lganlar | ACTIVE_REFERENCE | scheduler:76 | T6 | |
| 75 | wf:662-668 | Ishga tayyorlik intro (hech narsa sozlamasdan ishlardi) | DECISION_WHY | — | ADR-3 | |
| 76 | wf:669-671 | company-readiness.ts — yagona manba | ACTIVE_REFERENCE | be:common/settings/company-readiness.ts:126-137 | T6 | |
| 77 | wf:672-685 | To'siq ZARAR nuqtasida; assertCanWork / assertCanOpenOrder | ACTIVE_INVARIANT | be:modules/orders/order-workshop.service.ts:610,777,979,1172; orders.service.ts:264,619; dispatch/order-dispatch.service.ts:967 | T6 | |
| 78 | wf:686-691 | «Sozlangan» = configured_at | ACTIVE_INVARIANT | be:migrations/1792460000000-CompanyReadiness.ts:18 | T6 | |
| 79 | wf:692-695 | Yangi yo'l yozsang assertCanWork | ACTIVE_INVARIANT | be:modules/payroll/pay-readiness.spec.ts | T6 | |
| 80 | wf:696-703 | Rahbar ro'yxati — uch daraja | STALE_OR_CONTRADICTS_CODE | be:common/settings/company-readiness.ts:126-137,229-258 (blocker `cashier`, optional `workshop_location` not mentioned) | T6 | see STALE #3 |
| 81 | wf:704-715 | «SOZLANGAN» ni FAQAT BAZA aytadi | ACTIVE_INVARIANT | be:modules/payroll/pay-readiness.spec.ts:199 (rejects savedSection); fe:modules/readiness/readiness.spec.ts:81 | T6 | +why (3 rejected mechanisms) |
| 82 | wf:716-717 | Bazadan aniqlab bo'lmaydigan narsani qo'shma | ACTIVE_INVARIANT | same specs | T6 | one-liner |
| 83 | wf:718-723 | Kassadagi boshlang'ich pul `opening_confirmed_at` | ACTIVE_INVARIANT | git grep finds column (entities money place) | T6 | cross-ref money.md |
| 84 | wf:725-730 | Sidebar «setup» soni, mobil MOBILE_HREF | REDUNDANT | mobile frozen (AGENTS.md «Mobilga yangi ish yozilmaydi», mobile.md) | T6 | keep web `READINESS_HREF` only |
| 85 | wf:731-734 | Xodimlar ro'yxatida payPlanMissing | ACTIVE_REFERENCE | be:modules/users/users.service.ts:280; fe:components/payroll/PayStructureBadge.tsx:109 | T6 | |
| 86 | wf:736-738 | Yangi band qo'shsang READINESS_KEYS… | ACTIVE_INVARIANT | fe:modules/readiness/readiness.spec.ts:17-25 | T6 | |
| 87 | or:5-15 | order_type vs is_urgent ajratilgan | ACTIVE_INVARIANT | be:entities/order.entity.ts:206,214,218 (orderType nullable, isUrgent, urgentReason); no `priority` column in entity | T7 | +why (orders.priority history) |
| 88 | or:17-19 | Aralashtirmang: shoshilinch muddatni o'zgartirmaydi | ACTIVE_INVARIANT | queueRank only reorders (common/utils/order-queue-rank.util.ts:22-26) | T7 | |
| 89 | or:21-28 | Navbat tartibi — bitta manba | ACTIVE_INVARIANT | be:common/utils/order-queue-rank.util.ts:22,33 (3 ranks only); be:modules/orders/order-query.service.ts:3246 applyQueueDeadlineOrder | T7 | doc attributes the 6-step order (kechikkan/bugun…) to queueRank; it comes from applyQueueDeadlineOrder — clarify |
| 90 | or:30-32 | Tayyor bo'lish muddati — fayllar | ACTIVE_REFERENCE | be:common/utils/promise-deadline.util.ts:97 | T8 | |
| 91 | or:34-39 | Nomi va ma'nosi (promised_at = ready-by) | DECISION_WHY | be:entities/order.entity.ts:235 comment | ADR-4 | keep one-line rule in T8 |
| 92 | or:40-44 | Tayyor = orders.ready_at | ACTIVE_INVARIANT | be:common/utils/order-ready.util.ts:1-40; migrations/1793160000000-OrderReadyAt.ts:17 | T8 | |
| 93 | or:45-52 | Tayyor buyurtmada muddat BAJARILGAN (effectiveDeadline) | ACTIVE_INVARIANT | be:common/utils/deadline-urgency.util.ts:34; fe:modules/orders/utils/deadline-urgency.ts:94 | T8 | +why |
| 94 | or:53-56 | «Vaqtida» = tayyor payt ≤ muddat | ACTIVE_INVARIANT | be:modules/ai-assistant/analytics/business-stats.service.ts:192,201 | T8 | |
| 95 | or:57-58 | Muddat tug'ilishidanoq o'tmaydi | ACTIVE_INVARIANT | be:common/utils/promise-deadline.util.ts (computePromisedAt:97) | T8 | exact «keyingi kun» behavior UNVERIFIED |
| 96 | or:59-77 | Faqat ISH kunlari (work-calendar) | ACTIVE_INVARIANT | be:common/settings/work-calendar.spec.ts; fe:modules/orders/utils/promise-work-calendar.spec.ts | T8 | +why |
| 97 | or:78-79 | «Hali qilinmagan»: hajmga moslash | DECISION_WHY | — | ADR-4 | open question → backlog |
| 98 | or:79 | Sanoq buyum qo'lga tekkan kundan | ACTIVE_INVARIANT | picked_up_at column; computePromisedAt | T8 | |
| 99 | or:80-86 | Buyum olinmaguncha MUDDAT YO'Q; refreshPromiseAfterIntake | ACTIVE_INVARIANT | identifiers exist (PROMISE_RECALCULATED, refreshPromiseAfterIntake) | T8 | +why |
| 100 | or:87-88 | promise_manual hech qachon bosilmaydi | ACTIVE_INVARIANT | be:entities/order.entity.ts:261 | T8 | |
| 101 | or:89 | Joyida yuvishda kun qo'shilmaydi | REDUNDANT | same as #112 (Va'da = TASHRIF VAQTI) | T9 | |
| 102 | or:91-97 | Qabulda sana ko'rsatilmaydi (promiseLeadDays) | ACTIVE_INVARIANT | fe:modules/orders/utils/promise-preview.ts (imported in order.types.ts:2) | T8 | |
| 103 | or:98-102 | Bo'sh sana maydoni → «Boshqa sana kelishildi» | ACTIVE_REFERENCE | fe:components/orders/OrderAdminEditDialog.tsx:20 | T8 | +why |
| 104 | or:103-111 | Joyida yuvishda TUR/SHOSHILINCH YO'Q (order_type NULL) | ACTIVE_INVARIANT | be:entities/order.entity.ts:206; be:modules/orders/on-site-no-order-type.spec.ts | T9 | |
| 105 | or:113-116 | Va'da = TASHRIF VAQTI (onSiteVisitPromise) | ACTIVE_INVARIANT | be:modules/orders/on-site-no-order-type.spec.ts:135 | T9 | |
| 106 | or:117-119 | promise_manual joyida yuvishda ishlamaydi | ACTIVE_INVARIANT | on-site-no-order-type.spec.ts | T9 | +why |
| 107 | or:120-123 | Server yozuvni himoya qiladi (BadRequest) | ACTIVE_INVARIANT | be:modules/orders/orders.service.ts:1669-1671 (urgent), :475 (comment) | T9 | |
| 108 | or:124-128 | Shoshilinch ham yo'q (PATCH urgent BadRequest) | ACTIVE_INVARIANT | be:modules/orders/orders.service.ts:1669-1671 | T9 | +why |
| 109 | or:129-132 | Yuvuvchi navbati — tashrif vaqti bo'yicha | ACTIVE_INVARIANT | be:modules/orders/order-on-site.service.ts:275 (onSiteScheduledAt ASC NULLS LAST) | T9 | |
| 110 | or:133-136 | Tashrif eslatmasi on_site_scheduled_at ni ham so'raydi | ACTIVE_INVARIANT | be:modules/notifications/notification-scheduler.service.ts:490-496 | T9 | +why |
| 111 | or:137-145 | «Topshirish muddati o'tgan» YO'Q (DeadlineSource visit) | ACTIVE_INVARIANT | fe:modules/orders/utils/deadline-urgency.ts:17 | T9 | +why |
| 112 | or:146-148 | Server tomoni: effectiveDeadlineSql / promiseDeadlineReminders | ACTIVE_INVARIANT | be:notification-scheduler.service.ts:955,983 | T9 | |
| 113 | or:149-152 | «tashrif o'tkazib yuborildi» ATAYLAB yo'q | DECISION_WHY | — | ADR-5 | |
| 114 | or:153-154 | *_onsite xabar kalitlari o'chirildi | REDUNDANT | git grep `_onsite` finds only unrelated `customer_onsite_visit` | — | absence is self-evident |
| 115 | or:156-160 | Formada bajarish turi BIRINCHI savol | ACTIVE_REFERENCE | — | T9 | +why |
| 116 | or:161-164 | Sidebar badge joyida yuvuvchiga yo'q | ACTIVE_INVARIANT | fe:lib/role-access.ts:1034-1039 | T9 | |
| 117 | or:166-170 | Alohida modul/entity qilinmagan | DECISION_WHY | — | ADR-5 | |
| 118 | or:172-179 | Buyurtmalar ro'yxati — uch o'q | ACTIVE_INVARIANT | fe:pages/OrdersPage.tsx:99,178,375; fe:pages/orders-list-views.spec.ts | T9 | |
| 119 | or:181-187 | Ekranda o'qlar teng emas | DECISION_WHY | fe:pages/OrdersPage.tsx:375 | ADR-6 | |
| 120 | or:188-190 | Odatiy ko'rinish «Jarayonda» | DECISION_WHY | fe:pages/OrdersPage.tsx:99 | ADR-6 | rule stays one line |
| 121 | or:191-197 | stage bitta URL parametr | ACTIVE_INVARIANT | fe:pages/OrdersPage.tsx:178 | T9 | |
| 122 | or:198-202 | Ochiq ro'yxat ISH TARTIBIDA | ACTIVE_INVARIANT | be:modules/orders/order-query.service.ts:1545-1552,3246 | T9 | |
| 123 | or:203-208 | Chip sonlari /orders/counts (countViews) | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:153; order-query.service.ts:1282 | T9 | |
| 124 | or:209-212 | Arxivda diqqat tanlovi chiqmaydi | ACTIVE_INVARIANT | fe:pages/OrdersPage.tsx:179,270 | T9 | |
| 125 | or:213-214 | Mobilda bosqich — chip qatori | REDUNDANT | AGENTS.md (mobile frozen), mobile.md | — | |
| 126 | or:217-234 | /orders registr, ALOHIDA sahifaga bo'linmagan + jadval moslashuvi | ACTIVE_INVARIANT | fe:lib/role-access.ts:713 ordersFulfillmentScope; fe:modules/orders/on-site-no-order-type.spec.ts | T9 | +why |
| 127 | or:236-240 | Kim shoshilinchga ola oladi | STALE_OR_CONTRADICTS_CODE | be:common/permissions/action-permissions.ts:128-133 (assignable MANAGER/OPERATOR/DRIVER; no cashier) | T7 | see STALE #4 |
| 128 | or:242-249 | UI: ikki badge + tez-filtr chiplari | STALE_OR_CONTRADICTS_CODE | chip bullet superseded by three-axis list (or:181-187; fe:pages/OrdersPage.tsx:375); badge half valid (fe:components/orders/OrderHighlightStrip.tsx:17) | T7/T9 | see STALE #5; `/orders?urgent=true` still works (OrdersPage.tsx:198-211) |
| 129 | or:251-265 | Modul sohalarga bo'lingan (jadval) | ACTIVE_REFERENCE | `ls backend/src/modules/orders/*.service.ts` shows 5 more services than the table | T7 | incomplete — see STALE #6; "10 800 qator", "63/18" = DECISION_WHY |
| 130 | or:267-276 | Modul qoidalari (support yo'nalishi, controller bitta) | ACTIVE_INVARIANT | be:modules/orders/order-support.service.ts imports no domain service (checked); one orders.controller.ts | T7 | |
| 131 | or:278-281 | Drift-guardlar butun papkani o'qiydi | ACTIVE_INVARIANT | be:modules/notifications/notification-activity-coverage.spec.ts:1,24 readdirSync; be:common/utils/order-queue-rank.spec.ts:23 | T7 | |
| 132 | or:283-286 | Buyum chiqib ketishi — terminal | ACTIVE_INVARIANT | be:common/enums/index.ts:212-220 | T10 | |
| 133 | or:288-291 | TERMINAL_ITEM_STATUSES yagona manba | ACTIVE_INVARIANT | same | T10 | |
| 134 | or:293-301 | hisobga/yopilishga/navbatga ta'siri | ACTIVE_INVARIANT | be:modules/orders/order-support.service.ts:868,1024; common/utils/order-items.util.ts:70 | T10 | +why |
| 135 | or:303-304 | Barcha buyum chiqsa buyurtma cancelled | ACTIVE_INVARIANT | be:order-support.service.ts:1029 (status = CANCELLED) | T10 | |
| 136 | or:305-315 | Uch narsa ataylab ajratilgan | ACTIVE_INVARIANT | enums/index.ts:429 LOST_ITEM, :542 COMPENSATION | T10 | +why |
| 137 | or:317-322 | Tovon va jarima BUYUMGA bog'lanadi | STALE_OR_CONTRADICTS_CODE | be:entities/expense.entity.ts:43-45 (`loss_case_id` primary; `order_item_id` legacy); superseded by or:561 | T11 | see STALE #7 |
| 138 | or:323-327 | Ikkalasi MAJBURIY EMAS | REDUNDANT | or:528-531 «Natija va XULOSA majburiy, pul esa hech qachon» says the same | T11 | merge |
| 139 | or:329-332 | Bajarilgan ish haqi SAQLANADI (work_log counted) | ACTIVE_INVARIANT | UNVERIFIED (work_log `counted` not re-grepped) | T10 | verify |
| 140 | or:333-337 | Ortiqcha to'lov avtomatik qaytarilmaydi | ACTIVE_INVARIANT | `overpaidAmount` identifier exists | T10 | |
| 141 | or:338-345 | QABULDA «KELMADI» o'chirish EMAS | ACTIVE_INVARIANT | be:modules/orders/orders.controller.ts:1346; order-intake.service.ts:342,377 | T10 | +why |
| 142 | or:346-352 | SEXDAN BERISHDA «TOPILMADI» | ACTIVE_INVARIANT | be:orders.controller.ts:1405; order-delivery.service.ts:1378 (WAREHOUSE_DISPATCH); enums:485 | T10 | |
| 143 | or:354-362 | Qabul qiluvchi vazifasi — XABAR BERISH | ACTIVE_INVARIANT | be:order-intake.service.ts:377 lostFromStatus; ORDER_ITEM_NOT_ARRIVED exists | T10 | |
| 144 | or:364-366 | Nazorat xabarida IKKI odam (driverRole/Name) | ACTIVE_REFERENCE | be:modules/notifications/notification-router.service.ts:2132 | T10 | candidate to move to notifications.md |
| 145 | or:367-373 | Rahbarda IKKI qaror (Topildi / Xato yozuv) | ACTIVE_INVARIANT | be:orders.controller.ts:1374 (cancel), :1624 (found) | T10 | |
| 146 | or:375-383 | QABULDA ORTIQCHA — qo'shishga ruxsat | ACTIVE_INVARIANT | be:orders.controller.ts:1360 | T10 | +why |
| 147 | or:385-393 | Chiqib ketgan buyum qatordan YO'QOLMAYDI | ACTIVE_INVARIANT | fe:pages/tasks/terminal-items-visible.spec.ts | T10 | |
| 148 | or:395-412 | BELGI «NIMA BO'LDI» — resolveTerminalItem jadval | ACTIVE_INVARIANT | fe:modules/orders/utils/terminal-item.ts | T10 | +why |
| 149 | or:413-416 | Rang holatni ajratadi | DECISION_WHY | — | ADR-7 | one-line rule in T10 |
| 150 | or:417-420 | SABAB har doim yoziladi (TerminalItemNote) | ACTIVE_INVARIANT | identifier exists | T10 | |
| 151 | or:421-423 | Yo'qolgan bosqich nomi (explainFrom) | ACTIVE_INVARIANT | identifier exists | T10 | |
| 152 | or:424-428 | Summa chiziladi, «hisobga kirmaydi» | ACTIVE_INVARIANT | TerminalItemLineTotal exists | T10 | +why |
| 153 | or:429-435 | NARX KARTASI ham (OrderPricingCard) | ACTIVE_INVARIANT | identifier exists | T10 | mobile half REDUNDANT |
| 154 | or:436-445 | Sabab NAVBAT javobida ham (terminalItemFields) | ACTIVE_INVARIANT | be:common/utils/order-items.util.ts (terminalItemFields) | T10 | |
| 155 | or:446-450 | Mobilda buyum qatorlari belgilanmasdi | DECISION_WHY | mobile frozen | ADR-7 | drop rule, keep history only if needed |
| 156 | or:451-471 | Buyurtma bo'yicha shart — TIRIK buyumlar ustida | ACTIVE_INVARIANT | be:modules/notifications/notification-terminal-items.spec.ts; be:common/utils/order-items.util.ts:70 | T10 | +why |
| 157 | or:472-473 | Istisno: dto.itemIds | ACTIVE_INVARIANT | — | T10 | |
| 158 | or:474-478 | Guardlar (ikki spec) | REDUNDANT | header "Guard specs" | T10 | |
| 159 | or:479-484 | Ruxsat INTAKE_CONFIRM, faqat pending_intake | ACTIVE_INVARIANT | be:order-intake.service.ts:342; action-permissions.ts:117-121 | T10 | |
| 160 | or:487-490 | deleteOrderItem faqat pending | ACTIVE_INVARIANT | be:modules/orders/orders.service.ts:1384 (`!== PENDING`) | T10 | +why |
| 161 | or:491-493 | Ruxsat ORDER_ITEM_REMOVE | REDUNDANT | be:common/permissions/action-permissions.ts:135-138 | T10 | |
| 162 | or:494-506 | Yo'qotish — HOLAT emas, ISH (order_item_loss_cases) | ACTIVE_INVARIANT | be:entities/order-item-loss-case.entity.ts; modules/losses | T11 | +why |
| 163 | or:507-513 | Ish avtomatik ochiladi; bog'lanish bir tomonga | ACTIVE_INVARIANT | modules/losses imports nothing from ../orders (grep) | T11 | |
| 164 | or:514-519 | Ikki natija buyumdan keladi; /resolve rad etadi | ACTIVE_INVARIANT | be:modules/losses/losses.service.ts:35-40,537-548 (LossCaseOutcome.FOUND) | T11 | |
| 165 | or:520-527 | «Topildi» ruxsati LOSS_RESOLVE | ACTIVE_INVARIANT | be:orders.controller.ts:1625; orders.service.ts:1270 | T11 | |
| 166 | or:528-531 | Natija va XULOSA majburiy, pul hech qachon | ACTIVE_INVARIANT | — | T11 | +why |
| 167 | or:532-542 | Ish HECH KIMGA biriktirilmaydi | DECISION_WHY | enums:470-475 (OPEN/RESOLVED only); no `assignee_id`; losses.controller has no `assign` route | ADR-8 | removed-features list = delete from rule doc |
| 168 | or:543-560 | «QAYERDA va QACHON» (lastSeen*) | ACTIVE_INVARIANT | be:modules/losses/losses.service.ts:60,733 | T11 | +why |
| 169 | or:561-565 | Pul ISHGA bog'lanadi (loss_case_id) | ACTIVE_INVARIANT | be:entities/expense.entity.ts:45; payroll-adjustment.entity.ts:77 | T11 | |
| 170 | or:566-571 | Tergov muddati sozlanadi (default 3) | ACTIVE_INVARIANT | timing-rules.ts:68; scheduler:232 | T11 | |
| 171 | or:572-578 | Bildirishnoma BITTA hodisada | ACTIVE_INVARIANT | loss_case_resolved exists | T11 | +why |
| 172 | or:579-583 | Ruxsat LOSS_RESOLVE + UI yo'li | REDUNDANT | be:common/permissions/action-permissions.ts:139-143 | T11 | |
| 173 | or:584-599 | Sahifa /losses, qayta ochish | ACTIVE_INVARIANT | be:modules/losses/losses.controller.ts:25-69 (list, counts, :id, resolve, reopen) | T11 | +why |
| 174 | or:600-605 | Mobilda O'QISH va «Topildi» | REDUNDANT | mobile frozen | — | |
| 175 | or:606-609 | Guardlar (loss) | REDUNDANT | header | T11 | |
| 176 | or:610-619 | Bosqich vaqtlari JURNALDAN tiklanadi | ACTIVE_INVARIANT | fe:modules/orders/utils/stage-timeline-builder.ts; stage-timeline.spec.ts | T7 | +why |
| 177 | or:620-632 | collectItemStageLog, oyna qoidalari, zaxira | ACTIVE_INVARIANT | identifiers exist (1 file each) | T7 | |
| 178 | or:633-634 | Yangi bosqich timestamp'i → jurnalga ham | ACTIVE_INVARIANT | cross-ref notifications.md (jurnal yozish qoidalari) | T7 | |

Note: wf units #1-#86 cover workshop-flow.md; or units #87-#178 cover orders.md. Every `##`/`###`/`####` heading and every bold-rule paragraph is a row; sub-bullets of one rule are folded into the row of their parent unless they carry their own rule.

## STALE_OR_CONTRADICTS_CODE

1. **wf:36-37** «`ITEM_LABEL_REISSUE` (default rahbar + menejer)» — `action-permissions.ts:145-148`: `defaultRoles: [COMPANY_ADMIN]`, assignable MANAGER/OPERATOR; menejer standartda o'chiq (manager group `:221`). Proposal: rewrite to «default faqat rahbar; menejer/operatorga sozlamadan».
2. **wf:378-420 (Haydovchi bo'limlari)** — «tab tartibi», «Menda/Mashinada tablari», «tarix tablari son ko'rsatmaydi». Code: `fe:pages/TasksPage.tsx:44-52` (driver → `DriverNowView`, no tabs), `fe:pages/tasks/DriverNowView.tsx`; `logistics-dispatch.md:158-170` states «tur tablari YO'Q». Backend `stage` filters (`pool/assigned/en_route/in_van`, `order-query.service.ts:1670`) remain. Proposal: keep stage-boundary semantics (pickup_in_van_at, workshop_released_at) in T3, delete tab-order/tab-count prose; point to logistics-dispatch.md.
3. **wf:696-703 (Rahbar ro'yxati uch daraja)** — omits blocker `cashier` and optional `workshop_location` (`company-readiness.ts:126-137, 229-258`); text says optional = Click, bot, haydovchi only. Proposal: rewrite to «keys/levels: see `READINESS_KEYS`; cashier is a blocker (kassa-model.md 0-qoida)».
4. **or:236-240** «ORDER_MARK_URGENT … kassirga ham berish mumkin» — `action-permissions.ts:128-133`: assignable = MANAGER, OPERATOR, DRIVER; kassir yo'q («kassir kerak emas»). Proposal: rewrite.
5. **or:242-249 (### UI)** — «tez-filtr chiplari Hammasi|Shoshilinch|Tezkor|Kechikkan» is superseded by the three-axis section in the same doc (or:181-187) and `OrdersPage.tsx:375` («oddiy tanlov»). Delete chip bullet; keep OrderBadges/OrderHighlightStrip line and `?urgent=true` (works: OrdersPage.tsx:198-211).
6. **or:251-265** module table — lists 7 services; `ls` shows also `order-label`, `order-contract`, `driver-route`, `driver-trip`, `order-stop-route`. Also «10 800 qator»/«63 → 18» are historical. Proposal: add the 5 rows, drop the measurements to ADR.
7. **or:317-322** «expenses.order_item_id / payroll_adjustments.order_item_id bog'laydi» — superseded by or:561 and `expense.entity.ts:43-45` («`order_item_id` ataylab saqlanadi (eski yozuvlar)»); `loss_case_id` is the live link. Proposal: delete (keep only #169).
8. **or:21-28** (imprecision) — `queueRank` encodes only urgent → express → standard (3 ranks, `order-queue-rank.util.ts:22-26`); «kechikkan → bugun → eng yaqin muddat» is `applyQueueDeadlineOrder` (`order-query.service.ts:3246`). Proposal: rewrite to name both functions.
9. **wf:2/wf:288 (cross-refs to CLAUDE.md)** — «CLAUDE.md dagi «tezkor ≠ shoshilinch»» now lives in orders.md (T7); update pointer. Also wf:641 «Batafsil: «Buyurtma turi, shoshilinch va va'da»» → T8.
10. **wf:60 `isLabelCode`** — real function `isLabelCodeShape` (`item-label-rules.ts:79`); wf:111 (`Begona QR serverga bormaydi…(isLabelCode)`). Proposal: fix name.

## REDUNDANT

- wf:264-267, wf:661-662 — UI-path lines duplicate conventions.md («Ish qoidalari» besh bo'lim) → drop.
- wf:330-340, wf:341-350 — ombor «jismoniy holat» + «REJALASHTIRISH olib qo'ymaydi» already in **action-permissions.md:70-91** (same facts: `warehouse_location IS NOT NULL AND workshop_released_at IS NULL`, RETRIEVED_FROM_STORAGE on release). Pick ONE home (T5) and delete the other; action-permissions.md should keep only `WAREHOUSE_DISPATCH` and the `warehouse-sections` bo'limlar rule if desired (flag to coordinator: that file is not mine).
- wf:404-407 — «Hozir» soni → logistics-dispatch.md:182-186.
- wf:408-420 — `assertNoOtherActiveStop` / bitta faol manzil → logistics-dispatch.md («Bir vaqtda BITTA faol manzil», `findActiveStopRows`). Verified code `order-support.service.ts` + `active-stop.query.ts`.
- wf:592-597 ombor bloki ≈ wf:351-377.
- wf:599-601, or:474-478, or:606-609 — guard lists → header «Guard specs».
- wf:603 «qaror serverda» generic → AGENTS.md «Qaror SERVERDA» (keep only the @IsNotEmpty trap).
- or:89 (≈ or:113-116), or:153-154 (absence of removed keys), or:213-214, or:446-450, or:491-493 (ORDER_ITEM_REMOVE in action catalog), or:579-583 (LOSS_RESOLVE in catalog), or:600-605 (mobile frozen — AGENTS.md, mobile.md).
- or:323-327 duplicates or:528-531.
- wf:725-730 mobile readiness path → mobile.md / frozen.
- Matnda rol nomlanmaydi (wf:~570) → AGENTS.md «Matnda rol nomi yozilmaydi» + action-permissions.md:50-53.

## DECISION_WHY candidates

- **ADR-1 «Joy tanlash: tavsiya, majburlamaslik, sababni ko'rsatish»** — wf:242-246 (suggestedSelected), wf:223-228 («aks holda odam yolg'on joy tanlaydi»), wf:178 («ikki nusxa ajralib ketardi»).
- **ADR-2 «Buyurtma jismoniy joyi — alohida o'q va vazmin ko'rinish»** — wf:538-551 (o'lik kod hikoyasi), wf:583-591 (chip, bo'yalmagan qator, mobilda `warning` emas).
- **ADR-3 «Ishga tayyorlik: faqat bazadan aniq narsa, zarar nuqtasida to'siq»** — wf:662-668 (nol stavka), wf:704-715 (uch rad etilgan mexanizm: «Ko'rib chiqdim», nomlangan tasdiq, `savedSection`).
- **ADR-4 «Tayyor bo'lish muddati (promised_at) nomi va ma'nosi»** — or:34-39, or:78-79 (hajmga moslash — ochiq savol).
- **ADR-5 «Joyida yuvishda tur/shoshilinch yo'q; alohida modul qilinmagan»** — or:113-170 (rationale parts), or:149-152, or:166-170.
- **ADR-6 «Buyurtmalar ro'yxati: uch o'q, standart ko'rinish Jarayonda»** — or:181-190, or:217-224.
- **ADR-7 «Chiqib ketgan buyum: «NIMA BO'LDI» belgisi va rang»** — or:395-416, or:446-450, or:317-332 (qaytarilgan variantlar).
- **ADR-8 «Yo'qotish ishi: kimga biriktirilmaydi, pul ishga bog'lanadi»** — or:532-542, or:494-506 rationale, or:561-565.
- Also in-rule «Ilgari …» sentences across wf:18-27 (kodsiz davom etish rad etilgan), wf:41-51 (qo'ldagi yorliqni skanerlash — isbot emas), wf:87-98 (bitta tomon skaneri rad etilgan), wf:53-91 (print layout rad etilgan variantlar) → one ADR «Yorliq va chek dizayni: rad etilgan variantlar» (ADR-9) so T1/T2 keep only the rule.

## Proposed files

Reader-order: backend path first, then frontend.

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| T1 `docs/agents/workshop/item-labels.md` — QR yorliq, isbot, qabul skaneri | `backend/src/modules/orders/order-label.service.ts`, `backend/src/modules/orders/item-label-rules.ts`, `backend/src/modules/orders/orders.controller.ts` (`labels/*`), `frontend/src/modules/item-labels/**`, `frontend/src/components/item-labels/**` | `backend/src/modules/orders/item-label-rules.spec.ts`, `frontend/src/modules/item-labels/item-labels.spec.ts`, `frontend/src/modules/item-labels/item-whereabouts.spec.ts` | ~105 | Yorliq chop etish, skaner, isbot (`useLabelGate`), `confirmIntake`/yuvish/qadoqlash/berish to'sig'ini o'zgartirishdan oldin |
| T2 `docs/agents/workshop/label-printing.md` — yorliq/chek/buyurtma yorlig'i maketi | `frontend/src/lib/print-item-labels.tsx`, `frontend/src/components/item-labels/LabelPreviewDialog.tsx` | (none; add a snapshot guard or keep `item-labels.spec.ts`) | ~50 | 58×60 chop etish matni/maketiga tegishdan oldin |
| T3 `docs/agents/workshop/pickup-handover.md` — shartnoma rasmi, sexga topshirish va qaytarish (ikki tomonlama), haydovchi bosqich chegaralari | `backend/src/modules/orders/order-contract.service.ts`, `backend/src/modules/orders/order-intake.service.ts`, `backend/src/modules/orders/order-delivery.service.ts`, `backend/src/common/utils/order-storage.util.ts`, `frontend/src/pages/tasks/**` | `backend/src/modules/orders/order-contract.spec.ts`, `backend/src/modules/orders/pickup-handover.spec.ts`, `backend/src/modules/orders/return-handover.spec.ts`, `backend/src/modules/orders/delivery-in-van.spec.ts`, `backend/src/modules/orders/driver-tasks-badge.spec.ts`, `frontend/src/pages/tasks/pickup-handover.spec.ts`, `frontend/src/pages/tasks/return-flow.spec.ts` | ~110 | «Mashinaga oldim», «Sexga topshirish», «qaytardim», `confirmIntake`, qaytgan buyum taqdiri |
| T4 `docs/agents/workshop/physical-slots.md` — joy maydonlari rejimi, javon/quritish/sex/ombor joy sxemalari | `backend/src/common/settings/field-rules.ts`, `backend/src/common/settings/slot-layouts.ts`, `frontend/src/modules/orders/utils/slot-layouts.ts`, `frontend/src/components/**/SlotPicker*`, `frontend/src/pages/tasks/QueueItemCard.tsx` | `backend/src/common/settings/slot-layouts.spec.ts`, `frontend/src/modules/orders/utils/slot-layouts.spec.ts` | ~140 | Javon/quritish/ombor joy tanlash, `field_rules` yoki `packaging_racks` ga tegishdan oldin |
| T5 `docs/agents/workshop/order-location-state.md` — buyum/buyurtma jismoniy joyi, ombor izlari, olib berish sanasi (action-permissions.md dagi ombor bloki bilan BIRLASHTIRILADI) | `frontend/src/modules/orders/utils/{order-physical-state,physical-locations,warehouse-retrieval,warehouse-location}.ts`, `backend/src/common/utils/order-storage.util.ts`, `backend/src/modules/orders/order-query.service.ts` (`applyWarehouseScope`, `effectiveRetrievalSql`), `frontend/src/components/orders/PhysicalLocationList.tsx` | `frontend/src/modules/orders/utils/order-physical-state.spec.ts`, `frontend/src/modules/orders/utils/warehouse-location.spec.ts`, `frontend/src/modules/orders/utils/warehouse-retrieval.spec.ts`, `frontend/src/pages/warehouse-sections.spec.ts` | ~120 | Ombor sahifasi, «buyurtma hozir qayerda», yetkazishni rejalashtirish, `workshop_released_at`/`stored_at` ga tegishdan oldin |
| T6 `docs/agents/workshop/timings-and-readiness.md` — sozlanadigan muddatlar va ishga tayyorlik to'siqlari | `backend/src/common/settings/timing-rules.ts`, `backend/src/common/settings/company-readiness.ts`, `backend/src/modules/payroll/pay-readiness.service.ts`, `backend/src/modules/readiness/**`, `backend/src/modules/notifications/notification-scheduler.service.ts`, `frontend/src/modules/readiness/**` | `backend/src/common/settings/timing-rules.spec.ts`, `backend/src/common/settings/company-readiness.spec.ts`, `backend/src/modules/payroll/pay-readiness.spec.ts`, `backend/src/modules/orders/workshop-gates.spec.ts`, `frontend/src/modules/readiness/readiness.spec.ts` | ~120 | Yangi vaqt sozlamasi, quritish, ishni boshlash/tayinlash yo'li yoki «Ishga tayyorlik» bandi qo'shishdan oldin |
| T7 `docs/agents/orders/overview.md` — tur vs shoshilinch, navbat tartibi, modul tuzilishi, shoshilinch huquqi, bosqich vaqtlari | `backend/src/modules/orders/*.service.ts`, `backend/src/common/utils/order-queue-rank.util.ts`, `frontend/src/modules/orders/utils/{queue-rank,stage-timeline*}.ts` | `backend/src/common/utils/order-queue-rank.spec.ts`, `backend/src/modules/notifications/notification-activity-coverage.spec.ts`, `frontend/src/modules/orders/utils/stage-timeline.spec.ts` | ~90 | `modules/orders` ga yangi metod yoki ro'yxat yozishdan oldin |
| T8 `docs/agents/orders/deadline-promise.md` — tayyor bo'lish muddati (`promised_at`, `ready_at`, ish kalendari) | `backend/src/common/utils/{promise-deadline,order-ready,deadline-urgency}.util.ts`, `backend/src/common/services/order-promise.service.ts`, `backend/src/common/settings/work-calendar.ts`, `frontend/src/modules/orders/utils/{deadline-urgency,promise-preview}.ts` | `backend/src/common/utils/order-ready.util.spec.ts`, `backend/src/common/settings/work-calendar.spec.ts`, `frontend/src/modules/orders/utils/deadline-urgency.spec.ts`, `frontend/src/modules/orders/utils/promise-work-calendar.spec.ts` | ~85 | «Kechikkan», muddat hisobi, `ready_at`, kalendarga tegishdan oldin |
| T9 `docs/agents/orders/fulfillment-and-list.md` — joyida yuvishda tur/shoshilinch yo'q; `/orders` uch o'qi | `backend/src/modules/orders/order-on-site.service.ts`, `backend/src/modules/orders/order-query.service.ts` (`countViews`, list), `frontend/src/pages/OrdersPage.tsx`, `frontend/src/lib/role-access.ts` (`ordersFulfillmentScope`) | `backend/src/modules/orders/on-site-no-order-type.spec.ts`, `frontend/src/modules/orders/on-site-no-order-type.spec.ts`, `frontend/src/pages/orders-list-views.spec.ts` | ~100 | Joyida yuvish oqimi, buyurtmalar ro'yxati filtri/sonlari |
| T10 `docs/agents/orders/item-exit.md` — chiqib ketgan buyum (cancelled/lost/not_arrived), tirik buyumlar qoidasi | `backend/src/common/enums/index.ts` (`TERMINAL_ITEM_STATUSES`), `backend/src/common/utils/order-items.util.ts`, `backend/src/modules/orders/order-{support,intake,delivery}.service.ts`, `frontend/src/modules/orders/utils/terminal-item.ts`, `frontend/src/pages/tasks/**` | `frontend/src/pages/tasks/terminal-items-visible.spec.ts`, `backend/src/modules/notifications/notification-terminal-items.spec.ts` | ~140 | Buyum holatini sanaydigan har qanday shart, «kelmadi»/«topilmadi»/bekor qilish, buyum jadvali |
| T11 `docs/agents/orders/loss-cases.md` — yo'qotish ishi (`order_item_loss_cases`) | `backend/src/modules/losses/**`, `backend/src/entities/order-item-loss-case.entity.ts`, `frontend/src/pages/Loss*Page.tsx` | `backend/src/modules/losses/loss-case-flow.spec.ts`, `frontend/src/pages/losses-page.spec.ts` | ~85 | `/losses`, tovon/jarima, `LOSS_RESOLVE`, yo'qotish ishi oqimiga tegishdan oldin |

Totals: 1372 source lines → ≈ 1145 target lines (≈ 227 dropped/moved: REDUNDANT, STALE, DECISION_WHY to ADR-1…9). No target exceeds 140 lines; T3/T5/T10 are the largest and still under the 350 cap, no sub-files needed. Overlap notes for the coordinator: T5 must absorb `action-permissions.md:70-91,93-103` (ombor bloki) or vice versa; T3 should link, not copy, `logistics-dispatch.md` «BITTA faol manzil»; `wf:378-420` must not be migrated as-is.
