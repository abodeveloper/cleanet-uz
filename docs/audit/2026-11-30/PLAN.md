# Phase 2 — docs/agents bo'lish rejasi (TASDIQ KUTILMOQDA)

Manba: shu papkadagi 8 ta audit hisoboti (`A-…` … `H-…`, 1 205 birlik) va
`approval-list.md` (95 STALE + 80 REDUNDANT, har biri ID bilan). Hech bir faylga
hali tegilmagan. Taxminiy qatorlar — agentlar bahosi (yuqori chegara); Phase 3 da
o'lchanadi.

## 1. Qoidalar (sizning shartlaringiz → bu rejada)
- Chegara — kod yo'li / ish oqimi. 100–250 qator, qat'iy chegara 350.
  100 dan kam bo'lsa — qo'shni mavzuga qo'shiladi; istisnolar 4-bo'limda nomlangan.
- Har qoida BITTA faylda; boshqa joyda — havola.
- Har fayl boshida: sarlavha, so'ng `Applies to:` / `Guard specs:` / `Last verified:`.
- Til — **INGLIZCHA** (egasi, 2026-11-30: agent hujjatlari o'zbekcha qolishi ma'nosiz).
  Batafsil — 1b-bo'lim.
- Papka faqat ≥ 3 fayl bo'lsa; papkada `README.md` — ichki indeks (har faylga bitta
  «qachon o'qiladi» qatori). `AGENTS.md` — papka/fayl darajasidagi indeks.

## 1b. Til va qamrov
Tarjima alohida bosqich EMAS — har yangi fayl bo'lish paytida darhol inglizcha yoziladi.
- **Inglizchaga o'tadi:** `AGENTS.md`, `docs/agents/**` (barcha yangi fayllar,
  `harness.md`, `eskiz-sms-rules.md` ham — spec kutgan `3096-2026` va `sms_opt_out`
  saqlanadi), `docs/decisions/**` (0000–0002 ham), `docs/ARCHITECTURE.md`,
  `.claude/rules/*.md`, `.claude/skills/{docs-audit,cleanet-copy}/SKILL.md`, `mobile/AGENTS.md`.
- **O'zbekcha QOLADI:** foydalanuvchiga ko'rinadigan har qanday matn hujjat ichida ham
  aynan koddagidek, qo'shtirnoqda — tugma va sahifa nomi, xabar, «№ 12», bot
  matni (masalan: the «Kunni yopish» button). `cleanet-copy` skill'idagi o'zbekcha
  misollar (skill aynan o'zbek matni haqida — faqat yo'riqnoma qismi inglizcha).
- **Tegilmaydi:** kod izohlari (alohida, katta ish — kerak bo'lsa keyingi qaror),
  i18n fayllari, `docs/legacy/**`, `docs/audit/**`, `reports/`, `research_notes/`.
- **Lug'at — `docs/agents/glossary.md` (~120 qator, yangi):** o'zbek UI atamasi →
  hujjatdagi inglizcha atama → kod nomi. Masalan: «rahbar» → owner →
  `UserRole.COMPANY_ADMIN`; «kechish» → waiver; «murojaat» → lead (request) →
  `customer_order_requests`; «kassa» → cash place → `money_places`; «kunlik yopish» →
  day close; «tayyor bo'lish muddati» → ready-by date → `promised_at`; «shoshilinch» →
  urgent → `is_urgent`; «tezkor» → express; «joyida yuvish» → on-site. Har inglizcha
  hujjat SHU atamalarni ishlatadi — agent hujjatni UI va kod bilan shu orqali bog'laydi.

## 2. Fayl daraxti

| Fayl | Manba (hisobot taklifi) | ~qator | Asosiy `Applies to` |
|---|---|---|---|
| `harness.md` | yangi (bugun yozilgan) | 83 | `.claude/**`, `.codex/**`, `AGENTS.md` |
| `glossary.md` | yangi (1b) — UI atamasi → inglizcha atama → kod nomi | 120 | `frontend/src/i18n/**`, `backend/src/common/enums/**` |
| `eskiz-sms-rules.md` | o'z joyida QOLADI — `customer-sms.spec.ts` o'qiydi | 191 | `backend/src/modules/sms/**` |
| `auth.md` | H: face-login + sessions | 220 | `backend/src/modules/{face-auth,auth}/**` |
| `platform.md` | H: platform/super-admin | 100 | `backend/src/modules/{companies,platform-*}/**` |
| `permissions-and-rules.md` | C: action-permissions (ombor blokisiz) + internal-rules | 135 | `backend/src/common/permissions/**`, `backend/src/modules/rules/**` |
| `payroll/` README + 9 | A: overview → README; work-pay, account-statement, account-screens, employment-wage, rate-changes, incentives, sealing-adjustments, payout-payday, rewash | 1 720 | `backend/src/modules/{payroll,incentives}/**`, `frontend/src/modules/payroll/**` |
| `logistics/` README + 8 | B: driver-tracking-map, arrival-visits, time-windows, route-plan, trips-duty-screens, dispatch-assignment, desk-menu-demand, **pin-source-and-service-area** (geo 2 ta birlashadi) | 1 250 | `backend/src/modules/{dispatch,operations}/**`, `frontend/src/pages/tasks/**` |
| `vehicles/` README + 4 | B: **tracker-and-engine** (tracker-pipeline + engine-control), assignment-handover, rules-zones-report, **ui-detail-map** (+ place-names) | 740 | `backend/src/modules/driver-tracking/vehicle-*`, `deploy/traccar.xml` |
| `ai-assistant/` README + 7 | C: README (+ knowledge-sync), providers-keys-pricing, usage-limits, **analytics-insights** (+ insights-page), health-checks, tool-calling, **chat-answers-and-ui** (answer-rendering + chat-ui-threads), actions-alerts | 1 300 | `backend/src/modules/ai-assistant/**`, `frontend/src/modules/ai-assistant/**` |
| `workshop/` README + 5 | D: **item-labels** (+ label-printing), pickup-handover, physical-slots, **warehouse-and-location** (D order-location-state + C warehouse, takror olib tashlanadi), timings-and-readiness | 705 | `backend/src/modules/orders/order-{workshop,label,contract}*`, `backend/src/common/settings/**` |
| `orders/` README + 3 | D: **type-urgency-deadline** (overview + deadline-promise), **intake-and-list** (fulfillment-and-list + H service-catalog-and-address), **item-exit-and-losses** (item-exit + loss-cases) | 575 | `backend/src/modules/{orders,losses}/**`, `frontend/src/modules/orders/utils/**` |
| `customer-bot/` README + 6 | E: runtime-and-copy, profile-content, rating-quality, payments-balance, ai-guards, ai-sales-agent | 975 | `backend/src/modules/{telegram-bot,customer-bot-ai,portfolio}/**` |
| `customer-cabinet/` README + 3 | E: auth-and-access, **screens-and-announcements** (+ announcements), family-profile | 515 | `backend/src/modules/{customer-app,customer-family,announcements}/**`, `frontend/src/pages/customer-app/**` |
| `sms/` README + 3 | E: customer-sms, kabinet-web-login, promo-and-balance (shartnoma — `eskiz-sms-rules.md`) | 485 | `backend/src/modules/{sms,promo-sms,sms-balance}/**` |
| `notifications/` README + 3 | F: **activity-log-and-outbox** (+ outbox-delivery), topics-and-watch-levels, **message-copy-and-journey** (+ customer-journey) | 500 | `backend/src/modules/notifications/**`, `backend/src/common/outbox/**` |
| `leads/` README + 5 | F: request-lifecycle, people-and-stages, inbox-workspace, **reports-and-marketing** (results + marketing-attribution), meta-instagram | 825 | `backend/src/modules/{order-requests,marketing,meta,telephony,follow-ups}/**` |
| `money/` README + 4 | G: **cash-model** (`kassa-model.md` shu yerga ko'chadi, YAGONA manba), places, day-close, **owner-and-screens** (owner-account + screens) | 705 | `backend/src/modules/{ledger,payments,expenses}/**`, `frontend/src/pages/finance/**` |
| `attendance/rules.md`, `attendance/kiosk-and-screens.md` | G: rules; kiosk + screens-notifications | 440 | `backend/src/modules/attendance/**`, `frontend/src/modules/attendance/**` |
| `ui/i18n-brand.md`, `ui/components.md` | H | 270 | `frontend/src/{i18n,components/common}/**`, `brand/**` |

Jami ≈ 82 fayl (shundan 12 tasi papka `README.md`, 1 tasi lug'at). Hozirgi 23 fayldan qaysi biri
qayerga:

| Hozirgi fayl | Yangi joy |
|---|---|
| `harness.md`, `eskiz-sms-rules.md` | joyida (faqat header + tasdiqlangan tuzatishlar) |
| `payroll.md` | `payroll/` (+ `docs/legacy/payroll-monthly-advance.md`) |
| `vehicles-tracking.md` | `vehicles/` + haydovchi kuzatuvi qismi `logistics/driver-tracking-map.md` |
| `logistics-dispatch.md` | `logistics/` |
| `geo-locations.md` | `logistics/pin-source-and-service-area.md` + joy nomlari `vehicles/ui-detail-map.md` |
| `ai-assistant.md` | `ai-assistant/` |
| `action-permissions.md`, `internal-rules.md` | `permissions-and-rules.md` (ombor bloki → `workshop/`) |
| `workshop-flow.md` | `workshop/` |
| `orders.md` | `orders/` |
| `customer-bot.md` | `customer-bot/` |
| `customer-cabinet.md` | `customer-cabinet/` |
| `sms-kabinet-web.md` | `sms/` |
| `leads-inbox.md` | `leads/` |
| `notifications.md` | `notifications/` |
| `money.md` | `money/` (KASSA MODELI bloki — REDUNDANT) |
| `kassa-model.md` | `money/cash-model.md` |
| `attendance.md` | `attendance/` |
| `auth-security.md` | `auth.md` |
| `platform.md` | `platform.md` + xizmat katalogi/manzil → `orders/intake-and-list.md` |
| `conventions.md` | `ui/` (AGENTS.md takrorlari — REDUNDANT) |
| `mobile.md` | O'CHADI: noyob qatorlar `mobile/AGENTS.md` ga (H kesishma ro'yxati) |

## 3. To'qnashuv yechimlari (guruhlar orasida)
1. Ombor jismoniy holati ikki joyda edi (`action-permissions.md:70-103` va
   `workshop-flow.md`) → faqat `workshop/warehouse-and-location.md`.
2. Kassa qoidalari `money.md:215-297` da `kassa-model.md` nusxasi edi →
   `money/cash-model.md` yagona; `.claude/rules/money.md` faqat ko'rsatkich bo'lib qoladi.
3. Migratsiya-eksport qoidasi (E taklif qilgan `conventions.md +3`) —
   `.claude/rules/migrations.md` da allaqachon bor → REDUNDANT, qo'shilmaydi.
4. Haydovchi bo'limlari (`workshop-flow.md:378-420`) — logistika bilan zid → bosqich
   chegaralari `workshop/pickup-handover.md` da, ekran tartibi `logistics/trips-duty-screens.md` da.
5. `conventions.md` dagi AGENTS.md takrorlari («№ 12», to'rt til, InfoCallout) —
   AGENTS.md da bir qator qoladi, to'liq qoida `ui/` da (H-R bandlari).

## 4. 100 qatordan kichik istisnolar (sababi bilan)
- `platform.md` (~100) — yagona mavzu, chegarada.
- `ui/i18n-brand.md` (~90) — brend va alifbo, boshqa fayl bilan birlashsa 270 bo'ladi.
- Papka `README.md` lari (15–40) — indeks, mazmun emas.

## 5. DECISION_WHY → `docs/decisions/` (69 nomzod → 8 fayl)
Har soha uchun BITTA qaror jurnali, ichida har qaror alohida bo'lim (shablon
`0000-template.md`): `0003-payroll` (11), `0004-logistics-vehicles` (12),
`0005-ai-assistant` (10), `0006-workshop-orders` (8), `0007-customer-channels`
(bot/Kabinet/SMS, 9), `0008-leads-notifications` (6), `0009-money-attendance` (4),
`0010-auth-ui-platform` (9). Biror fayl 350 dan oshsa — ikkiga bo'linadi.
Soha fayllarida qoida qoladi va «nega» uchun ADR bo'limiga bitta havola.

## 6. `docs/legacy/` ga
- `payroll-monthly-advance.md` (A-S6: `monthly` reja qoidalari) — **inson qarori kerak, 8-bo'lim**.
- G hisobotidagi K12 (qisman), K14.
- O'chiriladigan matn yo'q: STALE bandlarning ko'pi kod bo'yicha QAYTA YOZILADI.

## 7. `AGENTS.md` diff (Hujjatlar bo'limi)
```diff
-| `conventions.md` | Brend, belgi, til va alifbo, … |
-| `ai-assistant.md` | `modules/ai-assistant`, … |
-  … (20 qator)
+| `ui/` | Brend, til/alifbo, umumiy UI qismlari (`InfoCallout`, `DetailPage`, `EmptyState`) |
+| `ai-assistant/` | AI yordamchi: provayder, sarf, tahlil, tool'lar, amallar — avval `README.md` |
+| `permissions-and-rules.md` | Sozlanadigan amal huquqlari, menejer huquqlari, ichki qoidalar |
+| `workshop/` | Yorliq, topshirish, joylar, ombor, muddatlar, ishga tayyorlik |
+| `orders/` | Tur, shoshilinch, muddat, ro'yxat, chiqib ketgan buyum, yo'qotish |
+| `logistics/` | Kelishilgan vaqt, reys, safar, taqsimlash, mijoz nuqtasi |
+| `vehicles/` | Tracker, dvigatel, mashina–haydovchi, hududlar, mashina sahifasi |
+| `notifications/` | Jurnal, outbox, mavzular, xabar matni, mijoz yo'li |
+| `money/` | Kassa modeli (YAGONA), kassalar, kunlik yopish, rahbar hisobi |
+| `payroll/` | Ish haqi, xodim hisobi, rag'bat, muhrlash, to'lov kuni, qayta yuvish |
+| `attendance/` | Davomat qoidalari, qurilma, ekranlar |
+| `customer-bot/`, `customer-cabinet/` | Mijoz boti (+AI); Kabinet, oila, e'lonlar |
+| `sms/`, `eskiz-sms-rules.md` | SMS, Kabinet kodi, aksiya SMS; Eskiz shartnomasi |
+| `leads/` | Murojaatlar, odamlar va bosqich, natijalar, reklama, Instagram |
+| `auth.md`, `platform.md`, `harness.md` | Yuz/sessiya; super admin; agent sozlamasi |
-| `mobile.md` | Mobil ↔ web … |
+(mobil — `mobile/AGENTS.md`)
```
`.claude/rules/*.md` dagi havolalar ham yangi yo'llarga (`money/cash-model.md`,
`payroll/README.md`, `ai-assistant/README.md`).

## 8. Inson qarori kerak — hujjat kelishilgan qarorni aytadi, kod boshqacha
Kod — joriy xatti-harakat manbai, lekin bu yerda KOD xato bo'lishi mumkin.
Standart: hujjat kodga moslanadi; «kod xato» desangiz — alohida tuzatish ishi.
- **D-S1** `ITEM_LABEL_REISSUE` default: hujjat «rahbar + menejer», kod «faqat rahbar».
- **D-S4** Shoshilinchga olishni kassirga berish: hujjat «mumkin», kodda kassir yo'q.
- **G-S9** Davomat huquqi: hujjat «qat'iy rollar», kod `@ManagerGate(MANAGER_ATTENDANCE)`.
- **A-S4** Rag'bat hisoblash usuli: hujjat «sozlanadi», kod doim `FLAT`.
- **A-S6** `monthly` reja (avans, «faqat oklad»): legacy'ga chiqarilsinmi yoki hali mijozlarda bormi?
- **E-S10, E-S14** «VAQTINCHA — OLIB TASHLANSIN» kod SMS zaxirasi hamon yoqiq — Eskiz kirish shabloni tasdiqlandimi?
- **B-S2, B-S3** `betterMode` hali ekranda, `DriverFlowBar` o'lik kod — kodni o'chirish kerakmi?
- **H-S2** `mobile/metro.config.js:28` dagi `useRealtimeStream.ts` (fayl `.tsx`) — mobil koddagi xato.

## 9. Kiruvchi havolalar (Phase 3 da yangilanadi)
38 fayl `docs/agents/…` ga ishora qiladi (kod izohlari, spec izohlari, rules, ADR).
Har biri o'zi aytgan BO'LIMNING yangi fayliga: `kassa-model.md` (16) →
`money/cash-model.md`; `payroll.md` (8) → bo'lim bo'yicha `payroll/<fayl>.md`;
`ai-assistant.md` (4), `money.md` (4) → mos fayl; qolganlari 1–2 tadan.
`eskiz-sms-rules.md` (6) o'zgarmaydi. Spec matni o'zgarmaydi — faqat izohlar.

## 10. Guard o'zgarishlari (`backend/src/agent-docs.spec.ts`)
- `docs/agents/**` dagi har fayl ≤ 350 qator va header'li (`Applies to:` …).
- Har fayl `AGENTS.md` yoki o'z papkasining `README.md` ida bor (rekursiv yetim tekshiruvi).
- Repodagi HAR `docs/agents/…md` havolasi mavjud fayl (kod izohlari ham).
- `scripts/docs-refs.mjs` baseline: tuzatilgan eski nomlar ro'yxatdan chiqadi.

## 11. Phase 3 tekshiruvlari (topshirishdan oldin)
1. **Qamrov:** `traceability.md` — har audit birligi (hisobot ID) → yangi fayl /
   ADR bo'limi / legacy / tasdiqlangan o'chirish; skript har ID bir marta uchrashini tekshiradi.
2. **Yo'l va simvol:** `node scripts/docs-refs.mjs` yashil, yangi fayllar
   header'idagi har glob va spec mavjud.
2b. **Tarjimada yo'qotish yo'q (tillararo):** so'zma-so'z solishtirish endi mumkin
   emas, lekin backtick ichidagi kod nomlari, sonlar va «…» ichidagi UI matnlari
   tarjimada o'zgarmaydi. Skript: har asl birlikdagi shu tokenlar to'plami yangi
   fayl / ADR / legacy'da bor — yoki tasdiqlangan o'chirish ro'yxatida. Yo'q
   tokenlar ro'yxati hisobotga chiqadi.
3. **Testlar:** `cd backend && npx jest src/agent-docs.spec.ts`, backend va frontend
   `npm test` (`customer-sms.spec.ts` — `eskiz-sms-rules.md` ni o'qiydi).
4. Hisobot: har tegilgan fayl qator soni va hal bo'lmagan savollar.

## Tasdiq uchun
- Til va qamrov (1b) — ayniqsa «tegilmaydi» ro'yxati (kod izohlari).
- Shu daraxt va birlashtirishlar (2–5-bo'limlar).
- `approval-list.md` dagi 175 band — standart: hisobot taklifi; istisnolarni ID bilan yozing.
- 8-bo'limdagi savollar — har biriga «hujjat kodga moslansin» yoki «kod xato».
