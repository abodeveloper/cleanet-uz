# Audit E — customer-bot / customer-cabinet / sms-kabinet-web / eskiz-sms-rules

Paths below are relative to `backend/src/` unless stated (`fe:` = `frontend/src/`). Units merged: sub-bullets of one bold rule count as that rule's unit (marked "+sub"). Target codes refer to "Proposed files" (T1..T13).

## Audit

| # | Source | Unit | Bucket | Evidence | Target | Notes |
|---|---|---|---|---|---|---|
| B1 | customer-bot.md:7 | Ikki bot — ikki auditoriya (+4 sub) | ACTIVE_INVARIANT | modules/telegram-bot/telegram-bot.service.ts:186 (`COPY.platformNotStaff`); migrations/1792700000000-CustomerChatPerCompany.ts:20; telegram-bot-split.spec.ts exists | T1 | +why («Ilgari bitta servis…», foydalanuvchi topgan) -> ADR-bot-split |
| B2 | customer-bot.md:31 | Mijoz matni bitta faylda | ACTIVE_REFERENCE | modules/telegram-bot/telegram-customer-copy.ts:38-60 (`CBTN`/`cbtn`) | T1 | 2 satr |
| B3 | customer-bot.md:35 | Til — kontekst, `telegram_chat_prefs` | ACTIVE_INVARIANT | entities/telegram-chat-pref.entity.ts:11; customer-app-locales.spec.ts:20 (`withBotLocale`) | T1 | Faqat bot tili (uz/ru); `app_locale` -> T8 |
| B4 | customer-bot.md:44 | `customer_bot_settings` defaultlari | ACTIVE_REFERENCE | common/settings/customer-bot.ts:127 (`rating: true`), :132 (`ai: {enabled:false}`) | T1 | «defaultlar» istisnosi qoidasi AGENTS/conventions'da bor — shu yerda faqat qiymatlar |
| B5 | customer-bot.md:50 | /start salomlashuvi tuzilma qat'iy | ACTIVE_INVARIANT | common/settings/customer-bot.ts:38,44 (`welcomePhoto`,`descriptionRu`); customer-bot-welcome.spec.ts exists | T2 | +why (parda yuvmaydigan korxona) |
| B6 | customer-bot.md:65 | Sozlamani saqlash mijozni uzmaydi | ACTIVE_INVARIANT | modules/companies/companies.service.ts:886 (`botChanged`), :106 (`customerBotProfile`) | T1 | +why («Ilgari server username…») |
| B7 | customer-bot.md:75 | Bot javoblari — emojisiz sarlavha | ACTIVE_INVARIANT | telegram-customer-copy.spec.ts («vazmin ko'rinish») exists | T1 | +why («bachkana»); «Ishlarimiz menyuda emas» — B-bo'lagi pastda B38 bilan zid |
| B8 | customer-bot.md:85 | Buyurtma oqimi — BITTA panel | ACTIVE_INVARIANT | telegram-customer-flow.service.ts:399 (`showPanel`); telegram-customer-bot.service.ts:241 (`dropFlowPanel`); order-flow-panel.spec.ts | T1 | +why («Ilgari har qadam yangi xabar»); satr 91 da «Guard:… Guard:… Quyidagi qoida endi…» — tahrir qoldig'i |
| B9 | customer-bot.md:95 | Xabar dizayni — 1 emoji, faktlar kartada (+5 sub) | ACTIVE_INVARIANT | telegram-copy.ts:96 (`foldCard`), :44 `iconLine`, :60 `sectionPad`, :73 `iconBullet` (guard rad etadi) | T1 | +why («foydalanuvchi chiroyli emas») |
| B10 | customer-bot.md:109 | Rangli tugma (Bot API style) | ACTIVE_INVARIANT | telegram-customer-copy.ts:40 (`style:'success'` ishlatilgan) | T1 | +why (Premium talabi) |
| B11 | customer-bot.md:117 | Tugmalar qisqa, qatorda ≤2 | ACTIVE_INVARIANT | telegram-customer-copy.ts:142 (`MAX_BUTTONS_PER_ROW = 2`) | T1 | «Til tugmasi menyuda emas» — faqat bog'langan mijoz uchun; `prospectKeyboard` da `LANGUAGE` menyuda bor (telegram-customer-copy.ts:206-212) -> aniqlashtir |
| B12 | customer-bot.md:124 | Migratsiya faylidan faqat klass eksport | ACTIVE_INVARIANT | migrations/migration-exports.spec.ts exists | T13 (conventions/db) | Mijoz-bot sohasiga tegishli EMAS — noto'g'ri doc; docs/agents/conventions.md da yo'q (grep) |
| B13 | customer-bot.md:129 | Buyruqlar menyusi bitta manba | ACTIVE_REFERENCE | modules/companies/companies.service.ts:10 (`CUSTOMER_BOT_COMMANDS` import) | T1 | 1 jumla qoladi; «Ilgari ikki joyda» -> why |
| B14 | customer-bot.md:134 | Deploy'dan keyin bot o'zi tuzaladi | ACTIVE_INVARIANT | companies.service.ts:1106 (`healCustomerBots`); companies/customer-bot-healer.ts (module:1) | T1 | |
| B15 | customer-bot.md:142 | Lokal muhit serverning botini o'g'irlamaydi | ACTIVE_INVARIANT | companies.service.ts:1001 (`webhookOwnedElsewhere`), :107 `DEV_WEBHOOK_HOST`; customer-bot-healer.spec.ts | T1 | +why |
| B16 | customer-bot.md:151 | Baho — bir marta, izohdan keyin hodisa | ACTIVE_INVARIANT | common/settings/customer-bot.ts:167 (`LOW_RATING_MAX=3`); telegram-bot/customer-rating.service.ts:99 (`isLogged`) | T3 | |
| B17 | customer-bot.md:158 | Baho va sifat qo'ng'irog'i — bitta ish (+3 sub) | ACTIVE_INVARIANT | common/outbox/outbox-consumer.ts:21 (`QUALITY_FOLLOW_UP_TRIGGERS`); follow-ups/quality-follow-up.handler.ts:97 (`fitToBotRating`) | T3 | +why («Ilgari baho faqat bazaga…») |
| B18 | customer-bot.md:176 | «Sifat nazorati» — 1 sahifa, 3 bo'lim | ACTIVE_REFERENCE | fe:components/quality/QualityTabs.tsx:26, ComplaintsPanel.tsx:50 | T3 | Sarlavha abzasi (kamchiliklar tarixi) -> why |
| B19 | customer-bot.md:183 | Shikoyat — alohida jadval, 2 manba idempotent | ACTIVE_INVARIANT | follow-ups/quality-complaints.service.ts:706 (`remindStale`); follow-ups.service.ts:788 (`openFromCall`); migrations 1793590000000 (file) | T3 | |
| B20 | customer-bot.md:193 | Izohsiz 1–3⭐ — 30 daq keyin | ACTIVE_INVARIANT | telegram-bot/customer-rating.service.ts:186 (`finalizeSilentLowRatings`) | T3 | 30 daq raqami UNVERIFIED |
| B21 | customer-bot.md:196 | Mas'ul va yechim turlari | ACTIVE_INVARIANT | follow-ups/quality-complaints.controller.ts:115,127,139 (assign/resolve/reopen) | T3 | |
| B22 | customer-bot.md:200 | Sifat qo'ng'irog'i sabab ro'yxati bitta | ACTIVE_INVARIANT | common/settings/customer-bot.ts:175 (`RATING_REASONS`) | T3 | |
| B23 | customer-bot.md:205 | Natijalar (stats) bitta 1–5 shkala | ACTIVE_INVARIANT | UNVERIFIED (`stats` fn); frontend components/quality/QualityResultsPanel | T3 | B26 bilan takror («rozi = 4–5») |
| B24 | customer-bot.md:209 | Shikoyat qachon aytilsa — sarlavha (+sub) | ACTIVE_REFERENCE | quality-attribution-rules.spec.ts exists | T3 | konteyner |
| B25 | customer-bot.md:211 | Bitta 1–5 shkala hamma joyda | REDUNDANT | = B23 (stats «rozi=4–5»); fe:components/follow-ups/QualityCallCard.tsx:3 (`RatingScalePicker`) | T3 (merge into B23) | takror |
| B26 | customer-bot.md:215 | Topshirishda e'tiroz; «hammasi joyida» yopmaydi | ACTIVE_INVARIANT | follow-ups/quality-complaints.controller.ts:84,102 (`staff`,`handover-ok`); fe HandoverCheckFields.tsx:9 | T3 | +why (haydovchi yashirardi) |
| B27 | customer-bot.md:223 | Operator «Shikoyatni qayd etish» | ACTIVE_REFERENCE | fe:components/quality/RecordComplaintDialog.tsx:23 | T3 | UI-obvious, 1 satr |
| B28 | customer-bot.md:225 | Bot: qaysi buyumda muammo / «Shikoyat qilish» + Mini App | ACTIVE_INVARIANT | telegram-customer-copy.ts:1651,1682-1684 (`rit:`,`cmp:`,`cmpl`); entities/order.entity.ts:790; customer-app.service.ts:1138,1150,1511 | T3 | Mini App yo'li T7 bilan kesishadi — bu yerda qoladi |
| B29 | customer-bot.md:237 | Sifat qo'ng'iroq vaqti sozlamasi | ACTIVE_REFERENCE | common/settings/timing-rules.spec.ts:31 (`quality_call_delay_hours: 18`) | T3 | timing-rules AGENTS/orders'da ham bo'lishi mumkin — Phase 2'da tekshirilsin |
| B30 | customer-bot.md:239 | Kimning ishiga — attribution | ACTIVE_INVARIANT | follow-ups/quality-attribution-rules.ts:31 (`REASON_ROLES`) | T3 | |
| B31 | customer-bot.md:248 | Baho tugmalari yozuvli + sabab tugmalari | ACTIVE_INVARIANT | notifications/notification-router.service.ts:57 (`ratingKeyboard`); channels/telegram.channel.ts:40 (`replyMarkupRu`); rating-buttons.spec.ts:49 (`rrs:`) | T3 | +why (Oqtepa); migratsiya 1793570000000 |
| B32 | customer-bot.md:263 | To'lov — «Hisobim» faqat yakuniy | ACTIVE_INVARIANT | customer-app.service.ts:59 (`PAYABLE_STATUSES` import) | T4 | |
| B33 | customer-bot.md:268 | Xodim Click havolasi botga (`bot-share`) | ACTIVE_INVARIANT | telegram-bot/customer-pay-link.controller.ts:8; customer-pay-link.spec.ts; mobile/src/features/tasks/PendingClickPayRow.tsx:87 | T4 | |
| B34 | customer-bot.md:276 | Tugma buyurtmani olib yuradi (`cpay:`) | ACTIVE_INVARIANT | customer-pay-flow.spec.ts:104 (`sendPayLink`) | T4 | +why |
| B35 | customer-bot.md:283 | Bitta to'lov so'rovi — summani xodim belgilaydi | ACTIVE_INVARIANT | telegram-customer-flow.service.ts:168 (`payall:`); payments/payments.service.ts:2770 (`customerFullBalance`) | T4 | +why (haydovchi QR'i) |
| B36 | customer-bot.md:302 | Ochiq havola ≠ «to'lov kutilmoqda» (+3 sub) | ACTIVE_INVARIANT | common/utils/advance-payment-link-state.spec.ts:1; fe:components/orders/PaymentCollectFields.tsx:13 (`clickLinkBlocksCollection`); payments/click-link-expire.spec.ts:174,221 | T4 | |
| B37 | customer-bot.md:320 | Portfolio «Ishlarimiz» (parent, ≤60, buyurtma rasmlaridan olinmaydi) | ACTIVE_INVARIANT | modules/portfolio/portfolio.service.ts:21 (`PORTFOLIO_MAX_ITEMS=60`); portfolio.spec.ts | T2 | +why (mijoz roziligi) |
| B38 | customer-bot.md:332 | Portfolio: «menyuda 🖼 Ishlarimiz (Narxlar yonida)» | STALE_OR_CONTRADICTS_CODE | telegram-customer-copy.ts:179-181 «Ishlarimiz menyuda EMAS»; `customerKeyboard` qatorlarida WORKS yo'q (:177-190) | T2 | B7 va kod to'g'ri, bu bullet eskirgan |
| B39 | customer-bot.md:328,336 | Portfolio: metadata o'chirish, Mini App slider | ACTIVE_INVARIANT | modules/portfolio/portfolio-images.ts:26 (`savePortfolioPhoto`); fe:pages/customer-app/works.tsx:101 | T2 | |
| B40 | customer-bot.md:343 | Mijoz qoldig'i = server qoldig'i (`withPendingWaivers`) | ACTIVE_INVARIANT | customer-app.service.ts:92; workshop-flow.md:82 qisqa havola | T4 | +why; workshop-flow.md:82 qisman takror — u yerdagini bir satrga qisqartirish |
| B41 | customer-bot.md:356 | Chegirma va kechish — bitta «Chegirma» | ACTIVE_INVARIANT | customer-app.service.ts:88 (`customerTotals`); telegram-order-format.spec.ts | T4 | +why |
| B42 | customer-bot.md:370 | «Hisobim» ikki raqam alohida | ACTIVE_INVARIANT | entities/customer.entity.ts:109 (`debtBalance`) | T4 | |
| B43 | customer-bot.md:374 | Xarita — sex nuqtasi yagona (`workshopLocation`) | ACTIVE_INVARIANT | common/settings/attendance-rules.spec.ts:3 (`withWorkshopLocation`); fe:components/settings/CustomerContactCard.tsx:65 (`workshopLocationTouched`); geo-locations.md:133 | T2 | geo-locations.md:133 qisman (sex nuqtasi yagona joy) — dedup |
| B44 | customer-bot.md:386 | `contact_links` parent | ACTIVE_REFERENCE | common/settings/contact-links.spec.ts:5 | T2 | |
| B45 | customer-bot.md:391 | Tarmoqlar ro'yxat, qat'iy maydon emas | DECISION_WHY | contact-links.spec.ts (SOCIAL_KINDS) | T2 + ADR | qoida: har tur bir marta — qoladi |
| B46 | customer-bot.md:397 | Havola emas NOM saqlanadi (`socialUrl`) | ACTIVE_INVARIANT | common/settings/contact-links.spec.ts:4-5 | T2 | |
| B47 | customer-bot.md:401 | Botda tarmoq faqat URL tugma (`socialButtons`) | ACTIVE_INVARIANT | telegram-customer-bot.service.ts:69 | T2 | |
| B48 | customer-bot.md:406 | Aloqa kartasi shakli («bot ko'rinishi» yo'q) | DECISION_WHY | fe:components/settings/CustomerContactCard.tsx:45 | ADR (UI) | «Korxona kartasidagi `phone` — Cleanet bilan aloqa» qoidasi T2 da qoladi |
| B49 | customer-bot.md:415 | `contact-links-form.ts` web/mobil | REDUNDANT | fayl nomi koddan ko'rinadi | — | mobil to'xtatilgan (AGENTS.md) |
| B50 | customer-bot.md:417 | Kabinet «Aloqa» ikonkalar | REDUNDANT | = C-«Aloqa» (customer-cabinet.md:240); fe social-icons | — | takror |
| B51 | customer-bot.md:431 | AI: «faqat gapiradi» + bosqichlar holati | STALE_OR_CONTRADICTS_CODE | «3-bosqich (jonli operator chati) — hozircha qilma» — TelegramChatService jonli operator yozishmasini allaqachon beradi (telegram-bot/telegram-chat.service.ts:45,253; customer-bot.md:583-596) | T10 | «hech narsa yozmaydi» sarlavhasi ham aniqlashtirilsin (AI murojaat/handoff yozadi) |
| B52 | customer-bot.md:436 | 2-bosqich: qoralama = mavjud tasdiq kartasi (+istak ≠ karta) | ACTIVE_INVARIANT | customer-bot-ai/customer-bot-ai-rules.ts:691 (`ORDER_GO_RE`); telegram-customer-bot.service.ts:255 (`confirmByText`); confirm-by-text.spec.ts | T10 | +why (foydalanuvchi rad etgan) |
| B53 | customer-bot.md:458 | `npm run ai:dialogs` sinov skripti | ACTIVE_REFERENCE | backend/scripts/customer-bot-dialogs.ts:8 | T10 | 2026-11-18 topilmalar ro'yxati -> why/legacy |
| B54 | customer-bot.md:473 | Mijoz AI borligini qayerdan biladi (`aiChatOn`) | ACTIVE_REFERENCE | telegram-bot/customer-bot-ai-reply.service.ts:156; telegram-customer-copy.ts:434 (`aiHintLine`) | T10 | |
| B55 | customer-bot.md:479 | Gemini 3 `lowThinking` | ACTIVE_REFERENCE | ai-assistant/gemini.client.ts:34,965 (`/^gemini-3/`) | T10 | boshqa AI hujjati (ai-assistant.md)ga yaqin |
| B56 | customer-bot.md:481 | Kirish `answerFreeText`; AI sozlamasi default O'CHIQ | ACTIVE_INVARIANT | telegram-customer-bot.service.ts:339; common/settings/customer-bot.ts:132 | T10 | |
| B57 | customer-bot.md:486 | Modul aylanasi (`CustomerBotAiBridge`) | ACTIVE_INVARIANT | scripts/customer-bot-dialogs.ts:24 (import); customer-bot-ai-reply.service.ts | T10 | |
| B58 | customer-bot.md:492 | Ma'lumotni kod beradi (`factsText`) | ACTIVE_INVARIANT | customer-bot-ai-rules.spec.ts:13 | T10 | `customerSchedule` 'pastda' havolasi |
| B59 | customer-bot.md:506 | Javob tili mijoz xabaridan (`detectReplyLang`) | ACTIVE_INVARIANT | customer-bot-ai-rules.spec.ts:24 | T10 | |
| B60 | customer-bot.md:512 | Dam olish kuni ham so'rov qabul (`customerSchedule`) | ACTIVE_INVARIANT | common/settings/customer-schedule.ts:57 (`earliestPickup`); customer-schedule.spec.ts:5,7,8 | T10 -> better own T10b? | Mijoz-bot + Kabinet + leads-inbox.md:345 ishlatadi; sof modul sifatida alohida «customer-schedule» bo'limi |
| B61 | customer-bot.md:534 | Narx — Air Canada qoidasi | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:49 (`CUSTOMER_AI_TOTAL_BUDGET_MS=45_000`); spec:17-18 (`ungroundedNumbers`,`derivedCustomerNumbers`) | T10 | +why |
| B62 | customer-bot.md:548 | Tugmani server qo'yadi (`ai:*`) | ACTIVE_INVARIANT | customer-bot-ai-reply.service.ts:239 (`payButtons`) | T10 | «2026-11-22 dan murojaatga Operator kerak» -> B66 |
| B63 | customer-bot.md:553 | AI chegaralari 20/5/400, ×3, 4 s | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:30,32,34,57; customer-bot-ai-reply.service.ts:84 (`AI_TYPING_REPEAT_MS=4_000`); ai-usage.service.ts:326 | T10 | raqamlar tasdiqlandi |
| B64 | customer-bot.md:564 | Kutish 30 s | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:43 (`CUSTOMER_AI_TIMEOUT_MS=30_000`) | T10 | +why (productionda har savol «Tushunmadim») |
| B65 | customer-bot.md:568 | Sabab ko'rinadi (`detail`, `/customer-bot-ai/recent`) | ACTIVE_REFERENCE | fe:modules/company-ai/api.ts:97 | T10 | |
| B66 | customer-bot.md:573 | «Jonli sinov production'da…» | STALE_OR_CONTRADICTS_CODE | 2026-11 holati; tekshirib bo'lmaydi (UNVERIFIED) | — | vaqtinchalik eslatma — legacy |
| B67 | customer-bot.md:578 | Sotuvchi agent (parent) + USLUB | ACTIVE_REFERENCE | customer-bot-ai-rules.ts:550 (`salesStyleRules`) | T11 | |
| B68 | customer-bot.md:583 | «Operator kerak» Telegram'da (`handOff`) | ACTIVE_INVARIANT | telegram-bot/telegram-chat.service.ts:253,262 (`aiHandoffAt`) | T11 | +why (xabar bormasdi) |
| B69 | customer-bot.md:590 | Belgi = «Javob kutmoqda» | ACTIVE_INVARIANT | order-requests/request-inbox.ts:161 (`aiHandoffWaitingSql`) | T11 | leads-inbox.md bilan chegarada — qoida inbox'ga ham tegishli |
| B70 | customer-bot.md:596 | Telegram xotirasi yozishmadan (`buildChatMemory`) | ACTIVE_INVARIANT | scripts/customer-bot-dialogs.ts:19 | T11 | |
| B71 | customer-bot.md:601 | Murojaat faqat kerak bo'lsa (`leadNeedOf`) | ACTIVE_INVARIANT | scripts/customer-bot-dialogs.ts:22; leads-inbox.md:360 | T11 | leads-inbox.md:360 qisman takror (ensureLead) — bitta joyda qoldirish |
| B72 | customer-bot.md:610 | Xizmat savolida AI ishni o'zi hal qiladi | ACTIVE_INVARIANT | customer-bot-ai-reply.service.ts:239 (`payButtons`) | T10 | |
| B73 | customer-bot.md:621 | Yangi odamning savoli — sotuv | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:1547 (`SMALL_TALK_RE`); dialogs.ts:21 | T11 | |
| B74 | customer-bot.md:626 | Instagram ham shu qoidada (`claimLead`) | ACTIVE_INVARIANT | meta/instagram-ai-agent.service.ts:305,361; :377 (`igLead:`) | T11 | Instagram moduli leads-inbox.md'da ham |
| B75 | customer-bot.md:635 | Instagram'da to'lov havolasi | ACTIVE_INVARIANT | customer-bot-ai-reply.service.ts (`payLinks`) | T11 | |
| B76 | customer-bot.md:639 | Bir xil narx kartasi qayta chiqmaydi | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:1233 (`notRepeated`) | T10 | |
| B77 | customer-bot.md:642 | Ochiq so'rovni AI biladi | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:1221 (`OPEN_REQUEST_RESEND_RE`); spec:29-30 | T10 | |
| B78 | customer-bot.md:654 | Instagram raqam tuzatishi (server) | ACTIVE_INVARIANT | meta/instagram-ai-agent.service.ts:36,236 | T11 | |
| B79 | customer-bot.md:661 | `ai:dialogs --channel instagram` | REDUNDANT | = B53 | T10 | bir satr B53 ga |
| B80 | customer-bot.md:663 | DeepInfra uzilganda 1 retry | ACTIVE_REFERENCE | ai-assistant/llm/deepinfra.client.ts:378 | -> ai-assistant.md | LLM transport — customer-bot'ga tegishli emas |
| B81 | customer-bot.md:665 | Ketma-ket xabarlar — bitta javob (`aiBusy`) | ACTIVE_INVARIANT | customer-bot-ai-rules.spec.ts:1121 | T11 | |
| B82 | customer-bot.md:673 | Kichik sonli va'da tekshiriladi | ACTIVE_INVARIANT | customer-bot-ai-rules.ts:1017 (`promiseNumbers`) | T10 | |
| B83 | customer-bot.md:678 | Joyida narx (`orderMode`) | ACTIVE_INVARIANT | UNVERIFIED (`orderMode` nom) | T10 | 1 satr |
| B84 | customer-bot.md:680 | `ai:dialogs --only` | REDUNDANT | = B53/B79 | T10 | |
| B85 | customer-bot.md:669-end | Yakuniy «Guard» qatorlari (`customer-bot-ai-rules.spec`) | ACTIVE_REFERENCE | customer-bot-ai-rules.spec.ts | T10 | Guard ro'yxati Applies-to blokiga ko'chadi |
| C1 | customer-cabinet.md:5 | Kabinet = botning yonida (parent) | ACTIVE_REFERENCE | fe:pages/customer-app/CustomerAppPage.tsx:43 | T6 | **Tab ro'yxati («Men») eskirgan** -> C23 |
| C2 | customer-cabinet.md:13 | Marshrut `/tg/:companyId/*`; menyu tugmasi | ACTIVE_REFERENCE | companies.service.ts:934 (`setChatMenuButton`) | T6 | |
| C3 | customer-cabinet.md:16 | Kimligi faqat `initData`; 12 soat token | ACTIVE_INVARIANT | customer-app/telegram-init-data.ts:4 (24 soat); customer-app.service.ts:115,118,219 (`${JWT_SECRET}:customer-app`, `TOKEN_TTL='12h'`) | T6 | |
| C4 | customer-bot.md→cab.:21 | MEHMON rejimi (5 endpoint) | STALE_OR_CONTRADICTS_CODE | customer-app/customer-app.spec.ts:190-199: mehmonga 10 yo'l (announcements×3, catalog, geo×2, locale, me, telegram/link/code+verify), «beshta» emas | T6 | qoidaning o'zi (aniq ruxsat ro'yxati guard'da) qoladi, raqam/ro'yxat o'zgaradi |
| C5 | customer-cabinet.md:~34 | «Eski server (mehmon tokenisiz) — avvalgi devor» | STALE_OR_CONTRADICTS_CODE | server mehmon tokenini beradi (customer-app.service.ts:117,321); eski server tushunchasi kodda yo'q | — | legacy |
| C6 | customer-cabinet.md:40 | Raqam qaysi kartaga ulanadi (`pickCustomerToLink`) | ACTIVE_INVARIANT | telegram-bot/pick-customer-to-link.spec.ts | T6 | +why |
| C7 | customer-cabinet.md:46 | Raqamni Kabinetda so'rash (`expectContact`) | ACTIVE_INVARIANT | customer-app.controller.ts:59; telegram-bot/customer-bot-request.service.ts:567 (`registerFromKabinet`); kabinet-contact-intent.spec.ts | T6 | |
| C8 | customer-cabinet.md:58 | Yozish faqat bot qoidalari orqali | ACTIVE_INVARIANT | customer-app.service.ts:1137 (`rating.setReason`), :954 | T6 | |
| C9 | customer-cabinet.md:67 | Mijozga holat BUYURTMADAN (`customerOrderStatus`) | ACTIVE_INVARIANT | customer-app/customer-app-view.ts:170,213; customer-app-locales.spec.ts:15,22,25 | T7 | +why |
| C10 | customer-cabinet.md:77 | Matnlar bot bilan bitta manba | ACTIVE_REFERENCE | customer-app.service.ts:63,82-83 | T7 | C9 ga qo'shiladi |
| C11 | customer-cabinet.md:81 | «Toza suv» ko'rinish (parent, rang, sahnalar) | DECISION_WHY | fe:modules/customer-app/brand-color.spec.ts:2; customer-stage-scene.spec.ts | ADR-kabinet-vizual | Qoidalar: `brandTones`, sahna serverdan (`stageScene`), «yuvish usuli aytilmaydi» — T7'da qoladi; qolgani (gradient rad, Uzum/Yandex) -> ADR |
| C12 | customer-cabinet.md:106 | Sarlavha: logo oq taglikda, salom | DECISION_WHY | fe:pages/customer-app/home.tsx:24 (`BrandLogo`) | ADR | |
| C13 | customer-cabinet.md:112 | Menyu — 5 joy; Profil; AI chat ilovada yo'q; Manzillarim «yangi jadvalsiz» | STALE_OR_CONTRADICTS_CODE | «Manzillarim yangi jadvalsiz» — entities/customer-address.entity.ts:14 (`customer_addresses`) jadvali bor, customer-cabinet.md:204 o'zi shuni aytadi; «Til uz/ru» — AppLocale 5 ta | T7 | qolgan qismlar (backToChat, takrorlash `new?from=`, `overdueDays`, `closedOrderStatus`) ACTIVE_INVARIANT — bo'lib yoz |
| C14 | customer-cabinet.md:~125 | Til — «pastdan ro'yxat (hozircha uz/ru)» | STALE_OR_CONTRADICTS_CODE | telegram-bot/telegram-locale.ts:22 `APP_LOCALES=['uz','ru','uz-cyrl','uz-new','en']` | T7 | — |
| C15 | customer-cabinet.md:151 | «Xabarlar» lentasi (ALMASHTIRADI) | ACTIVE_INVARIANT | notifications/customer-feed.service.ts:13 (`CUSTOMER_FEED_DAYS=90`),:141; channels/telegram.channel.ts:113-115 | T7 | «bildirishnomalar faqat chatda» — C1 satri (eskirgan) |
| C16 | customer-cabinet.md:~160 | Bot avatari (`botAvatarFromLogo`) | ACTIVE_REFERENCE | companies.service.ts:240,1136 | T2 | Kabinet emas, bot profili — T2 ga |
| C17 | customer-cabinet.md:170 | Yangi mijoz (`isFreshCustomer`) + Manzil bitta joyda | ACTIVE_INVARIANT | customer-app.service.ts:596; telegram-customer-copy.ts:292 (`savedAddressButtons`); customer-addresses.service.ts:169 | T7 | |
| C18 | customer-cabinet.md:190 | Kabinet tillari «to'rtta» | STALE_OR_CONTRADICTS_CODE | telegram-locale.ts:22 — 5 ta (`uz-new` ham); keyingi qator (:202) `uz-new` ni qo'shadi | T7 | — |
| C19 | customer-cabinet.md:190-201 | `withAppLocale`, `cyrillicDeep`, guard | ACTIVE_INVARIANT | common/utils/uz-cyrillic.util.ts:121,158; customer-app-locales.spec.ts:20 | T7 | |
| C20 | customer-cabinet.md:202 | `uz-new` newLatinDeep | ACTIVE_INVARIANT | common/utils/uz-cyrillic.util.spec.ts:3 | T7 | |
| C21 | customer-cabinet.md:204 | Manzillarim (jadval, xarita, `AddressEditor`) | ACTIVE_INVARIANT | customer-app/customer-addresses.service.ts:14 (`CUSTOMER_ADDRESS_LIMIT=10`) | T7 | |
| C22 | customer-cabinet.md:212 | So'rovni tahrirlash (operator bog'languncha) | ACTIVE_INVARIANT | customer-app.service.ts:632,954; controller :633 | T7 | |
| C23 | customer-cabinet.md:218 | Narx kalkulyatori savat (`BasketCalculator`); baholar ≥5; ishlarimiz | ACTIVE_INVARIANT | fe:pages/customer-app/calculator.tsx:21; companies.service.ts:789 (`keepStoredCabinet`) | T7 | `ca-preview` qatori — fayl yo'q, commit qilinmaydi: DROP |
| C24 | customer-cabinet.md:240 | «Aloqa» — hamma narsa ko'rinadi | DECISION_WHY | — | ADR | B50 bilan bitta |
| C25 | customer-cabinet.md:243 | Bot bilan bir xil gapiradi (`customerCourier`, `flow.scheduleFor`) | ACTIVE_INVARIANT | customer-app-view.ts:213 (`customerCourier`) | T7 | |
| C26 | customer-cabinet.md:252 | Oila a'zosi — `customer_family_links` | ACTIVE_INVARIANT | customer-family/family-rules.ts:6 (`FAMILY_MAX_MEMBERS=5`); customer-app.service.ts:365 (`FAMILY_READ_ONLY`); family-copies.spec.ts | T8 | ichida «Hozir qo'shadi faqat xodim» — STALE (C27) |
| C27 | customer-cabinet.md:~259 | «Hozir qo'shadi faqat xodim»; «Kabinet Profil → Oila a'zolari» | STALE_OR_CONTRADICTS_CODE | customer-app-login.int.spec.ts:112 (`addByCustomer`); sms-kabinet-web.md:222 (mijoz kod bilan qo'shadi); customer-app.controller.ts:407-418 (`family/code`,`family/verify`); fe:pages/customer-app/family.tsx:96 (`RelativeSheet`, «Oila a'zolari» bo'limi olib tashlangan — shu doc :~274) | T8 | rewrite |
| C28 | customer-cabinet.md:292 | Profilni mijoz o'zi tahrirlaydi (ism, 2-raqam, asosiy raqam kontakt bilan) | ACTIVE_INVARIANT | customer-app.service.ts:4 (`markKabinetPhoneChangeIntent`); customer-profile.int.spec.ts | T8 | |
| C29 | customer-cabinet.md:305 | Yangi raqamga SMS kod (`phone/code|verify`) | ACTIVE_INVARIANT | customer-app.controller.ts:735,742; customer-app-login.service.ts:536,547 (`phone_changed`); int.spec:389 | T8 | SMS-qoidalar T11 (sms) bilan kesishadi: chegaralar faqat bu yerda |
| C30 | customer-cabinet.md:315 | Buyurtma formasida hamma qadam ixtiyoriy | DECISION_WHY | — | ADR | |
| C31 | customer-cabinet.md:317 | Frontend umumiy `api` ishlatmaydi | ACTIVE_INVARIANT | fe:modules/customer-app/api/customer-app.api.ts:29; customer-app.spec.ts (frontend) | T6 | |
| C32 | customer-cabinet.md:321 | Guardlar: «mijoz tokeni xodim siri bilan imzolanmaydi» | ACTIVE_REFERENCE | face-login-flow.spec.ts exists | T6 | Applies-to/Guards blokiga |
| C33 | customer-cabinet.md:328 | E'lonlar (parent) | ACTIVE_REFERENCE | announcements/announcement-rules.ts:29-36; announcement-queries.ts:13 | T9 | |
| C34 | customer-cabinet.md:340 | E'lon kanallari; E'londa SMS yo'q | ACTIVE_INVARIANT | customer-app.controller.ts:458,467,477; announcement-rules.spec.ts | T9 | |
| C35 | customer-cabinet.md:349 | E'lon botga ixtiyoriy (navbat, tun, haftasiga 2) | ACTIVE_INVARIANT | announcement-broadcast.service.ts:59 (`*/10 * * * * *`), announcement-rules.ts:29,31 (21:00), :36 (`BOT_BATCH_SIZE=20`) | T9 | |
| C36 | customer-cabinet.md:362 | Natija — murojaat aniq bog'lanadi (`announcement_id`) | ACTIVE_INVARIANT | customer-app-announcements.service.ts:68; announcement-rules.ts:34 (`ANNOUNCEMENT_REQUEST_DAYS=7`) | T9 | |
| C37 | customer-cabinet.md:372 | Hali YO'Q: tarjima, Xabarlar, voz kechish | ACTIVE_REFERENCE | customer-app/customer-app.controller.ts (profile/promo-sms :719 — voz kechish Kabinetda allaqachon bor?) | T9 | «Kabinetda voz kechish sozlamasi — yo'q» — `POST profile/promo-sms` mavjud (:719), eskirgan ehtimol; botdagi `an:off` e'londa. UNVERIFIED qaysi sozlama |
| S1 | sms-kabinet-web.md:7 | Shartnoma qoidalari + reklama kelishuvi (xulosa abzasi) | REDUNDANT | = eskiz-sms-rules.md:16-117, 118-135 | — | Abzas butunlay takror; faqat havola qoladi |
| S2 | sms-kabinet-web.md:~15 | SMS xabarnoma qisqa tavsifi | REDUNDANT | = eskiz-sms-rules.md:47-93 | — | |
| S3 | sms-kabinet-web.md:~31 | Platformaning bitta Eskiz hisobi (`sms_monthly_company_limit` 300) | ACTIVE_REFERENCE | entities/platform-settings.entity.ts:167 (`default: 300`) | T11 | |
| S4 | sms-kabinet-web.md:34 | Xodim parol tiklash (Telegram/SMS) | ACTIVE_INVARIANT | auth/auth-otp.service.ts:22,37 (`OTP_SMS_DAILY_MAX=5`) | T11 | S13 bilan birga; auth-security.md ga ham tegishli |
| S5 | sms-kabinet-web.md:37 | Mijozga SMS — faqat qat'iy shablon + matn qoidalari | ACTIVE_INVARIANT | sms/customer-sms.ts:150 (`smsOrderNo`), :388 (`annotateSmsSample`); customer-sms.spec.ts:4 | T11 | +why («№» UCS-2); «Eskiz yo'riqnomasi» pastki qismi = E-moderatsiya (REDUNDANT) |
| S6 | sms-kabinet-web.md:62 | SMS boshqaruvi — uch qavat (`policy`) | ACTIVE_INVARIANT | sms/eskiz-sms.service.ts:61 (`ignoreSwitch`); entities/platform-settings.entity.ts:164 | T11 | |
| S7 | sms-kabinet-web.md:79 | Kod SMS'i bitta platforma shabloni | ACTIVE_INVARIANT | migrations/1793790000000-DropCompanySmsTemplates.ts:12; sms/customer-sms.ts:388 | T11 | +why («har korxonaga alohida shablon» olib tashlangan) |
| S8 | sms-kabinet-web.md:88 | SMS'dagi qisqa nom `sms_name` | ACTIVE_INVARIANT | entities/company.entity.ts:260-262 | T11 | |
| S9 | sms-kabinet-web.md:92 | VAQTINCHA SINOV — OLIB TASHLANSIN (`codeSmsTestFallback`) | ACTIVE_INVARIANT | sms/customer-sms.ts:519-520 (default yoqiq, `!== '0'`); customer-sms.service.ts:58; customer-app-login.service.ts:706 | T11 | Kod hamon bor -> **haqqoniy TODO**; lekin sms/customer-sms.service.ts:60 logi `SMS_CODE_TEST_FALLBACK=1` deydi (default yoqiq, '=0' o'chirish) — izoh/doc uyg'unlashtirilsin; ADR emas, tracker'ga |
| S10 | sms-kabinet-web.md:97 | Kimga SMS (`customer_sms_also_telegram`) | ACTIVE_INVARIANT | entities/company.entity.ts:270; customer-app-login.service.ts:717 (`hasTelegram`) | T11 | |
| S11 | sms-kabinet-web.md:104 | Korxona o'zi yoqadi (`customer_sms_enabled`) | ACTIVE_REFERENCE | fe:components/notifications/CustomerSmsSettingsTab.tsx:53 | T11 | «Ilgari Bildirishnomalar ichida» -> why |
| S12 | sms-kabinet-web.md:108 | Iz va takror (`sms_messages`, `dedupe_key`) | ACTIVE_INVARIANT | sms/customer-sms.int.spec.ts exists | T11 | |
| S13 | sms-kabinet-web.md:113 | Parol kodi sutkada ≤5 | REDUNDANT | = S4 (`OTP_SMS_DAILY_MAX = 5` auth-otp.service.ts:37) | T11 | S4 ga qo'sh |
| S14 | sms-kabinet-web.md:115 | Shablon holati Eskiz API'dan | ACTIVE_INVARIANT | promo-sms/promo-sms.service.ts:15 (`matchEskizTemplate`,`eskizTemplateState`) | T13 (promo) | Promo modulida — T12 ga |
| S15 | sms-kabinet-web.md:123 | Test hisobda faqat «Bu Eskiz dan test» | STALE_OR_CONTRADICTS_CODE | shartnoma 2026-11-24 (eskiz-sms-rules.md:6), promo-sms production'ga yuborayapti; sms/eskiz-sms.util.ts:10-13 test matni hamon bor lekin holat eskirgan bo'lishi mumkin — UNVERIFIED | — | status-tarixi; legacy/tekshir |
| S16 | sms-kabinet-web.md:129 | Kabinet brauzerda (parent) | ACTIVE_REFERENCE | fe:pages/customer-app/CustomerAppPage.tsx:44 (`WebLoginSheet`), `bootWeb` | T10(sms web) | |
| S17 | sms-kabinet-web.md:139 | Bitta o'chirgich `customer_sms_enabled` | REDUNDANT | = S11 | — | S11 + `WEB_LOGIN_OFF` |
| S18 | sms-kabinet-web.md:142 | Kirish VA ro'yxatdan o'tish — ikki usul (ALMASHTIRADI) | ACTIVE_INVARIANT | customer-app/customer-app-login.service.ts:85,256; telegram-bot/kabinet-web-login.service.ts:29 | T12 | +why; «avvalgi ‘yangi odam ro'yxatdan o'tmaydi’» -> why. «Login Widget ataylab yo'q» -> why |
| S19 | sms-kabinet-web.md:161 | Yetkazish: Telegram yoki SMS (`claim`) | ACTIVE_INVARIANT | customer-app-login.service.ts:717 | T12 | |
| S20 | sms-kabinet-web.md:165 | Kod qoidalari (4 xona, 5 daq, 5 urinish, …) | ACTIVE_INVARIANT | customer-app/web-login-rules.ts:9-24 (CODE_DIGITS=4, TTL 5 daq, MAX_ATTEMPTS 5, COOLDOWN 60 s, PHONE_DAILY 5, COMPANY_DAILY_SMS 50, FAMILY_REQUESTER_DAILY 5) | T12 | raqamlar to'liq tasdiqlandi |
| S21 | sms-kabinet-web.md:174 | Sessiya serverda (60 kun) | ACTIVE_INVARIANT | web-login-rules.ts:24 (`SESSION_TTL_DAYS=60`); customer-app.service.ts:313,386 (`assertOpen`) | T12 | |
| S22 | sms-kabinet-web.md:182 | Chatsiz mijoz (`ctx.chatId = null`) | ACTIVE_INVARIANT | customer-app-login.service.ts:256 (`isUnusedKabinetSignup`); customer-bot-request.service.ts:504 | T12 | |
| S23 | sms-kabinet-web.md:188 | Kabinet rangi ochilishdanoq | DECISION_WHY | fe:modules/customer-app/index.ts:43 (`brand-cache`) | ADR-kabinet-vizual | |
| S24 | sms-kabinet-web.md:194 | Telegram ichida boshqa raqam bilan kirish | ACTIVE_INVARIANT | customer-app.controller.ts:384,392 (`telegramGuestOf`); login int.spec:410,414 | T12 | |
| S25 | sms-kabinet-web.md:204 | Kod oynasi markazda (`CenterSheet`) | DECISION_WHY | fe:pages/customer-app/code-login.tsx:6 | ADR (UI) | |
| S26 | sms-kabinet-web.md:209 | Tasdiq — Kabinetning o'z oynasi (`confirmAsk`) | ACTIVE_INVARIANT | fe:modules/customer-app/browser-webapp.ts:10 | T12 | brauzer `confirm`/Telegram `showConfirm` ishlatilmaydi — qoida |
| S27 | sms-kabinet-web.md:216 | Telegram SDK moslamasi (`browser-webapp.ts`) | ACTIVE_REFERENCE | fe:modules/customer-app/browser-webapp.ts:7 | T12 | |
| S28 | sms-kabinet-web.md:222 | Oila a'zosi kod bilan | ACTIVE_INVARIANT | customer-app/customer-app-login.int.spec.ts:112,321 (`FAMILY_DAILY`); customer-family `familyAddBlock` login.service:45 | T8 | Oila mavzusi T8 ga ko'chadi; «Egasi o'zi qo'shishi — hali yo'q» UNVERIFIED |
| S29 | sms-kabinet-web.md:231 | Kod maydoni one-time-code / WebOTP yo'q | ACTIVE_REFERENCE | fe:pages/customer-app/code-login.tsx | T12 | |
| S30 | sms-kabinet-web.md:235 | Kod FONDA yuboriladi; oila SMS'ida raqam oxiri | ACTIVE_INVARIANT | customer-app-login.service.ts:30 (`smsPhoneTail`) | T12 | |
| S31 | sms-kabinet-web.md:240 | Hali qilinmagan: Xabarlar Telegramsiz bo'sh | ACTIVE_REFERENCE | channels/telegram.channel.ts:113-115 (feed faqat Telegram yo'li) | T12 | Hali ham to'g'ri |
| S32 | sms-kabinet-web.md:241-244 | «Guardlar … tokensiz faqat to'rt kirish yo'li» | STALE_OR_CONTRADICTS_CODE | customer-app.spec.ts:171-176: tokensiz **6** yo'l (login/code, login/telegram, poll, login/verify, session, web) | T12 | |
| E1 | eskiz-sms-rules.md:1 | Shartnoma sarlavhasi va xulosa | ACTIVE_INVARIANT | (shartnoma №3096-2026; kodsiz) | T13 | contract — saqlanadi |
| E2 | eskiz-sms-rules.md:8 | Nimani yuborish MUMKIN (jadval) | ACTIVE_INVARIANT | sms/eskiz-sms.service.ts:6 (`toEskizMobilePhone`); auth-otp.service.ts:22 | T13 | |
| E3 | eskiz-sms-rules.md:16 | Reklama SMS — Eskiz bilan kelishuv (+sub) | ACTIVE_INVARIANT | modules/sms/promo-sms-rules.ts:36 (`canReceivePromoSms`) | T12b (promo) | yozma tasdiq emasligi — saqlanadi (contract ahamiyati) |
| E4 | eskiz-sms-rules.md:36 | Korxona SMS balansi | ACTIVE_INVARIANT | entities/sms-balance-entry.entity.ts:25; platform-settings.entity.ts:164-196 (ustama 20, min 100000, zaxira 300000, topup_enabled false, part price 370) | T12b | raqamlar tasdiqlandi |
| E5 | eskiz-sms-rules.md:47 | SMS xabarnoma (3 qism, kimga, yuborish) | ACTIVE_INVARIANT | promo-sms/promo-sms-rules.ts:17,60,63 (400, 2, 200); promo-sms-sender.service.ts:145,161; promo-sms-audience.ts | T12b | sub-bullets: moderatsiya, kimga, yuborish — hammasi tasdiqlandi |
| E6 | eskiz-sms-rules.md:94 | Rozilik qayerda so'raladi | REDUNDANT | = sms-kabinet-web.md:7 abzasi (takror); customer-profile.int.spec.ts:113 | T12b | bitta nusxa |
| E7 | eskiz-sms-rules.md:104 | Eskiz API: o'chirish/o'zgartirish yo'q | ACTIVE_INVARIANT | promo_sms_templates.moderation_raw (entities/promo-sms-template.entity.ts:41) | T12b | |
| E8 | eskiz-sms-rules.md:112 | 2026-11-29 o'lchov (narx) | DECISION_WHY | — (dalil: o'lchov hisoboti) | ADR/legacy | Raqamlar vaqt o'tishi bilan eskiradi; E13 narxlar jadvali bor |
| E9 | eskiz-sms-rules.md:114 | Hali qilinmagan: QQS, STOP, Click topup O'CHIQ | ACTIVE_REFERENCE | platform-settings.entity.ts:189 (default false) | T12b | |
| E10 | eskiz-sms-rules.md:118 | TAQIQLANGAN jadval | ACTIVE_INVARIANT | sms/customer-sms.spec.ts (chegirma guard) | T13 | |
| E11 | eskiz-sms-rules.md:129 | «Reklama yo'li qurilguncha — umuman yo'q» | STALE_OR_CONTRADICTS_CODE | reklama yo'li qurilgan: modules/promo-sms/*, `canReceivePromoSms` (sms/promo-sms-rules.ts:36); o'sha doc :16-117 | T13 | tense'ni tuzat; qoidaning qolgani (xizmat yo'li reklama yo'q) qoladi |
| E12 | eskiz-sms-rules.md:138 | Rozilik va voz kechish | ACTIVE_INVARIANT | entities/customer.entity.ts:154 (`sms_opt_out`) | T13 | |
| E13 | eskiz-sms-rules.md:153 | Pul — shartnoma narxlari | ACTIVE_REFERENCE | (shartnoma) | T13 | |
| E14 | eskiz-sms-rules.md:155 | «Oldindan to'lov kamida 300 000 (3.2)» vs ichki `sms_topup_min` 100 000 | ACTIVE_REFERENCE | platform-settings.entity.ts:175 (`sms_topup_min` 100000) | T13 | Ikki raqam turli narsa (Eskiz↔korxona); aniq yozing |
| E15 | eskiz-sms-rules.md:164 | Boshqa (kontent, narx 5 kun, ochiq savol 2.5) | ACTIVE_INVARIANT | — | T13 | |
| E16 | eskiz-sms-rules.md:173 | Eskiz moderatsiya yo'riqnomasi | ACTIVE_INVARIANT | sms/customer-sms.ts:388 | T13 | S5 sub-bullet bilan takror — bu yerda qoladi |
| E17 | eskiz-sms-rules.md:182 | Belgilar va narx (GSM) | ACTIVE_INVARIANT | customer-app-login.service.ts:34 (`smsSegments`); notification-router.service.ts:39 (`smsPlain`) | T13 | |

## STALE_OR_CONTRADICTS_CODE

- **customer-cabinet.md (mehmon rejimi, ~l.21):** «u bilan FAQAT beshta ochiq endpoint: me, catalog, locale, geo/search, geo/reverse» — `backend/src/modules/customer-app/customer-app.spec.ts:190-199` mehmon uchun 10 yo'l (announcements, announcements/:id, announcements/:id/seen, catalog, geo/reverse, geo/search, locale, me, telegram/link/code, telegram/link/verify). Taklif: rewrite — «ruxsat ro'yxati guard'da», raqamni yozma.
- **sms-kabinet-web.md:242-244 (guard):** «tokensiz faqat to'rt kirish yo'li» — `customer-app.spec.ts:171-176` oltita (`login/code, login/telegram, login/telegram/poll, login/verify, session, web`). Rewrite.
- **customer-bot.md:332 (Portfolio):** «menyuda «🖼 Ishlarimiz» (Narxlar yonida, qatorda 2 ta)» — `telegram-customer-copy.ts:179-181` «Ishlarimiz menyuda EMAS — «Narxlar» xabari ostida»; `customerKeyboard` (:177-190) da WORKS tugmasi yo'q; shu doc :80 to'g'ri aytadi. Rewrite.
- **customer-cabinet.md:~259 / :274:** «Hozir qo'shadi faqat xodim … (Kabinet «Profil → Oila a'zolari»)» — mijoz kod bilan qo'shadi (`customer-app.controller.ts:407-418`, `customer-app-login.int.spec.ts:112`), alohida «Oila a'zosi» bo'limi olib tashlangan (shu doc «2026-11-28»). Rewrite.
- **customer-cabinet.md:190 («to'rtta» til):** `telegram-locale.ts:22` `APP_LOCALES` = uz, ru, uz-cyrl, uz-new, en (5). Shu doc :202 `uz-new` ni qo'shadi. Rewrite.
- **customer-cabinet.md:~125 (Til — uz/ru):** yuqoridagi bilan; menyu «Men» → «Profil» (doc :112 o'zi); kirish qismi (l.5-10) «Men (o'rtada +)» eskirgan.
- **customer-cabinet.md:~204 (Manzillarim «yangi jadvalsiz»):** `entities/customer-address.entity.ts:14` jadval bor, doc :204 o'zi `customer_addresses` deydi. Delete eski gap.
- **customer-cabinet.md:5-10 («bildirishnomalar chatda qoladi»):** ALMASHTIRILGAN «Xabarlar» lentasi bilan (`customer-feed.service.ts:13,141`). Rewrite intro.
- **customer-bot.md:431-436 (3-bosqich «hozircha qilma»):** jonli operator yozishmasi bor — `telegram-chat.service.ts:45,253`; doc :583-596. Sarlavha «hech narsa yozmaydi» ham AI murojaat/handoff yozishi bilan mos emas. Rewrite.
- **customer-bot.md:573:** «Jonli sinov production'da…» — vaqtinchalik status, UNVERIFIED. Delete.
- **customer-cabinet.md «ca-preview» (~l.236):** `frontend/src/ca-preview.*` yo'q (git ls-files). Delete.
- **sms-kabinet-web.md:123:** «Test hisobda faqat … production shartnoma … tasdig'idan keyin» — holat eskirgan (shartnoma 24.11, promo yuborilmoqda). UNVERIFIED -> tekshirib legacy.
- **eskiz-sms-rules.md:129:** «Reklama yo'li (yuqorida) qurilguncha — umuman yo'q» — yo'l qurilgan (`modules/promo-sms`). Rewrite tense.
- **sms-kabinet-web.md:92 «VAQTINCHA SINOV — OLIB TASHLANSIN»:** kod hamon bor (`customer-sms.ts:519`, default YOQIQ). Hujjat to'g'ri, lekin bu — ochiq TODO; `customer-sms.service.ts:60` log matni `=1` deydi (nomuvofiq). Rewrite: «Ochiq texnik qarz» bo'limiga, ADR emas.
- **customer-bot.md:117 («Til tugmasi menyuda emas»):** faqat bog'langan mijoz; `prospectKeyboard` da `LANGUAGE` bor (`telegram-customer-copy.ts:206-212`). Aniqlashtir.
- **customer-bot.md:91:** «Guard: … Guard: … Quyidagi qoida endi STATUS BILDIRISHNOMALARIGA:» — tahrir qoldig'i, kontekst yo'q. Rewrite.
- **customer-bot.md:124 (migratsiya eksport qoidasi):** kodi to'g'ri (`migration-exports.spec.ts`), lekin soha noto'g'ri — conventions/db hujjatiga ko'chiring.

## REDUNDANT

- B25 — «Bitta 1–5 shkala hamma joyda» = B23 («Natijalar … 1–5, rozi=4–5»); bir qoida.
- B49 — `contact-links-form.ts` web/mobil: fayl nomi koddan; mobil to'xtatilgan (AGENTS.md).
- B50/C24 — Kabinet «Aloqa» ikonkalari: customer-cabinet.md:240 da ham; bitta nusxa.
- B79, B84 — `ai:dialogs` ikki marta (B53 da bor).
- S1, S2 — sms-kabinet-web.md:7-31: butun abzas eskiz-sms-rules.md:16-117/118-135 dagi qoidalarni takrorlaydi (reklama, rozilik, balans, xabarnoma, xizmat yo'li taqiqi).
- E6 — eskiz-sms-rules.md:94 «Rozilik qayerda so'raladi» = sms-kabinet-web.md:7 («so'raladi: botda yuqori bahodan keyin…»).
- S13 — parol kodi limit (5) S4 da.
- S17 — «Bitta o'chirgich» S11 da.
- Eskiz moderatsiya yo'riqnomasi sub-bullet S5 (sms-kabinet-web.md:~55) = eskiz-sms-rules.md:173-181.
- B40 / B41 — `customerTotals`/`withPendingWaivers` workshop-flow.md:82 da bir qatorda ham.
- B43 — «sex nuqtasi yagona joy» geo-locations.md:133 da ham.
- B71 — `leadNeedOf` leads-inbox.md:360 da ham (qisqa).
- AGENTS.md/conventions: B4 qismidagi «defaultlar bugungi xatti-harakat» (umumiy qoida CLAUDE.md'dan AGENTS/conventions'ga).

## DECISION_WHY candidates

**ADR: Mijoz boti va platforma boti ajratildi**
- B1 («Ilgari bitta servis… super admin xodim deb tanilgan»), mijoz chati korxona bo'yicha (indeks).
**ADR: Mijoz botining vazmin ko'rinishi (emojisiz sarlavha, karta, rangli tugma, ≤2 tugma, panel)**
- B7, B8 («ilgari 7–8 xabar»), B9 («chiroyli emas»), B10 (Premium emoji), B11 (productionda kesilgan), B31 (Oqtepa), B48.
**ADR: Baho-shikoyat-sifat qo'ng'irog'i bitta ish; shikoyat — ISH**
- B17 («Ilgari baho hech qayerda ko'rinmasdi»), B18 sarlavha, B25/B26 («xodim so'zi mijozniki emas»), B31.
**ADR: To'lov so'rovi — summani xodim belgilaydi; ochiq havola ≠ kutilmoqda**
- B34, B35 (haydovchi QR'i qayta yozilardi), B36 («qulflardi»), B40, B41 («Списано»).
**ADR: Portfolio buyurtma rasmlaridan olinmaydi**
- B37 (mijoz roziligi), B45, B48.
**ADR: Mijoz AI — qoidalar serverda, model gapiradi (Air Canada qoidasi)**
- B52 (istak ≠ karta), B53 (2026-11-18 topilmalar), B61 (narx), B64 (30 s), B68 (xabar bormasdi), B71 («har erkin xabar murojaat ochardi»), B81.
**ADR: Kabinet vizual yo'nalishi («Toza suv») va ma'nosiz variantlar**
- C11, C12, C13 (Men→Profil), C24, C30, S23, S25.
**ADR: Kabinet brauzerda — telefon + SMS / Telegram chipta**
- S18 (ALMASHTIRILGAN qaror; «Login Widget yo'q»), S7 (har korxonaga alohida shablon olib tashlangan), S26 (confirm), C27.
**ADR: Reklama SMS alohida yo'l, roziligi borga, xabarnoma e'londan ajratilgan**
- E3 (yozma tasdiq emas), E5 («bitta formada chalkashtirardi»), E8.

## Proposed files

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| T1 docs/agents/customer-bot/runtime-and-copy.md | `backend/src/modules/telegram-bot/**` (copy/flow/bot service), `backend/src/modules/companies/customer-bot-healer.ts`, `backend/src/common/settings/customer-bot.ts` | telegram-bot-split.spec, telegram-customer-copy.spec, order-flow-panel.spec, customer-bot-healer.spec, notification-activity-coverage.spec | ~170 | Mijoz botining matni/tugmasi/oqimi, webhook va sozlamani saqlashga tegishdan oldin |
| T2 docs/agents/customer-bot/profile-content.md | `common/settings/contact-links.ts`, `modules/portfolio/**`, `fe:components/settings/CustomerContact*|CustomerBotPortfolioCard.tsx|CustomerBotWelcomeCard.tsx`, `companies.service.ts` (bot profil/avatar) | customer-bot-welcome.spec, contact-links.spec, portfolio.spec, telegram-customer-format.spec | ~130 | Salomlashuv, portfolio, aloqa/ijtimoiy tarmoq, sex nuqtasi, bot avatariga tegishdan oldin |
| T3 docs/agents/customer-bot/rating-quality.md | `modules/follow-ups/quality-*`, `telegram-bot/customer-rating.service.ts`, `common/outbox/outbox-consumer.ts`, `fe:components/quality/**`, `fe:modules/quality-complaints/**` | quality-bot-rating.spec, rating-buttons.spec, customer-rating.int.spec, quality-attribution-rules.spec, quality-complaints.int.spec, fe quality-complaints.spec | ~190 | Baho, shikoyat, sifat qo'ng'irog'i, «Kimning ishiga»ga tegishdan oldin |
| T4 docs/agents/customer-bot/payments-balance.md | `telegram-bot/customer-pay-link*`, `telegram-customer-flow.service.ts` (pay), `payments/**` (Click havola), `telegram-bot/telegram-order-format.ts`, `fe:modules/payments/utils/click-link-state.ts` | customer-pay-link.spec, customer-pay-flow.spec, click-link-expire.spec, advance-payment-link-state.spec, click-link-state.spec, telegram-order-format.spec, notification-customer-journey.spec | ~150 | Mijozga qoldiq/chegirma/to'lov tugmasi/Click havolasiga tegishdan oldin |
| T5 docs/agents/customer-bot/ai/overview-and-guards.md | `modules/customer-bot-ai/**`, `telegram-bot/customer-bot-ai-reply.service.ts`, `common/settings/customer-schedule.ts`, `backend/scripts/customer-bot-dialogs.ts` | customer-bot-ai-rules.spec, customer-schedule.spec, confirm-by-text.spec | ~210 | Mijoz botidagi AI javobi, narx, tillar, chegara, jadval (ish vaqti/dam olish) ga tegishdan oldin |
| T6 docs/agents/customer-bot/ai/sales-agent.md | `telegram-bot/telegram-chat.service.ts`, `modules/meta/instagram-ai-agent.service.ts`, `order-requests/request-inbox.ts` (AI handoff), `customer-bot-ai-rules.ts` (`leadNeedOf`) | customer-bot-ai-rules.spec (handOff/aiBusy), instagram-inbox.int.spec, request-inbox.int.spec | ~110 | AI «operator kerak», lead qoidasi, Instagram AI, xotira, ketma-ket xabarlarga tegishdan oldin |
| T7 docs/agents/customer-cabinet/auth-and-access.md | `modules/customer-app/customer-app.service.ts|.controller.ts`, `telegram-init-data.ts`, `telegram-bot/pick-customer-to-link.ts`, `fe:modules/customer-app/**` | customer-app.spec (be+fe), customer-app-guest.spec, pick-customer-to-link.spec, kabinet-contact-intent.spec, kabinet-signup.int.spec | ~110 | Kabinet token, mehmon, raqam ulash, yozish yo'liga tegishdan oldin |
| T8 docs/agents/customer-cabinet/screens-and-texts.md | `modules/customer-app/customer-app-view.ts|customer-addresses.service.ts`, `notifications/customer-feed.service.ts`, `fe:pages/customer-app/**`, `common/utils/uz-cyrillic.util.ts` | customer-app-locales.spec, customer-stage-scene.spec, customer-feed.spec, item-groups.spec, screen-portal.spec | ~190 | Kabinet ekranlari, holat matni, manzillar, xabarlar lentasi, tillarga tegishdan oldin |
| T9 docs/agents/customer-cabinet/family-profile.md | `modules/customer-family/**`, `telegram-bot/customer-profile.service.ts`, `fe:pages/customer-app/family.tsx|me.tsx`, `fe:components/customers/CustomerFamilyCard.tsx` | family-copies.spec, customer-family.int.spec, customer-app-family.spec, customer-profile.int.spec | ~140 | Oila a'zosi, profil/raqam almashtirishga tegishdan oldin |
| T10 docs/agents/customer-cabinet/announcements.md | `modules/announcements/**`, `customer-app/customer-app-announcements.service.ts`, `fe:pages/customer-app/news.tsx` | announcement-rules.spec | ~60 | E'lonlar, botga tarqatish, murojaat bog'lanishiga tegishdan oldin |
| T11 docs/agents/sms/customer-sms.md | `modules/sms/**` (customer-sms*, eskiz-sms*), `notifications/channels/sms.channel.ts`, `auth/auth-otp.service.ts`, `fe:components/notifications/CustomerSmsSettingsTab.tsx`, `fe:pages/company-detail/CompanySmsCard.tsx` | customer-sms.spec, customer-sms.int.spec, sms.channel.spec, eskiz-sms.util.spec | ~170 | Mijoz/xodim xizmat SMS shablonlari, siyosat, qisqa nom, kod SMS'iga tegishdan oldin |
| T12 docs/agents/sms/kabinet-web-login.md | `modules/customer-app/customer-app-login.service.ts|web-login-rules.ts`, `telegram-bot/kabinet-web-login.service.ts`, `fe:pages/customer-app/web-login.tsx|code-login.tsx|confirm*.tsx`, `fe:modules/customer-app/browser-webapp.ts` | web-login-rules.spec, customer-app-login.int.spec, customer-app.spec | ~130 | Brauzerdan Kabinetga kirish, kod, sessiya, Telegram chipta |
| T13 docs/agents/sms/promo-and-balance.md | `modules/promo-sms/**`, `modules/sms-balance/**`, `modules/sms/promo-sms-rules.ts`, `entities/promo-sms-*.ts`, `entities/sms-balance-entry.entity.ts` | promo-sms-rules.spec (sms+promo-sms), promo-sms-audience.spec, promo-sms.int.spec, promo-sms-flow.int.spec, sms-balance-rules.spec, sms-balance.int.spec | ~170 | Reklama SMS, xabarnoma, rozilik, SMS balansi |
| T14 docs/agents/sms/eskiz-contract.md | `modules/sms/**`, `modules/promo-sms/**` (shartnoma cheklovlari) | customer-sms.spec (chegirma/shablon), eskiz-sms.util.spec | ~100 | SMS kodiga tegishdan OLDIN — shartnoma taqiqlari, jarimalar, belgi/narx, moderatsiya |
| (T15) docs/agents/conventions.md (qo'shimcha band) | `backend/src/migrations/**` | migration-exports.spec, migration-enum-sync.spec | +3 | Yangi migratsiya fayli yozishdan oldin (B12) |
| ADRs docs/decisions/*.md (8 ta, 20–40 qator) | — | — | 8×~30 | — |

**Eslatma (zero overlap):** parol-tiklash SMS (S4) auth-security.md bilan, SMS telefonni almashtirish (C29) T9 da, SMS umumiy limitlari T11 da yashaydi; T14 faqat shartnoma qoidalari — T11/T13 ichida qoidalar takrorlanmaydi, faqat havola. AGENTS.md:115-120 jadvali yangi yo'llarga yangilansin.
