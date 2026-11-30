# Audit H — auth-security.md, conventions.md, platform.md, mobile.md

Manbalar: `docs/agents/{conventions,mobile,auth-security,platform}.md`. Qisqartma: `conv:` = conventions.md, `mob:` = mobile.md, `auth:` = auth-security.md, `pl:` = platform.md. Yo'llar repo ildizidan.
Eslatma: `AGENTS.md` repoda untracked (git grep ko'rmaydi), to'g'ridan o'qildi. AGENTS.md ichida `InfoCallout`, `BrandMark`, `uz-New` nomlari YO'Q — u faqat «uz-New fayli YO'Q», to'rt lokal, `t()` defaultValue, «№ 12 (istisno SMS)», «Qaror SERVERDA», «modules/* web UI import qilmaydi», «Mobilga yangi ish yozilmaydi» qatorlarini oladi.

## Audit

| # | Source (file:line) | Unit | Bucket | Evidence | Target file | Notes |
|---|---|---|---|---|---|---|
| 1 | conv:6 | SaaS ERP birinchi qator | REDUNDANT | AGENTS.md:3 | — | Xuddi shu gap |
| 2 | conv:8 | Brend nomi «Cleanet», «ERP» yo'q | ACTIVE_REFERENCE | AGENTS.md:3 (qisman); marketing matnida «ERP» UNVERIFIED | ui/i18n-brand.md | Qisqartirish; sabab (xaridor sex rahbari) = why |
| 3 | conv:12 | Belgi nomdan ajratilgan (BrandMark) | ACTIVE_REFERENCE | frontend/src/components/common/PlatformLogo.tsx (BrandMark); brand/build-lockups.py:91 `BRANDS`; brand/alouddin/ | ui/i18n-brand.md | |
| 4 | conv:20 | Ichki identifikatorlar «cleanet» | ACTIVE_REFERENCE | localStorage kalitlari cleanet-auth/-theme/-locale/-sidebar/-assistant-thread/-login-phone/-login-remember (frontend/src); DB `cleanet_erp` docker-compose.yml:11, backend/.env.example:9; JWT `cleanet-dev-secret` .env.example:25; compose `name: cleanet` deploy/docker-compose.yml:14 | ui/i18n-brand.md | Ildizdagi docker-compose.yml da `name:` YO'Q (faqat deploy/); «cleanet_uploads» literal emas, implicit — +kichik tuzatish |
| 5 | conv:26 | Texnologiyalar ro'yxati | REDUNDANT | AGENTS.md «Tuzilma» (versiyalari bilan) | — | O'chirish |
| 6 | conv:33 | Buyurtma raqami «№ 12» | ACTIVE_INVARIANT | backend/src/common/utils/order-no-sign.spec.ts:1-10; extractOrderRef backend/src/modules/ai-assistant/tools/assistant-message.util.ts; orderNoSign tools/assistant-answer-codes.ts | ui/i18n-brand.md | +why (sana, kelishuv). SMS istisnosi: backend/src/modules/sms/customer-sms.ts:150 `smsOrderNo` — bu paragrafda YO'Q, AGENTS.md da bor. Yagona manba = shu fayl; AGENTS.md bir qator + havola qolsin |
| 7 | conv:40 | Clean Code + SOLID; o'zbekcha matn | REDUNDANT | AGENTS.md «Matn o'zbekcha» | — | Clean Code umumiy |
| 8 | conv:41 | uz-New avtomatik hosil bo'ladi | ACTIVE_INVARIANT | frontend/src/i18n/new-alphabet.ts (`toNewAlphabet`:110, `FOREIGN_WORDS`, `SKIPPED_SECTIONS`:43); locales/ da faqat en,ru,uz-cyrl,uz-latn; frontend/src/i18n/new-alphabet.spec.ts | ui/i18n-brand.md | AGENTS.md:«uz-New fayli YO'Q» qisqa dublikat; tafsil shu yerda. +why (O'RQ–1184) |
| 9 | conv:49 | Yorliq/chek tili — korxona sozlamasi | ACTIVE_INVARIANT | company.entity.ts:337 `print_locale` varchar(10) default 'uz-Latn'; frontend/src/components/item-labels/use-print-locale.ts:5; PrintLocaleCard.tsx; backend/src/common/settings/print-locale.spec.ts | ui/i18n-brand.md | Eng yaxshi joyi — orders/labels bilan chegarada; bu yerda qoladi (til tizimi). +why |
| 10 | conv:57 | formatMoney «söm», qo'lda «so'm» hali eski | ACTIVE_REFERENCE | frontend/src/lib/number-format.ts:175-180 (`'söm'` faqat uz-New) | ui/i18n-brand.md | «hali eski» — o'tkinchi TODO, sanasi yo'q; UNVERIFIED nechta joy |
| 11 | conv:58 | preferred_locale 10 belgi; Qonun 2027-04-22; LanguageSwitcher belgi | ACTIVE_REFERENCE | user.entity.ts:62; en.ts:12910 `uzNew … 22 April 2027`; components/preferences/LanguageSwitcher.tsx:29 | ui/i18n-brand.md | Qisqartiriladi |
| 12 | conv:62 | Shrift: matn Inter, faqat logotip Jakarta | ACTIVE_INVARIANT | `font-brand` frontend/src/index.css, SidebarBrand.tsx, PlatformBrand.tsx; BRAND_FONT frontend/src/lib/print-item-labels.tsx; mobile/app/_layout.tsx:7 `@expo-google-fonts/inter/400Regular` | ui/i18n-brand.md | +why (kirill glifi yo'q). Mobil qismi muzlatilgan |
| 13 | conv:72 | Mavjud komponentlarni qayta ishlat | REDUNDANT | mobile/AGENTS.md:113-114 («loyihaning umumiy qoidasi»); umumiy | — | |
| 14 | conv:73 | Izoh/ogohlantirish — FAQAT InfoCallout | ACTIVE_INVARIANT | frontend/src/components/common/InfoCallout.tsx:64 `size?:'default'\|'sm'`, :72 `useInDialog`; guard frontend/src/components/common/info-callout-usage.spec.ts | ui/ui-components.md | +why (30+ qo'lda blok). Dialog ixchamligi (conv:80) shu unit |
| 15 | conv:84 | Sozlamada saqlash — UnsavedChangesBar | ACTIVE_INVARIANT | frontend/src/components/common/UnsavedChangesBar.tsx; SettingsPage.tsx:2515, `handleCompanySave` SettingsPage.tsx:997; DispatchSettingsCard.tsx:24 | ui/ui-components.md | +why (ikki saqlash). Guard spec YO'Q |
| 16 | conv:92 | «Ish qoidalari» besh bo'lim | ACTIVE_REFERENCE | frontend/src/components/settings/WorkRulesSections.tsx:27-33 (who/orders/places/control/logistics) | ui/ui-components.md | |
| 17 | conv:97 | «Mijoz boti» to'rt bo'lim | ACTIVE_REFERENCE | frontend/src/components/settings/customer-bot-sections.ts:19-24 (connect/customer/orders/ai); uz-latn.ts:13483 `openConversations` | ui/ui-components.md | +why (rad etilgan «narx aytmasin» varianti, «izohlar ko'payib»). Bot sozlamalari customer-bot.md bilan kesishadi (UNVERIFIED qaysi birida takror) |
| 18 | conv:113 | «AI suhbatlar» alohida sahifa emas | REDUNDANT | docs/agents/leads-inbox.md:51,348; redirect frontend/src/App.tsx:310 | — | leads-inbox.md da bor; faqat redirect yo'lini u yerda saqla |
| 19 | conv:117 | Ikonkali tugma — HintTooltip | ACTIVE_INVARIANT | frontend/src/components/common/HintTooltip.tsx | ui/ui-components.md | +why (title/aria-label). Guard YO'Q |
| 20 | conv:123 | Tafsilot sahifasi — BITTA andoza | ACTIVE_INVARIANT | frontend/src/components/common/DetailPage.tsx (DetailHeader:25, DetailFact:95, DetailStatus:105, DetailLayout:135, DetailSection:146, DetailFacts:188, ChoiceCards:207); guard frontend/src/components/common/detail-page.spec.ts | ui/ui-components.md | +why («Orqaga» besh xil). Chizma havolasi claude.ai/artifact — ichki, tashqarida ochilmasligi mumkin |
| 21 | conv:141 | SceneIllustration: rasm haqiqatga mos | ACTIVE_INVARIANT | frontend/src/components/illustrations/scene-rules.ts; scene-rules.spec.ts; `vanLoaded` SceneIllustration.tsx | ui/ui-components.md | |
| 22 | conv:151 | EmptyState soha→rasm ro'yxati | REDUNDANT | scene-rules.ts `emptyDomainFor`/`DOMAIN_PREFIXES` (kod + spec «har soha o'z rasmi») | — | Uzun ro'yxat kodda; faqat qoidani (yangi bo'lim → DOMAIN_PREFIXES) qoldir |
| 23 | conv:163 | Rasm BO'LIM va HOLATdan, yo'ldan emas | ACTIVE_INVARIANT | scene-rules.ts `pickChat`,`pickItem`,`mapEmpty` | ui/ui-components.md | +why (2026-11-22 rahbar) |
| 24 | conv:172 | Yuklanish ham holatga mos; qo'lda Skeleton taqiq | ACTIVE_INVARIANT | frontend/src/components/order-requests/InboxListLoading.tsx (`InboxListLoading`,`ChatThreadLoading`,`RequestWorkspaceLoading`); guard frontend/src/components/common/loading-state-usage.spec.ts:55-66 (allowlist: PlatformAboutPage, customer-app/ui) | ui/ui-components.md | Guard nomi docda yo'q — qo'shish |
| 25 | conv:178 | Punktir quti taqiq; NotFoundPage; animatsiya | ACTIVE_INVARIANT | frontend/src/pages/NotFoundPage.tsx, App.tsx | ui/ui-components.md | `ill-*` CSS UNVERIFIED |
| 26 | conv:182 | Dashboard yashil karta — rol personaji | ACTIVE_REFERENCE | scene-rules.ts hero{Owner,Operator,Cashier,Driver,Washer,OnSite,Packager,Platform} (8 ta, mos); DashboardHero pages/dashboard/*.tsx | ui/ui-components.md | +why (kontur rad etilgan) |
| 27 | conv:192 | Uslub «vazmin yarim-yassi», rad etilganlar | DECISION_WHY | — (tarixiy qaror 2026-11-20) | ADR-E | |
| 28 | conv:200 | Headless skrinshot / reduced-motion | REDUNDANT | AGENTS.md «Ish tartibi» («KO'RIB tekshiring… prefers-reduced-motion») | — | |
| 29 | mob:5-11 | Mobil ishlab chiqarish to'xtatilgan | REDUNDANT | AGENTS.md:Tuzilma «TO'XTATILGAN» + «Butun repo qoidalari» (2026-11-01) | — | Rationale → ADR-G |
| 30 | mob:13 | mobile/ ulashilgan domen qatlami, Metro aliaslari | REDUNDANT | mobile/AGENTS.md:20-38; mobile/metro.config.js | — | To'liqrog'i mobile/AGENTS.md da |
| 31 | mob:19-21 | «Amaliy oqibati: web va mobil BIR VAQTDA yangilanadi» | STALE_OR_CONTRADICTS_CODE | Shu fayl mob:10-11 («mobilni qo'lda to'g'rilash shart emas») + AGENTS.md «Mobilga yangi ish yozilmaydi» | — | Qarama-qarshi → o'chirish |
| 32 | mob:23-26 | role-access re-export, «Yana» ro'yxati | REDUNDANT | mobile/AGENTS.md:94-97; mobile/src/lib/role-access.ts:1-5; marshrutlar (/my-account, /debtors, /cash-handover) UNVERIFIED | — | |
| 33 | mob:27 | Platformaga bog'liq qismlar | REDUNDANT | mobile/AGENTS.md:31 jadval | — | |
| 34 | mob:29 | Ikki fayl mobilda import qilinmaydi | STALE_OR_CONTRADICTS_CODE | `useRealtimeStream.ts` → haqiqatda frontend/src/modules/notifications/hooks/useRealtimeStream.tsx (.tsx); useAuthMutations.ts bor (frontend/src/modules/auth/hooks/) | — | Takror: mobile/AGENTS.md:42 va mobile/metro.config.js:28 ham eski `.ts` |
| 35 | mob:33 | Yangi kalit to'rt tilga; mobile.* | REDUNDANT | AGENTS.md «Butun repo»; mobile/AGENTS.md:102-109; mobile/package.json:11 check:i18n | — | |
| 36 | mob:36 | Push — to'rtinchi kanal | ACTIVE_REFERENCE | backend/src/common/enums/index.ts:744 `PUSH`; backend/src/modules/notifications/channels/push.channel.ts; entities/user-push-token.entity.ts:13 | mobile/shared-layer.md (qisqa) | mobile/AGENTS.md:275-277 bilan qisman takror; notifications.md da push so'zi faqat sozlama tanlovi (:152,:251) |
| 37 | mob:42 | «Batafsil: mobile/AGENTS.md» | REDUNDANT | AGENTS.md Hujjatlar jadvali | — | |
| 38 | mob:44 | Ulashilgan qatlam UI'ga bog'lanmasin | ACTIVE_INVARIANT | frontend/src/modules/reports/waiver-type-ids.ts, frontend/src/modules/notifications/notification-icons.ts mavjud; AGENTS.md bir qator | mobile/shared-layer.md | AGENTS.md «modules/* web UI import qilmaydi» bilan qisman dublikat; misollar shu yerda |
| 39 | auth:5 | Yuz kirish default false, serverda tekshiruv | ACTIVE_INVARIANT | company.entity.ts:370-371 | auth/face-login.md | |
| 40 | auth:13 | Ikki qadam, token faqat ikkinchisida | ACTIVE_INVARIANT | auth.controller.ts:50 `login`, :62 `login/face`; auth.service.ts:185 | auth/face-login.md | |
| 41 | auth:20 | Token FAQAT AuthService.signToken | ACTIVE_INVARIANT | auth.service.ts:82 (private), chaqiruvlar :106,386,504,527; JwtService faqat auth.service.ts:9,47; guard face-login-flow.spec.ts | auth/face-login.md | `face`/`sid` uzatish qoidasi auth:254 bilan bir — bitta joyga |
| 42 | auth:27 | Yuzsiz token qabul qilinmaydi (401) | ACTIVE_INVARIANT | jwt.strategy.ts:144 (super admin istisno); SESSION_CHECK_TTL_MS sessions.service.ts:26 (=30 s); JWT 7d config/jwt.config.ts:44 | auth/face-login.md | Super admin istisnosi shu yerda ham, auth:102 da ham |
| 43 | auth:34 | Yuzi kiritilmagan xodim kira olmaydi | ACTIVE_INVARIANT | face-auth.service.ts:125,194 («Rahbaringizga murojaat qiling») | auth/face-login.md | +why |
| 44 | auth:36 | Rasm /uploads ga yozilmaydi, bazada bytea | ACTIVE_INVARIANT | face-photo.ts:4 `FACE_PHOTO_MAX_PX=480`; controller face-auth.controller.ts:93 `users/:userId/photo`; face-login-attempt.entity.ts:86 | auth/face-login.md | +why; mayda eskirgan: `FacePhotoDialog` yo'q → `FacePhotoLightbox`; marshrut `:userId` |
| 45 | auth:48 | Rad etilgan urinish kadrlari faqat xavfsizlik sababida | ACTIVE_INVARIANT | face-rules.ts:34 (90 kun), :170 `isSecurityReject`; face-login-attempt.entity.ts:11 | auth/face-login.md | +why |
| 46 | auth:55 | Jurnal emas ISH NAVBATI (hodisa, avto-yopish, xabar) | ACTIVE_INVARIANT | face-rules.ts:46 (15 daq), :52 (30 daq), :96 `attemptExplainedBySuccess`; face-attempts.service.ts:382 `@Cron EVERY_MINUTE notifyDue`; controller :133 `incidents/:id/resolve`; :266 `frontPhoto: null`; spec face-attempts.spec.ts | auth/face-login.md | +why; embeddingni o'chirishi UNVERIFIED (kadr o'chishi tasdiqlandi) |
| 47 | auth:76 | Xavf darajasi — HUKM EMAS | ACTIVE_INVARIANT | face-rules.ts:382 `assessIncidentRisk`, :334 `FACE_STRANGER_SIMILARITY=0.2`, :336 10 daq; security-alert.service.ts:226 | auth/face-login.md | +why («ehtimol xodimning o'zi» belgisi yo'q) |
| 48 | auth:94 | Rozilik majburiy (consent_at) | ACTIVE_INVARIANT | entities/user-face-profile.entity.ts, migration 1792520000000-FaceLogin.ts; frontend face-login.spec.ts | auth/face-login.md | |
| 49 | auth:100 | Rahbar o'z yuzisiz yoqa olmaydi | ACTIVE_INVARIANT | face-auth.service.ts:420 `assertCanEnable`; :385-395 o'chirish rad; companies.service.ts:728-731 | auth/face-login.md | |
| 50 | auth:102 | Super admin tekshirilmaydi; faqat o'chira oladi | ACTIVE_INVARIANT | jwt.strategy.ts:144; companies.service.ts:2238-2244 (platforma yo'li: true → rad, false → qo'yadi); frontend useDisableCompanyFaceLogin | auth/face-login.md | Oxirgi gap = why |
| 51 | auth:109 | OTP parol tiklash — token bermaydi | ACTIVE_INVARIANT | auth-otp.service.ts:262-268 (passwordHash + revokeAll, token yo'q) | auth/face-login.md | |
| 52 | auth:111 | Eski mijoz (faceCapable yo'q) | ACTIVE_INVARIANT | auth.service.ts:185; dto/login.dto.ts:34 | auth/face-login.md | Mobil muzlatilgan — baribir server qoidasi |
| 53 | auth:114 | Hukm BITTA sof funksiya, tartib | ACTIVE_INVARIANT | face-rules.ts:191 `judgeChallenge`; security-alert.service.ts:236 `security_face_rejected` | auth/face-login.md | +why |
| 54 | auth:124 | Sinov bir martalik (2 daq, 3 urinish) | ACTIVE_INVARIANT | face-rules.ts:26-27; face-auth.service.ts:156-163 atomar UPDATE | auth/face-login.md | |
| 55 | auth:129 | Kadr ko'zgulanmagan | ACTIVE_INVARIANT | frontend/src/components/face-auth/FaceCameraView.tsx (scale-x-100); useFaceCamera.ts `expectedYawSign`; face-rules.ts; frontend face-login.spec.ts | auth/face-login.md | |
| 56 | auth:136 | Modellar (YuNet/SFace/MiniFASNet) | ACTIVE_REFERENCE | backend/models/face/ (yunet.onnx, fas_v*.onnx; SFace YO'Q); package.json/Dockerfile/.gitignore `face:models`; face-rules.ts:122 | auth/face-login.md | AGENTS.md «Yuz modellari repoda yo'q — face:models» qisman dublikat |
| 57 | auth:143 | Kamera oynasi to'liq ekran | DECISION_WHY | frontend/src/components/face-auth/FaceScanScreen.tsx mavjud | ADR-A | Qoida (dark sinf, portal, kadr haqida izoh faqat kirishda) 2 qatorga |
| 58 | auth:154 | Yuz kiritiladigan yagona joy, useStaffFace | ACTIVE_INVARIANT | components/face-auth/useStaffFace.tsx:87, StaffFacesCard.tsx, face-staff.ts (`FACES_TAB_HREF`) | auth/face-login.md | +why |
| 59 | auth:173 | Xodimlar ro'yxatida faqat sozlama yoqilganda | ACTIVE_INVARIANT | users.service.ts:261-277 (`faceMissing`); dto/users-list-query.dto.ts (`no_face`) | auth/face-login.md | +why (ustun yo'q) |
| 60 | auth:181 | UI: sozlama tabi, mobilda faqat kirish | ACTIVE_REFERENCE | FaceLoginSettingsTab.tsx; mobile/src/features/auth/FaceChallengeStep.tsx; modules/face-auth/face-login.ts | auth/face-login.md | Mobil muzlatilgan |
| 61 | auth:189 | Guardlar ro'yxati | ACTIVE_REFERENCE | face-rules.spec.ts, face-login-flow.spec.ts, face-attempts.spec.ts, frontend face-login.spec.ts | auth/face-login.md (header) | face-attempts.spec.ts hujjatda nomi bilan faqat auth:92 da |
| 62 | auth:196 | Sessiyalar: user_sessions + sid | ACTIVE_REFERENCE | sessions.service.ts; migration 1792540000000-UserSessions.ts; jwt.strategy.ts | auth/sessions.md | Birinchi gap = why (ilgari) |
| 63 | auth:204 | Qachon sessiya yopiladi | ACTIVE_INVARIANT | revokeAll: auth.service.ts:455, auth-otp.service.ts:268, users.service.ts:699,705, employment.service.ts:224 (DEACTIVATED), companies.service.ts:2049; revokeAllByHand auth.controller.ts:223 | auth/sessions.md | |
| 64 | auth:211 | Yopish uch narsani birga | ACTIVE_INVARIANT | sessions.service.ts:61-,99,106,306 (`session_revoked`); push token repo :80 | auth/sessions.md | |
| 65 | auth:217 | Eski tokenlar (sid siz) | ACTIVE_REFERENCE | user.entity.ts:41; jwt.strategy.ts:71,93; sessions.service.ts:246 | auth/sessions.md | O'tkinchi: token TTL 7d (jwt.config.ts:44), migratsiya 1792540000000 — ustun vaqt o'tgach tozalanadi; hujjat o'zi shuni aytadi |
| 66 | auth:223 | Birinchi kirish ≠ «yangi qurilma» | ACTIVE_INVARIANT | auth.service.ts:268,313 `markFirstLogin`; security-alert.service.ts:60; user.entity.ts:126; migration 1792560000000; frontend modules/users/utils/presence.ts `hasNeverSignedIn` | auth/sessions.md | Migratsiya jumlasi (auth:230) REDUNDANT |
| 67 | auth:233 | «Bitta akkaunt — bitta qurilma» YO'Q | DECISION_WHY | — | ADR-B | |
| 68 | auth:239 | Profil boshqa qurilmalarga darhol | ACTIVE_INVARIANT | auth.service.ts:329-330 `announceProfile` → `{kind:'profile'}`; frontend useRealtimeStream.tsx:118; mobile use-realtime-stream.ts:99; auth.controller.ts:131 `GET me` | auth/sessions.md | +why; zaxira «daqiqada bir marta» UNVERIFIED |
| 69 | auth:251 | Qoidalar: revokeAll, signToken(sid,face), SSE | ACTIVE_INVARIANT | session-revoke.spec.ts; signToken auth.service.ts:82 | auth/sessions.md | 2-band auth:20-25 bilan takror (signToken sid/face) — birlashtir |
| 70 | auth:258 | Sessiya UI | ACTIVE_REFERENCE | frontend/src/components/users/ActiveSessionsCard.tsx, modules/sessions/session-device.ts, mobile/app/settings/devices.tsx; mobile/src/lib/client-device.ts:11 | auth/sessions.md | |
| 71 | pl:5 | Demo avatarlar chizilgan | ACTIVE_REFERENCE | backend/src/modules/seed/demo-avatars.ts; backend/scripts/seed-demo-avatars.ts; package.json `db:seed-avatars` | platform/super-admin.md | AGENTS.md db:seed-* «ruxsatsiz» ro'yxatida |
| 72 | pl:15 | Fayl yuklash: foydalanuvchi so'rovdan | ACTIVE_INVARIANT | backend/src/modules/uploads/uploads.controller.ts:34-42 `uploader(req)`, :110,168; guard modules/uploads/upload-context.spec.ts | platform/super-admin.md | +why |
| 73 | pl:27 | Web'da rasm kichraytiriladi | REDUNDANT | frontend/src/lib/resize-image.ts (kod ko'rsatadi) | — | |
| 74 | pl:32 | Platforma korxonasi mijoz emas | ACTIVE_INVARIANT | common/services/platform-tenant.service.ts:52,61; companies.service.ts:358,1912 `assertNotPlatform('arxivlash')` | platform/super-admin.md | |
| 75 | pl:41 | super_admin berib bo'lmaydi | ACTIVE_INVARIANT | common/enums/index.ts:27 `COMPANY_ASSIGNABLE_ROLES`; guard users/user-role-guard.spec.ts | platform/super-admin.md | |
| 76 | pl:46 | Panel raqamlari bitta funksiyadan | ACTIVE_INVARIANT | platform-dashboard/platform-portfolio.ts `buildPortfolio`; platform-portfolio.spec.ts | platform/super-admin.md | |
| 77 | pl:53 | Rahbarsiz korxona | ACTIVE_INVARIANT | companies.controller.ts:118,135; frontend SuperAdminDashboard.tsx `admin=none`; companies.service.ts:427 | platform/super-admin.md | |
| 78 | pl:59 | Korxonani o'chirish — tartib, tranzaksiya | ACTIVE_INVARIANT | modules/companies/company-purge-order.ts (+spec); companies.service.ts:159 `OTHER_BUSINESS_TABLES`, :2163 transaction; company-purge.int.spec.ts | platform/super-admin.md | +why. Jadval ro'yxati kengaygan (sms_topups, sms_balance_entries) — hujjat to'liq emas, kod ground truth |
| 79 | pl:73 | Demo korxona is_demo | ACTIVE_INVARIANT | company.entity.ts:119; companies.service.ts:1864-1873,2110-2119,2247; migration 1792610000000; platform-dashboard da isDemo yo'q (hujjat bilan mos) | platform/super-admin.md | +why |
| 80 | pl:83 | Rahbar telefoni kanonik shaklda | ACTIVE_INVARIANT | common/utils/login-phone.util.ts; dto/company-admin.dto.ts; companies.service.ts `note:'create'` | platform/super-admin.md | |
| 81 | pl:88 | Jurnal muddati ikki xil | ACTIVE_INVARIANT | common/services/audit-retention.service.ts:28,117; platform-settings.entity.ts:322 default 0; audit-retention.spec.ts | platform/super-admin.md | +why |
| 82 | pl:97 | /platform/audit sahifasi | ACTIVE_REFERENCE | frontend/src/App.tsx:659; pages/platform/PlatformAuditPage.tsx; pages/company-detail/audit-format.ts | platform/super-admin.md | |
| 83 | pl:103 | Buyurtma ochishda manzil (Kabinet uslubi) | ACTIVE_REFERENCE | frontend/src/components/orders/address/OrderAddressBlock.tsx, MapPickDialog.tsx; modules/customers/address-details.ts; customers.controller.ts (`:id/addresses`) | orders/service-catalog-and-address.md | Noto'g'ri joyda (platform emas); sanasi 2026-11-22 sarlavhada |
| 84 | pl:119 | Xizmat ≠ buyum, shablon, tarjima | ACTIVE_INVARIANT | common/settings/service-catalog.ts; migrations 1793670000000, 1793680000000; services.controller.ts `from-templates`; guard service-catalog.spec.ts | orders/service-catalog-and-address.md | +why. Bitta uzun paragraf — qismlarga bo'l |

**Hisob (84 birlik):** ACTIVE_INVARIANT 47 · ACTIVE_REFERENCE 18 · DECISION_WHY 3 · REDUNDANT 14 · STALE_OR_CONTRADICTS_CODE 2. (+why belgili: #2,6,8,9,12,14,15,17,20,23,26,41–55,58,59,62,68,72,78,79,81,84.)

## STALE_OR_CONTRADICTS_CODE

- **mob:19-21** «backend shartnomasi yoki menyu o'zgarsa web va mobil BIR VAQTDA yangilanadi» — shu faylning mob:7-11 («mobilni qo'lda to'g'rilash ham shart emas») va AGENTS.md («Mobilga yangi ish yozilmaydi») supersedes. Taklif: o'chirish.
- **mob:29-32** (`useRealtimeStream.ts`) — fayl endi `frontend/src/modules/notifications/hooks/useRealtimeStream.tsx`; `useAuthMutations.ts` o'z joyida. Xuddi shu eskirgan nom `mobile/AGENTS.md:42` va `mobile/metro.config.js:28` da ham. Taklif: bitta joyda (mobile/AGENTS.md) `.tsx` ga to'g'rilash, mobile.md dan o'chirish.
- **auth:44-46** `FacePhotoDialog` — kodda yo'q; haqiqiy `frontend/src/components/face-auth/FacePhotoLightbox.tsx` (useStaffFace.tsx:87). Endpoint `GET /face-auth/users/:id/photo` → kodda `users/:userId/photo` (face-auth.controller.ts:93). Taklif: nomni to'g'rilash (kichik).
- **conv:20-24** «Docker compose loyiha nomi ham `cleanet` (volume `cleanet_uploads`)» — faqat `deploy/docker-compose.yml:14 name: cleanet`; ildizdagi `docker-compose.yml` da `name:` yo'q (konteyner `cleanet-postgres`, DB `cleanet_erp`); `cleanet_uploads` literal emas. Taklif: «deploy/docker-compose.yml» deb aniqlashtirish.
- **conv:33-39** «hamma tilda, hamma ekranda, Telegram/push va AI» — SMS istisno (`backend/src/modules/sms/customer-sms.ts:150 smsOrderNo` → «#12434»; AGENTS.md buni aytadi, bu paragraf aytmaydi). Taklif: istisnoni qo'shib qayta yozish.
- **conv:57-59** «qo'lda yozilgan «so'm» li kod joylari hali eski» — o'tkinchi TODO (sanasi/soni yo'q; UNVERIFIED). Taklif: aniq ro'yxat bilan issue yoki o'chirish.
- (Zaif) **auth:217-221** legacy-token ustuni: kod hamon o'qiydi (jwt.strategy.ts:71,93; sessions.service.ts:246), lekin hujjat o'zi «ortiqcha bo'ladi» deydi — token TTL 7d (jwt.config.ts:44). Taklif: ACTIVE_REFERENCE sifatida qisqartirish; tozalash alohida topshiriq.

## REDUNDANT

- conv:6 → AGENTS.md:3. conv:26 → AGENTS.md «Tuzilma». conv:40 → AGENTS.md «Matn o'zbekcha». conv:72 → mobile/AGENTS.md:113-114 (generik). conv:200 → AGENTS.md «Ish tartibi» (headless skrinshot, reduced-motion).
- conv:113 → docs/agents/leads-inbox.md:51,348 («Murojaatlar — BITTA joyi»).
- conv:151 (domen→rasm ro'yxati) → kodning o'zi: `frontend/src/components/illustrations/scene-rules.ts` (`emptyDomainFor`, `DOMAIN_PREFIXES`) + scene-rules.spec.ts.
- pl:27 (resize-image) → `frontend/src/lib/resize-image.ts` kodining o'zi.
- **Yagona manba (AGENTS.md ↔ conv):** «№ 12» — tafsil `ui/i18n-brand.md` da, AGENTS.md da bir qator + havola; «uz-New fayli yo'q / to'rt lokal / `t()` defaultValue» — tafsil `ui/i18n-brand.md`, AGENTS.md da qisqa. `InfoCallout` AGENTS.md da YO'Q (dublikat emas, faqat `ui/ui-components.md` da). Auth: AGENTS.md «Yuz modellari repoda yo'q» ↔ auth:136-141 → qolsin auth da, AGENTS.md bir qator.
- **mobile.md ↔ mobile/AGENTS.md (barchasi mobile/AGENTS.md da to'liqroq):**
  1. shared domen qatlami, nusxa yo'q, Metro aliaslari — mob:13-17 ↔ mobile/AGENTS.md:20-38
  2. platformaga bog'liq `@/api, @/lib, @/stores, @/i18n, @/components` — mob:27-28 ↔ :31
  3. web'ga bog'langan ikki fayl — mob:29-32 ↔ :40-45 (ikkalasida ham `.ts` xato)
  4. role-access re-export / «Yana» — mob:23-26 ↔ :94-97
  5. to'rtala til + `mobile.*` — mob:33-34 ↔ :102-109 (+AGENTS.md)
  6. push backend (`NotificationChannel.PUSH`, `push.channel.ts`, `user_push_tokens`) — mob:36-40 ↔ :275-277
  7. «ulashilgan qatlam UI'ga bog'lanmasin» — mob:44-49 ↔ :22-24 (qisman)
  8. «Batafsil: mobile/AGENTS.md» — mob:42 (indeks vazifasi AGENTS.md da).
  Taklif: mobile.md → ~30 qatorga (#6, #7 va faqat mobile/AGENTS.md da yo'q cross-cutting qoida), qolgani o'chirish.

## DECISION_WHY candidates

- **ADR-A «Yuz tekshiruvi: rasm saqlash, hodisa-navbat, to'liq ekran kamera»** — auth:36-47 (avval rasm saqlanmagan), 48-53 (kirish kadrlari), 55-75 (jurnal emas ish navbati, xavf ≠ hukm), 94-99 (rozilik matni qisqa), 143-152 (kamera to'liq ekran, «xunuk»), 154-171 (yuz joyi chalkash), 173-179 (alohida ustun yo'q), 102-108 (super admin qutqaruv).
- **ADR-B «Qurilma sessiyalari modeli»** — auth:196-202 (token faqat imzo), 233-237 («bitta qurilma» cheklovi yo'q), 223-231 (yangi qurilma xabari), 239-249 (profil eskirishi).
- **ADR-C «Platforma: demo korxona, jurnal muddati, o'z korxonasi»** — pl:32-39, 59-71 (o'chirish tartibi, ilgari tasodifiy), 73-81, 88-95 (mijoz platforma dalilini o'chira olardi).
- **ADR-D «UI andozalari: InfoCallout, DetailPage, HintTooltip, UnsavedChangesBar, bo'limlar»** — conv:73-95, 97-112 (4 500 px, token kartasi ikki nusxa), 117-139 («Orqaga» besh xil).
- **ADR-E «Holat rasmlari va personaj uslubi»** — conv:141-203 (kontur rad etilgan, hamma joyda bir xil rasm, yuklanish).
- **ADR-F «Til, alifbo, shrift, № belgisi»** — conv:33-39, 41-61 (O'RQ–1184, print_locale, korxona sozlamasi), 62-71 (Jakarta kirill glifi yo'q).
- **ADR-G «Mobil ishlab chiqarishni to'xtatish»** — mob:5-11; mobile/AGENTS.md:80-83 («web'da yo'q imkoniyat yaratilmaydi»).
- **ADR-H «Xizmat va buyum nomi ajratildi»** — pl:119-122 («ilgari nomdan taxmin, «Palos» adashardi»).
- **ADR-I «Fayl yuklashda tenant konteksti»** — pl:15-25 (lokalda sezilmaydi, serverda proksi ortida yiqiladi).

## Proposed files

| path | Applies to | Guard specs | est. lines | when to read |
|---|---|---|---|---|
| docs/agents/auth/face-login.md | `backend/src/modules/face-auth/**`, `backend/src/modules/auth/{auth.service,jwt.strategy,auth.controller}.ts`, `backend/models/face/**`, `backend/src/common/services/security-alert.service.ts`, `frontend/src/components/face-auth/**`, `frontend/src/modules/face-auth/**`, `mobile/src/features/auth/FaceChallengeStep.tsx` | face-rules.spec.ts, face-login-flow.spec.ts, face-attempts.spec.ts, frontend modules/face-auth/face-login.spec.ts | ~135 | Yuz bilan kirish, yuz kiritish/rasm, urinish hodisalari, token berish yo'liga tegishdan oldin |
| docs/agents/auth/sessions.md | `backend/src/modules/auth/{sessions.service,jwt.strategy,auth.service,auth-otp.service}.ts`, `backend/src/modules/users/{users,employment}.service.ts` (revoke), `frontend/src/modules/sessions/**`, `frontend/src/components/users/ActiveSessionsCard.tsx`, `mobile/app/settings/devices.tsx` | backend modules/auth/session-revoke.spec.ts | ~85 | Parol/bloklash/chiqarish, qurilmalar ro'yxati, `announceProfile`, token/sid uzatish |
| docs/agents/platform/super-admin.md | `backend/src/modules/companies/**`, `backend/src/modules/platform-dashboard/**`, `backend/src/common/services/{platform-tenant,audit-retention}.service.ts`, `backend/src/modules/uploads/**`, `backend/src/modules/seed/**`, `frontend/src/pages/platform/**`, `frontend/src/pages/CompanyDetailPage.tsx` | company-purge-order.spec.ts, company-purge.int.spec.ts, company-lifecycle.spec.ts, platform-portfolio.spec.ts, user-role-guard.spec.ts, audit-retention.spec.ts, upload-context.spec.ts | ~100 | Korxona yaratish/arxiv/o'chirish, demo belgi, platforma paneli, fayl yuklash, jurnal muddati |
| docs/agents/orders/service-catalog-and-address.md | `backend/src/common/settings/service-catalog.ts`, `backend/src/modules/services/**`, `frontend/src/components/services/**`, `frontend/src/components/orders/address/**`, `frontend/src/modules/customers/address-details.ts` | service-catalog.spec.ts, frontend modules/customers/address-details.spec.ts | ~60 | Xizmat/buyum nomi, shablonlar, tarjimalar; buyurtma ochish manzil bloki |
| docs/agents/ui/i18n-brand.md | `frontend/src/i18n/**`, `frontend/src/lib/{number-format,print-item-labels}.tsx`, `frontend/src/index.css`, `frontend/src/components/{preferences,settings/PrintLocaleCard,item-labels}/**`, `brand/**` | new-alphabet.spec.ts, print-locale.spec.ts, order-no-sign.spec.ts | ~90 (<100 — kichik, i18n/brend yagona mavzu) | Yangi matn/til/alifbo, shrift, buyurtma raqami belgisi, brend fayllari |
| docs/agents/ui/ui-components.md | `frontend/src/components/common/**`, `frontend/src/components/illustrations/**`, `frontend/src/components/settings/{WorkRulesSections,CustomerBot*}.tsx`, `frontend/src/pages/dashboard/**`, `frontend/src/components/order-requests/InboxListLoading.tsx` | info-callout-usage.spec.ts, detail-page.spec.ts, scene-rules.spec.ts, loading-state-usage.spec.ts | ~180 | Yangi sahifa/karta/ogohlantirish/bo'sh holat/yuklanish/tafsilot sahifasi, sozlama bo'limi qo'shishdan oldin |
| docs/agents/mobile.md (qisqartirilgan) | `mobile/**`, `frontend/src/modules/**` (mobil ulashadi) | — (mobile `npm run check:i18n`) | ~30 | Ulashilgan `modules/*` fayliga tegishdan oldin (UI import qilmaslik), push kanali |
| docs/decisions/00NN-*.md (ADR-A…I) | — | — | har biri ~30–60 | «Nega shunday?» savoli; kodga tegmasdan oldin shart emas |
