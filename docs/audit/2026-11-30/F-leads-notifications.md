# Audit F — leads-inbox.md (710) + notifications.md (375)

Buckets: INV=ACTIVE_INVARIANT, REF=ACTIVE_REFERENCE, WHY=DECISION_WHY, RED=REDUNDANT, STALE=STALE_OR_CONTRADICTS_CODE.
Targets: N1 `notifications/order-activity-log.md`, N2 `notifications/outbox-delivery.md`, N3 `notifications/topics-and-watch-levels.md`, N4 `notifications/message-copy.md`, N5 `notifications/customer-journey.md`; L1 `leads/request-lifecycle.md`, L2 `leads/people-and-stages.md`, L3 `leads/inbox-workspace.md`, L4 `leads/results-and-reports.md`, L5 `leads/marketing-attribution.md`, L6 `leads/meta-instagram.md`. DROP = delete (RED/STALE). ADR = rationale to ADR.

## Audit

### notifications.md

| # | Source | Unit | Bucket | Evidence | Target | Notes |
|---|---|---|---|---|---|---|
| N-1 | n:5-8 | Jurnal: KIM, NIMANI, NIMADAN NIMAGA | INV | order-activity-log.service.ts:63 | N1 | |
| N-2 | n:10-13 | Status o'zgarishi qo'lda yozilmaydi | INV | order-support.service.ts:391 (moveOrderItems), :982 (syncOrderStatus) | N1 | |
| N-3 | n:14-18 | changes = {from,to} diffFields | INV | field-diff.util.spec.ts:1; order-changes.ts:95 | N1 | |
| N-4 | n:19-21 | Hodisa turi aniq (RETURNED_*) | INV | enums/index.ts:676-677 | N1 | +why («o'lik shox») |
| N-5 | n:22-23 | Tranzaksiyada log(input, manager) | INV | order-activity-log.service.ts:63 | N1 | |
| N-6 | n:24-26 | Saqlash muddati 0=cheksiz | REF | company.entity.ts:439 (0); audit_retention_days default 365 :429 | N1 | |
| N-7 | n:28-31 | IP/qurilma faqat admin jurnalda | INV | order-activity-log.service.ts:79,188 | N1 | |
| N-8 | n:33-34 | Guard notification-activity-coverage | INV | notification-activity-coverage.spec.ts exists | N1 | merge into guard list |
| N-9 | n:36-49 | Yangi hodisa turi MIGRATSIYAGA ham | INV | 1790900000000-EnumValueBackfill.ts:20 | N1 | +why (production incident list → ADR) |
| N-10 | n:51-54 | Guard migration-enum-sync | INV | migrations/migration-enum-sync.spec.ts | N1 | merge with N-9 |
| N-11 | n:56-72 | Tarixni ekranda ko'rsatish: 3 joy | INV | order-activity.ts (describeOrderActivity); activity-type-icon.ts; mobile/src/lib/activity-type-icon.ts:6 re-export | N1 | |
| N-12 | n:75-77 | Summa moneyLabel() | INV | order-activity.ts:28 | N1 | |
| N-13 | n:78-80 | Ixtiyoriy qism segment() | INV | order-activity.ts:37 | N1 | |
| N-14 | n:81-83 | Yo'q ma'lumot haqida gapirma (orderCreatedEmpty) | INV | en.ts:8646 | N1 | |
| N-15 | n:84-85 | DATE_FIELDS | INV | order-changes.ts:19 | N1 | |
| N-16 | n:87-91 | Guard order-activity-coverage | INV | order-activity-coverage.spec.ts | N1 | |
| N-17 | n:93-96 | Har bildirishnoma mavzuga tegishli | INV | notification-topics.ts:1821 topicForType | N3 | |
| N-18 | n:98-100 | Mavzusiz tur Telegramga ketmaydi | INV | notifications.service.ts:261 maybeSendStaffTelegram; notification-settings.service.ts:34 | N3 | |
| N-19 | n:102-109 | Yangi bildirishnoma: 3 qadam | STALE | `NotificationBell.tsx` TYPE_ICON yo'q: TYPE_ICON — notification-icons.ts:94 | N3 | yo'lni tuzat; qolgani INV |
| N-20 | n:111-115 | t() da defaultValue YO'Q | RED | .claude/skills/cleanet-copy/SKILL.md:128; i18n/useTranslation.ts | N3 (1 qator) | skill'da ham bor; hujjatda qisqa qoldir |
| N-21 | n:117-121 | Guard topics-coverage | INV | notification-topics-coverage.spec.ts | N3 | |
| N-22 | n:123-128 | Kuzatuvchi nusxasi: nega | WHY | — | ADR-A | qoida N-23.. da qoladi |
| N-23 | n:130-134 | Yagona manba levels; notification_prefs | INV | notification-levels.ts:26,142; user.entity.ts:110 | N3 | |
| N-24 | n:136-141 | Daraja × rol jadvali | INV | notification-levels.ts:142-148 (admin P:on W/R:off; manager P/W on; boshqalar ALL_ON) | N3 | jadval kodga mos |
| N-25 | n:143-147 | RoutedNotification.watch / personalChannels | INV | notifications.service.ts:140,249 | N3 | |
| N-26 | n:148-150 | Kuzatuvchi=bajaruvchi (doers) | INV | notification-router.service.ts:1249,1266 | N3 | |
| N-27 | n:151-153 | Bitta tanlov, phone ⊂ inApp | INV | notification-levels.ts sanitizeWatchPreferences | N3 | |
| N-28 | n:154-155 | Korxona sozlamasi chegara | INV | notifications.service.ts:140 | N3 | UNVERIFIED chegara tartibi (faqat deliver oqimi o'qildi) |
| N-29 | n:156-161 | Faqat kuzatuvchi rollar; UI | REF | frontend/src/modules/notifications/watch-levels.ts; mobile/app/settings/my-notifications.tsx | N3 | «menyuda nom QISQA» — why |
| N-30 | n:163-168 | Yangi bildirishnoma: addWatchers | INV | notification-levels.spec.ts:86 | N3 | |
| N-31 | n:170-176 | Outbox: bir tranzaksiyada | INV | outbox-events.listener.ts:21; event-outbox.entity.ts | N2 | |
| N-32 | n:178-181 | Ikki yo'l, ATOMAR egallash | INV | outbox.service.ts:92-94 (PENDING→PROCESSING) | N2 | |
| N-33 | n:183-185 | Har iste'molchi o'z qatori | REF | outbox-consumer.ts:12-19 (3 ta consumer) | N2 | |
| N-34 | n:187-192 | Yangi iste'molchi: 4 qadam | INV | outbox-consumer.ts:46,68; 1789700000000-EventOutbox.ts:29 | N2 | |
| N-35 | n:194-196 | Handler IDEMPOTENT, xatoni yutma | INV | outbox.int.spec.ts | N2 | |
| N-36 | n:198-199 | Backoff 1/5/15/60/360, failed qoladi | INV | outbox.service.ts:23,167-182 | N2 | |
| N-37 | n:202-204 | log() navbatga; @OnEvent osma | INV | order-activity-log.service.ts:63 | N2 | |
| N-38 | n:205-208 | «Hodisa navbati» /platform/outbox | REF | App.tsx:665; platform-outbox.controller.ts | N2 | «Ilgari…» why |
| N-39 | n:209-211 | source_activity_id unikal indeks | INV | notification.entity.ts:15 | N2 | |
| N-40 | n:212-213 | Vaqtli eslatmalar navbatdan o'tmaydi | INV | notification-scheduler.service.ts:44,156 | N2 | |
| N-41 | n:214-222 | Bir tikda bir odamga BITTA xabar (batch) | INV | reminder-batch.ts:38; scheduler:156; reminder-batch.spec.ts:59 | N2 | +why (2026-11-23 iqtibos) |
| N-42 | n:224-225 | «Kanal holati: Telegram real, SMS Eskiz» | STALE | «pastda «SMS — Eskiz.uz»» — bo'lim notifications.md da yo'q (endi docs/agents/sms-kabinet-web.md) | DROP | holat izohi, dangling ref |
| N-43 | n:227-231 | Uch savol: kim, qancha, kimga | REF | — | N4 | |
| N-44 | n:233-238 | Aktyor LAVOZIM+ISM, resolveActor | INV | notification-router.service.ts:124; notification-audience.spec.ts:52 (actorById) | N4 | |
| N-45 | n:239-242 | Sarlavha yoki tana? | RED | .claude/skills/cleanet-copy/SKILL.md:33-36 | N4 | skill'da deyarli aynan |
| N-46 | n:243-248 | Tana `·` faktlar, fillSegments | INV | render-notification.ts:154,599 | N4 | |
| N-47 | n:249-252 | Xom qiymat yuboring | RED | cleanet-copy SKILL.md ~:90 («Xom qiymat yubor») | N4 | notification-actor.ts:45,59 yo'li qoldir |
| N-48 | n:253-256 | Valyuta so'zi faqat shablonda | RED | cleanet-copy SKILL.md (formatMoney qoidasi); guard notification-messages-coverage.spec | N4 | guard bor — 1 qator |
| N-49 | n:257 | Son 0 bo'lsa parametr yo'q | RED | cleanet-copy SKILL.md:96 | N4 | |
| N-50 | n:258-267 | Raqamlar HODISADAN | INV | router:475 metaCount; notification-order-closed.spec.ts | N4 | +why («Qarz: 142 500») |
| N-51 | n:268-270 | Sarlavhadagi so'z tanada takrorlanmasin | RED | cleanet-copy SKILL.md:36 | N4 | |
| N-52 | n:271-275 | Buyurtma darajasida aktyor yo'q (order_packaged) | INV | notification-router.service.ts:637 | N4 | |
| N-53 | n:276-284 | Buyruq faqat bajaruvchiga, `_watch` | INV | notification-audience.spec.ts; router:1233-1241 (`dispatch_staff_handed_watch`) | N4 | skill'da ham qisqa (SKILL.md ~:40) |
| N-54 | n:285-286 | Muddat sutkadan oshsa kun bilan | INV | scheduler:108; frontend notification-format.ts formatRemaining | N4 | |
| N-55 | n:287-292 | Mijoz ismi yorliqsiz turmaydi | RED | cleanet-copy SKILL.md:28-29; guard notification-messages-coverage.spec | N4 | |
| N-56 | n:293-295 | Mijoz ismi faqat kerak joyda | REF | — | N4 | |
| N-57 | n:297-307 | Mijoz yo'li: faqat yangilik nuqtasi | INV | router:450,973 comingFacts; notification-customer-journey.spec | N5 | |
| N-58 | n:309-313 | Qarz eslatmasi muddat qo'yilgan kuni yo'q | INV | notification-customer-journey.spec.ts:378 debtDueSetToday | N5 | |
| N-59 | n:315-320 | Olib ketish/usta vaqti belgilansa → mijozga | INV | router:920-926 (ORDER_UPDATED, changes.pickupWindow) | N5 | |
| N-60 | n:321-337 | Bekor/Bajarilmadi/qaytarish/to'lov/…_to_customer | INV | messages.ts:35-37,142 (order_cancelled_field, pickup_to_customer, washer_join_rejected); router:2537,2617 | N5 | |
| N-61 | n:338-345 | «Buyurtma ochildi» har yo'l bilan | INV | order-requests.service.ts:2110; sales-follow-up-conversion.handler.ts:71 | N5 | |
| N-62 | n:346-351 | ATAYLAB YO'Q xabarlar (4) | INV | router:3170 wasReadyBefore | N5 | rationale ichida |
| N-63 | n:353-354 | Faktlar KARTADA (customerFacts) | REF | — | N5 | |
| N-64 | n:355-359 | «Tayyor» ORDER_STATUS_CHANGED dan | INV | router:637,669,3189 | N5 | +why |
| N-65 | n:360-361 | Botga ulanmagan mijozga SMS to'rt shablonda | STALE | CUSTOMER_SMS_KINDS = 12 tur (customer-sms.ts:47-59: on_way, ready, …, login_code, family_code) | N5 | «to'rt» → 12; yoki SMS hujjatiga havola |
| N-66 | n:364-367 | Yangi matn: NOTIFICATION_MESSAGE_KEYS + 4 til | INV | notification-messages.ts | N4 | |
| N-67 | n:369-375 | Guard notification-messages-coverage | INV | spec mavjud | N4 | |

### leads-inbox.md

| # | Source | Unit | Bucket | Evidence | Target | Notes |
|---|---|---|---|---|---|---|
| L-1 | l:5-11 | So'rov ALOHIDA jadval (customer_follow_ups dan) | WHY | 1792670000000-CustomerOrderRequests.ts; entity customer-order-request.entity.ts:164 | ADR-B (+L1 qisqa) | |
| L-2 | l:12-13 | Tuzilgan maydonlar | REF | entity | L1 | kod/sxema ko'rsatadi → condense |
| L-3 | l:14-18 | «Rad etish» YO'Q, qo'ng'iroq natijasi + calling belgi | INV | entity:351 calling_by_id; controller:266,277 | L1 | +why |
| L-4 | l:19-22 | Kelishildi → forma, converted O'ZI | INV | follow-ups sales-follow-up-conversion.handler.ts:18; order-requests.service.ts convertForOrder | L1 | |
| L-5 | l:23-30 | So'rov izohga YOZILMAYDI (Reference) | INV | OrderRequestReference.tsx:23; order-request-href.spec.ts:41 | L1 | +why |
| L-6 | l:31-32 | Javob bermadi, MAX_ATTEMPTS=3 | INV | entity:102 | L1 | |
| L-7 | l:33-34 | Keyinroq → callback_at | INV | controller; scheduler | L1 | |
| L-8 | l:35-36 | Voz kechdi | INV | entity | L1 | |
| L-9 | l:37-42 | Soxta: 30 kun to'siq, mijoz o'chadi | INV | entity:106 BLOCK_DAYS=30 | L1 | |
| L-10 | l:43-45 | Ochiq ro'yxat tartibi, counts.due | STALE | ro'yxat tartibi/badge endi INBOX_VIEWS + inboxWaitingSql (request-inbox.ts:30; service.ts:1025-1046) — L-45/L-51 da | DROP | superseded |
| L-11 | l:46 | new_customer vaqtdan taxmin emas | INV | entity | L1 | |
| L-12 | l:47-49 | Yangi mijoz faqat Telegram kontakt; ochiq so'rov advisory lock | INV | customer-bot-request.service.ts:276,360 (advisory lock) | L1 | cheklov faqat bot kanali; L-31 (ismsiz odam) ga ishora |
| L-13 | l:50-54 | Ro'yxat va natija oynasi (CallDialog, 4 katak) | RED | UI tafsiloti; L-49 «BITTA joyi» ni almashtirgan | DROP | OutcomeOptionGrid kodda |
| L-14 | l:55-58 | «Qachon» — nimaning vaqti | INV | customer-schedule-copy.spec.ts:33 orderAskWhen | L1 | +why |
| L-15 | l:59-60 | Qayta qo'ng'iroq KUN+SOAT tugmalari | RED | UI detal | DROP | |
| L-16 | l:61-63 | Natijasiz yopilsa calling belgisi olinadi | INV | controller:277 DELETE :id/calling | L1 | |
| L-17 | l:64 | Konversiyada mijozga «#N ochildi» xabari | RED | L-4 + N-61 (notifyOrderOpened) | DROP | «#N» — loyiha qoidasi «№ N» (CLAUDE: buyurtma raqami) — matn eskirgan |
| L-18 | l:65-68 | Menyu bandi NavFlags.orderRequests, mobil yo'q | REF | role-access.ts:781,873; useCompanyBranding.ts:223 (`data != null`) | L3 | 1 qator |
| L-19 | l:69-70 | xabar bot_order_request: kim oladi | RED | L-46 forLead (docs xuddi shu yerda); notification-emoji.ts:97 | DROP | forLead barchasini qamraydi |
| L-20 | l:71-72 | Mijoz so'rovini botda ko'radi/bekor | REF | telegram-customer-bot.service.ts:697 req_x: | L1 | |
| L-21 | l:73-80 | Bekor qilish sababi keyin/ixtiyoriy | INV | entity:122 CUSTOMER_CANCEL_REASONS; copy.ts:1592 rcx:; customer-bot-request.service.ts:198 | L1 | +why |
| L-22 | l:81-93 | via/submitted_at: qayerda to'ldirilgan | INV | customer-bot-request.service.ts:664; request-text.ts:27 | L1 | |
| L-23 | l:95-107 | Bitta odam — bitta karta, duplicates/merge | INV | customers.controller.ts:121; customers.service.ts:948; customer-merge.int.spec.ts | L2 | |
| L-24 | l:108-111 | «Aloqa manzillari» jadvali ATAYLAB yo'q | WHY | CustomerDetailPage.tsx:1101 LinkedChannels | ADR-C | |
| L-25 | l:112-114 | Murojaatni berish /assign | INV | controller:323 | L3 | |
| L-26 | l:115-118 | Vaqti o'tgan Keyinroq → order_request_slow | INV | order-requests.service.ts:2703,2752 | L3 | L-48 bilan birlashtir |
| L-27 | l:122-132 | Kiruvchi qo'ng'iroq kartasi (announceIncoming) | INV | telephony.service.ts:104,242; controller:105 | L1 | |
| L-28 | l:133-141 | Natijasi yozilmagan qo'ng'iroq sweepAnswered | INV | missed-call-requests.int.spec.ts:411 | L1 | |
| L-29 | l:142-143 | «Jonli Zadarma bilan sinalmagan» | STALE | progress izohi (2026-11-20); tekshirib bo'lmaydi | DROP | UNVERIFIED |
| L-30 | l:147-159 | Javobsiz qo'ng'iroq → murojaat | INV | entity:235; MissedCallRequestsService; matn `LEAD_MARKETING_CONTEXT.md` → fayl endi docs/legacy/lead-marketing-context.md | L1 | havolani tuzat; «bot-request:» qulf cheklovi |
| L-31 | l:160-166 | Notanish raqam ODAM sifatida saqlanadi | INV | customer.entity.ts:21 name_unknown; 1793390000000-LeadCore.ts:8 | L2 | |
| L-32 | l:167-169 | Tizim ochgan so'rov mijozga ko'rinmaydi | INV | entity:99 CUSTOMER_SUBMITTED_SOURCES=['telegram'] | L1 | |
| L-33 | l:170-176 | not_order «Boshqa masala» | INV | lead-funnel.int.spec.ts:189 otherMatters | L1 | «2026-11-21 gacha» — why |
| L-34 | l:180-192 | Odamlar bazasi va bosqich (HubSpot) | INV | customer-stage.util.ts:15; .spec.ts:8 (RHYTHM_MIN_ORDERS) | L2 | +why; «18-noyabr qarorini ALMASHTIRADI» — tarix → ADR-C |
| L-35 | l:193-198 | Yangi mijozlar = birinchi buyurtma | INV | customer-stage.util.ts:33; reports.service.ts:312 | L2 | |
| L-36 | l:199-203 | Ismsiz odam: buyurtma ochilmaydi | INV | customers.service.ts:781; follow-ups.service.ts:279 | L2 | |
| L-37 | l:204-207 | first_contact_at, defer_reason | INV | entity:384,377 | L1 | |
| L-38 | l:208-223 | Operator qo'ng'irog'i = murojaat; sotuv birlashtirilgan | INV | follow-ups.service.ts:409,949; 1793400000000-SalesFollowUpsToRequests.ts | L1 | App.tsx:314 `/follow-ups/scheduled`→redirect |
| L-39 | l:224-227 | Odam kartasi «Murojaatlar» tabi | REF | CustomerRequestsCard.tsx:16; controller:243 | L2 | |
| L-40 | l:228-234 | Voronka — «Hisobotlar → Mijozlar» ichida `LeadFunnelSection` | STALE | `LeadFunnelSection` kodda YO'Q; /reports/customers → /customer-results (App.tsx:493); endpoint reports.controller.ts:229 bor | L4 (rewrite) | qoidalar (yangi/qaytgan alohida, soxta sanalmaydi) INV qoladi |
| L-41 | l:235-238 | «Mijozlar bilan ishlash» menyu guruhi | STALE | role-access.ts:496-535: guruhda E'lonlar (`/announcements`) va SMS xabarnoma (`/promo-sms`) ham bor (rahbar); hujjat ro'yxati to'liq emas | L3 | ro'yxatni kodga moslash |
| L-42 | l:239-267 | «Natijalar» sahifasi (6 savol, grafiklar, operator sahifasi) | INV | reports.controller.ts:250; reports.service.ts:116 MISSED_CALLBACK_SQL,4087 | L4 | uzun; ~35% condense (UI tafsilotlar RED) |
| L-43 | l:268-279 | AI lead_results + 4 topilma | INV | business-health-rules.ts:677-678; assistant-tool-planner.service.ts:102; lead-health-rules.spec.ts | L4 (ai-assistant.md ga ishora) | |
| L-44 | l:280-291 | Qaytarish (winback) | INV | controller:122,137; service:2324,2388; entity:413 | L4 | |
| L-45 | l:292-298 | Qayta qo'ng'iroq eslatmasi bitta xabarga | INV | callback-reminder.spec.ts:1 | L3 | |
| L-46 | l:299-315 | Murojaatlar IKKI o'q: doira va holat | INV | request-inbox.ts:22,30 (scopes/views); service.ts:999-1046 | L3 | `Menda`/`Jarayonda` tablari olib tashlangan |
| L-47 | l:316-324 | Xabar KIMGA — forLead | INV | instagram-ai-agent.service.ts:742; instagram-inbox.int.spec.ts:153 | L3 | |
| L-48 | l:325-339 | Odam olgach AI JIM (humanTookOver) | INV | instagram-ai-agent.service.ts:472; telegram-customer-bot.service.ts:378 | L3 | L-75d bilan dup — birlashtir |
| L-49 | l:340-346 | lead_response_minutes ogohlantirishi | INV | timing-rules.ts:104; service.ts:2752 | L3 | |
| L-50 | l:348-356 | «BITTA joyi» (Kommo naqshi) | WHY | — | ADR-D | QAYTARMA qoidasi 1 qatorda L3 da |
| L-51 | l:357-363 | Har qiziqqan odam — murojaat; bot_chat leadNeedOf | INV | customer-bot-ai-rules.spec.ts:1135; request-inbox.int.spec.ts:715 | L3 | |
| L-52 | l:364-374 | «Ko'rinishlar USTUNDA saqlanmaydi» (Menda, Jarayonda) | STALE | INBOX_VIEWS = waiting,due,later,ai,working,closed (request-inbox.ts:30-37); «Menda» olib tashlangan (request-inbox.ts:19); hujjatning o'zi L-46 da shuni aytadi | L3 (merge → L-46) | ichki zidlik |
| L-53 | l:375-382 | O'rtada kanalga qarab; ichki izoh | INV | instagram.controller.ts:106,113 (notes); telegram-chat.controller.ts:43 | L3 | |
| L-54 | l:383-384 | O'ngda murojaat (UI ro'yxati) | RED | UI; request-parts.tsx | DROP | |
| L-55 | l:385-394 | Holat leadStage, autoCloseStale | INV | lead-pipeline.int.spec.ts:124,175; migr 1793500000000 | L3 | «issiq/iliq/sovuq olib tashlangan» — why |
| L-56 | l:395-399 | Qo'ng'iroqlar menyusi, redirectlar | RED | App.tsx:289,306-316 (redirectlar kodda); role-access.ts:496 | L3 (1 qator) | |
| L-57 | l:400-418 | Telegram yozishma, eslatma, auto-taqsimlash, birlashtirish | INV | telegram-chat.controller.ts:43-62; company.entity.ts:293; service.ts:1350; controller:346,353 | L3 | |
| L-58 | l:419-435 | O'ng ustun: requestState, aiIssue, DONE_CLAIM_RE | INV | RequestLeadFacts.tsx:35; customer-bot-ai-rules.ts:1268 | L3 | UI qismi condense |
| L-59 | l:436-454 | Joylashuv (segment tab, Jamoa, ChatStateBanner) | REF | InstagramChatPanel.tsx:454; InboxTeamView.tsx:47; controller:75 | L3 | «Ro'yxat \| Jamoa» — keyingi L-61 «Ro'yxat\|Bosqichlar\|Jamoa» ni almashtirgan (UI ichki zid) |
| L-60 | l:455-468 | Tez javoblar (quick_replies, vars) | INV | company.entity.ts:296; instagram.controller.ts:84,91; ChatComposer.tsx:107 | L3 | |
| L-61 | l:470-505 | «Qo'ng'iroq keldi» (call-start) | INV | controller:112,165; CallStartDialog.tsx:39; InboxBoardView.tsx:37 | L1 | +why («sinab ko'rilgan va QAYTARILGAN») |
| L-62 | l:507-542 | Kanal va manba ajratilgan | INV | entity:69 CONTACT_CHANNELS, :94; customer.entity.ts:69; 1793550000000 | L5 | |
| L-63 | l:521-527 | «Mijoz bilan aloqa» menyu bandi → … | STALE | hujjatning o'zi «2026-11-21 dan menyuda YO'Q»; role-access.ts da `nav.customerContact` yo'q (faqat AssistantMessageBody.tsx:120 xaritasi) | DROP | |
| L-64 | l:537-539 | «Hali YO'Q: … odam kartalarini birlashtirish» | STALE | birlashtirish bor: customers.controller (merge), order-requests.controller.ts:353 | DROP | |
| L-65 | l:544-570 | Reklama kuzatuvi (kampaniya, /start c_) | INV | marketing-attribution.ts:15,117,148; marketing-visit.entity.ts:16; marketing.service.ts:29 | L5 | «Direct aniqlanmaydi — Meta (3-bosqich)» eskirgan → L-66 |
| L-66 | l:572-592 | Instagram reklama referral | INV | marketing-attribution.ts:117; marketing.controller.ts:58,65; 1793560000000 | L5 | WhatsApp/target tahlili rad etilgani → ADR-E |
| L-67 | l:594-598 | orders.customer_source | INV | order.entity.ts:68; orders.service.ts:444; order-delivery.service.ts:1699 | L5 | «hali ishlatilmaydi» — UNVERIFIED (reports da topilmadi) |
| L-68 | l:601-607 | Meta ilovasi platformaga bitta | REF | PlatformMetaTab.tsx:26 | L6 | |
| L-69 | l:608-612 | platform_settings meta_*, getMetaConfig | INV | instagram-connect.service.ts:74; 1793420000000-MetaPlatformSettings.ts | L6 | |
| L-70 | l:613-617 | Unified login, META_REDIRECT_PATH | REF | instagram-connect.service.ts:18,226 | L6 | |
| L-71 | l:618-623 | Webhook GET/POST, rawBody, describeWebhook | INV | meta-webhook.controller.ts:46,58; meta-webhook-journal.ts:8 | L6 | |
| L-72 | l:624-632 | Korxona ulashi (connect-url/connect) | INV | instagram.controller.ts:139,146; company-instagram-account.entity.ts:14 | L6 | |
| L-73 | l:633-639 | Direct → murojaat, mid unikal, echo | INV | instagram-inbox.service.ts | L6 | UNVERIFIED mid unikal (entity ochilmadi) |
| L-74 | l:640-645 | Instagram'da telefon yo'q | INV | controller:303 POST :id/phone | L6 | +why |
| L-75 | l:646-649 | Javob 24 soat, HUMAN_AGENT yo'q | INV | meta-webhook-rules.ts:191; instagram-thread.service.ts:26 | L6 | |
| L-76 | l:650-656 | Nashr qilinmagan ilova; Advanced Access | REF | App.tsx:166-167 (/privacy,/data-deletion) | L6 | davlat/ops izohi; condense |
| L-77 | l:657-659 | Oxirgi webhook xabarlari (xotirada) | REF | meta-webhook.controller.ts:85; meta-webhook-journal.ts:24 | L6 | |
| L-78 | l:660-670 | AI agent: yoqish, bridge, telefon, 4 s | INV | instagram-ai-agent.service.ts:68; company.entity.ts:280 | L6 | |
| L-79 | l:671-677 | Operator yozsa AI jim; AI'ga qaytarish | INV | entity:404,428 ai_paused_at/ai_resumed_at; controller:173 | L6 | L-48 bilan birlashtir |
| L-80 | l:678-685 | Kun bo'yicha UI, chegara 20/5, aiIssue, profile pic | REF | instagram_profile_pic entity:223; handlesAlone :137 | L6 | UI qism condense |
| L-81 | l:686-693 | Xotira — yozishmadan | INV | instagram-ai-agent.service.ts:286,544 | L6 | |
| L-82 | l:694-698 | handoff = BELGI, AI davom etadi | INV | instagram-ai-agent.service.ts:761; entity:391 | L6 | +why |
| L-83 | l:699-708 | Uslub, seen/typing, migratsiyalar | REF | customer-bot-ai-rules.ts:569; instagram-ai-agent.service.ts:445-447 | L6 | |
| L-84 | l:709-710 | Guardlar (meta) | INV | meta-webhook-rules.spec.ts; instagram-inbox.int.spec.ts | L6 | |

(Boshqa bo'limlar ham mavjud: «Guard:» qatorlari har blok ichida — hisobga olingan, yo'qotish yo'q.)

## STALE_OR_CONTRADICTS_CODE

- **n:102-109 (N-19)** «Ikonka: `NotificationBell.tsx` `TYPE_ICON`». Kod: `TYPE_ICON` — `frontend/src/modules/notifications/notification-icons.ts:94`. Proposal: rewrite yo'l.
- **n:224-225 (N-42)** «SMS — Eskiz… (pastda «SMS — Eskiz.uz»)». Bu hujjatda bunday bo'lim yo'q; endi `docs/agents/sms-kabinet-web.md`. Proposal: delete.
- **n:360-361 (N-65)** «SMS faqat to'rt shablonda». Kod: `CUSTOMER_SMS_KINDS` 12 tur (`customer-sms.ts:47-59`). Proposal: rewrite → «faqat `customer-sms.ts` shablonlari» + havola.
- **l:43-45 (L-10)** Ochiq ro'yxat tartibi / `counts.due`; superseded: `INBOX_VIEWS` (`request-inbox.ts:30`), badge `inboxCounts` (`order-requests.service.ts:1025-1046`). Proposal: delete.
- **l:228-234 (L-40)** «`LeadFunnelSection` … «Hisobotlar → Mijozlar» ichida». Komponent yo'q; `/reports/customers` → `/customer-results` (`App.tsx:493`); `lead-funnel` endpoint bor (`reports.controller.ts:229`). Proposal: rewrite (voronka qoidalari L4 da, joyi «Natijalar»).
- **l:235-238 (L-41)** Menyu ro'yxati to'liq emas: guruhda E'lonlar va SMS xabarnoma ham (`role-access.ts:510-518`). Proposal: rewrite.
- **l:364-374 (L-52)** «Menda», «Jarayonda (… gacha Hammasi ochiq)» ko'rinishlari; kodda `waiting, due, later, ai, working, closed` (`request-inbox.ts:30-37`), `request-inbox.ts:19` «Menda … olib tashlangan». Hujjat o'z L-46 bilan zid. Proposal: delete/merge.
- **l:436-448 (L-59)** «Ro'yxat | Jamoa» vs l:497 «Ro'yxat | Bosqichlar | Jamoa» (`InboxBoardView`, `InboxTeamView`, controller `board`/`inbox/team`). Proposal: bitta variantga keltir.
- **l:521-527 (L-63)** «Yangi buyurtma» menyu bandi → «Mijoz bilan aloqa»; o'zi «2026-11-21 dan menyuda YO'Q». Proposal: delete.
- **l:537-539 (L-64)** «Hali YO'Q: … odam kartalarini birlashtirish» — bor (`order-requests.controller.ts:353`, customers merge). Proposal: delete.
- **l:568-569 (L-65)** «Instagram Direct'ga yozganlar aniqlanmaydi — Meta (3-bosqich)» — referral bilan hal (l:572, `marketing-attribution.ts:117`). Proposal: rewrite.
- **l:147-148 (L-30)** `LEAD_MARKETING_CONTEXT.md` — fayl endi `docs/legacy/lead-marketing-context.md`. Proposal: havolani yangila yoki o'chir.
- **l:22, 64 (L-17)** «mijozga «#N buyurtma ochildi»» — loyihada «№ N» (CLAUDE.md: buyurtma raqami). Proposal: matnni «№ N» ga.
- **l:142-143 (L-29)** «Jonli Zadarma bilan sinalmagan» — holat izohi, tekshirib bo'lmaydi. Proposal: delete.

## REDUNDANT

- N-20, N-45, N-47, N-48, N-49, N-51, N-55 (+N-53 qisman): `.claude/skills/cleanet-copy/SKILL.md` (:28-29, :33-36, :90-96, :128) da bor. Variant: qoidalarni N4 da qoldirib skill'dan havola qil, yoki skill'ni yagona manba qil (zero-overlap: bittasini tanla).
- L-13, L-15, L-54, L-56: sof UI tafsiloti — komponent nomi/kod ko'rsatadi (`OutcomeOptionGrid`, `request-parts.tsx`).
- L-17 ← N-61/L-4 (shu xabar); L-19 ← L-47 (forLead).
- L-26 ↔ L-49 (`order_request_slow` ikki joyda); L-48 ↔ L-79 (AI jim — ikki joyda) — birlashtirish.
- N-8/N-10/N-16/N-21/N-67 — guard qatorlari: har fayl boshidagi «Guard specs:» ga ko'chiriladi.
- AI-lead_results (L-43) qisman `docs/agents/ai-assistant.md` ga tegishli — dup tekshirilsin (UNVERIFIED).

## DECISION_WHY candidates

- **ADR-A «Kuzatuvchi nusxasi shaxsiy sozlama»**: N-22 (korxona mavzusi bajaruvchini ham o'chirardi), N-29 qisqa menyu nomi, N-41 batch (2026-11-23).
- **ADR-B «So'rov ALOHIDA jadval, rad etish emas natija»**: L-1, L-3, L-5, L-14, L-21 (sabab keyin ixtiyoriy), L-33 («Boshqa masala»).
- **ADR-C «Odam bazasi: kontakt + murojaat (HubSpot)»**: L-24 (aloqa manzillari jadvali yo'q), L-34 (18-noyabr qaror almashtirilgan), L-31.
- **ADR-D «Murojaatlar — bitta ish joyi; issiq/iliq/sovuq, Menda/Jarayonda olib tashlangan»**: L-50, L-52, L-55, L-59, L-61 («birinchi bog'lanishni natijagacha qoldirish QAYTARILGAN»).
- **ADR-E «Reklama/Instagram/WhatsApp qamrovi»**: L-66 (target tahlili keyinga, WhatsApp kerak emas), L-74, L-82 (handoff = belgi, AI jim emas).
- **ADR-F «Outbox + migratsiya enum insidenti»**: N-9 (production'da ishlamagan hodisalar), N-38 («Ilgari … logga yo'qolardi»), N-50 (commit bo'lmagan qiymat — «Qarz: 142 500»).

## Proposed files

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| docs/agents/notifications/order-activity-log.md | `backend/src/common/services/order-activity-log.service.ts`, `backend/src/common/enums/index.ts` (OrderActivityType), `backend/src/migrations/**`, `frontend/src/modules/orders/utils/order-activity*.ts`, `order-changes.ts`, `frontend/src/components/orders/activity-type-icon.ts` | notification-activity-coverage.spec, migrations/migration-enum-sync.spec, frontend order-activity-coverage.spec | ~110 | yangi OrderActivityType yoki jurnal yozuvi qo'shishdan oldin |
| docs/agents/notifications/outbox-delivery.md | `backend/src/common/outbox/**`, `backend/src/modules/notifications/notification-outbox.handler.ts`, `notification-scheduler.service.ts`, `reminder-batch.ts`, `backend/src/modules/platform-outbox/**` | outbox.int.spec, reminder-batch.spec, followup-reminder.spec | ~75 | yangi iste'molchi, handler yoki vaqtli eslatma yozishdan oldin |
| docs/agents/notifications/topics-and-watch-levels.md | `backend/src/modules/notifications/notification-topics.ts`, `notification-levels.ts`, `notifications.service.ts`, `notification-settings.service.ts`, `frontend/src/modules/notifications/**` | notification-topics-coverage.spec, notification-levels.spec, frontend watch-levels.spec | ~110 | yangi bildirishnoma turi/mavzu/daraja qo'shishdan oldin |
| docs/agents/notifications/message-copy.md | `backend/src/modules/notifications/notification-router.service.ts`, `notification-messages.ts`, `notification-actor.ts`, `frontend/src/modules/notifications/lib/**`, `frontend/src/i18n/locales/*` (`notif`) | notification-messages-coverage.spec, notification-order-closed.spec, notification-audience.spec | ~90 | xabar matni yoki router shoxi yozishdan oldin |
| docs/agents/notifications/customer-journey.md | `notification-router.service.ts` (`notifyCustomer`, `comingFacts`), `notification-scheduler.service.ts`, `backend/src/modules/sms/customer-sms.ts`, `order-requests.service.ts` (`notifyOrderOpened`) | notification-customer-journey.spec | ~100 | mijozga ketadigan xabar qo'shish/o'zgartirishdan oldin |
| docs/agents/leads/request-lifecycle.md | `backend/src/modules/order-requests/**`, `backend/src/entities/customer-order-request.entity.ts`, `backend/src/modules/telephony/**`, `backend/src/modules/telegram-bot/customer-bot-request.service.ts`, `frontend/src/components/order-requests/**` | operator-call-requests.int.spec, missed-call-requests.int.spec, order-request-href.spec | ~190 | so'rov natijasi, qo'ng'iroq oqimi, not_order, bekor qilish sababi |
| docs/agents/leads/people-and-stages.md | `backend/src/modules/customers/**`, `backend/src/common/utils/customer-stage.util.ts`, `frontend/src/pages/CustomerDetailPage.tsx` | customer-stage.util.spec, customer-merge.int.spec | ~100 | mijoz bosqichi, takror karta/merge, ismsiz odam |
| docs/agents/leads/inbox-workspace.md | `backend/src/modules/order-requests/request-inbox.ts`, `lead-pipeline.ts`, `order-requests.service.ts`, `telegram-bot/telegram-chat.*`, `frontend/src/pages/OrderRequestsPage.tsx`, `frontend/src/modules/order-requests/**`, `role-access.ts` (customerWorkNavGroup) | request-inbox.int.spec, lead-pipeline.int.spec, callback-reminder.spec, inbox-row-state.spec, lead-steps.spec | ~190 | Murojaatlar ro'yxati/doira-holat, taqsimlash, AI jim bo'lishi, tez javob |
| docs/agents/leads/results-and-reports.md | `backend/src/modules/reports/reports.service.ts` (lead*), `reports.controller.ts`, `backend/src/modules/ai-assistant/health/lead-health-rules.ts`, `frontend/src/pages/CustomerResultsPage.tsx`, `frontend/src/components/customer-results/**` | lead-funnel.int.spec, lead-health-rules.spec | ~90 | Natijalar/voronka/winback hisobotini o'zgartirishdan oldin |
| docs/agents/leads/marketing-attribution.md | `backend/src/modules/marketing/**`, `marketing-attribution.ts`, `backend/src/entities/marketing-*.ts`, `customer.entity.ts` (source/campaign), `orders.service.ts` (customerSource), `frontend/src/pages/reports/MarketingPage.tsx` | marketing.int.spec, contact-channels.spec | ~80 | reklama, kanal/manba, tushum atributsiyasi |
| docs/agents/leads/meta-instagram.md | `backend/src/modules/meta/**`, `backend/src/modules/customer-bot-ai/customer-bot-ai-rules.ts` (instagram), `frontend/src/components/instagram/**`, `PlatformMetaTab.tsx`, `InstagramChatPanel.tsx` | meta-webhook-rules.spec, instagram-ai-rules.spec, instagram-inbox.int.spec | ~160 | Meta webhook, Instagram ulash/Direct, Instagram AI agent |

Estimates above are upper bounds (condensing UI details, UNVERIFIED items kept as noted); no file exceeds ~200 lines, none needs sub-files. Net: 1085 source lines -> ~1000 target lines incl. headers; 14 STALE units and ~15 RED units removed.
