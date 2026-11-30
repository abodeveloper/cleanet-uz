# AI yordamchi — bilim bazasi, tahlil, sahifa lug'ati

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## AI yordamchi bilim bazasi ↔ kod sinxronligi

`backend/src/modules/ai-assistant` — xodimga tizimni tushuntiruvchi ichki AI yordamchi.
Bilim bazasi kod bilan sinxron bo'lishi SHART. Ikki qatlam:

1. **Faktlar — koddan AVTOMATIK.** `knowledge/system-facts.ts` `common/enums` dan
   (`Object.values`) status/rol/to'lov/chiqim/birlik/rewash/cancel kodlarini chiqaradi
   va har so'rovga qo'shadi. **Bu blokni qo'lda yozma / hardcode qilma.** Yangi
   kategoriya enum bo'lsa — `SYSTEM_FACT_GROUPS` ga `Object.values(...)` bilan qo'sh.

2. **Tushuntirishlar — QO'LDA** (`knowledge/index.ts` → `KNOWLEDGE_SECTIONS`).
   Kodda bu o'zbekcha matn yo'q, shuning uchun avtomatik generatsiya qilinmaydi.

**Majburiy qoida:** quyidagilarni o'zgartirsang, `knowledge/index.ts` dagi tegishli
bo'limni ham yangila:
- `OrderLifecycleStatus`, `UserRole`, `OrderFulfillmentMode`, `OrderType`,
  `ExpenseStatus`, `ExpensePaidBy`, `PaymentMethod` — yangi kodni tushuntir
- `frontend/src/App.tsx` yangi marshrut — `menus-pages` bo'limiga qo'sh

**Guard:** `knowledge/knowledge-sync.spec.ts` yuqoridagilar tushuntirilmasa testni
QIZIL qiladi. Test aynan qaysi kod/marshrut yetishmayotganini ko'rsatadi.
Tez tekshirish: `npm run test:knowledge`.

**Retrieval:** semantik (Gemini embedding) + leksik gibrid. Model default
`gemini-3.6-flash`; sifat uchun flash > flash-lite.

**Provayder — Gemini / Claude / DeepInfra, super admin tanlaydi**
(`platform_settings.llm_provider`, «Platforma → AI yordamchi»; korxona
o‘z kaliti ham shu uchlikdan). Yordamchi kodi provayderni BILMAYDI: matn
va JSON faqat `LlmClient` (`ai-assistant/llm/`) orqali, sozlama
`PlatformSettingsService.getLlmConfig()` yoki korxona BYOK dan (bitta
so'rovda reja, amal va javob bir provayderda). DeepInfra —
OpenAI-compatible (`DeepInfraClient`); model nomi erkin matn
(`deepseek-ai/DeepSeek-V4-Flash`, `Qwen/…`) — Qwen ga o‘tish kod
o‘zgartirmaydi. **AI ISHLARI — suhbat, qidiruv, ovoz; har biri o'z provayderi bilan**
(`llm/ai-tasks.ts`, foydalanuvchi bilan kelishilgan 2026-11-13; Dify
«Default Models», Open WebUI Audio/Documents naqshi). Hamma provayder hamma
ishni qila olmaydi: Claude'da embedding ham, audio ham yo'q; DeepInfra
Whisper faqat mp3/wav oladi (brauzer webm yozadi) — ovozda hozircha faqat
Gemini. Ilgari «qidiruv va ovoz — doim Gemini kaliti» kodda yashirin qoida
edi. Endi `LlmConfig.embed` / `speech` (`AiEngine | null`): platformada
`platform_settings.ai_embed_provider|model`, `ai_speech_provider|model`
(«Sozlamalar → AI» dagi «AI ishlari» kartasi, `PlatformAiTasksCard`;
ish qila olmaydigan provayder serverda rad etiladi — `checkedChoice`),
o'z kalitli korxonada — uning O'Z kalitlaridan (`ownEngine`: suhbat
provayderi qila olsa o'sha, keyin Gemini, DeepInfra). Kalit yo'q — ish
O'CHIQ (qidiruv so'z bo'yicha, ovoz ishlamaydi), boshqa kalitga JIM
o'tilmaydi. Qidiruv — `EmbeddingClient` (Gemini yoki DeepInfra
OpenAI-mos `/v1/openai/embeddings`; indeks MODEL bo'yicha keshlanadi —
turli modellar vektori mos kelmaydi), ovoz — `GeminiClient.transcribeAudio`
`llm.speech` bilan. DeepInfra qidiruvi jonli sinalmagan (lokal kalit yo'q) —
hujjat bo'yicha yozilgan. JSON sxemasi bitta (Gemini `OBJECT/STRING` uslubi),
Claude/DeepInfra uchun `toJsonSchema` o'giradi. Tanlangan provayder kaliti
yo'q bo'lsa boshqasiga JIM o'tilmaydi — «sozlanmagan». Natijada `usage`
(token) qaytadi — limit va narx hisobi shundan. Kalitlar bazada SHIFRLANGAN
(`common/utils/secret-box.util.ts`, sir `AI_KEYS_SECRET` yoki `JWT_SECRET`;
eski ochiq qiymat o'qilaveradi, keyingi saqlashda shifrlanadi) — sir
almashsa kalitlarni qayta kiritish kerak.

**Sarf va chegaralar** (`llm/ai-usage.service.ts`, qoida sof —
`llm/ai-usage-rules.ts`). Bir savol = BARCHA chaqiruvlar (reja,
chuqurlashtirish, amal, javob) — `withLlmMeter` (AsyncLocalStorage),
`LlmClient` har chaqiruvdan keyin o'zi yozadi; yangi chaqiruv yo'lini
`LlmClient` dan o'tkaz, aks holda sarf yashirinadi. Sanoq
`ai_usage_days` da (xodim × Toshkent kuni, atomar upsert) — jurnal
(`ai_assistant_logs`) bir haftada tozalanadi, oylik $ esa butun oyni
ko'radi. O'lchov — SAVOL, $ — sug'urta; tekshiruv faqat modelga boradigan
savolda (kesh bepul), super admin chegaralanmaydi, javob 429 + `code: AI_LIMIT`.
**Chegaralar UCH qavat** (foydalanuvchi bilan kelishilgan, 2026-11-12;
ilgari hammaga bir xil 30/100 edi — rahbarga kam, haydovchiga ma'nosiz, 4
faol xodim rahbarni to'sardi): 1) platforma (super admin) — bir kishiga
kunlik maksimum HAMMAGA, rahbarga ham (`ai_daily_user_limit`; narxi noma'lum
modelda faqat shu qoladi; O'Z KALITIDA bu ham, korxonaga alohidasi ham
ISHLAMAYDI — `personCeilingFor`, 2026-11-13 kelishilgan: pulni korxona
to'laydi, savolni rahbar lavozim bo'yicha o'zi cheklaydi), oylik $
(`ai_monthly_company_usd`, korxonaga alohida `companies.ai_monthly_usd`);
2) oylik $ tugasa faqat XODIMLAR to'xtaydi, rahbar ishlayveradi; 3) rol
bo'yicha kunlik chegara — rahbar sozlaydi (`companies.ai_role_limits`,
«Sozlamalar → AI yordamchi», `GET|PUT /company-ai/limits`; default menejer
30, operator/kassir 15, sex va haydovchi 5; 0 — shu rolga AI yo'q; platforma
maksimumidan oshmaydi). 0 platforma raqamlarida — cheklanmagan. Rahbar
sarfni ko'radi (`GET /ai/assistant/usage/company`, ulush va savollar — $
emas), 80% va 100% da xabar (`ai_budget_warning` / `ai_budget_exhausted`,
mavzu `subscription`, oyiga bir marta). Haftalik xulosa ham yoziladi
(`recordSystem`, `questions = 0`, `user_id` = `AI_SYSTEM_USER_ID`) —
savol emas, lekin pul; hisob tugagan oyda xulosa model chaqirmaydi
(`budgetExhausted`). Ovoz (Gemini STT) va yiqilgan javobning reja
chaqiruvlari ham — `recordSide` (`questions = 0`): savol emas, pul.
Qidiruv (embedding) ham — API token qaytarmaydi, taxmin (`estimateEmbedTokens`,
3 belgi ≈ 1 token), hisoblagichda ALOHIDA (`embedTokens`) va
`gemini-embedding-001` narxi (Gemini oilasi) bilan; bilim bazasining umumiy
indeksi (`meter: false`) platformaniki — korxonaga yozilmaydi. **Kim to'laydi —
kalit kimniki bo'lsa:** Cleanet kalitida sarf korxona oylik hisobiga
yoziladi (chegara), o'z kalitida korxona provayderga o'zi to'laydi (hisob
faqat ko'rsatadi). Sarf KALIT MANBASI bo'yicha alohida qatorda
(`ai_usage_days.key_source`, migratsiya `1793280000000`; hamma ishga —
`record*` `keySource` oladi, `LlmConfig.keySource` dan): oylik $, 80/100%
xabar, rahbar ulushi va super admin «AI nazorat» faqat `platform` ni
sanaydi. Ilgari bitta qator edi — o'z kalitidan Cleanet kalitiga qaytgan
korxonada o'z kalitidagi sarf ham Cleanet hisobini to'ldirib xodimlarni
to'xtatardi. **O'z kaliti provayderda yiqilsa** (`LlmProviderError.reason`:
`auth` / `quota` / `model` / `other` — matndan EMAS, turdan) xodimga
umumiy «rahbaringizga ayting», rahbarga aniq sabab (`ownKeyFailure`, javob
`code: AI_OWN_KEY_FAILED`) va bildirishnoma `ai_own_key_failed` (sabab
bo'yicha kuniga bir marta, `other` da yo'q; haftalik xulosa yiqilsa ham).
Kalitni saqlashdan oldin «Kalitni sinab ko'rish» (`POST
/company-ai/settings/test` — formadagi kalit, hech qaysi hisobga
yozilmaydi). Kalit/provayder/model o'zgarishi nazorat jurnalida
(`note: 'ai_key_settings'`, kalitning o'zi ham, oxirgi 4 belgisi ham
yozilmaydi). Qidiruv tanaffusi (embedding xato bersa 1 daqiqa) — KALIT
bo'yicha (`knowledge-retriever` → `keyOfEngine`): ilgari bitta korxonaning
yaroqsiz kaliti hammaning qidiruvini o'chirardi. Korxona sahifasi
(«Sozlamalar → AI yordamchi») — BITTA forma, pastda `UnsavedChangesBar`
(lavozim chegaralari ham, kalit ham). Ovoz ham SAVOL bilan bir kalitdan (`resolveLlmConfig` →
`geminiKey`): o'z kalitli korxonada Gemini kaliti bo'lmasa ovoz o'chiq —
Cleanet kalitiga jim o'tilmaydi (ilgari o'tilardi va chegarasiz ketardi). «Xodimlar korxona bo'yicha kunlik jami» chegarasi
2026-11-13 da OLIB TASHLANGAN (migratsiya `1793250000000`): pulni oylik $,
bitta odamni kunlik maksimum ushlaydi — uchinchi raqam faqat chalkashtirardi.
Platforma sozlamasi («Sozlamalar → AI», `PlatformAiTab`) — BITTA forma,
pastda `UnsavedChangesBar`: Kalitlar (har provayder o'z ramkasida, nima
qila olishi va kalit qayerdan olinishi) → AI ishlari (har ish o'z ramkasida:
yorliqli provayder, model va NARX bir qatorda, ostida nima bo'lishi izohi) →
Chegaralar (ikki raqam, har biri NEGA kerakligi bilan) → Jurnal. Izohni olib
tashlama — foydalanuvchi «yaxshi tushuntirgan joylarni ham olib tashlabsan»
deb rad etgan; izoh o'z maydoni ostida, uzun umumiy matn emas.
Faqat O'ZGARGAN maydon yuboriladi — provayder almashganda server narxni
ko'chiradi, eski narx uni bosib qo'ymasin.
**Provayder KESHI alohida narxda** (`LlmUsage.cachedInputTokens` /
`cacheWriteTokens`, `estimateCostUsd`): takrorlanadigan matn (yo'riqnoma,
qoidalar) keshdan o'qilsa arzon. Claude — rasmiy nisbat (o'qish 0,1×, 5
daqiqalik yozish 1,25×, `withClaudeCache`); Gemini (`cachedContentTokenCount`)
va DeepInfra (`prompt_tokens_details.cached_tokens`) — super admin kiritgan
«Keshdan o'qish narxi» (`ai_price_cached_input_per_m`, faqat suhbat), bo'sh
bo'lsa oddiy kirish narxida (sarf kam ko'rinmaydi). Bu bizning 15 daqiqalik
JAVOB keshi emas — u modelga bormaydi va bepul. Rahbar
rol chegarasini o'zgartirsa — nazorat jurnali (`note: 'ai_role_limits'`).
**Xodim o'z chegarasini KO'RADI** (`AiUsageService.quota` — tekshiruv ham,
ekran ham SHU bitta hisobdan; `GET /ai/assistant/usage/me`). Chatda
oxiriga yaqin (oxirgi 20% yoki 3 ta) — «Bugun yana N ta savol qoldi»,
tugaganda — sababi yozish maydoni ustida va yuborish, ↻, tahrir o'chiq.
`AI_LIMIT` javobida `reason`, `limit`, `used`, `scope`, `isOwner`
(`personDailyScope`: `role` — rahbar qo'ygan, «rahbaringizga ayting»;
`platform` — tarif, xodimga «ertaga», rahbarga «Cleanet bilan
bog'laning»); matn ekranda to'rt tilda (`assistant.limit.*`,
`limitMessageKey`). Oqim xatosi ham bu maydonlarni o'tkazadi.
**«To'xtatish» serverda ham to'xtatadi** (`ask/stream` → `res.on('close')`
→ `runToolLoop` `signal`): keyingi model qadami ochilmaydi va savol
SANALMAYDI (`recordSide`, pul — oylik hisobga). Ilgari javob oxirigacha
tayyorlanib, savol ham sanalardi.
**Korxonaga ALOHIDA** (`CompanyAiCard`, bitta `OverrideRow` naqshi): oylik
summa (`companies.ai_monthly_usd`) va bir kishiga kunlik maksimum
(`companies.ai_daily_user_limit`, `CompanyAiControl.dailyUser` →
`AiUsageService.dailyUserFor`); bo'sh — platformaniki, 0 — cheklanmagan.
Yangi korxona AI holati — `platform_settings.ai_enabled_for_new` (standart
yoqiq; mavjud korxonalarga tegmaydi, `CompaniesService.create`).
**AI o'chirgichi** — `companies.ai_enabled`, faqat
super admin (korxona sahifasi → Obuna, `CompanyAiCard`; keyinroq AI alohida
pullik bo'lishi uchun): o'chiq bo'lsa `resolveLlmConfig` `AI_DISABLED`
(403) beradi — o'z kalitidan ham ustun; chat va ovoz rad etiladi, tugma
(`useAiEnabled`, faqat aniq `false`), «AI'dan so'rash» va sahifa yordami
yashirinadi, haftalik xulosa shablon bilan; «Tahlil» va ertalabki xabar
(modelsiz) ishlayveradi. Narx: Claude — rasmiy jadval (`llm-pricing.ts`),
Gemini — ATAYLAB qotirilmagan (manbalar zid), super admin kiritadi; narxsiz
modelda oylik $ ishlamaydi va UI buni aytadi. **Narx ISHGA bog'langan** (`priceFor(task, model, prices)`):
`ai_price_*_per_m` — SUHBAT provayderi modellari (bo'sh — Claude/DeepInfra
rasmiy jadvali), `ai_embed_price_input_per_m` — qidiruv modeli,
`ai_speech_price_*_per_m` — ovoz modeli. Qidiruv/ovoz narxi bo'sh va model
suhbat bilan bir provayderda bo'lsa — suhbat narxi (taxmin), aks holda
narxsiz. Boshqa ishning narxi hech qachon olinmaydi — ilgari bitta narx
hamma modelga qo'llanib, Claude asosiy bo'lganda ovoz Claude narxi bilan
hisoblanardi. Provayder almashsa suhbat narxi yangi modelga O'TMAYDI
(`pricesAfterProviderChange`): Gemini'dan ketilsa va ovoz hamon Gemini'da
bo'lsa — ovoz narxiga ko'chadi. «AI nazorat» qayta hisobi
faqat narxsiz (0 $) qatorda, asosiy model narxi bilan taxmin. UI:
sozlama — «Sozlamalar → AI» (ulanish + chegaralar bir tabda); natija —
alohida menyu «AI nazorat» (`/platform/ai`, `PlatformAiPage`,
`GET /ai/assistant/usage?month=`). Guard: `llm/ai-usage-rules.spec.ts`.

**Kunlik ko'rsatkichlar — `business_day_stats`** (`analytics/business-stats.service.ts`,
davr xulosasi sof — `business-stats-rules.ts`). Korxona × Toshkent kuni:
tushum, chiqim, ochilgan/bekor/qaytgan mijoz buyurtmalari, yopilgan va
o'rtacha chek, vaqtida topshirish, bajarilish vaqti, yuvilgan buyum va m²,
qayta yuvish, yangi mijoz. Raqamlar «Hisobotlar» bilan BIR XIL qoidada
(kun ifodasi `+ interval '5 hours'`, tushum `COALESCE(confirmed_at,
created_at)`) — yangi ko'rsatkich qo'shsang hisobotdagi ta'rifni ol.
Har kecha 01:00 oxirgi 2 kun qayta, yetishmagan kun birinchi o'qishda
(≤ 400 kun), bugun jonli (saqlanmaydi). Nisbat — davr YIG'INDISIDAN, kichik
namunada `null`. Filial qo'shilsa `branch_id` va unikal kalitga qo'shiladi.

**Topilmalar — HOLAT emas, hayot sikli** (`business_findings`,
`health/business-findings.service.ts`, qoida `business-findings-rules.ts`).
Tekshiruv bo'yicha korxonada BITTA ochiq qator (qisman unikal indeks):
har tahlilda yangilanadi, yo'qolsa `resolved`; yiqilgan tekshiruv va
tahlil qamramagan soha yopmaydi. Tahlil RAHBAR doirasida bir marta
(soatlik cron + o'qishda 10 daqiqadan eski bo'lsa), menejerga o'qishda pul
sohasi olib tashlanadi. «Ko'rdim» (`acknowledged_*`) — ertalabki xabarda
takrorlanmaydi (`needsAttention`), daraja OSHSA belgi yechiladi.
Ertalabki xabar endi shu jadvaldan (`BusinessHealthNotifier.sendFor`).
API: `GET /ai/insights/findings?status=`, `PATCH /ai/insights/findings/:id/ack`,
`GET /ai/insights/kpi?from&to` (oldingi teng davr bilan; menejerga tushum
va chiqim `null`, 0 emas). Guard: `health/business-findings-rules.spec.ts`.

**Tahlil chegaralari — korxona sozlamasi** (`companies.health_rules`,
`common/settings/health-rules.ts`). Faqat rahbar tushunadigan 10 ta:
kechikish, qayta yuvish, bekor qilish, savdo va tushum pasayishi, eski
qarz ulushi, ish haqi ulushi o'sishi (PUNKT), chiqim o'sishi, sof natija
pasayishi, haydovchi kechikishi — oynada sohalar bo'yicha guruhlangan
(`HEALTH_RULE_GROUPS`; «Pul» guruhi menejerga ko'rinmaydi). Har birida `warn` / `crit` (`crit ≥ warn`, 1–100). Defaultlar
= ilgari qotirilgan raqamlar. Qolgan raqamlar (minimal namuna, soatlar)
ATAYLAB kodda: ular tahlil ishonchliligi, biznes qarori emas. Judge
funksiyalari chegarani parametr oladi (default bilan), servis korxonanikini
bir marta o'qiydi. `GET /ai/insights/rules`, `PUT` — faqat rahbar; saqlangach
topilmalar darhol qayta hisoblanadi. Settings sahifasiga QO'SHILMAGAN —
«Tahlil» sahifasidagi oyna (mashina «Qoidalar»i naqshi).

**«Tahlil» sahifasi — `/insights`** (`InsightsPage`, rahbar va menejer,
menyuda «Bosh sahifa» ostida; `NavFlags.insights` — faqat web uzatadi,
mobil ekrani hali yo'q). Tartib RAHBAR SAVOLLARI bo'yicha (birinchi
variant — xulosa, 10 ta bir xil karta, matnli prognoz, muammolar eng
pastda — «UX yaxshi emas» deb qayta qurilgan): 1) `InsightsProblemsPanel`
— xulosa jumlasi va ostida muammolar, har biri o'z sahifasi tugmasi bilan
(nomi MENYUDAN, `getAssistantNavPages`; isbot, «AI'dan so'rash» — chat shu
muammo nomi bilan, «Ko'rdim» qator ochilganda; «Hal bo'lganlar» — shu
kartaning ikkinchi ko'rinishi); 2) 4 asosiy `MetricCard` (tushum yoki
menejerda yangi buyurtmalar, yopilgan, vaqtida, qayta yuvish) — farq
`ChangePill` (o'q = yo'nalish, RANG = yaxshi/yomon; foizda PUNKT —
`metricChange`) va kunlik `Sparkline`; 3) `InsightsTrendCard` — shu
davr, o'tgan davr (punktir) va keyingi 7 kun prognozi oralig'i (soya)
BITTA grafikda, ostida 7/30 kun raqami; bugun (tugamagan kun) haqiqat
chizig'iga kirmaydi — prognoz bugundan (`trendPoints`); 4) qolganlari
ixcham ro'yxat. KPI javobida `days` va `previous.days`, prognozda
`daily` (kunlik 80% oraliq, `forecast().day`). Alohida prognoz kartasi
yo'q. Bosh sahifadagi blok (`InsightsSummaryCard`,
rahbar va menejer dashboard'i) faqat muammo bo'lsa chiziladi va panelning
QISQA nusxasi (bir xil ranglar va tugma nomi — `insight-findings.ts`):
eng muhim 3 ta, butun qator havola (telefonda tugma sig'maydi).
**Muammo qatori VAZMIN (ikki marta rad etilgan):** rang FAQAT sarlavha
oldidagi nuqtada; meta («Jiddiy · 2 kundan beri · Pul») kulrang matn,
sahifa tugmasi neytral `outline`. Chetdagi rangli chiziq, nishon, rangli
meta va yashil havola — «bachkana»; ochilganda qatorni bo'yash kartani
sahifa foniga qo'shib yuborardi — tafsilot qator ICHIDAGI panelda. Sof qatlam
`modules/insights` (web va mobil ulashadi). Topilma matni (sarlavha,
dalillar) server o'zbekcha yozadi — boshqa tilda ham o'zbekcha ko'rinadi;
tarjima kerak bo'lsa `notif.fmt.healthFinding` naqshi bilan kod yuborish
kerak. Guard: `modules/insights/insights-verdict.spec.ts`.

**G'ayrioddiy kun — statistik qoida** (`analytics/anomaly-rules.ts`). Kecha
haftaning O'SHA kuni bilan solishtiriladi (oxirgi 8 hafta, kamida 6):
mediana + MAD, robust |z| ≥ 3.5 (≥ 5 — jiddiy); MAD 0 bo'lsa nisbiy farq
≥ 50%. Faqat YOMON tomon: buyurtma/tushum/yuvilgan — kamayish, bekor
qilish/qayta yuvish — oshish. Kichik sonlar (mediana < 3) hukm qilinmaydi.
Natija oddiy topilma (`anomaly_<metric>`) bo'lib `business_findings` ga
tushadi va ertasi kuni o'zi yopiladi; ko'rsatkichlar olinmasa — «yiqilgan
tekshiruv», ochiq topilma yopilmaydi. Yangi metrika qo'shsang
`notif.fmt.healthFinding.anomaly_<metric>` ni to'rt tilda yoz (guard).

**Prognoz** (`analytics/forecast-rules.ts`, servis `business-forecast.service.ts`,
`GET /ai/insights/forecast`). Holt-Winters: additiv, haftalik mavsum (7),
so'ndirilgan trend (φ 0.9 — 30 kunga chiziq cho'zilmasin), α/γ kichik
to'rdan bir qadamli xato bo'yicha tanlanadi. Bitta raqam emas — 80%
ORALIQ (σ·√H) va yonida o'tgan shuncha kunning haqiqati. Tarix
(korxonaning birinchi faol kunidan) 56 kundan kam yoki hammasi nol —
prognoz YO'Q va ekran sababini aytadi. Buyurtmalar — rahbar va menejer,
tushum — faqat rahbar. UI: «Tahlil» dagi `InsightsTrendCard`.

**Chat tool'lari — `kpi_trend`, `forecast`, `anomalies`** (rahbar va
menejer; matn sof — `analytics/insight-texts.ts`). Manba «Tahlil» bilan
BIR XIL (`business_day_stats`), ya'ni chat va sahifa bir xil raqam aytadi.
Pul (tushum, chiqim, tushum anomaliyasi) — `seesMoney` = `HEALTH_AREAS_BY_ROLE`
dagi `money`, menejerga BERILMAYDI. Noma'lum qiymat «ma'lumot kam», prognoz
yo'q bo'lsa «taxmin raqam aytmang» — model bo'shliqni to'ldirmasin.
`business_health` va uchala tool havolasi — `/insights`. Zaxira reja
(model yiqilganda) kalit so'zlari: prognoz, g'ayrioddiy, trend.

**Haftalik xulosa** (`health/business-weekly-brief.service.ts`, qoidalar sof —
`analytics/weekly-brief-rules.ts`, tur/mavzu `business_health_weekly` /
`business_health`). Har DUSHANBA korxona `day_reminder_hour` dan keyingi 3
soatda, kuniga BIR marta (`healthWeekly:<korxona>:<sana>`), rahbar va
menejerga — har biriga o'z rolining sohalari (menejerda tushum yo'q).
O'tgan TO'LIQ hafta (dushanba–yakshanba) oldingi hafta bilan; butunlay bo'sh
haftada yuborilmaydi. Raqamlar kodda (ko'rsatkichlar, ochiq topilmalar,
prognoz), LLM faqat izohlaydi: javobdagi HAR raqam ma'lumotda bo'lishi shart
(`numbersGrounded`; ≤ 7 butun son — matn tuzilishi), aks holda va AI
sozlanmagan bo'lsa — LLM'siz shablon (`fallbackBrief`). Ilovada matn kod
bilan to'rt tilda (`newOrders`, `ordersChange`, `problems` — `orders` emas:
u «#12, #15» ma'nosida band), LLM matni Telegram/push uchun. Bosilganda
«Tahlil». Savol chegarasiga kirmaydi. Guard: `weekly-brief-rules.spec.ts`,
bildirishnoma guardlari.

## AI yordamchi — biznes TAHLILI (muammoni qoida topadi, model emas)

«Qayerda kamchilik bor?» kabi savolga AI ilgari raqamsiz javob berardi:
reja modeli «nechta/qancha» so'zini topmay ma'lumot so'ramas, mavjud
tool'lar esa faqat jamlanma edi. Endi `business_health` tool'i
(`ai-assistant/health/`): 19 ta tekshiruv (sex tiqilishi, kechikkan va'da,
qayta yuvish xodim kesimida, past baho, bekor qilish, savdo/tushum trendi,
kassa kamomadi, xodim qo'lidagi pul, qarz, javobsiz pul navbatlari,
yo'qotish ishlari, javobsiz bot so'rovlari) — har biri o'tgan 30 kun
bilan SOLISHTIRILADI.
**Pul — MAOSH RITMIDA** (`health/money-health-rules.ts`, sof): to'lov
kunida berilmagan maosh (`payroll_overdue` — «Maosh berish»dagi
«kechikkan» bilan AYNAN bir manba, `getPayday`), ish haqining tushumdagi
ulushi o'sishi (`labor_share`, sababi bilan), chiqim tushumdan tez o'sishi
(`expense_growth`, eng ko'p o'sgan turlari), sof natija pasayishi yoki
zarar (`net_result`, ENG KATTA sababi — tushum/ish haqi/chiqim). Davr
qotirilgan 30 kun EMAS — `payroll_settings.workPayoutRhythm`: haftalik va
kunlik korxonada oxirgi 4 to'liq maosh haftasi (dushanba–yakshanba) ↔
oldingi 4, oylikda o'tgan oy ↔ oldingi 3 oy o'rtachasi (`moneyWindows`).
Bitta hafta EMAS — ijara/soliq oyda bir to'lanadi. Ish haqi xarajati —
HISOBLANGAN (`getWorkforceValuation` → `earned`), muhrlangan `SALARY`
chiqimi emas (davr yopilganda bir yo'la yoziladi va sakrardi); chiqimdan
`SALARY` chiqariladi (ikki marta sanalmasin). Tushum yo'q davrda hukm yo'q.
Uchala davr tekshiruvi bitta hisobni ulashadi, kun bo'yi keshlanadi.
Guard: `health/money-health-rules.spec.ts`.
**MAVSUM — o'tgan yilning SHU davri bilan** (`analytics/seasonality.ts`,
sof). Gilam yuvish kuchli mavsumiy, qotirilgan «30 ↔ 30 kun» har
kuz–qishda yolg'on «jiddiy pasayish» berardi. Pasayish tekshiruvlari
(`sales_trend`, `revenue_trend`, `net_result` — sababi tushum bo'lsa)
o'tgan yilning o'sha ikki davri (364 kun oldin — hafta kuni mos) bilan
solishtiriladi: hukm MAVSUMDAN TASHQARI qismga (`adjustedPct`); o'tgan
yil ham shuncha tushgan bo'lsa topilma yo'q (`net_result` — `info`).
Tarix bo'lmasa (korxona yangi, `has_year` — o'tgan yilning oldingi davri
boshida yozuv bor) mavsum TAXMIN qilinmaydi: pasayish aytiladi, lekin
«jiddiy» EMAS va «mavsumiy bo'lishi mumkin» deb yoziladi. Zarar —
mavsumdan qat'i nazar jiddiy. O'tgan yil raqamlari xom jadvallardan
(`business_day_stats` 400 kungacha to'ldiriladi, bu yerga ~425 kerak),
ta'rif o'sha. Guard: `analytics/seasonality.spec.ts`.
**Xodimlar va transport — `staff` sohasi** (`health/staff-health-rules.ts`,
sof; rahbar VA menejer). HUKM emas, SIGNAL — matn faktni aytib «aniqlang»
deydi, kichik namunada gapirmaydi:
- `attendance` — «Oy bo'yicha» bilan BIR manba (`AttendanceService.timesheet`);
  kelmagan kun o'sha kuni buyurtma jurnalida amali bo'lsa sanalmaydi
  (belgilamasdan ishlagan). Jamoaning yarmidan ko'pi «kelmagan» chiqsa —
  odamlar EMAS, «Davomat yuritilmayapti» (birma-bir ayblash yolg'on edi —
  lokal sinovda 15 kishi chiqqan). Davomat o'chiq korxonada — jim;
- `productivity` — yuvuvchi/qadoqlovchining kunlik ishi (faqat ish qayd
  etilgan kunlar) o'z LAVOZIMI medianasining yarmidan kam; lavozimda ≥ 3
  kishi va ≥ 5 ish kuni;
- `driver_punctuality` — kelishilgan vaqtga (soati bor reja) 1 soatdan
  ko'p kechikish ulushi ≥ 30%: olib ketishda `pickup_in_van_at`,
  yetkazishda `delivered_at`; ≥ 5 tashrif;
- `vehicle_violations` — `vehicle_events` yig'indisi: tezlik ≥ 3, ish
  vaqtidan tashqari ≥ 2, tracker uzilishi ≥ 1.
Frontend tugma nomi bayroqli bandlarni ham topadi («Davomat», «Mashinalar»).
Guard: `health/staff-health-rules.spec.ts`.
**Mijozlar va xizmatlar** (`health/customer-health-rules.ts`, sof):
- `lapsed_customers` — mijozning O'Z RITMI: 3+ yakunlangan buyurtma,
  oraliqlar medianasi (kamida 30 kun), undan 1,5 baravar ko'p kelmagan
  (1,5 yildan uzog'i — allaqachon yo'qotilgan, kirmaydi). Qotirilgan
  «60 kun» EMAS: gilamni yilda 1–2 marta yuvadigan mijoz «yo'qolgan»
  chiqardi. Chatdagi `lapsed_customers` ham SHU qoida va SHU so'rov
  (`customer-history.query.ts`). 1–2 mijoz — `info`;
- `service_trends` — xizmat bo'yicha buyumlar 30 ↔ 30 kun, o'tgan yil
  bilan (mavsum: ko'rpa qishda kamayadi); oldingi davrda ≥ 8 buyum.
Guard: `health/customer-health-rules.spec.ts`.
- SQL — `business-health.service.ts`, HUKM (chegaralar) — sof
  `business-health-rules.ts`. Model faqat tushuntiradi va tartiblaydi;
  promptda «ro'yxatda yo'q muammo/raqam/ismni o'ylab topma» qoidasi.
- Tahlil savoli `ANALYSIS_QUESTION` bilan tanilsa tool MAJBURAN qo'shiladi
  (reja modeli «kerak emas» desa ham). Oddiy qo'llanma savoli («to'lovda
  muammo bo'lsa…») tahlilni ishga tushirmaydi.
- Kichik namunada foiz hukm qilinmaydi (1 tadan 1 tasi «100%» emas).
- Muammosiz sohalar va yiqilgan tekshiruvlar ham aytiladi — aks holda
  model bo'shliqni o'zi to'ldiradi.
- Pul sohasi faqat rahbarga (`HEALTH_AREAS_BY_ROLE`); havolalar rahbar
  MENYUSIDAGI sahifa bo'lishi shart (guard).
**Topilma MATNI — rahbar o'qiydi, dasturchi emas** (foydalanuvchi «tahlil
tushuntirib berolmayapti» deb rad etgan): «12 / 80» emas — «topshirilgan 80
ta buyurtmadan 12 tasi»; «eng eskisi 7 kun 21 soat» emas — «eng uzog'i 7
kundan beri kutmoqda» (`sinceText`, sutkadan oshsa faqat kun); oldingi
davr «undan oldingi 30 kun» (`trend`) — «o'tgan 30 kun» o'zbekchada AYNAN
oxirgi 30 kun; sarlavha dalilga zid emas (haqiqiy muddat, «1 kundan
ortiq» emas); summa nomlangan («Kechish so'ralgan summa»); nol qism
aytilmaydi; foiz vergul bilan (`num`); «mediana» kabi atama yo'q, sana
«26-oktabr, dushanba». Ekranda vaqt — muammo boshlangani emas, tahlil
ANIQLAGANI («Tahlil bugun aniqladi»). DAVR gapning ICHIDA — yolg'iz
«Oxirgi 30 kun» qatori ma'nosiz (foydalanuvchi ko'rsatgan); usul haqidagi
izoh («… bilan bir hisob», «Ish haqi — hisoblangani») dalil emas — kerak
bo'lsa formulaning o'ziga kiritiladi. Bitta odam/narsa bo'lsa ismi va
summasi SARLAVHADA, dalil uni takrorlamaydi. Son o'zi yetmaydi: «8 marta
tezlik oshgan» → chegara, eng yuqori tezlik va KIM haydagani; «60%
kechikkan» → o'rtacha qancha. Zarar — «1 000 000 so'm zarar», «-1 000 000»
emas. Matnlarni namunaviy raqamlar bilan chop etib, o'qib tekshir.
Yangi tekshiruv: judge funksiyasi + testi, SQL metodi, `checks()` ro'yxati.
Guardlar: `health/business-health-rules.spec.ts`,
`tools/assistant-tool-planner.spec.ts` («biznes tahlili savoli»).
**Tool chaqiruvi — MODEL O'ZI (asosiy yo'l, 2026-11-14 kelishilgan).**
Avval alohida JSON reja tool tanlardi: lokal jurnalda 23 savoldan 9 tasida
yiqilib kalit so'z taxminiga tushgan, reja qadamining o'zi ~20 s edi. Endi
provayderning o'z function calling'i (`LlmClient.openToolSession`: Claude
tool use + `finalMessage`, Gemini `functionDeclarations` — thought signature
QISMLARI o'zgarmay qaytadi, model birinchi qadamdan keyin QOTADI; DeepInfra
OpenAI `tools`), sof loop `tools/assistant-tool-loop.ts` (`runToolLoop`:
4 qadam, jami 8 chaqiruv, 40 s dan keyin tool berilmaydi; har chaqiruvga
AYNAN bitta javob, o'sha tartibda). Sxemalar `tools/assistant-tool-schemas.ts`
— faqat executor o'qiydigan parametrlar. Kafolatlar saqlangan: savoldagi
buyurtma/telefon/mashina raqami va tahlil savoli `seedCalls` bilan OLDINDAN
bajariladi; model qiymatlari `sanitizeCall` dan, rol huquqi executor'da
(`executeEach`). Amal savoli (`ACTION_QUESTION`) va tool rejimi yiqilsa
(kalit/kvota xatosidan tashqari) — eski reja yo'li (`answerWithPlan`).
Jurnalda `retrieval_mode` ichida `tools`. Savol vektori 4 s kutiladi
(`QUERY_EMBED_BUDGET_MS`) — ishlamagan qidiruv javobni 15 s ushlab turardi.
Davr — tayyor (`period`) YOKI ixtiyoriy oraliq (`dateFrom`/`dateTo`,
`tools/assistant-period.ts`: kelajak bugun bilan kesiladi, ≤ 400 kun, buzuq
sana — odatiy davr); xulosada xom kod emas, aniq sanali yorliq («oxirgi 30
kun (2026-10-16 — 2026-11-14)»). Promptda bugungi sana; solishtirishni
model shu tool'ni ikki davr bilan chaqirib o'zi hisoblaydi.
Guard: `tools/assistant-tool-loop.spec.ts`, `tools/assistant-period.spec.ts`.
**Ma'lumot savolida birinchi qadamda tool MAJBURIY** (`needsLiveData` —
«qancha», «nechta», «kim», «qachon», «narx», «bormi»…; `requireToolFirst` →
DeepInfra `tool_choice: required`, Gemini `mode: ANY`; Claude'da yo'q —
fikrlash rejimida taqiqlangan). 2026-11-15 DeepInfra (DeepSeek-V4-Flash)
eval'ida model ma'lumot olmay raqam TO'QIGAN: «tushum 2 850 000», «Labo 24 km,
Akmal haydagan» (bunday mashina ham, xodim ham yo'q). Prompt qoidasi
yetmadi. Natija: 83% → 98%. Raqamli buyurtma savolida «kim/qachon/tarix»
bo'lsa `order_timeline` ham oldindan (`ORDER_HISTORY_QUESTION`).
**Javobdagi ichki kodlar** (`pending_intake`, `company_admin`,
`intake_confirm`) — `humanizeCodes` o'zbekcha nomga (faqat lug'atdagi
kodlar; bitta so'zlisi faqat backtick/qavsda), promptda ham qoida 16.
Taklif savollar belgisiz `[[…]]` qatorlar bo'lib kelsa ham ajratiladi
(`splitBracketLines`; DeepSeek'da 101 javobdan 36 tasi shunday edi),
eski saqlangan javoblarda ekran ularni chizmaydi. Server matnni
tuzatsa oqimdan yakuniy javobga o'tishda umumiy boshidan davom etadi
(`continueFrom`), javob qayta yozilmaydi.
**Qo'llanma savoliga tool BERILMAYDI** (`tools/assistant-guide-question.ts`
→ `isGuideOnlyQuestion`: «… nima degani», «qayerda ko'raman», «qanday
qilaman», savolda raqam/ro'yxat so'rovi — «nechta», «kim», «bugun», «#12» —
bo'lmasa): `runToolLoop` `maxRounds: 0` bilan, javob bilim bazasidan.
Promptdagi «tool chaqirmang» qoidasini model e'tiborsiz qoldirgan (eval:
«Kechish nima degani?» → `finance_summary`). `npm run ai:eval -- --delay 20`
— bepul kvotada savollar orasida pauza.
**Suhbat davomi, taklif savollar, baho.** Tarixdagi javobga havola nomlari
qo'shiladi (`AssistantTurnDto.refs` → «(Javobda tilga olingan: Buyurtma #2…)»),
600 belgi kesilsa ham «ularga…» savoli tushuniladi. Model javob oxiriga
`[[savollar]]` va 2–3 qisqa savol yozadi — server ajratadi
(`tools/assistant-suggestions.ts` → javobda `suggestions`), oqimda belgi
ko'rinmaydi (`visibleAnswer`), ekranda faqat OXIRGI javob ostida tugma.
👍/👎 — `POST /ai/assistant/feedback` (faqat o'z jurnal yozuvi, `logId`),
`ai_assistant_logs.feedback|feedback_note|feedback_at` (migratsiya
`1793310000000`). UI: `AssistantMessageFooter`.
**Qidiruv va tafsilot tool'lari (B bosqichi)** — alohida servis
`tools/assistant-explore-tools.service.ts` (data-tools `isExploreTool` bilan
yo'naltiradi), raqamlar EKRAN servislaridan: `orders_search` («Buyurtmalar»
ro'yxatining `findAll` i — bosqich, holat, tur, shoshilinch, muddat, qidiruv,
yaratilgan davr; ochiq ro'yxat ish tartibida, bekor qilinganda qoldiq
aytilmaydi), `customer_history` (karta, qarz, baho, oxirgi 10 buyurtma; bir
nechta mijoz topilsa — aniqlashtirish so'raladi), `order_timeline` (buyurtma
jurnali: kim, qachon, nima, sabab; vaqt Toshkent), `company_settings`
(KORXONANING o'z qoidalari — amal huquqlari, muddatlar, joy maydonlari, ish
kunlari, taqsimlash, modullar; `tools/assistant-company-settings.ts`, amal
nomlari `Record` — yangi amal qo'shilsa kompilyator so'raydi), `staff_detail`
(bitta xodim, `formatWorkerStats` — «mening ishim» bilan bitta matn; ish haqi
va qoldiq faqat rahbarga). Ofis rollari (`staff_detail` — rahbar, menejer).
`audit_search` (Nazorat jurnali: kim, qachon, nimadan nimaga — ichma-ich
obyektda aniq kalit `limits.manager: 30 → 20`; faqat rahbar; matn
`tools/assistant-audit-format.ts`), `vehicle_day` (mashinaning bir kuni —
mashina sahifasidagi «Kun» bilan bir manba, `tools/assistant-vehicle-day.ts`;
hodisa tezligi m/s → km/soat). `salary_paid` (davrda BERILGAN maosh, xodim bo'yicha — `employee_payments`;
qoldiq `payroll_balances` da) va `cash_handovers` (xodim yig'ib kassada qabul
qilingan to'lovlar — `isCollectedByStaff` qoidasi — va kassalar orasidagi
o'tkazmalar, holati bilan; hali topshirilmagani `staff_cash_pending`) — SQL
`health/business-insights.service.ts`, rahbar va kassir.
`finance_income_period` JAMI kirimni
`ReportsService.getIncomeTotals` dan oladi (ro'yxat bilan bir filtr —
`incomeQb`), usul bo'yicha va tasdiq kutayotgani alohida, `paymentMethod`
filtri bilan: ilgari faqat birinchi 8 ta yozuv yig'indisi berilardi.
**Javob ko'rinishi (C bosqichi).** Bir xil maydonli 3+ qator — model
markdown JADVAL yozadi (promptda ≤ 6 ustun, ≤ 30 qator); ekranda haqiqiy
jadval va «Excel'ga yuklab olish» (`modules/ai-assistant/answer-table.ts`,
mavjud `downloadExcelTable`). GRAFIK modeldan EMAS — tool natijasidan
(`tools/assistant-charts.ts`: `kpi_trend` kunlik — rahbarga tushum,
menejerga buyurtmalar; `services_report`, `staff_performance` — yotiq
ustunlar), javobda `charts` (≤ 2), UI `AssistantChartView`. Grafik so'ralsa
(«grafik», «diagramma», «dinamika» — `CHART_QUESTION`) grafik beradigan tool
OLDINDAN olinadi (`chartToolFor`: xizmat → `services_report`, xodim →
`staff_performance`, aks holda `kpi_trend`) — ilgari model ro'yxat tool'ini
chaqirib, grafik umuman chiqmasdi. Trend tushumi nol bo'lsa buyurtmalar,
hammasi nol — grafik yo'q. Model grafik borligini ma'lumotdagi «[Ekranda …
grafigi BOR]» qatoridan biladi (aks holda «grafik chiqmaydi» derdi). `orders_search`
havolasi sahifani AYNAN shu filtr bilan ochadi (`ordersListLink` —
`OrdersPage` URL kalitlari), filtrli havola bo'lsa o'sha sahifaning umumiy
havolasi chiqmaydi (`collectAssistantLinks`).
**VIZUAL BLOK — OpenUI'ning O'Z komponentlari (2026-11-17, foydalanuvchi bilan
kelishilgan: «hamma komponentidan foydalansin»).** Model raqamli javobda xulosa
jumladan keyin ```openui blok yozadi; ekranni `@openuidev/react-ui` kutubxonasi
chizadi (`components/ai/rich-ui/RichUiView.tsx`, `lazy`). O'zimizning nusxa
komponentlar YO'Q va qaytarilmasin — foydalanuvchi «OpenUI grafiklariga
o'xshamaydi, sayoz» deb rad etgan.
- **Katalog BITTA manbadan:** `rich-ui/catalog.ts` (kutubxonadagi hamma komponent,
  istisnolar sababi bilan: rasmli — model URL to'qiydi; `Modal`, `EditableTable` —
  `$holat`/saqlash yo'q). `cd frontend && npm run gen:rich-ui` backendga
  `tools/assistant-rich-ui-catalog.generated.ts` yozadi (ruxsat ro'yxati + kutubxona
  promptidagi imzolar, `Query`/`@Filter`/`$` maslahatlarisiz). Guard
  `rich-ui-sync.spec.ts` eskirgan faylni qizil qiladi. OpenUI yangilansa — qayta yarat.
- **Server tekshiruvi** (`tools/assistant-rich-ui.ts` → `checkRichUi`, o'z parseri,
  obyekt va `@ToAssistant`/`@OpenUrl` bilan): faqat katalogdagi komponent;
  `$holat`, `Query`, `@Count` kabi funksiya, ternar — element tashlanadi;
  `@OpenUrl` faqat `/…`. Raqam: ma'lumot komponentlari (grafik, jadval, kartalar,
  `MetricIndicator*`, `Tag`, `Text`) ichida HAR raqam faktlarda AYNAN (savol + tool
  natijalari + bilim bazasi); oddiy matnda ≤ 10 butun songa ruxsat; forma
  sozlamasi tekshirilmaydi. Qiymatlar ro'yxatida bittasi asossiz bo'lsa BUTUN
  ro'yxat tashlanadi (aks holda qiymatlar siljib boshqa yorliqqa tushardi).
  Jadval kaliti (1-ustun) faktlarda; hammasi nol grafik — yo'q. Normal shaklda
  qayta yoziladi → javobda `ui` + `uiAt`.
- **Grafik ma'lumoti modelga beriladi** (`chartDataLine`), server grafiklari
  (kunlik trend, xizmatlar, xodimlar, chiqim toifalari va holat bo'yicha donut —
  `pnl_report`, `orders_report`, `pending_orders`) `chartToOpenUi` bilan blokka
  qo'shiladi — so'ralgan TURi bilan (`requestedChartKind`, «pie/doiraviy» —
  faqat doiraviy). Holat savoli → `orders_report` (`chartToolFor`).
- **Mavzu tokenlari — OpenUI ma'nosida:** `foreground`/`background` — SIRT
  (tooltip, karusel, sana tanlagich foni), matn EMAS (matn — `textNeutral*`);
  matn rangiga bog'langanda tooltip qop-qora chiqqan (guard). Grafik palitrasi —
  turli rangli, lekin OpenUI ranglarni O'RTASIDAN olgani uchun TARTIBLANGAN:
  o'rtada ko'k · yashil · sariq, qizil eng chetda (aks holda 2 seriya yashil +
  qizil bo'lardi). Bitta rang tuslari rad etilgan («hammasi yashil — g'alati»). Qotirilgan inglizcha matn va nuqtali foiz
  (`Select a date`, `46.2%`) blok ichida `localizeOpenUiText` bilan moslanadi.
  Radar faqat bir shkalada (`RADAR_MAX_SPREAD`) — so'm va dona aralashi tashlanadi.
- **Ekran:** Cleanet mavzusi yorug'/qorong'i (`rich-ui/theme.ts`, `ThemeProvider`
  `html.dark` ni kuzatadi), matn tokenlari «Inter 16px» qotirilgan —
  `rich-ui/typography.css` ilova shrifti va chat o'lchamiga moslaydi. Tugma:
  `@ToAssistant` — chatga savol (forma qiymatlari bilan), `@OpenUrl` — ichki
  sahifa. Oqimda blok ko'rinmaydi (`withoutRichUiBlock`); blok joyi faqat qator
  chegarasida (`richUiBreak` — so'z o'rtasida bo'linmaydi). Devtools o'chiq
  (`silence-devtools.ts`), o'rnatish telemetriyasi o'chiq (Dockerfile).
- Excel'ga yuklash va jadvaldagi «№ 12» havolasi OpenUI jadvalida hozircha YO'Q.

**Eval — `npm run ai:eval`** (`backend/scripts/ai-eval.mjs`, savollar
`ai-eval-questions.json`): real savol → kutilgan tool (`anyTools` / `allTools`
/ `noTools`), oxirida foiz. HAQIQIY model chaqiruvi (pul, kvota) — `npm test`
ga kirmaydi; prompt, tool tavsifi yoki model o'zgarsa ishga tushirib foizni
solishtiring. Kvota/kalit xatosi hisobga olinmaydi.
**Chuqurlashtirish tsikli — topilmadan SABABGA** (`AiAssistantService.drillDown`,
`AssistantToolPlannerService.followUp`). Tahlil yoki «nega?» savolida
natijadan keyin ko'pi bilan 2 qadam (25 s byudjet ichida) yana tool
olinadi. Ikki manba: natijaning o'zi taklif qilgani (`suggest`, aniq
xarita `FINDING_DRILLDOWN`: kechikish → `problem_orders`, kassa kamomadi →
`cash_close_history` …) va model tanlovi. Model yiqilsa ham birinchisi
bilan davom etadi; olingan va rolga ruxsatsiz tool qaytarilmaydi.
Chuqurlashtiruvchi tool'lar: `problem_orders`, `rewash_breakdown`,
`cash_close_history`, `lapsed_customers` (SQL — `business-insights.service.ts`)
va mavjud hisobotlardan `staff_performance` (`getWorkforce`, ish haqi faqat
rahbarga), `services_report`, `pnl_report` — raqamlar hisobot sahifalari
bilan BIR XIL. Frontend kutish vaqti 90 s (`ASK_TIMEOUT_MS`).
**Javob BOSQICHLARI ekranda** (`POST /ai/assistant/ask/stream`, `text/event-stream`):
servis har HAQIQIY qadamda `progress()` chaqiradi (`assistant-progress.ts`:
tushunish → ma'lumot (tool nomlari) → chuqurlashtirish → amal → javob yozish),
oxirida `result` yoki `error`. Taymerli soxta bosqich YO'Q. Web
(`ask-stream.ts`, faqat web — barrel'da emas) yozuvni tool sohasidan tanlaydi
(`ask-stages.ts`, `assistant.stages.*` to'rt tilda); o'tganlari ✓, hozirgisi
yorug'lik bilan, yangi javob yumshoq paydo bo'ladi (`assistant-reveal`).
Oddiy `POST /ask` qoladi — mobil uni ishlatadi.
**Javob MATNI ham oqim bilan** (`delta`, `reset`): `LlmGenerateInput.stream`
(`onText`/`onReset`) — Claude `beta.messages.stream` + `finalMessage()` (server
zaxirasi qisman matnni saqlab davom etadi — reset yo'q), Gemini
`streamGenerateContent?alt=sse` (model yarim yo'lda yiqilsa `onReset`, vaqt
bo'laklar ORASIDA 25 s, jami 75 s), DeepInfra `stream: true` +
`include_usage`; umumiy o'quvchi `llm/sse-data.ts`. Sarf, jurnal va kesh
avvalgidek yakuniy natijadan. Ekranda `AssistantStreamingText`: bo'laklar
notekis kelsa ham matn TEKIS ochiladi (`smooth-text.ts` → `revealStep`, yarim
`**` vaqtincha yopiladi), oxirida kursor; yakuniy javob ko'rsatilgan joydan
davom etadi (`continueFrom`) va havolalar shundan keyin chiqadi.
Guardlar: `modules/ai-assistant/ask-stages.spec.ts`, `smooth-text.spec.ts`.
**Ertalabki tahlil xabari** (`health/business-health-notifier.service.ts`,
tur va mavzu `business_health_daily` / `business_health`). Har 10 daqiqalik
tikda korxona `day_reminder_hour` soatidan keyingi 3 soat ichida, kuniga
BIR marta (kalit `healthDaily:<korxona>:<sana>` — `reminder_key` butun
jadval bo'yicha unikal). Rahbar va menejerga — har biriga O'Z rolining
tahlili (menejerda pul yo'q). FAQAT `critical`/`warning` topilma bo'lsa
yuboriladi: har kungi «hammasi joyida» shovqin bo'lardi. Model
chaqirilmaydi — chat bilan AYNAN bir qoidalar, bepul. Kuzatuvchi nusxasi
(`watch`, «muammo» darajasi). Ilovada topilmalar kod bo'lib keladi
(`data.findings`) va `notif.fmt.healthFinding.<id>` bilan to'rt tilda
chiziladi (`healthFindingLines`). Bosilganda sahifaga emas, AI ga:
`data.ask = 'health'` → web'da chat `assistant.healthPrompt` bilan ochiladi
(qo'ng'iroq ham, toast ham), mobilda `/assistant?ask=health`. Yangi topilma
qo'shsang `healthFinding` ga to'rt tilda nom yoz (guard tekshiradi).
Guardlar: `health/business-health-notifier.spec.ts`,
`frontend/src/modules/notifications/business-health-notification.spec.ts`.
**AI amallari — TAKLIF, bajarish faqat TASDIQDAN keyin** (`ai-assistant/actions/`).
Amal so'ralgan savolda (`ACTION_QUESTION`) model amalni taklif qiladi,
server uni tekshiradi (rol, korxona huquqi, buyurtma holati) va IMZOLANGAN
token bilan tasdiq kartasi qaytaradi; «Bajarish» → `POST
/ai/assistant/actions/confirm` → ODDIY servis metodi (`OrdersService.setUrgent`,
`FollowUpsService.scheduleSalesCall`) — ekrandagi bilan bir xil huquq va
jurnal. Token = taklifning o'zi (bazada holat yo'q): `sub` (faqat o'sha
xodim), `cid`, parametrlar; sir `JWT_SECRET:ai-action`, 15 daqiqa; rol
bajarishda QAYTA tekshiriladi. Model ixtiyoriy id o'ylab topa olmaydi:
buyurtma/mijoz faqat savoldagi raqam yoki shu javob uchun olingan
ma'lumotdan (sxemada `enum`). Dastlab IKKI amal edi va ikkalasi ham pulga
tegmaydi: `mark_urgent`, `schedule_call` (≤10 mijoz). Pul amallari alohida
qaror bilan. `scheduleSalesCall` qo'ng'iroq JURNALIGA yozmaydi — hech kim
gaplashmagan, yozuv soxta dalil bo'lardi; 2026-11-19 dan u MUROJAAT ochadi
(`schedulePlannedCall`, manba `outreach`), odamda ochiq murojaat bo'lsa
yangisi ochilmaydi. Amal so'ralgan javob keshlanmaydi. Karta matni
web va mobil uchun BITTA (`frontend/src/modules/ai-assistant/actions.ts`),
web kartasi holati suhbat tarixida saqlanadi. Yangi amal: turi va rollari
`assistant-actions.ts`, tekshiruv `validate`, bajarish `confirm`, karta
matni to'rt tilda (`assistant.actions.*`).
**Aniq so'rov MODELSIZ ishlaydi:** «shoshilinch» niyati (`URGENT_INTENT`) va
savoldagi buyurtma raqami bo'lsa karta model javobini kutmay quriladi —
Gemini kvotasi tugaganda (429) taklif butunlay yo'qolib, AI «taklif qila
olmadim» deb sababsiz javob bergan edi. Karta chiqmasa SABAB promptga
tushadi (`ProposeOutcome.rejected`: huquq yo'q, raqam aytilmagan, topilmadi,
allaqachon shoshilinch, yopilgan) va AI aynan shuni aytadi. Guardlar:
`actions/assistant-action.spec.ts`, `frontend/src/modules/ai-assistant/actions.spec.ts`.
**Buyurtma KUZATUVI — `watch_order`** («#151 30 daqiqa shu holatda tursa
xabar ber», «#151 holati o'zgarsa xabar ber»). Jadval `assistant_watches`
(`AssistantWatchService`, migratsiya `1792755000000`): tasdiqda buyurtma
holati MUZLATILADI, har daqiqada tekshiriladi va kuzatuv ATOMAR yopiladi
(`resolved_at IS NULL` sharti — ikki jarayon bir xabarni ikki marta
yubormaydi). `stays` — vaqti kelib holat o'sha bo'lsa xabar, o'tib ketgan
bo'lsa jim (`passed`); `changes` — holat o'zgarishi bilan, 7 kungacha.
Muddat 5 daqiqa … 7 kun; chegaradan tashqari so'rov kartada AYTILADI
(«1 daqiqa» → 5). Tur va muddat xodimning O'Z so'zidan (`parseWatchRequest`;
«o'tsa» ATAYLAB «o'zgarsa» emas: «30 daqiqa o'tsa ham…» — `stays`). Xabar
(`assistant_watch`, mavzu `assistant_watch`) FAQAT so'raganga va
`watch` darajasisiz — bu uning o'z iltimosi, shaxsiy sozlama o'chirmaydi.
Bir odamda bitta buyurtmaga bitta ochiq kuzatuv (yangisi — `replaced`).
O'tgan vaqt bazada hisoblanadi: `created_at` mintaqasiz, JS'da o'qilsa
Toshkentda 5 soat ortiq chiqqan. Guard: `actions/assistant-watch.spec.ts`.
**D bosqichi — yana uch PULSIZ amal (2026-11-14):**
- `add_order_note` (rahbar, menejer — `MANAGER_ORDERS`, operator): izoh
  buyurtma izohining OXIRIGA yangi qator bo'lib qo'shiladi (eski matn
  o'chmaydi, ≤ 2000), oddiy `updateOrderByAdmin` orqali — jurnal o'sha.
  Yopilgan buyurtmaga taklif qilinmaydi.
- `remind_me` (HAMMA xodim rollari — yuvuvchi va haydovchiga ham): «30
  daqiqadan keyin / soat 15:00 da eslat». Vaqt `resolveReminderTime`
  (daqiqa yoki Toshkent soati; o'tgan soat — ertaga; 1 daqiqa … 30 kun,
  aks holda karta SABAB aytadi). Vaqt xodimning O'Z so'zidan modelnikidan
  USTUN («ertaga»/«indinga» ham — `dayOffset`): DeepSeek «soat 18:00 da» ni
  `minutes: 0` qilib yozib, eslatma rad etilgan. Promptga vaqt UTC ISO emas,
  tayyor Toshkent matni (`tashkentWhen` — «bugun 12:19»). «Bajarish»
  (`actions/confirm`) HAMMA xodim roliga ochiq — amal roli servisda; ilgari 4
  rol edi va haydovchi eslatmani tasdiqlay olmasdi. Jadval `assistant_reminders`
  (`AssistantReminderService`, migratsiya `1793320000000`), har daqiqa;
  egallash va o'qish BITTA `UPDATE … RETURNING` + `FOR UPDATE SKIP LOCKED`
  (Postgres'da TypeORM natijasi `[qatorlar, soni]` — oddiy massiv deb
  o'qilganda xabar bo'sh `company_id` bilan yiqilgan). Xabar
  `assistant_reminder` faqat egasiga.
- `message_staff` (rahbar, menejer, operator, kassir): faol xodimga ichki
  xabar (`assistant_staff_message`, «Operator Ali xabar yubordi»), xodim
  faqat promptdagi ro'yxatdan (`enum`), bajarishda qayta tekshiriladi.
Uchala amal ham aniq so'rovdan MODELSIZ quriladi (`parseReminderRequest`,
`parseNoteRequest`, `parseStaffMessage` — ism ro'yxatdan, bittasi mos
kelsagina): 2026-11-15 jonli sinovda amal rejasi modeli 429 berib,
eslatmada AI «eslatma o'rnata olmayman» deb yolg'on javob bergan. Model
yiqilib karta ham, sabab ham bo'lmasa — «Amalni hozir tayyorlab
bo'lmadi» (javob modeli bo'shliqni yolg'on bilan to'ldirmasin). Javob
matnini yozuvchi model yiqilsa ham karta yo'qolmaydi
(`actionFallbackText` — shablon javob).
Ikkala yangi xabar turi mavzu `assistant_watch` da. Guard:
`actions/assistant-reminder.spec.ts`.
**O'z eslatma va kuzatuvlarini ko'rish va o'chirish (2026-11-15).** Ular hech
qaysi sahifada YO'Q — faqat chatda: `my_alerts` tool'i («qanday eslatmalarim
bor?», HAMMA xodim) va o'chirish amali (nomi tarixiy `stop_metric_watch`,
params `watches` + `reminders` + `orderWatches`; HAMMA xodim, faqat o'ziniki).
Nima o'chishi so'zdan, MODELSIZ (`ALERT_STOP_INTENT`, `proposeStop`):
buyurtma raqami — o'sha kuzatuv; ko'rsatkich nomi — o'sha ko'rsatkich;
«eslatma» — faqat eslatmalar; «kuzatuv» — faqat kuzatuvlar. Vaqt aytilgan
so'rov («soat 10 da #12 ni bekor qilishni eslat») — YANGI eslatma, o'chirish
emas. Eslatmani SURISH yo'q (bekor qilib yangisi). Shoshilinchlikni OLIB
TASHLASH — `mark_urgent` + `clear: true` (`URGENT_CLEAR_INTENT`, `clear`
faqat server qo'yadi, modeldan tashlanadi), bajarish ekrandagi
`setUrgent(isUrgent: false)`. Qila olmaydigan amal taklif savoli
(«eslatmani sur», «buyurtmani yop», pul) serverda tashlanadi
(`isSupportedSuggestion`). Bosh sahifa jamlanmasida tushum/daromad faqat
rahbar va kassirga (`canAccessFinance` bilan bir qoida) — ilgari menejerga
AI tushumni aytardi. Tool natijasidagi xom summa («150000.00 so'm») modelga
berishdan oldin tozalanadi (`tidyMoney`).
**«Eslatmalar» ro'yxati — ChatGPT «Tasks» naqshi (2026-11-15, kelishilgan).**
AI panelidagi suhbatlar ustunida ikkinchi tab «Eslatmalar (N)»
(`AssistantHistoryPanel` → `AssistantAlertsList`, store `sideTab`):
eslatma, buyurtma va ko'rsatkich kuzatuvlari — nima, keyingi tekshiruv,
qachongacha, bir bosishda o'chirish. API `GET /ai/assistant/alerts`,
`DELETE /ai/assistant/alerts/:kind/:id` (`AssistantAlertsService`, faqat
o'ziniki). Matn sof — `modules/ai-assistant/alerts.ts` (`alertText`).
Tasdiq kartasi bajarilgach «Bekor qilish» (natijada `alertId` →
`actionUndoOf`, kartada `undo`), «har kuni» ko'rsatkich xabarida
«Kuzatuvni to'xtatish» tugmasi (`data.alertKind/alertId`,
`AlertStopButton`). Bir xodimda ko'pi bilan `ALERTS_MAX_OPEN` (20) ochiq —
taklifda sabab, tasdiqda `assertCanAdd`. «Har kuni» kuzatuv 30 kunda
tugaganda xabar (`assistant_metric_ended`) — ilgari jim to'xtardi.
Muddatlar o'zgarmagan: eslatma — 30 kungacha, buyurtma kuzatuvi — 5 daqiqa
… 7 kun, ko'rsatkich — bir marta yoki 30 kun.
**Xabar matni — YANGI holat sarlavhada** (`assistant_watch_changed`:
«Buyurtma #16: Sexga qabul kutmoqda», tanada «Avvalgi holati: … · Mijoz: …»;
eski «#1 holati o'zgardi» asosiy narsani — qayerga o'tganini — tanaga
yashirardi). Eslatma sarlavhasi matnning o'zi («Eslatma: …»). Bir xil
eslatma 10 daqiqa ichida ikkinchi marta qo'yilmaydi. Qorong'i rejimda
bildirishnomalar paneli `ring-1 ring-border` bilan (rangi sarlavhaga juda
yaqin), o'qilmagan qator foni kuchliroq (`dark:bg-primary/[0.10]`).
**E bosqichi — KO'RSATKICH kuzatuvi (2026-11-14)** — «bugungi tushum 1 mln
dan kam bo'lsa ayt», «har kuni soat 18 da yangi buyurtmalar 20 tadan kam
bo'lsa ayt», «tushum kuzatuvini to'xtat». Amallar `watch_metric` va
`stop_metric_watch` (rahbar, menejer; tushum/chiqim faqat pul sohasini
ko'radiganga — `roleSeesMetric`, taklifda, tasdiqda va har tekshiruvda).
**MODELSIZ:** ko'rsatkich, chegara, yo'nalish, soat va «har kuni» xodimning
O'Z so'zidan (`metric-watch-rules.ts` → `parseMetricWatch`, «1 mln», «500
ming», «1 000 000», «20 ta»; soat chegaraga olinmaydi) — model «1 mln» ni
1 deb o'qishi eng ehtimolli jim xato; bu ikki tur model sxemasiga
berilmaydi. Buyurtma raqami bor so'rov — `watch_order`. Faqat KUNLIK son va
summa (`business_day_stats` bilan bir manba — «Tahlil» bilan bir raqam),
foiz yo'q. «Kam bo'lsa» kun boshida doim rost — BITTA soatda tekshiriladi
(aytilgan yoki 20:00; o'tib ketgan bo'lsa ertadan), «oshsa» — kun davomida,
birinchi kesib o'tganda. Bir martalik yoki har kuni (30 kun); bitta odamda
bitta ko'rsatkichga bitta ochiq kuzatuv (`replaced`). Jadval
`assistant_metric_watches` (`AssistantMetricWatchService`, migratsiya
`1793330000000`), har 5 daqiqa, korxona bo'yicha bir marta `range()`;
kun ATOMAR belgilanadi (`last_day IS DISTINCT FROM`), raqam olinmasa kun
belgilanmaydi (keyingi tikda qayta), dam olish/bayram kuni hukm yo'q
(`isWorkingDate`). Xabar `assistant_metric_watch` faqat so'raganga, kalit
`assistant_metric_{below|above}_{money|count}` (valyuta so'zi shablonda),
`data.metric` kodi ekranda tarjima qilinadi. Guard:
`actions/metric-watch-rules.spec.ts`.

**SUHBATLAR — serverda, 30 kun** (`assistant_threads`, migratsiya
`1793340000000`, `threads/assistant-threads.service.ts`, `/ai/assistant/threads`).
Ilgari faqat brauzerda 24 soat turardi (boshqa qurilmada yo'q). Xabarlar —
ekran ko'rinishi JSONB'da (`cleanMessages` — faqat ma'lum maydonlar, ≤ 40,
≤ 400 KB), id mijozdan (uuid). Har amal faqat O'Z suhbati (`user_id` +
`company_id`; birovning id si bilan PUT — 404). O'chirish yumshoq
(`deleted_at`, toast'da «Qaytarish»), har kecha 30 kundan eski va 24 soat
oldin o'chirilgani butunlay o'chadi. Qidiruv serverda (nom, birinchi savol,
butun matn). Brauzer — kesh (`assistant-ui-store`: oxirgi 12 suhbat
xabarlari bilan, qolgani `loaded: false` — ochilganda serverdan),
sinxron `use-thread-sync.ts` (o'zgargan suhbat 1,5 s dan keyin PUT, ro'yxat
ochilganda va oynaga qaytganda). UI: `AssistantHistoryPanel` (Bugun / Kecha
/ Oxirgi 7 kun / Oldinroq, nomini o'zgartirish, o'chirish).
**Xato javob — turi bilan** (`modules/ai-assistant/ask-error.ts` →
`classifyAskError`, `AssistantErrorNotice`): chegara, AI o'chiq, korxona
kaliti, vaqt tugadi, aloqa, band, server — har biri o'z sarlavhasi va
keyingi qadami; oxirgi xatoda «Qayta urinish» (chegara/o'chiq AI'da yo'q).
«To'xtatish» (yozilgan qism saqlanadi), 8 s dan keyin kutish soniyalari,
javob ustida «N soniyada tayyorlandi · N ta qadam» (`AssistantRunMeta`).
Savolni tahrirlash (savol ostidagi ✏️, `AssistantUserMessage`) va oxirgi
javobni qayta yaratish (↻) — ChatGPT kabi: shu savoldan keyingi suhbat
kesiladi (`truncateFrom`) va savol qayta yuboriladi.

**«AI yordamchi» sahifasi — `/assistant`** (`AssistantPage`, menyuda YO'Q —
paneldagi «Alohida sahifada ochish» tugmasi; har xodim). BITTA chat
mantiqi, ikki ko'rinish: `AiAssistantWidget mode="page"` — kompyuterda
chapda suhbatlar ustuni (yangi suhbat, qidiruv), o'rtada `max-w-3xl` chat;
telefonda suhbatlar sarlavhadagi tugma bilan. Bu sahifada suzuvchi panel
chizilmaydi va `main` bo'shliqsiz (`DashboardLayout` → `onAssistantPage`);
balandlik — sarlavha va telefondagi pastki menyu (o'lchangan 4.1rem)
chiqarilgan to'liq ekran, sahifa emas chat aylanadi. Panel tez savol
uchun qoladi.
**Kengaytirilgan panel** — kompyuterda sarlavhadagi tugma (`expanded`,
`assistant-ui-store`, eslab qolinadi): o'ngda yuqoridan pastgacha, eni
44rem, chap tomonda sahifa ko'rinib turadi (javobdagi havolaga o'tib
qaytish oson). To'liq ekran ATAYLAB emas — sahifani yopib qo'yardi.
Telefonda tugma yo'q: u yerda panel allaqachon to'liq ekran.
Tasdiq kartasida KUTAYOTGANI ajralib turadi, hal bo'lgani sokin — ikkalasi
bir xil yashil bo'lganda qaysi biri bosilishini kutayotgani bilinmasdi.
Keyingi bosqich: pul amallari (qaror kerak).

## AI yordamchi sahifa lug'ati ↔ marshrutlar

**Yagona haqiqat manbasi — foydalanuvchi MENYUSI** (`role-access.ts` →
`getNavItems`). Mijoz uni har so'rovda `pages: [{href, label}]` bo'lib yuboradi
(`modules/ai-assistant/nav-pages.ts`), model esa faqat shu nomlarni ishlatadi.

**Marshrutga ruxsat ≠ menyuda bor.** `/my-reports` ochiladi, lekin hech kimning
menyusida yo'q — AI uni aytmasligi, frontend esa unga havola bermasligi kerak.
Shu farqni sezmaslik «Mening hisobotim» xatosini keltirib chiqargan edi.

Server mijozga ishonmaydi: `resolveAvailablePages(role, pages)` har bir yo'lni
`canOpenAssistantHref` bilan qayta tekshiradi, nomni tozalaydi, dublikat va
tashqi URL'ni tashlaydi. Ro'yxat kelmasa (eski mijoz, mobil) — `PAGES` zaxirasi.

**Majburiy qoida:** sidebarga yangi menyu bandi qo'shsang, `PAGES` zaxirasiga
ham qo'sh (`href`, o'zbekcha `label`, `roles`) va kerak bo'lsa
`PREFIX_TO_HREF` / `canOpenAssistantHref` ni yangila. Menyuda BO'LMAGAN
sahifani `PAGES` ga qo'shma.

**Label aynan sidebar nomi bo'lsin** (`i18n/locales/*` → `nav.*`). Frontend javob
matnidagi **qalin** nomni menyu bo'yicha topib havolaga aylantiradi va matnda
AI yozganini emas, menyudagi nomni ko'rsatadi
(`components/ai/AssistantMessageBody.tsx`). Moslash barcha tillar bo'yicha
ishlaydi. Bir rol ichida ikkita bir xil label bo'lmasin — havola qaysi sahifaga
ketishi noaniq bo'lib qoladi.

**Ikki narsani aralashtirma:**
- `pagesForRole(role)` → **promptdagi lug'at** (rolning barcha sahifalari).
- `collectAssistantLinks(...)` → javob ostidagi **«Ochish» tugmalari**, faqat
  ishlatilgan ma'lumot manbasidan (topilgan buyurtma/mijoz va tool sahifasi).
  Bu yerga taxmin (joriy sahifa, savoldagi kalit so'z) qo'shma — javobda tilga
  olinmagan tugma chiqib, foydalanuvchini chalg'itadi.

**Guard:** `tools/assistant-pages-sync.spec.ts` — zaxira `PAGES` ni
`role-access.ts` MENYUSI bilan solishtiradi (marshrutlar bilan emas!) va
ikki tomonlama tekshiradi: menyuda yo'q sahifa lug'atda bo'lmasin (fantom),
menyudagi har bir sahifa lug'atda bo'lsin.

Ikkala guard ham `npm run build` (prebuild) va `npm test` da ishlaydi —
sinxronlik buzilgan kod build'dan o'tmaydi.
