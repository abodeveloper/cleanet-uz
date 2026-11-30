# Cleanet — Claude Code yo'riqnomasi

Gilam/soft yuvish korxonalari uchun multi-tenant SaaS ERP.

**Brend nomi — «Cleanet»** (shior: «Gilam yuvish biznesini boshqarish»).
Nomda «ERP» YO'Q va bu ataylab: xaridor — sex rahbari, u bu qisqartmani
ishlatmaydi. «ERP» faqat marketing matnida va texnik joyda qoladi.

**Belgi nomdan ATAYLAB ajratilgan.** Suv tomchisi ichidagi gilam rombi nom
o'zgarganda o'zgarmaydi, shuning uchun uning komponenti `BrandMark` deb
ataladi (brend nomi bilan emas) va fayllari `brand/` ildizida nomsiz turadi
(`mark.svg`, `tile.svg`, `icon.svg`…). Nom yozilgan logotiplar esa
`brand/<nom>/` papkalarida: `brand/cleanet/` joriy, `brand/alouddin/` — ko'rib
chiqilgan ikkinchi variant, ataylab o'chirilmagan. Yangi nom kerak bo'lsa
`brand/build-lockups.py` dagi `BRANDS` ga qo'shiladi.

**Ichki identifikatorlar ham «cleanet».** `localStorage` / persist kalitlari
(`cleanet-auth`, `-theme`, `-locale`, `-sidebar`, `-assistant-thread`,
`-login-*`), baza nomi (`cleanet_erp`) va JWT namuna sir (`cleanet-dev-secret…`)
brend bilan bir xil. Docker compose loyiha nomi ham `cleanet` (volume:
`cleanet_uploads` …).

## Texnologiyalar
- **Backend:** NestJS, TypeScript, TypeORM, PostgreSQL
- **Frontend:** React, Vite, TypeScript, Tailwind CSS, Shadcn UI
- **Mobile:** React Native, Expo, TypeScript
- **DB mantiqi:** Multi-tenant (Shared DB / Shared Schema, `company_id` bilan ajratiladi)

## Umumiy qoidalar
- **Buyurtma raqami — «№ 12», «#12» EMAS** (foydalanuvchi bilan kelishilgan,
  2026-11-16): hamma tilda, hamma ekranda, Telegram/push va AI javobida.
  Belgidan keyin UZILMAYDIGAN bo'shliq (`№\u00a0${n}`) — «№» qator oxirida
  raqamdan ajralmasin. «№: 12» emas. Kirishda ikkalasi ham tushuniladi
  (`extractOrderRef`, qidiruv — `[#№]`). AI «#12» yozsa server «№ 12» ga
  keltiradi (`orderNoSign`). Guard: `common/utils/order-no-sign.spec.ts`
  (backend va frontend manbasini o'qiydi; `url(#id)`, `&#…;` mustasno).
- Clean Code + SOLID. Interfeys va foydalanuvchiga ko'rinadigan matnlar **doim o'zbekcha**.
- **Yangi alifbo — beshinchi til `uz-New` («Özbek», 2026-11-18 kelishilgan;
  O'RQ–1184: o‘→ö, g‘→ğ, sh→ş, ch→ç).** Fayli YO'Q va yozilmasin:
  `i18n/new-alphabet.ts` uni `uz-latn` dan avtomatik hosil qiladi, ya'ni
  yangi matn faqat `uz-latn` ga yoziladi (guardlar «to'rtala til» bo'lib
  qoladi). Parametr, havola, texnik yozuv va `FOREIGN_WORDS` (Chrome,
  Merchant …) o'girilmaydi — `uz-latn` ga sh/ch li chet so'z qo'shsang
  shu ro'yxatga yoz. Til nomlari (`locale` bo'limi) o'z yozuvida. Faqat
  web interfeysi: server matnlari (Telegram, push, AI) va bazadagi nomlar
  eski yozuvda; mobil tanlovda yo'q. **Yorliq va chek tili — KORXONA
  sozlamasi, xodimniki EMAS** (`companies.print_locale`, standart
  `uz-Latn`, «Ish qoidalari → Nazorat → Chek va yorliq tili»,
  `PrintLocaleCard`; foydalanuvchi bilan kelishilgan 2026-11-18: xodimlar
  har xil tilda ishlaydi, mijoz qog'ozi bitta tilda). Chop etish
  `usePrintLocale()` + `translateIn` bilan, `useLocaleStore` ni o'qimaydi;
  bazadagi nom o'girilmaydi (yorliq kodida «CH» bo'lishi mumkin). Ish haqi
  varag'i (`payroll-payslip-print`) xodim tilida qoladi. Guard:
  `common/settings/print-locale.spec.ts`. `formatMoney` — «söm»; qo'lda
  yozilgan «so'm» li kod joylari hali eski. Kod qisqa — `preferred_locale`
  10 belgi. Qonun 2027-yil 22-apreldan kuchga kiradi. Til tanlashda o'zbek
  variantlari yozuvi qavsda emas, BELGIDA (`LanguageSwitcher`). Guard:
  `i18n/new-alphabet.spec.ts`.
- **Shrift — matn Inter, faqat «Cleanet» logotipi Plus Jakarta Sans**
  (`--font-sans` / `font-brand`, `index.css`; 2026-11-18 kelishilgan).
  Jakarta'da oddiy kirill harflari YO'Q: ruscha matn tizim shriftiga
  tushar, o'zbek kirilida bitta so'z ikki shriftda chiqardi (Chrome
  tekshiruvi: 24 belgidan 18 tasi tizim shriftida). `font-brand` ni
  tarjima qilinadigan yoki bazadagi nomga (korxona nomi) qo'yma — u ham
  kirill bo'lishi mumkin. Yorliq brend qatori (`BRAND_FONT`) va mobil ham
  Inter; mobilda Jakarta umuman yo'q. Mobil shriftni og'irlik yo'lidan
  import qiladi (`@expo-google-fonts/inter/400Regular`) — paket ildizidan
  olinsa 18 ta TTF (6 MB) ilovaga qo'shiladi.
- Mavjud komponentlarni (Card/MetricCard/Table) qayta ishlat — yangi variant yaratma.
- **Izoh / ogohlantirish — FAQAT `InfoCallout`** (`components/common`,
  `tone`: `info` | `warning` | `primary`, ixtiyoriy `title` va `icon`).
  Qo'lda sariq/havorang `<p>`/`<div>` chizma: 30 dan ortiq joyda har biri
  o'z padding, burchak va rangi bilan turardi va bitta oynada ikki xil
  ogohlantirish yonma-yon ko'rinardi. Ichida tugma/ro'yxat bor AMAL bloki
  (topshirish, Click to'lov) izoh emas — u bundan mustasno. Guard:
  `components/common/info-callout-usage.spec.ts`.
  OYNA ichida `InfoCallout` o'zi IXCHAM (`useInDialog()` → kichik ikonka,
  `text-xs`, soyasiz) — sahifa o'lchami oynada kattalik qilardi. Oynaga
  alohida `className` bilan o'lcham berma; majburan kerak bo'lsa `size`.

- **Sozlama sahifasida saqlash — `UnsavedChangesBar`** (`components/common`):
  o'zgarish bo'lsa ekran pastida yopishib turadi. Umumiy forma ichidagi
  kartaga O'Z «Saqlash» tugmasini qo'yma — alohida endpointli bo'lsa ham
  formaning maydoni qil va sahifa saqlashida chaqir (`DispatchSettingsCard`
  → `handleCompanySave`). Ilgari «Ish qoidalari»da ikki xil saqlash bor edi:
  taqsimlash kartasidagi tugma bosilsa sahifadagi boshqa o'zgarishlar
  saqlanmay qolardi, pastdagi tugma esa 23 karta ostida ko'rinmasdi.

- **«Ish qoidalari» — besh BO'LIM** (`components/settings/WorkRulesSections.tsx`):
  Kim nima qiladi · Buyurtma va muddatlar · Sexdagi joylar · Nazorat · Logistika,
  tepada yopishgan tanlov. Yangi kartani O'Z mavzusi bo'limiga qo'y, ro'yxat
  oxiriga emas — ilgari 20+ karta qo'shilgan vaqti bo'yicha aralash turardi.

- **«Mijoz boti» — to'rt BO'LIM, bir vaqtda bittasi** (`customer-bot-sections.ts`,
  URL `?section=`; foydalanuvchi bilan kelishilgan, 2026-11-17): Ulanish (token,
  username, holat; yo'riqnoma faqat ulanmagan botda) · Mijoz ko'radi
  (salomlashuv, bot tavsifi, ishlarimiz) · Buyurtma va vaqt (imkoniyatlar, ish
  vaqti; sex ish kunlari va xizmat hududi — «Ish qoidalari» dagi ma'lumotning
  qisqa ko'rinishi va havola, ikkinchi nusxa EMAS) · AI sotuvchi (faqat
  o'chirgich va «AI suhbatlarni ko'rish» — izoh faqat amal kerak bo'lsa,
  foydalanuvchi «izohlar ko'payib ketdi» degan; narx qoidasida tanlov YO'Q: «narx aytmasin, «Narxlar» ga
  yo'naltirsin» varianti olib tashlangan, o'sha narxlar botda baribir ochiq,
  rahbar «nega tanlov?» degan, 2026-11-18; «AI biladigan
  narsalar»: xizmat tavsiflari holati va savol-javoblar, «qanday ishlaydi»
  misoli bilan — AI javobni so'zma-so'z ko'chirmaydi, ma'nosini mijoz tilida
  aytadi). Tepada bot holati BITTA qatorda (`CustomerBotStatusLine`). Forma
  bitta — bo'lim almashsa o'zgarish qoladi, «Saqlash» `UnsavedChangesBar`.
  Ilgari hammasi ~4 500 px bitta ustunda, token kartasi ikki nusxada edi.
  Yangi kartani o'z bo'limiga qo'y.
- **«AI suhbatlar» alohida sahifa EMAS** (2026-11-19 dan): botdagi AI suhbati
  — «Murojaatlar» dagi murojaatning tarixi (pastda «Murojaatlar — mijoz bilan
  ishlashning BITTA joyi»). `/bot-conversations` → `/order-requests?channel=telegram`.

- **Faqat ikonkali tugma — `HintTooltip`** (`components/common`): hoverda
  tugma nima qilishini aytadi («Ochish», «Yig'ish», «Nuqson rasmi»).
  Brauzerning `title` i kech chiqadi va uslubsiz, `aria-label` esa faqat
  ekran o'quvchiga — foydalanuvchi «bunday narsalarga nega tooltip
  qo'yilmaydi?» deb so'ragan. `aria-label` ham qoladi (mobil/klaviatura).

- **Tafsilot sahifasi — BITTA andoza** (`components/common/DetailPage.tsx`,
  2026-11-28 kelishilgan; chizma claude.ai/artifact/7S8FVxr8b6x4WnAt74f3c4,
  «Umumiy andoza»). Bitta yozuv sahifasi (mijoz, xodim, mashina, kassa,
  e'lon…) va uning tahrir formasi: `DetailHeader` — «← Ro'yxat nomi» havolasi
  sarlavha USTIDA, identitet (rasm/ikonka, sarlavha, holat belgilari —
  `DetailStatus`, ikonkali faktlar — `DetailFact`), o'ngda bitta asosiy tugma
  + «⋯»; keyin ixtiyoriy xulosa qatori; `DetailLayout` (chapda bo'limlar,
  o'ngda «Ma'lumot» — `DetailFacts`); har bo'lim `DetailSection` (ikonka, nom,
  bir qator izoh). Formada 2–4 variantli savol — `ChoiceCards` (izohli
  kartalar), saqlash pastda yopishgan. Ilgari «Orqaga» beshta sahifada besh
  xil joyda edi (o'ngdagi tugma, sarlavha yonidagi kvadrat, rangsiz tugma) —
  qaytarma. Buyurtma sahifasi — andozaning namunasi (o'zi yozilgan). Yangi
  tafsilot sahifasi yozsang shu qismlardan qur va guard ro'yxatiga qo'sh:
  `components/common/detail-page.spec.ts`. Sarlavhali ichki kartalar ham
  `DetailSection` (Yo'qotish ishi, Buyum, Xodim, Mijoz); qo'lda
  `Card` + `CardHeader` + `CardTitle` bo'lim yozma. Istisno — buyumdagi
  yuvish/qadoqlash jamoasi kartasi (o'z rangli sarlavhasi bor).

- **Holat rasmlari — `SceneIllustration`** (`components/illustrations`,
  2026-11-19 kelishilgan: buyumlar hajmli, xodimlar personaj, kod bilan
  chizilgan SVG, kutubxonasiz). Rasm HAQIQATGA mos bo'lishi shart — qaysi
  holatda qaysi rasm, qaror BITTA sof faylda (`scene-rules.ts`): «kun
  tugadi» faqat bugun ish qilgan haydovchiga, toza gilam faqat bugun yuvilgan
  sexga, to'la javon faqat omborda buyum bo'lsa, oy faqat kechqurun (Toshkent).
  Hozir: haydovchi «Hozir» bo'sh holati (manzil yo'q, mashinada gilam bo'lsa —
  yuklangan mashina `vanLoaded`) va to'xtash/sexga qaytish, yuvish
  navbati, ombor bo'limlari (`EmptyState` / `PaginatedListView`
  `emptyIllustration`), Kabinetda «yuvilmoqda» va «yo'lda». Jadval, moliya,
  sozlama va muammolar ro'yxatiga rasm QO'YILMAYDI. Umumiy bo'sh holat —
  `EmptyState` o'zi rasm chizadi — SAHIFA VAZIFASIDAN (foydalanuvchi: «hamma
  joyda bir xil savat bo'lmasin», «Chiqim ham, kassa ham bir xil»): manzil →
  soha (`emptyDomainFor`, har soha O'Z rasmi — guard): chiqim — chek, kirim —
  xazina, kassa — kassa apparati, maosh — konvert, qarz — daftar, topshirish —
  ikki odam, qo'ng'iroq — garnitura (faqat jurnal/telefoniya), sifat
  qo'ng'iroqlari — yulduzli varaq, shikoyatlar — qalqon, davomat — kalendar, jurnal — qalqon,
  xizmat — narx yorlig'i, qoidalar — kitob, buyurtma —
  varaq, murojaat — telefon, mijoz — odamlar, pul — hamyon, xodim — beyj,
  mashina — turargoh, yo'qotish — qalqon, hisobot — grafik …), `SearchX`/
  `ListFilter` — lupa ostida shu sohaning buyumi, `Lock` — ikonka. Yangi
  sahifa bo'limi — `DOMAIN_PREFIXES` ga yoz; «topilmadi» — `scene="notFound"`,
  xarita — `mapEmpty`. **Rasm BO'LIM va HOLATdan, sahifa yo'lidan emas
  (2026-11-22, rahbar: «hamma joyda bir xil rasm — sahifa qism holatdan nimani
  ko'rsatishidan kelib chiqib chizilmayapti»):** bitta ota yo'l ostidagi
  bo'limlar ham O'Z domeni (`/follow-ups/quality` → `quality`,
  `/follow-ups/complaints` → `complaints`, `…/quality-results` → `reports`);
  «tanlang» holati — o'sha panelda NIMA ochilishiga mos: yozishma → `pickChat`
  (Murojaatlar), karta/ish → `pickItem` (Shikoyatlar); bo'sh ro'yxat va
  tanlanmagan panel yonma-yon bo'lsa — bittasida rasm, ikkinchisida matn.
  Yangi bo'lim yoki panel qo'shsang rasmni shu savol bilan tanla: «bu yerda
  hozir nima YO'Q yoki nima kutilyapti?». **Yuklanish ham shu qoida bilan**
  (rahbar: «chat bo'lsa chatga mos loading qo'y»): ro'yxat — qator shaklidagi
  skelet (`InboxListLoading`, o'lchami `RequestRow` bilan bir — sakramaydi),
  yozishma — chap/o'ng pufakchalar (`ChatThreadLoading`), ish joyi —
  sarlavha + chat + o'ng ustun (`RequestWorkspaceLoading`); yolg'iz «…» yoki
  umumiy «Ma'lumot yuklanmoqda» kichik panelga qo'yilmaydi. Sahifada qo'lda
  `<Skeleton>` taqiqlangan (guard) — shakl komponenti `components/` da. Bo'sh holatni qo'lda chizma (punktir quti), `EmptyState`
  ishlat. Mavjud bo'lmagan manzil — `NotFoundPage` (jim yo'naltirish emas). Tugagan holat bir marta,
  davom etayotgan jarayon sekin takrorlanadi (`ill-*` CSS, «kamroq harakat»da
  harakatsiz). Yangi sahna — `SCENES`, qaror funksiyasi va testi.
  **Bosh sahifadagi yashil karta** (`DashboardHero` → `scene`: keng ekranda
  o'ngda katta, telefonda — va `aside` bo'lsa planshetda — sarlavha yonida KICHIK
  nusxa, tugmalar birinchi ekranda qolsin) — har rolning PERSONAJI va yonida o'z buyumlari
  (foydalanuvchi «faqat element qo'yib qo'yma, personaj yarat» degan; buyumning
  o'zi rad etilgan). Personaj BITTA komponentdan (`Character`: kontur, kiyim,
  bosh kiyimi, qo'llar, qo'ldagi buyum) — rahbar `heroOwner` (kostyum, grafik),
  operator `heroOperator` (garnitura, xabarlar), kassir `heroCashier` (jilet,
  pul, kassa), haydovchi `heroDriver` (kepka, mashina), yuvuvchi `heroWasher`
  (kaska, cho'tka, gilam), joyida yuvuvchi `heroOnSite` (uy, chelak), qadoqlovchi
  `heroPackager` (fartuk, javon), super admin `heroPlatform` (noutbuk, korxonalar).
  Uslub — VAZMIN yarim-yassi (foydalanuvchi uch namunadan tanlagan, 2026-11-20):
  kontur YO'Q, hajm yumshoq soya bilan, gavda odam nisbatida, kiyim ranglari
  bitta oilada + bitta urg'u. Qalin konturli, katta boshli variant «multfilmga
  o'xshab ketgan», faqat chiziqli variant qorong'i (och yashil) kartada
  ko'rinmagani uchun rad etilgan. Yashil belgilar oq doirada — qorong'i
  mavzuda yashil fonga qo'shilmasin.
  Bu rol RASMI (holat emas) — ma'lumotga bog'liq hukm yo'q.
  Karta foni yorug'da to'q, qorong'ida och yashil: rasm qismlari ikkalasida ham
  ko'rinsin (kassa korpusi oq — yashil korpus fonga qo'shilib ketgan). Headless
  skrinshotda bir martalik animatsiya boshlang'ich kadrda qolib ketishi mumkin —
  `prefers-reduced-motion` bilan tekshir.
  Guard: `components/illustrations/scene-rules.spec.ts`.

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

## Korxona sozlaydigan amal huquqlari

Ba'zi amallarda rollar ro'yxati **korxona sozlamasidan** olinadi — turli
korxonada ish turlicha taqsimlanadi (sexga qabulni birida qadoqlovchi, birida
yuvuvchi qiladi).

**Yagona manba:** `backend/src/common/permissions/action-permissions.ts`
(`COMPANY_ACTION_CATALOG`). Har amalda `defaultRoles` (sozlanmagan korxona) va
`assignableRoles` (sozlamada tanlash mumkin bo'lgan rollar). **Korxona rahbari
har doim ruxsatli** — u ro'yxatda saqlanmaydi, `resolveActionRoles` qo'shadi.
Saqlash: `companies.action_permissions` (JSONB). Bo'sh massiv = «faqat rahbar»,
kalitning yo'qligi = «default rollar».

**Yangi amal qo'shsang, TO'RTALASINI ham ulash shart** (aks holda ruxsat yarim
ishlaydi):
1. Endpoint — `@Roles(...)` o'rniga `@RequiresAction(...)` + controllerda
   `ActionPermissionGuard`. Menyuni yashirish himoya EMAS.
2. Frontend menyu/marshrut — `lib/role-access.ts` (`canDoAction`, perms
   parametri `/companies/branding` dan keladi).
3. Bildirishnoma qabul qiluvchilari — `notification-recipients.service.ts`
   (`companyPermissions.rolesFor`), aks holda ruxsat berilgan xodimga xabar
   bormaydi.
4. AI bilim bazasi — `knowledge/index.ts` da «kim qila oladi» matni.

Sozlamalar UI: «Sozlamalar → Ish qoidalari». O'zgarish domain audit'ga tushadi.

**Menejer — NAZORAT, huquqlari sakkiz o'chirgichda** (`MANAGER_PERMISSION_GROUPS`,
«Sozlamalar → Ish qoidalari → Menejer huquqlari», foydalanuvchi bilan kelishilgan,
2026-11-09). Ko'rish doim ochiq, har YOZISH amali standartda o'chiq va lavozim
bo'yicha yoqiladi. Sex ishi (yuvish/qadoqlash) va pul amallari umuman yo'q.
- `@ManagerGate(action)` (`requires-action.decorator.ts`) `@Roles` yonida turadi va
  FAQAT menejerni tekshiradi — operator va boshqalar o'zgarmaydi. Controllerda
  `ActionPermissionGuard` bo'lishi shart. Beshta amal (`manager_*`) katalogda, qolgan
  to'qqiztasi mavjud amallar (qabul, ombor, shoshilinch …): ularda boshqa rollar «Kim nima
  qiladi» LAVOZIM kartalarida (`ActionPermissionMatrix`; amal × rol jadvali «juda sodda» deb
  rad etilgan; menejer kartasi ATAYLAB yo'q), menejer FAQAT «Menejer huquqlari» kartasida.
- Ekran: `managerMay` (`role-access.ts`), tugmalar — `useManagerAccess()`.
- Maosh o'chiq bo'lsa summa serverdan chiqmaydi (`stripStaffPay`, «Xodimlar» hisoboti).
- Yangi yozish endpointi menejerga ochilsa `@ManagerGate` qo'y yoki sababi bilan
  `NOT_GATED` ga yoz. Guard: `common/permissions/manager-permissions.spec.ts` (hamma
  controllerni o'qiydi), frontend `action-permissions-sync.spec.ts` (guruhlar bir xil).

**Sozlanadigan amalda ROL NOMINI matnga yozma (MUHIM).** «Qadoqlovchi
omborga joylashtirishini kutmoqda» — yolg'on: omborga kim qo'yishi
`WAREHOUSE_PLACE` sozlamasidan keladi va u korxonada yuvuvchi ham,
rahbar ham bo'lishi mumkin. Matn ROLSIZ yozilsin: «Buyurtma omborga
joylashtirilishi kutilmoqda». Bu holat/hint/bildirishnoma misollariga
ham taalluqli. Rolga bog'liq bo'lmagan matn (masalan «Yuvuvchi hozir
yuvyapti» — yuvish roli sozlanmaydi) bundan mustasno.

**Ombor va berib yuborish — BITTA amal:** `WAREHOUSE_DISPATCH`
(`warehouse_dispatch`). Qamrovi: omborga joylashtirish, sexdan
haydovchiga/mijozga berish, mijoz o'zi olib ketishini tasdiqlash.
Ilgari `warehouse_place` va `dispatch_confirm` alohida edi va ular
ajralib qolsa yarim ishlaydigan huquq chiqardi — odam javonga qo'ya
olardi-yu, o'sha buyumni berib yubora olmasdi. Sexga qabul
(`INTAKE_CONFIRM`) alohida qoladi: u oqimning boshqa uchida.

Migratsiya: `1790100000000-MergeWarehouseDispatchAction` — eski ikkala
JSONB kalitini BIRLASHMA (union) bo'yicha qo'shadi, kesishma emas:
kesishma olinsa mavjud xodimlar huquqdan ayrilar va ish to'xtardi.
Eski kodlar (`warehouse_place`, `dispatch_confirm`) faqat NAZORAT
JURNALIDA qoladi — `audit-format.ts` ularning nomini o'qiy olishi kerak,
shuning uchun tarjimalari o'chirilmagan.

**REJALASHTIRISH buyumni ombordan OLIB QO'YMAYDI (MUHIM).** Operator
yetkazishni rejalashtirganda holat `ready_for_delivery` ga o'tadi, lekin
gilam hali JAVONDA: uni sexdan beruvchi keyinroq olib chiqadi. Shuning
uchun:
- «Omborda» bo'limi holatga emas, JISMONIY holatga qaraydi —
  `warehouse_location IS NOT NULL AND workshop_released_at IS NULL`.
  Aks holda buyurtma ombordan darrov yo'qolar va ombor xodimi javonda
  nima turganini ko'rmasdi. Sonlar ham shu qoida bilan.
- `RETRIEVED_FROM_STORAGE` hodisasi rejalashtirishda EMAS, sexdan
  berishda (`workshopReleasedAt`) yoziladi — buyum aynan o'shanda
  javondan olinadi.
- Kartada «Yetkazish rejalashtirilgan — sexdan berilguncha omborda
  turadi» deb yoziladi, ya'ni ombor xodimidan boshqa amal kutilmaydi.
- Rejalashtirish oynasining izohi ham shuni aytadi
  (`tasks.warehouse.scheduleHint`): «buyum omborda qoladi — haydovchi
  kelganda sexdan beriladi». Ikkala matnda «javon» emas, OMBOR deyiladi:
  «javon» tizimda qadoqlash javoni ham (`packaging_rack`), ya'ni ombor
  haqidagi jumlada u ikkinchi ma'no berib, buyum qayerda turganini
  noaniq qilardi. Ilgari u yerda «buyurtma ombordan
  chiqariladi» deb yozilgan edi — oyna yopilishi bilan bajarilgan ish
  haqidagi yolg'on xabar: gilam hali javonda, uni keyinroq boshqa odam
  olib chiqadi. Matnda rol nomlanmaydi (`WAREHOUSE_DISPATCH` sozlamasi).

**Ombor sahifasi — IKKI BO'LIM, aralashmaydi.** `pending_storage` («Omborga
qo'yish» — bajariladigan navbat, sidebar badge'i shuni sanaydi) va
`in_storage` («Omborda» — javondagi zaxira, mijoz so'raganda yetkazish
rejalashtiriladi) alohida bo'limlar. Odatiy bo'lim — qo'yish navbati.
Ilgari ikkalasi bitta ro'yxatda aralashib turardi va faqat «Holat»
dropdown'i bilan ajratilardi: odam qaysi qatorni qo'yishi kerakligini
kartani o'qib chiqmaguncha bilmasdi. Joylashtiruvchida bo'lim tanlash
yo'q — uning ishi faqat qo'yish.

Bo'lim sonlari (`GET /orders/warehouse/counts` → `pendingStorage`,
`inStorage`) holat filtridan MUSTAQIL hisoblanadi, muddat sonlari
(`overdue/today/upcoming`) esa tanlangan bo'lim ICHIDA — aks holda
bo'limni almashtirish ikkinchisining sonini ham o'zgartirib yuborardi.

**Ikkala bo'lim ham sahifani ocha oladigan HAR KIMGA ko'rinadi.** Javonga
qo'ygan odam o'sha javondan buyumni topishi ham kerak; uni faqat «qo'yish»
navbatiga qamash — omborni boshqaradigan odamga omborni ko'rsatmaslik
demakdir. Ilgari qamov ROL bo'yicha edi (`role === 'packager'`), holbuki
huquq SOZLAMADAN keladi: bir xil huquqli yuvuvchi ikkala bo'limni ko'rar,
sozlamada belgilangan qadoqlovchi esa bo'sh sahifaga tushib qolardi.
Guard: `frontend/src/pages/warehouse-sections.spec.ts`.

## Buyum yorlig'i (QR) — yoqilsa MAJBURIY

Ekrandagi so'z doim «buyum», «gilam» emas: ko'rpa va parda ham yorliq oladi.

`companies.item_labels_enabled` (default o'chiq; o'chiqda oqim o'zgarmaydi).
Buyum `item_labels_enabled_at` dan KEYIN qo'lga tegsa ishlaydi: buyurtma
undan keyin ochilgan, gilam undan keyin olingan yoki hali sexga yetmagan
(mijozda / mashinada, `picked_up_at` bo'sh) — sexga kirgan eskilari qotib
qolmasin (`OrderLabelService.required`, taqqoslash bazada: `created_at`
mintaqasiz). Faqat «ochilgan sana» qaralganda yoqishdan oldin ochilgan, hali
mijoz uyidagi buyurtmada yorliq chiqmas edi (foydalanuvchi topgan). Haydovchi
kartasida yorliq bloki «Mashinada» bosqichida ham turadi.

**«Kodsiz davom etish» YO'Q va qaytarilmasin** (foydalanuvchi rad etgan:
yuvilmagan gilam «yuvildi» bo'lib ketardi). QR shikastlansa yorliqdagi kod
kiritiladi. Bu kod `short_id` EMAS: `short_id` ekranda ko'rinadi, uni yozish
gilam qo'lda ekanini isbotlamaydi. `order_items.label_code` — tasodifiy, 6
belgi, `select: false`, faqat chop etishda qaytadi; QR ichida faqat shu kod
(ism va telefon yorliqda matn). Usul (`scan` / `manual`), chop etish, xato kod
— `item_label_events`. Skaner klaviaturadek yozadi, usul tezlikdan aniqlanadi
va FAQAT izga yoziladi. Kod maydonida `Tasdiqlash` tugmasi va natija maydon ostida (faqat
Enter bilan yuborish foydalanuvchiga ko'rinmagan); xatoda qo'lda yozilgan kod qoladi. Xato kod chegarasi — korxona sozlamasi (`item_label_bad_limit`, 0 = o'chiq; `item_label_bad_window_minutes`, default 10 va 10), foydalanuvchi so'ragan.

Yorliq BIR MARTA va HAMMASI birga chiqadi; qayta chop etish BITTALAB va HAR
DOIM YANGI kod bilan (`reissue`), eski kod o'ladi — bir kodli ikki yorliq boshqa
gilamga yopishib ketardi. Ikki xil tugma («Qayta chop etish» / «Yangi yorliq»)
foydalanuvchini chalkashtirgani uchun birlashtirilgan. Birinchi qabulda
skanerlanmagan gilamda bu oddiy ish (`canReprintFreely`, printer xatosi), aks
holda `ITEM_LABEL_REISSUE` (default rahbar + menejer) va sabab — ruxsat holatga
bog'liq, shuning uchun servisda. Bildirishnoma yo'q, qabul qiluvchilar ro'yxati
kerak emas. Skanerlangan gilamni «Kelmadi» qilib bo'lmaydi (server ham),
chiqib ketgan gilam yorlig'i xato beradi (`labelScanProblem`). Yorliqda «1/4»
YO'Q: gilam kelmasa yoki qo'shilsa qog'ozdagi son yolg'on qolardi.

Haydovchi yorliqni MIJOZ UYIDA chiqaradi (`ItemLabelChecklist stage="pickup"`,
`assertCanLabel`: faqat o'z buyurtmasi, sexga topshirguncha) va yopishtiradi —
SKANERLAMAYDI (foydalanuvchi «maqsadi nima?» deb rad etgan: qo'ldagi yorliqni ham
skanerlash mumkin, ya'ni isbot emas; isbot — sexga qabuldagi skaner; `pickup-scan`
endpointi qoldi, ekranda yo'q). Buzilgan yorliq — buyum qatoridagi «⋯» → «Yorliqni
qayta chop etish» (bittalab, yangi kod), «Mashinada» bosqichida ham. Tizim printer qog'oz
chiqarganini BILMAYDI (faqat chop etish yuborilganini), shuning uchun chop etishdan
keyin «Yorliqlar chiqdimi?» so'raladi: «Qayta chop etish» — hammasi yangi kod bilan. «Mashinaga oldim» —
har buyum yorlig'i CHOP ETILGAN yoki «Printer ishlamadi» sabab bilan aytilgan (`assertPickupReady`,
`label_skipped_at`, `POST /labels/skip`): ish mijoz oldida to'xtamaydi, marker
bilan belgilanadi, yorliqsiz buyum baribir sexga qabuldan o'tmaydi. Chop etish
hozir brauzer oynasi orqali — yagona ulanish nuqtasi `printItemLabels`, ko'chma
printer shu yerga ulanadi. Web birinchi (foydalanuvchi qarori, mobil keyin).

**Ikki yorliq.** Birinchisi (qabul): korxona, `short_id`, QR, mijoz, telefon, buyum,
o'lcham — son va narx YO'Q, ular hali o'zgaradi. Yakuniy (qadoqlash tugagach o'zi
chiqadi, `finalLabel`, `final_label_at`): shu qatorlar ustiga `5/6`, narx va summa;
kod YANGILANADI, keyingi bosqichlar qadoq ustidagini skanerlaydi, eski yorliq
ichkarida qoladi. Joylashuv uch qavat: tepada brend (o'ngda «5/6»), o'rtada QR + katta
№ + mijoz (qabulda telefon ham) + «Qabul sanasi» («Olingan» noaniq deb rad etilgan) (`picked_up_at`; mijoz uyida chop
etilganda hali bo'sh — o'sha payt), pastda chiziq ostida BUYUM nomi va o'lcham, yakuniy
yorliqda narx HISOBI («6 m² × 15 000 so'm» — yolg'iz «Narx: 15 000» tushunarsiz deb rad
etilgan) va ramkada «Summa». Buyum nomi xizmat nomidan (`itemNameFromService`: «Gilam
yuvish» → «Gilam»). Brend qatori ilova shrifti Inter 800 da (`BRAND_FONT`; Arial «oddiy» edi, Jakarta kirill nomni aralashtirardi),
chop etish shriftni kutadi (internetsiz 1,5 s dan keyin Arial). Har yorliqda korxona logosi va nomi (telefon kerak emas — foydalanuvchi). Logo
termoprinterda oq-qora chiqadi.

**Buyurtma CHEKI (58×60)**: tepada «Mijoz» va «Chek sanasi» YORLIQLI qatorlarda («Ism ·
sana» bitta qatorda — qaysi sana ekani tushunarsiz deb rad etilgan); xizmat sarlavhasi buyum nomi va soni bilan («Gilam · 3 ta»),
ostida NARX bo'yicha qatorlar («2 ta · 12 m² × 15 000 … 180 000», «1 ta · 6 m² × 20 000 …») —
gilamlar har xil narxda yuviladi, bitta «18 m²» narxni yashirardi (rad etilgan); joy
yetmasa ko'p narxli xizmat bitta qatorga, keyin «Yana N ta xizmat» (`summaryLinesHtml`), chegirma MANBASI bilan — `customerDiscountLines`: «Chegirma 10%», «Chegirma»
(summa), «Qo'shimcha chegirma» (kechish; foydalanuvchi tanlagan nom). Bot va kabinet ham
shu funksiyadan (avval bitta «Chegirma» edi — manbasi bilinmasdi). To'lov usuli
(«To‘landi (naqd)»), sana va soat, ramkada «To‘lash kerak». Chek so'zlari (foydalanuvchi
«content juda yomon» degan): «Xizmatlar» (chegirmagacha), «Jami to‘lov», «To‘landi», «To‘lash
kerak» — «Jami / To'lanadi / Qoldiq» rad etilgan. Sana «3-noyabr 2026» (`printDate`), tutuq
belgisi bitta (`typeset`: bazadagi «Ko'rpa» → «Ko‘rpa»).
**Buyurtma yorlig'i** — sexdan BERISHDA (raqamlar eng yangi paytda; qadoqda emas: keyin
to'lov/kechish o'zgartirardi), bitta, bir qadoqqa: buyum yorlig'i uslubida «№ 12» va «3 ta buyum», mijoz,
uzuq chiziq ostida Xizmatlar va Chegirma (faqat bo'lsa), Jami to‘lov, To‘landi (so'msiz),
pastda ramkada katta «To‘lash kerak … so‘m» yoki «To'liq to'langan» — haydovchi shuni oladi.
Birinchi variant (oddiy ro'yxat, ikki qalin qator) «umuman yoqmadi» deb rad etilgan. Raqamlar bot bilan BIR qoida
(`customerTotals` + `withPendingWaivers`: kechish ham «Chegirma»). `GET
/orders/:id/labels/order-summary`, berish/mijoz olib ketishda o'zi chiqadi, kartada qayta
chop etish. Buyumlar ro'yxati sig'maydi — har buyum narxi o'z yorlig'ida.
Sozlamalarda «Namunani ko'rish» (`LabelPreviewButton`) — uchala yorliq, sinab chop etish.

**Bosqichlar — ISBOT** (`order_items.label_proofs` JSONB: bosqich → vaqt, 15 daqiqa,
`POST /orders/:id/labels/proof`): yuvish va qadoqlash BOSHI (buyum bo'yicha; TUGATISHDA skaner yo'q — buyum o'sha odamning qo'lida, qadoq yopilganda eski yorliq ichida qoladi; foydalanuvchi bilan kelishilgan),
ombor, sexdan berish, mijozga topshirish (buyurtma bo'yicha). Tekshiruv SERVERDA —
`assertItemProof` / `assertOrderProof`; `updateItemStatus` da ham
(`proofStepForStatus`), aks holda `PATCH items/:id/status` skanersiz o'tardi.
Ekranda `useLabelGate`: skaner tugma OLDIDAN, tasdiq oynasi KEYIN (ochiq oyna ichida
kod maydoni fokus olmasdi). Yorliqsiz eski buyum va `required` emas buyurtma tegilmaydi.
Yangi amal qo'shsang: bosqich, server tekshiruvi, `useLabelGate`, `itemLabels.step.*`.
Sexdan berish IKKI tomonlama: sex `dispatch`, haydovchi `load`, har biri o'zi
(`assertReleaseProof`). Bitta tomon skaneri foydalanuvchi tomonidan rad etilgan: «berdim» deb
aldash mumkin edi; gilam yo'qolsa aynan ikki qayddan kimda ekani bilinadi.

**Sexga qabulda O'QISH va QABUL alohida** (foydalanuvchi so'ragan): kod
o'qilsa `POST /orders/:id/labels/intake-check` HECH NARSA yozmaydi, ekranda
buyum KARTASI (№, nom, o'lcham — yorliq bilan bir funksiya `itemMeasure`,
mijoz) va ikki tugma: «Ha, shu buyum» (`intake-scan`, USB skanerda bo'sh
maydonda Enter) va «Mos emas» (`intake-mismatch` — iz `mismatch`, qabul YO'Q;
yangi yorliq chop etish taklif qilinadi). Boshqa buyurtma, allaqachon qabul
qilingan, qabul kutmayotgan buyum — xato emas, alohida karta. Qaror kutilganda
kamera o'qimaydi (`paused`), kamera panelida «Qolganlar» ro'yxati, ovoz
`scanSound`. UI: `use-intake-review.ts`, `IntakeScanReview.tsx`.
**Keyingi bosqichlarda (`useLabelGate`) «Ha» YO'Q — ataylab:** yorliq qabulda
tekshirilgan, 12 buyumda 12 ortiqcha bosish bo'lardi. `proof-check`
(yozmaydi) → mos bo'lsa darhol `proof` va 5 soniya «№ … skanerlandi · Xato
edi» (`proof/undo`, iz `proof_undo`); boshqa buyurtma / boshqa buyum
(`wrong_item`) / chiqib ketgan buyum — skaner to'xtaydi (`ScanStopCard`,
qabul bilan bitta). «Allaqachon» — to'siq emas (ramkada qolgan yorliq).
Begona QR serverga bormaydi va xato urinishga SANALMAYDI (`isLabelCode`).
**Isbot BIR MARTALIK** (`assertItemProof` / `assertOrderProof` →
`consumeProofs`), ekran ham har amal oldidan YANGIDAN so'raydi (oldingi
urinishning `proofSteps` i hisobga olinmaydi). Ilgari isbot 15 daqiqa qayta
ishlatilardi: yuvish bekor qilinib qayta boshlansa skanersiz o'tardi.
Sexga qabul to'sig'i — `assertIntakeReady` (`confirmIntake`), belgi
`intake_scanned_at` qabuldan keyin tozalanadi: qaytgan gilam qayta skanerlanadi.
UI: `ItemLabelChecklist` (umumiy holat, chop etish, skaner; gilamlar ro'yxati unda YO'Q — bitta gilam ikki joyda turardi) + `ItemLabelRowControls` («Buyumlar» qatorida badge va «⋯» menyusi: qayta chop etish, «Kelmadi»), `ItemScanButton` (sarlavha — skanerdan keyin buyurtmaga OTMAYDI: `ItemFoundDialog` buyum nima, TIZIM bo'yicha qayerda va kimda ekanini aytadi — tugma nomi «Buyumni tekshirish», «topish» EMAS: buyum skanerlovchining qo'lida, foydalanuvchi «topish» nomini noto'g'ri deb ko'rsatgan; «Tizim bo'yicha» yozuv jismoniy joydan farq qilsa adashgan buyum ko'rinadi, keyin «Buyum sahifasi» / «Buyurtmani ochish»; qaror sof `resolveItemWhereabouts` — status emas, jismoniy belgilar: mashinada, javonda, omborda, sexdan chiqqan; guard `item-whereabouts.spec.ts`),
`printItemLabels` (58×60 mm — chek sig'sin deb 58×40 dan o'tilgan, brauzer chop etishi; tepada OQ fonda logo va korxona nomi (qora tasma va telefon rad etilgan); chapda katta QR + kod; o'ngda katta `short_id` va YORLIQLI qatorlar — ustma-ust taxlangan variant «juda xunuk» deb rad etilgan; raqam oldida «№» (nima ekani bilinsin); o'lchamda maydon ham «2 × 3 = 6 m²» (birlik bir marta — «2x3 m = 6 m²» ortiqcha deb rad etilgan); «Mijoz:», «Tel:», «Buyum:», birlikka qarab «2 × 3 = 6 m²» / «Soni: 1 dona» / «Og'irligi: 5 kg», foydalanuvchi shunday so'ragan, qatorlar orasi zich (keng oraliq rad etilgan); faqat qora rang). Telefon: kod maydoni yonidagi kamera
tugmasi (`CameraScanDialog`, `jsqr`) — to'liq ekranli skaner (ramka, yuradigan chiziq, natija, `n / m`, chiroq, «Qo'lda kiritish»; oynadagi kichik video «juda oddiy» deb rad etilgan), ochiq qoladi, kamera faqat HTTPS'da ochiladi. Yorliq hujjatda BOSQICHLAB:
bajarildi: chop etish, haydovchi, qabul, topish. Keyingisi: Bluetooth printerga to'g'ridan-to'g'ri
chop etish, rahbar uchun yorliq izi ekrani.
Guardlar: `orders/item-label-rules.spec.ts`, frontend
`modules/item-labels/item-labels.spec.ts`.

## Olib ketishda SHARTNOMA — imzolangan blankaning rasmi

Haydovchi mijoz uyida mijoz imzolagan shartnomani suratga olib buyurtmaga
biriktiradi (foydalanuvchi bilan kelishilgan: sozlama, yoqilsa majburiy,
HAR buyurtmada, blanka korxonaniki — tizim faqat rasmni saqlaydi).
- Sozlama `companies.pickup_contract_required` (default o'chiq) +
  `pickup_contract_required_at` — undan keyin ochilgan YOKI hali mashinaga
  olinmagan buyurtmaga. «Sozlamalar → Ish qoidalari → Olib
  ketishda shartnoma».
- Rasm — `order_contract_photos` (`bytea`, `select: false`), `/uploads` ga
  HECH QACHON (imzo — shaxsiy hujjat): serverda 1800 px JPEG, EXIF (telefon
  suratidagi joy) o'chiriladi; faqat `GET /orders/:id/contract/:photoId`,
  token bilan, `no-store`, mijozda blob, keshlanmaydi. Ko'pi bilan 5 varaq.
- To'siq — `confirmPickupInVan` → `OrderContractService.assertPickupReady`:
  rasm yoki «Mijoz imzolamadi» (sabab majburiy, `orders.contract_skipped_*`).
  Ish mijoz eshigida to'xtamaydi (yorliqdagi «Printer ishlamadi» naqshi).
  Rasm kelsa «imzolamadi» belgisi tozalanadi.
- Huquq: ko'rish — rahbar, menejer, operator va o'sha buyurtmaning
  haydovchisi; biriktirish/olib tashlash — ofis istalgan payt, haydovchi
  faqat o'z buyurtmasida sexga topshirguncha.
- Jurnal: `contract_attached`, `contract_skipped`.
- UI: `OrderContractCard` (`mode="pickup"` — haydovchi kartasida yorliq
  ro'yxati ostida; `mode="detail"` — buyurtma sahifasida, faqat rasm yoki
  sabab bo'lsa), `useContractBlocked` «Mashinaga oldim» ni o'chiradi;
  kamera — `<input capture="environment">`, yuklashdan oldin brauzerda
  kichraytiriladi. Mobil ilova keyin.
Guard: `orders/order-contract.spec.ts`.

## Sozlanadigan «jismoniy joy» maydonlari

Buyum uch nuqtada qo'lma-qo'l o'tadi va har birida «qayerga qo'yildi» so'raladi.
Bu hamma korxonaga kerak emas, shuning uchun har maydonning rejimi sozlanadi:
**o'chirilgan / ixtiyoriy / majburiy**.

**Yagona manba:** `backend/src/common/settings/field-rules.ts`
(`COMPANY_FIELD_DEFAULTS`). Saqlash: `companies.field_rules` (JSONB).
Defaultlar: `intake_location`, `drying_location`, `packaging_rack` va
`warehouse_location` — hammasi **required** (so‘raladi). Korxona
o‘zi o‘chirishi yoki ixtiyoriy qilishi mumkin.

- Sexdagi joy — `orders.intake_location`, qabulda, **buyurtma** darajasida.
- Javon raqami — `order_items.rack_number`, qadoqlash yakunida, **buyum** darajasida.
- Ombor joyi — `orders.warehouse_location`, omborga joylashtirishda.

### Joylar sxemasi — qadoqlash javoni va quritish joyi

Ikkala sozlama BITTA modelni ulashadi va shuning uchun bitta faylda
turadi (`slot-layouts.ts`): joy kodlari, bandlik, «sxemadan tashqarida»
qoidasi va tanlov komponenti (`SlotPicker`) umumiy. Ikki nusxa qilib
yozilsa ular ajralib ketardi.

#### Qadoqlash javoni

Javon raqami erkin matn bo'lganda har qadoqlovchi o'zicha yozardi
(«2-qator», «2 qator», «II»), buyumni izlagan odam esa qaysi yozuv qaysi
javon ekanini taxmin qilardi. Endi korxona javonini bir marta
ta'riflaydi (`companies.packaging_racks`, JSONB), qadoqlovchi esa tayyor
joylardan BIRINI tanlaydi.

**Javon ikki xil bo'ladi va rejim SOZLANADI** (`mode`):

| Rejim | Sozlama | Joy kodi |
|---|---|---|
| `grid` — matritsa (**DEFAULT**) | `{rows, columns}` — 3×4 = 12 joy | A1, A2 … C4 |
| `linear` — chiziqli | `{rows}` = joylar soni (`columns` doim 1) | A, B, C … |

Matritsada qator harf bilan belgilanadi: «3-2» kabi ikki raqamli kod
qaysi biri qator ekanini ko'rsatmaydi. Chiziqli javonda esa QATOR
tushunchasi YO'Q, shuning uchun kodda raqam ham bo'lmaydi — «A1» deyish
mavjud bo'lmagan o'lchamni o'ylab topish bo'lardi. Shu sababdan
`normalizeRackSlot` har rejimda o'z shaklini talab qiladi: chiziqlida
`A1`, matritsada esa yolg'iz `A` rad etiladi.

`mode` kaliti yo'q bo'lsa — `grid`. Sxema kiritilgunga qadar faqat
matritsa bor edi, ya'ni eski yozuvlar avtomatik to'g'ri o'qiladi.

**Yagona manba:** `backend/src/common/settings/slot-layouts.ts`, uning
web/mobil oynasi `frontend/src/modules/orders/utils/slot-layouts.ts`.
Default `rows: 0` = **sxema sozlanmagan**, ya'ni bugungi xatti-harakat:
javon erkin matn bo'lib qolaveradi. Sxemaning O'ZI maydonni majburiy
qilmaydi — majburiylik avvalgidek `field_rules.packaging_rack` dan.

**Ekranda ikki xil chiziladi:** matritsa — qator harfi bilan to'r,
chiziqli — o'raladigan oddiy ro'yxat. Chiziqli javonni ham qator
gutteri bilan chizish mavjud bo'lmagan tuzilmani ko'rsatgan bo'lardi
(`rackSlotRows` chiziqlida ataylab bo'sh massiv qaytaradi, ro'yxat
`rackSlotList` dan keladi).

**Joy BAND bo'lib qolmaydi.** Bitta joyga bir nechta gilam sig'adi,
shuning uchun tanlov to'silmaydi — faqat har joyda hozir nechta buyum
turgani ko'rsatiladi (`GET /orders/packaging-racks`). Sanoq JISMONIY
holat bo'yicha: `RACK_PLACED_STATUSES` (packaged / pending_storage /
ready_for_delivery), buyurtma sexdan chiqarilmagan
(`workshop_released_at IS NULL`) va omborga ko'chirilmagan
(`warehouse_location IS NULL`) — ombor javoni boshqa joy.
`packaging` ataylab sanalmaydi: javon oldindan belgilangan bo'lsa ham
buyum hali qadoqlovchining QO'LIDA, va uni sanash odamga o'z buyumini
«A1 · 1 ta» deb ko'rsatib, joy bandmi degan savolga yolg'on javob
berardi.

**Buyurtma bir NECHTA javonda turishi mumkin.** Katta buyurtma bitta
katakka sig'maydi, shuning uchun navbat javobida IKKI narsa keladi:
- `orderRacks` — buyurtmaning boshqa buyumlari turgan BARCHA javonlar
  (`{code, itemCount}`, joriy buyumsiz). Hammasi to'rda belgilanadi va
  matnda sanab o'tiladi («A1 (2 ta), A2 (3 ta)»). Faqat bittasini
  ko'rsatish buyurtmaning yarmi qayerdaligini yashirib qo'yardi.
- `orderRackNumber` — taklif, ya'ni **OXIRGI qo'yilgan** javon. Birinchi
  qo'yilganini taklif qilish noto'g'ri: buyurtma A1 dan A2 ga ko'chgan
  bo'lsa (A1 to'lgani uchun), odam yana to'lgan javonga yuborilardi.

Taklif tanlab qo'yiladi, lekin **majburlanmaydi** — joy to'lib qolgan
bo'lishi mumkin, aks holda odam yolg'on joy tanlashga majbur bo'lardi.

**Oldindan tanlangan joyning SABABI har doim yozilishi kerak.** Ilgari
izoh faqat «tanlangan ≠ taklif» bo'lganda chiqardi, ya'ni aynan
oldindan tanlangan holatda ko'rinmasdi va qadoqlovchi «A1 ni kim
tanladi?» degan savol bilan qolardi (`rackPicker.suggestedSelected`).

Taklif komponent holatida SAQLANMAYDI (`rack === null` = «odam hali
tanlamagan»), aks holda yonidagi buyum qadoqlangach taklif eskirib
qolardi.

**Server mijozga ishonmaydi:** `normalizePackagingRack` rejimni ham,
to'rni ham tekshiradi (`a1` → `A1`), `assertRackSlot` esa javon
ixtiyoriy bo'lgan chaqiruvlarda (qadoqlashni boshlash, admin tuzatishi)
faqat to'rni. To'rdan tashqaridagi kod jimgina saqlansa buyum mavjud
bo'lmagan joyda «turgan» bo'lardi.

**O'lcham kichraytirilsa yoki REJIM almashtirilsa eski joylar
TOZALANMAYDI** — gilam jismonan o'sha javonda turibdi (matritsadan
chiziqliga o'tilsa barcha `A1` kodlari sxemadan tashqarida qoladi). Ular
javobning `outside` ro'yxatida qaytadi va tanlov oynasida «sxemadan
tashqarida» deb ko'rsatiladi.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Qadoqlash javoni».
Guardlar: `common/settings/slot-layouts.spec.ts` (backend) va
`modules/orders/utils/slot-layouts.spec.ts` (frontend — mantiq hamda
joy kiritiladigan ekranlar `SlotPicker` qobig'ini ishlatishini tekshiradi;
xom `Input` qo'yilsa odam yana erkin matn yozib, backend uni rad etardi).

### Quritish joyi va sexdagi joy — CHIZIQLI + «tezkor uchun»

Quritish joyi (`companies.drying_locations`) va sexdagi qabul joyi
(`companies.intake_locations`) ham xuddi javon modeli bilan tanlanadi.
Ikkalasi BIR XIL: tozalash `sanitizeExpressSlots`, tanlov `SlotPicker`,
sozlamalar kartasi `ExpressSlotsCard` — ataylab bitta joyda, aks holda
qoidalar ajralib ketardi. Javondan ikki farqi bor:

**1. Ko'rinish tanlovi YO'Q — har doim chiziqli.** Bu javonlarda qavat
tushunchasi yo'q, shuning uchun `sanitizeExpressSlots` mijoz `grid`
yuborsa ham `linear` ga keltiradi va sozlamalarda rejim tanlovi
ko'rsatilmaydi. Bo'lmagan tanlovni ko'rsatish odamni chalg'itardi.

**2. Joyni «tezkor uchun» belgilash mumkin** (`express: ['A','B']`).
Belgilangan joy TAQIQ EMAS: oddiy buyurtmani ham o'sha yerga qo'yish
mumkin, shunchaki taklif qilinmaydi. Aksincha ham — tezkor buyurtma
boshqa joyga qo'yilaveradi. Taqiq qo'yilsa «joy bor, lekin ishlatolmaysan»
degan holat chiqardi.

**Tezkor VA shoshilinch — ikkalasi ham.** `order_type = 'express'` yoki
`is_urgent = true` bo'lsa tezkor joy taklif qilinadi: ikkalasi ham «bu
tezroq chiqishi kerak» degani va shoshilinch standart buyurtma quritishni
kutib qolmasligi kerak. Bu — CLAUDE.md dagi «tezkor ≠ shoshilinch»
qoidasining ATAYLAB qilingan birlashtirilgan nuqtasi: bu yerda gap
muddat yoki navbat emas, JISMONIY joy haqida.

**Quritishda taklif tartibi** (`QueueItemCard`):
1. buyumning o'z joyi (oyna qayta ochilganda yo'qolmasin);
2. buyurtmaning boshqa buyumi quriyotgan joy (`orderDryingLocation`) —
   buyumlar birga tursin;
3. tezkor/shoshilinch bo'lsa — `suggestExpressSlot`, ya'ni tezkor
   joylardan **ENG BO'SHI**. Birinchisini berish hamma buyumni A ga
   yig'ib, B–C ni bo'sh qoldirardi.

**Sexdagi joyda 2-qadam YO'Q** — joy BUYURTMA darajasida
(`orders.intake_location`), ya'ni «boshqa buyum qayerda» degan savol
ma'nosiz. Yagona taklif tezkor joydan keladi.

**Bandlik jismoniy holat bo'yicha.** Quritishda faqat `washed`: buyum
quritishga yuvish yakunida qo'yiladi va qadoqlash boshlanganda olinadi.
Sexdagi joyda `queued` va `washing`: qabul qilinmagani hali joyga
qo'yilmagan, yuvilgani esa quritishga ko'chgan. Sexdagi joy buyurtma
darajasida bo'lsa ham bandlik BUYUM bo'yicha sanaladi — javonda turgani
gilamlar, buyurtma emas.

**Sxemadan tashqaridagi tezkor belgisi SAQLANMAYDI** — joylar soni
kamaytirilsa «F» hech qachon ko'rinmaydi, sozlamada esa nimadir bor deb
o'ylatib turardi. Joyning O'ZIDAGI eski yozuvlar esa tegilmaydi (buyum
jismonan o'sha yerda).

### Ombor joylari — CHIZIQLI, tezkor belgisisiz

Ombor joyi (`companies.warehouse_locations`) ham chiziqli (A, B, C …),
lekin **«tezkor uchun» belgisi YO'Q va bu ataylab**: tezkorlik ishning
TEZLIGI haqida, ombor esa buyum ish tugagach mijoz kelguncha yotadigan
joy — u yerda tezlik tushunchasi qolmagan.

Shuning uchun taklif ham faqat bitta manbadan: buyum ombordan chiqib
QAYTGAN bo'lsa `previous_warehouse_location`. U ham majburiy emas —
eski joy band bo'lishi mumkin.

**Bandlik JISMONIY holat bo'yicha:** joy yozilgan va buyum hali sexdan
chiqarilmagan (`workshop_released_at IS NULL`) — «Omborda» bo'limi bilan
BIR XIL qoida. Yetkazish rejalashtirilgani buyumni javondan olmaydi,
shuning uchun holat bo'yicha filtrlash noto'g'ri bo'lardi.

Sozlamalarda uchala chiziqli javon bitta komponentdan chiziladi
(`LinearSlotsCard`), omborda `withExpress={false}`.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Sexdagi qabul joyi / Quritish
joylari / Ombor joylari».

**Ombor izlari yetkazish REJALASHTIRILGANDA tozalanmaydi (MUHIM).**
Operator mijoz bilan vaqt kelishganda gilam hali JAVONDA turadi — uni
keyinroq sexdagi odam borib oladi. Ilgari `assignDeliveryDriver`
`warehouse_location` ni o'sha yerda o'chirardi va «Sexdan berish»
navbatidagi buyurtmada javon raqami YO'Q bo'lardi: buyumni olib kelishi
kerak bo'lgan odam qayerdan izlashni bilmasdi. Tozalash faqat buyum
JISMONAN chiqqanda — `clearedStorageFields()`
(`common/utils/order-storage.util.ts`): sexdan berib yuborilganda
(`workshopReleasedAt`) va mijoz o'zi olib ketganda.

**Olib berish sanasi BITTA — reja taxminni almashtiradi (MUHIM).**
Ombor kartasida ikki sana uchrashadi: `expected_retrieval_at` — omborga
qo'yishda kiritilgan TAXMIN («mijoz bir hafta ichida oladi»), va
`delivery_scheduled_at` — mijoz bilan KELISHILGAN aniq vaqt. Taxmin
reja paydo bo'lgach ham o'chirilmaydi (kiritilgan qaror tarixda qolsin),
shuning uchun ilgari kartada bir-biriga zid ikki muddat turardi:
«Olib berish: 12-sentabr» yozuvi yonida haydovchi 10-sentabrga
rejalashtirilgan bo'lardi va ombor xodimi qaysi biriga ishonishini
bilmasdi. Muddat chiplari («Kechikkan/Bugun/Kelgusi») va ro'yxat tartibi
ham eskirgan taxminga qarardi.

Qaror BITTA joyda: `frontend/src/modules/orders/utils/warehouse-retrieval.ts`
→ `resolveRetrievalDate` (web va mobil ulashadi) va uning SQL aksi
`order-query.service.ts` → `effectiveRetrievalSql`
(`COALESCE(delivery_scheduled_at, expected_retrieval_at)`). Filtr, sonlar
va tartib SHU ifoda ustida ishlaydi. Eskirgan taxmin YO'QOLMAYDI — u
so'nik iz bo'lib qoladi («Taxminiy edi: …»), jismoniy joylar
ro'yxatidagidek: sana surilgani ko'rinsin, lekin amaldagi sana bilan teng
huquqda turmasin.

Shuning uchun ombor navbati javobida `deliveryScheduledAt` va
`deliveryDriverName` ham qaytadi — ular bo'lmasa frontenddagi qaror o'lik
shox bo'lib qolardi (maydon har doim bo'sh kelib, taxmin ko'rinardi).
Rejalashtirish oynasi taxmin bilan to'ldiriladi (operator mijoz bilan
aynan shu sana haqida gaplashadi), lekin majburlanmaydi.
Guard: `modules/orders/utils/warehouse-retrieval.spec.ts`.

### Haydovchi bo'limlari — «Mashinada» IKKALA oqimda ham

Haydovchi bir reysda bir nechta buyurtmani yuklaydi, shuning uchun
«yuklangan» va «hali yuklanmagan» bitta ro'yxatda turmasligi kerak —
odam har kartani ochib o'qimaguncha nima qilishini bilmaydi (aynan
ombordagi `pending_storage` ↔ `in_storage` ajratmasi bilan bir xil
sabab).

- **Olib kelish:** `pool → assigned → en_route → in_van → picked_up`.
  Chegara — `pickup_in_van_at` (haydovchi «Mashinaga oldim»).
- **Yetkazish:** `pool → assigned → in_van → en_route → delivered`.
  Chegara — `workshop_released_at` (dual topshirish yopilgan payt).

**Tab tartibi ataylab boshqacha:** olib kelishda gilam yo'lning
OXIRIDA (mijozda) yuklanadi, yetkazishda esa BOSHIDA (sexdan olinadi).

«Menda» = sexdan hali OLINMAGAN (javonga borish kerak), «Mashinada» =
OLINGAN (mijozga haydash kerak).

**Menyudagi «Mening vazifalarim» soni = OCHIQ tablar yig'indisi**
(olib kelish: navbat + menda + yo'lda + mashinada; yetkazish: navbat +
menda + mashinada + yo'lda) — `getTasksSummary` ularni alohida so'rov
bilan EMAS, tab sonlaridan oladi. Ilgari alohida so'rov usulni
tekshirmasdi va «mijozning o'zi» buyurtmalarini sanardi (19 ↔ 17).
Guard: `modules/orders/driver-tasks-badge.spec.ts`.
HAYDOVCHIDA esa menyudagi «Hozir» soni — BUGUN qolgan manzillar (reys +
«Bugun olib kelinadi» + hozirgi mijoz; `use-nav-badges` → `driverRemainingStops`,
Bosh sahifadagi «Qoldi» bilan bir manba). Ilgari tab yig'indisi (ertangisi
ham) sanalib menyuda 5, sahifada 1 turardi. Yig'indi boshqa field rollarda qoladi.

**Bir vaqtda bitta mijozga yo'lga chiqiladi** — olib kelish VA yetkazish
birga (`assertNoOtherActiveStop`). Xabar to'sayotgan buyurtma QAYSI
bo'limda ekanini aytadi («Yetkazib berish → Yo'lda»): haydovchi odatda
boshqa bo'limning «Yo'lda 0» siga qarab xabarni xato deb o'ylagan. Bundan
tashqari ekran tugmani bosishdan OLDIN aytadi: vazifalar xulosasida
`activeStop` (`findActiveStop` — to'siq bilan BITTA so'rov), va boshqa
kartada «Yo'ldaman» / «Yetkazishni boshlash» o'rnida «Avval #152 ni
yetkazing» + «#152 ga o'tish» (web va mobil). Tarix tablari («Sexga qabul
qilingan», «Yetkazilgan») SON ko'rsatmaydi — bajarilgan ish kamaymaydi va
ish navbatidek o'qilardi. «Yetkazishni boshlash» tugmasi faqat
«Mashinada» da. Guardlar: `modules/orders/delivery-in-van.spec.ts`
(backend), `pages/tasks/pickup-handover.spec.ts` (frontend).

### Sexga TOPSHIRISH ham ikki tomonlama

Haydovchi «Sexga topshirish» bosgani bilan mas'uliyat O'TMAYDI — gilam
hali mashinada yoki sex eshigida bo'lishi mumkin. Shuning uchun
buyurtma `pending_intake` ga o'tadi-yu, haydovchining **«Mashinada»**
ro'yxatida qoladi («qabul tasdiqlashi kutilmoqda» belgisi bilan) va u
topshirishni **bekor qila oladi**
(`POST /orders/:id/complete-pickup/undo` → `PICKUP_HANDOVER_UNDONE`).
Uzilish faqat `confirmIntake` da. Ilgari tugma bosilishi bilan
buyurtma faqat o'qiladigan «Topshirildi» tarixiga tushar, xato bosilsa
gilam tizimda hech kimda qolmasdi.

- «Topshirildi» bo'limi endi = sex QABUL QILGAN. Tasdiqlanmagani u
  yerdan ataylab chiqarib tashlanadi, aks holda buyurtma ikkala
  bo'limda ham ko'rinardi.
- Bekor qilish faqat sex ish boshlamagan bo'lsa: hamma buyum hali
  `pending_intake` bo'lishi shart (biror buyum qabul qilingan yoki
  «kelmadi» deb belgilangan bo'lsa — yo'q).
- `picked_up_at` tozalanadi, ya'ni **va'da muddati ham yo'qoladi** —
  buyum qo'lga tekkani bekor qilinmoqda.

Guardlar: `modules/orders/pickup-handover.spec.ts` (backend),
`pages/tasks/pickup-handover.spec.ts` (frontend + mobil).

### Yetkazishdan QAYTGAN buyum

**1. Qaytarish ham IKKI TOMONLAMA.** Sexdan chiqishda ikki tomon
tasdiqlaydi (`workshop_dispatch_staff_at` + `workshop_dispatch_driver_at`),
qaytishda ham shunday: haydovchi «qaytardim» bosganda `return_handed_at`
yoziladi, lekin **haydovchi biriktirilgan qoladi** — gilam hali mashinada
bo'lishi mumkin. Vazifa uning «yo'lda» ro'yxatida «sex tasdiqlashini
kutmoqda» bo'lib turadi va u **bekor qila oladi**
(`POST /orders/:id/return-to-storage/undo` → `RETURN_HANDOVER_UNDONE`).
Uzilish faqat `confirmIntake` da. Ilgari «qaytardim» bosilishi bilan
buyurtma haydovchidan uzilardi va gilam tizimda hech kimda bo'lmay
qolardi.

**2. Qayerdan chiqqan bo'lsa o'sha yerga qaytadi.** Qabulda odatiy taqdir
buyumning KELIB CHIQISHIGA qarab taklif qilinadi:

| Qayerdan | Odatiy taqdir | Joy |
|---|---|---|
| Ombordan (`previous_warehouse_location` to'lgan) | «Omborga qo'yish» | qabulda **OMBOR joyi so'raladi**, oldingi joy taklif qilinadi |
| Qadoqlashdan | «Qayta yetkazish» | qabulda **javon qayta so'raladi**, oldingi javon taklif qilinadi |

**Joy o'sha taqdirning joyi bo'lsin.** «Omborga qo'yish» tanlansa ombor
joyi so'raladi (sexdagi joy EMAS — ilgari shu chiqib, tanlov bilan savol
bir-biriga to'g'ri kelmasdi). Joy kiritilsa buyum DARROV omborga
joylashadi (`IN_STORAGE`, `STORAGE_CONFIRMED`): qabul qiluvchi gilamni
qo'lida ushlab turibdi va qaysi javonga qo'yishini biladi, boshqa odam
keyin kiritishini kutish ortiqcha qadam. Bo'sh qoldirilsa (sozlamada
o'chirilgan/ixtiyoriy) eski yo'l: «omborga qo'yish kutilmoqda».

**«Sexdagi joy» faqat «Qayta yuvishga» da** — boshqa taqdirlarda buyum
sexda qolmaydi. Ko'rinmaydigan majburiy maydon tugmani o'chirib
qo'ymasligi uchun majburiylik ham shu qoidaga ergashadi — **frontendda
ham, BACKENDDA ham**: `confirmIntake` da `needsIntakeLocation` shu
qoidani takrorlaydi. Ilgari backend uni har doim majburiy qilardi va
«omborga qo'yish» da ekranda mavjud bo'lmagan maydon uchun xato
chiqarardi.

**Yakuniy taqdir BIR MARTA hisoblanadi** (`finalDisposition`): admin
tanlovi > haydovchi tanlovi > standart (ombor). U uch joyda takrorlangan
edi — ajralib ketsa qaysi shox ishlashi noaniq bo'lardi.

`warehouse_location` sexdan berishda tozalanadi (buyum u yerda yo'q),
shuning uchun oxirgi joy `previous_warehouse_location` da ESLAB QOLINADI
(`releasedStorageFields`). Xotira faqat BIR qadamga: qabul tasdiqlanganda
tozalanadi — «ombor» taqdirida esa joy yozilgunicha (`confirmStorage`)
turadi. Aks holda keyingi safar qadoqlashdan chiqqan buyum ham «ombordan
kelgan» bo'lib ko'rinardi.

**3. Eski joy BAND bo'lishi mumkin** — shuning uchun joy majburlanmaydi,
«oldingi joyga / yangi joy» tanlovi beriladi. Qayta yetkazishda javon
QAYTA yoziladi: buyum mashinaga chiqib qaytgan, eski javonda turmaydi.

Guardlar: `modules/orders/return-handover.spec.ts` (backend),
`pages/tasks/return-flow.spec.ts` (frontend).

**BUYUM QAYERLARDAN O'TGANI KO'RINIB TURADI (MUHIM).**
`collectItemPhysicalLocations` HAMMA joyni qaytaradi — sexdagi joy,
quritish joyi va javon — va faqat JORIYSINI `current: true` bilan
belgilaydi. Ilgari u joriy bosqichga mos joydan boshqasini butunlay
tashlab yuborardi: gilam qadoqlangach «sexdagi joy» va «quritishdagi
joy» yo'qolib, buyum qayerlardan o'tgani jadvaldan bilinmasdi.

Ekranda joriy joy nuqta bilan belgilanadi va to'q rangda, o'tganlari
so'nik (`PhysicalLocationList`). Hammasini bir xil ko'rsatish
ro'yxatni o'qib bo'lmaydigan qilib qo'yardi.

**Lekin ISH JOYI kartasida faqat JORIY joy (MUHIM).** «Tayyor
buyurtmalar», ombor va haydovchi kartalarida odamning yagona savoli —
«gilamni qayerdan olaman?». Uchta joy bir qatorda («Sexdagi qabul joyi:
A1 · Quritish joyi: 2-qator · Qadoqlash javoni: A2») javobni ko'mib
tashlaydi: qaysi biri haqiqiy ekani faqat belgidan bilinardi, jadvalda
esa belgi ham yo'q. Shuning uchun kartalar
`currentItemPhysicalLocations` ni ishlatadi (`ReadyOrderItemsSummary`),
buyurtma tafsiloti va buyum sahifasi esa avvalgidek HAMMASINI —
u yerda savol boshqacha: «buyum qayerlardan o'tgan?».

**Ombordagi buyumda hech bir joy JORIY emas** — u qadoqlash javonidan
olinib ombor javoniga ko'chirilgan, ya'ni eski javonga yuborib
bo'lmaydi. `packaging_rack` ro'yxatda qoladi (iz sifatida), lekin
`current` bo'lmaydi. Ombor joyining o'zi buyurtma darajasida, alohida
qator bo'lib chiqadi.
Guard: `modules/orders/utils/warehouse-location.spec.ts`.

**Ombordaligining belgisi — `stored_at`, JOY EMAS (MUHIM).** Ombor joyi
maydoni korxona sozlamasida o'chirilgan bo'lishi mumkin va o'shanda joy
bo'sh bo'ladi-yu, gilam baribir javonda turadi. Faqat joyga qarasak
bunday korxonada eskirgan QADOQLASH javoni «joriy» bo'lib ko'rinardi —
buyumni izlagan odam allaqachon bo'shatilgan katakka yuborilardi.
Backenddagi ombor doirasi (`applyWarehouseScope`) ham shu ustunga
qaraydi. Frontendda qaror BITTA joyda: `isOrderInWarehouse`
(`modules/orders/utils/order-physical-state.ts`), `collectItemPhysical
Locations` esa `orderStoredAt` ni qabul qilib shuni chaqiradi.

### «BUYURTMA HOZIR QAYERDA» — statusdan ALOHIDA o'q

`status` keyingi QADAMNI aytadi, gilam jismonan qayerda turganini esa
aytmaydi — va aytishi ham mumkin emas: bitta `ready_for_delivery` ostida
uch xil jismoniy holat bor (javonda / omborda / sexdan chiqarilgan), va
ombordagi buyurtmada yetkazish rejalashtirilgan ham, rejasiz ham
bo'ladi. Reja buyumni javondan OLMAYDI.

Foydalanuvchi buni «chalkashlik» deb ko'rsatgan edi va u haqli: ekranda
faqat badge turardi, ombor joyi esa HECH QAYERDA chizilmasdi. Xatoning
ildizi — `collectOrderPhysicalLocations` + `OrderPhysicalLocationList`
juftligi: ombor qatori uchun yozilgan, lekin hech qayerda CHAQIRILMAGAN
kod. Buyum qatorlari «omborga ko'chgan» deb ataylab so'nar, o'rniga
chiqishi kerak bo'lgan qator esa yo'q edi. Ikkalasi o'chirildi.

**Yagona manba:** `frontend/src/modules/orders/utils/order-physical-state.ts`
→ `resolveOrderPhysicalState(order)` (web va mobil ulashadi). Qaytaradi:
`place` (`warehouse` | `packaging_rack` | `released`), `locations` va
`deliveryPlanned`. `null` — javob buyurtma darajasida YO'Q: joyida
yuvish, yopilgan buyurtma yoki sex ishi davom etayotgan bosqich (u yerda
joy BUYUM darajasida bo'ladi va jadvalda ko'rsatiladi).

- `locations` BO'SH bo'lishi normal (joy maydoni o'chirilgan) — ekranda
 «joy belgilanmagan» deyiladi. «Gilam sexda» degan yolg'on taassurotdan
 yaxshi.
- Javonda bir nechta joy bo'lishi mumkin — HAMMASI qaytadi. Faqat
 bittasini ko'rsatish buyurtmaning yarmi qayerdaligini yashirardi.
- `packaging` holatidagi buyum javonda SANALMAYDI (buyum hali
 qadoqlovchining qo'lida) — backenddagi `RACK_PLACED_STATUSES` bilan
 bir xil qoida.
- Qaysi izoh chiqishi ham shu faylda (`physicalStateHintKey`), ekranda
 emas: aks holda web va mobil bitta buyurtmani boshqacha o'qirdi.
- Matnda ROL NOMLANMAYDI — sexdan kim berishi `WAREHOUSE_DISPATCH`
 sozlamasidan keladi.

**Matn BUYURTMA nomidan yoziladi** («Buyurtma omborda»), buyum nomidan
emas: javob buyurtma darajasida, bitta buyurtmada esa bir nechta buyum
bo'ladi (buyum darajasidagi joylar buyum JADVALIDA chiqadi). Ilgari
qator «Buyum hozir — Omborda: A» deb yozilar va foydalanuvchi buni
xato deb ko'rsatgan edi. Guard i18n blokida «buyum / буюм / предмет /
item» so'zini rad etadi.

Ekranda: web'da status badge'i ostidagi qator (`OrderPhysicalStateLine`),
mobilda holat kartasi ostidagi `Callout`.

**Joy — matnga qo'shilmaydi, alohida CHIP** (`A`, `A1`, `A2`): sarlavhaga
«: A» bo'lib qo'shilganda ko'z uni matndan ajratmasdi, buyurtma bir necha
javonda turganda esa vergul bilan sanalgan ro'yxat o'qilmas edi.
Qator UMUMAN BO'YALMAYDI (oddiy karta, rang faqat ikonka o'ramida va
chipda) — sahifada allaqachon qizil «shoshilinch» banneri bor, ikkinchi
bo'yalgan blok u bilan diqqat uchun kurashardi. Mobilda ham shu sababdan
ohang `warning` EMAS: buyurtmaning omborda turishi normal ish holati,
sariq banner esa uni muammo qilib ko'rsatardi.

Buyurtma tafsilotida bundan
tashqari OMBOR BLOKI bor: joy, omborga qo'yish sababi va taxminiy olib
berish sanasi. Taxminiy sana faqat REJA yo'q bo'lganda alohida qator —
reja paydo bo'lgach «Yetkazish vaqti» qatorining so'nik izohiga tushadi
(`resolveRetrievalDate`), aks holda ekranda bir-biriga zid ikki muddat
turardi.

Guard: `modules/orders/utils/order-physical-state.spec.ts` — mantiqni ham,
ikkala tafsilot ekrani qatorni chizishini ham, o'lik ombor komponenti
qaytib kelmaganini ham tekshiradi.

**Qoida:** majburiylikni servisda `companyFieldRules.normalize(...)` hal qiladi,
DTO'da emas — `@IsNotEmpty` qo'ysang sozlama ishlamay qoladi. Frontend faqat
ko'rsatadi/yashiradi (`lib/field-rules.ts`), qaror har doim serverda.

## Sozlanadigan MUDDATLAR

Vaqtga bog'liq raqamlar kodda qotib turmasin: quritish qancha davom etadi,
eslatma qancha oldin keladi, tezkor buyurtma qancha kutadi — bularning
hammasi korxonaga qarab boshqacha.

**Yagona manba:** `backend/src/common/settings/timing-rules.ts`
(`COMPANY_TIMINGS`). Saqlash: `companies.timing_rules` (JSONB).
Defaultlar bugungi xatti-harakat: `drying_hours` = **0** (quritish
kutilmaydi), eslatma 60/15 daqiqa, tezkor 20/45 daqiqa.

- **Quritish** — `drying_hours > 0` bo'lsa yuvilgan buyum DARHOL qadoqlashga
  tayyor emas. Router «tayyor bo'ladi: <vaqt>» deb yozadi
  (`item_drying`), «tayyor» xabarini esa scheduler yuboradi
  (`dryingReadyReminders` → `item_dry_ready`). 0 bo'lsa eski yo'l:
  `item_washed` darhol ketadi.
- **Scheduler barcha korxonalarni bir tikda ko'radi**, shuning uchun so'rov
  oynasi eng KENG sozlama bo'yicha ochiladi, keyin har buyurtma o'z
  korxonasining chegarasi bilan filtrlanadi
  (`CompanyTimingsService.forCompanies` — bitta so'rov, N+1 emas).
- Eslatma «claim» kaliti sozlamaga bog'liq emas (`pickupFirst:` / `pickupLast:`),
  aks holda sozlama o'zgarganda eslatma qayta yuborilardi.
- **Quritish faqat bildirishnoma emas — NAVBAT ham.** Hali quriyotgan buyum
  qadoqlovchi navbatida ko'rinmaydi va `startPackaging` uni rad etadi
  (`applyDryingFilter`, `ensureDried` — `orders.service.ts`). Faqat xabarni
  kechiktirish yetmaydi: ro'yxatda tursa qadoqlovchi ho'l buyumni qadoqlab
  yuboradi. Bosh sahifadagi hisob ham shu filtr bilan.

**Shoshilinch — tezkordan ALOHIDA chegara.** Ikkalasi bitta sozlamani
ishlatsa shoshilinchning ma'nosi qolmaydi, shuning uchun `urgent_wait_minutes`
va `urgent_stage_minutes` alohida (defaultlari qat'iyroq: 10/25 ↔ 20/45).
Guard: `timing-rules.spec.ts` shoshilinch chegarasi kichikroq ekanini
tekshiradi.

**Va'da muddati** — `standard_lead_days` (3), `express_lead_days` (1) va
`promise_hour` (18). Bu — «defaultlar bugungi xatti-harakat» qoidasining
ATAYLAB qilingan istisnosi: avtomatik va'da yangi imkoniyat, uni butunlay
o'chirish `companies.auto_promise_enabled` bilan. 0 kun = «o'sha kuni»
(tezkor xizmatda haqiqiy holat), shuning uchun o'chirgich alohida.
Tezkor standartdan uzoq bo'lolmaydi — `applyLeadDaysInvariant` saqlashda
ham, o'qishda ham qisadi. Batafsil: «Buyurtma turi, shoshilinch va va'da».

**Kunga bog'liq eslatmalar** (qarz, ombordan topshirish) `*_notice_days` bilan
necha kun oldin yuborilishini, `day_reminder_hour` bilan esa qaysi soatda
yuborilishini oladi. 0 kun = faqat o'sha kuni. Sifat qo'ng'irog'i soati —
`quality_call_hour`.

Sozlamalar UI: «Sozlamalar → Ish qoidalari → Muddat va eslatma sozlamalari»
(to'rt guruh: Va'da muddati, Sex, Eslatmalar, Tezkor va shoshilinch).

**Sozlanmasligi kerak bo'lganlar** (ataylab kodda): cron oralig'i, so'rov
oynasi chegaralari (`MAX_REMINDER_LEAD_MINUTES` va h.k.), bruteforce
oynasi/chegarasi (xavfsizlik), obuna ogohlantirish kunlari (platforma
qoidasi), push token eskirishi, biznes vaqt mintaqasi.

## Ishga tayyorlik — sozlanmagan korxona XATO HISOBLAMASIN

Ilgari korxona hech narsa sozlamasdan buyurtma olib ishlay boshlardi:
ish haqi rejasi yo'q xodimga tizim indamay NOL stavka qo'yardi, xizmatda
ish tarifi 0 bo'lsa yuvuvchi haqi 0 yozilardi — va tarif ish TUGAGANDA
`work_log` ga muzlagani uchun keyin tuzatib bo'lmasdi.

**Yagona manba:** `backend/src/common/settings/company-readiness.ts`
(qoidalar + xato matnlari + rahbar ro'yxati `buildReadiness`).

**To'siq ZARAR nuqtasida, butun korxonaga emas** — bitta yangi xodim
sexni to'xtatmasin:
- rejasi tasdiqlanmagan xodim ishni boshlay olmaydi va unga ish
  tayinlanmaydi (`PayReadinessService.assertCanWork` — yuvish, qadoqlash,
  joyida yuvish, haydovchini tayinlash/olish);
- xodim ish tarifi bilan ishlasa, xizmatda unga tarif bo'lishi shart
  (tekshiruv `snapshotWorkCompletionRates` dan — muzlatiladigan tarif
  bilan AYNAN bir manba, shaxsiy tarif ham hisobga olinadi);
- narxli faol xizmatsiz va bajaradigan xodimsiz (haydovchi / joyida
  yuvuvchi) o'sha turdagi buyurtma OCHILMAYDI (`assertCanOpenOrder`).
Rahbar (va platforma) tekshirilmaydi. Tekshiruv ish BOSHLANGANDA, tugashda
emas: gilam yuvib bo'lingach to'siq buyumni oqimda qotirardi. Jamoaga
faqat YANGI qo'shilayotganlar tekshiriladi.

**«Sozlangan» = `compensation_plans.configured_at`**, qator borligi EMAS:
xodim yaratilganda `syncPlanBase` nol stavkali qatorni o'zi yozadi.
Belgini faqat `updateCompensationPlan` (rahbar saqlashi) qo'yadi — «0 so'm»
ham ongli qaror. Migratsiya `1792460000000-CompanyReadiness` mavjud
rejalarni «sozlangan» deb belgilaydi (ishlayotgan korxona to'xtamasin).

**Yangi ishga qo'yish/tayinlash yo'li yozsang `assertCanWork` ni chaqir.**
Guard: `modules/payroll/pay-readiness.spec.ts` (har kirish nuqtasini
manba matnidan tekshiradi).

**Rahbar ro'yxati** (`GET /readiness`, faqat rahbar, faqat O'QISH; web
dashboard'da va «Sozlamalar» tepasida `ReadinessCard`, hammasi tayyor
bo'lsa yo'qoladi). Uch daraja: `blocker` (yuqoridagi to'siqlar), `review`
(ish to'xtamaydi, lekin ma'lumot yetishmaydi: aloqa ma'lumotlari,
kassadagi boshlang'ich pul), `optional` (progressga kirmaydi — Click,
Telegram bot va HAYDOVCHI: mijoz buyumni o'zi olib keladigan korxona
haydovchisiz ham to'liq ishlaydi).

**«SOZLANGAN» NI FAQAT BAZA AYTADI (MUHIM).** Ro'yxatga faqat ma'lumotdan
aniq ko'rinadigan band kiradi: xizmat bormi, reja saqlanganmi, telefon
kiritilganmi. Bandni yopadigan tugma ham, «ko'rib chiqildi» / «saqlash
bosildi» belgisi ham YO'Q va qaytarilmasin. Tarixi: defaulti to'g'ri
ishlaydigan sozlamalar («Ish qoidalari», «Ish haqi umumiy sozlamalari»)
avval ro'yxatda turardi va ularni yopish uchun birin-ketin uchta mexanizm
o'ylab topildi — «Ko'rib chiqdim» tugmasi, «Kassa bo'sh edi» kabi nomlangan
tasdiq, so'ng «Saqlash bosilgani» belgisi (`setup_reviewed`,
`savedSection`). Foydalanuvchi uchalasini ham rad etdi: «bazada nima
sozlangani aniq emasmi?». Xato mexanizmda emas, BANDLARNING O'ZIDA edi —
ularda «sozlanmagan» degan holat mavjud emas (default ham sozlama),
shuning uchun ular ro'yxatdan olib tashlandi.
**Bazadan aniqlab bo'lmaydigan narsani ro'yxatga qo'shma.**

Kassadagi boshlang'ich pul: `money_places.opening_confirmed_at`
(`setOpening` har doim yozadi). 0 so'm ham kiritilgan qiymat — `opening_at`
0 da bo'sh qoladi, shuning uchun alohida ustun; oyna hali kiritilmagan
kassada 0 ni saqlashga ruxsat beradi (`place.openingConfirmed`).

Sidebar «Sozlamalar» bandidagi qizil son (`NavBadgeKey: 'setup'` = qolgan
to'siqlar) shu kartaga olib keladi. Mobilda
(`features/dashboard/ReadinessCard.tsx`) qator tegishli ekranga olib
boradi; mobil sozlamalar alohida ekranlarda, shuning uchun u o'z yo'l
xaritasini ishlatadi (`MOBILE_HREF`), web'niki `READINESS_HREF` (`?tab=`
bilan). «Nima yetishmayapti» matni bitta sof funksiyada —
`modules/readiness/readiness-text.ts`.

**Xodimlar ro'yxatida ham ko'rinadi.** `GET /users` har xodimga
`payPlanMissing` qaytaradi va `payStructure` endi `configured_at` ga
qaraydi (ilgari avtomatik qator tufayli «Belgilanmagan» filtri hech kimni
topmasdi). `PayStructureBadge` `missing` bilan qizil «Sozlanmagan» chizadi.

Yangi band qo'shsang: `READINESS_KEYS`, `READINESS_HREF`, to'rtala tilda
`readiness.items.<key>` — faqat holati BAZADAN aniq o'qilsa. Guard: `modules/readiness/readiness.spec.ts`
(frontend — backend ro'yxati bilan solishtiradi).

## Ish haqi (payroll)

Batafsil qoidalar: `docs/agents/payroll.md` — ish haqi, xodim hisobi, rag'bat,
to'lov jadvali yoki muhrlashga tegishli kodni o'zgartirishdan oldin o'qing.
Har doim amal qiladigan invariantlar:
- Qoldiq jonli: tasdiqlangan + to'planmoqda + cho'ntak chiqim − berilgan;
  muhrlash qoldiqni o'zgartirmaydi.
- Davr chegarasi — Toshkent biznes kuni (`businessDayEdge`); mijoz kalendar
  kunini (`YYYY-MM-DD`) yuboradi.
- Pulga tegadigan sozlama faqat `PayrollService.updateCompensationPlan` /
  `PayRateChangeService` orqali o'zgaradi.
- Mukofot/jarima faqat `payroll_adjustments` ga; yangi yig'indida
  `cancelled_at IS NULL` sharti majburiy.

**Bosh sahifada «Sof foyda» YO'Q — rahbarda ham, kassirda ham.** Ish haqi
xarajati davr yopilganda yoziladi, daromad esa pul kelganda — «kirim minus
chiqim» raqami sakrardi va foyda pul ham emas (foyda-zarar hisobotida
qoladi). Kassirning raqami — bugungi KASSA (`TodayCashCard`). Rahbardan
olib tashlangach kassirning web/mobil sahifasida va mobil «Moliya» tabida
qolib ketgan edi. Guard: `modules/payroll/pay-period.spec.ts`.

## Kassalar (pul joylari) — pul KIMDA turgani

Daftardagi «Naqd» hisobi bitta, lekin har naqd qatori qaysi KASSADA
ekani bilan yoziladi (`ledger_entries.place_id`). Ilgari naqd korxona
bo'yicha bitta edi: kassirdan rahbarga topshirish «Inkassatsiya» bo'lib
BANKka yozilardi va «qaysi pul kimda?» degan savolga javob yo'q edi.

**Kassa — JOY, odam emas** (`MoneyPlaceResolver`; Poster, iiko, 1C:УНФ da
ham shunday). Pul QAYERDA tursa o'sha yerga: qo'shimcha kassaga MAS'UL
qilib biriktirilgan kassir → o'sha kassa; qolgan har kim va aktyorsiz
yozuv → «Asosiy kassa». Rahbar kassasiga pul faqat ATAYLAB o'tadi: kassir
«Pul topshirish» qiladi, rahbar qabul qiladi. «Pul o'zimda qoldi» belgisi
(`keepWithMe`) OLIB TASHLANGAN: rahbar pul qabul qilmagach («0-qoida»,
pastda) «pul qutigami yoki cho'ntagimgami?» degan savolning o'zi yo'qoldi.
To'liq model: `docs/agents/kassa-model.md`. Ilgari har kassirga AVTOMATIK alohida
kassa ochilardi va sexdagi bitta qutida bir nechta virtual kassa paydo
bo'lardi — foydalanuvchi «bu pul qaysi kassada?» deb chalkashgan edi.
Qo'shimcha kassa (ikkinchi kassir stoli, filial) faqat rahbar QO'LDA ochadi
(`POST /money/drawers`, nomi + ixtiyoriy mas'ul); bir xodim — bitta ochiq
kassa, puli bor kassa yopilmaydi. Migratsiya `1792420000000-MergeCashierDrawers`
eski avtomatik kassalarni «Asosiy kassa»ga tasdiqlangan o'tkazma bilan
qo'shib ARXIVLAYDI (tarix va eski yopishlar saqlanadi).

**Rahbar kassasi — ODAM bo'yicha (kassirnikidan FARQI shu).** Kassirlar
bitta jismoniy qutini ulashadi, shuning uchun «Asosiy kassa» bitta;
rahbarlar esa umumiy qutini ulashmaydi — har birining puli o'z cho'ntagida.
Ilgari korxonada bitta umumiy «Rahbar kassasi» edi va ikki rahbarli
korxonada «qaysi pul kimda?» degan savolga javob bo'lmasdi. Endi har
rahbarda o'z kassasi (`money_places.user_id`, `MoneyPlaceResolver.ownerCashFor`,
indeks `UQ_money_places_owner`); u birinchi murojaatda o'zi ochiladi.
- **Faqat egasi boshqaradi** (`canManagePlace`): boshqa rahbar balansni
  ko'radi, lekin undan ola olmaydi — rahbarlar o'rtasida ham topshirish
  ikki tomonlama. Xabar ham faqat O'SHA rahbarga boradi.
- **Bitta rahbarli korxonada hech narsa o'zgarmaydi:** nom «Rahbar kassasi»,
  «Meniki» belgisi yo'q. Ism («Rahbar kassasi — Abbos») faqat BIR NECHTA
  rahbar kassasi bo'lganda qo'shiladi — qaror serverda, BITTA joyda:
  `placeUserName(p, sharedOwnerCash)`. Yangi joyda kassa nomini qaytarsang
  shuni chaqir, `p.user?.fullName` ni to'g'ridan-to'g'ri yozma.
- **Kun yopishda** bir nechta rahbar bo'lsa «Qaysi rahbarga» tanlanadi
  (`handoverToPlaceId`); tanlanmasa — yopayotgan rahbarning o'zi, aks holda
  eng eski rahbar kassasi (`defaultOwnerCash`).
- **Sobiq rahbarning kassasi egasiz qilinadi** (`ensurePlaces`): ishdan
  ketgan yoki roli o'zgargan odamning puli qulflanib qolmasin — egasiz
  rahbar kassasini har qanday rahbar boshqaradi; bo'sh bo'lsa yashiriladi.
- Migratsiya `1792470000000-OwnerCashPerAdmin`: eski umumiy kassa korxonaning
  ENG ESKI faol rahbariga yoziladi (pulni bo'lish taxmin bo'lardi).

**Bank va Click — KERAK BO'LGANDA** (`ensurePlaces`, `activatePlace`,
`POST /money/bank`). Doim faqat «Asosiy kassa» va «Rahbar kassasi» bor.
Click hisobiga birinchi onlayn to'lov tushishi bilan Click ham, Bank ham
o'zi ochiladi (Click pulni bankka o'tkazadi); hisob raqami bor korxonada
rahbar «Bank qo'shish» bilan ochadi. Ilgari ular har korxonada avtomatik
turardi: hisob raqamsiz sexda bo'sh «Bank — 0 so'm» chalkashtirar, bankdan
to'langan xarajat yozilmasa esa bank qoldig'i yolg'on bo'lib, «jami pul» va
«bo'sh pul»ni ham buzardi. Migratsiya `1792440000000-HideUnusedBankClick`
hech ishlatilmagan Bank/Click'ni arxivlaydi.

**Kunni yopish va pul topshirish — ALOHIDA amallar.** Yopish — pulni
sanab hisobni tasdiqlash (farq yoziladi), topshirish — pulni boshqa odamga
berish. Ilgari ikkalasi bitta tugmada edi (`handoverAmount`): rahbar kunni
yopsa pul DARHOL o'z kassasiga o'tib ketar (u ikkala tomonni boshqaradi),
kun qayta ochilganda esa topshirish qolar va kassa «bo'lishi kerak: 0»
ko'rsatardi; foydalanuvchi buni «nomuvofiqlik» deb ko'rsatgan. Endi:
- `save()` pul topshirmaydi; yopilgan kunda «Pulni rahbarga topshirish»
  tugmasi oddiy «Pul topshirish» oynasini ochadi (ikki tomonlama qoida).
  Tugma FAQAT BUGUNGI kunda: pul kassada hozir bor puldan beriladi, o'tgan
  kunning puli allaqachon keyingi kunga o'tgan (eski kun sahifasidagi tugma
  «o'sha kunning pulini beraman» degan yolg'on taassurot berardi).
- `reopen()` faqat farq yozuvini teskari qiladi — topshirishlarga TEGMAYDI
  (ular mustaqil pul harakati).
- `handoverAmount` / `handoverToPlaceId` DTO'da QOLDI, lekin e'tiborga
  olinmaydi: eski mobil ilovalar yuboradi, o'chirilsa server so'rovni
  «maydon ortiqcha» deb rad etib, kassir kunni yopa olmasdi.
- `cash_close_records.handover_transfer_id` eski yozuvlar uchun qoladi.
- **Kunlar ZANJIR** — har kun avvalgi kunning sanalgan pulidan boshlanadi.
  Shuning uchun: faqat OXIRGI yopilgan kun qayta ochiladi, va undan keyingi
  kun yopilgan bo'lsa oldingi kunni yopib bo'lmaydi (`laterClosedDate`,
  `save()` va `reopen()` serverda rad etadi; javobda `canReopen` va
  `laterClosedDate`). Ilgari istalgan o'tgan kunni ochib boshqa summa bilan
  yopish mumkin edi va keyingi yopilgan kunlarning «kun boshidagi pul»i
  siljib, farqlari yolg'on bo'lib qolardi — foydalanuvchi buni o'zi sezgan.
- Qayta ochilgan kun YANGIDAN sanaladi: `reopen()` sanoqni tozalaydi
  (`counted_cash` = `null`, migratsiya `1792490000000`). Ilgari eski sanoq
  qolib, yangi hisob bilan solishtirilar va yolg'on «ortiqcha» chiqardi.
- «Korxonadagi jami pul» ostida kassalar orasidagi kutilayotgan o'tkazma
  ko'rsatilmaydi: u jami pulni o'zgartirmaydi. Kartadagi belgi aniq aytadi:
  «… berildi — oluvchi hali tasdiqlamagan» / «… kelyapti — «Qabul qildim»
  kutilmoqda».

**Xodimdan (haydovchidan) qabul qilingan pul ALOHIDA ko'rinadi.** To'lov
kassaga TASDIQLANGANDA tushadi (`confirmedAt`, tasdiqlagan odamning
kassasiga) — haydovchi yig'ib yurgan pul hali hech qaysi kassada emas.
Ilgari u kun hisobida oddiy «Naqd kirim» ichida yo'qolardi va kassir
«haydovchidan olgan pulim qayerda?» deb so'rardi. Endi qoida BITTA
(`modules/reports/payment-source.ts` → `isCollectedByStaff`: yig'uvchi ≠
tasdiqlovchi): kunlik yopishda «Haydovchi va xodimlardan qabul qilingan»
qatori (`staffCashIn`), kassa tarixida «Topshirdi: Haydovchi …» qatori. To'lov SARLAVHASI esa
to'lov turidan (`payments.type`): «Buyurtma uchun to'lov», «Avans olindi»,
«Qarz to'landi» — qarz to'lovi buyum olib ketishdagi to'lovdan ajralib
turadi (`movement-text.ts` → `PAYMENT_TITLE`). Hali QABUL QILINMAGAN pul esa «Kassalar»da
alohida qator (`StaffCashStrip`, mobilda karta): «Xodimlar qo'lida — N
kishi», summa va «Qabul qilish» havolasi. U hech qaysi kassada emas va
«Korxonadagi jami pul»ga kirmaydi — qator bo'lmasa rahbar «pul qayerda?»
degan savolga «Kassalar»dan to'liq javob olmasdi.

**«Oylik / ish haqi» chiqimi — HISOBLASH, kassadan to'lov EMAS.** Daftarda
`SALARY_ACCRUAL` (xarajat ↔ xodimlar qarzi), naqd pul xodimga BERILGANDA
chiqadi. «Chiqim» ro'yxatida bunday qatorda «Kassadan» emas, «Hisoblangan ·
pul kassadan chiqmagan» yoziladi; aks holda rahbar maosh ikki marta chiqdi
deb o'ylardi. «Pul harakati» hisobotida Click/bank/karta kartalari faqat pul
tekkan bo'lsa chiziladi (naqd doim). Kunlik yopishda Excel eksporti YO'Q:
u ekrandagi o'n qatorni takrorlardi, sarlavhalari esa qotirilgan
o'zbekcha edi.

**Rahbar kassasi kunlik YOPILMAYDI — yopish faqat SEXDAGI kassalar uchun.**
Kunlik yopish — kassani ushlab turgan odamning rahbar oldidagi hisoboti;
rahbarning o'z cho'ntagida hisobot beradigan ikkinchi odam yo'q. Ilgari
rahbar «Kunlik yopish»ni ochganda o'z «Rahbar kassasi»ni yopish formasi
chiqar, summa kiritsa tizim «715 000 so'm kamomad — hali hech kimdan
undirilmagan» deb yozardi; foydalanuvchi «rahbar kassasidan qanday kamomad
chiqadi?» deb chalkashgan edi va u haqli. Endi: sahifa rahbarga ham sexdagi
kassani ochadi (`resolvePlace`), tanlovda faqat `cash_drawer`, `save()`
rahbar kassasini rad etadi. Rahbarning qo'lidagi pul hisobdan farq qilsa —
bu «Rahbar hisobi»dagi «Pul olish / kiritish», kamomad emas. Eski yozuvlar
tarixda qoladi va qayta ochiladi.

**Kassa ekranlari avval XULOSANI so'z bilan aytadi — raqamlar uning isboti
(MUHIM).** Foydalanuvchi «Yopilgan kunlar» va kun sahifasi haqida «hech
narsaga tushunmayapman» degan va u haqli edi: to'rtta raqamli karta va uch
pul ustunli jadval turar, yaxshi kun ham, kamomadli kun ham bir xil
ko'rinar, «menga nima qilish kerak?» degan javobni odam o'zi hisoblab
topardi. Endi:
- **«Yopilgan kunlar»** (`CashCloseHistory`, mobil `closed-days.tsx`): tepada
  bitta jumla («3 ta kun diqqat talab qiladi» / «Hammasi joyida»), har kun
  BITTA gap bilan («50 000 so'm kam chiqdi», «Kun yopilmagan»), ikkinchi
  qatorda isboti («Bo'lishi kerak edi …, sanaldi …»), sabab va holat belgisi
  («Hal qilinmagan» / «Izohlangan» / «Xodimdan undirilgan»). Odatiy
  ko'rinish — «Diqqat kerak»; hal qilingan farq rangsiz. Hukm BITTA sof
  funksiyada: `modules/reports/close-day-verdict.ts` → `closeDayVerdict` /
  `closeDaysSummary` (web va mobil). Jadvalga qaytarma.
- **Yopilgan kun sahifasi:** katta harf bilan NATIJA («50 000 so'm kam
  chiqdi»), sanalgan summa emas — ilgari katta raqam 930 000 edi, kamomad
  kichkina kulrang belgida turar, pastda esa 980 000 chiqardi. To'liq
  izohlangan farq «mos» deyilmaydi («Farq to'liq izohlangan»).
- **Ochiq kun (yopadigan odamga):** SANASH formasi birinchi (`countFirst`),
  hisob-kitob — uning izohi. «Kim qancha» ustunlari sarlavhali.
- **Bajarib bo'lmaydigan tugma ko'rsatilmaydi:** rahbarga «Bugungi kassa»da
  «Kunni yopish» emas, «Ko'rish» (`TodayCashCard`, `notClosedWatch`).
Ekranni o'zgartirganda KO'RIB tekshir (xotiradagi headless ko'rish usuli) —
koddan «tushunarli»ligini bilib bo'lmaydi. Guard:
`modules/reports/close-day-verdict.spec.ts`.

**«Kunlik yopish» sahifasining shakli** — tartib: BITTA boshqaruv qatori
(sana va kassa tanlovi) → asosiy raqam (`MoneyHero`: holat, farq
va topshirish chiplari) → ikki ustun: chapda «Kun hisobi», o'ngda kun OCHIQ
bo'lsa sanash formasi, YOPILGAN bo'lsa «Yopish natijasi» (bo'lishi kerak,
sanalgan, farq, sabab, undirish). Ilgari sakkizta alohida blok turardi:
katta tablar, sana qatori, raqam yonida kassa tanlovi va «Pul topshirish»,
o'chirilgan forma, izoh, kamomad bloki. Topshirilmagan to'lov va
tasdiqlanmagan chiqim ogohlantirishlari faqat BUGUNGI ochiq kunda chiqadi.

**Kamomad — HOLAT emas, ISH** (yo'qotish ishlaridagi mantiq bilan bir xil).
Ilgari farq yozilardi-yu, undan keyin u bilan ishlaydigan hech narsa yo'q
edi; foydalanuvchi: «qaysi kunda kamomad chiqqanini tahlil qilib bo'lmaydi».
- **Sabab MAJBURIY** — farq bilan yopishda izohsiz yopilmaydi (qaror
  serverda, `save()`; web va mobil faqat ko'rsatadi).
- **Rahbarga xabar** (`cash_close_shortage` / `cash_close_surplus`, mavzu
  `cashbox`, `MoneyPlacesService.notifyCashCloseDifference`) — yopgan
  odamning o'ziga emas.
- **«Yopilgan kunlar»** («Moliya» menyusida, «Kunlik yopish»ning bevosita
  ostida; `/finance/closed-days`; rahbar va kassir — kassir faqat o'z
  kassasini; mobil `app/finance/closed-days.tsx` — o'qish;
  `GET /reports/finance/cash-close/history`, `CashCloseHistory`). Bu kassa
  ishining DAVOMI, tahlil hisoboti emas: avval «Kunlik yopish» ichidagi
  «Tarix» tab edi (kunlik ish bilan aralashardi), keyin «Hisobotlar»ga
  ko'chirilgan edi — foydalanuvchi ikkalasini ham rad etgan. Har sahifa BITTA
  savolga javob beradi: «Kunlik yopish» — bugun kassani qanday yopaman;
  «Yopilgan kunlar» — o'tgan kunlar qanday yopilgan. Eski `?view=history` va
  `/reports/cash-closes` manzillari shu sahifaga yo'naltiradi. Bo'sh davrda
  nol kartalar emas, bitta jumla. har kun ×
  kassa bir qator — bo'lishi kerak, sanalgan, farq, kim yopdi, sabab,
  undirilgan. Kassada harakat bo'lgan, lekin YOPILMAGAN kunlar ham chiqadi —
  faqat sexdagi kassalar va faqat o'tgan kunlar (bugun hali yopilmagani
  normal, rahbar esa o'z cho'ntagini kunlik yopmaydi). Qator bosilsa o'sha
  kun ochiladi.
- **Foyda-zararda** `cashShortage` / `cashSurplus` (`CASH_OVER_SHORT`, sof) —
  foydadan ayriladi. Ilgari hisobot bu hisobni o'qimasdi.
- **Javobgarlik** — `payroll_adjustments.cash_close_id`: kun sahifasidagi
  «Javobgarlikka yozish» jarimani («Kassa yetishmovchiligi») shu yopishga
  bog'laydi. MAJBURIY EMAS (tovon/jarima kabi — qaror rahbarniki) va faqat
  kassir yopgan kunda. Bog'langan jarima o'chirilmaydi, bekor qilinadi
  (`isSystemAdjustment`).
Mobilda tarix yo'q (faqat majburiy sabab) — tahlil kompyuterda qilinadi.
Guard: `modules/reports/cash-close-shortage.spec.ts`.

**Menyu:** «Moliya» — faqat pul ishi (`financeNavGroup`), «Ish haqi» —
alohida guruh (`payrollNavGroup`). Ilgari «Moliya»da 13 band aralashgan edi.

**Yangi naqd yozuvi yozsang `createdById` (aktyor) ni UZAT** — kassa shundan
aniqlanadi. Uzatilmasa pul «Asosiy kassa»ga tushib, egasiz qoladi
(`POST /payments` shu sababli tuzatilgan). Tahrir/qaytarishda pul O'SHA
kassaga qaytadi: `post()` avval shu manbaning oldingi naqd qatoriga
qaraydi, `reverseByRef` esa hisob + kassa bo'yicha teskari qiladi.

**O'tkazma IKKI TOMONLAMA** (`money_transfers`): beruvchi topshiradi,
oluvchi «Qabul qildim» deydi; shungacha pul beruvchida, daftarga hech
narsa yozilmaydi. Oluvchi kassani ham shu odam boshqarsa — darhol.
Bo'sh pul = balans − kutilayotgan chiqim; undan ko'p topshirib bo'lmaydi
(bank tekshirilmaydi — Click tushumi hali tizimda yo'q).

**KASSA MODELI — `docs/agents/kassa-model.md` (0-qoida + OLTI qoida, 24 holat).**
Kassa qoidasini o'zgartirishdan oldin shu hujjatni o'qing va jadvalni
yangilang; har qator `modules/ledger/cash-scenarios.int.spec.ts` da test.
Qisqasi:

0. **PULNI FAQAT KASSIR QABUL QILADI** (`money-place-rules.ts` →
   `isCashReceiver`, `CASH_RECEIVER_ROLES`). Kassani kim sanasa va kamomad
   kimga yozilsa, pulni ham o'sha oladi: naqd, Click/karta chekini
   tekshirish, qarz to'lovi, haydovchidan pul, pul qaytarish. Rahbar pul
   QABUL QILMAYDI va sexdagi umumiy kassaga tegmaydi (`isCashierHeld` —
   kassir bor-yo'qligiga QARAMAYDI): undan pul olmaydi, chiqimi kassirni
   kutadi, undan oylik bermaydi, uning kunini yopmaydi. Boshqalar pulni
   YIG'ADI va kassirga topshiradi. Naqd kassaga mas'ul — faqat kassir
   (`DRAWER_HOLDER_ROLES`). **Kassirsiz sex ishlamaydi va ISTISNO ATAYLAB
   YO'Q** (istisno — xato kiradigan joy): «Ishga tayyorlik»da `cashier`
   to'sig'i chiqadi (web/mobil havolasi va to'rt tilda matni bor).

1. **Pul qayerda tursa — o'sha kassaga** (yuqoridagi `MoneyPlaceResolver`).
2. **Chiqimni pulni BERGAN odam tasdiqlaydi** (`ExpensesService.holdsCash` /
   `statusFor`). Pulni ushlab turgan odam yozsa — darhol `approved`; boshqa
   yozsa (operator; sexdagi umumiy kassada rahbar — `isCashierHeld`) —
   `pending` = «Kassadan berilishi kutilmoqda», beruvchi «Pul berildi» /
   sabab bilan «Rad etish» (`PATCH /expenses/:id/cash-ack`). Bunday chiqim
   hisobdan AYIRILMAYDI va hal qilinmaguncha kun YOPILMAYDI. Rahbarning
   «Tasdiqlash» eshigi korxona puli chiqimini shu qoidaga yuboradi.
   Cho'ntak chiqimi — rahbar tasdig'i (QARZ qarori, `EXPENSE_APPROVE`);
   rahbarning qizil navbati faqat shu. Oylik — beruvchi yozadi, tasdiqsiz.
3. **Rahbar KEYIN ko'rib chiqadi** (`PATCH /expenses/:id/check`,
   `checked_*` ustunlari): «To'g'ri» / «Xato yozuv» (pul chiqmagan — bekor)
   / «Asossiz sarf» (pul ketgan, chiqim qoladi, jarima ish haqi oynasidan).
   Kassa hisobiga ta'sir qilmaydi, badge'i qizil emas.
4. **Yopilgan kunning naqdi — SANOQ, unga tegilmaydi.** Daftar
   (`LedgerService.post` → `assertCashDayOpen`) sanoqdan OLDINGI vaqtga naqd
   yozuvni rad etadi va «Yopilgan kunni tuzatish» ga yo'naltiradi.
   Tuzatish — alohida jadvalsiz: kechroq yozilgan chiqim/oylik yopishga
   bog'lanadi (`expenses.cash_close_id`, `employee_payments.cash_close_id` —
   derive: Cr `CASH_OVER_SHORT`, naqdga tegmaydi, kamomadni izohlaydi);
   yopilgan kundagi xato chiqim bekor qilinsa `voided_close_id` (naqd qatori
   qoladi, xarajat o'rniga kassa farqi). Natijada «izohlanmagan farq»
   (`record.corrections.remaining`). Kun qayta ochilsa bog'lanishlar
   tozalanib oddiy yozuvga qaytadi (`reopen`). `rebuild` va `reconcile`
   shu ustunlardan aynan bir xil natija oladi. `allowClosedDay` — faqat
   kassa farqi, boshlang'ich qoldiq, `rebuild` va xato yozuvni bekor qilish
   (o'sha kunda naqd sof 0). To'lov qaytarishda ikkala yozuv ham BUGUNGA.
5. **Kassirning kutilayotganlari bitta joyda** — «Kunlik yopish» tepasida:
   haydovchi puli, menga topshirilgan pul, «Pul berildi» kutayotgan chiqim.
6. **Bitta qutida bir nechta kassir — SMENA TOPSHIRISH** (`CashShiftService`,
   `cash_shift_counts`, `GET|POST /money/shifts`, web/mobil
   `ShiftHandoverCard`). Korxonalar turlicha ishlaydi va ikkalasi ham
   SOZLAMASIZ: alohida qutilar — qo'shimcha kassa; bitta quti navbat bilan —
   ketayotgan kassir sanaydi, kelayotgani «Qabul qildim» deydi. Farq QABUL
   paytida daftarga tushadi (`LedgerRefType.CASH_SHIFT`,
   `deriveFromCashShift`; `rebuild`/`reconcile` qamraydi) va TOPSHIRGAN
   kassirniki — kunni kechqurun yopgan odamniki emas. O'zi sanaganini o'zi
   qabul qilmaydi; sanoqdan keyin kassa QOLDIG'I o'zgargan bo'lsa qabul rad
   etiladi (belgi — qoldiq, VAQT emas: ilova va baza soati farqida vaqt
   bo'yicha solishtirish ishlamagan — int-test ushlagan). Ixtiyoriy va faqat
   umumiy kassada, kamida ikki faol kassir bo'lganda ko'rinadi (`enabled`).
   Uchinchi uslub — bitta qutida YONMA-YON (smena topshirmasdan): kamomadni
   hech kim bir odamga bog'lay olmaydi, shuning uchun «Javobgarlikka yozish»
   kunni yopgan kassirga QOTIRILMAYDI — o'sha kuni ishlagan kassirlar
   (`byPerson`) ro'yxatidan rahbar tanlaydi va bo'lib yoza oladi
   (`CashClosePage` → `penaltyStaff` / `sharedDay`).
   Kun hisobida «Smena topshirishda kamomad/ortiqcha» qatori (`shiftDiff`)
   va «Kim qancha» jadvali (`byPerson` — daftardagi aktyor bo'yicha, faqat
   bir nechta odam ishlagan kunda). Xabar: tur `cash_close_shortage/surplus`
   (mavzu o'zgarmaydi), matn kaliti `cash_shift_*`, aktyor — topshirgan kassir.

Boshqa himoyalar: rahbar sexdagi umumiy kassadan pulni o'zi olmaydi va
unga qo'ygan puli kassir qabul qilguncha o'tmaydi; o'zi topshirganini o'zi
qabul qilmaydi (`places` javobida `canTransferFrom` / `instantIn`, `canSend`
— chiqim/oylik manbasi). Mas'uli ketgan qo'shimcha kassa umumiy bo'ladi
(`releaseOrphanedDrawers`), pulli karta va kutilayotgan o'tkazmasi bor joy
arxivlanmaydi. O'tkazmada mijoz kaliti (`client_request_id`), xabar xatosi
amalni yiqitmaydi (`notifySafely`), rad etishda sabab majburiy, bekor
qilinsa oluvchiga `money_transfer_cancelled`. O'tish: rahbarga «Kassalar»da
bir martalik savol — «Rahbar kassasidagi N so'm sexdagi qutidami?»
(`ownerMoveHint`; N — rahbar kassasiga to'lovdan tushgan naqd). «Ha» —
Asosiy kassaga topshiriladi va kassir qabul qilgach o'tadi; javob
`money_places.move_hint_resolved_at` da, savol qayta chiqmaydi.
Guardlar: `modules/expenses/expense-model.spec.ts`,
`modules/ledger/cash-integrity.spec.ts`.

**Huquqlar BITTA joyda** (`modules/ledger/money-place-rules.ts`): kassir
kassasi — faqat egasi (rahbar ham o'zicha OLA OLMAYDI, aks holda ikki
tomonlama tasdiqning ma'nosi qolmaydi); «Asosiy kassa» — kassirlar
(`canManagePlace` rahbarga ham `true` beradi — u balansni ko'radi, lekin
har amal `isCashierHeld` bilan to'siladi; yangi amal yozsang IKKALASINI
tekshir); «Rahbar kassasi» — faqat O'SHA rahbar; «Bank» — rahbarlar.
Kassir boshqalarning balansini ko'rmaydi.

**Kunlik yopish — KASSA bo'yicha** (`modules/reports/cash-close.service.ts`).
Har kassa o'z kunini yopadi; raqamlar va ro'yxatlar AYNAN shu kassaning
daftar qatorlaridan (manba bo'yicha sof), shuning uchun summa ro'yxat
bilan doim mos. Kassani faqat egasi yopadi, rahbar kassirnikini faqat
ko'radi; qayta ochish — rahbar. Farq o'sha kassaga yoziladi. Haydovchida
hali topshirilmagan pul va tasdiqlanmagan chiqim KORXONA bo'yicha qoladi
(ular hali hech qaysi kassada emas). Eski joysiz yopishlar «Asosiy
kassa»niki. **Davr qulfi faqat eski korxona bo'yicha yopishga qaraydi**
(`placeId: IsNull()`): bitta kassir kunini yopgani butun korxonani
qulflamasin — kutilgan summa snapshot, keyingi harakat ertangi qoldiqqa
tushadi. Eski «Pul chiqarish» (inkassatsiya) tugmasi olib tashlangan —
o'rnida «Pul topshirish» (endpoint orqaga moslik uchun qolgan).

**Boshlang'ich qoldiq** (`money_places.opening_balance` + `opening_at`,
`opening_by_id`). Korxona tizimni ishlata boshlaganda kassa/karta/bankda
allaqachon pul bo'ladi — u yozilmasa birinchi oylik kassani manfiyga
tushirar, birinchi kun yopishda esa mavjud pul «ortiqcha» bo'lib chiqardi.
Daftarda: joyga debit, `OPENING_EQUITY` ga credit (`deriveFromOpening`) —
**daromad EMAS**. Faqat rahbar (`PUT /money/places/:id/opening`), Click'da
yo'q (u yerga pul faqat onlayn to'lovdan tushadi). Tuzatish — teskari yozuv
+ yangisi, **O'SHA sana** bilan (`opening_at` o'zgarmaydi): aks holda
qoldiq tuzatilgan kunga ko'chib, kunlik yopishda kirim bo'lib ko'rinardi.
Kunlik yopish uni «Kun boshidagi pul»ga qo'shadi (kun ichida kiritilgan
bo'lsa ham), kirim qatoriga emas.

**Ekranda u BIR MARTALIK sozlash — doim ko'rinadigan tushuncha EMAS.**
Ilgari kassa sahifasida uch joyda turardi (sarlavha tugmasi, balans ostidagi
«Boshlang'ich qoldiq: …» belgisi va tarix qatori) va foydalanuvchi «bu doim
chiqyapti, faqat boshida emasmi?» deb chalkashgan edi. Endi faqat ikki joyda:
tarixda o'z sanasidagi bitta qator (izohi bilan: «tizimni ishlata boshlagan
paytda bo'lgan pul — daromad emas») va kiritish/tuzatish sarlavhadagi «⋯»
menyusida (faqat rahbar). Kassalar ro'yxatida (web va mobil) ko'rsatilmaydi. Mobilda faqat O'QILADI — bir martalik
sozlash, kiritish web'da.

**«Kassalar» sahifasining shakli.** Tepada — jami pul (FAQAT hamma balans
ko'ringanda, ya'ni rahbarda: yarim yig'indi «korxonada shuncha pul bor»
degan yolg'on raqam bo'lardi), keyin ikki guruh: «Naqd kassalar» va «Bank
va kartalar». Karta amallari har doim kartaning TAGIDA, bir chiziqda.
Balansi yopiq kassada yagona amal — «Shu yerga topshirish»; balansi
ko'rinmaydigan Click umuman chizilmaydi (kassirga hech narsa aytmaydi).
Manfiy NAQD qoldiq — har doim hisobdagi bo'shliq belgisi, karta uni
ogohlantirish bilan tushuntiradi. Kassa tanlanadigan ro'yxatlarda nom
yonida BALANS turadi (`MoneyPlaceOptionLabel` — pul topshirish, oylik va
chiqim oynalari shu bitta ko'rinishni ishlatadi).

**«Pul qoldiqlari» sahifasi YO'Q — u «Kassalar»ga qo'shilgan.** Alohida
sahifa «Kassalar»dagi jami pulni kamroq tafsilot bilan takrorlardi va
rahbar «qancha pulim bor?» degan savolga ikki menyu bandidan javob olardi.
Undagi noyob narsalar ko'chdi: «Qarzlar» qatori (`CashboxDebts` — xodimlarga
to'lanishi kerak va mijozlardan olinishi kerak; xodimlar qoldig'i MANFIY
bo'lsa yashirilmaydi, «ortiqcha olgan» deb ko'rsatiladi) va daftar
tekshiruvi (`LedgerHealth`, sahifa pastida, faqat rahbar). Tekshiruv matni
ATAYLAB tor («manba yozuvlari bilan mos»): solishtiruv faqat daromad,
xodimlar qarzi, boshlang'ich qoldiq va kassa farqini qamraydi. «Qayta
hisoblash» — TASDIQ bilan (butun daftarni o'chirib qaytadan quradi) va
faqat web'da. `/finance/ledger` → `/finance/cashboxes` ga yo'naltiradi.

**Qayta qurish kassani KO'CHIRMAYDI (MUHIM).** Naqd to'lovning kassasi
to'lovning O'ZIDA — `payments.cash_place_id` (`place_id` dan alohida: u
faqat kartaga o'tkazmaning kartasi). `LedgerService.post()` uni birinchi
yozuvda muhrlaydi; ustun `update: false`, shuning uchun xom `UPDATE` bilan
yoziladi — aks holda xotiradagi eski nusxa ustida `save()` uni bo'shatib
yuborardi. Ilgari kassa hech qayerda saqlanmas va qayta qurishda xodimning
HOZIRGI rolidan aniqlanardi: kassir boshqa rolga o'tsa eski tushumlari
«Asosiy kassa»ga ko'chib, yopilgan kunlar mos kelmay qolardi. Manbasi
tanlanmagan eski chiqim va oylik uchun `rebuild()` o'chirishdan OLDIN har
manbaning hozirgi kassasini eslab qoladi (`cashPlaceHint`). Tartib:
oldingi daftar qatori → eslab qolingan kassa → aktyorning roli.

**Pul harakati (cash-flow) — manba bo'yicha SOF** (`getCashFlow`). Yalpi
debit/credit yig'indisi yolg'on gapirardi: tuzatish (teskari yozuv +
yangisi) ham kirim, ham chiqim bo'lib sanalar, kassadan kassaga o'tkazma
naqdni ikki tomonga shishirardi. Boshlang'ich qoldiq davr ichida
kiritilgan bo'lsa ham KIRIM emas — «boshidagi qoldiq»ga qo'shiladi.

**Rahbar pul oladi / kiritadi** (`owner_movements`, `OwnerMoneyService`,
`GET|POST /money/owner`, `POST /money/owner/:id/cancel`). Ilgari bunday
amal YO'Q edi: pul kassirdan «Rahbar kassasi»ga kelib, o'sha yerda abadiy
qolardi, yagona yo'l esa «Chiqim» yozish edi — u foydani noto'g'ri
kamaytiradi. Yozuv **xarajat ham, daromad ham EMAS**: daftarda pul joyi ↔
`OWNER_EQUITY` (`deriveFromOwnerMovement`), foyda-zarar (`getPnl`) unga
qaramaydi. Faqat rahbar va faqat o'zi boshqaradigan joydan (kassir
kassasidan va Click'dan emas). Naqd kassadan bor puldan ko'p olib
bo'lmaydi (`assertAvailable` — pul JISMONAN olinadi, o'tkazma bilan bir xil
qoida). **«Foydadan ko'p» esa TO'SILMAYDI va bu ataylab**: pulini qachon
olishni rahbar o'zi hal qiladi, tizim faqat ko'rsatadi. O'chirilmaydi —
sababi bilan bekor qilinadi (teskari yozuv, ro'yxatda chizilgan holda).
Kunlik yopishda alohida qatorlar (`ownerIn` / `ownerOut`), kirim/chiqimga
aralashmaydi.

**«Rahbar hisobi» — ALOHIDA sahifa** (`/finance/owner`, menyuda, faqat
rahbar; mobil `app/finance/owner.tsx` — faqat o'qish). Foyda, olingan pul,
qarzlar (`CashboxDebts`) va rahbar olgan/kiritgan pul tarixi SHU yerda.
Ilgari ular «Kassalar»da turardi, rahbar tarixi esa «Topshirishlar»
tabida — foydalanuvchi «bir-biriga aloqasi yo'q narsalar qorishib ketgan»
degan edi. «Kassalar» endi faqat bitta savolga javob beradi: pul QAYERDA
turibdi (qabul kutayotgan pul, jami, kassalar, topshirishlar BITTA
ro'yxatda — qabul kutayotgani tepada). Daftar tekshiruvi (`LedgerHealth`)
faqat FARQ topilganda chiqadi; hammasi mos bo'lsa hech narsa chizilmaydi.

Asosiy karta (`OwnerAccountCard`, «Rahbar hisobi» sahifasida) bo'sh pul
hisob-kitobini ustun bo'lib ochiq ko'rsatadi, har qator manbasiga havola,
zaxira shu yerda o'zgartiriladi. Pul olish/kiritish faqat web'da; mobil
ekran o'qiydi.

**Moliya sahifalarining vizual tili — `MoneyHero`** — VAZMIN oq karta:
ikonka o'rami, yorliq, katta (3xl) raqam, ostida kichik ko'rsatkichlar,
o'ngda oddiy tugmalar. Har sahifaning ENG MUHIM raqami tepada: «Kassalar» —
rahbarga korxonadagi jami pul, kassirga bugungi kassa va «Kunni yopish»
(`TodayCashCard variant="hero"`, rahbarga ostida `variant="strip"`);
«Kunlik yopish» — kassada bo'lishi kerak summa va kun holati; «Rahbar
hisobi» — bo'sh pul va «Pul olish»; kassa tarixi — qoldiq. Kassalar
ro'yxati — kartalar to'ri (`PlaceTile`). Yashil gradientli «hero» ATAYLAB
ishlatilmaydi: sinab ko'rilgan va foydalanuvchi uni «bachkana» deb topgan
(ulkan raqam va oq-shaffof tugmalar ish sahifasida diqqatni tortib olardi).
Bu sahifalarda sarlavhada BITTA yordam tugmasi — «Qanday ishlaydi?»
(`showHelp={false}`), ikkitasi tepani siqib qo'yardi.

**Kassa TARIXI** (`/finance/cashboxes/:id`, `PlaceStatementService`,
`GET /reports/finance/places/:id/statement`). Foydalanuvchi: «kassirning
kassasiga bu pullar qanday kelib qoldi — tushuntiradigan qism yo'q». Sahifa
qoldiqni HARAKATLARGA yoyadi: nima bo'ldi, kim qildi, qancha va shundan
keyin qancha qoldi; tepada davr boshi → kirdi → chiqdi → davr oxiri.
Manba — DAFTAR (balans ham o'sha yerdan), qatorlar MANBA bo'yicha sof
(tuzatish bitta qator, to'liq bekor qilingani ko'rinmaydi), shuning uchun
eng yangi qatorning qoldig'i kartadagi balansga teng. Ro'yxat — bank ilovalaridagidek (`PlaceMovementsList`): KUN bo'yicha
guruhlar, chapda yo'nalish belgisi (kirdi ↙ yashil, chiqdi ↗ qizil, kassa
farqi ⚖, boshlang'ich qoldiq), o'ngda summa va «Qoldiq: …». Ilgari besh
ustunli jadval edi (har qatorda bir xil ism, kirim/chiqim faqat rangdan) —
foydalanuvchi «dizayni umuman yoqmayapti» degan. Kun hisobidagi o'tkazmalar
ham QARSHI TOMON bilan («Berildi: Rahbar kassasi — Abbos»), ikki umumiy
«o'tkazma» qatori emas (`modules/money/transfer-lines.ts`, yig'indi jamiga
teng). Harakat matni BITTA
sof funksiyada — `modules/money/movement-text.ts` → `describeMovement`
(web va mobil). Ro'yxatda kassa — IXCHAM qator (nomi · qoldiq · ›), sozlash
amallari (boshlang'ich qoldiq, kartani tahrirlash, Click tushumi) tarix
sahifasida: ular ro'yxatdagi kartaga osilganda asosiy raqam ko'milardi.
Balansi yopiq kassaning tarixi ham yopiq (`canSeePlaceBalance`).

**Boshlang'ich qoldiq joyning BIRINCHI harakatidan OLDIN sanalanadi**
(`firstMovementBefore`): kiritilgan kun bilan yozilganda undan oldingi
harakatlar tarixda manfiy qoldiq bo'lib ko'rinardi.

**«Olish mumkin» — FOYDADAN EMAS, BO'SH PULDAN** (`OwnerMoneyService.summary`,
`GET /money/owner/summary`): qo'ldagi pul (kassalar + bank + kartalar) −
xodimlarga to'lanishi kerak (jonli qoldiq) − tasdiqlanmagan chiqimlar −
zaxira (`companies.owner_reserve`). Davr YO'Q. Avval «shu oy foydasi −
olingan» edi va yolg'on gapirardi: ish haqi xarajati davr yopilganda
yoziladi (haftalik/oylik ritmi kalendar oyga to'g'ri kelmaydi), daromad
esa pul kelganda — oyning foydasi sakrardi; foyda pul ham emas. Click
hisobi (avval bankka tushadi) va mijozlar qarzi (hali qo'lda emas)
kirmaydi. Kichik biznesdagi amaliyot ham shu: majburiyat va zaxiradan
ortgan pulgina rahbarniki.

**Pul harakati TOIFALAR bo'yicha** (ДДС) — «Foyda va zarar» sahifasida
(`ReportsService.cashFlowCategories`): qayerdan keldi / nimaga ketdi.
Korxona darajasida ichki o'tkazmalar (kassa ↔ kassa, Click → bank)
kirmaydi, boshlang'ich qoldiq kirim emas.

**«Qanday ishlaydi?» — moliya yo'riqnomasi** (`MoneyGuideButton`, mobil
`MoneyGuideSheet`; ma'lumot BITTA joyda — `modules/money/money-guide.ts`).
Foydalanuvchi: «haydovchidan pulni qabul qiladi, keyin nima — hech qayerda
tushuntirilmagan, odam nima qilishni bilmaydi». Yo'riqnoma EKRAN emas,
HOLAT bo'yicha («Haydovchi pul olib keldi», «Kun oxiri: kassani yopish»,
«Rahbar o'ziga pul oladi» …): qadamlar va har qadamda ish qilinadigan
sahifaga havola. Faqat foydalanuvchi roliga tegishli holatlar; joriy
sahifa holati BIRINCHI va ochiq. Doim ko'rinadigan blok EMAS — har moliya
sahifasi sarlavhasidagi tugma bilan yon panelda ochiladi (avvalgi sahifa
tepasidagi yo'l-yo'riq qatori shovqin bo'lgani uchun olib tashlangan).
Qadam matnida sozlanadigan amalning rol nomi yozilmaydi. Yangi moliya
oqimi qo'shsang — shu ro'yxatga holat va to'rtala tilga matn qo'sh.
Guard: `modules/money/money-guide.spec.ts`.

**Bildirishnoma** — mavzu `cashbox`: topshirilganda oluvchi kassani
boshqaradiganlarga (`money_transfer_pending`), qabul/rad etilganda
topshirganga. Darhol o'tgan pulda xabar yo'q (ikkinchi tomon yo'q).
Kassa nomi `data.fromKind/fromName` dan mijoz tilida chiziladi
(`render-notification.ts` → `moneyPlaceLabel`). «Kassalar» bandidagi
son (`moneyIncoming`) — menga kelgan, qabul kutayotgan pul.

**Kartalar va «pul qayerdan»** (`MoneyPlaceKind.CARD`, daftarda `card` +
`place_id`). Karta kassadan farqli QO'LDA ochiladi (rahbar, nomi bilan),
egasi ixtiyoriy; uni rahbar va egasi boshqaradi. O'chirilmaydi —
arxivlanadi. Oylik (`employee_payments.source_place_id`) va korxona puli
bilan chiqim (`expenses.source_place_id`) QAYERDAN berilgani tanlanadi —
kassa, karta yoki bank; qatorni `LedgerService.sourceLine` tanlaydi. Manba
SERVERDA tekshiriladi (`assertUsableSource` — faqat o'zi boshqaradigan joy).
Bo'sh manba = eski yo'l (naqd, aktyor kassasi). Odatiy manba bitta qoidadan:
`defaultMoneySource` (o'z kassasi → rahbar kassasi → naqd kassa; karta va
bank hech qachon odatiy emas). Chiqim tahririda manba faqat ATAYLAB
tanlanganda yuboriladi — aks holda eski chiqim tahrirlovchining kassasiga
ko'chib ketardi. Bank va kartada bo'sh pul tekshirilmaydi: kartaga tushgan
pul hali tizimga yozilmaydi.

**Kartaga o'tkazma = qo'lda Click + karta** (`payments.place_id`). To'lov
qatorida (`TenderLineDto.placeId`) mijoz QAYSI kartaga o'tkazgani tanlanadi;
pul daftarda o'sha kartaga tushadi (`deriveFromPayment`: Click +
`external_provider` yo'q + `place_id` → `card`). Onlayn Click merchant
hisobida qoladi, kartasiz qo'lda Click — eski umumiy «Click». Kartani
kiritayotgan odam BOSHQARISHI shart emas (haydovchi ham yozadi) — faqat
haqiqiy va faol bo'lsin (`assertCardTarget`); ro'yxat `GET /money/cards`
dan (balanssiz, pul yig'adigan hamma rolga). **Onlayn Click yoqilgan korxonada kartaga
o'tkazma HAM taqiqlanadi** (`assertManualClickAllowed`) — karta
ko'rsatilgani istisno emas: aks holda xodim onlayn to'lovni aylanib o'tib,
pulni kartaga oldirishi mumkin bo'lardi. Naqd alohida yoziladi.
Korxonada bitta karta bo'lsa u o'zi tanlanadi
(`TenderLinesInput`, web va mobil). Qatorni o'zi yig'adigan joylar ham
`placeId` ni uzatishi shart (`buildPaymentPayload`, qarz to'lash, avans,
mobil `PaymentSheet`) — zod sxemasi noma'lum maydonni tashlab yuboradi.
Kassir tasdiqlashda karta nomini ko'radi (`pending-handover` → `place`).
Avansni tahrirlashda (bitta usulli forma) karta `CardPicker` bilan
tanlanadi; yuborilmasa server avvalgisini saqlaydi, usul naqdga o'zgarsa
tozalaydi.

**Click → bank tushumi** (`MoneyPlaceKind.CLICK`, `POST /money/click-settlement`).
Click merchant hisobi ham pul joyi (korxonada bitta, o'zi ochiladi, daftarda
`click`, joysiz). Rahbar bank ko'chirmasidan IKKI raqamni kiritadi: bankka
tushgan summa (o'tkazma Click → Bank) va ushlangan komissiya (chiqim,
`ExpenseCategory.BANK_FEE`, manbasi Click) — ikkalasi BITTA tranzaksiyada
(`settleClick`). Ilgari Click qoldig'i cheksiz o'sib borar, komissiya esa
hech qayerda ko'rinmasdi. Click hisobiga pul topshirib bo'lmaydi (faqat
onlayn to'lovdan tushadi) va undan oylik/chiqim berilmaydi — u o'tkazma,
oylik va chiqim tanlovlaridan chiqarilgan, server ham rad etadi. Qoldiqdan
ko'p tushum TO'SILMAYDI, faqat ogohlantiriladi: eski kartasiz qo'lda Click
yozuvlari ham shu hisobda turibdi. Tushum oynasi faqat web'da.

Sahifa: `/finance/cashboxes` («Kassalar»), mobil `app/finance/cashboxes.tsx`,
umumiy qatlam `modules/money`. Guard: `modules/ledger/money-places.spec.ts`.

## Ichki tartib-qoidalar — MAZMUN, sozlama emas

`/rules` — korxonaning ichki tartib-qoidalari va xodim vazifalari. Xodim
o'z vazifasini shu yerdan o'qiydi, AI yordamchi esa savolga aynan shu
korxonaning qoidasi bilan javob beradi.

**Nega JSONB emas, alohida jadval.** `field_rules` / `timing_rules` — bir
necha o'nlab bayt sozlama, qo'llanma esa o'nlab kilobayt matn. `companies`
qatori deyarli har so'rovda o'qiladi (tenant konteksti, `/companies/branding`),
shuning uchun matn `company_rule_sections` jadvalida.

**Shablon KODDA, bazaga seed QILINMAYDI:**
`backend/src/common/rules/default-rulebook.ts` → `DEFAULT_RULEBOOK`.
Model `action_permissions` bilan bir xil — «kalit yo'q = default»:

- tegilmagan korxonada jadval BO'SH, o'qishda shablon qaytadi;
- korxona bo'limni tahrirlasa FAQAT o'sha bo'lim jadvalga tushadi;
- «Shablonga qaytarish» = override qatorini o'chirish, boshqa hech narsa emas;
- shablon yaxshilansa, tegilmagan bo'limlar hamma korxonada yangilanadi.

Birlashtirish bitta joyda: `common/rules/rulebook.ts` → `resolveRulebook`.
Yangi o'qish nuqtasi yozsang shu funksiyani chaqir, jadvalni o'zing
o'qib merge qilma.

**Bo'sh ustun = «shablonnikini ol».** Override qatorida `title`/`body`/`roles`
`null` bo'lishi mumkin. Shuning uchun bo'limni shunchaki YUQORIGA SURISH
uning matnini muzlatib qo'ymaydi (`loadOrCreateRow` matnni ATAYLAB
ko'chirmaydi) va tekshiruvlar XOM ustun emas, HAQIQIY qiymat ustida
yoziladi.

**Kimga ko'rinishi ikki manbadan.** Shablon bo'limi `roles` (aniq rollar)
yoki `action` (sozlanadigan amal) bilan yo'naltiriladi. Ikkinchisi muhim:
«Sexga qabul» qoidasini kim o'qishi kerakligi korxonaga bog'liq
(`INTAKE_CONFIRM`), shuning uchun rol shablonga qotirilmaydi. Korxona
`roles` bergan bo'lsa u shablon auditoriyasini ALMASHTIRADI (qo'shilmaydi).

**Xodim FAQAT o'ziga tegishlisini ko'radi** (`listForUser` →
`sectionsForRole`): umumiy bo'limlar va o'z roliniki. Ilgari server hamma
bo'limni yuborar, sahifa esa «Menga tegishli / Hammasi» ga bo'linardi —
foydalanuvchi «hammasini ko'rsatish shart emas» degan. Ikki ko'rinish faqat
TAHRIRCHIDA qoldi (`/rules/manage`): u hamma rol bo'limlarini tahrirlaydi.
Mobil faqat o'qiydi — u yerda bo'lim tanlovi umuman yo'q.

**Shablon matnida sozlanadigan amalning ROL NOMINI yozma.** «Qadoqlovchi
omborga qo'yadi» korxonaning yarmida yolg'on. Bunday bo'lim ikkinchi
shaxsda («siz») yoziladi. ISTISNO: bo'lim AYNAN o'sha rolga atalgan
bo'lsa (`roles: [WASHER]`) nomlash mumkin — u yerda gap rolning o'z,
sozlanmaydigan ishi haqida ketadi («buyumning asosiy yuvuvchisi»).

**Matn TIZIMNING O'Z atamasi bilan yoziladi.** Ekranda «Kechish» bo'lsa,
qoidada ham «kechish» — «kechirim» emas. Xodim qoidani o'qib tugmani
ekrandan darhol topishi kerak; yaqin ma'noli boshqa so'z uni izlashga
majbur qiladi va qoidani ishonchsiz qilib qo'yadi. Sahifa va tugma
nomlari `«...»` ichida beriladi.

Har qoida oqibatini ham aytadi («belgilang» yetarli emas: ish haqi, KPI,
jarima, mijozga aytilgan muddat).

**Guard:** `common/rules/default-rulebook.spec.ts` uchta xatoni tutadi —
(a) sozlanadigan amal bajaruvchisining rol nomi matnda; (b) tizimda
mavjud bo'lmagan atama (`kechirim` → `kechish` xaritasi); (c) `«...»`
ichidagi sahifa/tugma nomi `uz-latn.ts` da yo'q, yoki `UI_TERMS`
ro'yxatiga qo'shilmagan. Uchinchisi ikki tomonlama: interfeysdagi nom
o'zgarsa ham, shablonga qayd etilmagan yangi nom yozilsa ham qizil.

**Matn formati — cheklangan markdown, WYSIWYG EMAS va bu ATAYLAB.**
`mobile/` `frontend/src/modules/*` ni AYNAN o'sha fayllar bilan ishlatadi;
`contentEditable` ga asoslangan muharrir React Native'da umuman
ishlamaydi, ya'ni mobil xodim qoidalarni o'qiy olmasdi. Foydalanuvchi
HTML'i esa XSS yuzasi. Parser — `frontend/src/modules/rules/utils/rule-text.ts`
(`## ` sarlavha, `- ` ro'yxat, `1. ` qadamlar, `**qalin**`), web va mobil
faqat uslub qo'yadi. Fayl UI import qilmaydi; guard: `rule-text.spec.ts`.

**Modul o'chirilishi mumkin:** `companies.internal_rules_enabled`, default
**`true`** — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB qilingan
istisno (`quality_call_enabled` bilan bir xil sabab): modul faqat matn
KO'RSATADI, birorta oqimni o'zgartirmaydi. O'chirilsa menyu bandi yo'qoladi
(`NavFlags.internalRules`), marshrutni sahifaning o'zi yopadi, AI esa
qoidalardan iqtibos keltirmaydi. Matn O'CHMAYDI.

**Ruxsat:** `COMPANY_ACTIONS.RULES_EDIT` — sozlanadigan amal (default faqat
rahbar, sozlamada menejerga berish mumkin). To'rtala ulash qoidasi shunga
ham taalluqli. O'QISH — hamma rolda.

**Bildirishnoma AVTOMATIK emas.** Rahbar matnni bir necha marta tahrirlaydi;
har saqlashda butun jamoaga xabar ketsa, xabarnoma qiymatini yo'qotardi.
Shuning uchun alohida amal — `POST /rules/announce` («Xodimlarga xabar
berish»), mavzusi `rules`.

**Mobilda faqat O'QISH va bu ataylab:** qo'llanma uzun matn, uni telefonda
yozish amalda ishlamaydi. Rahbar kompyuterda yozadi, xodim ish joyida
telefonda o'qiydi.

**AI yordamchi — bilim bazasining UCHINCHI qatlami.**
`ai-assistant/company-rules-retriever.service.ts` alohida turadi va
`KnowledgeRetrieverService` ga QO'SHILMAYDI: u yerdagi embedding keshi
butun jarayon uchun bitta va statik korpusga moslangan, aralashtirilsa bir
korxonaning qoidasi boshqasining javobiga tushib ketardi. Kesh kaliti —
`companyId + rules_version` (nashr raqami har tahrirda o'sadi). Qoidalar
promptga tushgan javob KESHLANMAYDI — 15 daqiqalik javob keshi eski
qoidani ko'rsatib turardi.

**Qoidalar ish TARTIBINI belgilaydi, RUXSATNI emas.** Korxona matnga
«kassir buyurtmani o'chira oladi» deb yozsa ham, ruxsat har doim
`action_permissions` dan keladi — promptda ham shunday yozilgan. Aks holda
qo'llanma matni himoya qatlamini aylanib o'tadigan yo'lga aylanardi.

Tahrir SAHIFANING o'zida (`/rules`), sozlamalarda emas: qo'llanmani tor
sozlamalar ustunida tahrirlab, keyin boshqa ekranda o'qib ko'rish ikki
nusxa ekran yasagan bo'lardi. Sozlamalarda faqat o'chirgich va tahrir
huquqi: «Sozlamalar → Ish qoidalari → Ichki tartib-qoidalar».

O'zgarishlar `domain_audit_logs` ga tushadi (`entity_type = 'company_rules'`,
`diffFields` shaklida).

## Buyurtma turi, shoshilinch va va'da muddati

Ilgari `orders.priority` (normal/express/urgent) ikkita mustaqil tushunchani
bitta ustunda saqlardi va «standart + shoshilinch» ni ifodalab bo'lmasdi.
Endi ular **ajratilgan**:

- **`orders.order_type`** (`OrderType`: `standard` | `express`) — mijoz bilan
  tuzilgan shartnoma, ya'ni MUDDAT. Qabulda tanlanadi, kamdan-kam o'zgaradi.
- **`orders.is_urgent`** (bool + `urgent_reason`, `urgent_marked_at/by`) —
  dispetcherlik bayrog'i, «hozir shu bilan shug'ullaning». Turdan MUSTAQIL:
  standart buyurtma ham shoshilinch bo'ladi. Sabab MAJBURIY.

**Aralashtirmang:** shoshilinch muddatni o'zgartirmaydi, faqat navbatdagi
o'rnini. Mijoz bilan yangi sanaga kelishilgan bo'lsa — va'dani alohida
o'zgartirish kerak.

### Navbat tartibi — bitta manba

`common/utils/order-queue-rank.util.ts` (`queueRank` + `queueRankSql`) va uning
web/mobil oynasi `frontend/src/modules/orders/utils/queue-rank.ts`. Tartib:
**shoshilinch → kechikkan → bugun → tezkor → standart → eng yaqin muddat.**
Shoshilinch muddatdan ham oldinda — «hamma ishni qo'yib turib shuni qiling»
degani shu. Yangi ro'yxat yozsang shu funksiyani chaqir, o'z CASE'ingni yozma
(ilgari tartib uch xil joyda uch xil edi).

### Tayyor bo'lish muddati (ilgari «va'da muddati») — avtomatik

`common/utils/promise-deadline.util.ts` + `common/services/order-promise.service.ts`.

**Nomi va ma'nosi (2026-11-10, foydalanuvchi bilan kelishilgan).** `promised_at`
— gilam qachongacha qadoqlanib TAYYOR bo'lishi kerak, TOPSHIRISH muddati EMAS.
«Va'da» nomi rad etilgan: mijozga bu so'z aytilmaydi (botda «Tayyor bo'ladi»),
sanani odam emas formula qo'yadi. Ekranda «Tayyor bo'lish muddati» (ru «Срок
готовности», en «Ready-by date»); ustun nomi tarixiy. Qarz qaytarish «va'da
sanasi» — haqiqiy mijoz va'dasi, u o'zgarmaydi.
- **Tayyor = `orders.ready_at`** (`common/utils/order-ready.util.ts` →
  `nextReadyAt`, yozuvchi `syncOrderStatus`; migratsiya `1793160000000`):
  hamma tirik buyum qadoqlangan yoki keyingi bosqichda; qayta yuvishga
  qaytsa TOZALANADI (muddat yana sanaladi); `pending_intake` (mijoz qabul
  qilmay qaytgan) tayyorlikni o'zgartirmaydi. Faqat sex oqimida.
- **Tayyor buyurtmada muddat BAJARILGAN:** «Kechikkan»ga tushmaydi, muddat
  eslatmasi ketmaydi (ilgari omborda mijozni kutayotgan gilam har kuni
  «muddati o'tgan» edi). Tayyor buyurtmaning muddati — faqat kelishilgan
  yetkazish oralig'ining OXIRI; reja yo'q bo'lsa muddat yo'q. Qoida BITTA:
  backend `effectiveDeadline` (`deadline-urgency.util.ts`) = SQL
  `effectiveDeadlineSql` (`LEAST`, `ready_at`) = web/mobil
  `resolveEffectiveDeadline` (javobda `readyAt` yo'q bo'lsa holatdan).
  Ilgari TS «eng yaqini», SQL «reja bori» ni olardi va oraliq BOSHIGA qarardi.
- **«Vaqtida» = tayyor bo'lgan payt ≤ muddat**, yopilish emas: mijoz tanlagan
  kech sana sexning kechikishi emas (`business_day_stats.on_time`,
  `late_completion` tekshiruvi, yopilgan buyurtma belgisi «Vaqtida
  tayyorlandi»). Eski yozuvda `ready_at` yo'q — yopilish (zaxira).
- **Muddat tug'ilishidanoq o'tmaydi:** hisob buyum olingan paytdan oldin
  qolsa («o'sha kuni 18:00», gilam 19:00 da) — keyingi kunning o'sha soati.
- **Faqat ISH kunlari sanaladi** (`common/settings/work-calendar.ts`,
  `computePromisedAt(…, calendar)`): «3 kun» = 3 ish kuni, dam olish kuni
  olingan gilamda «o'sha kuni» — keyingi ish kuni, muddat dam olish/bayramga
  tushmaydi. Kalendar ALOHIDA EMAS — `attendance_rules.workDays/holidays`
  (davomat bilan bitta); «Sozlamalar → Ish qoidalari → Sexning ish kunlari»
  (`WorkCalendarCard`, `workCalendar` + `workCalendarTouched` — faqat shu
  ikki maydon yoziladi, `withWorkCalendar`). Hech qachon kiritilmagan
  (`workCalendarOf` → `null`) — har kun sanaladi (bugungi xatti-harakat;
  aks holda Du–Sha standarti 7 kun ishlaydigan sexning muddatini cho'zardi).
  Kalendar FAQAT avtomatik hisob uchun: qo'lda kelishilgan sana bayram ham
  bo'la oladi — forma faqat eslatadi (`isPromiseDayOff`,
  `promisedAtDayOff`), ish ham to'silmaydi (foydalanuvchi bilan kelishilgan:
  mijoz istagi ustun). Forma matni «N ish kuni» (`countsWorkingDays`).
  Eski muddatlar qayta hisoblanmaydi.
- Hali qilinmagan: muddatni ish hajmiga (m², buyum soni, quritish)
  moslash — alohida qaror.
Guard: `common/utils/order-ready.util.spec.ts`, `common/settings/work-calendar.spec.ts`,
frontend `modules/orders/utils/deadline-urgency.spec.ts`, `promise-work-calendar.spec.ts`.

- Sanoq **buyum qo'lga tekkan kundan** (`orders.picked_up_at` — haydovchi olib
  keldi yoki mijoz o'zi keltirdi), buyurtma yaratilgan kundan EMAS.
- **Buyum olinmaguncha MUDDAT YO'Q** (`promised_at` = null). Haydovchi qachon
  boradi — oldindan noma'lum, shuning uchun qabulda taxminiy sana qo'yish
  mijozga soxta va'da berish bo'lardi (va yetib bormagan buyurtma «kechikkan»
  bo'lib ko'rinardi). `computePromisedAt` `picked_up_at` bo'lmasa `null`
  qaytaradi — yaratishda ham, tur o'zgarganda ham.
- Muddat `picked_up_at` yozilganda paydo bo'ladi
  (`refreshPromiseAfterIntake`) va `PROMISE_RECALCULATED` jurnalga tushadi.
- **`promise_manual = true` bo'lsa hech qachon bosilmaydi** — operator mijoz
  bilan boshqa sanaga kelishgan bo'lishi mumkin. Admin tahririda sana berilsa
  `true`, `null` berilsa avtomatikka qaytadi.
- Joyida yuvishda kun qo'shilmaydi: va'da = `on_site_scheduled_at`.
- **Qabulda sana ko'rsatilmaydi ham, kiritilmaydi ham** — u hali mavjud emas.
  Forma faqat QOIDANI yozadi: «Buyum olingandan keyin 4 kun ichida
  tayyor bo'ladi» (`utils/promise-preview.ts` → `promiseLeadDays`, kun soni
  `/orders/form-data` → `promiseRules` dan). Kun sonini matnga qotirmang —
  u korxona sozlamasidan keladi.
- Bo'sh sana maydoni turgan bo'lsa operator uni to'ldiradi, to'ldirilishi
  bilan `promise_manual` yoqilib, buyum qabul qilinganda avtomatik hisoblash
  O'CHIB qoladi. Shuning uchun qo'lda kiritish faqat «Boshqa sana kelishildi»
  tugmasi ortida. Tahrir oynasida maydon ochiq — u yerda o'zgartirish ataylab
  qilinadi.

### Kelishilgan vaqt — NUQTA emas, ORALIQ (olib kelish va yetkazish)

Mijoz kamdan-kam aniq soat aytadi: «kun davomida», «soat 14 gacha», «2 bilan
5 orasida». Ilgari bitta soat maydoni (`datetime-local`) bor edi va operator
tasodifiy soat yozardi — «kun davomida» deyilgan buyurtmaga 10:00 qo'yilib,
15:00 da borgan haydovchi «5 soat kechikdi» bo'lib chiqardi (logistika,
hisobot «vaqtida», AI tahlili). Onfleet (`completeAfter/Before`), Routific,
Yandex Routing, Urbantz — hammasida oraliq, kechikish OXIRIDAN.

**Saqlash:** `*_scheduled_at` — oraliq BOSHI (tartib, eslatma, kun
bo'yicha muddat eskicha ishlaydi), `*_window_end` — OXIRI, `*_window_kind` —
mijoz NIMA DEDI (`exact` | `range` | `until` | `day`; bo'sh = eski yozuv,
aniq vaqt). Migratsiya `1792990000000-OrderTimeWindows` soati 00:00 eski
rejalarni «kun davomida» qiladi (ular amalda «faqat sana» edi).

**Qoida BITTA joyda:** backend `common/utils/time-window.util.ts`
(`normalizeTimeWindow` — server mijozga ishonmaydi: «kun davomida»
chegarasi va «… gacha» boshini o'zi qo'yadi; `windowDeadline` /
`windowDeadlineSql`; `reminderAnchor`; `timeWindowLabel`), web/mobil
`modules/orders/utils/time-window.ts` (forma, holat, matn). Uchala ustun
BIRGA yoziladi (`windowColumns`) — faqat boshini almashtirish eski oxirni
qoldirib buzuq oraliq berardi; tozalanadigan joyda uchalasi ham.

- **Kechikish chegarasi** — oraliq oxiri; aniq vaqtda boshi +
  `EXACT_TIME_GRACE_MINUTES` (30, ikki tomonda bir xil — guard). Kechikish
  hisoblaydigan HAR joy shuni ishlatadi: logistika taxtasi (`deadlineAt`,
  `late`), hisobot «vaqtida», `driverPunctuality`, kechikkan yetkazish
  sanog'i. Yangi joy yozsang `*_scheduled_at` ga to'g'ridan-to'g'ri qarama.
- **Eslatma** «kun davomida» da YO'Q (boshi yarim tun — 23:00 da kelardi),
  «… gacha» da oxiriga.
- **Tartib — CHEGARA bo'yicha, boshi bo'yicha emas.** Haydovchi
  vazifalari ro'yxati, olib kelish reysi (`sortPickupStops` — SQL bilan bir
  xil), dispetcher navbati: shoshilinch → tezkor → oraliq OXIRI
  (`windowDeadlineSqlFor`). Boshi bo'yicha «kun davomida» (00:00) bugun
  10:00 dagi aniq vaqtdan ham oldin chiqardi. Logistika taxtasi
  `deadlineAt` (oraliq oxiri) bo'yicha; haydovchi paneli (`driverRoute`):
  reys tartibi → kechikkan → shoshilinch → chegara (haydovchi ilovasi
  bilan bir xil — ilgari shoshilinch panelda eng pastda qolardi).
- **Haydovchi ekranida reys TAXMINI** (`OrderStopRouteService.estimate`,
  `POST /orders/driver/{pickup|delivery}-stops/plan` — mijoz EKRANDAGI
  tartibni yuboradi, sudrab hali saqlanmagani ham to'g'ri hisoblansin;
  hisob «Optimal tartib» bilan bir xil `simulateRoute`). Har kartada KATTA
  raqam (①②, birinchisi «Keyingi»), «~19:35 yetib borasiz · 4,2 km» va
  ulgurish nuqtasi (ulguradi / vaqt qisqa / «… kech yetasiz»); tepada reys
  xulosasi «8 manzil · 66 km · oxirgisiga ~21:52» va hisob qayerdan
  (mashina / telefon / sex). Ulgurmaydiganlar ogohlantirishi shu taxmindan
  — «Optimal tartib» bosilmasa ham. Matn bitta joyda:
  `modules/orders/utils/driver-route-plan.ts` (web va mobil). Pinsiz
  manzilda taxmin yo'q («Xaritada nuqta yo'q»). Ilgari kartada faqat
  kichik kulrang «3 / 8» bor edi — foydalanuvchi «shunchaki ketma-ket
  turadi» deb ko'rsatgan.
  **Reys sarlavhasi — ODDIY GAP, ostida QOIDALAR alohida qatorda**
  (`routeHeadline`, `routeFacts`, `routeHowItems`; web `DriverTasksList`,
  mobil `DriverRouteOptimizeBar` — bir xil). Sarlavha: «Bugungi reys: 8 ta
  mijoz» / «Hammasini taxminan 00:57 da tugatasiz · jami 73,3 km yo'l».
  Ostida ikonkali faktlar: hisob QAYERDAN boshlandi («hozirgi joyingizdan»
  / «mashinangiz turgan joydan» / «joyingiz noma'lum — sexdan»), har
  mijozda necha daqiqa turish olindi, hisob qaysi navbat bilan (kartadagi 1, 2, 3 … yoki odatiy navbat). Navbatni KIM qo'ygani aytilmaydi: yetkazishda raqamni sexdan berishda tizim o'zi qo'yadi va «o'zingiz belgilagansiz» yolg'on chiqardi. Eng pastda
  ochiladigan «Tartib va vaqt qanday hisoblanadi?» — 5 band. Kartadagi km
  ham manbasini aytadi: birinchisida «sexdan / joyingizdan 11,6 km»,
  keyingilarida «oldingi mijozdan …» (`routeStopLine` + `from`). Ikki
  variant rad etilgan: «7 manzil · ≈57 km · oxirgisiga ~00:37» qisqartmasi
  va bitta qatorga tiqilgan «Sexdan hisoblandi · har manzilda ~10 daqiqa ·
  km — oldingi manzildan» («tushunarsiz»); ma'lumotni OLIB TASHLASH ham rad
  etilgan — «qayerdan hisoblanayotgani muhim». «Optimal tartib» bosilganda
  tugmada yuklanish, so'ng natija faqat O'ZGARGANI, sarlavha tilida («0,5 km kam
  yurasiz, kechikish 55 daqiqa kamayadi»; «Yo'l: 60,4 → 59,9 · oxirgisiga:
  01:07 → 01:07» tushunarsiz deb rad etilgan) yoki «allaqachon eng qulay edi»; «yangilandi» toast'i olib tashlangan — unga zid
  chiqardi).
  **Navbat qatori tizim TAVSIYASI bilan solishtiradi** (`summary.recommended`,
  `routeGain` — sof, `routeOrderFact`): taxmin so'rovining o'zida
  `planTimedRoute` ham hisoblanadi (qo'shimcha xarita so'rovisiz). Eng qulay
  bo'lsa «Kartadagi 1, 2, 3 … navbati — eng qulay tartib» (✓), aks holda
  «… eng qulayi emas: tizim tavsiyasi bilan 14,8 km kam yurasiz, 35 daqiqa
  erta tugatasiz» + «Tavsiyani qo'llash». Tartibni o'zgartirish — sudrash,
  «Reysda yuqoriga/pastga» — «Tartib saqlandi — vaqtlar qayta hisoblandi»
  toast'ini beradi. Ilgari qo'lda o'zgartirish jim saqlanar va haydovchi
  tavsiyadan chetga chiqqanini bilmasdi. Solishtirish tartibi: kechikadigan
  mijozlar soni → jami kechikish daqiqasi (soni bir xil bo'lsa ham bir soat
  kech borish muhim) → km/vaqt; tavsiya kechikishni oshirsa hech qachon
  «yaxshiroq» emas; arzimas farq (< 2 km va < 10 daqiqa) aytilmaydi.
  «Optimal tartib» natijasi ham SHU `recommended` dan (bosishdan oldingi
  taxmin — ikkala tartib bir paytda hisoblangan): ikki taxminni solishtirish
  o'tgan vaqtni «9 daqiqa kech tugatasiz» qilib ko'rsatardi.
  **«Ulgurmaysiz» ro'yxati — har buyurtma QATOR** (`routeLateItems`, web va
  mobil): #raqam va ism, «Kelishilgan: … · Yetib borasiz: …», qizil «… kech»
  va «Qo'ng'iroq» tugmasi (xabar aynan qo'ng'iroqni so'raydi). Mobil
  `Callout` ga shu uchun ixtiyoriy `children` qo'shilgan.
  **Reys HOZIRGI mijozdan keyin boshlanadi** (`activeLead`,
  `findActiveStopRow` — «bir vaqtda bitta mijoz» to'sig'i bilan BITTA so'rov,
  `active-stop.query.ts`). Ilgari «Menga biriktirilgan» reysi haydovchi
  to'g'ridan-to'g'ri 1-mijozga boradi deb hisoblanar, «Yo'lda» dagi mijoz
  e'tiborga olinmasdi — vaqtlar 20–40 daqiqa erta chiqardi. Endi: yetib
  kelgan bo'lsa (tugma yoki joydan) qolgan turish vaqti, aks holda u yergacha
  yo'l + turish; keyingi mijozlar O'SHA nuqtadan va o'sha paytdan
  (`summary.activeStop`, `from: 'active'`). Ekranda «Hozirgi mijoz #284
  tugagach hisoblandi (~14 daqiqa qoldi)», kartada «hozirgi mijozdan 9,9 km».
  Nuqtasi yo'q faol mijozda taxmin qilinmaydi va bu aytiladi. Taxmin
  bitta manzilda ham; yo'lda har 1 daqiqada, aks holda 2 daqiqada
  yangilanadi (har amaldan keyin darhol). Kechikish operator/mijozga
  avtomatik aytilMAYDI — alohida qaror.
  Manzilda turish QOTIRILMAGAN: korxonaning oxirgi 30 kundagi
  tashriflari medianasi (`order_visits`: yetib kelish → ketish/amal,
  2 soatdan uzoq yozuv olinmaydi), olib kelish va yetkazish ALOHIDA,
  kamida 5 tashrif, 3–45 daqiqa; kam bo'lsa 10 va matn «~10» (o'rtacha
  emas) deydi (`stopServiceMinutes`, `OrderStopRouteService.serviceMinutes`,
  1 soat kesh). «Optimal tartib» ham shu raqam bilan. Tirbandlik
  hisobga OLINMAYDI (OpenStreetMap yo'l vaqti).
- **Reys — BITTA KUNNING rejasi** (`route-day.ts` → `groupByRouteDay`,
  server aksi `time-window.util.ts` → `routeDayOf`; guard solishtiradi).
  Ilgari «Menga biriktirilgan» dagi hamma buyurtma bitta reys edi:
  ertangi «kun davomida» mijozga kechasi «~01:11 yetib borasiz», «Optimal
  tartib» esa ertangini bugungilar orasiga qo'yardi. Kun = kelishilgan vaqt
  boshlanadigan Toshkent kuni; o'tib ketgani — BUGUN (kechikkan, tepada);
  vaqtsiz — alohida, reysga kirmaydi. Ekranda KUN CHIPLARI — «Bugun 4 ·
  Ertaga 4 · Keyinroq 1 · Vaqtsiz 1» (foydalanuvchi tanlagan variant; ketma-ket
  bo'limlar «yaxshi emas» deb rad etilgan): bir vaqtda BITTA kun, «Bugun»
  doim (bo'sh bo'lsa «Bugun reys yo'q» + keyingi kunga tugma), qolganlari
  faqat buyurtma bo'lsa. Reys sarlavhasi, taxmin, km, «Ulgurmaysiz» va
  «Optimal tartib» faqat «Bugun» da; boshqa kunda — izoh qatori va raqamsiz
  yig'ilgan kartalar. Server ham faqat bugungilarni tartiblaydi, qolganlari
  reysdan keyin avvalgi tartibda (`optimizePickupStops` /
  `optimizeDeliveryStops`). Reys tablarida hammasi BITTA sahifada
  (`limit: 100`) — aks holda chip sonlari yarim bo'lardi. Ish vaqtidan
  tashqarida (`summary.afterHours`, davomat `workStart`/`workEnd`) qoidalar
  ro'yxatida «Hozir ish vaqtidan tashqari…» qatori; taxmin baribir hozirdan.
- **Haydovchi SAFARI** (`driver_trips` + `driver_trip_pauses`,
  `DriverTripService`, qoidalar sof — `orders/trip-rules.ts`, holat BITTA
  so'rovdan — `trip-state.query.ts`; migratsiya `1793000000000`). Ilgari
  «reys» tushunchasi yo'q edi: mashina to'lib sexga qaytsa yoki haydovchi
  yoqilg'iga ketsa, vaqtlar hamon «hozirdan ketma-ket» hisoblanar,
  dispetcherga soxta «yetib bormadi» chiqardi. Kelishilgan qarorlar:
  - safar O'ZI boshlanadi — birinchi «Yo'ldaman» / «Yetkazishni boshlash»
    (`ensureStarted` o'sha tranzaksiyada); mashina bo'shasa o'zi yopiladi
    (`endIfVanEmpty` — topshirish va oxirgi yetkazishdan keyin); kechagi
    yopilmagan safar bugun ochiq SANALMAYDI (`isTripOpenToday`);
  - safargacha — REJA: «Bugungi reja», «Hozir chiqsangiz … tugatasiz»;
  - TO'XTASH — sabab (yoqilg'i/tushlik/ta'mir/boshqa) + taxminiy vaqt
    (5–180): reys qolgan daqiqaga suriladi, dispetcherda «yetib bormadi»
    va «signal yo'q» chiqmaydi (`logisticsAttention` → `paused`);
  - «Sexga qaytaman» (mashina to'ldi) — qolganlari KEYINGI safar: hisob
    sexdan, topshirishdan (`WORKSHOP_HANDOVER_MINUTES`) keyin; sexda
    «Mashinadagilarni topshirish» — BITTA amal (`completePickupAll`, har
    biri oddiy `completePickup`);
  - reys oxiriga «sexga ~HH:MM» qo'shiladi (`returnAt`).
  **Sexda yuklangan gilam safar EMAS** — haydovchi hali sexda turibdi
  (foydalanuvchi ko'rsatgan), safar birinchi manzilga yo'lga chiqqanda boshlanadi.
  Haydovchi AMALDA yo'lda (olib kelish yoki yetkazishga chiqqan), lekin
  yozuv yo'q bo'lsa — safar TIKLANADI (`loadOrInferTripState`): aks holda
  funksiyadan oldin yo'lga chiqqan haydovchida «To'xtash» umuman chiqmasdi
  (foydalanuvchi topgan). Panel — `DriverTripBar` (web `pages/tasks`, mobil
  `features/tasks`); reja holatida ham ko'rinadi va safar qachon
  boshlanishini aytadi (yashirilganda haydovchi tugmani topolmagan).
  **Haydovchi ekranlari — «Hozir» va «Reja», tur tablari YO'Q** (2026-10-30,
  foydalanuvchi bilan kelishilgan; eski Olib kelish/Yetkazish va ichidagi 10
  ta bosqich tabi olib tashlangan: haydovchi «qaysi bosqich?» emas, «hozir
  nima qilaman?» deb o'ylaydi). Menyu: Bosh sahifa (kun xulosasi, ALOHIDA,
  aralashmaydi), «Hozir» (`/tasks`, `DriverNowView`) va «Reja»
  (`/tasks/plan`, `DriverPlanPage`, mobil tab `plan`: Bugun, Ertaga, Keyinroq,
  Vaqtsiz, Navbat, Xarita). Boshqa haydovchilar — faqat SON
  (`otherDriversToday`), mijoz va pul ma'lumoti berilmaydi. Tarix —
  «Natijalarim». Eski `/tasks?phase=…&stage=…` havolalari
  `legacyDriverTaskHref` bilan yangi joyiga boradi (`driver-now.ts`, web va
  mobil). Sex birinchi manzil bo'lsa olinadigan kartalar ochiq — «Qabul
  qildim» ularda. Mashinada topshiriladigan gilam bo'lsa ham reysda SEX
  to'xtashi chiqadi («Sex — 1 ta topshirish, 2 ta olish»), tugma shu yerda.
  Guard: `modules/orders/utils/driver-now.spec.ts`.
  **«Hozir» — BITTA savol: hozir nima qilaman (2026-11-12, kelishilgan;
  avvalgi «to'rt raqam + besh bosqichli chiziq + uch tab» varianti bekor —
  telefonda «Yetib keldim» 1286 px da, ekrandan tashqarida edi).** Tepada
  `DriverWorkBar` — ish kuni, yo'l holati va mashina BITTA ixcham qatorda,
  «Oxirgi buyurtmalar», «Ishni tugatish», «To'xtash», «Sexga qaytaman» va
  mashina «⋯» ortida (ochilsa to'liq panel + «Yig'ish»). To'liq panel O'ZI
  ochiq turadi, amal kutilganda: ish boshlanmagan, to'xtashda, sexga
  qaytyapti, mashina so'rovi, kechadan mashinada gilam. Ostida
  `DriverRouteView view="work"`: hozirgi ish (yoki reysning birinchisi)
  asosiy tugmasi bilan birinchi ekranda, «Keyin — bugungi reys (N)», so'ng
  «Bugun olib kelinadi». «Mashinamda» — tab emas, pastda ochiladigan qator.
  Haydovchi matnlarida «safar» yo'q («Yo'ldasiz», «keyingi reys»).
  **Bosh sahifa QOLADI** (foydalanuvchi talabi), lekin «Hozir» ni
  takrorlamaydi: holat jumlasi + «Ishga o'tish», «Bajarildi» / «Qoldi»
  (`driverTodayKeys` — «Hozir» bilan bir manba), haq, va faqat BOR muammo
  (topshirilmagan pul, kechikkan yetkazish, kechadan mashinada gilam).
  «Reja → Navbat» da muddat chiplari yo'q (`DriverTasksList hideUrgency`).
  Bosqich chizig'i (`DriverFlowBar`) ekrandan olib tashlangan, hook
  (`useDriverFlow`) qoladi.
  **Kun BOSQICHLARI — bitta ketma-ketlik** (2026-10-30, foydalanuvchi
  «reja ham, hozir ham chalkash» deb rad etgan; `driverFlowStep`, `useDriverFlow`,
  `DriverFlowBar`, web va mobil): Yuklash → Reys → Yo'lda → Sexga → Tugadi. Safar
  faqat «Yo'lga chiqish» (reysdagi birinchi mijoz, `firstRouteStop`) yoki
  kartadagi «Yo'ldaman» bilan boshlanadi. Hamma gilam olingach Reys bosqichi o'zi
  ochiladi. Mashina bo'sh bo'lsa «Olmasdan chiqish» (`skip`, `loadDone`,
  ogohlantirish bilan), qolganlari keyingi safarga. «Yo'ldaman» bekor qilinsa va
  safarda hech narsa bajarilmagan bo'lsa safar yopiladi (`closeIfNotDeparted`),
  haydovchi Reys bosqichiga qaytadi; oldindan yozilgan buyum bekor qilishni
  to'smaydi, faqat «Mashinaga oldim» to'sadi. «Keyingi manzillar» tabi faqat
  Yo'lda bosqichida; sexga qaytayotganda hozirgi ish — topshirish.
  **«Mashina to'ldi»** (`POST /orders/driver/route/van-full`,
  `users.driver_route.vanFull`, kun bo'yicha): sig'im tizimga noma'lum, shuning
  uchun haydovchi sex kartasida o'zi aytadi. Sexda qolganlari reysdan chiqadi
  (`leftAtWorkshop`, «Hozir» tepasida bekor qilish bilan), mashina bo'shaguncha
  tizim unga hech qaysi turdan yangi ish bermaydi (`ctx.loadFull`), bo'shagach
  belgi o'zi tushadi. Tizim bergan va yuklanmagan buyurtma `releaseNotLoaded`
  bilan navbatga qaytadi, dispetcher bergani haydovchida qoladi.
  **GIBRID REYS QOIDASI (2026-11-12, foydalanuvchi bilan kelishilgan —
  pastdagi «tartibni haydovchi tanlaydi» ni ALMASHTIRADI).** Reysning
  umurtqasi — yetkazishlar (manzil va vaqt aniq). Olib kelish reysga faqat
  ANIQ nuqta bilan kiradi; nuqtasi TAXMINIY (`search`/`map`) yoki YO'Q
  olib kelish reysda emas — `DriverRouteService.todayStops` → `loose`,
  javobda `loose` kalitlari, ekranda reys ostida «Bugun olib kelinadi»
  (vaqtsiz, raqamsiz, «qo'ng'iroq qilib boring»). Sababi: gilam yuvishda
  olib kelish nuqtasi ko'pincha operator taxmini, unga «~19:35 yetib
  borasiz» va «Optimal tartib» yolg'on edi. Bosqich, «qolgan manzil» va
  «Yo'lga chiqish» reys + `loose` dan (`driverTodayKeys`). Tartib tanlovi
  OLIB TASHLANGAN: doim «avval yetkazish» (`loadPref` saqlanganini
  o'qimaydi, `PUT …/route/mode` eski mobil uchun qoldi va e'tiborsiz),
  «Optimal tartib» tugmasi yo'q (`RoutePlanHeader hideOptimize`) —
  «Tavsiyani qo'llash» qoladi, `betterMode` taklifi yo'q. Taqsimlash:
  taxminiy nuqtali olib kelish yo'l bilan emas, ISH YUKI bilan beriladi
  (`pickLooseDriver`, tavsiyada `approxPin`); nuqtasizi avvalgidek
  `no_location`. «Yo'l-yo'lakay» qo'shish hozircha faqat bir joydagi
  tashrif (aniq nuqtali olib kelish yetkazishlardan keyin). Guard:
  `dispatch/order-dispatch.int.spec.ts` («gibrid reys»).
  **«Bugungi reys» — olib kelish va yetkazish BITTA ro'yxatda** (web
  `DriverRouteView view=current|next|plan`, mobil `DriverRouteMixedList`). Server — `DriverRouteService` (`GET|PUT /orders/driver/route`,
  `PUT …/route/mode`, `POST …/route/optimize`, `POST …/route/plan`):
  bugungi manzillar ikkala turdan (`pickupRouteStops` /
  `deliveryRouteStops`, faol mijoz chiqariladi — reys u tugagan joydan),
  kalit `phase:orderId`. **Tartibni haydovchi tanlaydi va istalgan payt
  almashtiradi** (`DriverRouteMode`: avval yetkazish — ODATIY, chunki
  odatda ertalab yetkaziladi; aralash; avval olib kelish) — tanlov
  `users.driver_route` da ESLAB QOLINADI, navbat esa faqat O'SHA kuni
  (`day`). Tanlov almashsa navbat serverda O'ZI qayta quriladi.
  Optimallash — `planGroupedRoute` (`routing-rules.ts`, sof): har guruh
  o'z ichida `planTimedRoute`, keyingisi oldingisining OXIRGI manzilidan va
  o'sha paytdan; «Aralash» — bitta guruh. Har manzil O'Z turishi bilan
  (`serviceMin` massiv: olib kelishda o'lchash uzoqroq) — faktda
  «yetkazishda ~8, olib kelishda ~12 daqiqa» (`stopMinutesByLeg`).
  **«Hozir» bloki — reys ustida** (`useActiveDriverStop`, web
  `DriverRouteView`, mobil `DriverRouteMixedList`): yo'lda yoki mijoz
  oldida turgan buyurtma (`activeStop`) TO'LIQ karta bo'lib tepada, ostida
  «Keyin — bugungi reys». Reys faol mijozni ATAYLAB chiqarib tashlaydi
  (u tugagan joydan hisoblanadi), shuning uchun ilgari haydovchi reysda
  faqat «Keyingi» ni ko'rardi va hozirgi ishini boshqa tabdan izlardi
  (foydalanuvchi ko'rsatgan). Reysda boshqa manzil bo'lmasa — «bugungi
  reysdagi oxirgi manzil».
  **Navbatdan chetlab o'tish** = kartadagi «Yo'ldaman» / «Yetkazishni
  boshlash»: manzil faol bo'lib reysdan chiqadi va QOLGANLARI o'sha joydan
  qayta tartiblanadi. Bu SERVERDA (`DriverRouteService.get`): navbat
  ASOSI (`basis` — faol mijoz + manzillar to'plami) o'zgarsa — boshqa
  mijozga yo'l oldi, yangi buyurtma tushdi, biri yakunlandi — navbat o'zi
  qayta tuziladi, qaysi ekran yoki qurilmadan bosilgani muhim emas (avval
  faqat ochiq «Bugungi reys» ekrani qilardi). FAQAT haydovchi navbatni
  qo'lda surmagan bo'lsa (`manual`), aks holda uning tartibiga tegilmaydi.
  **Tavsiya BARQAROR** (`bestRoute`, `order-stop-route.service.ts`):
  `planTimedRoute` taxminiy va natijasi boshlang'ich tartibga bog'liq edi —
  «Avval yetkazish» o'zi tuzgan navbatga darrov «eng qulayi emas, 25 km kam
  yurasiz» der edi (foydalanuvchi ko'rgan). Endi bir nechta boshlanishdan
  (joriy, teskari, chegara bo'yicha) quriladi, yaxshilanish to'xtaguncha
  takrorlanadi va JORIYDAN faqat aniq yaxshi bo'lsa olinadi; «Optimal
  tartib» ham, taxmindagi tavsiya ham SHU funksiyadan. Guard:
  `orders/best-route.spec.ts`. Izoh («Tartib va vaqt qanday hisoblanadi?»)
  «Bugungi reys» da o'z bandlari bilan (`routeHowItems(…, mixed)`: reys
  tartibi, boshqa mijozga borish, har turning turishi, sudrashsiz).
  **SEX TO'XTASHI — «Sex — N ta gilamni olish»** (`WORKSHOP_STOP_ID =
  'workshop'`). Bugun yetkaziladigan, lekin gilami hali SEXDA turgan
  buyurtmalar («Menda»: `ready_for_delivery`, `workshop_released_at IS
  NULL` — `heldDeliveryRouteStops`) reysga kiradi: o'zlari alohida
  manzil bo'lib emas, BITTA sex to'xtashi orqali (turish
  `WORKSHOP_HANDOVER_MINUTES`), ulardan keyingi yetkazishlar sexdan va
  o'sha paytdan hisoblanadi. Tartib SEGMENT bilan (`segment`, `bestRoute`
  segmentdan chiqarmaydi): safar boshlanmagan — sex 0, qolganlari 1
  (ertalab avval sexga); safarda — mashinadagilar va olib kelishlar 0,
  sex 1, sexdagilar 2. Sexdagi yetkazish bilan bir joydagi olib kelish 2
  ga o'tadi — bitta tashrif bo'lsin. Sexga qaytayotganda yoki sex nuqtasi
  yo'q bo'lsa to'xtash yo'q. Bu yerga faqat REJALASHTIRILGAN yetkazish
  tushadi (rejalashtirish qadoqlangandan keyin) — «tayyor emas» holati
  YO'Q. Kartada har buyurtmaning ombor joyi yoki javoni
  (`workshopPickupPlaces`) va izoh: har kartada «Qabul qildim» bosiladi.
  Web `WorkshopStopCard` (`pages/tasks`), mobil `features/tasks`.
  **Karta matni** (foydalanuvchi «chalkash» degan): BUYURTMA soni, gilam
  emas («Sexdan olish — 2 ta buyurtma» — bitta buyurtmada bir nechta buyum);
  ostida NEGA («Bu yetkazishlar sizda, gilamlari hali sexda»); hisob
  sexdan boshlansa «~16:25 yetib borasiz · sexdan 0 km» emas — «Reys sexdan
  boshlanadi» (`workshopStopLine`); joy yorlig'i bilan («Javon D2» /
  «Ombor A», `workshopPickupPlaceLabels`); izohda kim beradi va «Qabul
  qildim» qayerda (rolsiz — «sexdagi xodim»).
  Taqsimlash (qaysi buyurtma qaysi haydovchiga) — pastdagi «Buyurtmalarni
  haydovchilarga TAQSIMLASH».
  **BITTA TASHRIF — bir joydagi bir nechta ish** (`same-spot.ts`,
  backend va `modules/orders/utils` — `SAME_SPOT_METERS` = 60, guard
  tenglikni tekshiradi). Gilam yuvishda «tozasini topshirib, kirini olib
  ketish» oddiy hol; ilgari «Avval yetkazish» ularni 1- va 5-o'ringa
  ajratib, haydovchini bir uyga ikki marta yuborardi (+17 km). Endi:
  `bestRoute` bir joydagilarni BITTA to'xtash qilib rejalaydi (turishlar
  qo'shiladi, oraliq — eng qat'iysi, ichida tanlangan tartib turi
  birinchi); «bir vaqtda bitta mijoz» to'sig'i o'sha joydagi ikkinchi
  ishni o'tkazadi (`assertNoOtherActiveStop` → `findActiveStopRows` +
  `sameSpot`; kartada ham — `activeStop.lat/lng`); ro'yxatda ular bir
  ramkada, «Bitta tashrif — shu manzilda 2 ta ish» (`groupSameVisits`,
  web va mobil). **Boshqa tartib kamroq kechiktirsa — aytiladi**
  (`summary.betterMode`, `otherModeGain`): faqat KECHIKISH bo'yicha (km
  uchun haydovchi tanlovi buzilmaydi) — kamroq mijozga kechikadi yoki
  jami ≥ 20 daqiqa kam; faktda «Aralash tartibda 1 ta mijozga kamroq
  kechikasiz» + «O'tish». Surish — kartadagi «Reysda yuqoriga/pastga» (`onRouteMove`,
  umumiy navbatga saqlanadi), kartalarda tur belgisi (`showPhase`).
  Mashina SIG'IMI noma'lum — «avval olib kelish» da mashina to'lib qolishini
  tizim bilmaydi, shuning uchun tanlov haydovchida. Migratsiya
  `1793010000000-DriverRoute`. Guard: `routing-rules.spec.ts`
  («guruhli reys»).
  **To'xtash o'zi tugaydi — haydovchi «Davom etish»ni unutishi normal**
  (foydalanuvchi bilan kelishilgan): ish amali («Yo'ldaman», «Mashinaga
  oldim», «Yetib keldim», topshirish, yetkazish — `endOpenPause`) yoki
  HARAKAT (REJALANGAN vaqt tugagach, kamida 3 daqiqadan keyin, tracker/telefon
  ≥ 3 m/s — `pauseMoveCheckFrom`, `settlePauseByMovement`, o'qishda) to'xtashni
  yopadi. Reja ichidagi harakat to'xtashning o'zi: shoxobchaga haydash ham.
  To'xtash safarga bog'lanmaydi: yuksiz haydovchi ham oladi (`openForPause`),
  tugagach yuksiz safar yopiladi (`closeEmptyTrip`, ekran rejaga qaytadi) va
  sexga qaytayotganda ham ishlaydi — qaytish to'xtashdan keyin davom etadi. Cho'zilsa —
  «Uzaytirish» OYNASI (qancha qolgani, +10/15/30/60 va yangi
  taxminiy yo'lga chiqish vaqti; `pause/extend`, jami ≤ 360) — panelda
  tugmalar qatori emas, bitta tugma. Reja + 15 daqiqadan
  (`PAUSE_OVERRUN_GRACE_MINUTES`, `pauseStatus`) keyin ham turgan bo'lsa
  jimlik TUGAYDI: dispetcherga `pause_overrun` («Bekzod to'xtashdan
  qaytmadi — Yoqilg'i, 15 daqiqa edi, 40 daqiqa o'tdi», bildirishnoma
  `logistics_pause_overrun`) va oddiy «yetib bormadi» / «signal yo'q» qaytadi.
  Taxtada haydovchi ostida «To'xtashda: Yoqilg'i · 8 daqiqa qoldi / oshdi»
  (`openPausesForCompany`, `drivers[].pause`). Safar «Ishdan ketdim» va
  mashinani «Topshirish» bilan YOPILADI (`endTripForDay` →
  `closeOpenVehicleShift`) va o'sha kuni qayta TIKLANMAYDI — «bugun boshqa
  ishlamaydi» holati. Tungi smena yo'q, shuning uchun safar kun bo'yicha.
  **Sexga qaytish SABABI bilan** (`TRIP_RETURN_REASONS`: mashina to'ldi,
  ish vaqti tugadi, boshqa — «nosoz» ATAYLAB yo'q: buzilgan mashina
  sexga yura olmaydi, yo'lda tuzatiladigani to'xtash «Ta'mir»; `driver_trips.return_reason`) — oynada
  to'xtash kabi ikonkali kataklar; haydovchi panelida «Sexga qaytyapsiz:
  Mashina to'ldi», taxtada «Sexga qaytyapti: …» (`returningTripsForCompany`,
  `drivers[].returning`). Sabab ixtiyoriy — eski mobil ilova yubormaydi.
  Guard: `orders/trip-rules.spec.ts`.
- **Reysda kartalar YIG'ILADI** (foydalanuvchi tanlagan variant):
  «Keyingi» (birinchi) to'liq ochiq, qolganlari ixcham —
  `DriverStopCompact` (web `pages/tasks`, mobil `features/tasks`): o'rin,
  taxmin, kelishilgan vaqt + manzil, «Qo'ng'iroq» va «Navigatsiya», ↑/↓.
  Bosilsa ochiladi, ochiq kartada «Yig'ish». Ochiq kartada ham reysda:
  «Sizga biriktirilgan» banneri yo'q (hammasi haydovchiniki), buyumlar
  jadvali bitta «Buyumlar (N) · summa» qatoriga yig'ilgan (mijoz oldida —
  nuqson rasmi uchun — ochiq). Ilgari 8 manzil ~5700px edi, endi ~2100px.
  Faqat reys bosqichlarida (`isDriverRouteStage`), boshqa ro'yxatlar
  o'zgarmagan.
  **Karta yuzida faqat oddiy strelka** (`ExpandToggle` — odatda fonsiz,
  hoverda TO'RTBURCHAK tugma; ramka va dumaloq hover rad etilgan). Reysda surish (↑/↓) karta yuzida EMAS: kompyuterda
  chapdagi ⠿ bilan sudrash, ochiq kartaning amallar qatorida «Reysda
  yuqoriga / pastga». Ikki katta ↑↓ + «Ochish» so'zi, keyin ramkali
  vertikal ↑/↓ guruhi + dumaloq strelka — ikkalasi rad etilgan. Hoverda
  FAQAT soya: fon kulranglashsa karta sahifaga qo'shilib ketardi, hoshiya
  rangi o'zgarsa shoshilinch/tezkor kartaning qizil/sariq chizig'i
  yo'qolardi (shunday xato bo'lgan).
- **«Optimal tartib»** (`planTimedRoute`, `StopWindow {open, close,
  exact}`): manzillar chegarasi tartibida eng arzon joyga qo'yiladi —
  kechikadiganlar soni → jami kechikish → aniq vaqtdan surilish → reys
  tugashi. Oraliq boshidan oldin yetib borilsa KUTILADI (erta borilmaydi),
  «kun davomida» yo'l bo'yicha qulay joyga tushadi, aniq vaqtdagi 30
  daqiqalik muhlat rejada ataylab sarflanmaydi. Ilgari vaqt nuqta edi va
  oraliq boshi qat'iy muddat bo'lib, «kun davomida» doim «ulgurmaydi»
  chiqardi.
- **Matn mijoz aytganidek**: «Ertaga, kun davomida», «Bugun, 14:00–17:00»,
  «2-noyabr, 14:00 gacha» — Telegram (`formatOrderWindow`), push,
  bildirishnoma (`data.windowEnd/windowKind` → `when`), AI, kartalar.
  «Ertaga 00:00» hech qayerda chiqmasin.
- **Forma** — `TimeWindowField` (web `components/orders`, mobil
  `features/orders`): kun → mijoz nima dedi (ikonkali kartalar) → soat →
  «Mijozga aytiladi». Kechikish qoidasi formada ATAYLAB yozilmaydi —
  operator vaqt kelishadi, kechikish haydovchi/rahbar tushunchasi
  (foydalanuvchi «nega kechikish haqida ma'lumot berilyapti?» deb rad
  etgan). Ixtiyoriy maydonda «Vaqt kelishildi» O'CHIRGICHI: o'chiq —
  bitta «Vaqt hali kelishilmagan» qatori (navbatda turadi, kechikmaydi);
  qayta yoqilsa oxirgi tanlov qaytadi. Avvalgi «Vaqtni olib tashlash»
  havolasi + punktir quti rad etilgan. Tez oraliqlar (ertalab/tushdan
  keyin/kechqurun) — yorliq, qoida emas.
  **Soat — erkin kiritish EMAS, 15 daqiqa qadamli RO'YXAT**
  (`TIME_STEP_MINUTES`, `timeSlotOptions`; web `TimeSelect`, mobil `Select`):
  «18:12 – 20:12» mijozga aytiladigan vaqt emas (foydalanuvchi ko'rsatgan).
  **O'tib ketgan vaqt tanlanmaydi:** o'tgan kun (web `min`, mobil
  `minimumDate`), bugun o'tgan soatlar ro'yxatda yo'q (boshlanish — hozirgi
  qadamdan, 14:07 da 14:00; tugash — keyingisidan), tez oraliq bugun
  kesiladi yoki o'chadi (`presetForDay`). Qoida `timeWindowDraftError`
  (`errors.step`, `errors.pastTime`) — eski qadamsiz/o'tgan qiymat ro'yxatda
  ko'rinadi, lekin saqlash uchun qayta tanlanadi. Server ham: O'ZGARGAN
  oraliq oxiri o'tgan bo'lsa rad (`assertWindowNotPast`; o'zgarmagani jim —
  kechikkan buyurtmaning boshqa maydonini saqlash yiqilmasin). Qadamni server
  talab QILMAYDI — eski mobil ilova erkin soat yuboradi. Botdagi «Bugun/Ertaga» va ombordagi taxminiy sana
  formani «kun davomida» bilan ochadi — operator o'zgartiradi.
- **Vaqt qatori bosqichga qarab** (haydovchi kartasi, web va mobil): olib
  kelish vaqti (KELISHILGAN) faqat gilam hali olinmaguncha; «Mashinada» da
  o'rnida «Mijozdan olindi: Bugun 23:26 · 6 daqiqa oldin» (yetkazishda —
  «Sexdan olindi», yetkazish vaqti qoladi — u hali oldinda). Ilgari
  «Mashinada · Hozirgina» (tab nomining takrori) va o'tib ketgan «Olib
  kelish vaqti» yonma-yon turib chalkashtirardi.
- **Kartadagi belgi** — `TimeWindowBadge` / `timeWindowStateLabel`: hali
  erta → «… dan keyin», ichida → «Hozir borish mumkin», oxiriga bir soat →
  «… ichida ulgurish kerak», o'tdi → «… kechikdi».
- Sex buyurtmasida olib kelish vaqti haydovchi olmaguncha buyurtma
  sahifasidan o'zgartiriladi (admin tahriri, «pickup» bo'limi).

Guardlar: `common/utils/time-window.util.spec.ts`,
`frontend/src/modules/orders/utils/time-window.spec.ts` (muhlat bir xil,
vaqt kiritiladigan 8 ekran `TimeWindowField` ishlatadi).

### Buyurtmalarni haydovchilarga TAQSIMLASH

Foydalanuvchi bilan kelishilgan model (`common/settings/dispatch-rules.ts` —
sozlama va sof qoidalar, modul `modules/dispatch`, migratsiya
`1793020000000-OrderDispatch`). Ilgari navbat — «kim birinchi bossa»
poygasi edi, xabar BARCHA haydovchilarga ketardi, yetkazish navbati esa jim.

- **Usul — korxona sozlamasi** (`companies.dispatch_rules`, «Sozlamalar → Ish
  qoidalari», `DispatchSettingsCard`, `GET|PUT /dispatch/settings`, saqlash
  faqat rahbar): `manual` (STANDART — bugungi xatti-harakat), `suggest`
  (tayinlash oynasida tavsiya), `auto` (tizim beradi). `offersFrom` — «Buyurtma berish boshlanishi» (07:00):
  undan oldin TIZIM bermaydi. **Cheklovlar faqat tizim rejasiga, odamni TO'SMAYDI**
  (foydalanuvchi: «fors-major bo'ladi, ish to'silmasin»): haydovchi navbatdan istalgan
  payt o'zi oladi, dispetcher biriktiradi. `from`/`to` — «Mijozlarga
  borish vaqti», haydovchi ish vaqti EMAS: tik soat bilan to'xtamaydi, oraliq
  faqat vaqti kelishilmagan buyurtmaga (`visitWindow`), kelishilgan vaqt ustun
  (vaqtdan tashqari buyurtmani — 06:00 yoki 22:00 ga kelishilgan — tizim bermaydi,
  `isOffHoursOrder`: haydovchi navbatdan o'zi oladi; `to` = `00:00` — yarim tungacha;
  `off_hours_order_open`, hech kim olmasa dispetcherlarga
  `off_hours_order_unclaimed`, ertalabkisi oldingi ish kunida — `offHoursNoticeDue`;
  yo'ldagi buyurtmali mashinaga «ish vaqtidan tashqari» va «bazaga qaytmadi» signali
  chiqmaydi). **Gilam mashinada qolib ish tugasa** (`carpetsInVan`): to'silmaydi
  (sex yopiq bo'lishi mumkin), oyna ogohlantiradi, mashina navbati YOPILMAYDI
  (`closeOpenVehicleShift`, `closeStaleAssignments`), ertalab `driverFlowStep` → `return`
  («Avval sexga topshiring») va `stuck_in_van` + `overnight` — jiddiy, qayta xabar. **Biriktirilgan vaqtdan tashqari ishni ekran TO'SMAYDI** (`offHoursWork`, `isDutyActive`):
  ish kuni yopiq bo'lsa ham 4 soat qolganda tugmalar ochiq, «Ishga keldim» sexdan uzoqda
  rad etilishi mumkin; yo'lga chiqish ish kunini o'zi ochadi. Ish kuni sanasi va safar
  ham 04:00 da almashadi (`dutyDateOf`, `isTripOpenToday`). Reys kuni 04:00 da
  almashadi (`ROUTE_DAY_START_MINUTES`, faqat aniq vaqtli buyurtmaga; hisobot,
  kassa va maosh kuni o'zgarmaydi), oraliq yarim tundan o'tadi. Haydovchi vaqti maoshdan
  chiqadi (`hasFixedHours`, alohida belgi YO'Q): faqat buyurtmadan haq oladigan
  o'zi tanlaydi va «Oxirgi buyurtmalar» (`driver_duty_days.last_orders_at`) ni
  bosadi; oylik/kunlik — davomat jadvali, ish vaqtiga sig'maydigan berilmaydi
  (`windowWithinShift`), tugma ish tugashidan 1 soat oldin. Yo'l teng bo'lsa
  bugun kam bajargan oldin (`DONE_WEIGHT_MINUTES`). IKKI chegara (`capacitySkip`,
  faqat avtomatikda — tavsiyada dispetcher ataylab ko'proq beradi):
  `pickupAhead` (4) — haydovchida hali mashinaga olinmagan olib kelishlar
  («oldinda»), biri olinishi bilan keyingisi; `deliveryPerTrip` (5) — gilami
  sexda turgan yetkazishlar («bir safarga»). Eski `maxOpen` o'qishda
  `pickupAhead` bo'ladi (DTO uni qabul qiladi, e'tiborsiz). Mashina SIG'IMI
  tizimga noma'lum — `deliveryPerTrip` MAKSIMUM, kvota emas.
- **Sexda YUKLANMAGAN yetkazish navbatga qaytadi** (`releaseNotLoaded`,
  sof `leftAtWorkshop`): tizim bergan (`auto`), sexdan berish boshlanmagan
  buyurtma; haydovchi u berilgandan KEYIN sexdan boshqalarini olib ketgan
  (`workshop_released_at`) va 10 daqiqa (`DISPATCH_LOAD_GRACE_MINUTES`)
  o'tgan. Iz — `order_driver_returns.reason = 'not_loaded'`; `declinedBy`
  uni faqat haydovchining safari yopilguncha hisobga oladi (keyingi
  yuklashda sig'ishi mumkin). Navbat kartasida «… sexdan olmadi».
- **Yangi kelgan haydovchiga o'tkazish** (`rebalance`, sof
  `rebalanceWorth`): faqat YETKAZISH, faqat `auto`, gilam javonda va
  buyurtma oxirgi ish kuni boshlanishidan OLDIN berilgan; ball
  ≥ 15 daqiqa yaxshi va kechiktirmasa (har kichik farqda «sizdan olindi»
  xabari yog'ilmasin). Olib kelish KO'CHIRILMAYDI (haydovchi mijozga
  qo'ng'iroq qilgan bo'lishi mumkin) — taxtada `pickup_imbalance` tavsiyasi:
  ishdagi haydovchida ≥ 3 ta kutayotgan olib kelish va boshqa ishdagi
  haydovchi bo'sh (`PICKUP_IMBALANCE_MIN`), amal — haydovchi paneli.
  Sozlama kartasi: har qoida qator (belgi, nom, bir qator izoh, o'ngda
  − N +), ostida «Tizim kimga beradi» izohi.
- **KIM BERGAN — qoidaning markazi** (`orders.pickup_assign_source` /
  `delivery_assign_source`: `manual` | `auto` | `claim`). Bo'sh + haydovchi
  bor = eski yozuv, DISPETCHERNIKI deb o'qiladi (`effectiveAssignSource` —
  shubhada tegilmaydi). Yozuvchilar: dispetcher tayinlashi va qabuldagi
  tanlov — `manual` (faqat haydovchi O'ZGARGANDA, vaqtni tahrirlash pinlamaydi),
  o'zi olish / «Yetkazishni boshlash» / berish taklifi qabuli — `claim`,
  avtomatik — `auto` (`assignDriver` / `assignDeliveryDriver` ning `opts.source`).
  Taxtada (`assignSource`), haydovchi kartasida va panelda «Tizim berdi» /
  «Dispetcher biriktirgan» (`assignSourceKey`, o'zi olgani belgisiz).
- **Haydovchi QAYTARISHI** (`driver-return.ts`, `handBackBlock`): faqat gilam
  qo'lga olinmagan (olib kelishda `pending`, yetkazishda javonda va sexdan
  berish boshlanmagan). Dispetcher biriktirganini o'zi qaytarmaydi — 403 va
  «Qaytarish so'rovi» (`POST /dispatch/orders/:id/return-request`,
  dispetcherlarga `driver_return_request`). Sabab (`DRIVER_RETURN_REASONS`:
  mashina to'la, ulgurmayman, uzoq, mijoz boshqa vaqt aytdi, boshqa — izoh
  majburiy) eski `release-claim` endpointlariga BODY bo'lib keladi (eski
  ilova bo'sh yuboradi — qabul qilinadi). Iz `order_driver_returns`: tizim shu
  buyurtmani unga QAYTA BERMAYDI (`declined`), «mashina to'la» — safar
  yopilguncha olib kelish berilmaydi, rahbar sanaydi. Dispetcher xabarida
  sabab (`pickup_released` / yangi `delivery_released` — ilgari yetkazishdan
  voz kechgan haydovchining O'ZIGA «sizdan olindi» ketardi).
- **Haydovchidan haydovchiga BERISH** (`OrderTransferService`,
  `order_transfer_requests`, `/dispatch/transfers…`): faqat bugun ishdagi va
  qabul qila oladigan hamkasbga (tavsiya tartibida), 15 daqiqa, buyurtmaga
  bitta ochiq taklif. Qabul qilinmaguncha buyurtma BERUVCHIDA (pul topshirish
  naqshi); qabul — oddiy `assignDriver` (jurnal, «sizdan olindi — endi
  Sardor»). Qabulda holat qayta tekshiriladi; boshqa yo'l bilan o'tgan
  buyurtmaning taklifi ro'yxatda ko'rinmaydi. Dispetcher biriktirganini bera
  olmaydi; haydovchi boshqasidan SO'RAY OLMAYDI (ataylab — «tortib olish»
  bahsi). Ekranda vazifalar tepasida `TransferRequestsCard` (web va mobil).
- **«Bugun ishda»** — `driverPresence` (logistika taxtasi bilan BIR qoida)
  endi ish kuni TUGAGANINI ham biladi: safar `checkout` / `released` bilan
  yopilgan va undan keyin mashina ham, amal ham yo'q — `left` (`source:
  'trip'`). Yengil so'rov — `operations/driver-presence.query.ts`
  (`driverPresenceMap`, `poolNotifyDriverIds`). Navbat xabari
  (`new_order_open`, yangi `delivery_pool_open`) faqat ishdagilarga, hech kim
  ishda bo'lmasa — hammaga.
- **Tavsiya / tanlov** (`OrderDispatchService.evaluate`, sof `pickDriver`,
  `rankDriverOptions`): buyurtma har ishdagi haydovchining BUGUNGI reysiga
  qo'shib ko'riladi (`DriverRouteService.stopsFor` — sex to'xtashi va
  segmentlar bilan; `OrderStopRouteService.routeCost`). Ball = qo'shimcha
  HAYDASH vaqti (kutish emas — bo'sh haydovchi kechki buyurtmani «kutish»
  uchun olmasdi) + ish yuki (`LOAD_WEIGHT_MINUTES` × ochiq) + boshqalarning
  qo'shimcha kechikishi. Yangi kechikadigan bo'lsa avtomatik bermaydi.
  Muddati o'tgan buyurtmaning o'z kechikishi hisobga olinmaydi (kimga bersa
  ham kech), ertangisi bugungi reysga qo'shib hisoblanmaydi (`laterDay` —
  faqat ish yuki). Matn bitta sof funksiyada — `modules/dispatch/utils/
  dispatch-text.ts` (`suggestionLine`, web va mobil). Yo'l matritsasi bitta
  so'rovda isitiladi (`warm`), yo'l xizmati yiqilsa 1 daqiqa qayta
  urinilmaydi (`RoutingService.downUntil`) — aks holda oyna 10+ soniya kutardi.
- **Avtomatik tik** (`DispatchScheduler`, har daqiqa, faqat `auto`
  korxonalar, soatlar ichida): avval ishdan ketgan / ish boshlanib bir
  soatdan keyin ham ko'rinmagan haydovchidagi BUGUNGI `auto` / `claim`
  buyurtmalar navbatga qaytadi (dispetcher biriktirgani qoladi — taxtada
  `absent_holds`), so'ng navbat (shoshilinch → tezkor → chegara, ko'pi bilan
  15 ta) beriladi. Bera olmasa sababi `orders.dispatch_block` da va navbat
  kartasida («Tizim bermadi: …» — `no_driver`, `no_location`, `late`, `busy`,
  `near_deadline` — haydovchi qaytargan va vaqt bir soatdan kam qolgan:
  jim qayta berilmaydi). Berilganda dispetcherlik bildirishnomasi o'sha
  («Tayinlagan: Tizim (avtomatik taqsimlash)»).
  **Tik qoidalari (2026-11-12, sof — `dispatch-rules.ts`, int-test
  `dispatch/order-dispatch.int.spec.ts`):** navbat `sweepOrder` bilan —
  tekshirilmaganlar avval, bera olinmaganlar eng eski tekshiruvdan (15 talik
  chegara faqat yo'l hisobiga; ilgari berib bo'lmaydigan 15 ta buyurtma
  ortidagilarni abadiy to'sardi). Bloklangan buyurtma yo'l hisobi bilan
  `DISPATCH_RECHECK_MINUTES` (3) da bir marta qayta ko'riladi (`recheckDue`), yangisi
  darhol — ilgari xaritasiz/kechikadigan buyurtma har daqiqa bekorga hisoblanardi. Yoqilgan yo'l xizmati javob bermay masofa
  taxminiy chiqsa tizim BERMAYDI — `no_route` (`routeCost().approx`,
  `RoutingService.enabled`; `ROUTING_URL=off` da taxmin — kutilgan tartib),
  tavsiyada km oldida «≈». Qaytarib olish `reclaimDue`: «kelmadi» har
  haydovchining O'Z ish boshlanishidan (`driverWorkStartMinute`, taxta bilan
  bir xil), vaqtini o'zi tanlaydigan haydovchining O'ZI olgani (`claim`)
  faqat u ishni tugatganda qaytadi (foydalanuvchi bilan kelishilgan).
  Haydovchi ishidagi «bugun» (bajargani, «mashina to'la», reys navbati,
  yopilgan safar) 04:00 dan — `routeDayKey` / `dutyDayStart`.
- **Menyu: «Sex» — gilam SEX ichida, «Logistika» — gilam sex bilan mijoz orasida**
  (2026-11-12, foydalanuvchi bilan kelishilgan — 2026-11-02 dagi bo'linishni ALMASHTIRADI:
  qabul, qaytgan va sexdan berish «Logistika»da turib, sexdagi odam o'z ishini ikki menyudan
  izlardi). «Sex» (`workshopNavGroup`, `nav.operations`; huquq bo'yicha, bo'sh bo'lsa
  chizilmaydi): Sexga qabul → Qaytgan buyurtmalar → Yuvish → Qadoqlash → Ombor → Sexdan
  berish. «Logistika» (`logisticsNavGroup`): Tayyor buyurtmalar → Haydovchilar → Xarita →
  Mashinalar. Xarita BITTA — «Mashinalar» dagi «Xaritada» bo'limi olib tashlangan
  (`/vehicles?view=map` → `/operations/logistics/map`). «Bajarilmagan ishlar» sahifasi YO'Q —
  taxtadagi «Muammolar» ro'yxatining TEPASIDA (`FailedVisitTile`), son «Haydovchilar»
  bandida; `/failed-visits` taxtaga yo'naltiradi. Mashina muammolari (`vehicleStatus().attention`:
  signal yo'q, tracker jim) ham shu ro'yxatning oxirida — «Ochish» mashina sahifasiga.
  Bitta buyurtma — bitta qator (`deskAttention` → `onePerOrder`: qaytarish so'rovi, so'ng
  jiddiyrog'i) — ilgari bir buyurtma uch tekshiruvdan uch karta bo'lardi. Guard: `lib/logistics-menu.spec.ts`. Har sahifa
  alohida, «Haydovchilar»
  ichiga tiqilmaydi. **Qabul sahifalari gilam QAYERDAN kelgani bilan ajraladi, taqdiri bilan EMAS** (taqdirni qabul
  qiluvchi o'zgartira oladi, unda buyurtma sahifadan sahifaga sakrardi). «Sexga qabul» — birinchi
  marta kelgan (`intent=inbound`, `NEW_INTAKE_SQL`, tablar: Yangi olib kelindi, Mijoz kutilmoqda).
  «Qaytgan buyurtmalar» (`/returned-orders`, `ReturnedOrdersPage`, huquq `canAccessIntake`) —
  mijozga chiqib qaytgan hammasi (`intent=came_back`: `rework` + `not_accepted`, tablar: Qayta
  yuvish, Mijoz olmadi; `ops-counts` → `returned`, `intake/count` → `cameBack`), taqdir SHU yerda
  hal bo'ladi: yuvish navbati, ombor yoki «Tayyor buyurtmalar». `/intake?tab=returned|rework`
  yangi sahifaga yo'naltiradi. Ikki yangi sahifa `NavFlags.logisticsPages` ostida — faqat web.
- **Logistika tuzilmasi (2026-11-02, foydalanuvchi bilan kelishilgan, sahifalar shundan
  quriladi):** ISH (qozonda → biriktirilgan → yo'lda → mijoz oldida → bajarildi /
  bajarilmadi), GILAM joyi (mijozda → mashinada → sexda) ishdan ALOHIDA, HAYDOVCHI
  beshta holat (ishda emas, bo'sh, band, to'xtashda, sexda; «Oxirgi buyurtmalar» —
  belgi; «safar» faqat ichki), ish KIMDA (qozon — daqiqa va km YO'Q; reys — vaqt,
  xarita, tartib; hozirgi ish). Tizim taklif qiladi, odam qaror qiladi, hech narsa
  to'silmaydi.
- **«Bajarilmadi» — mijoz topilmadi** (`POST /orders/:id/visit-failed`,
  `failPickupVisit`, `VISIT_FAILED_REASONS`, `orders.visit_failed_at`): haydovchidan
  olinadi va «Logistika → Haydovchilar» taxtasidagi «Muammolar» ning tepasiga tushadi
  (`FailedVisitTile`, taxta javobida `failedVisits`, qizil son `ops-counts` → «Haydovchilar»
  bandi; natija: yangi vaqt, biriktirish yoki bekor). Qo'ng'iroqlar
  navbatiga YOZILMAYDI — oddiy qatorlar orasida yo'qolardi, buyurtmaga bog'lanmasdi
  (bot so'rovlaridagi rad etilgan xato). Navbatda TURMAYDI. Haq YOZILMAYDI (rahbar qarori: pullansa
  soxta «Bajarilmadi» ko'payadi), haydovchi tizimning «qaytargan» ro'yxatiga
  tushmaydi. Mijoz boshqa vaqt aytsa — bu emas, «Yangi vaqt».
- **Haydovchida BITTA tugma — «Ishni boshlash»** (`DriverDutyRow`, web). Davomat
  — RAHBARGA hisobot, ish boshlash — TIZIMGA signal; haydovchi uchun bitta harakat.
  Davomat yoqiq bo'lsa tugma yuz so'raydi (`AttendanceCheckScreen`), yuz yoki joy
  o'tmasa «Belgilamasdan boshlash» — ish TO'XTAMAYDI, rahbar «Belgilamasdan
  ishlagan» ni ko'radi. Uydan chiqadigan haydovchi uchun joy tekshiruvi sozlamadan
  o'chiriladi (`locationFreeRoles` yoki xodimga). Ishni boshlagan joy
  (`driver_duty_days.start_lat/lng`, yoki davomat joyi) reys hisobining boshi
  (`startPoint`), «sexdasiz» deb taxmin qilinmaydi.
- **ISH KUNI — tizim faqat shunga beradi** (`driver_duty_days`, migratsiya
  `1793040000000`, funksiyalar `driver-tracking/driver-duty.ts`,
  `GET /dispatch/duty/me`, `POST …/duty/start|end`; Tookan/Onfleet «On
  duty»). Avtomatik taqsimlash va tavsiya `isOnDuty` ni tekshiradi: ish
  kunini boshlagan, davomatda kelgan yoki qo'lida gilam bor. Mashina olgani
  yoki biror amal qilgani — taxmin: taxtada «ishda», lekin tizim bermaydi
  (`not_started` — «Ishni boshlamagan»). Davomat yoqilgan korxonada «Ishga
  keldim» ish kunini O'ZI ochadi, «Ishdan ketdim» — yopadi (ikki tugma
  bo'lmasin); web'da tugma davomatga olib boradi, mobilda (belgilash ekrani
  hali yo'q) oddiy tugma. «Ishni tugatish» = «Ishdan ketdim» oqibati: safar
  va mashina navbati yopiladi. Ekranda «Bugungi ishim» kartasining birinchi
  qatori (`DriverDutyRow`, web va mobil), boshlanmagan holat asosiy tugma.
  **Ishlayotgan odam «boshlanmagan» bo'lib TURMAYDI** (productionda safardagi
  haydovchi «Ish kuningiz hali boshlanmagan» va «Safarda · 20:38 dan beri»
  bilan yonma-yon ko'ringan). Haydovchining O'ZI qilgan ish amali ish kunini
  ochadi: yo'lga chiqish (`DriverTripService.ensureStarted` → `'trip'`),
  mashinani o'zi olish yoki uning so'rovi tasdiqlanishi (`'vehicle'`).
  Rahbar biriktirgan yoki kechadan qolgan mashina — OCHMAYDI (bu uning
  amali emas). Yozuvi yo'q, lekin safarda turgan haydovchida
  `myDuty` ish kunini safar boshidan TIKLAYDI (`loadOrInferTripState`).
  Ekranda kalit buyurtmalar ostida (`['orders','driver-duty']`) — ish
  amalidan keyin qator darrov yangilanadi.
- **«Hali kelmagan» ≠ «kelmadi»** (`isAwayFromWork`, `driverWorkStartMinute`,
  `DRIVER_ABSENT_AFTER_MINUTES` = 60 — taxta va avtomatik qaytarish BIR qoida).
  Ish boshlanishi davomat jadvalidan (shaxsiy jadval ustun), davomatsiz —
  taqsimlash soatidan. Undan bir soat o'tmaguncha «ishda yo'q odamda
  buyurtma» muammosi chiqmaydi, qatorda kulrang «Hali kelmagan · ish 09:00
  da» (`deskStateLabel`, web va mobil). Ilgari ertalab 07:30 da butun jamoa
  qizil muammo edi.
- **Qaytarish so'rovi SAQLANADI** (`order_return_requests`, migratsiya
  `1793030000000`; buyurtmaga bitta ochiq). Taxtadagi «Muammolar» da
  `return_request` — «Rad etish» (`POST /dispatch/return-requests/:id/reject`,
  izoh bilan, haydovchiga `driver_return_rejected`) yoki «Boshqaga berish»
  (oddiy tayinlash — buyurtma boshqasiga o'tgach so'rov o'zi tushadi: faqat
  hali o'sha haydovchida va qo'lga olinmagani ko'rinadi). Ilgari so'rov
  faqat bildirishnoma edi va yo'qolib ketardi.
- Taxtada: sarlavhada taqsimlash usuli («Taqsimlash: Tavsiya», rahbarga
  sozlamaga havola), navbat kartasida bugun kim qaytargani va nega
  (`returned`), ishda emaslar — yig'ilgan «Ishda emas: N kishi» qatori.
- **«Nechta haydovchi kerak»** (sof `driverDemand`, `isPendingStop`,
  `stopCycleMinutes` — `operations/logistics-rules.ts`; taxta javobida
  `demand`, web `DemandStrip`, mobil `DemandCard`, matn BITTA —
  `logistics-board.ts` → `demandText`). Foydalanuvchi: ehtiyoj ISTALGAN
  paytda ma'lum bo'lsin (buyurtma kun davomida ko'payadi), ish haqi asosan
  buyurtma soniga — ortiqcha haydovchi xavotir EMAS (sokin ohang). Hisob:
  bugungi (kechikkan, vaqtsiz) hali borilishi kerak bo'lgan manzillar ×
  bitta manzil vaqti ÷ taqsimlash `to` gacha qolgan vaqt. Manzil vaqti
  korxona TARIXIDAN — haydovchining bir kundagi ketma-ket ikki tashrifi
  orasi (yo'l + turish), 30 kun, median, ≥ 10 namuna, aks holda 30 va
  ekran «taxminan» deydi. Holat: `short` / `enough` / `surplus` / `idle` /
  `closed` (qolgani < 30 daqiqa). Reja emas, SIGNAL — sig'im va tirbandlik
  yo'q. Yetmasa dispetcherlarga `logistics_driver_shortage` (QAROR —
  darajasiz; kalit kun + yetishmagan son: oshgandagina qayta;
  chaqiradigan odam yo'q bo'lsa `_none` matni).
  **«Haydovchilarni chaqirish»** (`POST /dispatch/call-drivers`,
  `callDrivers`): ish kunini boshlamagan va KETMAGAN faol haydovchilarga
  `logistics_drivers_called`; kimni chaqirishni tizim tanlamaydi — kim
  chiqishini haydovchi hal qiladi. Korxonaga 15 daqiqada bir marta
  (`notification_reminders` kaliti). «Haydovchi yetmayapti» gapi faqat
  hisob `short` bo'lsa yoziladi.
- **Mashina sig'imi** — bilinmaydi; hozircha `deliveryPerTrip` va «mashina
  to'la» signali. Gilam sonini mijoz tarixidan taxmin qilish — keyingi bosqich.

**Modul tuzilishi** (`modules/dispatch`): `order-dispatch.service.ts` — FAQAT tizim
taqsimlashi (tik, baholash, tavsiya, qaytarib olish); `driver-duty.service.ts` — haydovchining
ish kuni (`/dispatch/duty/*`); `dispatch-requests.service.ts` — odamlar orasidagi so'rovlar
(chaqirish, qaytarish so'rovi va rad etish); `dispatch-day.queries.ts` — «bugun» so'rovlari
(bajargani, jadval tugashi, `dutyDayStart`), ikkala servis BIR manbadan o'qisin.
Guardlar: `common/settings/dispatch-rules.spec.ts` (qoidalar + manba yozuvi),
`operations/logistics-rules.spec.ts` (ish kuni tugashi), frontend
`modules/dispatch/utils/dispatch-text.spec.ts`.

### Joyida yuvishda TUR ham, SHOSHILINCH ham YO'Q

`order_type` — buyum SEXGA ketganda kelishiladigan muddat. Joyida yuvishda
buyum hech qayerga ketmaydi: yuvuvchi manzilga boradi, ish o'sha kuni
boshlanib o'sha kuni tugaydi. Shuning uchun u yerda standart/tezkor
tushunchasi **mavjud emas** — yashirilgan emas, YO'Q.

- `orders.order_type` = **NULL** (ustun nullable). Soxta `standard` yozilsa
  «Tezkor» filtri, navbat tartibi va hisobotlarning tur kesimi joyida
  yuvishni ham sex buyurtmasidek sanardi.
- **Va'da = TASHRIF VAQTI.** `promised_at` — `on_site_scheduled_at` ning
  ko'zgusi (`onSiteVisitPromise`). Kun soni ham, `promise_hour` ham,
  `auto_promise_enabled` o'chirgichi ham bunga taalluqli emas: o'chiriladigan
  avtomatika yo'q.
- **`promise_manual` joyida yuvishda ishlamaydi** — `refresh()` uni ataylab
  chetlab o'tadi, aks holda tashrif ko'chirilganda muddat eski sanada qotib
  qolardi.
- Server yozuvni HIMOYA QILADI: yaratishda tur jimgina tashlanadi (eski
  mijoz baribir yuboradi), admin tahririda esa `orderType`/`promisedAt`
  berilsa **BadRequest** — jimgina e'tiborsizlik «saqladim» degan yolg'on
  taassurot qoldirardi. Tahrir qilinadigan yagona vaqt — tashrif.
- **Shoshilinch ham yo'q** (`is_urgent` = false). Shoshilinch — NAVBATDAGI
  o'rin, joyida yuvishda esa navbat emas **TASHRIF JADVALI** bor: «tezroq
  bo'lsin» degani tashrif vaqtini oldinga surish. Bayroqni saqlab qo'yish
  hech narsani harakatga keltirmaydigan ikkinchi «ustuvorlik» tushunchasini
  paydo qilardi. `PATCH /orders/:id/urgent` joyida yuvishda **BadRequest**.
- **Yuvuvchining navbati — tashrif vaqti bo'yicha.** `applyQueueRankOrder`
  bu yerda chaqirilmaydi: u hech narsani ajratmagach ro'yxat jimgina
  `createdAt` ga tushib qolardi (`pickup_scheduled_at` joyida yuvishda
  har doim bo'sh). Tartib: `on_site_scheduled_at` ASC NULLS LAST.
- **Tashrif eslatmasi** (`pickupReminders` → «Tashrifgacha … qoldi») endi
  `on_site_scheduled_at` ni ham so'raydi. Ilgari faqat
  `pickup_scheduled_at` bo'yicha qidirilar, ya'ni kod bor edi-yu, unga
  hech qanday joyida-yuvish buyurtmasi tushmasdi.
- **«Topshirish muddati o'tgan» YO'Q.** Muddat signali TASHRIF haqida
  («Tashrif bugun» / «Tashrif vaqti o'tgan», `DeadlineSource = 'visit'`) va
  faqat yuvuvchi YETIB BORMAGUNCHA (`picked_up_at` bo'sh) ko'rinadi. U
  kelgach belgi so'nadi — tashrif vaqti tabiiy ravishda o'tmishda qoladi,
  aks holda 7 kun davom etayotgan ishda «kechikkan» abadiy osilib turardi.
  Yopilgan buyurtmada «vaqtida/kechikib topshirildi» ham chiqmaydi: ish
  tugashini tashrif BOSHLANISHI bilan solishtirish har doim «kechikdi»
  berardi. Qaror bitta joyda — `resolveOrderDeadline`, shuning uchun
  `DeadlineBadge` ga `fulfillmentMode` va `pickedUpAt` uzatilishi SHART.
- Xuddi shu qoida serverda: `effectiveDeadlineSql` joyida yuvish uchun
  yetib kelingandan keyin NULL qaytaradi («Kechikkan» filtri va sonlari),
  `promiseDeadlineReminders` esa joyida yuvishni umuman o'tkazib yuboradi.
- **Yangi «tashrif o'tkazib yuborildi» bildirishnomasi ATAYLAB
  qo'shilmagan**: tashrif vaqti o'tib ketgani ro'yxatda va vazifa
  kartasida qizil belgi bo'lib turadi — foydalanuvchi buni «yuvuvchiga
  eslatib turadigan» signal deb ta'riflagan, ya'ni belgi yetarli.
- Shoshilinch/tezkor eslatmalarining joyida-yuvish shoxlari va ularning
  xabar kalitlari (`*_onsite`) o'chirildi — ular o'lik qolardi.

Formada **bajarish turi BIRINCHI savol** — u ro'yxatning bir qiymati emas,
savollar to'plamini ajratuvchi ayri. Undan keyin faqat o'sha oqim maydonlari
chiqadi. Ilgari tur, shoshilinch va «Va'da muddati» ikkala rejimda ham
so'ralar, operator esa Tashrif vaqti bilan Va'da muddatini yonma-yon ko'rib
chalkashardi (va'dani to'ldirsa `promise_manual` yonardi).

Sidebar «Buyurtmalar» qizil badge'i joyida yuvuvchiga ko'rsatilmaydi: uning
ro'yxati `on_site` bilan chegaralangan, badge sanaydigan buyurtmalar esa
sexniki — bosilganda bo'sh ro'yxat ochilardi.

**Alohida modul/entity qilinmagan va bu ATAYLAB**: pul, mijoz, ish haqi,
kassa, hisobot, bildirishnoma ikkala rejimda bir xil — ajratish butun moliya
qatlamini ikki nusxaga aylantirardi. Ajratish TO'G'RI joyda: servis
(`order-on-site.service.ts`), ro'yxat scope'i (`ordersFulfillmentScope`) va
qabul formasidagi ayri.

### Buyurtmalar ro'yxati — UCH O'Q

Ro'yxat ahamiyat tartibida joylashgan uch o'qdan iborat; pastdagisi
yuqoridagining ICHIDA ishlaydi:

1. **BOSQICH** — `Jarayonda | Yopilgan | Hammasi`
2. **TUR** — `Hammasi | Sexda | Joyida`
3. **DIQQAT** — `Kechikkan | Bugun | Shoshilinch | Tezkor`

**Ekranda ular TENG EMAS.** Faqat bosqich — bo'lim almashtirgichi
(`segmentTabsShell/List/Trigger`, uy uslubi). Qolgan ikkitasi toolbar
ichidagi oddiy tanlov: kamdan-kam o'zgaradi, har biri uch-besh variantli.
Uchalasini ham chip qatori qilib qo'yish jadval ustida **to'rtta boshqaruv
qatori** hosil qilardi — filtr sho'rvasi. Sonlar tanlov NOMIGA yoziladi
(«Sexda (19)»), shuning uchun ular yo'qolmaydi.

**Odatiy ko'rinish — «Jarayonda».** Har kuni ro'yxatga qaraydigan odam
«hozir nima bilan ishlayapmiz?» degan savolga javob izlaydi; yopilganlar
esa vaqt o'tgani sari to'planib, ochiq ishni ko'mib tashlaydi. Arxiv bir
bosishda.

- Bosqich **bitta URL parametri** (`stage`): bo'sh = jarayonda, `closed`,
  `all`. Ikkita bayroq bo'lganda «Hammasi» ni tanlab bo'lmasdi — bo'sh
  qiymat odatiyga qaytib ketardi (`useListFilters` boshlang'ich qiymatni
  emas, faqat KALITLARNI oladi; qiymat URL'dan keladi). `stage` faqat UI
  tushunchasi, serverga `open` / `closed` bo'lib ketadi.
- **Ochiq ro'yxat ISH TARTIBIDA keladi** — `applyQueueDeadlineOrder`
  (shoshilinch → kechikkan → bugun → tezkor → standart → eng yaqin muddat),
  yaratilgan sana bo'yicha emas: kechagi kechikkan buyurtma bugungi
  yangisidan pastda qolib ketardi. Foydalanuvchi ustunga bossa — uniki
  ustun. Arxivda ish tartibining ma'nosi yo'q: eng yangisi tepada.
- **Chip sonlari `GET /orders/counts` dan** (`countViews`) va ro'yxat bilan
  BIR XIL filtrlarni oladi. Har son o'zidan YUQORIDAGI o'qlarni hisobga
  oladi, o'zinikini emas: «Sexda (12)» — joriy bosqichdagi 12 ta,
  «Kechikkan (3)» — joriy bosqich va turdagi 3 ta. Aks holda chipdagi raqam
  bosilgandan keyingi ro'yxatdan farq qilib, foydalanuvchini aldardi.
  Qidiruv, sana va **holat** — o'q emas, DOIRA: ular hamma songa taalluqli.
- **Arxivda diqqat tanlovi umuman chiqmaydi** — yopilgan buyurtma
  «kechikkan» bo'lib kutmaydi. Joyida yuvish ko'rinishida esa
  «Shoshilinch» va «Tezkor» yo'q (u yerda ikkalasi ham mavjud emas).
- Mobilda bosqich — chip qatori (telefonda chip tabiiy naqsh), diqqat esa
  filtr varag'ida.

Guard: `frontend/src/pages/orders-list-views.spec.ts`.

**`/orders` ALOHIDA SAHIFAGA bo'linmagan** — u REGISTR, ish joyi emas
(ish joylari `/tasks`, `/operations/*`). Registrni bo'lsak «#25 qayerda?»,
«qarzi qancha?» va qidiruv ikki joyga qaraydigan bo'lardi. Buning o'rniga
bajarish turi — sahifa tepasidagi BO'LIM (tab, `Hammasi | Sexda | Joyida`),
filtrlar ichidagi oddiy dropdown emas: statuslar lug'ati, muddat ma'nosi va
ustunlar tarkibi shu tanlovga bog'liq. Jadval unga moslashadi:
- «Tur» ustuni joyida yuvish ko'rinishida chizilmaydi; «Hammasi» da esa
  joyida yuvish qatorida `—` turadi (ilgari «Standart» badge chiqib,
  mavjud bo'lmagan kelishuvni ko'rsatardi);
- «Bajarish turi» ustuni rejim tanlangach yo'qoladi — rol bilan
  chegaralangan xodimda (haydovchi/yuvuvchi/qadoqlovchi/joyida yuvuvchi) u
  har doim bir xil qiymat bo'lib, bekorga joy egallardi;
- muddat sarlavhasi «Muddat» ↔ «Tashrif vaqti», sana esa joyida yuvishda
  `promised_at` (yetkazish rejasi u yerda yo'q);
- mobil filtrlarida tur va shoshilinch joyida yuvishda ko'rsatilmaydi.

Guardlar: `modules/orders/on-site-no-order-type.spec.ts` (backend) va
`frontend/src/modules/orders/on-site-no-order-type.spec.ts`.

### Kim shoshilinchga ola oladi

`COMPANY_ACTIONS.ORDER_MARK_URGENT` — sozlanadigan amal (default: operator +
rahbar; kassirga ham berish mumkin). Endpoint `PATCH /orders/:id/urgent`,
`@RequiresAction` bilan. To'rtala ulash qoidasi shu amalga ham taalluqli.

### UI

- Shoshilinch va tezkor — IKKITA alohida badge, biri ikkinchisini yashirmaydi
  (`OrderBadges`, `OrderHighlightStrip`).
- Ro'yxatda alohida sahifa YO'Q: `/orders` dagi tez-filtr chiplari
  (`Hammasi | Shoshilinch | Tezkor | Kechikkan`) va sidebar «Buyurtmalar»
  bandidagi qizil badge (`NavBadgeKey: 'urgent'`, soni `ops-counts` dan).
  `/orders?urgent=true` havola qilinadi.

## Buyurtma moduli — sohalarga bo'lingan

`orders.service.ts` 10 800 qatorga yetgan edi: unga tegishga qo'rqiladigan,
qidiruvsiz o'qib bo'lmaydigan fayl. Endi u BOSQICH bo'yicha bo'lingan —
har fayl buyurtmaning bitta bosqichiga javob beradi:

| Fayl | Nima uchun javobgar |
|---|---|
| `order-support.service.ts` | Sohalar ORASIDA ulashiladigan hisob: summa, holat, jamoa ulushlari, `findOne` |
| `order-query.service.ts` | Faqat O'QISH: ro'yxatlar, navbatlar, hisoblar, tafsilot |
| `order-intake.service.ts` | Qabul: olib kelish, mijoz keltirishi, sexga topshirish |
| `order-workshop.service.ts` | Sex: o'lchash, yuvish, quritish, qadoqlash, jamoa |
| `order-on-site.service.ts` | Joyida yuvish (mijoz manzilida) |
| `order-delivery.service.ts` | Yetkazish, ombor, qaytarish, ajratish (split) |
| `orders.service.ts` | Buyurtmaning o'zi: ochish, tahrir, bekor qilish, shoshilinch |

**Qoidalar:**
- Yangi metodni O'Z bosqichi fayliga yoz. Qaysi fayl ekani noaniq bo'lsa —
  «buyum shu paytda qayerda?» degan savolga javob ber.
- `order-support.service.ts` — «boshqa joyga to'g'ri kelmagan hamma narsa»
  emas. U yerga faqat IKKI va undan ortiq soha ishlatadigan narsa qo'shiladi.
  O'lchangan holat: 63 ta yordamchidan atigi 18 tasi shunday edi.
- Bog'lanish yo'nalishi: sohalar `support` ni biladi, `support` sohalarni
  bilmaydi. Aylanma bog'lanish chiqmasin.
- Controller — bitta (`orders.controller.ts`), u kerakli servisni chaqiradi.
  Marshrutlar O'ZGARMAGAN: bo'linish faqat ichki tuzilma.

**Drift-guardlar butun PAPKANI o'qiydi**, bitta faylni emas
(`notification-activity-coverage.spec.ts`, `order-queue-rank.spec.ts`).
Bo'linishda ular «hodisa yozilmaydi» deb qizil bo'lgan edi — yangi servis
ajratsang, guard uni o'zi ko'radi, ro'yxatga qo'shish shart emas.

## Buyum buyurtmadan CHIQIB KETISHI

Buyum oqimdan chiqib ketishi mumkin, lekin **tarixda qoladi**. Ikki yo'l:
`cancelled` (bekor qilindi) va `lost` (yo'qoldi). Ikkalasi ham **terminal**.

**Yagona manba:** `common/enums` → `TERMINAL_ITEM_STATUSES` +
`isTerminalItemStatus()`. Buyum holatini tekshiradigan yangi kod yozsang shu
funksiyani chaqir, o'z ro'yxatingni yozma.

Terminal buyum:
- **hisobga kirmaydi** — `recalculateOrderTotal` uni o'tkazib yuboradi, ya'ni
  mijoz u uchun to'lamaydi;
- **yopilishni to'smaydi** — `syncOrderStatus` faqat TIRIK buyumlarni sanaydi.
  Ilgari `every(s => COMPLETED)` edi va bitta chiqib ketgan buyum buyurtmani
  abadiy ochiq qoldirardi;
- **navbatlarda ko'rinmaydi** — navbatlar aniq holatlar bo'yicha filtrlanadi,
  qo'shimcha filtr shart emas.

Barcha buyum chiqib ketsa buyurtmaning o'zi ham `cancelled` bo'ladi (himoya
shoxi: oxirgi tirik buyumni chiqarish taqiqlangan, shuning uchun bu holatga
odatda yetib bo'lmaydi).

**Uch narsa ATAYLAB ajratilgan** (yo'qolgan buyumda):
1. **Buyum** — `lost`, `lost_from_status` bilan. Topilsa AYNAN o'sha bosqichga
   qaytariladi (`/orders/items/:id/found`) — gilam omborda boshqa joydan
   chiqib qolishi amalda uchraydi.
2. **Mijoz** — yo'qolgan buyum uchun haq olinmaydi (avtomatik). Tovon esa
   alohida: `ExpenseCategory.COMPENSATION` («Mijozga tovon») — kassadan
   chiqim, moliya hisobotida ko'rinadi. Tizimda «korxona mijozga qarzdor»
   balansi YO'Q va u ataylab qo'shilmagan (qarz hisobini butun tizim bo'ylab
   o'zgartirardi).
3. **Xodim** — javobgarlik alohida `StaffLiability` jarimasi
   (`StaffPenaltyType.LOST_ITEM`), uni admin qo'yadi.

**Tovon va jarima BUYUMGA bog'lanadi.** `expenses.order_item_id` va
`payroll_adjustments.order_item_id` — shu bog'lanishsiz «yo'qotishlar bizga
qancha turdi?» degan savolga javob berib bo'lmasdi (izohdagi matnni qo'lda
o'qish kerak edi). Hisobot: **Hisobotlar → Moliya → Yo'qotishlar**
(`GET /reports/losses`), sof zarar = tovon − jarima.

**Ikkalasi ham MAJBURIY EMAS va bu ataylab.** Tovon summasi mijoz bilan
kelishiladi, aybdor esa ko'pincha darrov ma'lum bo'lmaydi. Agar tizim ularni
yo'qotish oynasida talab qilsa, xodim o'ylamay raqam yozib o'tib ketardi va
hisobot soxta bo'lardi. Shuning uchun yo'qotish `unresolved` bo'lib TURADI —
buyum sahifasida ham, hisobotda ham ko'rinadi, lekin hech narsa to'silmaydi.

**Bajarilgan ish haqi SAQLANADI.** Yuvuvchi gilamni yuvgan bo'lsa, ishi
bajarilgan — `work_log` `counted` bo'lib qoladi. Yo'qotish uchun javobgarlik
boshqa masala, ikkisini aralashtirmaymiz.

**Ortiqcha to'lov avtomatik qaytarilmaydi.** Buyum chiqarilganda summa
kamayadi va mijoz ko'proq to'lagan bo'lishi mumkin. Javobda `overpaidAmount`
qaytadi — tizim KO'RSATADI, lekin kassadan admin bilmagan holda pul
chiqmaydi. Qaytarish mavjud «refund» orqali, admin qaroriga ko'ra.

**QABULDA «KELMADI» — o'chirish EMAS.** Haydovchi yozgani bilan sexga
kelgani mos kelmasa, qabul qiluvchida `PATCH /orders/items/:id/not-arrived`
bor. Nega o'chirish tugmasi berilmagan: bu kiritish xatosi emas, IKKI ODAM
o'rtasidagi nomuvofiqlik va qabul qiluvchi uchta ehtimolni farqlay olmaydi
(haydovchi noto'g'ri yozdimi, buyum yo'lda yo'qoldimi, mijoz qaytarib oldimi).
O'chirish tugmasi YO'QOLGAN gilamni bir bosishda «xato yozuv»ga aylantirib
yuborardi — izsiz, va buni eng kam ma'lumotga ega odam qilardi.

**SEXDAN BERISHDA «TOPILMADI» — shu mantiqning jufti.** Gilam
javon/omborda turishi kerak edi, lekin qo'lga olishda yo'q.
`PATCH /orders/items/:id/missing-at-dispatch`, ruxsat `WAREHOUSE_DISPATCH`
(sexdan beradigan odam). Holat DARROV `lost` — ghost inventory bo'lmasin;
tovon/ayb keyin `/losses` da. Ish turi `missing_at_dispatch`. Admin
tasdiqidan OLDIN kutish YO'Q: «shubha» holati tizimda «tayyor» deb
yolg'on ko'rsatardi.

Shuning uchun qabul qiluvchining vazifasi — XABAR BERISH:
- buyum `lost` bo'ladi (`lost_from_status = pending_intake`);
- xabar BIRINCHI NAVBATDA **haydovchiga** ketadi — u hali yaqin va buyum
  mashinasida bo'lishi mumkin (`ORDER_ITEM_NOT_ARRIVED`, `ORDER_ITEM_LOST`
  dan ataylab alohida hodisa turi: auditoriyasi boshqacha);
- mashinadan topilsa «Topildi» uni AYNAN qabul kutish holatiga qaytaradi;
- xato yozuvmi yoki haqiqiy yo'qotishmi — RAHBAR hal qiladi.

Nazorat xabarida IKKI odam ham nomi bilan turadi: «Qabul qilmoqda: …»
(aktyor) va «Olib kelgan: …» (haydovchi, `data.driverRole/driverName`).
Nomuvofiqlik — ikki odam o'rtasidagi masala, shuning uchun rahbar xabardan
chiqmay ikkalasiga ham qo'ng'iroq qila olishi kerak.

**Rahbarda IKKI qaror bo'lishi shart** (`lost` buyum menyusida):
1. **«Topildi»** — buyum topildi, oldingi bosqichiga qaytadi;
2. **«Xato yozuv edi — bekor qilish»** — bunday buyum umuman bo'lmagan.
Ikkinchisisiz xato yozuv abadiy «yo'qolgan» bo'lib osilib qolardi va
yo'qotish hisobotini ifloslantirardi. Bekor qilishda yo'qotish izlari
(`lost_*`) tozalanadi, `cancelled_from_status` esa HAQIQIY bosqichni
saqlaydi (`lost` emas).

**QABULDA ORTIQCHA — bu yerda QO'SHISHGA ruxsat bor** (`POST
/orders/:id/items/at-intake`, `ORDER_ITEM_EXTRA_ARRIVED`). Nega qoida
teskari: yetib kelmagan buyumda uchta ehtimol bor va qabul qiluvchi
ularni farqlay olmaydi, ortiqcha buyumda esa gilam JISMONAN shu yerda
turibdi — ro'yxatga kirmasa umuman kuzatilmaydi (yuvilmaydi, hisobga
tushmaydi, javobgar yozilmaydi). Qo'shish hech narsani buzmaydi: yozuv
jurnalga tushadi, rahbar keyin bekor qila oladi. Qabul qiluvchi faqat
XIZMAT va SONNI beradi — narx katalogdan (tijorat qarori sexda
o'zgartirilmaydi), o'lcham ixtiyoriy.

**Chiqib ketgan buyum qatordan YO'QOLMAYDI.** Qabul kartochkasida ham,
buyurtma sahifasida ham, **tayyor buyurtma kartasida ham** u chizilgan
holda, qizil belgi bilan turadi. Aks holda belgilagan odam «hech narsa
bo'lmadi» deb o'ylardi va amal o'chirishdan farq qilmasdi. Sarlavhadagi
son esa TIRIK buyumlar bo'yicha («Qadoqlangan buyumlar (3)» ichida bekor
qilingani turmasin). Frontend yagona manbasi:
`modules/orders/utils/terminal-item.ts` — `'lost' || 'cancelled'` ni
qo'lda yozma (aynan shu takror tufayli qoida bir jadvalda bor, ikkinchisida
yo'q edi). Guard: `pages/tasks/terminal-items-visible.spec.ts`.

**Lekin BELGI o'zi yetarli emas — «NIMA BO'LDI» deb aytishi kerak (MUHIM).**
Ilgari qatorda bitta qizil chip turardi va u `lost` holatida HAR DOIM
«Kelmadi» deb yozilardi — hatto buyum sexda ishlanib, qadoqlangandan keyin
yo'qolgan bo'lsa ham. Sabab esa umuman ko'rinmasdi. Foydalanuvchi buni
«tushunib bo'lmaydi: bu yo'qolganmi, qabulda adashib kiritilganmi yoki
bekor qilinganmi?» deb ko'rsatgan edi va u haqli: uchta butunlay
boshqacha hodisa bitta belgi ostida turardi.

Farq MA'LUMOTDA bor, shuning uchun taxmin qilinmaydi. Yagona manba:
`modules/orders/utils/terminal-item.ts` → `resolveTerminalItem(item)`
(web va mobil ulashadi):

| Holat | Belgi | Rang | Nimadan bilinadi |
|---|---|---|---|
| `not_arrived` | «Sexga kelmadi» | sariq | `lost_from_status = pending_intake` |
| `lost` | «Yo'qolgan» | qizil | boshqa bosqichdan yo'qolgan |
| `cancelled` | «Bekor qilingan» | neytral | `item_status = cancelled` |

- **Rang holatni ajratadi.** Bekor qilinganini qizil qilish har safar
  «muammo bor» degan yolg'on signal berardi: u yerda hech narsa
  yo'qolmagan. Kelmagani ham qizil emas — bu yo'qotish emas, IKKI ODAM
  yozuvi o'rtasidagi nomuvofiqlik va hali tekshirilmoqda.
- **SABAB har doim yoziladi** («Sabab: …», `TerminalItemNote`). Aynan u
  «xato kiritilgan» va «mashinada qolib ketdi» ni ajratadi — belgi buni
  hech qachon ayta olmaydi. Yorliqsiz matn belgining davomi bo'lib
  o'qilardi, shuning uchun yorliq bilan.
- **Yo'qolgan bosqich nomi status lug'atidan** (`explainFrom` →
  `{{stage}}`). Bosqich noma'lum bo'lsa `explain` ishlatiladi — aks
  holda ekranda to'ldirilmagan `{{stage}}` chiqib qolardi.
- **Summa CHIZILADI va «hisobga kirmaydi» deb yoziladi**
  (`TerminalItemLineTotal`). Ilgari summa oddiy holda turar va jadval
  yolg'on gapirardi: to'rt qatorning yig'indisi pastdagi «Yakuniy
  summa» bilan mos kelmasdi. Butunlay yashirish ham yaramaydi — tovonni
  kelishishda «bu buyum qancha turardi?» degan savol turadi.
- **NARX KARTASI ham shu qoidaga bo'ysunadi** (`OrderPricingCard`, web
  va mobil). U aynan pul haqida, ya'ni «hisobga kirmaydi» degan javob
  birinchi navbatda o'sha yerda kerak; ilgari belgi faqat vazifa
  kartalarida bor edi. Mobil karta jamini O'ZI hisoblaydi — chiqib
  ketgan buyum yig'indiga qo'shilmasin (web `subtotalAmount` ni
  backenddan oladi, u allaqachon to'g'ri).

**Sabab NAVBAT javobida ham kelishi shart.** Frontend nechta matn yozsa
ham, javobda maydon bo'lmasa ekranda bo'sh qoladi: navbat mappinglari
faqat `itemStatus` yuborardi. Yagona manba —
`common/utils/order-items.util.ts` → `terminalItemFields(item)`, u
`lost_from_status`, `lost_reason`, `cancel_reason` ni FAQAT chiqib ketgan
buyumda qo'shadi (har bir tirik buyumga uchta bo'sh maydon yozish
javobni bekorga kattalashtirardi). Yangi navbat yozsang shu helperni
chaqir.

Mobilda buyum qatorlari umuman belgilanmasdi (`TaskItemsPriceBlock`,
`OnSiteTaskCard`) — haydovchi kartada sexga kelmagan gilamni tirik buyum
bilan bir xil ko'rardi va uni olib ketishga urinardi. Mobil jami ham
barcha buyumlar bo'yicha hisoblanardi, ya'ni bekor qilingani mijozga
qo'shilib ketardi; endi `liveItems` ustida.

**BUYURTMA BO'YICHA SHART YOZSANG — TIRIK buyumlar ustida yoz (MUHIM).**

Yagona manba: `common/utils/order-items.util.ts` → `liveOrderItems(items)`
(frontend/mobil: `modules/orders/utils/terminal-item.ts` → `liveItems`).
`syncOrderStatus` allaqachon shu qoida bo'yicha ishlaydi, boshqa joyda esa
unutilsa **holat bilan amallar bir-biriga zid** bo'lib qoladi.

Xavfli ikki shakl — ikkalasi ham chiqib ketgan buyumda buziladi:
```ts
items.every((i) => i.itemStatus === X)   // hammasi X emas
items.some((i) => i.itemStatus !== X)    // biror biri X emas
```
Bitta bekor qilingan buyum shu sababdan:
- «Buyurtma tayyor» bildirishnomasini butunlay o'chirgan (o'lik shox);
- «Yetkazish haydovchisini tayinlash» ni «barcha buyumlar qadoqlangan
  bo'lishi kerak» xatosi bilan bloklagan (server ham, tugma ham);
- joyida yuvishda ishni boshlash/bekor qilish va qayta tashrif oynasini
  to'sgan; qabulda buyum qatorlarini tahrirlashni to'sgan;
- ajratishda (split) «kamida bitta buyum qolsin» shartini yolg'on
  qanoatlantirgan.

**Istisno:** foydalanuvchi ANIQ tanlagan buyumlar (`dto.itemIds`) ustidagi
tekshiruv — u yerda bekor qilingan buyum tanlangani xato, xabar to'g'ri.

Guardlar manba matnini o'qib yuqoridagi ikki shaklni qidiradi va ular
`liveOrderItems(...)` ustida ekanini talab qiladi:
`notifications/notification-terminal-items.spec.ts` (backend, butun
`modules/orders` papkasi) va `pages/tasks/terminal-items-visible.spec.ts`
(frontend).

Ruxsat: alohida amal EMAS — `INTAKE_CONFIRM`. Kim qabul qila olsa,
nomuvofiqlikni ham qayd eta oladi. Bu huquq ataylab tor: buyumni faqat
`pending_intake` bosqichida va faqat shu sabab bilan chiqaradi. Oxirgi
qabul kutayotgan buyumni «kelmadi» qilib bo'lmaydi — hech narsa kelmagani
boshqa hodisa.

**`deleteOrderItem` endi faqat `pending` buyum uchun** — «bu qator xato
kiritilgan» holati. Ish boshlangan buyum O'CHIRILMAYDI, u BEKOR QILINADI,
aks holda kim/qachon/nega degan savolga javob beradigan iz yo'qolardi.

Ruxsat: `COMPANY_ACTIONS.ORDER_ITEM_REMOVE` — sozlanadigan amal (default
faqat rahbar, operatorga sozlamadan berish mumkin).

### Yo'qotish — HOLAT emas, ISH

`item_status = lost` faqat «buyum oqimda yo'q» deydi. Undan keyin
boshlanadigan ish — kim izlaydi, qachongacha, mijozga tovon
to'lanadimi, aybdor bormi — tizimda HECH QAYERDA turmasdi: buyum
navbatlardan chiqib ketardi va yo'qotish oylab «hal qilinmagan» bo'lib
yotardi. Foydalanuvchi buni «yo'qolgan buyum bilan ishlaydigan qism
yo'q» deb ta'riflagan edi.

Shuning uchun yo'qotish alohida jadvalda — `order_item_loss_cases`
(`OrderItemLossCase`). Buyum ustunlari (`lost_*`) qoladi: ular
HODISANI, jadval esa ISHNI yozadi.

- **Ish avtomatik ochiladi**, qo'lda yaratilmaydi: buyum `lost` deb
  belgilanganda (`LossCaseKind.LOST`) va qabulda «kelmadi» deb
  qayd etilganda (`NOT_ARRIVED`). `LossCaseService.open/closeFromFlow`
  ATAYLAB kichkina va o'sha biznes TRANZAKSIYASI ichida chaqiriladi —
  aks holda «buyum yo'qolgan, lekin ishi yo'q» yarim holati chiqardi.
  Bog'lanish yo'nalishi bir tomonga: buyurtma sohalari yo'qotish ishini
  biladi, teskarisi emas (`modules/losses` `modules/orders` ni bilmaydi).
- **Ikki natija buyumning O'ZIDAN keladi:** «Topildi» buyumni oqimga
  qaytaradi, «xato yozuv edi» uni bekor qiladi. Ikkalasi ham ishni
  o'zi yopadi, shuning uchun `/losses/:id/resolve` ularni RAD ETADI:
  ruxsat berilsa ish «topildi» bo'lib yopilar-u, gilam tizimda hamon
  yo'qolgan bo'lib turardi. Sahifada qoladigan ikki qaror —
  `COMPENSATED` va `WRITTEN_OFF`.
- **«Topildi» ruxsati — `LOSS_RESOLVE`, `ORDER_ITEM_REMOVE` EMAS.**
  U buyumni CHIQARMAYDI, oqimga QAYTARADI: buyumni izlayotgan odam
  topilganini o'zi qayd etishi kerak, «bu qatorni o'chirish» huquqi esa
  unda bo'lmasligi mumkin. Ikkala amalning defaulti bir xil (faqat
  rahbar) — sozlanmagan korxonada hech narsa o'zgarmaydi. Buyum
  menyusidagi ikki band shuning uchun ALOHIDA gate ostida
  (`actions.markItemFound` ↔ `actions.removeItem`); «xato yozuv edi —
  bekor qilish» avvalgidek chiqarish huquqida qoladi.
- **Natija va XULOSA majburiy, pul esa hech qachon.** Tovon summasi
  mijoz bilan kelishiladi, aybdor darrov ma'lum bo'lmaydi — talab
  qilinsa xodim o'ylamay raqam yozib o'tib ketardi va hisobot soxta
  bo'lardi. Ish `open` bo'lib TURISHI normal holat.
- **Ish HECH KIMGA biriktirilmaydi va bu ataylab.** Ilgari «O'zimga
  olish» tugmasi bor edi, holat esa `investigating` ga o'tardi —
  lekin biriktirish HECH NARSANI harakatga keltirmasdi: gilamni
  baribir o'sha odam izlar, qaror esa `LOSS_RESOLVE` huquqidagi
  hammada qolar edi. Ya'ni holat ishning bosqichini emas, tugma
  bosilganini ko'rsatardi; foydalanuvchi buni «ortiqcha» deb
  ta'riflagan edi va u haqli. Shu bilan birga ketdi: `assignee_id`
  ustuni, `LossCaseStatus.INVESTIGATING`, `POST /losses/:id/assign`,
  `LOSS_CASE_ASSIGNED` hodisasi va «Mas'ul yo'q: N» chipi.
  Javobgarlik izi yopishda qoladi (`closed_by_id` va jurnal), ochiq
  ish esa ro'yxatda va sidebar badge'ida — u yerda ENG ESKISI tepada.
- **«QAYERDA va QACHON» ro'yxatning O'ZIDA (MUHIM).** Ilgari kartada
  faqat «ochilgan sana» turardi va gilamni izlayotgan odam qayerdan
  boshlashini bilmasdi (foydalanuvchi: «buyum qaysi paytda yo'qolgani
  haqida hech qanday ma'lumot yo'q»). Aniq yo'qolish payti tizimda
  YO'Q va bo'lishi ham mumkin emas, lekin ORALIQ bor:
  - `lastSeenAt` / `lastSeenStatus` / `lastSeenByName` — buyum OXIRGI
    marta **jismonan** ishlangan o'tish (jurnal: `item_status_changed`).
    Yetkazishni REJALASHTIRISH
    (`packaged|pending_storage|in_storage` → `ready_for_delivery`)
    ATAYLAB chiqariladi: operator gilamni ko'rmaydi, faqat vaqt
    kelishadi. Ilgari `to_status = from_status` bo'lgani uchun aynan
    shu reja «oxirgi ko'rilgan» bo'lib chiqardi.
  - `openedAt` — yo'qolgan deb BELGILANGAN payt.
    Ekranda ikkalasi yonma-yon, bosqich nomi `lastSeenStatus` dan
    (status lug'ati). Tafsilotda izoh ham bor: «buyum shu ikki vaqt
    orasida yo'qolgan» — aks holda ikki sana bir-biriga zid
    javob bo'lib ko'rinardi. Jurnali yo'q eski buyumda `lastSeenAt` bo'sh
    qaytadi va matn shuni AYTADI, taxmin qilinmaydi.
- **Pul ISHGA bog'lanadi**, buyumga emas: `expenses.loss_case_id` va
  `payroll_adjustments.loss_case_id`. Buyum topilib yana yo'qolsa
  ikkita ish bo'ladi va qaysi tovon qaysinikiligi faqat shu ustundan
  bilinadi. Sof zarar = tovon − jarima. `getLosses` hisoboti ham shu
  jadval ustida.
- **Tergov muddati sozlanadi** — `loss_investigation_days` (default 3,
  «defaultlar bugungi xatti-harakat» qoidasidan istisno: eslatma yangi
  imkoniyat, o'chirish 0 orqali). 0 bo'lsa `due_at` YOZILMAYDI va
  scheduler ishni ko'rmaydi, lekin ish baribir ochiladi.
  Eslatma claim kaliti — `lossOverdue:<case_id>:<sana>`, ya'ni sozlama
  o'zgarganda xabar qaytadan yuborilmaydi.
- **Bildirishnoma BITTA hodisada** (`loss_case_resolved`) va kechikkan
  ish eslatmasida. «Ish ochildi» ATAYLAB yo'q: `ORDER_ITEM_LOST` /
  `ORDER_ITEM_NOT_ARRIVED` allaqachon ketadi, ikkinchi xabar shovqin
  bo'lardi. Kechikkan ish eslatmasida NAZORAT varianti (`_watch`) ham
  yo'q: ish biriktirilmaydi, ya'ni «kimni kutamiz?» degan savol
  tug'ilmaydi — matn hammaga bir xil bajaruvchi matni.

**Ruxsat:** `COMPANY_ACTIONS.LOSS_RESOLVE` — sozlanadigan amal (default
faqat rahbar; sozlamada menejerga berish mumkin). To‘rtala ulash qoidasi
shunga ham taalluqli. Sozlamalar UI:
«Sozlamalar → Ish qoidalari → Yo'qotish ishini yuritish huquqi».

**Sahifa `/losses`** — uch bo'lim (`Ochiq | Yopilgan | Hammasi`),
odatiysi ochiq ishlar. Hisobotdan (**Hisobotlar → Moliya →
Yo'qotishlar**) ATAYLAB alohida: hisobot «davr ichida qancha turdi?»
deydi, `/losses` esa navbat. **Ish joyi — `/losses/:id`** (modal
EMAS): tovon, jarima, iz va yopish shu yerda. Qo'lda yopilgan ishni
(`compensated` / `written_off`) **qayta ochish** mumkin — tovon/jarima
tuzatish uchun; sabab majburiy, eski natija jurnalda qoladi.
«Topildi» / «xato yozuv» buyum oqimidan yopilgan — ularni bu yo'ldan
ochib bo'lmaydi. Modalga tiqish
chalkash qilib qo'yardi; buyum detail esa o'lchov/jamoa/tarix
haqida — u yerda faqat qisqa blok + «Yo'qotish ishini ochish».
Bu — `/orders` (registr) va `/tasks` (ish joyi) ajratmasi bilan
bir xil mantiq. Sidebar badge'i ochiq ishlarni sanaydi
(`ops-counts` → `losses`, `lossesOverdue`): yo'qotish hech kimning
navbatida turmaydi, badge bo'lmasa ish ko'rinmay qolardi.

**Mobilda O'QISH va bitta amal — «Topildi».** Tovon/jarima qarori pul
yozuvlari bilan yonma-yon qilinadi, telefonda esa ular yo'q — shuning
uchun natija oynasi faqat web'da. «Topildi» esa aksincha: gilamni
topgan odam ish joyida, telefon bilan turadi; uni kompyuter oldiga
yugurtirish yo'qotishni ochiq holda ushlab turardi.

Guardlar: `modules/losses/loss-case-flow.spec.ts` (backend — ish
oqimga ulanganini va pul bog'lanishini tekshiradi),
`pages/losses-page.spec.ts` (frontend + mobil).

## Bosqich vaqtlari — JURNALDAN tiklanadi

«Bosqichlar bo'yicha vaqt» (`stage-timeline-builder.ts`) buyum bosqich
vaqtlarini `order_activity_logs` dagi `item_status_changed` yozuvlaridan
tiklaydi, `order_items` ustunlaridan EMAS.

Sabab: qayta yuvishga qaytarilganda `washing_started_at`, `washed_at`,
`packaging_started_at`, `packaged_at` TOZALANADI va `queued_at` qaytadan
yoziladi — ustunlarda faqat OXIRGI tsikl qoladi. Shu sababli birinchi sex
tsikli timeline'dan butunlay yo'qolardi: ekranda faqat «Sex (2-tsikli)»
ko'rinardi. Jurnal esa hech qachon o'chmaydi va har o'tishni buyum kodi
(`short_id`) bilan saqlaydi.

- `collectItemStageLog(order)` — `shortId → [{at, status}]` xaritasi.
- Oynadagi bosqich vaqti — o'sha oynadagi **OXIRGI** o'tish (xom ustunlar
  ham shunday ishlaydi: har kirishda qayta yoziladi). Bir tsikl ichida
  buyum qayta yuvishga tushsa oxirgi urinish ko'rsatiladi.
- Jurnali yo'q ESKI buyurtmalarda xom ustunlar zaxira bo'lib qoladi
  (`filterRawItemToWindow`).
- Birinchi tsikl `packaged` bo'lmasa ham chiziladi — buyum qadoqlashgacha
  yetmay qaytgan bo'lishi mumkin; oyna qaytarilish payti bilan yopiladi.

Yangi bosqich timestamp'i qo'shsang, uni jurnalga ham yozdir — aks holda
qayta yuvishdan keyin u timeline'da yo'qoladi.
Guard: `modules/orders/utils/stage-timeline.spec.ts`.

## Buyurtma tarixi (jurnal) — yozish qoidalari

`order_activity_logs` — nizoda dalil bo'ladigan yozuv. Har bir yozuv uch savolga
javob bersin: **KIM, NIMANI, NIMADAN NIMAGA.**

- **Status o'zgarishi qo'lda yozilmaydi.** Buyum darajasida `moveOrderItems`,
  buyurtma darajasida `syncOrderStatus` avtomatik yozadi (`ORDER_STATUS_CHANGED`,
  `fromStatus`/`toStatus` bilan). `syncOrderStatus(orderId, user)` — aktyorni
  uzatishni unutma, aks holda «kim» noma'lum qoladi.
- **O'zgarishlar yagona shaklda:** `metadata.changes = { maydon: { from, to } }`,
  `common/utils/field-diff.util.ts` dagi `diffFields` orqali. Faqat yangi
  qiymatni yozma — tarixdan foyda qolmaydi. Frontend uni bitta umumiy renderer
  bilan chizadi (`utils/order-changes.ts`), maydon nomlari
  `orderDetail.changeFields.*` dan.
- **Hodisa turi aniq bo'lsin.** Mijoz qabul qilmagani `RETURNED_FROM_DELIVERY`,
  qayta yuvishga qaytgani `RETURNED_FOR_REWASH` — ularni `INTAKE_PENDING` deb
  yozma (shu xato tufayli bildirishnoma shoxlari o'lik qolgan edi).
- **Tranzaksiya:** biznes o'zgarishi tranzaksiyada bo'lsa `log(input, manager)`
  bilan yoz — aks holda rollback'da soxta yozuv qoladi.
- **Saqlash:** buyurtma tarixi `order_history_retention_days` bilan boshqariladi,
  standart **0 = cheksiz**. Nazorat jurnallarining `audit_retention_days` idan
  ataylab alohida.

- **IP/qurilma qo'lda uzatilmaydi.** `TenantInterceptor` uni so'rov boshida
  `TenantContext` ga qo'yadi, `log()` o'zi o'qiydi. Ular **faqat** admin
  «Nazorat jurnali → Buyurtmalar» sahifasida ko'rinadi — `findByOrderId`
  ularni javobdan olib tashlaydi, chunki buyurtma tafsiloti hamma rolga ochiq.

**Guard:** `notification-activity-coverage.spec.ts` — bildirishnoma routeri
kutayotgan hodisa haqiqatan yozilishini tekshiradi (o'lik shox bo'lmasin).

**Yangi hodisa turi MIGRATSIYAGA ham yozilsin (MUHIM).** `activity_type` —
Postgres enum'i. Lokal bazada `DB_SYNCHRONIZE=true` va TypeORM tipni kodga
qarab o'zi to'g'rilaydi, shuning uchun migratsiyani unutish ishlab
chiqishda BUTUNLAY sezilmaydi; migratsiya bilan ko'tarilgan bazada esa
qiymat yo'q va hodisa yozilishi INSERT bosqichida yiqiladi, ya'ni AMAL
bajarilmaydi (log yozilmasligi bilan cheklanmaydi — tranzaksiya orqaga
qaytadi). Aynan shu sababdan `order_item_lost`, `order_item_found`,
`order_item_not_arrived`, `order_item_extra_arrived`,
`order_item_cancelled`, `payment_refunded`, `priority_changed`,
`on_site_rewash_requested` va `domain_audit` dagi `subscription`
production'da ishlamas edi — ular `1790900000000-EnumValueBackfill` bilan
qo'shildi. Shakl: `ALTER TYPE ... ADD VALUE IF NOT EXISTS '<kod>'`,
`down()` da O'CHIRILMAYDI (Postgres'da enum qiymatini olib tashlash mavjud
qatorlarni o'qilmas qilib qo'yadi).

**Guard:** `migrations/migration-enum-sync.spec.ts` — entity'da `enum:`
bo'lib ishlatilgan HAR BIR enum qiymatini migratsiyalar matnidan qidiradi
va topilmasa qizil bo'ladi (faqat `OrderActivityType` emas — hamma bazadagi
enum).

### Tarixni EKRANDA ko'rsatish

Jurnalga yozilgan hodisa avtomatik o'qiladigan bo'lib qolmaydi — matn
frontendda yoziladi. `OrderActivityType` ga yangi qiymat qo'shsang **uch
joyni** ham yangila, aks holda ekranda xom kalit (`order_item_lost`)
chiqadi:

1. `frontend/src/modules/orders/utils/order-activity.ts` →
   `describeOrderActivity` da `case` (tafsilotli matn: KIM, NIMANI,
   NIMADAN NIMAGA). Zaxira sifatida `default` shoxi
   `auditHub.orders.activity.<type>` nomiga tushadi — ya'ni qisqa nom
   BARCHA turlar uchun **majburiy**, tafsilotli matn esa ixtiyoriy.
2. `frontend/src/i18n/locales/*` — **to'rtala tilda**:
   `orderDetail.activity.*` (tafsilot) va `auditHub.orders.activity.*`
   (jurnal ustunidagi qisqa nom).
3. `frontend/src/components/orders/activity-type-icon.ts` — ikonka
   (mobil shu faylni re-eksport qiladi).

**Qoidalar:**
- **Summa `formatMoney` bilan.** `metadata.amount` bazadan «150000.00»
  bo'lib keladi; xom holda «To'lov qabul qilindi: 150000.00» chiqadi.
  Shu uchun `moneyLabel()` ishlat.
- **Ixtiyoriy qism — `segment()` bilan** (` · sabab: …`). Ma'lumot
  bo'lmasa qism butunlay tushib qoladi, ya'ni har kombinatsiya uchun
  alohida kalit yozish shart emas.
- **Yo'q ma'lumot haqida gapirma.** Buyurtma yaratilganda buyum hali
  kiritilmagan bo'lishi ODATIY (haydovchi olib keladi), shuning uchun
  «0 ta buyum» yozilmaydi — `orderCreatedEmpty` ishlatiladi.
- **Sana `order-changes.ts` dagi `DATE_FIELDS` ga qo'shilsin**, aks holda
  `metadata.changes` da xom ISO satri ko'rinadi.

**Guard:** `frontend/src/modules/orders/utils/order-activity-coverage.spec.ts`
— backenddagi enum'ni o'qiydi, har bir turni haqiqatan CHIZIB ko'radi va
xom kalit, bo'sh matn yoki to'ldirilmagan `{{parametr}}` qolsa qizil
bo'ladi; qisqa nom to'rtala tilda borligini ham tekshiradi.
`npm test` va `npm run build` da ishlaydi.

## Bildirishnoma mavzulari — to'liqlik qoidasi

Har bir yuboriladigan bildirishnoma «Sozlamalar → Bildirishnomalar» sahifasidagi
biror **mavzuga** tegishli bo'lishi SHART (`notification-topics.ts`).

Mavzuga bog'lanmagan tur ikki joyda o'lik qoladi: korxona uni o'chira olmaydi va
`maybeSendStaffTelegram` uni Telegramga **umuman yubormaydi**
(`topicForType` null qaytarsa darhol chiqib ketadi).

**Yangi bildirishnoma qo'shsang, uchalasini ham qil:**
1. `TOPIC_BY_TYPE` ga `type → mavzu` qo'sh (mos mavzu bo'lmasa yangisini yarat).
2. Mavzuning `examples` ro'yxatiga tavsif qo'sh. **`id` majburiy** — tarjima shu
   kalitga bog'lanadi (`notificationSettings.examples.<id>`).
3. **To'rtala tilda** yoz (`i18n/locales/*`): yangi mavzu uchun
   `notificationSettings.topics.<key>`, har bir misol uchun
   `notificationSettings.examples.<id>.{text,who,when}`.
   Ikonka: `NotificationBell.tsx` `TYPE_ICON`, emoji: `notification-emoji.ts`.

**`t()` da `defaultValue` YO'Q.** Loyihaning i18n'i o'z implementatsiyasi
(`i18n/useTranslation.ts`) — tarjima topilmasa **kalitning o'zini** qaytaradi.
`t(key, { defaultValue })` yozish zaxira bermaydi, ekranda xom kalit chiqadi
(«notificationSettings.topics.quality» shu sababli ko'rinib qolgan edi).
Zaxira kerak bo'lsa qiymatni kalit bilan solishtir.

**Guard:** `notification-topics-coverage.spec.ts` — (a) routerdagi har bir
`type: event.activityType` shoxi, aniq yozilgan `type: '...'` va mijozga
yuboriladigan `customer_*` mavzular xaritada borligini, (b) har bir misolda `id`
borligini, (c) **to'rtala lokal faylda** mavzu nomi va misol tarjimasi borligini
tekshiradi.

## Shaxsiy bildirishnoma sozlamasi — KUZATUVCHI nusxasi

Rahbarga «haydovchi buyurtmani oldi» kabi oddiy jarayon xabarlari kun bo'yi
yog'ilib, muhimlari ko'milardi; korxona sozlamasi esa yordam bermasdi —
mavzuni o'chirish uni BAJARUVCHIDA ham o'chiradi. Shuning uchun ikkinchi
qatlam bor: har xodimning o'z sozlamasi, lekin faqat KUZATUVCHI nusxasiga.

**Yagona manba:** `notifications/notification-levels.ts`
(`WATCH_LEVEL_BY_TYPE`, rol defaultlari `ROLE_DEFAULTS`). Saqlash:
`users.notification_prefs` (JSONB, `select: false`) — faqat defaultdan FARQ
qiladigan darajalar; bo'sh = rol defaulti (default yaxshilansa tegilmagan
odamlarda o'zi yangilanadi).

| Daraja | Misol | Rahbar | Menejer | Operator / kassir |
|---|---|---|---|---|
| (ro'yxatda YO'Q) — qaror kerak | kechish so'rovi, pul topshirildi, kassa farqi, shikoyat, xavfsizlik | doim | doim | doim |
| `problem` | buyum kelmadi/yo'qoldi, qaytdi, tezkor qotdi, va'da o'tdi | yoniq | yoniq | yoniq |
| `workshop` | sexga keldi, yuvildi, qadoqlandi, omborga qo'yildi | o'chiq | yoniq | yoniq |
| `routine` | haydovchi oldi, yetkazdi, to'lov, buyurtma yopildi, eslatmalar | o'chiq | o'chiq | yoniq |

- **`RoutedNotification.watch`** — «bu nusxa kuzatuvchiga». Routerda
  `addWatchers(result, ids, base, doers?)`, schedulerda `watch: true`.
  Filtr BITTA joyda: `NotificationsService.deliver` → `personalChannels`.
  Belgisiz nusxa (bajaruvchi) va darajasiz tur HECH QACHON filtrlanmaydi —
  o'z vazifasi haqidagi xabarni o'chirish ishni to'xtatardi.
- **Bir odam ham kuzatuvchi, ham bajaruvchi bo'lishi mumkin** (menejer sexga
  qabulni o'zi qiladi; rahbar yo'qotishni hal qiladi). `addWatchers` ning
  `doers` parametri shuning uchun: ro'yxatdagi bajaruvchiga belgi QO'YILMAYDI.
- **Ekranda ikki o'chirgich emas, bitta tanlov:** «O'chiq / Faqat ilovada /
  Telefonga ham» (telefon = push + Telegram). «Ilovada o'chiq, telefonga
  yoniq» ma'nosiz holat — server ham uni o'chiradi (`sanitizeWatchPreferences`).
- Korxona sozlamasi ustidan CHEGARA bo'lib qoladi: korxona o'chirgan mavzu
  shaxsiy sozlama bilan yoqilmaydi.
- Sozlama faqat kuzatuvchi rollarga ko'rsatiladi (`canTuneWatchNotifications`:
  rahbar, menejer, operator, kassir). UI: «Sozlamalar → Bildirishnomalarim»
  (`?tab=my-notifications`, `MyNotificationsTab`; menyuda nom QISQA — to'liq
  «Mening bildirishnomalarim» tor ustunda kesilib qolardi, u faqat sarlavhada), mobil
  `app/settings/my-notifications.tsx` — mobilda ham TAHRIR (telefon aynan
  o'sha yerda jiringlaydi). Umumiy sof mantiq: `modules/notifications/watch-levels.ts`.

**Yangi bildirishnoma qo'shsang:** operator/rahbar ro'yxatiga ketadigan
nusxani `addWatchers` bilan yoz va turni `WATCH_LEVEL_BY_TYPE` ga qo'sh.
Rahbarning QARORI kerak bo'lsa — ro'yxatga QO'SHMA (u doim keladi).
Guardlar: `notifications/notification-levels.spec.ts` (routerda kuzatuvchi
ro'yxati bor har shox `addWatchers` ishlatishini manba matnidan tekshiradi),
frontend `modules/notifications/watch-levels.spec.ts`.

## Hodisa yetkazish kafolati — navbat (outbox)

Hodisadan chiqadigan ish (bildirishnoma, sifat qo'ng'irog'i, sotuv
konversiyasi) **jarayon ichidagi hodisadan** emas, **bazadagi navbatdan**
bajariladi. `order_activity_logs` ga yozuv tushganda `event_outbox` ga ham
qator tushadi — **bir tranzaksiyada**. Shuning uchun «hodisa yozildi, lekin
ish bajarilmadi» degan holat bo'lishi mumkin emas.

Qatorni ikki yo'l ishlaydi va ikkalasi ham uni ATOMAR egallaydi
(`pending → processing`), shuning uchun bir ish ikki marta bajarilmaydi:
- **tez yo'l** — `OutboxEventsListener`, commitdan darhol keyin;
- **zaxira yo'l** — `OutboxService.drainDue()`, har daqiqada.

Har ISTE'MOLCHI o'z qatorini oladi (`consumer`): bildirishnoma, sifat
qo'ng'irog'i, sotuv konversiyasi. Bittasi yiqilsa boshqasi ta'sirlanmaydi va
faqat yiqilgani qayta uriniladi.

**Yangi iste'molchi qo'shish** (`common/outbox/outbox-consumer.ts`):
1. `OutboxConsumer` ga kalit va `OUTBOX_CONSUMER_TRIGGERS` ga qaysi
   hodisalarda uyg'onishi (`'all'` yoki ro'yxat);
2. o'z modulida `OutboxHandler` ni amalga oshirib eksport qilish;
3. `OutboxModule` dagi `OUTBOX_HANDLERS` ro'yxatiga qo'shish;
4. migratsiyada `event_outbox_consumer_enum` ga qiymat qo'shish.

**Handler IDEMPOTENT bo'lishi SHART** — navbat kamida bir marta yetkazadi,
ba'zan ko'proq. Handler ichida xatoni YUTMANG: navbat uni ushlaydi, yozadi va
qayta uradi. `try/catch` bilan yutish navbatni ma'nosiz qiladi.

Xato bo'lsa qator `pending` qoladi va backoff bilan (1/5/15/60/360 daqiqa)
qayta uriniladi; urinishlar tugagach `failed` bo'lib **qoladi** (o'chmaydi).

**Amaliy qoidalar:**
- `activityLogService.log()` chaqirsang ish o'zi navbatga tushadi — qo'lda
  `emit` qilma va hodisaga yangi `@OnEvent` tinglovchi osma (u navbatdan
  tashqarida qoladi, ya'ni kafolatsiz bo'ladi).
- Xabar yetib bormasa birinchi qaraydigan joy — super admindagi **«Hodisa
  navbati»** (`/platform/outbox`): holat, urinishlar soni va oxirgi xato
  ko'rinadi, sababni tuzatgach o'sha yerdan qayta urinishga qo'yiladi.
  Ilgari bunday holat faqat logga yozilib yo'qolardi.
- Qayta urinish takror xabar yaratmaydi: `notifications.source_activity_id`
  bo'yicha qisman unikal indeks buni bazada to'sib qo'yadi. Yangi ichki xabar
  yo'li yozsang shu kalitni uzat.
- Vaqtli eslatmalar (scheduler) navbatdan O'TMAYDI — ular hodisadan emas,
  vaqtdan kelib chiqadi va o'z `claim()` kaliti bilan takrorlanmaydi.
- **Bir tekshiruvda bir odamga bir turdagi BITTA xabar** (2026-11-23,
  rahbar: «bir paytda bo'lsa ham 2 ta bo'lib kelyapti»). `scan()` xodim
  xabarlarini yig'adi (`deliverStaff`) va oxirida `batchStaffNotifications`
  (`reminder-batch.ts`) bilan birlashtiradi: bittasi o'zgarmaydi, bir nechtasi
  — `msg: 'reminder_batch'`, `batchKind`, son va ro'yxat (`data.people`:
  «№ 10 · Mijoz»); `type` va `watch` saqlanadi. Mijozga ketadigan xabar
  kutmaydi. Sifat qo'ng'irog'i — o'z yig'gichi (`followUpReminderNotification`).
  Yangi vaqtli eslatma yozsang `deliverStaff` ni chaqir va turini
  `REMINDER_BATCH_KINDS` + to'rt tilda `notif.fmt.batch.<tur>` ga qo'sh.

**Kanal holati:** Telegram real ishlaydi (platforma/korxona boti). SMS —
Eskiz.uz, Cleanet platforma hisobi (pastda «SMS — Eskiz.uz»).

## Bildirishnoma matni — KIM, QANCHA, KIMGA

Har bir bildirishnoma uch savolga javob bersin: **kim qildi, qancha pul, qaysi
mijoz.** «Haydovchi buyurtmani qabul qildi» degan xabar foydasiz — korxonada
o'nlab haydovchi bor.

- **Aktyor — LAVOZIM + ISM** («Haydovchi Bekzod Ergashev»). Tartib ataylab
  shunday: ko'z avval bosqichni ilg'aydi, keyin ismni o'qiydi. Router uni
  `resolveActor(event)` orqali bir marta yechadi va `data()` har bir xabarga
  `actorRole` + `actorName` qo'shadi — qo'lda yozish shart emas.
  Rol **bazadagi joriy roldan** olinadi (`recipients.actorById`), hodisadagi
  `performedByRole` faqat zaxira.
- **Sarlavha yoki tana?** Boshqa xodimning tugallangan ishi haqidagi xabarda
  aktyor SARLAVHADA ega bo'ladi («{{actor}} to'lovni qabul qildi»). Qabul
  qiluvchining o'z vazifasi haqidagi xabarda sarlavha buyruq bo'lib qoladi,
  aktyor esa TANAGA tushadi («{{actor}} tayinladi»).
- **Tana — `·` bilan ajratilgan faktlar:** summa · usul · mijoz · keyingi qadam.
  Frontend `·` bo'yicha bo'lib, ma'lumoti yetmagan qismni TASHLAB YUBORADI
  (`render-notification.ts` → `fillSegments`). Shu sababli har bir ixtiyoriy
  qism uchun alohida kalit yaratish shart emas, eski yozuvlar esa kesik matn
  ko'rsatmaydi. Sarlavha bo'linmaydi: to'ldirib bo'lmasa saqlangan sarlavha
  ko'rsatiladi.
- **Xom qiymat yuboring, tayyor matn emas.** `method: 'cash'` (kod), `amount`
  (raqam), `tender` (qatorlar) — nom va formatlash frontendda, foydalanuvchi
  tilida bo'ladi. Backenddagi o'zbekcha matn faqat Telegram/push uchun
  (`notification-actor.ts`: `actorLabelUz`, `moneyUz`, `paymentMethodLabelUz`).
- **Valyuta so'zi FAQAT shablonda.** Renderer `formatNumber` beradi, shablon
  esa `{{amount}} so'm` deb yozadi (ru: `сум`, en: `UZS`). `formatMoney` bu
  yerda ishlatilmaydi: u «so'm» ni o'zi qo'shadi (ekranda «10 000 so'm so'm»
  chiqadi) va uni hamma tilda o'zbekcha yozadi.
- **Son 0 bo'lsa parametr yubormang** — aks holda «0 ta buyum» chiqadi.
- **Raqamlar HODISADAN olinadi, buyurtma qatoridan emas (MUHIM).**
  `activityLogService.log()` hodisani biznes tranzaksiyasi ICHIDA yuboradi,
  tinglovchi esa buyurtmani boshqa ulanishdan qayta o'qiydi va hali commit
  bo'lmagan `paid_amount` / `waived_amount` / yangi buyumlarni KO'RMAYDI.
  To'liq to'langan buyurtma shu sababli «qarz bilan yopildi — Qarz: 142 500»
  bo'lib chiqqan edi. Shuning uchun summa, qarz va buyum soni
  `event.metadata` dan olinadi (`metaNum`, `metaCount`), buyurtma qatori faqat
  ZAXIRA (eski yozuvlar uchun). O'zgarmaydigan maydonlar — mijoz, buyurtma
  raqami — qatordan olinaveradi.
  Guard: `notification-order-closed.spec.ts`.
- **Sarlavhadagi so'z tanada takrorlanmasin.** «Sexga buyurtma keldi — qabul
  qiling» + «...qabul qiling» — ikki marta. Sarlavha nima bo'lganini, tana
  esa tafsilot va keyingi qadamni aytadi.
- **Buyurtma darajasidagi xabarda aktyor ko'rsatilmaydi.** `order_packaged`
  oxirgi buyum qadoqlanganda chiqadi, ya'ni aktyor — faqat o'sha buyumni
  qadoqlagan xodim, butun buyurtmaniki emas. Uni «qadoqlagan» deb ko'rsatish
  chalg'ituvchi, hammasini sanash esa operatorga keraksiz: u yetkazishni
  rejalashtiradi, kim qadoqlagani buyum tarixida turadi.
- **Buyruq faqat ishni BAJARADIGAN odamga (MUHIM).** Bitta hodisa ko'pincha
  ikki auditoriyaga ketadi: bosqichni bajaruvchi xodim va uni kuzatuvchi
  operator/rahbar. Ularga bir xil matn yuborilmaydi — «Tezkor buyurtma hali
  olinmadi · O'zingizga oling» rahbarning ekranida ma'nosiz turardi (u
  buyurtmani olmaydi, faqat haydovchi tayinlaydi). Nazorat varianti `_watch`
  kaliti bilan alohida yuboriladi: unda buyruq yo'q yoki nazoratchining o'z
  amali («Haydovchi tayinlang», «Nega kechikayotganini aniqlang»).
  Ro'yxatlar kesishmasin — nazoratchi ayni paytda bajaruvchi bo'lsa, unga
  faqat bajaruvchi varianti boradi. Guard: `notification-audience.spec.ts`.
- **Muddat matni sutkadan oshsa kun bilan yoziladi** — «39 soat 25 daqiqa»
  emas, «1 kun 15 soat» (`formatRemaining` — backend va frontendda bir xil).
- **Mijoz ismi HECH QACHON yorliqsiz turmaydi.** Yolg'iz «Sardor Rahimov»
  qatori xabarda «bu nima — mijozmi, xodimmi?» degan savol tug'diradi. Ism
  har doim `Mijoz: {{customer}}` shaklida, sarlavhada emas — tanada.
  Xuddi shunday son ham: «3 ta buyum» emas, «Buyumlar soni: 3 ta».
  Guard: `notification-messages-coverage.spec.ts` yolg'iz `{{customer}}` va
  yorliqsiz boshlanadigan `{{itemCount}}` segmentini rad etadi.
- **Mijoz ismi faqat kerak joyda.** Xodim mijoz bilan aloqaga chiqadigan
  xabarda (yangi buyurtma, tayinlash, yetkazish, eslatma, to'lov, qarz) —
  kerak. Sex/ombor/kassa ichidagi harakatda buyurtma raqami yetarli.

### Mijoz yo'li — faqat mijoz uchun YANGILIK bo'lgan nuqtada

Mijoz (korxona boti yoki SMS, `notifyCustomer`) oladi: haydovchi yo'lga
chiqdi (ismi va TELEFONI — rahbar qarori, `comingFacts`; yetkazishda va
ustada ham) → **buyurtma tayyor** (tirik buyumlar soni + to'lanadigan qoldiq;
o'zi oladiganga «olib ketishingiz mumkin», yetkaziladiganga «vaqtni
kelishish uchun bog'lanamiz») → yetkazish vaqti belgilandi (FAQAT vaqt
bo'lsa) / o'zgardi → yo'lda (to'lanadigan summa bilan) → yakunlandi (jami,
to'langan, qarz va TO'LASH MUDDATI kartada — «Jami» kechishdan KEYIN; qarzda «Hisobim» ga
yo'llanadi; baho tugmalari). Qarz eslatmasi ham shu shaklda (qarz + muddat
kartada). Ombor eslatmasi mijozga faqat O'ZI olib ketadigan buyurtmada.

**Qarz eslatmasi muddat QO'YILGAN kuni yuborilmaydi** (`debtDueSetToday`,
manba — nazorat jurnalidagi oxirgi `debt_due`) va «N kun oldin» ham
sozlangan SOATDA. Ilgari muddat «ertaga» qilib yopilsa «ertaga tugaydi»
eslatmasi rahbarga va mijozga yopilishdan 5 daqiqa keyin (kechasi ham)
ketardi — hozirgina kelishilgan narsa haqida.

**Olib ketish / usta kelish VAQTI belgilansa yoki o'zgarsa** (xodim tahriri —
`ORDER_UPDATED`, `changes.pickupWindow` / `onSiteScheduledAt`) mijozga xabar
(«№ 12: olib ketish vaqti belgilandi / o'zgardi», faktda vaqt), faqat buyum hali
olinmagan bo'lsa (2026-11-22; ilgari jim edi). «So'rovingiz bo'yicha buyurtma
ochildi» xabarida kelishilgan vaqt ham turadi; so'rov natijasi va shu xabar
Kabinet «Xabarlar» ida ham (`kind: 'request' | 'opened'`).
**Bekor qilish, bajarilmagan tashrif, pul qaytarish** (2026-11-23; ilgari
`ORDER_CANCELLED` va `PAYMENT_REFUNDED` yo'naltirilmasdi — hech kimga xabar
yo'q edi): bekor qilinganda mijozga «№ N buyurtmangiz bekor qilindi»
(mavzu `customer_status`, xato kiritilgan buyurtmada — `entry_error` — YO'Q,
sabab mijozga aytilmaydi) va ishi QO'LIDA bo'lgan maydon xodimiga (olib
ketishgacha haydovchi, yetkazishdagi haydovchi, joyida — usta)
`order_cancelled_field` «borish shart emas»; haydovchi «Bajarilmadi»
(mijoz topilmadi) desa — mijozga «haydovchimiz sizni topa olmadi, bog'lanamiz»
(`customer_pickup`); pul qaytarilsa — summa bilan (`customer_status`).
Mijoz Click orqali o'zi to'lasa va qarz to'lovi qabul qilinsa — tasdiq
(`customer_status`, `kind: 'paid'`); naqd to'lov yopilishda alohida xabar
OLMAYDI (yopilish xabari yetadi). Olib kelish/yetkazish «mijozning o'zi» ga
o'tsa tayinlangan haydovchiga `pickup_to_customer` / `delivery_to_customer`
(metadata `previousDriverId` / `previousDeliveryDriverId`).
Yuvuvchi/qadoqlovchi buyum jamoasidan chiqarilsa yoki qo'shilish so'rovi
rad etilsa — o'sha odamga (`washer_removed` / `washer_join_rejected`,
`packager_*`, metadata `workerId`; o'zi chiqsa xabar yo'q).
**«Buyurtma ochildi» — har qanday yo'l bilan ochilganda** (operator
telefonda, do'konda): `SalesFollowUpConversionHandler` → `notifyOrderOpened`,
bir marta (`orderOpened:<id>` belgisi); mijoz o'zi so'rov yuborgan bo'lsa
«So'rovingiz bo'yicha …», aks holda «№ N buyurtmangiz ochildi». Haydovchi
sexga topshirishni bekor qilsa — qabul qiluvchilarga `intake_handover_undone`.
Har yangi mijoz xabari uch savoldan o'tadi: mijoz uchun yangilikmi, rahbar
hal qilmagan noaniq ma'lumotni olib ketmaydimi, shovqin emasmi. Shuning uchun
ATAYLAB YO'Q:
- **«Sexga qabul qilindi»** — gilamni mijoz o'zi bergan; qabuldagi «kelmadi»
  nomuvofiqligi esa unga «2 ta buyum» bo'lib erta yetib borardi.
- **Vaqtsiz «yetkazishga tayyor»** — «tayyor» xabarining takrori.
- **Ikkinchi «tayyor»** — qayta yuvishdan keyin qayta qadoqlansa mijozga
  qayta yuborilmaydi (`wasReadyBefore`, jurnaldan); operatorga — yuboriladi.
- **Va'da muddati o'zgargani** — muddat mijozga aytilmaydi.

- Faktlar KARTADA (`customerFacts` → `fact`/`card`), ikki tilda alohida
  yig'iladi — sana va valyuta ham tilga bog'liq. SMS'da bitta qator.
- **«Buyurtma tayyor» `ORDER_STATUS_CHANGED` (sex bosqichidan → `packaged`,
  `becameReady`) dan chiqadi, buyum hodisasidan EMAS.** `moveOrderItems` har
  buyumga hodisa yozadi va navbat ularni commitdan keyin ishlaydi: buyum
  hodisasida tekshirilsa birga qadoqlangan N buyum N ta xabar berardi.
  Ilgari mijozga bu xabar umuman yo'q edi (faqat operatorga).
- Botga ulanmagan mijozga SMS faqat korxona yoqqan bo'lsa va faqat to'rt
  shablonda (pastda «SMS — Eskiz.uz»).
Guard: `notifications/notification-customer-journey.spec.ts`.

**Yangi matn qo'shsangiz ikkalasini qiling:**
1. Kalitni `notifications/notification-messages.ts` (`NOTIFICATION_MESSAGE_KEYS`)
   ga qo'shing — router faqat shu turdagi kalitni yubora oladi (TypeScript).
2. `frontend/src/i18n/locales/*` → `notif` blokiga **to'rtala tilda** yozing.

**Guard:** `notification-messages-coverage.spec.ts` — har bir kalit to'rtala
tilda borligini, sarlavhasi borligini va lokal faylda o'lik (hech kim
yubormaydigan) kalit qolmaganini tekshiradi. Schedulerdagi `msg:` qiymatlari
ham ro'yxat bilan solishtiriladi. Bundan tashqari shablonni namuna qiymatlar
bilan TO'LDIRIB ko'radi va yonma-yon takrorlangan so'zni («so'm so'm») hamda
noma'lum `{{parametr}}` ni tutib qoladi; renderer `formatMoney` ishlatmasligini
ham tekshiradi.

## SMS — Eskiz.uz, Cleanet hisobi (2026-11-24)

**SHARTNOMA QOIDALARI — `docs/agents/eskiz-sms-rules.md`** (Eskiz №3096-2026,
24.11.2026). SMS kodiga tegishdan oldin o'qing. Reklama SMS'i Eskiz bilan 2026-11-28
chatda kelishilgan (yozma tasdiq — rahbar xabari) — faqat ALOHIDA yo'l va faqat ROZI odamga
(`customers.promo_sms_consent_at`, qoida `sms/promo-sms-rules.ts`; Kabinet
«Profil» o'chirgichi va mijoz kartasi «⋯»; so'raladi: botda yuqori bahodan
keyin bir marta, Kabinet buyurtma formasida (belgilanmagan katak) va operator
buyurtma ochganda (standartda BELGILANGAN katak — rahbar qarori); rozilar
soni manba bo'yicha «Sozlamalar → SMS» da). Korxona SMS balansi — `modules/sms-balance` (daftar, Click
to'ldirish standartda O'CHIQ, super admin qo'lda; reserve → settle/release).
SMS xabarnoma — `modules/promo-sms`, alohida sahifa `/promo-sms` (e'londan
ALOHIDA, rahbar qarori 2026-11-29). Uch qism: «Matnlar» (moderatsiya
matnga — bir marta, qayta-qayta ishlatiladi), tarqatma (tasdiqlangan matn
→ kimga → qachon, qoralamasiz) va faqat o'qiladigan natija. Kimga (rozilar ×
buyurtma berganlar / bermaganlar / oxirgi buyurtmadan N kun / doimiy /
yo'qotilgan), rejalashtirib yuborish — `send-batch` + `dispatch_id`,
callback, 48 soatdan keyin `total-by-dispatch` bilan yakun; 30 kunda 2 ta;
javobsiz partiya qayta yuborilmaydi. Xizmat yo'li bo'yicha qisqasi: faqat XIZMAT SMS
(kod, buyurtma holati, to'lov/qarz eslatmasi); REKLAMA, aksiya, chegirma,
ommaviy tarqatma SMS bilan YO'Q (30 BHM jarima); faqat tizimda ro'yxatdagi
odamga; voz kechgan mijozga hech qachon (`customers.sms_opt_out`, mijoz
kartasi «⋯» → «SMS yubormaslik», iz `opted_out`); boshqa xizmatlarning
(Telegram, Google, taksi…) kodlarini shlyuzdan o'tkazish taqiq (har SMS
100 000 so'm jarima). Marketing/qaytarish oqimiga SMS qo'shilmaydi.

Platformaning BITTA Eskiz hisobi (super admin «Platforma → SMS»: email, API
paroli, sender, korxonaga oylik chegara `platform_settings.sms_monthly_company_limit`,
standart 300 qism, 0 — cheklanmagan). Servis `modules/sms/EskizSmsService`.
- **Xodim parolini tiklash** (`AuthOtpService`): Telegram bog'langan bo'lsa
  Telegram (bepul), aks holda SMS `passwordResetSmsText`; yuborilmagan kod
  o'chiriladi (60 s kutishsiz qayta so'rash). Javobda `channel`.
- **Mijozga SMS — faqat QAT'IY shablon** (`sms/customer-sms.ts`): Eskiz har
  matnni moderatsiyadan o'tkazadi, router yig'adigan erkin matn SMS bilan
  KETMAYDI; SMS outbound `meta.smsKind` siz bo'lsa `SmsChannel` tashlab
  yuboradi. Turlar (2026-11-25 kengaytirilgan — botdagi asosiy mijoz
  xabarlarining hammasi): `on_way` (olib ketish / yuvuvchi / yetkazish —
  to'lov summasi bilan), `ready`, `pickup_reminder`, `debt`, `schedule`
  (vaqt belgilandi/o'zgardi), `visit_failed`, `cancelled`, `done` (jami,
  to'langan, qarz, muddat), `paid`, `refund`, `login_code`, `family_code`.
  Yangi tur: shablon funksiyasi + `customerSmsTemplateSamples` +
  router'da `notifyCustomer(..., { sms })` + to'rt tilda
  `settings.platform.smsKind.*`. **Matn qoidalari (rahbar bilan
  kelishilgan 2026-11-25):** buyurtma raqami «#12434» va gap boshida
  («EcoWash Navoiy: #12434 buyurtmangiz …», `smsOrderNo`) — interfeysdagi
  «№ 12» dan ATAYLAB istisno: «№» SMS'ni UCS-2 ga o'tkazib (70 belgi)
  narxni ikki baravar qilardi; xodim ISMI yozilmaydi («haydovchimiz»,
  «yuvuvchimiz», «usta» emas), telefon faqat «yo'lga chiqdi»da; faqat GSM
  (ASCII `'`, `-`; har qiymat `smsPlain` dan), har shablon 1 ta SMS
  (namunaviy uzunlik ≤ 135 + korxona nomi ≤ 24). **Eskiz yo'riqnomasi:**
  moderatsiyaga matn ASL ko'rinishida (maska `{raqam}`/`#NAME#` EMAS —
  o'zgaruvchi joylarni moderator o'zi belgilaydi), shuning uchun «Platforma
  → SMS» dagi namunalar haqiqiy SMS'dek («EcoWash Navoiy», #12434);
  tasdiqlash kodli SMS'da resurs nomi va maqsad SHART («EcoWash Navoiy:
  shaxsiy kabinetingizga kirish uchun tasdiqlash kodi» — yolg'iz «kabinet»
  «ish xonasi» deb o'qiladi, rahbar «shaxsiy kabinet»ni tanlagan), «Cleanet platformasidagi
  hisobingiz parolini tiklash uchun kod»).
- **SMS boshqaruvi — uch qavat, qaror BITTA joyda** (2026-11-25, rahbar
  bilan kelishilgan; `CustomerSmsService.policy`): 1) platforma o'chirgichi
  `platform_settings.sms_enabled` («Platforma → SMS» tepasida) — o'chiq
  bo'lsa HECH QANDAY SMS ketmaydi (`EskizSmsService.deliver` qaytaradi
  `null`; xodim parol kodi faqat Telegram — `isActive`; Kabinetga
  brauzerdan kirish yopiq). Faqat test SMS (`ignoreSwitch`) o'tadi;
  2) super admin korxonaga ruxsat (`companies.sms_allowed`, standart ruxsat)
  va alohida oylik chegara (`companies.sms_monthly_limit`: bo'sh —
  platformaniki, 0 — cheklanmagan) — korxona sahifasi → «Obuna» →
  `CompanySmsCard` (`GET /platform/sms/companies/:id`, saqlash
  `PATCH /companies/:id`, nazorat jurnali); ruxsat olinsa korxona
  o'chirgichi ham o'chadi; 3) korxona tanlaydigan SMS GURUHLARI
  (`companies.customer_sms_groups`, `CUSTOMER_SMS_GROUPS`: buyurtma holati,
  vaqt, to'lov va qarz, kirish kodlari; `null` — hammasi) — «Mijozlarga SMS»
  kartasida. «Kirish kodlari» o'chiq bo'lsa Kabinetga brauzerdan kirish
  ham yo'q (`webLoginAvailable`). Ataylab o'chirilgan SMS iz qoldirmaydi.
  Migratsiya `1793730000000`. Guard: `sms/customer-sms.int.spec.ts`.
- **Kod SMS'i — BITTA platforma shabloni, korxona nomi o'zgaruvchan qism**
  (2026-11-27, Eskiz bilan kelishilgan — avvalgi «har korxonaga alohida
  shablon» olib tashlangan, jadval `company_sms_templates` o'chirilgan,
  migratsiya `1793790000000`). Matn: «EcoWash Navoiy ilovasiga kirish uchun
  tasdiqlash kodi 4812. Kodni hech kimga bermang.» (`smsLoginCode` — ikki
  nuqta va WebOTP qatori YO'Q, kelishilgan matnga aynan mos). Moderatorga
  izoh namunaning o'zida (`annotateSmsSample` → `note`: o'zgaruvchan qismlar
  va nega korxona nomi o'zgaradi — SaaS, har korxonaning o'z ilovasi);
  rahbar «Platforma → SMS → Shablonlar» dan o'zi moderatsiyaga yuboradi.
  **SMS'dagi qisqa nom** — `companies.sms_name` (≤ 24, lotin; migratsiya
  `1793770000000`), korxona «SMS» sahifasida va super admin korxona
  kartasida (`POST /platform/sms/companies/:id/name`); bo'sh — asosiy nom
  (uzuni qirqiladi). HAMMA SMS shu nomdan (`smsSenderName`).
  **VAQTINCHA SINOV — OLIB TASHLANSIN (2026-11-27):** kod SMS'i HOZIR
  platformaning tasdiqlangan parol tiklash matni bilan ketadi (standartda
  yoqiq, `SMS_CODE_TEST_FALLBACK=0` — o'chiq; `codeSmsTestFallback`,
  `passwordResetSmsText`). Yangi kirish shabloni tasdiqlangach koddan olib
  tashlang.
- **Kimga SMS — korxona tanlaydi** (`companies.customer_sms_also_telegram`,
  migratsiya `1793740000000`, «Mijozlarga SMS» kartasida «Kimga SMS ketadi»):
  standart — faqat Telegram boti orqali yetib bormaydigan mijozga; yoqilsa
  Telegramdagi mijozga ham. Router va scheduler SMS'ni HAR DOIM navbatga
  qo'yadi (`meta.hasTelegram`), qaror BITTA joyda — `CustomerSmsService.claim`
  (iz qoldirmaydi). Kabinet kirish kodi ham shu qoida: botga yetib borgan kod
  «hammaga» da SMS bilan ham ketadi (brauzerda avtomatik to'lishi uchun).
- **Korxona o'zi yoqadi** — `companies.customer_sms_enabled`, standart O'CHIQ
  (pul), «Sozlamalar → SMS» (alohida band, «Integratsiyalar» ostida —
  `CustomerSmsSettingsTab`, saqlash `UnsavedChangesBar`; ilgari
  «Bildirishnomalar» ichida turib topilmasdi, u yerda endi faqat havola).
- **Iz va takror** — `sms_messages` (`CustomerSmsService.claim/finish`):
  holat (`sent`/`failed`/`limit`/`not_configured`), qismlar soni, telefonning
  oxirgi 4 raqami; navbat qayta ursa `dedupe_key` (`<activity>:sms:<tel>`)
  pullik SMS'ni ikkinchi marta yubormaydi. Oylik chegara QISMLAR bo'yicha
  (Toshkent oyi), tugasa SMS to'xtaydi, Telegram davom etadi.
- Parol kodi SMS bilan bitta raqamga sutkada ko'pi bilan 5 ta
  (`OTP_SMS_DAILY_MAX` — endpoint ochiq, SMS pullik).
- **Shablon holati Eskiz API'dan** (`GET /platform/sms/templates/eskiz` →
  Eskiz `GET /api/user/templates`; yuborish `POST /platform/sms/templates/eskiz`
  → `POST /api/user/template`): «Platforma → SMS → Shablonlar» kartasida holat
  (tasdiqlangan / moderatsiyada / rad etilgan / yuborilmagan) va «Eskiz'ga
  yuborish». Moslash MATNI bo'yicha (`matchEskizTemplate`, bo'shliq farqisiz),
  holat so'zi `eskizTemplateState` (hujjatda faqat `moderation` — tanilmagani
  `unknown`, xom so'z ko'rsatiladi). Faqat platforma NAMUNASI yuboriladi (erkin
  matn emas), tasdiqlangan/moderatsiyadagisi qayta yuborilmaydi.
- Test hisobda faqat «Bu Eskiz dan test» o'tadi — production shartnoma va
  shablonlar tasdig'idan keyin. Mijozning SMS-kod bilan kirishi — pastdagi
  «Kabinet brauzerda» bo'limi.
Guardlar: `sms/customer-sms.spec.ts` (router/scheduler SMS faqat `smsKind`
bilan), `notifications/channels/sms.channel.spec.ts`.

## Kabinet brauzerda — telefon + SMS kod (2026-11-24 kelishilgan)

Telegramsiz mijoz Kabinetni oddiy brauzerda ochadi. Reja va chizma:
claude.ai/artifact/HWEdDiLmqMiqaPuenKEwUS. Bitta Kabinet — ikkinchi ilova
yo'q: `/tg/<korxona>` Telegramdan tashqarida ochilsa «Telegramda oching»
emas, mehmon rejimi va «Telefon raqami bilan kirish» (`CustomerAppPage` →
`bootWeb`); qisqa havola `/c/<korxona>` shu yerga o'tadi. Havola va QR —
«Sozlamalar → SMS» (`KabinetLink`). Korxona
TANLASH yo'q — raqam bo'yicha «qaysi korxonada mijozman» ro'yxati begona
raqamni oshkor qilardi.
- **Bitta o'chirgich** — `companies.customer_sms_enabled` («Mijozlarga SMS»):
  o'chiq bo'lsa brauzerda faqat mehmon rejimi (`webBoot.webLogin`), kod
  so'rash 403 `WEB_LOGIN_OFF`.
- **Kirish VA ro'yxatdan o'tish — ikki usul** (2026-11-26, rahbar bilan
  kelishilgan; avvalgi «yangi odam brauzerda ro'yxatdan o'tmaydi» qarorini
  ALMASHTIRADI). Kirish oynasi `WebLoginSheet` (`web-login.tsx`):
  1) **Telefon + SMS kod** — kod HAR raqamga (kodni so'ragan odam o'z
  raqamini tasdiqlaydi), javob HAMMA raqamga bir xil (`CodeSentView`) —
  javobdan kim mijoz ekani bilinmaydi. Kod to'g'ri, karta yo'q —
  `registerWebCustomer` (ismsiz karta, `sourceNote = 'Kabinet (brauzer)'`,
  raqam qulfi bot bilan BIR; «Soxta» o'chira oladi — `isUnusedKabinetSignup`),
  javobda `isNew` → «Hisobingiz ochildi». Faqat «Kirish kodlari» guruhi
  yoqilgan korxonada (`webLoginAvailable`).
  2) **Telegram orqali** — bepul: chipta (`customer_app_tg_logins`,
  `KabinetWebLoginService`, 10 daqiqa, nonce xeshi) va korxona botiga havola
  `t.me/<bot>?start=wl_<nonce>`; botda «Start» — chat ulangan bo'lsa darhol,
  aks holda raqam so'raladi (`linkForKabinet` — yangi odam karta oladi);
  chipta `ready`, brauzer so'rab turib (`login/telegram/poll`) sessiya oladi
  (bir marta). Faqat korxona boti bor bo'lsa (`webBoot.telegramLogin`), SMS
  sozlamasidan MUSTAQIL. Telegram «Login Widget» ATAYLAB yo'q — har bot uchun
  BotFather'da domen sozlash kerak bo'lardi.
  Sessiya ikkala usulda BITTA yo'ldan (`openSession`).
- **Yetkazish:** karta Telegramga ulangan — korxona boti (bepul), aks holda
  SMS faqat `CustomerSmsService.claim` orqali (korxona o'chirgichi,
  `sms_opt_out` — istisnosiz, oylik chegara, iz `login_code` / `family_code`,
  korxona hisobiga). Yetkazib bo'lmasa javob baribir o'sha.
- **Qoidalar** (`customer-app/web-login-rules.ts`, sof): 4 xona
  (`crypto.randomInt`), 5 daqiqa, 5 urinish (atomar `attempts < 5` UPDATE),
  raqamga 60 s kutish va sutkada 5 ta, korxonaga sutkada 50 ta kirish SMS'i
  (raqam tekshirilishidan OLDIN — bildirishnomalar bilan umumiy oylik chegara
  yeyilmasin), IP `@Throttle`. Kod qatorga bog'lab xeshlanadi
  (`customer_app_codes`, xodim `auth_otp_codes` dan ATAYLAB alohida), bir
  martalik, javobda HECH QACHON yo'q; production'dan boshqa muhitda logda.
  Xato javobida `code` (`CODE_WRONG`, `CODE_COOLDOWN` …) — ekran o'z tilida
  aytadi (`code-login.tsx` → `codeError`).
- **Sessiya serverda** (`customer_app_sessions`, 60 kun — har kirish pullik
  SMS): token `sid` bilan (`chat` yo'q), `resolve` →
  `CustomerAppSessionsService.assertOpen`: qator ochiq VA kartaning asosiy
  raqami hamon kod yuborilgan raqam. «Chiqish» (`POST /customer-app/logout`)
  yoki raqam o'zgarsa token darhol o'ladi; birlashtirishda qator ko'chadi
  (`CUSTOMER_REF_TABLES`). Brauzer tokenni `web-session-store.ts` da saqlaydi
  (`cleanet-kabinet-<korxona>`) — faqat shu fayl `localStorage` ga tegadi;
  Telegram tokeni avvalgidek faqat xotirada. 401 — sahifa mehmonga qaytadi.
- **Chatsiz mijoz** (`ctx.chatId = null`): soxta chat id hech qayerga
  yozilmaydi. So'rov yuborishda chat bo'yicha qidiruvlar (AI suhbati
  murojaati, reklama havolasi, chatni ulash) o'tkazib yuboriladi — `chat_id
  IS NULL` boshqa odamning murojaatini topib olardi; «Soxta» to'sig'i karta
  bo'yicha (`isCustomerBlocked`). Til faqat brauzerda; asosiy raqam brauzerda
  SMS kod bilan almashadi (pastda «Profilni mijoz o'zi tahrirlaydi»).
- **Kabinet rangi ochilishdanoq** (2026-11-27, rahbar: «avval ko'k, keyin
  o'z rangi»): rang birinchi javobda (`session` / `web` → `brandColor`) va
  qurilmada eslab qolinadi (`brand-cache.ts`, `cleanet-kabinet-color-<id>` —
  faqat ko'rinish, token emas). Rang noma'lum bo'lsa (birinchi ochilish)
  yuklanish BETARAF kulrang (`ThemeRoot accent`), Telegram tepa paneliga
  standart ko'k qo'yilmaydi.
- **Telegram ichida boshqa raqam bilan kirish** (2026-11-27, rahbar:
  «nega faqat Telegram orqali?»): «Kirish» kartasida «Telegram raqami bilan
  kirish» ostida «Boshqa raqam bilan kirish» — korxona SMS'i yoqilgan bo'lsa
  (`catalog.smsLogin`). Mehmon tokeni bilan (chat Telegram imzosidan,
  `telegramGuestOf`): `POST /customer-app/telegram/link/code` — kod FAQAT SMS
  (`requestLoginCode(..., { smsOnly })`: bot kodni kartaga ulangan BOSHQA
  Telegram'ga yuborardi), `…/link/verify` → `linkTelegramByCode`: karta
  topiladi yoki ismsiz ochiladi, shu chat unga ulanadi (boshqa Telegram'ga
  ulangan bo'lsa — bu yangisiga o'tadi, kod raqam egasi ekanini isbotlaydi),
  so'ng sahifa qayta yuklanib oddiy Telegram sessiyasi olinadi.
- **Kod kiritish va kirish — MARKAZDAGI oyna** (`CenterSheet`, `ui.tsx`;
  2026-11-28, rahbar: «pastda juda qisilib qolyapti»): `CodeSheet` (SMS kod,
  raqam almashtirish, oila kodi) va `WebLoginSheet`. Balandligi Telegram
  `--tg-viewport-height` dan — klaviatura ochilsa oyna uning ustida to'liq
  turadi. Uzun tanlov ro'yxatlari `BottomSheet` da qoladi.
- **Tasdiq — Kabinetning O'Z oynasi** (2026-11-27, rahbar: «alert ishlatish
  to'g'rimi?»): `confirmAsk(webApp, { title, text?, confirm, danger? })` →
  MARKAZDAGI kichik oyna `ConfirmHost` (`confirm.tsx`, holat `confirm-store.ts`;
  forma va tanlov oynalari pastdan — `BottomSheet`).
  Brauzer `confirm` i («app.cleanet.uz says») va Telegram `showConfirm`
  ishlatilmaydi. Matn qisqa — savol sarlavhada, izoh faqat haqiqiy oqibat
  bo'lsa (masalan Telegram'dan chiqishda «xabarlar kelmay qoladi»).
- **Telegram SDK moslamasi** (`browser-webapp.ts`): ekranlar `webApp` ni
  avvalgidek chaqiradi, farq bitta joyda — «Orqaga» ekrandagi tugma
  (`BrowserBackButton`, sarlavha `--ca-hero-top` bilan pastroq), havolalar
  yangi oynada, «Savol berish» korxona botiga (bot yo'q bo'lsa qator yo'q).
  Ekran fayllariga `if (telegram)` tarqatma — `AppCtx.web` faqat matn va
  «Chiqish» uchun.
- **Oila a'zosi kod bilan** («Profil → Yaqinimning buyurtmalarini kuzatish»,
  Telegram va brauzerda): kirgan mijoz yaqinining raqamini yozadi → kod karta
  EGASIGA boradi (rozilikni ma'lumot egasi beradi) → kodni faqat so'ragan
  odam ishlata oladi (`requester_id`) → `CustomerFamilyService.addByCustomer`
  (`added_by_kind = 'customer'`, qoidalar xodim qo'shishi bilan bir —
  `familyAddBlock`, jurnalda `family_add_code`). Bu yerda raqam bazada
  yo'qligi aytiladi — kirgan odam va HAR urinish (topilmagani ham, `none`
  qatori) sutkada 5 tagacha (`FAMILY_DAILY`), raqamlarni sinab bo'lmasin. Egasi o'zi kuzatuvchi
  qo'shishi — hali yo'q.
- **Kod maydoni:** iPhone — `autocomplete="one-time-code"` (klaviatura
  ustida taklif). Android WebOTP qatori («@domen #kod») 2026-11-27 dan SMS'da
  YO'Q — Eskiz bilan kelishilgan matnga qo'shilmaydi (`CodeSheet` dagi
  `navigator.credentials.get({ otp })` zararsiz qoldi).
- Kirish kodi FONDA yuboriladi (`track`, testda `settled()`) — Eskiz yoki
  bot kutilsa mavjud raqam sekinroq javob berib, kim mijoz ekani vaqtdan
  bilinardi. Oila SMS'ida so'rovchining ISMI emas, raqami oxiri
  («**-45-67», `smsPhoneTail`) — ismni mijoz o'zi yozadi; oila kodi
  so'rovchiga sutkada 5 ta va korxonaning kunlik chegarasiga kiradi.
- Hali qilinmagan: «Xabarlar» lentasi Telegramsiz mijozda bo'sh (u faqat
  Telegram xabaridan yoziladi); brauzerda push yo'q.
Guardlar: `customer-app/web-login-rules.spec.ts`,
`customer-app/customer-app-login.int.spec.ts`, `customer-app/customer-app.spec.ts`
(tokensiz faqat to'rt kirish yo'li), frontend `modules/customer-app/customer-app.spec.ts`.

## Yuz orqali kirish — parol yolg'iz o'zi yetmaydi

Korxona sozlamasi `companies.face_login_required` (default **`false`** —
bugungi xatti-harakat). Yoqilsa kirish = parol + SERVERDA yuz tekshiruvi.
Maqsad bitta: parolni bilib olgan begona odam kira olmasin. Qurilmaning
o'z Face ID'si buni QILMAYDI (u qurilma egasini tekshiradi, akkaunt
egasini emas) — shuning uchun tekshiruv serverda.

**Ikki qadam, token faqat ikkinchisida:**
1. `POST /auth/login` — parol to'g'ri bo'lsa token EMAS,
   `{ faceRequired: true, challenge: { id, action, expiresAt } }`.
2. `POST /auth/login/face` (multipart: `challengeId`, `front`, `action`) —
   to'g'ri qaragan kadr va buyruq (`turn_left` / `turn_right`) bajarilgan
   kadr. O'tsa `face: true` belgili token.

**Token FAQAT `AuthService.signToken` da beriladi.** `FaceAuthService`
«o'tdi» deb foydalanuvchini qaytaradi, xolos — token beradigan ikkinchi
joy paydo bo'lsa qoidalar ajralib ketardi. Token QAYTA beriladigan joylar
(profil, avatar) joriy tokendagi `face` belgisini UZATADI: aks holda yuz
majburiy korxonada profilni saqlash odamni tizimdan chiqarib yuborardi.
Yangi token beradigan yo'l yozsang belgini uzat.

**Yuzsiz token QABUL QILINMAYDI** (`jwt.strategy.ts`): korxonada sozlama
yoniq va tokenda `face` yo'q bo'lsa — 401. Shu sababli yoqilishi bilan
parol bilan ochilgan HAMMA sessiya yopiladi (rahbarniki ham): allaqachon
ichkarida bo'lgan begona odam 7 kun qolavermasin. Kechikish — ko'pi bilan
`SESSION_CHECK_TTL_MS`; kesh kaliti belgini o'z ichiga oladi.

**Qarorlar (foydalanuvchi bilan kelishilgan — o'zgartirishdan oldin so'ra):**
- **Yuzi kiritilmagan xodim KIRA OLMAYDI** («Rahbaringizga murojaat
  qiling»). Kiritilmagan har bir akkaunt himoyada teshik bo'lardi.
- **Rasm `/uploads` ga HECH QACHON yozilmaydi** — u yer ochiq xizmat
  qilinadi. Solishtirish yuz izi bo'yicha (`embedding`, 128 son);
  KIRITILGAN kadrning kichraytirilgan nusxasi (480 px, EXIF'siz) BAZADA
  turadi (`user_face_profiles.photo`, `bytea`, `select: false`) — rahbar
  kimning yuzi kiritilganini ko'rib tekshirishi uchun. Avval rasm umuman
  saqlanmasdi; foydalanuvchi «kiritilgan rasmni ko'rish imkoniyati
  bo'lishi kerak» degan va u haqli: ko'rmasdan kim kiritilganini (yoki
  noto'g'ri odam kiritilganini) bilib bo'lmasdi. Rasm faqat
  `GET /face-auth/users/:id/photo` orqali — rahbar, o'z korxonasi, token
  bilan, `no-store`; mijozda blob bo'lib ochiladi va keshlanmaydi
  (`FacePhotoDialog`). Ochiq manzil qilib berma. Rasm kiritilishidan oldingi
  izlarda rasm yo'q (`hasPhoto: false`) — qayta kiritilsa paydo bo'ladi.
- **Rad etilgan urinish kadrlari SAQLANADI — faqat XAVFSIZLIK sababida**
  (`isSecurityReject`: yuz mos emas / tirik emas / kadrlar har xil odamniki).
  Ilgari kirish kadrlari umuman saqlanmasdi va rahbar «Yuz tasdiqlanmadi»
  xabarini olib, kim urinib ko'rganini bilmasdi. Sifat xatolari
  (qorong'i, «yuz topilmadi») va muvaffaqiyatli kirish SAQLANMAYDI.
  Video emas, RASM (ikki kadr); faqat RAHBAR ko'radi; ko'pi bilan 90 kun.

  **Jurnal emas, ISH NAVBATI (MUHIM).** Rad etishlarning aksariyati
  xodimning o'zi — har urinish alohida qator va xabar bo'lsa ro'yxat
  shovqinga to'lib, haqiqiy hujum ko'milardi (foydalanuvchi shuni
  ko'rsatgan). Shuning uchun `face_attempt_incidents` (HODISA) +
  `face_login_attempts` (urinish va kadrlar), `FaceAttemptsService`:
  - bitta akkauntga 15 daqiqadagi urinishlar BITTA hodisa;
  - **avtomatik yopish faqat aniq FAKT bo'yicha** (`attemptExplainedBySuccess`,
    sof funksiya): o'sha sinov ichida o'tdi, YOKI keyin (30 daq.) yuz bilan
    kirildi va rad etilgan kadrdagi yuz izi o'sha odamniki. Qurilma/IP
    bo'yicha EMAS — sexda kompyuter va Wi-Fi umumiy, hamkasb hujumi
    yashirinardi. **Tiriklik (`spoof`) da yuz solishtirish ISHLAMAYDI** —
    ekrandagi rasm aynan xodimning yuzi; u faqat o'sha sinov bilan yopiladi;
  - **xabar hodisaga BITTA va faqat sinov O'TMAY tugaganda** (urinishlar
    tugadi — darhol; tashlab ketildi — muddat o'tgach, `notifyDue` cron).
    `notified_at` atomar egallanadi. Xodim keyingi urinishda o'tsa xabar
    umuman ketmaydi. Rahbar navbatida faqat xabari ketganlar;
  - rahbar qarori: «Xodimning o'zi» / «Begona odam». **«Xodimning o'zi»
    bo'lsa kadr VA yuz izlari DARHOL o'chadi** (avtomatik yopilganda ham) —
    begona bo'lmasa biometrikani ushlashga asos yo'q. «Begona» — dalil
    90 kun qoladi, oyna keyingi qadamni beradi (hamma qurilmalardan
    chiqarish, yangi parol). Qaror qayta yozilmaydi.
  **Xavf darajasi — HUKM EMAS** (`assessIncidentRisk`, sof funksiya).
  «Begona» deb tizim o'zi aytmaydi: yuz mos kelmagani faqat «model
  tanimadi» degani (foydalanuvchining o'zi sinovda «ikki kadrda har xil
  odam» bo'lib rad etilgan). Faktlardan «Yuqori xavf» belgisi: yuz
  kiritilganiga umuman o'xshamaydi (< 0.2), tirik emas-u yuz xodimniki
  (ekrandagi rasm), shu IP'dan 10 daqiqada boshqa akkauntlarga ham
  urinildi. «Notanish qurilma» (kirish tarixida yo'q) YOLG'IZ yuqori xavf
  emas — faqat sabab; kirish tarixi bo'lmasa umuman aytilmaydi. Baho
  navbat tartibi, xabar sarlavhasi («ehtimol, parol boshqa odamda») va
  sabablar matnini belgilaydi; qarorni rahbar beradi. «Ehtimol xodimning
  o'zi» belgisi ATAYLAB yo'q — u rahbarni tinchlantirib, hujumni o'tkazardi.
  Sutkada bir akkauntga 20 tadan ortig'i rasmsiz yoziladi. Bu servisdagi
  xato kirish javobini O'ZGARTIRMAYDI (hujumchi farqni sezmasin, xodim
  kira olsin). UI: «Sozlamalar → Yuz orqali kirish» pastida
  `FaceIncidentsCard` («Qaror kutmoqda | Tarix», avval xulosa so'z bilan);
  xabardagi havola `?tab=face-login&incident=<id>` (faqat rahbarga, akkaunt
  egasiga havolasiz). Guardlar: `face-attempts.spec.ts`,
  `face-login-flow.spec.ts`.
- **Rozilik majburiy** (`consent_at`): yuz — biometrik ma'lumot. Rozilik
  matni ATAYLAB QISQA: rasm saqlanishi va kirish/davomatda suratga olinishi.
  Muddat («90 kun») va tafsilot unda YO'Q — foydalanuvchi «kerak emas»
  degan. Lekin matn saqlanishni YASHIRMAYDI (guard: `face-login.spec.ts`
  roziliqda «saqlanadi + suratga olinadi» ni, `secureNote` / `privacy` da
  «90» ni tekshiradi).
- **Rahbar o'z yuzisiz YOQA OLMAYDI** (`assertCanEnable`) va yoniq
  paytda o'z yuzini o'chira olmaydi — aks holda o'zini qulflab qo'yardi.
- **Super admin tekshirilmaydi** (platformaniki). Platforma sozlamani
  faqat O'CHIRA oladi (`PATCH /companies/:id`, `false`) — hamma rahbar
  qulflanib qolgan korxonani qutqarish uchun; yoqish faqat rahbarda.
  UI: platformadagi korxona sahifasida sozlama yoniq bo'lsa ogohlantirish
  va «Yuz orqali kirishni o'chirish» tugmasi (`useDisableCompanyFaceLogin`).
  Avval faqat API'da edi va super admin qulflangan korxonani ekrandan
  qutqara olmasdi — foydalanuvchi sinovda shunga duch kelgan.
- **OTP bilan parol tiklash aylanib o'tmaydi:** u token bermaydi, kirish
  baribir ikki qadamdan o'tadi.
- **Eski mijoz** (`faceCapable` yubormaydigan) token ololmaydi —
  «Ilovani yangilang». U tokensiz javobni «kirdim» deb saqlab qo'yardi.

**Hukm BITTA sof funksiyada** — `face-auth/face-rules.ts` →
`judgeChallenge` (chegaralar ham shu yerda). Tartib ATAYLAB: avval SIFAT
(yuz yo'q / kichik / to'g'ri qaramagan — qayta urinish, signal yo'q),
keyin buyruq, so'ng XAVFSIZLIK (kadrlar bir odamniki emas / tiriklik /
yuz mos emas). Aks holda qorong'i xonadagi haqiqiy xodim «begona yuz» deb
rahbarga xabar qilinardi. Xavfsizlik sababida `security_face_rejected`
(rahbarlar + akkaunt egasi): parol to'g'ri, yuz emas — parol
o'g'irlanganining belgisi. Foydalanuvchiga uchala xavfsizlik sababi BIR
XIL matn bilan aytiladi (hujumchiga qaysi tekshiruv ushlaganini bildirmaslik).

**Sinov bir martalik:** 2 daqiqa, 3 urinish; urinish kadr tahlilidan
OLDIN, atomar `UPDATE` bilan sanaladi (og'ir model chaqiruvini cheksiz
takrorlab bo'lmasin). Buyruq tasodifiy — oldindan yozilgan video to'g'ri
yo'nalishni bilmaydi.

**KADR KO'ZGULANMAGAN bo'lishi SHART (MUHIM).** Server burilish
yo'nalishini 5 nuqtadan o'qiydi (`headPose` → `yaw`, `expectedYawSign`):
odam O'Z chapiga burilsa burun rasmda o'ngga siljiydi. Web ko'rinishni
ko'zgulab chizadi (`FaceCameraView`, `-scale-x-100`), lekin `capture()`
kadrni ko'zgulamasdan oladi. Canvas'ga ko'zgu qo'shilsa har ikkinchi
kirish «buyruq bajarilmadi» bilan rad etiladi.

**Modellar** (`backend/models/face`, `NOTICE.md`): YuNet (aniqlash),
SFace fp32 (iz), MiniFASNet ×2 (tiriklik) — hammasi tijoratga ruxsatli.
SFace 38 MB, repoda YO'Q: `npm run face:models` (Dockerfile'da ham).
InsightFace og'irliklari notijorat — ishlatilmaydi. Model o'rnatilmagan
serverda (`engineReady = false`) sozlamani yoqib bo'lmaydi.
`FACE_MODEL_VERSION` o'zgarsa eski izlar «kiritilmagan» sanaladi.

**Kamera oynasi — TO'LIQ EKRAN** (`FaceScanScreen`, kirish sinovi va yuz
kiritish ulashadi): qorong'i fon, o'rtada katta doira (halqa — jarayon),
tepada qadamlar, pastda bitta asosiy tugma. Avval u kirish kartasi va
modal ICHIDA edi — doira kichrayib, qadam/matn/tugmalar ustma-ust
taxlanardi; foydalanuvchi «xunuk» degan. Qobiq `dark` sinfini o'zi
qo'yadi (yorug' mavzuda ham qorong'i) va `document.body` ga portal
qilinadi (kirish kartasidagi `transform` ichida `fixed` ekranni
qoplamaydi). Kadrlar haqidagi izoh FAQAT kirishda va u ochiq aytadi:
yuz tasdiqlanmasa kadr rahbarga 90 kun saqlanadi (bu ogohlantirish ham). Sozlamalar tabida chiziq/ramka emas, yumshoq fon
(`bg-muted/40`): qorong'i mavzuda `border` qo'pol chiqadi.

**Yuz kiritiladigan YAGONA joy — «Sozlamalar → Xodimlar yuzlari»**
(`?tab=faces`, `StaffFacesCard`). Yuz xodimniki va bir marta kiritiladi;
uni ikki MUSTAQIL funksiya ishlatadi — yuz orqali kirish va davomat. Avval
ro'yxat «Yuz orqali kirish» tabining ICHIDA edi: faqat davomatni yoqqan
korxona yuz kiritish uchun o'chiq turgan boshqa funksiya sahifasiga
yuborilardi (foydalanuvchi: «juda chalkash — bular mustaqil funksiyalar»).
Ro'yxatning ikkinchi nusxasi boshqa tablarga QO'YILMAYDI, lekin **yuz
ko'ringan joyning O'ZIDA ochiladi** (`useStaffFace`: ko'rish, kiritish /
almashtirish, o'chirish — oynalari bilan bitta hook). Davomat jadvalidagi
«Yuz» katagi shuni ishlatadi: «Kiritilgan» bosilsa menyu (rasmni ko'rish /
almashtirish / o'chirish), «Yuzni kiritish» bosilsa darhol kamera oynasi.
Oraliq variantda u yerda faqat boshqa tabga havola edi; foydalanuvchi:
«kiritilgan yuzni o'sha joyning o'zida ko'rmoqchi bo'ladi-ku». Yuz holati
ko'rsatiladigan yangi joy yozsang `useStaffFace` ni ishlat — o'z oynangni
yozma (rozilik, kesh va xabar qoidalari ajralib ketadi). «Yuz orqali
kirish» tabi esa qadamlarda holatni ko'rsatib, ro'yxatga havola beradi
(`FACES_TAB_HREF`). Kesh kalitlari umumiy
(`face-staff.ts`); yuz o'zgarsa davomat so'rovlari ham yangilanadi.

**Xodimlar ro'yxatida — faqat sozlama YOQILGANDA.** Yuzi yo'q xodim kira
olmaydi, ya'ni bu HISOB holati: «Hisob» ustunida «Ochiq» o'rniga qizil
«Kira olmaydi — yuzi yo'q» (bosilsa yuz kiritish oynasi, `useStaffFace`),
filtrda «Yuzi kiritilmagan» (`isActive=no_face`). `GET /users` `faceMissing`
ni faqat `faceLoginRequired` korxonada yuboradi. Alohida «Yuz» ustuni
ATAYLAB yo'q: jadval allaqachon sig'maydi, ko'p korxonada yuz umuman
ishlatilmaydi, faqat davomat yoqilganda esa yuzsiz xodim kira oladi.

**UI:** «Sozlamalar → Yuz orqali kirish» (`FaceLoginSettingsTab`) —
o'chirgich, qadamlar va rad etilgan urinishlar. Yoqishdan oldin nechta
xodimning yuzi kiritilmagani QADAMLARDA ko'rinib turadi. Yoqilgach mijoz o'zi chiqib ketadi (server
rad etishini kutmaydi). **Mobilda faqat KIRISH** (ikki surat, tizim
kamerasi — `expo-image-picker`, jonli oyna uchun yangi native modul
qo'shilmagan); yuz kiritish va sozlama web'da. Web va mobil ulashadigan
sof qatlam: `frontend/src/modules/face-auth/face-login.ts`.

Guardlar: `modules/face-auth/face-rules.spec.ts` (hukmning har shoxi,
modelsiz), `modules/face-auth/face-login-flow.spec.ts` (aylanib o'tish
yo'llari manba matnidan: token bitta joyda, belgi uzatiladi, yuzsiz token
rad etiladi, rasm diskka yozilmaydi), frontend
`modules/face-auth/face-login.spec.ts` (ikkala mijoz sinovni hal qiladi,
kadr ko'zgulanmaydi, rozilik).

## Qurilma sessiyalari — parol o'zgarsa boshqalar CHIQADI

Ilgari token faqat imzo bo'yicha tekshirilardi: parol o'zgargandan keyin
ham ikkinchi qurilma token muddati (7 kun) tugaguncha ishlayverardi.
Foydalanuvchi buni «parol o'zgarsa profildan chiqib ketmayapti» deb
ko'rsatgan. Endi har kirish — `user_sessions` qatori, tokenda `sid`, va
`JwtStrategy` har so'rovda qator yopilmaganini tekshiradi.

**Qachon yopiladi** (`SessionRevokeReason`):
- o'zi parolni o'zgartirdi — JORIY qurilmadan boshqasi (`exceptSessionId`);
- SMS bilan tiklandi, rahbar/platforma yangi parol berdi — HAMMASI;
- hisob bloklandi yoki ishdan bo'shatildi — HAMMASI (aks holda qayta
  ochilganda o'g'irlangan eski sessiya tirilardi);
- qo'lda: «Chiqish», «Chiqarish», «Boshqa qurilmalardan chiqish».

**Yopish UCH narsani birga qiladi** (`SessionsService.close`), aks holda
«chiqarildi» yarim bo'lardi: qator + tekshiruv keshi (keyingi so'rov
DARHOL 401, 30 soniya kutilmaydi); ochiq SSE oqimiga `session_revoked`
yuboriladi va u uziladi (ekran login'ga o'tadi); shu sessiya ro'yxatdan
o'tkazgan push token o'chadi (chiqarilgan telefon xabar olmasin).

**Eski tokenlar (`sid` siz)** — `users.legacy_tokens_invalid_before` dan
oldin imzolangani rad etiladi. Joriy token eski bo'lsa parol o'zgarganda
u ham yopiladi, shuning uchun `changePassword` shu qurilmaga yangi token
qaytaradi va mijoz uni SAQLAYDI. Eski tokenlar muddati o'tgach ustun
ortiqcha bo'ladi.

**Birinchi kirish — «yangi qurilma» EMAS.** `users.first_login_at`
atomar yoziladi (`markFirstLogin`); birinchi kirishda rahbarga
`security_first_login` («Xodim birinchi marta kirdi») boradi, «Yangi
qurilmadan kirish» esa faqat ilgari kirgan odamga. Ilgari oldingi kirish
topilmasa ham «yangi qurilma» ogohlantirishi ketardi. Xodimlar ro'yxatidagi
«Faollik» ustuni «Hali kirmagan» (sariq, «Hisob ochilgan: …») ni «uzoq
vaqt kirmagan» dan ajratadi (`hasNeverSignedIn`, web va mobil).
Migratsiya `1792560000000-UserFirstLogin` mavjud xodimlarni jurnal,
sessiya va oxirgi faollikdan to'ldiradi.

**«Bitta akkaunt — bitta qurilma» cheklovi ATAYLAB YO'Q** (foydalanuvchi
bilan kelishilgan): rahbar kompyuter va telefonni birga ishlatadi, xodim
telefon almashtirsa bekordan chiqib ketardi. Bitta login bilan bir nechta
odam ishlashi «Faol qurilmalar» ro'yxatida ko'rinadi, rahbar o'zi chiqaradi.
Kerak bo'lib qolsa — «bitta web + bitta telefon» shaklida.

**Profil boshqa qurilmalarga DARHOL yetadi.** Mijoz profilni (ism, rasm,
korxona nomi) token bilan birga O'Z xotirasida saqlaydi va uni serverdan
qayta so'ramasdi: bir qurilmada rasm almashtirilsa, ikkinchisida eski rasm
keyingi kirishgacha turardi (foydalanuvchi topgan). Endi `updateProfile`,
rasm qo'yish va o'chirish `announceProfile` → oqimga `{ kind: 'profile' }`
yuboradi (ma'lumotsiz — faqat «qayta so'ra»), mijoz `GET /auth/me` bilan
yangilaydi (web `useRealtimeStream`, mobil `use-realtime-stream`). Zaxira:
web sahifa ochilganda va oynaga qaytilganda ham so'raydi (daqiqada ko'pi
bilan bir marta) — oqim uzilgan payt va korxona logotipi shu bilan
ushlanadi. Profilni o'zgartiradigan yangi yo'l yozsang `announceProfile`
ni chaqir.

**Qoidalar:**
- Parolni almashtiradigan yangi yo'l yozsang `sessions.revokeAll(...)` ni
  chaqir (guard `\w+.passwordHash =` dan keyin shuni qidiradi).
- Token beradigan har joy `signToken(user, sid, face)` — `sid` UZATILADI
  (profil/avatar qayta beradi), aks holda qurilma ro'yxatdan «yo'qoladi».
- Yangi SSE ulanishi sessiya kanaliga ham obuna bo'lsin.

UI: web «Sozlamalar → Qurilmalar» (`?tab=devices`) va xodim sahifasidagi
«Faol qurilmalar» (faqat rahbar) — bitta komponent `ActiveSessionsCard`;
mobil `app/settings/devices.tsx`. Umumiy qatlam `modules/sessions`
(qurilma nomi `describeSession`). Mobil kirishda `clientPlatform` va
`deviceName` yuboradi — RN brauzer User-Agent'ini bermaydi.
Guard: `modules/auth/session-revoke.spec.ts`.

## Davomat — yuz bilan «keldim / ketdim»

Korxona sozlamasi `companies.attendance_enabled` (default **`false`**).
Yoqilsa xodim ishga kelgani va ketganini YUZI bilan belgilaydi. Yuz
kuniga ikki marta so'raladi (kelish, ketish) — har kirishda emas. Yuz
orqali KIRISH sozlamasidan mustaqil, lekin kiritilgan yuz bitta
(`user_face_profiles`) va model ham bitta (`FaceAuthService`).

**Ikki usul, korxona birini yoki ikkalasini yoqadi** (`rules.methods`):

| | O'z telefoni (`phone`) | Korxonadagi qurilma (`kiosk`) |
|---|---|---|
| Kim ekani | xodim o'z hisobida | yuzidan taniydi (1:N, `identifyFace`) |
| Tiriklik | boshni burish buyrug'i (`judgeChallenge`) | faqat avtomatik (`judgePresence`) |
| Joy | sex doirasi bilan solishtiriladi | so'ralmaydi — qurilma sexda turadi |

Qurilma (`/kiosk`, menyuda YO'Q) — eshik oldidagi planshet. U xodim
sessiyasi EMAS: kaliti (`x-kiosk-token`, bazada xeshi) faqat
`attendance/kiosk/*` ni chaqira oladi. **ULASH KODI bilan ulanadi:** rahbar
o'z kompyuterida «Qurilma qo'shish» → nom → kod (8 belgi, 10 daqiqa, bir
martalik, bazada xesh) va QR; planshetda `/kiosk` ochilib kod kiritiladi
(`POST /attendance/kiosk/pair`, alohida qattiq cheklangan). Ilgari rahbar
planshetning O'ZIDA o'z paroli bilan tizimga kirishi kerak edi —
foydalanuvchi «yangi xodim profili yarataymi?» deb chalkashgan, sexdagi
ekranga rahbar parolini yozish esa xavfli. Oyna planshet ulanishini o'zi
kutadi (ro'yxat har 3 soniyada). Oynada havolani NUSXALASH va OCHISH
tugmalari bor (kodli havola — planshetda ochilsa kod o'zi to'ldiriladi).
Kod bazada xesh, qayta ko'rsatib bo'lmaydi: oyna yopilgach «Ulanmoqda»
qatoridagi «Ulash kodi» tugmasi YANGI kod beradi
(`POST /attendance/kiosks/:id/pairing`, `renewPairing` — eskisi ishlamay
qoladi; faqat ULANMAGAN qurilmaga, aks holda ikkinchi planshet ishlab
turgan qurilma nomi ostida ulanardi). Muddati o'tgan kod ham O'SHA qatorga
yangilanadi — avval har safar yangi qurilma qatori ochilardi. Berilgan kod
sahifa XOTIRASIDA eslab qolinadi (`issued`, diskka yozilmaydi): oyna qayta
ochilsa O'SHA kod qolgan vaqti bilan chiqadi, yangi kod faqat u yo'q yoki
muddati o'tgan bo'lsa (sahifa yangilangach) — avval har ochilishda sanoq
10 daqiqadan boshlanib, planshetga yozilayotgan kod o'lardi. Tanimasa
(`unknown` / `ambiguous`) tizim TAXMIN QILMAYDI — odam qayta qaraydi
(«Tanilmadi — kameraga to'g'ri qarang»); 2 daqiqa ichida 3 marta
tanimasa: «yuzingiz kiritilmagan bo'lishi mumkin — rahbarga ayting».
**Ismni ro'yxatdan TANLASH YO'Q va qaytarilmasin:** avval bor edi, lekin
ism tanlanganda yuz YUMSHOQROQ chegara (1:1, 0.4; tanishda 0.5) bilan
solishtirilardi — hamkasbiga o'xshagan odam uning nomidan belgilay olardi,
eshik oldida esa butun xodimlar ro'yxati ko'rinib turardi (foydalanuvchi
rad etgan). `kiosk/staff` va `kiosk/verify` olib tashlangan; guard
`attendance-flow.spec.ts` va frontend `attendance.spec.ts`. Qurilma umumiy `api` mijozini
ishlatmaydi (`modules/attendance/api/kiosk.api.ts`): uning 401 i
«qurilma o'chirilgan», «sessiya tugadi» emas.

**Qurilmada «keldim / ketdim» TANLOVI YO'Q.** Yo'nalishni SERVER bazadan
aniqlaydi (`nextDirection` → `openRecord` → `isOpenCheckIn`):
`/kiosk/confirm` mijoz yuborgan `direction` ni e'tiborga OLMAYDI (maydon
eski sahifalar uchun DTO'da qoldi). Ilgari ekranda ikkala tugma turardi va
foydalanuvchi «bazadan o'zi bilmaydimi?» deb ko'rsatgan — xato bosilgan
«ketdim» kelgan odamni ishdan ketgan qilib yozardi. Ochiq kelish — faqat
BUGUNGI yoki tungi smenaning (kecha boshlangan, oxiri + 6 soat ichida)
yopilmagan kelishi; oddiy «oxirgi 20 soat» oynasi ertasi kungi kelishni
«ketdi» deb yozardi.

Qadam BITTA sof funksiyada — `kioskStep` (chipta ham, `/kiosk/confirm` ham
shuni chaqiradi, ekran bilan server zid bo'lmasin):
- **kelish** — 5 soniyadan keyin O'ZI yoziladi;
- **ketish — HECH QACHON o'zi yozilmaydi**, faqat tugma bilan; ish tugashidan
  oldin bo'lsa «Ish tugashiga … bor — erta ketish yoziladi». Avval ketish ham
  o'zi yozilardi va kelganidan keyin kameraga yana qaragan xodim darrov
  «ketdi» bo'lib qolardi (foydalanuvchi topgan);
- **qayta qarash** — kelish yoki ketishdan `rules.repeatMinutes` ichida
  (SOZLANADI: default 30, 1–240 daqiqa, «Sozlamalar → Davomat →
  Qurilmalar → Takror belgilashdan himoya» — avval «Qayta qarash oralig'i»
  edi va foydalanuvchi uni tushunmagan; faqat qurilma yoqilganda ko'rinadi) yuz yana tanilsa
  HECH NARSA yozilmaydi: «Kelganingiz 09:00 da
  belgilangan», ekran o'zi yopiladi (8 soniya); server tasdiqni ham rad
  etadi. Kelganidan keyin haqiqatan ketayotgan odam uchun o'sha ekranda
  «Ishdan ketyapman» bor — u oddiy ketish qadamini ochadi (erta ketish
  ogohlantirishi bilan), ya'ni ketish IKKI ATAYLAB bosishda yoziladi.
  Server buni faqat shu holatda qabul qiladi (`kioskConfirmDirection`:
  so'ralgan `direction` boshqa hech qachon qadamni o'zgartirmaydi).
Tasdiq ekrani (`KioskConfirm`): tepada odamning tizimga KIRITILGAN yuz
rasmi (o'zini ko'rib tekshiradi), ism va shu qadam; xato bo'lsa «Bu men
emas». Guard: `attendance-rules.spec.ts` (`kioskStep`) va frontend
`attendance.spec.ts`. Rasm faqat
amaldagi chipta bilan (`GET /attendance/kiosk/ticket/:ticket/photo`,
`no-store`, blob) — chipta yuz mos kelgandagina beriladi, ya'ni ism tanlab
birovning rasmini ochib bo'lmaydi.

**Xodim ekranlarida saqlash muddati haqida izoh YO'Q** (foydalanuvchi:
«izoh ko'payib ketgan»). Suratning 90 kun saqlanishi faqat rahbarning
sozlamalarida aytiladi — belgilash ekranida ham, rozilikda ham emas.

**Hukmlar sof funksiyalarda:** jadval, kechikish, joy, kun holati —
`common/settings/attendance-rules.ts`; yuz — `face-auth/face-rules.ts`.
Yozuv BITTA joyda yoziladi: `AttendanceService.mark` (telefon ham,
qurilma ham) — aks holda «kechikdi» ikki usulda ikki xil hisoblanardi.

**Qarorlar (o'zgartirishdan oldin so'ra):**
- **Davomat ishni TO'SMAYDI va pulni KESMAYDI.** Belgilamagan xodim ham
  ishlay oladi (`AttendanceReminder` faqat eslatadi). Kechikish va kelmaganlik
  jarimasi avtomatik yozilmaydi — rahbar qarori. Korxona yoqsa
  (`rules.paysWorkDay`, default o'chiq) davomat «faqat ishlagan kuni»
  maoshda tasdiqlangan kelish kunini ish kuni qiladi
  (`collectDailyActivityDays`, batafsil `docs/agents/payroll.md`): sex va
  maydonda faqat QO'SHADI, OFISDA (operator, menejer, kassir) YAGONA manba —
  tizimdagi amal kun bermaydi (`attendancePaysOfficeFrom`, 2026-11-09).
  Belgilamay ishlagan kun — rahbar «Belgilamasdan ishlagan» dan kiritadi.
- **Belgilamaslik OQIBATSIZ QOLMAYDI — to'siq emas, ikki SIGNAL**
  (foydalanuvchi bilan kelishilgan). Qattiq to'siq ATAYLAB yo'q: telefon
  o'chgan, yuz tanilmagan, GPS adashgan yoki planshet internetsiz qolgan
  kuni butun sex to'xtardi, haydovchi esa kun bo'yi yo'lda. Lekin oqibatsiz
  qoida bir-ikki haftada o'ladi, shuning uchun:
  1. **Ish boshlanganda so'raladi** (`AttendanceWorkNudge`): yuvish,
     qadoqlash, buyurtmani olish, joyida ish MUVAFFAQIYATLI boshlangach,
     kelgani yozilmagan bo'lsa — «Kelganingiz hali belgilanmagan» oynasi
     («Ishga keldim» / «Keyinroq», bir soat qayta so'ralmaydi —
     `shouldNudgeWorkStart`). Signal umumiy api qatlamidan
     (`orders.api.ts` → `workStarted` → `announceWorkStarted`), ya'ni har
     ekranga alohida ulanmaydi. Yangi «ish boshlash» chaqiruvi yozsang uni
     ham `.then(workStarted)` bilan yoz. Ish oldin bajariladi, so'rov keyin
     — u ishni kechiktirmaydi.
  2. **Rahbarga FAKT** — «Bugun» da «Belgilamasdan ishlagan» bo'limi
     (`workedUnmarked`, `isWorkedUnmarked`): o'sha biznes kunida buyurtma
     jurnalida (`order_activity_logs.performed_by_id`) amali bor, lekin
     kelgani yozilmagan. Ular «kelmadi» ham, «hali kelmagan» ham
     SANALMAYDI va rahbarga «kelmadi» xabari ketmaydi — odam ishda edi.
     Qatorda «Kelgan vaqtini kiritish»: oyna «Keldi» bilan ochiladi,
     birinchi amal vaqti tez tanlov (majburlanmaydi). Ko'rsatkichlarda
     katak faqat bor bo'lsa (to'r 3 × 2 bo'ladi).
  `created_at` — mintaqasiz ustun: so'rovda chegaralar va natija
  `AT TIME ZONE current_setting('TimeZone')` bilan o'giriladi, ilova
  jarayonining soat mintaqasi natijani surmasin.
  Pay-readiness (`assertCanWork`) davomatga QARAMAYDI — guard tekshiradi.
  3. **«Kelmasdan ish boshlab bo'lmaydi» — korxona O'ZI yoqadi**
     (`rules.requireCheckIn`, default o'chiq; `rules.checkInRoles`, default
     yuvuvchi + qadoqlovchi; tanlov faqat `ATTENDANCE_GATE_ROLES` —
     jismoniy ish qiladiganlar). Hukm BITTA sof funksiyada — `checkInGate`;
     servisda `AttendanceService.assertCanStartWork`. Ta'sir doirasi
     ATAYLAB tor (foydalanuvchi bilan kelishilgan, «qayerga ta'sir qilishini
     yaxshilab o'ylash kerak»):
     - TO'SILADI faqat ishni O'ZI boshlash: `measureAndWash`, `joinWash`,
       `startPackaging`, `joinPackaging`, `claimOnSite`, `startOnSiteWork`,
       `joinOnSite`, `claimPickup` (guard: aynan shu sakkiz joy, boshqa
       hech qayerda). Bular `assertCanWork` bilan bir nuqtada.
     - TO'SILMAYDI: boshlangan ishni TUGATISH (buyum oqimda qotardi),
       boshqani tayinlash, buyurtma ochish, to'lov va kassa (mijoz oldida
       to'xtab qolmasin), operator/kassir/menejer (ro'yxatda yo'q).
     - Odam o'zi yecha olmaydigan holatda TO'SILMAYDI: yuzi kiritilmagan
       yoki model yo'q, dam olish/bayram, sanoq boshlanmagan kun, shaxsan
       ozod. Ketishni belgilagan odam ham to'siladi («qayta keldim» deydi).
     - Chiqish yo'li — alohida «ruxsat» EMAS: rahbar kelgan vaqtini qo'lda
       kiritadi (iz bilan), ochiq kelish paydo bo'ladi va ish ochiladi.
     - Server `code: ATTENDANCE_CHECK_IN_REQUIRED` + `reason` bilan rad
       etadi; web interceptor (`axios-instance.ts`) uni ushlab
       `AttendanceWorkNudge` ni «to'siq» holatida ochadi, toast chiqmaydi
       (`isHandledByDialog`). Mobil server matnini ko'rsatadi.
     - **Mobil ilovada belgilash ekrani hali YO'Q** — sozlama kartasida
       ochiq aytiladi: telefondan ishlaydigan xodim qurilmada yoki
       brauzerda belgilaydi. Mobil davomat ekrani qilinsa bu izohni olib tashla.
- **Eslatma kartasi faqat ISH VAQTI atrofida** (`isReminderTime`): ish
  boshlanishidan `rules.reminderLeadMinutes` oldindan (SOZLANADI: standart
  60, 0–240; «Sozlamalar → Davomat → Ish vaqti»; `me.schedule` orqali
  keladi, eski serverda `REMINDER_LEAD_MINUTES`) ish tugaguncha,
  va rahbar «sababsiz kelmadi» qo'ygan kunda umuman yo'q. Avval yarim tundan
  belgilanmaguncha turardi — 02:00 da ham, ish tugagach 22:00 da ham.
  «Davomat» sahifasidagi tugma vaqtga QARAMAYDI (erta kelgan yoki kech
  belgilayotgan odam belgilay olsin).
- **Joy mos kelmasa — RAD ETILADI (default)** (`rules.locationMode`:
  `strict` | `review`, `locationRejection`). Avval yozuv har doim qabul
  qilinib, `review_status = pending` ga tushardi; foydalanuvchi telefonda
  sinab «joyni noto'g'ri olyapti, tekshirmayapti — to'g'ri kelmasa olishi
  kerak emas» degan. Topilgan uch kamchilik va tuzatish:
  1. noaniq nuqta (Wi-Fi/antenna, yuzlab metr xato) ham «Joy aniqlandi»
     edi — endi 200 m dan yomoni «Joy aniq emas · ±850 m» va server uni
     masofasidan QAT'I NAZAR `low_accuracy` deydi. Aniq nuqtada belgi
     telefon ANIQLIGINI EMAS, sexga nisbatan holatni aytadi: «Sex
     hududidasiz» / «Sexdan 3,1 km uzoqda» (`workshopPosition`, sex nuqtasi
     `me.workshop` dan). Oraliq variantda «Joy aniqlandi · ±47 m» yozilar
     va yonida «3,1 km uzoqdasiz» xatosi chiqib, foydalanuvchi «±47 nima?»
     deb chalkashgan — aniqlik raqamini yashil belgiga QAYTARMA;
  2. telefon aytgan butun xatolik xodim foydasiga hisoblanardi («±180 m»
     bilan 250 m uzoqdagi odam o'tardi) — endi ko'pi bilan
     `ATTENDANCE_ACCURACY_CREDIT_M` (50 m);
  3. qat'iy rejimda joy yo'q / noaniq / uzoq bo'lsa yozuv YOZILMAYDI va
     sababi aytiladi («350 m uzoqdasiz»). Joysiz ham rad etiladi — aks holda
     ruxsatni o'chirib aylanib o'tish mumkin bo'lardi.
  Tekshiruv ikki joyda (`assertLocation`): sinov ochilishida (joy
  `me/challenge` ga ham yuboriladi — odam yuz qadamlarini bekorga o'tmasin)
  va `checkByPhone` da urinish sanalishidan OLDIN (hukm shu yerda). Mijoz
  qat'iy rejimda (`me.locationRequired`) joy aniqlanguncha «Boshlash» ni
  ochmaydi. `review` — GPS yomon ishlaydigan bino uchun: eski yo'l,
  rahbar/menejer tasdiqlaydi yoki rad etadi («Sozlamalar → Davomat → Sex
  joyi» dagi o'chirgich). Qurilmada joy so'ralmaydi.
- **Belgilash JOYI ekranda ko'rinadi** (`AttendanceRecordView.checkInPlace`
  / `checkOutPlace`, `placeText`, `AttendancePlaceDialog`). Joy bazaga doim
  yozilardi, lekin faqat «rahbar ko'rib chiqadi» holatida bitta raqam bo'lib
  chiqardi; foydalanuvchi: «haydovchida joy saqlanadi deyilgan, lekin
  qayerdan belgilagani hech qayerda ko'rinmaydi». Endi kalendar oynasida har
  vaqt yonida «Telefonda · sexdan 932 m uzoqda» (sexdan tashqarida — sariq),
  rahbar va menejerda «Xarita» tugmasi: nuqta, telefon xatoligi va sex
  doirasi (`GET /attendance/workshop`). «Bugun» jadvalida sexdan tashqarida
  belgilagan xodimda neytral «Belgilangan joy: …» qatori — hukm emas,
  ma'lumot. Sexga nisbatan holat belgilash PAYTIDA muzlatiladi
  (`check_in_meta.zone`, `isInsideWorkshop`) — sex nuqtasi keyin o'zgarsa
  o'tgan kunlar qayta hukm qilinmaydi; eski yozuvda faqat masofa.
  Xaritada nima nima ekani YORLIQ bilan yoziladi (pastdagi rangli legenda
  emas): sexdan tashqarida — sex belgisi, belgilangan nuqta, orasida
  nuqtali chiziq va ustida masofa («3,1 km»); ichkarida — faqat doira va
  nuqta (sex belgisi nuqta ustiga tushardi). Avval uzoqdan belgilanganda
  sex doirasi bir necha pikselga kichrayib ko'rinmas, xaritada yolg'iz
  nuqta qolardi. Tepada xulosa bitta qatorda (sariq — tashqarida). Leaflet:
  oyna portalda kech chiziladi (konteyner `useState` ref), chegaralar
  `toBounds` bilan — `circle.getBounds()` joylashmagan xaritada yiqiladi.
- **Joy HAMMA lavozimda tekshiriladi — istisno faqat SOZLAMADAN**
  (`rules.locationFreeRoles`, default bo'sh; `isLocationBound(role,
  freeRoles)`). Ilgari haydovchi va joyida yuvuvchi kodda qotirib ozod
  qilingan edi (`LOCATION_FREE_ROLES`); foydalanuvchi: «kodda hal qilma —
  ularda ham tekshirsin, kerak bo'lmasa sozlamadan». Ozod lavozimda joy
  YOZILADI, lekin hukm qilinmaydi. Tanlov — «Sex joyi» ostidagi «Joyi
  tekshirilmaydigan lavozimlar» (`ATTENDANCE_LOCATION_ROLES`; rahbar yo'q —
  undan davomat so'ralmaydi). Kodga rol istisnosini QAYTARMA.
  Ozod xodimga «sizda joy tekshirilmaydi» deb AYTILMAYDI (ichki sozlama,
  ekranga ortiqcha izoh), lekin joyi yozilayotgani yashirilmaydi: belgi
  «Joy yozib olinadi» deydi (avval noaniq «Joy aniqlandi» edi).
  **Xodim bo'yicha ham** (`users.attendance_schedule.location`:
  `checked` | `free`, yo'q = lavozimi bo'yicha) — shaxsiy qoida lavozim
  sozlamasidan USTUN, ikkala tomonga: bitta lavozim ichida ham ish
  turlicha (bir haydovchi sexdan chiqadi, boshqasi uyidan). Qaror BITTA
  joyda: `isLocationBound(role, freeRoles, override)`; servisda
  `locationBound(ctx, user)`. Tanlov xodim jadvali oynasida («Joy
  tekshiruvi» — UCH QATORLI tanlov, har birida nomi va nima bo'lishi;
  yonma-yon segment qilma: tanlangani bilinmas, uzun nom kesilardi),
  «Xodimlar jadvali»da har xodimda amaldagi holat «Joy»
  ustunida («shaxsiy» belgisi bilan); ustun faqat telefon usuli yoniq va
  sex nuqtasi belgilangan korxonada. Joy qoidasi JADVAL EMAS
  (`hasOwnHours`): faqat shu saqlansa xodim «korxona jadvali»da qoladi —
  oyna ish vaqtini faqat TEGILGANDA yozadi, aks holda joyni o'zgartirish
  jadvalni korxonanikidan uzib muzlatardi.
- **Ketishni unutgan kun YO'QOLMAYDI** (`missingCheckout`); rahbar vaqtni
  sabab bilan qo'lda kiritadi. Qayta «keldim»: 15 daqiqa ichida
  (`CHECKOUT_UNDO_MINUTES`, kodda) — xato bosilgan ketish, bekor qilinadi;
  keyinroq — haqiqiy qaytish, oradagi vaqt `attendance_records.breaks` ga
  tushadi va ishlangan vaqtdan ayiriladi (`workedMinutes`). Ilgari ketish
  o'chib, yo'q bo'lgan vaqt ish vaqtiga qo'shilardi (foydalanuvchi topgan).
  Kechikish birinchi kelishdan, erta ketish oxirgi ketishdan.
  «Kelgandan keyin N soniya ichida ketib bo'lmaydi» cheklovi YO'Q (60
  soniyalik to'siq olib tashlangan): telefonda ketish — alohida tugma va
  yuz tekshiruvi, qurilmada `kioskStep`; to'siq yuz qadamlaridan KEYIN
  ishlab, odamni izohsiz «Qayta urinish» ga qaytarardi.
- **Erta ketish kechikish bilan BIR XIL qoida** (`earlyLeaveMinutesFor`):
  ruxsat ichida (masalan 10 daqiqa oldin) — erta emas, undan ko'p bo'lsa
  ish oxirigacha qolgan vaqt to'liq yoziladi. Dastlab u bazaga yozilardi-yu,
  HECH QAYERDA ko'rsatilmasdi (foydalanuvchi topgan). Endi: xodimga tugmani
  bosishdan OLDIN ogohlantirish (`minutesUntilWorkEnd`), natija ekranida,
  taxtaning «Izoh» ustunida, kalendar oynasida va tabelda alohida ustun.
  Yozilgan har hukmni ko'rsatadigan joy bo'lsin — guard buni tekshiradi.
- **Kelmagan kun uchun qator YO'Q** — «kelmadi» hisoblanadi
  (`resolveDayState`). Qator faqat rahbar sabab qo'yganda (`absence_kind`).
- **Rahbardan davomat so'ralmaydi** (`isAttendanceTracked`); alohida
  xodimni ozod qilish yoki smena berish — `users.attendance_schedule`.
- **Sanoq yoqilgan kundan** (`attendance_enabled_at`, `trackingStartDate`):
  ish boshlangach yoqilgan bo'lsa o'sha kun ham sanalmaydi — aks holda
  butun jamoa darhol «kelmagan» bo'lib chiqardi.
- **Jadval kelgan paytda MUZLATILADI** (`scheduled_*`, `grace_minutes`):
  sozlama o'zgarsa o'tgan kunlarning hukmi o'zgarmasin.
- **Belgilash SURATI saqlanadi — muddati SOZLANADI**
  (`companies.attendance_photo_retention_days`, 7–365, standart 90;
  `photoRetentionDays`). Avval kodda 90 kun qotirilgan edi; foydalanuvchi:
  «jurnal muddatida sozlansin». Sozlama «Sozlamalar → Jurnal muddati» da
  (boshqa saqlash muddatlari yonida), davomat sahifasi faqat amaldagi
  kunni aytib o'sha tabga havola beradi. Cheksiz (0) YO'Q — bu yuz surati.
  Tozalash har korxona O'Z muddati bo'yicha, bitta so'rovda
  (`purgeExpired`); `toView` uchun qiymat `loadCompany` da eslab qolinadi
  (`attendance_photos`). Dastlab kadrlar umuman saqlanmasdi;
  foydalanuvchi «telefon yoki qurilma orqali belgilangan bo'lsa o'sha
  paytdagi surat saqlansin» degan — rahbar «haqiqatan kim belgiladi?» ni
  ko'rib tekshirishi uchun. Yuz rasmlari bilan BIR XIL qoidalar:
  kichraytirilgan (`shrinkPhoto` → 480 px, EXIF'siz), BAZADA (`/uploads`
  ga hech qachon), faqat `GET /attendance/records/:id/photo/:side` orqali
  (rahbar va menejer, token bilan, `no-store`), mijozda keshlanmaydi
  (`AttendancePhotoLightbox`). Har belgilashdan BITTA kadr: telefonda
  to'g'ri qaragani, qurilmada tanilgan kadr (u tasdiqlanguncha chiptada
  turadi — `attendance_challenges.photo`, tasdiqlangach tozalanadi).
  Yuz O'TMAGAN urinish kadrlari saqlanmaydi. Vaqt qo'lda tuzatilsa o'sha
  tomonning surati o'chadi (u endi o'sha vaqtga tegishli emas). Xodimga
  belgilash ekranlarida aytilMAYDI (foydalanuvchi: «izoh ko'payib
  ketgan») — rozilik matni suratga olinishini qisqa aytadi, muddat
  rahbarning sozlamalarida.
- **Sinov jadvali kirishnikidan ALOHIDA** (`attendance_challenges`):
  `auth_face_challenges` dagi sinov o'tsa TOKEN beriladi, bitta jadval
  parolsiz token olish yo'lini ochardi. Yuz xatosi 401 EMAS, 400 —
  mijoz 401 da xodimni tizimdan chiqarib yuboradi.

**Ruxsat:** `me/*` — hamma; taxta, tabel, qo'lda tuzatish, qaror, xodim
jadvali — rahbar va menejer (`canManageAttendance`); sozlama va
qurilmalar — faqat rahbar. Hozircha qat'iy rollar, sozlanadigan amal
emas. Qo'lda tuzatishda sabab MAJBURIY, iz qatorning o'zida
(`edited_by_id`, `note`); manba `manual` bo'ladi.

**Sex joyi XARITADA belgilanadi** (`WorkshopLocationPicker`, Leaflet +
OpenStreetMap — mijoz joylashuvi bilan bir xil kutubxona): nuqta bosiladi
yoki suriladi, doira jonli chiziladi. Kenglik/uzunlik maydonlari ATAYLAB
yo'q — avval shunday edi va foydalanuvchi «judayam sodda» deb rad etgan:
rahbar koordinatani bilmaydi, binosini esa xaritadan taniydi.

**Kechikish soat va daqiqa bilan** (`durationText`): «111 daqiqa
kechikdingiz» emas, «1 soat 51 daqiqa». Natija ekranining yo'nalishi oyna
OCHILGANDA muzlatiladi — belgilangach `next` almashadi va sarlavha
«Ishdan ketdim» bo'lib qolardi (foydalanuvchi sinovda ko'rgan).

**Qo'lda tuzatish sababi HAR VAQTNING o'zida** (`check_in_meta.note` /
`check_out_meta.note` + kim va qachon; `AttendanceEditInfo`). Kelish va
ketish — ikki alohida hodisa: ertalab «belgilashni unutgan», kechqurun
«telefoni o'chgan». Dastlab yozuvda BITTA umumiy izoh edi va ikkinchi
tuzatish birinchisining sababini o'chirib yuborardi (foydalanuvchi topgan).
Sabab faqat O'ZGARGAN vaqtga yoziladi, shuning uchun telefonda belgilangan
kelish, ketish qo'lda kiritilganda «qo'lda» bo'lib qolmaydi. Tuzatish
oynasi qaysi vaqt o'zgarganini biladi va savolni shunga beradi; hech narsa
o'zgarmagan bo'lsa saqlanmaydi. Umumiy `note` endi faqat kelmagan kunniki
(eski yozuvlardagi izoh zaxira bo'lib o'qiladi).

**TARIX — faqat qo'shiladi** (`attendance_events`, `logEvent`). Yozuv
(`attendance_records`) faqat JORIY holatni saqlaydi: rahbar vaqtni qo'lda
tuzatsa, xodim o'zi belgilagan vaqt izsiz almashardi (foydalanuvchi
topgan). Endi davomatni o'zgartiradigan HAR yo'l hodisa yozadi — KIM,
NIMANI, NIMADAN NIMAGA (`before` / `after`), sabab va surat:
`check_in`, `check_out`, `check_out_undone` (xodimning o'zi), `manual`,
`absence`, `removed` (qo'lda), `review_approved` / `review_rejected`.
- Yozuvga FK YO'Q: yozuv o'chirilsa ham tarix qoladi (xodim + kun bo'yicha).
- **Surat HODISAGA tegishli** (`photo_id`), yozuvning tomoniga emas: vaqt
  qo'lda tuzatilsa joriy vaqt yonidagi «Surat» yo'qoladi (u endi o'sha
  vaqtniki emas), lekin asl belgilashning surati TARIXDA qoladi. Suratlar
  faqat muddat (90 kun) bo'yicha o'chiriladi.
- Ekranda: kalendar oynasida tanlangan kun ostidagi «O'zgarishlar tarixi»
  (yopiq turadi, ochilganda so'raladi) — vaqt, kim, «Keldi: 11:02 → 09:03».
- Yangi yozish yo'li qo'shsang `logEvent` ni chaqir — guard hodisalar
  sonini va tarix o'zgartirilmasligini tekshiradi.

**O'z davomatini o'zi tuzatmaydi** (`assertNotOwnRecord`): menejer ham
davomat belgilaydi, tuzatish huquqi bilan u o'z kechikishini o'zi o'chira
olardi. Uniki — rahbar orqali (tuzatish, joy bo'yicha qaror, jadval).
Xodim jadvali o'zgarishi nazorat jurnaliga tushadi
(`note: 'attendance_schedule'`).

**Manba maydoni** (`check_in_source`): `phone | kiosk | device | manual`.
`device` — tashqi apparat (Hikvision va h.k.) uchun band qilingan, hali
ulanmagan: yangi kirish eshigi qo'shilganda tabel, kechikish va boshqa
hamma narsa o'zgarmaydi.

**UI:** `/attendance` — xodimga «Mening davomatim» (karta + oy), rahbar
va menejerga «Bugun» va «Tabel». «Sozlamalar → Davomat»
(`?tab=attendance`). Menyu bandi faqat `NavFlags.attendance === true` da —
bayroqni uzatmaydigan mijozda (mobil: ekrani hali yo'q) chiqmaydi. Umumiy
sof qatlam: `frontend/src/modules/attendance` (vaqt Toshkent bo'yicha,
brauzer mintaqasiga qaramaydi).

**«Sozlamalar → Davomat» — MAVZU-KARTALAR, qisqa matn** (`Section`).
Avval bitta «Qoidalar» kartasi edi: chapda uzun izoh, o'ngda boshqaruv, tepada
esa pastdagini takrorlaydigan chiplar; foydalanuvchi: «ortiqcha so'zlar,
to'liq qayta ko'rib chiq». Endi har mavzu alohida karta — belgi, nom, BITTA
qator izoh, ostida boshqaruv: holat → belgilash usuli → ish vaqti (+ bayram
kunlari) → sex joyi → ish haqi → qurilmalar → xodimlar. Qoidalar:
- kerak bo'lmagan karta CHIZILMAYDI: «Sex joyi» faqat telefon usuli yoniq
  bo'lsa, «Qurilmalar» (ichida qayta qarash oralig'i) faqat qurilma usulida;
- ikki holatli tanlov — o'chirgich + o'zgaruvchan matn EMAS, ikki qatorli
  tanlov (`ChoiceRow`: «Joy mos kelmasa» → rad etiladi / rahbar ko'rib
  chiqadi);
- lavozim chiplari: tanlangani to'q va belgili, tanlanmagani hoshiyali
  (avval kulrang fonda kulrang edi — farqi bilinmasdi);
- sarlavha kartasida faqat HARAKAT talab qiladigan ogohlantirish;
  «Yuzlarni kiritish» pastdagi xodimlar jadvaliga olib boradi (yuz o'sha
  yerda kiritiladi).
Yangi sozlama qo'shsang o'z kartasiga, bitta qator izoh bilan.

**«Xodimlar jadvali» kartasida raqamlar — BOSILADIGAN CHIP, jumla emas.**
Avval sarlavha ostida «12 xodimdan davomat so'raladi · 1 tasida shaxsiy
jadval · 1 tasi ozod» turardi: raqamni ko'rib, kimligini qatorlardan ko'z
bilan izlash kerak edi, eng kerakli raqam — yuzi kiritilmaganlar — esa
umuman yo'q edi. Endi: «Hammasi · Yuzi kiritilmagan (sariq) · Shaxsiy
jadval · Joyi tekshirilmaydi · Davomatdan ozod» — bosilsa jadval faqat
o'shalarni qoldiradi, 0 bo'lgan chip chizilmaydi. Tepadagi «Yuzlarni
kiritish» havolasi shu filtrni yoqib jadvalga olib boradi. Ism qidiruvi
va lavozim tanlovi BITTA qatorda va faqat xodim 8 tadan ko'p bo'lsa
(`STAFF_SEARCH_MIN`) — kichik sexda ular bo'sh joy egallaydi, xolos.

**Ikkinchi tab nomi — «Oy bo'yicha», «Tabel» EMAS.** «Tabel» —
buxgalteriya/kadrlar atamasi (табель учёта рабочего времени); sahifadan sex
rahbari foydalanadi, va «Bugun | Tabel» juftligi bir xil o'qilmasdi (biri
vaqt, biri hujjat nomi). Foydalanuvchi so'ragan, kelishilgan. Kodda kalit
avvalgidek `timesheet` (`?view=timesheet`) — faqat ko'rinadigan nom
o'zgargan. Quyidagi matnda «Tabel» deb yozilgan joylar shu tabni anglatadi.

**«Bugun» va «Tabel» — XULOSA va SO'Z, diagramma EMAS (MUHIM).** Uch marta
qayta chizilgan, har safar foydalanuvchi rad etgan:
1. besh ustunli jadval («—» to'la kataklar) + 31 ustunli nuqtalar to'ri —
   «judayam xunuk va tushunarsiz»;
2. rangli kun chizig'i, ulush chizig'i, filtr tugmalari + har xodim
   qatorida alohida kunlar tasmasi — «sariq-yashil narsalarni
   tushunmayapman, har birida alohida kunlar chalkashtiryapti, elementlar
   ko'payib ketgan».
Qaytarma. Hozirgi shakl:
- **Xulosa kartasi ikkala tabda BITTA** (`AttendanceVerdictCard` +
  `PeriodSwitcher`): tepada davr tanlovi (ramkali `‹ | nom | ›`), ostida
  holat ikonkasi bilan xulosa — ODDIY sarlavha o'lchamida. Avval xulosa
  `3xl` harfda edi, strelkalar esa matnga yopishib turardi; foydalanuvchi
  «yozuvlar juda katta, tartib yo'q» degan.
- **Raqamlar xulosa OSTIDA, `MetricCard` kataklarida** — matnga `·` bilan
  tizilmaydi (foydalanuvchi so'ragan). «Bugun»: Keldi / Kechikdi / Erta
  ketdi / Kelmadi + bugun «Hali kelmagan», o'tgan kunda «Ketish
  belgilanmagan» (`todayMetrics`). «Tabel»: to'rt kamchilik turi, har
  birida «N xodimda» (`monthMetrics`). Nol ham chiziladi (kulrang) —
  kataklar joyi sakramasin. Kataklar xulosa sanagan AYNAN o'sha turlarni
  sanaydi: ilgari «6 tasida kamchilik bor» ostida faqat kelmagan +
  kechikish (3 + 2) turar, erta ketgan va ketishni belgilamagan odam
  hech qayerda ko'rinmasdi. Bu — xulosaning ISBOTI, diagramma emas;
  xulosa jumlasi tepada qoladi.
- **«Bugun»:** tepada xulosa bitta jumla. Pastda BITTA jadval (Xodim /
  Keldi / Ketdi / Ishladi / Izoh), ichida HOLAT bo'yicha bo'lim
  sarlavhalari (`ATTENDANCE_GROUPS`, `attendanceGroup`): rahbardan amal
  kutayotganlar birinchi va amal QATORNING O'ZIDA («Tasdiqlash», «Sabab
  qo'yish», «Vaqtni kiritish»). Vaqti yo'q qatorda (kelmagan, sababli, dam
  olish) uchta bo'sh katak o'rniga BITTA jumla (`colSpan`) — birinchi
  jadval aynan «—» ga to'lgani uchun rad etilgan. Bo'limlar alohida karta
  bo'lgan oraliq variantda matn ekran o'rtasida suzib qolardi; ustunlar
  bir chiziqda bo'lgani ma'qul topildi. Alohida filtr, chiziq va holat
  belgisi YO'Q.
- **Ketishi belgilanmagan kun — oyna FAQAT ketish vaqtini so'raydi**
  (`AttendanceEditTarget.focus = 'checkout'`): sarlavha «Ketish vaqtini
  kiritish», tepada BITTA kun kartasi (ism · sana, ostida ikki katak:
  «Keldi 09:25 · Telefonda» fakt va «Ketdi — : — · belgilanmagan» —
  kiritilgach shu katak to'ladi),
  bitta maydon (kursor shu yerda), tez tanlov «Ish tugashi — 18:00»
  (xodim jadvalidan; majburlanmaydi) va sabab maydoni darrov ko'rinadi.
  Umumiy oyna «Boshqa narsani tuzatish» ortida. Avval «Vaqtni kiritish»
  umumiy oynani ochardi: «Keldi/Kelmadi» tanlovi va kelish maydoni
  birinchi turar, kerakli bo'sh maydon ikkinchi o'rinda, sabab esa
  yashirin edi. Barchaga birdan «18:00» qo'yish ATAYLAB YO'Q — ish soatini
  tizim o'zi to'qib chiqargan bo'lardi (ish haqi shunga bog'liq).
- **Oy kamchiliklari — CHIP, rangli matn emas** (`MonthNoteChips`:
  yumshoq fon + rangli nuqta). Avval «2 kun kelmadi  1 kun ketishi
  belgilanmagan  1 kun sababli» bo'shliq bilan tizilgan rangli matn edi —
  qayerda biri tugashi bilinmasdi (foydalanuvchi: «dizayn jihatidan
  yoqmayapti»). «Oy bo'yicha» JADVALIDA ustuni bor sonlar (kelmagan,
  kechikish, erta ketish) chipda TAKRORLANMAYDI (`IN_COLUMNS`) — faqat
  ustunsiz kamchiliklar; xodim oynasi va «Mening davomatim» da hammasi.
- **«Bugun» dan kun TO'LIQ ochiladi** (`PersonDayDialog`): xodim ismi,
  qator menyusidagi «Kunni to'liq ko'rish» va «Yuz mos kelmagan urinish»
  belgisi — «Oy bo'yicha» dagi AYNAN o'sha oynani shu kun tanlangan holda
  ochadi (vaqt, usul, joy va xarita, surat, sabab, tarix). Ilgari jadvalda
  faqat qisqa ma'lumot bor edi va to'liq ko'rish uchun boshqa tabga o'tib,
  xodimni qayta izlash kerak edi (foydalanuvchi: «to'liq imkoniyat yo'q»).
  Ikkinchi nusxa YOZILMAGAN — oy ma'lumoti olinib, o'sha komponent ochiladi.
- **«Tabel»:** tepada oy xulosasi (`monthVerdict`), keyin har xodimga
  BITTA qator: oyi so'z bilan (`personMonthNotes`) va to'rt raqam (kelgan
  kun, kechikish, kelmagan, ishlangan vaqt). Kamchiligi borlar tepada.
  Kunlar ro'yxatda YO'Q: qator bosilsa xodimning oyi ODDIY KALENDAR bo'lib
  ochiladi (`AttendanceMonthDialog`). Shakli xodim sahifasidagi «Ishlagan
  kunlari» kalendari (`WorkerActivityDaysCard`) bilan BIR XIL — ixcham
  to'ldirilgan kataklar, bugun burchakdagi nuqta bilan; kun tanlanadi,
  ostida nima bo'lgani so'z bilan chiqadi va «Tuzatish» tugmasi turadi.
- **Dam olish kunini TUZATISH mumkin, lekin faqat «keldi»** (oyna:
  `offDay` → «Keldi/Kelmadi» tanlovi o'rnida «Dam olish kuni — xodim
  kutilmagan. Kelib ishlagan bo'lsa, vaqtini kiriting»; server:
  `upsertManual` dam olish/bayram kunida `absenceKind` ni rad etadi).
  Kelganini yozish kerak — dam olish kuni ham ishlanadi va u kun tabelda
  va «faqat ishlagan kuni» maoshda ko'rinsin. «Kelmadi» esa ma'nosiz edi
  va oy hisobida soxta kelmagan kun hosil qilardi. Holatdan ALOHIDA
  `workDay` maydoni bor: dam olish kuni kelgan odamning holati «keldi»,
  lekin kun baribir dam olish kuni.
- **Dam olish kuni kalendarda CHIZIQLI fon bilan** (`OFF_CLASS`), bayram —
  ostida ko'k nuqta; ikkalasi legendada. Ilgari dam olish kuni kelajak
  kunlar bilan bir xil so'nik raqam edi va «ishlanmaydigan kunmi yoki hali
  kelmadimi?» degan savolga javob yo'q edi (foydalanuvchi ko'rsatgan).
  To'liq rang EMAS: rangli katak — hukm, dam olish esa jadval. Dam olish
  kuni ishlagan bo'lsa, oddiy «keldi» katagi chiziladi.
- **Kalendar va tarix BITTA komponent** (`AttendanceMonthCalendar`,
  `AttendanceHistoryList`): rahbarning tabel oynasi ham, xodimning «Mening
  davomatim» sahifasi ham shuni ishlatadi — farqi faqat `viewer`
  (`manager`: tuzatish va suratlar; `self`: faqat o'qish). Xodim sahifasi
  avval sanalar ro'yxati edi («judayam yomon» deb rad etilgan).
- **Tanlangan kun ikki blok:** «hozir qanday» (Keldi / Ketdi / Ishladi,
  har vaqt yonida o'z usuli va sababi) va ALOHIDA «O'zgarishlar tarixi».
  Tarix kun kartasining ichida turganda «tartibsiz» ko'ringan. Tarix —
  vaqt chizig'i: soat, nuqta (yashil — o'zi, sariq — qo'lda, qizil —
  o'chirish/rad), KIM nima qilgani bitta jumla; takror yo'q (xodim o'zi
  belgilaganda vaqt qayta yozilmaydi, o'chirishda bitta chizilgan qator).
  Qo'lda o'zgartirilgan kunda tarix darrov ochiq.
- **Kun kartasidagi vaqt qatori — tartibi bir xil** (`DayDetail` → `line`):
  yorliq | vaqt chapda va amallar («Xarita», «Surat» — bir xil neytral
  chip) O'NGDA; ostida to'liq kenglikda usul · joy, qo'lda tuzatish sababi
  va oxirida hukm belgisi (kechikdi — «Keldi» qatorida, erta ketdi —
  «Ketdi» qatorida). Avval hammasi bitta satrga tizilib, sig'maganda
  tartibsiz o'ralardi («har xil joylashtirilgan, juda xunuk»). Amallarni
  alohida ustunga qo'yma — matnni siqib, ikki qatorga bo'ladi.
- **Xodimning bugungi kartasi** (`AttendanceMyCard`): holat bitta jumla,
  yagona katta amal va uch ko'rsatkich (Keldi / Ketdi / Ishladi).
- **Rol — rangli belgi** (`PersonCell` / `roleToneClass`), ism ostidagi
  kulrang matn emas: loyihadagi boshqa ro'yxatlar bilan bir xil.
- **Sanoq boshlanmagan kun** (`trackedFrom` dan oldin) «hech kim
  kutilmaydi» EMAS: «Davomat bugun yoqildi — sanoq ertadan boshlanadi».
  Yoqilgan kundan oldinga varaqlanmaydi, o'sha kuni «kechikdi» hukmi ham
  yozilmaydi (`mark` → `counted`).
Ekranni o'zgartirganda KO'RIB tekshir (xotiradagi headless usul).

**Bildirishnomalar** (`AttendanceNotifier`, mavzu `attendance`). Ikki
auditoriya, odatdagi qoida bo'yicha:
- KUZATUVCHI (rahbar va menejer, `watch: true`, «muammo» darajasi —
  o'chirish mumkin): `attendance_late`, `attendance_early_leave`,
  `attendance_absent`. Kelmaganlar BITTA ro'yxat bilan (har kishiga alohida
  xabar shovqin bo'lardi); har xodim kuniga bir marta sanaladi
  (`attAbsent:<user>:<kun>`), keyingi tekshiruvda faqat yangilar ketadi.
- QAROR kerak (darajasiz — doim keladi): `attendance_review_pending` (joy
  shubhali), `attendance_face_rejected` (yuz mos kelmadi, soatiga bitta).
- Xodimning O'ZIGA: `attendance_reminder` (ish boshlandi, belgilamagan —
  kuniga bir marta, ish boshidan 3 soat ichida),
  `attendance_checkout_reminder` (kelgan, lekin ish tugaganidan 30 daqiqa
  o'tib ham ketishi belgilanmagan — kuniga bir marta, `checkoutReminderDue`;
  tungi smenada yo'q; matn buyruq emas: «Ishni tugatgan bo'lsangiz…» —
  odam ortiqcha ishlayotgan bo'lishi mumkin) va `attendance_changed`
  (davomati qo'lda o'zgartirildi: kim va nega).
- Eslatma va «kelmadi» VAQTDAN kelib chiqadi (`scanAbsences`, har 5
  daqiqa) — navbatdan emas, o'z `claim` kaliti bilan. «Kelmadi» xabari
  ruxsatdan 30 daqiqa keyin: odam yo'lda bo'lishi mumkin.
- Xabar yuborilmasa AMAL YIQILMAYDI (`send` xatoni yutadi) — davomat
  allaqachon yozilgan. Xodim o'zi haqidagi kuzatuvchi xabarini olmaydi.
- **Xodim — LAVOZIM + ISM** (`employeeRole` + `employee`, renderer
  `actorText` bilan; Telegram/push `actorLabelUz`). Kechikish/erta
  ketishda JADVAL ham aytiladi: «Keldi: 09:25 · Ish boshlanishi: 09:00».
- **Kelmaganlar — RO'YXAT, vergul emas** (`data.people: [{name, role}]` →
  `peopleLines`, ko'pi bilan `NOTIFICATION_PEOPLE_MAX`, qolgani «… va
  yana N kishi»). Avval ismlar vergul bilan bitta xatboshiga tizilardi
  (foydalanuvchi ko'rsatgan). `data.people` umumiy: odamlar ro'yxati
  bo'lgan yangi xabar ham shu maydonni ishlatsin. Belgilamasdan
  ishlayotgan odam ro'yxatga KIRMAYDI (`workedUnmarked`).

**Yuz MOS KELMAGAN urinish yoziladi** (`recordRejectedAttempt`, tarixda
`face_rejected`): kimdir xodimning hisobidan (telefonda) belgilashga
uringan. Faqat XAVFSIZLIK sababida
(`isSecurityReject`) — sifat xatosi («yuz topilmadi») yozilmaydi.
Hozir faqat TELEFONDA: qurilmada ism tanlash yo'q, ya'ni tanilmagan yuz
kimning nomidan urinayotgani noma'lum. Kadr
dalil bo'lib saqlanadi (bir akkauntga kuniga 5 tagacha), «Bugun» jadvalida
qizil belgi chiqadi va u o'sha kunning tarixiga olib boradi
(`?view=timesheet&user=&date=`).

**Xodim O'Z tarixini ko'radi** (`GET /attendance/me/day-history`,
«Mening davomatim»da kun bosilganda): kim, qachon, nimani o'zgartirgan va
nega. Suratlar berilmaydi — ular rahbar va menejer huquqi.

**Bayram kunlari** (`rules.holidays`, «Sozlamalar → Davomat»): sana va nom,
butun korxonaga. Bu kuni hech kim «kelmadi» deb sanalmaydi, kelgan odam
kechikkan hisoblanmaydi (`isWorkDay` bayramni ham tekshiradi). O'zbekistonning
sanasi qat'iy bayramlari bitta tugma bilan qo'shiladi (`UZ_FIXED_HOLIDAYS`,
backend va frontendda bir xil — guard solishtiradi); Ramazon va Qurbon hayiti
har yili ko'chgani uchun AVTOMATIK EMAS, qo'lda kiritiladi.

**Qurilma obuna holatiga bo'ysunadi.** `kiosk/*` ochiq (`@Public`)
marshrut, ya'ni `CompanySubscriptionGuard` uni o'tkazib yuboradi — shuning
uchun `AttendanceKioskService.context` o'zi `companyAccess.getSnapshot`
ni tekshiradi: obuna to'liq bo'lmasa (`FULL` emas) tanish va yozish 402
bilan to'xtaydi, telefondagi belgilash bilan BIR XIL qoida. Avval faqat
korxona faolligi tekshirilardi va obunasi tugagan korxona qurilmasi
yozishda davom etardi.

**Jadval ustuni — HAMMA qatorda bir xil shakl** (sozlamalardagi xodimlar
jadvali, xodim sahifasi): amaldagi vaqt va kunlar (`weekdaysText` —
«Du–Sha», uzilganda «Du, Chor, Ju»). Korxona jadvalidagilar so'nik;
shaxsiy jadvalda «shaxsiy» belgisi va faqat FARQ qilgan qism to'q
(`scheduleDiff`). «Shaxsiy jadval» filtri ham shu qoida bilan sanaydi.
Ilgari bir qatorda vaqt+kunlar, boshqasida faqat vaqt, qolganida
«Korxona jadvali» so'zi turardi (foydalanuvchi ko'rsatgan).

**Xodim sahifasida ham** (`/users/:id`): «Davomat» tabi
(`UserAttendancePanel` — rahbar va menejer; davomat yoqilganda) — xodimning
qoidalari (ish vaqti, joy tekshiruvi, yuzi) «Tahrirlash» bilan
(`AttendanceScheduleDialog`) va oyi (`AttendanceMyMonth person=` — «Oy
bo'yicha» dagi o'sha kalendar, tuzatish bilan). Ma'lumot
`GET /attendance/staff/:userId` dan: korxona sozlamalari faqat rahbarga
ochiq, menejer esa jadvalni tahrirlaydi. Profil tabida `UserFaceCard`
(faqat rahbar, `useStaffFace` oynalari). Ilgari xodim haqida savol
tug'ilganda davomat va yuzni boshqa bo'limlardan izlash kerak edi.
«Ishlagan kunlari» (Natijalar) bilan davomat kalendari BIRLASHTIRILMAYDI:
biri «qaysi kun ish haqiga sanaldi», ikkinchisi «qachon keldi-ketdi».

**Hali qilinmagan:** mobil ilova ekrani (menyu bandi mobilda chiqmaydi —
`NavFlags.attendance` uzatilmaydi), tabelni Excel'ga chiqarish, tushlik
tanaffusi (ishlangan vaqtdan ayirilmaydi), tashqi apparat (`device`).

Guardlar: `common/settings/attendance-rules.spec.ts`,
`modules/attendance/attendance-flow.spec.ts` (backend),
`modules/attendance/attendance.spec.ts` (frontend).

## Mijoz Telegram boti — buyurtma so'rovi, baho, to'lov, til

**Ikki bot — ikki auditoriya, aralashmaydi (MUHIM).** Cleanet (platforma)
boti — FAQAT XODIMLAR (`telegram-bot.service.ts`); korxona boti — FAQAT
MIJOZLAR (`telegram-customer-bot.service.ts`). Kirish nuqtasi
(`handleUpdate`) runtime bo'yicha bo'ladi. Ilgari bitta servis ikkalasini
xizmat qilardi: platforma botida `/start` avval mijozni, keyin xodimni
qidirardi, korxona botida esa «Yordam»/«Bekor qilish» chatni xodimlar
jadvalidan ham izlardi — super admin o'z korxonasining botini mijoz
sifatida sinaganda xodim deb tanilgan (foydalanuvchi topgan). Endi:
- korxona botida xodim TANILMAYDI — u yerda rahbar ham oddiy mijoz;
- platforma botida mijoz oqimi YO'Q — xodim bo'lmagan odamga «korxonangiz
  botiga yozing» (`COPY.platformNotStaff`). Platforma boti qaysi korxonaga
  yozilayotganini bilmaydi, ya'ni u yerda yangi mijoz baribir buyurtma bera
  olmasdi;
- mijozga Telegram xabari FAQAT korxona boti orqali (`TelegramChannel`):
  boti yo'q korxona mijoziga Telegram xabari bormaydi, platforma botiga
  zaxira YO'Q;
- mijoz chati KORXONA bo'yicha: indeks `(company_id, telegram_chat_id)`,
  har qidiruv `companyId` bilan. Bir odam bir necha korxonaning mijozi
  bo'lishi tabiiy — ilgari cheklov global edi va B korxona boti A korxona
  mijozini «band» deb rad etardi yoki chatga jimgina ulamasdi.
Migratsiya `1792700000000-CustomerChatPerCompany`: indeksni almashtiradi va
boti YO'Q korxona mijozlarining (platforma orqali ulangan) chatini
tozalaydi. Guard: `telegram-bot/telegram-bot-split.spec.ts`.

Mijoz matni va tugmalari BITTA faylda — `telegram-bot/telegram-customer-copy.ts`
(`CUSTOMER_COPY`, `cbtn`, `matchCustomerButton`); xodim matni `telegram-copy.ts`
da (o'zbekcha). Aralashtirilsa ruscha tanlagan mijoz yarim tarjima ko'rardi.

**Til — parametr emas, KONTEKST** (`telegram-locale.ts`): har update
`withBotLocale` ichida, matn `L('uz', 'ru')`. Tanlov `telegram_chat_prefs`
da (session'da EMAS — u har amaldan keyin tozalanadi; mijoz jadvalida ham
emas — bazada yo'q mehmon ham tanlaydi). Tanlanmagan bo'lsa Telegram tili;
platforma boti (xodim) doim o'zbekcha. Tugma IKKALA tilda taniladi — til almashganda eski
klaviatura ekranda qolishi mumkin. Mijoz BILDIRISHNOMASI ham: router
`{uz, ru}` beradi (`meta.textRu`), `TelegramChannel` chat tiliga qarab
tanlaydi; SMS o'zbekcha.

**Sozlama** — `companies.customer_bot_settings` (JSONB,
`common/settings/customer-bot.ts`): `ordering`, `rating` (default **true** —
«defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno: ikkalasi hech
bir oqimni o'zgartirmaydi, faqat yangi yozuv qo'shadi) va `hours` (null =
kiritilmagan). UI: «Sozlamalar → Mijoz boti → Botdagi imkoniyatlar».

**`/start` salomlashuvi — tuzilma QAT'IY, mazmun korxonaniki.** Ilgari
matn hamma korxonada bir xil edi va «Gilam va parda yuvish» deb
qotirilgan edi — parda yuvmaydigan korxona boti yo'q xizmatni va'da
qilardi. Endi `customer_bot_settings`: `welcome: {uz, ru}` (≤ 500 belgi,
≤ 6 qator, HTML emas — matn), `welcomePhoto` (`/uploads/...`, faqat o'z
yuklamamiz; rasm + izoh bo'lib ketadi, `file_id` keshlanadi —
`TelegramApiService.sendPhoto`), `descriptionRu` (bot tavsifining
ruscha nusxasi, `language_code: 'ru'`). Sozlanmaydi: sarlavhadagi nom,
raqam ulashish chaqirig'i, menyu tugmalari — bot ishlashi uchun kerak.
Standart qator xizmat NOMLAMAYDI («Rasmiy mijoz boti»). Mijoz tilida
matn bo'lmasa standart qator (boshqa tildagi aksiya matni ko'rsatilmaydi).
Bog'langan mijozning «Xush kelibsiz» ida ham korxona matni. UI:
«Sozlamalar → Mijoz boti → Salomlashuv xabari» (`CustomerBotWelcomeCard`,
o'ngda jonli Telegram ko'rinishi). Guard: `customer-bot-welcome.spec.ts`.

**Sozlamani saqlash mijozlarni botdan UZMAYDI (MUHIM).** Sozlamalar
formasi bitta va har «Saqlash» `telegramBotUsername` ni yuboradi. Ilgari
server username BERILGANIGA qarab `clearCustomerTelegramLinks` ni
chaqirardi — ya'ni istalgan sozlamani (muddat, javon, ish vaqti) saqlash
BARCHA mijozlarni botdan uzar, bot profili esa har safar Telegram'ga
qayta yozilardi (`setMyName` qattiq cheklangan). Endi faqat QIYMAT
o'zgarganda: `botChanged` (token yoki username), profil esa
`customerBotProfile` oldin/keyin solishtiriladi.

**Buyurtma so'rovi — ALOHIDA jadval va sahifa** (`customer_order_requests`,
«Murojaatlar» (2026-11-18 gacha «Botdan so'rovlar»), `/order-requests`, modul `modules/order-requests`).
Avval so'rov qo'ng'iroqlar navbatiga (`customer_follow_ups`) yozilardi:
operatorning o'zi rejalashtirgan qayta qo'ng'iroqlar bilan aralashib,
xizmat/manzil/vaqt bitta o'zbekcha izoh qatoriga tiqilgan va yorliq xom
kalit bo'lib chiqqan edi — foydalanuvchi rad etgan. Migratsiya
`1792670000000` eskilarini ko'chirib, navbatdan o'chiradi. Endi:
- maydonlar TUZILGAN (yuvish turi, xizmatlar `{id,name}` muzlatilgan,
  lokatsiya, manzil, qulay vaqt, izoh) va ekranda alohida, to'rt tilda;
- **«Rad etish» tugmasi YO'Q — QO'NG'IROQ NATIJASI bor** (foydalanuvchi
  bitta «Rad etish» ni rad etgan: u besh xil vaziyatni aralashtirardi va
  mijoz qorong'ida qolardi). Kartada yagona amal «Qo'ng'iroq qilish»: u
  «X hozir qo'ng'iroq qilyapti» belgisini qo'yadi (`calling_*`, 10 daqiqa,
  TO'SIQ EMAS) va natija oynasini ochadi:
  - «Kelishildi» → buyurtma formasi so'rov bilan (`customerId`, `phone`,
    `fulfillmentMode`, `requestId` URL'da); buyurtma saqlanganda
    `converted` O'ZI (`OrderRequestsService.convertForOrder`, sotuv
    qo'ng'irog'i handler'ida) va mijozga «#N buyurtma ochildi».
    **So'rov IZOHGA YOZILMAYDI** — formada tepada ma'lumotnoma
    (`OrderRequestReference`, `GET /order-requests/:id`): xizmat, vaqt,
    manzil, mijoz izohi; mijoz izohi faqat «Izohga qo'shish» bilan
    ATAYLAB o'tadi. Ilgari izoh «Botdan so'rov · … · Olib ketish:
    Qo'ng'iroqda kelishiladi» bilan to'ldirilar va haydovchi/yuvuvchi
    kartasida eskirgan gap qolardi. Manba buyurtma tafsilotida belgi
    («Botdan so'rov orqali ochilgan», `fromOrderRequest`). Guard:
    `modules/order-requests/utils/order-request-href.spec.ts`;
  - «Javob bermadi» → `attempts` + `attempt_log`, mijozga botda xabar;
    `ORDER_REQUEST_MAX_ATTEMPTS` (3) dan keyin `unreachable` + xabar;
  - «Keyinroq» → `callback_at`; vaqt kelganda belgilagan operatorga
    `order_request_callback` (cron, claim kaliti vaqt bilan);
  - «Voz kechdi» → `declined` + `decline_reason` kodi, mijozga
    xushmuomala xabar;
  - «Soxta» → `fake`, chat `ORDER_REQUEST_BLOCK_DAYS` (30) kun to'siladi
    (`blocked_until`; bot «Buyurtma berish» ni ko'rsatmaydi, server ham
    qabul qilmaydi), shu so'rov bilan yaratilgan buyurtmasiz mijoz
    O'CHIRILADI (`customer_id` → SET NULL, ism/raqam nusxasi so'rovda
    qoladi); mijozga hech narsa yozilmaydi. To'siqni rahbar oladi.
  Mijozga xabarlar `meta.textRu` bilan uning tilida.
- Ochiq ro'yxat tartibi: vaqti kelganlar (yangi + vaqti yetgan qayta
  qo'ng'iroq) eng uzoq kutgani tepada, kelajakdagi qayta qo'ng'iroq
  pastda; badge (`counts.due`) kelajakdagilarni sanamaydi;
- `new_customer` — mijoz shu so'rov bilan yaratilgan (vaqtdan taxmin EMAS);
- yangi mijoz faqat Telegram «Raqamni ulashish» (`contact.user_id ===
  from.id`) bilan yaratiladi; bir mijozda bitta ochiq so'rov (advisory
  lock bilan — «Yuborish» ikki marta bosilsa ham);
- **Ro'yxat va natija oynasi:** kartalar ro'yxati 2026-11-19 dan bitta ish
  joyiga almashgan (pastda «Murojaatlar — mijoz bilan ishlashning BITTA
  joyi»). Natija oynasi (`CallDialog`) — 4 katak (Kelishildi / Keyinroq /
  Voz kechdi / Javob bermadi, `OutcomeOptionGrid`), «Soxta» pastda kichik
  havola (kamdan-kam va qaytmas oqibatli);
- **«Qachon» — NIMANING vaqti bilan** (`orderRequests.whenLabel`): sexda
  «Olib ketish», joyida «Usta kelishi». Avval «Qachon: Operator bilan
  kelishadi» / botda «Qachon qulay?» edi va nima so'ralgani tushunarsiz
  edi. Bot savoli ham shunday (`orderAskWhen(mode)`), xodim xabari ham;
- qayta qo'ng'iroq vaqti KUN va SOAT tugmalari bilan (brauzerning xom
  datetime maydoni EMAS);
- oyna NATIJASIZ yopilsa «X qo'ng'iroq qilyapti» belgisi olinadi
  (`DELETE /order-requests/:id/calling`, faqat o'z belgisi) — aks holda
  hech kim gaplashmayotgan mijoz 10 daqiqa «band» ko'rinardi;
- konversiyada mijozga botda «#N buyurtma ochildi» xabari;
- menyu bandi `NavFlags.orderRequests === true` da — 2026-11-19 dan HAR
  korxonada (`useOrderRequestsEnabled`: branding yuklangach; operator
  qo'ng'irog'i va qayta qo'ng'iroqlar ham shu yerda) — mobil bayroq
  uzatmaydi, ekrani hali yo'q (mobilda qayta qo'ng'iroq ro'yxati YO'Q);
- xabar `bot_order_request` — operatorlar bajaruvchi, rahbar/menejer
  kuzatuvchi; operator yo'q bo'lsa rahbar bajaruvchi.
Mijoz o'z so'rovini botdagi «Buyurtmalarim» tepasida ko'radi va bekor
qiladi (`req_x:` callback).
**Bekor qilish SABABI — keyin va ixtiyoriy** (2026-11-23, rahbar bilan
kelishilgan): so'rov DARHOL bekor bo'ladi, so'ng «Nega bekor qildingiz?»
(`rcx:` callback, Kabinetda karta joyida; `CUSTOMER_CANCEL_REASONS`: narx,
vaqt, boshqa joy, hozir kerak emas, xato yubordim + «O'tkazish»;
`setCancelReason` — faqat o'ziniki, bir marta, 1 kun ichida). Majburiy savol
mijozni chatdan haydab, so'rov ochiq qolardi. Voronkada mijoz bekor qilgani
«yo'qotilgan», sababi operator sabablari bilan bitta ro'yxatda; «Xato
yubordim» (`mistake`) voronkaga UMUMAN kirmaydi.
**So'rov QAYERDA to'ldirilgani saqlanadi** (2026-11-22, rahbar: «botning
o'zi kiritdimi yoki mini app'danmi — noma'lum»): `customer_order_requests.via`
(`bot` — botdagi forma, `app` — Kabinet, `ai` — AI suhbatdan tuzilgan
qoralama, mijoz «Yuborish» ni bosgan; eskisida bo'sh — «Telegram», taxmin
yo'q) va `submitted_at` (AI suhbatidan ochilgan murojaatda `created_at` suhbat
boshi). `source` o'zgarmaydi — filtr va voronka bir xil. Kanal yozuvchisi
`BotOrderRequestInput.via` (majburiy). Ekranda: sarlavha
(`requestSourceLabel`), ro'yxat qatori, xabar («Qayerdan: …», `botVia`) va
tarixda so'rov KARTASI (`RequestCardEntry`: buyumlar, tur, qachon, manzil,
izoh — yuborilgan joyida). Xizmat qatorida BUYUM va miqdor, xizmat nomi
faqat farq qilsa (`services[].itemName` so'rovda muzlatiladi;
`requestItemText`, `requestServiceName`). Tanlangan murojaat ro'yxatda yo'q
bo'lsa — qaysi bo'limda ekani (`findOne` → `inboxView`, `NotInListBar`).

**Bitta odam — bitta karta (2026-11-20, «Cleanet mijoz oqimi» 3-bosqichi).**
- Takror karta — `CustomersService.duplicates` (`GET /customers/:id/duplicates`):
  faqat ANIQ mos kelish — raqamlardan biri (asosiy yoki ikkinchi) boshqa
  kartaning raqami, yoki ikkala kartaning murojaatida bitta Instagram akkaunt.
  Kartada sariq «Takror karta bo'lishi mumkin» (`DuplicateCards`).
- Birlashtirish — FAQAT rahbar (`POST /customers/:id/merge`, tasdiq bilan,
  ortga qaytmaydi): ikkinchi kartaning izlari `CUSTOMER_REF_TABLES` (yangi
  `customer_id` ustuni qo'shsang shu ro'yxatga yoz — int-test bazadagi
  ustunlar bilan solishtiradi) bo'yicha ko'chadi, bo'sh maydonlar (ikkinchi
  raqam, ism — ismsiz bo'lsa, manzil, nuqta, Telegram, reklama, so'ralgan
  manba) to'ldiriladi, ikkinchi karta o'chadi, qarz qayta hisoblanadi
  (`syncCustomerDebt`), iz — nazorat jurnali `note: 'merge'` (o'chgan kartaning
  nusxasi bilan). Ikki xil Telegram bog'langan bo'lsa — rad.
- «Aloqa manzillari» uchun alohida jadval ATAYLAB qilinmagan: kartadagi
  «Bog'langan» qatori (`LinkedChannels`) Telegram va murojaatlardagi Instagram
  akkauntlaridan; Instagram yuboruvchisi avvalgi murojaat orqali o'sha odamga
  tushadi (Instagram bo'limi). WhatsApp qo'shilganda qayta ko'riladi.
- Murojaatni berish — `POST /order-requests/:id/assign` (`AssignRequestMenu`):
  operator o'z yoki mas'ulsiz murojaatini, rahbar va menejer istalganini;
  oluvchi — faol operator/menejer/rahbar, unga `order_request_assigned`.
- Vaqti o'tgan «Keyinroq» — `order_request_slow` ogohlantirishiga qo'shilgan
  (`alertSlowFor`): `callback_at` dan sozlangan daqiqa o'tib, undan keyin
  `handled_at` yozilmagan; kalit har yangi vaqt uchun alohida. Sozlama
  (`lead_response_minutes`) o'chiq bo'lsa xabar yo'q.
Guard: `customers/customer-merge.int.spec.ts`,
`order-requests/operator-call-requests.int.spec.ts`.

**IP telefoniya: qo'ng'iroq kartasi va natijasi yozilmagan qo'ng'iroq**
(2026-11-20, «Cleanet mijoz oqimi» 2-bosqichi).
- Kiruvchi qo'ng'iroq bosqichi (chalinyapti → javob berildi → tugadi)
  `TelephonyService.announceIncoming` bilan korxona kanaliga (`kind: 'call'`:
  faqat id, bosqich, holat, operator — mijoz ma'lumoti EMAS, kanalda
  haydovchi ham bor). Ekran (`IncomingCallCard`, `DashboardLayout`) kim
  ko'rishini o'zi hal qiladi (`modules/telephony-call/incoming-call.ts`):
  chalinayotganda operator/menejer/rahbar, javob berilgach faqat javob
  bergan, tugaganda faqat gaplashgan xodimga «natijani yozing»; javobsiz —
  karta yo'q (murojaatga o'zi tushadi). Ma'lumot
  `GET /order-requests/call-context/:callId` dan (huquq bilan).
- Gaplashilgan, natijasi YOZILMAGAN kiruvchi qo'ng'iroq →
  `MissedCallRequestsService.sweepAnswered`: 15 daqiqadan keyin, 6 soat
  ichida, 20 soniyadan uzun suhbat; «yozilgan» = qo'ng'iroqdan keyin shu
  odamning murojaatiga natija (`handled_at` / birinchi bog'lanish) yoki
  buyurtma. Yangi murojaat `source = 'call'`, birinchi bog'lanish BO'SH
  (`inboxWaitingSql` — «Javob kutmoqda»), mas'ul — javob bergan operator,
  xabar yo'q (karta allaqachon aytgan); ochiq murojaat bo'lsa faqat
  bog'lanadi. Ekranda «Gaplashildi, natija yozilmagan». Yangi manba
  qo'shilmagan: operator yozgan `call` da birinchi bog'lanish doim bor.
- Jonli Zadarma bilan sinalmagan (lokal kalit yo'q) — karta brauzerda
  hodisa qo'lda berilib ko'rilgan.
Guard: `order-requests/missed-call-requests.int.spec.ts`,
`modules/telephony-call/incoming-call.spec.ts`.

**Javobsiz qo'ng'iroq → murojaat** (2026-11-18, lead/marketing rejasining
birinchi tez ishi; `LEAD_MARKETING_CONTEXT.md`). Ilgari Zadarma javobsiz
qo'ng'irog'i `missed` bo'lib yozilardi-yu, undan ish chiqmasdi. Endi
`MissedCallRequestsService` (har daqiqa, qoidalar `missed-call-rules.ts`):
- olinadi: kiruvchi `missed`, tugaganiga 3 daqiqadan ko'p va 2 soatdan kam
  (tarixdan tiklangan eski qo'ng'iroq bugun ish bo'lmasin); keyin shu raqam
  bilan JAVOB berilgan qo'ng'iroq bo'lsa (u qayta qildi yoki operator
  qildi) — o'tkaziladi; xodim va korxonaning o'z raqamlari ham;
- `source = 'missed_call'` so'rov; raqamda ochiq so'rov bo'lsa (botdagi
  ham) yangisi OCHILMAYDI — `missed_calls` + 1 va «Mijoz yana qo'ng'iroq qildi» (`missed_call_request_again`, faqat bajaruvchiga). Qulf botdagi
  `submit` bilan BIR (`bot-request:<korxona>:<raqam>`);
- qo'ng'iroq `telephony_calls.order_request_id` bilan ATOMAR egallanadi;
  telefoniya moduli order-requests'ni bilmaydi (navbat jadvalni o'qiydi);
- **notanish raqam ODAM sifatida SAQLANADI** (2026-11-19 qarori — pastdagi
  «Odamlar bazasi va bosqich»): ismsiz (`customers.name_unknown`, ism
  o'rnida raqam), manba `phone`, so'rov `new_customer = true` — «Soxta»
  uni o'chiradi. Cron'da tenant yo'q — odam `attach()` tranzaksiyasida,
  raqam qulfi ostida yaratiladi. `convertForOrder` eski (odamsiz)
  yozuvlar uchun RAQAM bo'yicha ham izlaydi va mijozning HAMMA ochiq
  so'rovini o'sha buyurtmaga yopadi;
- tizim ochgan so'rov mijozga ko'rinmaydi va botdan buyurtmani to'smaydi
  (`CUSTOMER_SUBMITTED_SOURCES` — `pendingRequest`, `submit`,
  `cancelByCustomer`);
- yangi natija `not_order` — ekranda «Boshqa masala» (2026-11-21 gacha
  «Buyurtma emas» — rahbar tushunmagan): yangi buyurtma haqida emas —
  mavjud buyurtma, savol, shikoyat. Busiz operator «voz kechdi»/«soxta» ni
  bosib voronkani buzardi. Mijozga xabar yo'q. Savdo hisobiga UMUMAN
  kirmaydi: «Natijalar» voronkasi, konversiya, tezlik, tahlil topilmalari
  va «Bosqichlar» ustunlari uni chiqarib tashlaydi, «Natijalar» da alohida
  qator (`otherMatters`) aytadi;
- xabar `missed_call_request` (`_new` — notanish raqam), mavzu `followup`.
Guard: `order-requests/missed-call-requests.int.spec.ts`.

**Odamlar bazasi va bosqich — HubSpot «kontakt + deal» naqshi** (2026-11-19,
rahbar bilan kelishilgan; 18-noyabrdagi «mijoz faqat buyurtmada» qarorini
ALMASHTIRADI — rahbar: «qiziqqan odamni o'zimizda olib qolishimiz kerak»).
Har qiziqqan odam `customers` da SAQLANADI va hech qachon yo'qolmaydi
(faqat «Soxta» o'chadi); har qiziqish — unga bog'langan murojaat
(`customer_order_requests`). Bosqich USTUNDA SAQLANMAYDI, buyurtmalardan
hisoblanadi (`common/utils/customer-stage.util.ts`): Qiziqqan (bekor
qilinmagan buyurtmasi yo'q) · Mijoz · Doimiy (3+ yakunlangan —
`RHYTHM_MIN_ORDERS` bilan bir chegara, guard) · Yo'qotilgan (o'z ritmida
qaytmagan — `lapsedByRhythm`, «Tahlil» bilan BITTA qoida; 1,5 yildan
ko'p jim doimiy ham). Bosqichlar kesishmaydi. «Mijozlar» sahifasida
chiplar (`GET /customers/stage-counts` — ro'yxat bilan bir filtr),
ism yonida belgi (oddiy «Mijoz» — belgisiz).
- **«Yangi mijozlar» = BIRINCHI buyurtmasi davrda** (`FIRST_ORDER_SQL`),
  bazaga yozilgan sana EMAS — hisobot (`countNewCustomers`), «Tahlil»
  (`business_day_stats`, migratsiya `1793390000000` yig'indini tozalab
  qayta hisoblatadi) va «jami mijozlar» (`hasOrderSql`) bitta qoidada.
  Yangi «mijozlar soni» yozsang shu util'dan ol. Guard:
  `common/utils/customer-stage.util.spec.ts`.
- **Ismsiz odam** (`name_unknown`): ekranda «Ismi noma'lum», buyurtma
  ISMSIZ ochilmaydi (`orders.service` → «Avval mijozning ismini
  kiriting»; formada ism maydoni — `customerNameUnknown`, server
  `nameUnknownPerson` faqat belgisi bor odamga yozadi). Ism o'zgarsa belgi
  tushadi (raqamni qayta saqlash tushirmaydi).
- **Murojaatda javob tezligi:** `first_contact_at/by_id` — birinchi
  GAPLASHILGAN payt (keyinroq, voz kechdi, buyurtma emas, buyurtma ochildi;
  javob bermagan urinish va «soxta» emas). «Keyinroq» sababi —
  `defer_reason` (`FollowUpDeferReason` kodlari).
- **Operator qo'ng'irog'i = murojaat; sotuv qo'ng'iroqlari BIRLASHTIRILGAN**
  (`OrderRequestsService.recordOperatorCall`, `handleOperatorCall` dan):
  buyurtma — ochiq murojaat «Kelishildi», yo'q bo'lsa `source = 'call'`
  qatori (outbox'dagi `convertForOrder` ikkinchi marta yozmaydi); «Keyinroq»
  — sotuv qo'ng'irog'i EMAS, ochiq murojaat (vaqt + `defer_reason`, eslatma
  murojaatdan); «Rad etdi» — murojaat `declined` (sabab kodlari bir xil).
  Odamda ochiq murojaat bo'lsa yangisi ochilmaydi — o'shanga yoziladi. AI
  «qo'ng'iroq rejalashtir» amali — `schedulePlannedCall`, manba `outreach`
  (hech kim gaplashmagan — birinchi bog'lanish yozilmaydi). «Qo'ng'iroqlar →
  Reja» menyuda YO'Q, `/follow-ups/scheduled` → `/order-requests`;
  «Murojaatlar» endi HAR korxonada (`useOrderRequestsEnabled`). Eski ochiq
  sotuv qo'ng'iroqlari migratsiya `1793400000000` bilan murojaatga ko'chadi
  (o'zi `completed` bo'lib tarixda qoladi). Sifat qo'ng'iroqlari o'z joyida.
  «Murojaatlar» natija oynasida «Keyinroq» sababi majburiy, ismsiz odamga
  ixtiyoriy ism maydoni (`adoptName` — faqat `name_unknown` odamga).
  Guard: `order-requests/operator-call-requests.int.spec.ts`.
- **Odam kartasi** — «Murojaatlar» tabi (`CustomerRequestsCard`,
  `GET /order-requests/customer/:id`; kassir ko'rmaydi), sarlavhada bosqich
  belgisi. Buyurtma formasida odamning OCHIQ murojaati bo'lsa ogohlantirish
  (`operatorCall.openRequest`) — natija uni yopadi/yangilaydi.
- **Voronka** — «Hisobotlar → Mijozlar» ichida bo'lim (`LeadFunnelSection`,
  `GET /reports/lead-funnel`, rahbar va menejer): avval xulosa jumla, keyin
  manba jadvali (keldi / gaplashildi / buyurtma / yo'qotildi / ochiq /
  birinchi javob — mediana), YANGI va QAYTGAN odam alohida (doimiy mijoz
  konversiyani yolg'on oshirardi), yo'qotish sabablari, operatorlar.
  «Soxta» sanalmaydi; `call`/`outreach` javob tezligiga kirmaydi.
  Guard: `reports/lead-funnel.int.spec.ts`.
- **«Mijozlar bilan ishlash» — menyuda BITTA guruh** (`customerWorkNavGroup`,
  2026-11-21, rahbar bilan kelishilgan chizma): Murojaatlar · Mijozlar ·
  Sifat nazorati · Reklama va Natijalar (rahbar,
  menejer) · Telefoniya (ulanganda). «Qo'ng'iroqlar» guruhi yo'q, «Reklama»
  «Hisobotlar» dan ko'chgan. **«Natijalar»** (`/customer-results`,
  `CustomerResultsPage`, `GET /reports/lead-results` → `getLeadResults`,
  voronka `leadFunnelFor` bilan BIR hisob) — rahbarning olti savoli, har
  bo'lim avval xulosa: davr (o'tgan teng davr bilan; reja — `outreach` —
  «keldi» ga kirmaydi), voronka (yangi/qaytgan), kanallar (shu murojaatlardan
  ochilgan buyurtmalar summasi), yo'qotish sabablari, javob tezligi
  (≤5 / 5–30 / 30+ daqiqa → buyurtma foizi; har guruhda < 3 bo'lsa hukm
  yo'q), operatorlar (olgan, gaplashgan, buyurtma, birinchi javob,
  o'tkazib yuborilgan qayta qo'ng'iroq — kelishilgan vaqtdan 1 soat ichida
  natija ham, chatda odam javobi ham yo'q), yangi mijozlar qaytishi va
  qaytarish ishi natijasi, bot baholari. 2026-11-22 dan (chizma «Mijozlar
  natijalari» kanvasida): tepada 4 raqam kunlik `Sparkline` bilan (murojaat,
  aylanish, murojaatdan tushum — `revenue`, birinchi javob — `daily`),
  «Hafta bo'yicha» grafigi (oxirgi 12 hafta — `weekly`, davrdan mustaqil,
  `WeeklyLeadsChart`), «Yangi mijozlar qaytyaptimi?» (`cohorts`: birinchi
  buyurtma oyi → 30/90/180 kunda ikkinchisi; vaqti to'lmagan katak `null`,
  < 5 mijozli oyda foiz emas son) va «Qaytarish ishi foyda beryaptimi?»
  (`lapsed`: qaytmagan · rejalashtirilgan · gaplashilgan · qaytdi · tushum —
  `winback` belgili murojaatlardan). QAYTARISH RO'YXATI hisobotda YO'Q
  (rahbar: «hisobotga ish tugmalari qo'yish noto'g'ri») — u «Mijozlar →
  Yo'qotilgan» da (pastda). Operator qatori bosilsa —
  `/customer-results/operators/:userId` (`LeadOperatorPage`,
  `GET /reports/lead-results/operator/:userId` → `getLeadOperatorResults`):
  raqamlar «Natijalar» jadvali bilan BIR ta'rifda (mas'ul — `owner_id`, gaplashgan/buyurtma/tushum — `first_contact_by_id`), jamoa o'rtachasi bilan,
  haftalik javob tezligi, sabablar, kech javob / o'tkazib yuborilgan qayta
  qo'ng'iroq ro'yxati (`MISSED_CALLBACK_SQL` — «Natijalar» bilan bitta). Eski «Hisobotlar
  → Mijozlar» (`/reports/customers`) shu yerga yo'naltiriladi, sahifasi
  o'chirilgan; qarz — «Moliya → Qarzdorlar». Sutkadan uzun vaqt kun bilan.
  Guard: `reports/lead-funnel.int.spec.ts` («Natijalar»).
  **AI ham shu raqamlarni biladi** (2026-11-21): tool `lead_results` (rahbar,
  menejer; matn sof — `tools/assistant-lead-results.ts`, `getLeadResults`
  dan — chat va sahifa bir raqam), zaxira kalit so'zlari `LEAD_RESULTS_QUESTION`.
  Tahlilda (`customers` sohasi) to'rt yangi topilma, qoida sof —
  `health/lead-health-rules.ts`: `lead_conversion` (natijasi yozilgan ≥ 15
  murojaatda 10+ punkt pasayish), `lead_response` (14 kunda ≥ 8 murojaat,
  birinchi javob ≥ 1 soat yoki ≥ 20 daqiqa va 1,5 baravar sekinlashgan),
  `missed_callbacks` (7 kunda ≥ 2), `loss_reason` (bitta sabab ≥ 5 va 2
  baravar). Chuqurlashtirish — `lead_results`. `customer_queues` endi faqat
  HAQIQATAN javob kutayotganlarni sanaydi (`inboxWaitingSql`), matn kanalsiz
  («N ta murojaat 2 soatdan ko'p javob kutmoqda»). Guard:
  `health/lead-health-rules.spec.ts`, `reports/lead-funnel.int.spec.ts`.
- **Qaytarish — «Mijozlar → Yo'qotilgan»** (2026-11-22, `WinbackPanel`,
  `GET /order-requests/winback` → `winbackList`): «Yo'qotilgan» chipi tanlansa
  oddiy jadval o'rniga qaytarish ro'yxati — ritm («har 3 oyda»), qancha
  kechikkan, jami, qaytarish holati (`none` · `planned`/`open` · `talked` ·
  `declined`, oxirgi 180 kundagi qaytarish murojaatidan), xulosa jumlasi va
  30 kunda qaytgani (`winbackReturned`). Chip soni ham, ro'yxat ham BITTA
  qoidadan — `lapsedForStage` (`lapsedByRhythm` + 1,5 yildan ortiq jim).
  Bir nechtasini belgilab birdan — `POST /order-requests/plan-calls`
  (`planCallsFor`, ≤ 200; rahbar/menejer mas'ulni tanlaydi, operator faqat
  o'ziga): har biriga `winback = true` reja murojaati (migratsiya
  `1793580000000`), ochig'i bo'lsa o'sha. «Natijalar» dagi qaytarish natijasi
  SHU belgidan sanaladi.
- **Qayta qo'ng'iroq eslatmasi — BITTA xabarga yig'iladi** (2026-11-22,
  `callbackReminderNotification`): bir tikda bir odamga bitta bo'lsa —
  ismi va telefoni bilan (`order_request_callback`), bir nechta bo'lsa — bitta
  `order_request_callbacks` (son, `data.people`, «Vaqti keldi» ochiladi).
  «Hozir» ga O'ZIGA rejalashtirgan odamga eslatma YO'Q (`schedulePlannedCall`
  claim kalitini darhol egallaydi). Rahbar: «6 ta mijozga 6 ta xabar —
  shovqin». Guard: `order-requests/callback-reminder.spec.ts`.
- **«Murojaatlar» — IKKI o'q: KIMNIKI va HOLAT** (2026-11-21, rahbar:
  «menda 8 ta bor, lekin qaysi bosqichda bilmayman»; chizma «Mijozlar
  natijalari» kanvasida). Sarlavha yonida doira (`INBOX_SCOPES`: Meniki ·
  Mas'ulsiz · Hammasi; operatorda standart «Meniki», rahbar/menejerda
  «Hammasi»; «Mas'ul» filtri faqat «Hammasi» da), ostida holat
  (`INBOX_VIEWS`: waiting · due · later · ai · working · closed) — ochiqlari
  KESISHMAYDI (`inboxViewWhere` ustunlik tartibida), sonlar doira ichida,
  yig'indisi doira soniga teng. AI javob berayotgan suhbat «AI gaplashyapti»
  da, AI `AI_REPLY_GRACE_MINUTES` (3) dan ko'p jim bo'lsa «Javob kutmoqda».
  Qatordagi holat so'zi ham shu qoidadan (`inboxRowState`, frontend) —
  bosqich so'zi («Ishlanmoqda») «Javob kutmoqda» tabida ko'rinmaydi. Menyu
  belgisi serverda rolga qarab (`inboxCounts.badge`): operatorga o'ziniki
  (kutmoqda + vaqti keldi) va mas'ulsiz kutayotganlar, rahbar/menejerga
  butun korxona. Eski `?view=mine|open` havolalari o'qiladi. «Menda» va
  «Jarayonda» tablari OLIB TASHLANGAN — qaytarilmasin. Guard:
  `order-requests/request-inbox.int.spec.ts` («doira va holat»),
  frontend `modules/order-requests/utils/inbox-row-state.spec.ts`.
- **Murojaat xabari KIMGA — bitta qoida** (`NotificationRecipientsService.forLead`,
  2026-11-21): mas'ul bor va faol — FAQAT unga; yo'q — operatorlarga (yangi
  murojaatda rahbar/menejer kuzatuvchi), operator yo'q — rahbar va menejerga.
  Bot so'rovi, Instagram (yangi va davom), Telegram xabari, AI o'tkazishi,
  javobsiz/takror qo'ng'iroq va qayta qo'ng'iroq eslatmasi shu bilan. Ilgari
  Instagram davomi natijani oxirgi yozganga, eslatma «Keyinroq» bosganga
  ketardi — boshqaga berilgan murojaatda xabar eski odamga borardi. Xabar
  havolasi murojaatning o'zini ochadi (`?id=`). Yangi murojaat xabari yozsang
  shu funksiyadan ol. Guard: `missed-call-requests.int.spec.ts` («forLead»).
- **Murojaatni ODAM olgach AI JIM** (`humanTookOver`, SQL `humanTookOverSql`
  — `instagramAiActiveSql` / `botAiActiveSql` ichida, int-test teng;
  2026-11-21, rahbar bilan kelishilgan). Odam olgani: birinchi bog'lanish
  (qo'ng'iroq, chatdagi javob), «Olish» / berish (`owner_at`) yoki natija
  (`handled_at`) — «AI'ga qaytarish» dan KEYIN bo'lsa. Ilgari AI faqat
  operator chatda yozsa jim bo'lardi: Instagram'dan yozgan mijoz bilan
  telefonda «keyinroq» kelishilsa, mijoz yana yozganda AI qo'ng'iroqdan
  bexabar javob berar, mas'ulga xabar bormasdi. Endi mijoz xabari mas'ulga
  (`forLead`), ekranda birinchi gap «javob kutmoqda» (`requestState` —
  «Keyinroq» faqat mijoz kutmayotganda), chatdagi odam javobi «Keyinroq»
  vaqti o'tgani ogohlantirishini (`order_request_slow`) yopadi. AI jim
  turganda mijozga «yetkazdim»: Telegram'da bot shabloni (`forwardedToOperator`,
  mas'ulga xabar ketgan va u 10 daqiqada chatda yozmagan bo'lsa; suhbatga
  YOZILMAYDI), Instagram'da YO'Q — u yerdagi har chiquvchi xabar murojaatni
  «Javob kutmoqda» dan yashirib qo'yardi.
- **Javob tezligi ogohlantirishi** — `timing_rules.lead_response_minutes`
  (standart 0 = o'chiq, 0–240; «Muddat va eslatma sozlamalari → Eslatmalar»):
  yangi `telegram`/`missed_call` murojaat shuncha daqiqa gaplashilmay tursa
  rahbar va menejerga BITTA yig'ilgan xabar `order_request_slow` (kuzatuvchi,
  «muammo»), har murojaat bir marta (`orderReqSlow:<id>`), operator ish
  vaqtidan tashqarida jim (`customerSchedule.openNow`), 2 kundan eskisi
  olinmaydi.

**Murojaatlar — mijoz bilan ishlashning BITTA joyi** (`/order-requests`,
2026-11-19, rahbar bilan kelishilgan; Kommo «Chat inbox» + Bitrix24 «leadsiz
oddiy CRM» naqshi). Avval bitta ish to'rt joyga bo'lingan edi — Murojaatlar
(bosqich tablari + issiq/iliq/sovuq), Yozishmalar (o'sha murojaatlar boshqa
ko'rinishda), AI suhbatlar, Qo'ng'iroqlar — rahbar «hamma narsa chalkashib
ketgan, issiq/iliq tushunilmaydi» deb rad etgan. QAYTARMA: yangi kanal yoki
ko'rinish shu sahifaga qo'shiladi, alohida menyu bandi bo'lib emas. Yangi
sahifa qo'shishdan oldin butun menyu bloki va korxona holatlari jadvalini
(hech narsa / bot / AI / Instagram / telefoniya) ko'rsat.
- **Har qiziqqan odam — murojaat**, kanalidan qat'i nazar: bot so'rovi
  (`telegram`), botda AI bilan suhbat (`bot_chat` — so'rov qoldirmagan bo'lsa
  ham, lekin 2026-11-22 dan FAQAT sotuv qiziqishi yoki odam kerak bo'lsa —
  `leadNeedOf`, `TelegramChatService.ensureLead`, AI javobidan keyin;
  chatda yoki mijozda ochiq murojaat bo'lsa yangisi ochilmaydi; mijoz keyin
  so'rov yuborsa O'SHA qator `telegram` ga aylanadi — `submit`), Instagram,
  javobsiz qo'ng'iroq, operator qo'ng'irog'i va reja.
- **Ko'rinishlar USTUNDA saqlanmaydi** (`order-requests/request-inbox.ts`,
  `GET /order-requests/inbox?view=&channel=&q=`, sonlar `…/inbox/counts`):
  Javob kutmoqda (`inboxWaitingSql` — kanal bo'yicha: Instagram — javobimizdan
  keyingi birinchi xabar; `bot_chat` — AI oxirgi savolga javob bera olmagan;
  bot so'rovi va javobsiz qo'ng'iroq — hali hech kim gaplashmagan; ENG UZOQ
  KUTGAN tepada), Menda, Vaqti keldi (`callback_at` yetgan), AI gaplashyapti
  (`inboxAiActiveSql`; Instagram qoidasi `aiShouldAnswer` bilan int-testda
  teng), Jarayonda (2026-11-21 gacha «Hammasi ochiq»), Yopilgan. Kanal — FILTR (`INBOX_CHANNELS`: Telegram,
  Instagram, Qo'ng'iroq), chip faqat murojaati bor kanalda. Javob muddati —
  `lead_response_minutes` (oshgani qizil, yarmi sariq; 0 — rangsiz). Menyu
  belgisi — javob kutmoqda + vaqti keldi.
- **O'rtada kanalga qarab:** Instagram — yozishma (`InstagramChatPanel fill`:
  javob, ichki izoh, «/» tez javoblar, AI rejimi); boshqasi — tarix
  (`RequestTimelinePanel`: ochilgan payt, botdagi AI suhbati — faqat o'qish,
  `GET :id/bot-chat`; javobsiz qo'ng'iroqlar, urinishlar, ichki izohlar).
  Telegram'dagi mijozga Cleanet'dan javob YO'Q (botdagi oddiy xabarlar
  saqlanmaydi) — ekran buni aytadi, asosiy amal «Qo'ng'iroq qilish» (`tel:`,
  IP telefoniyasiz ham). Ichki izoh — `order_request_notes` (mijozga ham,
  AI'ga ham berilmaydi); tez javoblar — `companies.quick_replies`.
- **O'ngda murojaat:** holat, mas'ul («Olish» / «Bo'shatish»), «Shu
  odammi?», faktlar, «Natijani yozish» (`CallDialog`, `request-parts.tsx`).
- **Holat** (`lead-pipeline.ts`, `leadStage` = SQL `leadStageSql`): Yangi →
  AI gaplashyapti (`bot_chat` yoki Instagram AI yozgan) → Ishlanmoqda
  (`owner_id` yoki `first_contact_at`) → Keyinroq → Yopilgan. Nom KANALGA
  bog'lanmaydi («Qo'ng'iroqqa tayyor» olib tashlangan). Issiq/iliq/sovuq
  toifasi OLIB TASHLANGAN (ustun ham, migratsiya `1793500000000`): hech qanday
  amalni o'zgartirmasdi. Mas'ul — navbatdan «Olish» (birinchisi yutadi),
  qo'ng'iroq/natija/Instagram javobi mas'ulsizni o'zi oladi. Yakuniy natija
  faqat ODAMDAN; avtomatik — buyurtma ochilsa va 3 kun harakatsiz
  (`autoCloseStale`, `unreachable`). AI topgan raqam boshqa mijozga mos kelsa
  `customer_match_check` → «Shu odammi?».
- **Qo'ng'iroqlar menyusi** — faqat «Sifat qo'ng'iroqlari», «Baholash
  natijalari» va «Telefoniya» (FAQAT ulanganda, `NavFlags.telephony`; Kommo:
  telefon belgisi faqat integratsiya bilan). Qo'ng'iroqlar jurnali mijoz
  kartasida; `/follow-ups/logs` menyuda yo'q. `/conversations` →
  `/order-requests?channel=instagram`.
**Telegram yozishma, eslatma, taqsimlash, birlashtirish (2026-11-20):**
- Telegram'dagi mijozga Cleanet'dan JAVOB: `telegram_chat_messages` (mijoz, AI,
  operator xabarlari; `TelegramChatService`, `GET|POST /order-requests/:id/telegram`,
  `…/telegram/ai`). Operator yozsa AI shu chatda jim (`botAiActiveSql`), «AI'ga
  qaytarish» bilan qaytadi; AI o'chiq korxonada mijozga «operatorga yetkazdim» va
  operatorga `telegram_message` (10 daqiqada bitta). Matn oddiy (HTML emas), ≤ 3500.
- Murojaatga ESLATMA — `assistant_reminders.request_id` (mavjud cron yuboradi,
  bosilsa murojaat ochiladi); qayta qo'ng'iroq vaqti EMAS (u «Keyinroq»).
- Avtomatik TAQSIMLASH — `companies.lead_auto_assign` (standart o'chiq, «Ish qoidalari
  → Kim nima qiladi → Murojaatlarni kim oladi»), `autoAssignTick` har daqiqa: javob
  kutayotgan / vaqti kelgan, mas'ulsiz, AI gaplashmayotgan murojaat oxirgi 20 daqiqada
  tizimda bo'lgan (`last_seen_at`), ochiq murojaati eng kam operatorga; atomar
  (`owner_id IS NULL`), xabar `order_request_assigned`. Ishda hech kim bo'lmasa navbatda qoladi.
- BITTA ODAM — BITTA MUROJAAT: yangi Telegram/Instagram xabari odamning (mijoz
  ma'lum bo'lsa) ochiq murojaatiga qo'shiladi. Raqam keyin bog'lanib ikkitasi qolsa —
  `GET :id/duplicates`, `POST :id/merge` (bitta odam, ikkalasi ochiq; ikki xil chat
  yoki IG akkaunt — rad): yozishma, izoh, eslatma, qo'ng'iroqlar ko'chadi, bo'sh
  maydonlar to'ldiriladi, ikkinchisi `merged` (`merged_into_id`) — ro'yxatlarda va
  voronkada YO'Q. Murojaatda ikkala kanal bo'lsa o'rtada Instagram/Telegram tablari.
**O'ng ustun — «qayerda turibdi, kim bu, nima xohlaydi»** (2026-11-20, rahbar
production ekranini ko'rib «hech narsaga javob olib bo'lmaydi» degan): tepada
BITTA jumla (`modules/order-requests/utils/request-state.ts` → `requestState`:
qayta qo'ng'iroq vaqti o'tdi / keyin, mijoz N dan beri javob kutmoqda — AI
to'xtagan yoki operatorga o'tkazgan, AI gaplashyapti, gaplashildi — natija
yozilmagan; rang faqat kechikishda), ostida mas'ul va asosiy tugma; «Kim bu»
(`RequestWhoFacts`: bosqich, oxirgi buyurtma, qarz va muddati, qayerdan bildi
— so'ralmagani «So'ralmagan», baho, aloqa) — ma'lumot faqat bitta murojaat
javobida (`GET /order-requests/:id` → `profile`), ro'yxatda emas; «Nima
xohlaydi». **AI holati rost:** AI chegara/xato bilan to'xtagan yoki mijoz
xabari 3 daqiqadan ko'p javobsiz bo'lsa sarlavha «AI javob bermayapti»
(`aiIssue`: `limit`/`failed` murojaatdagi belgidan — chegara jurnalga
yozilmaydi; `unanswered`). Operator yozgan qo'ng'iroq murojaati yozgan
odamniki (`ownerId`). Mijoz oxirgi xabarida kunni ANIQ aytsa («yaxshisi
ertaga») AI qoralamasi yozilgan kunni almashtiradi (`dayNamedIn`; «hozir» —
kun emas). AI «kelishdik / договорились» deb yozsa — yolg'on da'vo
(`DONE_CLAIM_RE`).
**Joylashuv — navbatlar tepada, holat BITTA joyda** (2026-11-20, rahbar
«UI UX joylashuv, boshqarish to'g'ri yechim berilmagan» degan; eskiz
claude.ai/artifact/KoRz33nFzrtMcP1G8TF6Tj): ko'rinishlar sahifa tepasidagi
segment tablarda sonlari bilan (ochiladigan ro'yxat EMAS — «Menda (2)»
ko'rinmasdi), kanal — yonidagi tanlov. Ro'yxat qatorida chip YO'Q: kutish
(rang faqat muddat o'tsa), bitta holat so'zi, mas'ul. Instagram suhbat holati
FAQAT yozishma ustidagi qatorda (`ChatStateBanner`: yozib bo'lmaydi →
qo'ng'iroq; AI javob bermayapti; AI / operator) — ostidagi va yozish
maydonidagi takror ogohlantirishlar olib tashlangan, yozib bo'lmasa maydon
o'zi «Ichki izoh» da ochiladi, sarlavhadagi qo'ng'iroq yashiriladi. Mas'ul —
o'ng ustunda bitta menyu (`RequestOwnerMenu`: bo'shatish, boshqaga berish),
eslatma uning ostida, «Mijoz kartasi» ustun sarlavhasida. Rahbar va menejerga
«Ro'yxat | Jamoa» (`?mode=team`, `InboxTeamView`, `GET /order-requests/inbox/team`):
avval xulosa jumla, keyin har mas'ul qatori — ochiq, javob kutmoqda
(`inboxWaitingSql` — ro'yxat bilan BIR qoida, int-testda teng), eng uzoq
kutgani, vaqti o'tgan qayta qo'ng'iroq; murojaati yo'q xodim ham (nol).
«Ko'rish» — ro'yxat mas'ul filtri bilan (`?owner=<id>|none`). Ro'yxatda
«Belgilash» — bir nechtasini birdan berish (`BulkAssignBar`, har biri oddiy
`assign` yo'lidan).
**Tez javoblar** (2026-11-20, rahbar «mukammal emas» degan): ikkala
yozishmada (Instagram va Telegram) BITTA joyda — `ChatComposer` `quick`
(chiplar: ko'p ishlatilgani birinchi, shu brauzer bo'yicha; «/» — qidiruv
ikkalasida, Enter tanlaydi, yubormaydi). Matndagi `{ism}`, `{korxona}`,
`{telefon}`, `{ish vaqti}` bosilganda to'ladi (`utils/quick-replies.ts` →
`fillQuickReply`; ism noma'lum — vergul bilan tushadi; kiritilmagan qiymat
matnda qoladi), ma'lumot `GET /instagram/quick-replies/vars` (telefon —
`customer_phone`, Cleanet bilan aloqa `phone` EMAS; ish vaqti bot
sozlamasidan, ikki tilda). Ixtiyoriy `textRu` — mijoz ruscha yozgan bo'lsa
(`customerLang`). Bo'sh ro'yxatda 6 ta namuna (`QUICK_REPLY_SAMPLES`; narx va
muddat yozilmaydi — guard), yozish maydonida «Tez javob qilib saqlash»
(rahbar, menejer). Tahrir tugmasi Instagram YOKI bot bo'lsa.
Guard: `order-requests/request-inbox.int.spec.ts` (ko'rinishlar, kanallar,
bot AI suhbati → murojaat → so'rov), `order-requests/lead-pipeline.int.spec.ts`.

**«Qo'ng'iroq keldi» — bitta odam, bitta murojaat, bitta ish joyi** (2026-11-21,
rahbar bilan kelishilgan; chizma claude.ai/artifact/8vTKRCo1SybtwCaw6uHJ9R).
Mijozlar ko'pincha Instagram/Telegram'da ko'rib TELEFON qiladi. Ilgari kiruvchi
qo'ng'iroq ikki ekranga tushardi: ochiq murojaati bor odam — «Murojaatlar»ga,
yo'q odam — «Mijoz bilan aloqa» formasiga; Instagram'da raqamsiz yozgan odam
qo'ng'iroq qilsa yangi odam ochilib, Instagram murojaati «javob kutmoqda» bo'lib
qolardi. Endi «Murojaatlar» sarlavhasidagi «Qo'ng'iroq keldi» (`CallStartDialog`,
`GET /order-requests/phone-lookup`, `POST /order-requests/call-start`):
raqam bazada va ochiq murojaati bor — o'sha; bor, murojaati yo'q — shu odamga
`source = 'call'` murojaat (operator mas'ul); yo'q — bugun va kecha (Toshkent; oxirgi
XABARI bo'yicha, xabar bo'lmasa ochilgani) RAQAMSIZ yozgan ochiq Instagram/Telegram
murojaatlari taklif qilinadi
(«Shu odammi?», ≤ 8), «Shu odam» — raqam o'sha murojaatga (`attachPhoneFor`;
server murojaat odamsiz va raqamsiz ekanini, raqam boshqa odamniki emasligini tekshiradi), aks holda ismsiz odam + murojaat. Har holda
tarixga `attemptLog` `call_in` («Qo'ng'iroq keldi · X»; Instagram yozishmasida
ham), «qo'ng'iroq qilyapti» belgisi va birinchi bog'lanish (`first_contact_at`).
Birinchi bog'lanishni natijagacha qoldirish sinab ko'rilgan va QAYTARILGAN:
murojaat «Javob kutmoqda» ga tushib, telefonda turgan operatorga «Mijoz 15
daqiqadan beri javob kutmoqda» deb chiqardi (rahbar ko'rsatgan). Natija
bu yerda yozilmaydi — ish joyidagi «Natijani yozish». Qulf botdagi `submit` bilan
BIR (`bot-request:<korxona>:<raqam>`). Kiruvchi qo'ng'iroq kartasi
(`incomingCallActionHref`) → `/order-requests?call=<raqam>&auto=1`: tanlash
kerak bo'lmasa oyna o'zi davom etadi. «Mijoz bilan aloqa» MENYUDAN olingan
(sahifa `/orders/new` qoladi — «Buyurtmalar»dagi «Yangi buyurtma», do'konga
kelgan mijoz). Murojaat BOSQICHI endi ko'rinadi: ish joyi tepasida
`LeadStageSteps` (Yangi › Ishlanmoqda › Keyinroq › Buyurtma ochildi /
Buyurtmasiz yopildi, qoida sof — `utils/lead-steps.ts`), ro'yxat qatorida
bosqich so'zi; rahbar va menejerga «Ro'yxat | Bosqichlar | Jamoa» →
`InboxBoardView` (`GET /order-requests/board?days=7`: ochiq — `leadStage`
bo'yicha, yopilgan — natija bo'yicha; ustunda ≤ 30 karta, sudrash ATAYLAB yo'q —
bosqich natija yozilganda o'zi o'tadi). Natija oynasida oldindan hech narsa
tanlanmaydi, sarlavha kanalga qarab («Qo'ng'iroq natijasi» / «Murojaat
natijasi»). Hisobotdagi eski «Sotuvga aylanish» kartasi (qo'ng'iroq jurnalidan)
olib tashlangan — foiz faqat voronkada. WhatsApp formada tanlanmaydi
(`PICKABLE_CONTACT_CHANNELS`). Guardlar: `order-requests/operator-call-requests.int.spec.ts`
(«Qo'ng'iroq keldi»), frontend `modules/order-requests/utils/lead-steps.spec.ts`.

**Kanal va manba AJRATILGAN, «Mijoz bilan aloqa» (2026-11-20, rahbar bilan
kelishilgan; loyiha — «Cleanet mijoz oqimi» sahifasi).** KANAL — odam bu safar
QANDAY bog'landi (`CONTACT_CHANNELS`: qo'ng'iroq, do'konga keldi, Telegram,
Instagram, WhatsApp, boshqa), murojaatda; operator yozganida
`customer_order_requests.channel` (faqat YANGI murojaatga — ochiq botdagi
murojaatning kanali o'zgarmaydi), tizim ochganda `source` dan. MANBA — «bizni
qayerdan bildi», faqat odamda, faqat yangi odamda so'raladi, standartsiz
(ilgari formada «Instagram» o'zi turardi va marketingni buzardi), «Bilmayman»
(`CustomerSource.UNKNOWN`) bor; so'ralgan payt `customers.source_asked_at` —
hisobotda manbasi so'ralmagan mijozlar «ishonchsiz» deb aytiladi. Voronka
qatori — `requestChannelSql`. Reklama hisobotidagi buyurtma va tushum ODAM
bo'yicha (`customers.campaign_id` + birinchi buyurtma davrda, tushum 90 kun —
`CAMPAIGN_REVENUE_DAYS`), murojaat zanjiri bo'yicha EMAS. Migratsiya
`1793550000000`.
- «Yangi buyurtma» menyu bandi → **«Mijoz bilan aloqa»** (`nav.customerContact`,
  sarlavha ham shu; buyurtmalar ro'yxatidagi «Yangi buyurtma» tugmasi qoladi).
  Tartib: telefon → (yangi odamda) ism va «Qayerdan bildi» → «Qanday
  bog'landi» → natija → faqat o'sha natija savollari; manzil va xarita faqat
  «Buyurtma» da. Ochiq murojaat telefondan keyin darhol, havola bilan.
  2026-11-21 dan menyuda YO'Q — kiruvchi qo'ng'iroq «Murojaatlar» → «Qo'ng'iroq
  keldi»; forma «Buyurtmalar» dagi «Yangi buyurtma» tugmasidan ochiladi.
- Murojaatdagi «Kelishildi» — forma YON PANELDA (`OrderFormSheet`,
  `CreateOrderPage embedded`), natija va kanal qayta so'ralmaydi, saqlangach
  keyingi murojaat ochiladi. Ilgari boshqa sahifaga chiqib, natijani yana
  ko'rsatib, buyurtma sahifasiga o'tardi.
- Yozish maydoni BITTA (`ChatComposer`): tepada «Mijozga yozish» / «Ichki
  izoh» tablari doim; yozib bo'lmasa tab ichida sabab va «Qo'ng'iroq qilish».
  AI paneli faqat bot javob bera olsa. O'ng ustun tepasida «Keyingi qadam»
  (bitta tugma: «Olish» yoki «Natijani yozish»), «Qachon» aniq sana bilan.
- Mijoz kartasi tepasida ochiq murojaat qatori (`OpenRequestLine`).
- Hali YO'Q: operator formasida «Buyurtma emas» natijasi (murojaat oynasida
  bor), «Segment» standarti (bazada standart `narx` qoladi), IP telefoniya
  kartasi, odam kartalarini birlashtirish — keyingi bosqichlar.
Guard: `modules/follow-ups/contact-channels.spec.ts`,
`marketing/marketing.int.spec.ts`, `reports/lead-funnel.int.spec.ts`,
`order-requests/operator-call-requests.int.spec.ts`.

**Reklama kuzatuvi — «mijoz qaysi reklamadan keldi?»** (2026-11-19, rahbar
bilan kelishilgan; `modules/marketing`, sahifa «Hisobotlar → Reklama»
`/reports/marketing`, ko'rish — rahbar va menejer, yozish — faqat rahbar).
Reklama (`marketing_campaigns`) — nom, kanal (Instagram / Telegram /
Facebook / flayer / boshqa), bot havolasi belgisi va ixtiyoriy reklama
raqami. Ikki yo'l, ikkalasi Meta tekshiruvisiz:
- **Bot havolasi** `t.me/<bot>?start=c_<code>` (QR bilan; Instagram
  reklamaning «Saytga o'tish» manzili, flayer). `/start c_…` — kirish
  `marketing_visits` ga (chat × reklama bir marta, `last_at`), keyingi
  murojaat (30 kun, `CAMPAIGN_ATTRIBUTION_DAYS`) — chatning OXIRGI bosgan
  reklamasiga (`customer_order_requests.campaign_id`).
- **Reklama raqami** — Zadarma `callee_number` shu raqam bo'lsa: javobsiz
  qo'ng'iroq murojaati va operator yozgan qo'ng'iroq (odam 3 soat ichida
  shu raqamga qo'ng'iroq qilgan bo'lsa — `campaignForRecentCall`).
  Bir raqam ikki faol reklamada bo'lmaydi.
Odamni BIRINCHI olib kelgan reklama — `customers.campaign_id` (o'zgarmaydi),
yangi odamda manba ham reklama kanalidan («Qayerdan bildi» = reklama
nomi). Bog'lash funksiyalari ODDIY funksiyalar (`marketing-attribution.ts`)
— bot va order-requests modul aylanasisiz chaqiradi. Sarf
(`marketing_spends`) — rahbar Meta'dan qo'lda kiritadi, kassaga YOZILMAYDI.
Sahifa: avval xulosa (murojaat, yangi mijoz, tushum, bitta yangi mijoz
narxi), reklamasiz qator bilan; jadval: bosganlar, murojaat, yangi mijoz,
tushum (90 kun), sarf, 1 yangi mijoz narxi — 2026-11-20 dan ODAM bo'yicha
(yuqoridagi «Kanal va manba» bandi); «⋯» — havola va QR, sarf, tahrir, tugatish.
Instagram Direct'ga to'g'ridan-to'g'ri yozganlar aniqlanmaydi — Meta ulanishi
(3-bosqich). Migratsiya `1793410000000`. Guard:
`marketing/marketing.int.spec.ts`, `missed-call-requests.int.spec.ts`.

**Instagram reklamasidan kelgan Direct** (2026-11-20, «Cleanet mijoz oqimi»
4-bosqichi). «Xabar yozish» (Click to Direct) reklamasidan kelgan birinchi
xabarda Meta `message.referral` (`ad_id`, ixtiyoriy `ref`) yuboradi —
`messages` obunasining o'zida, qo'shimcha maydon kerak emas.
`parseInstagramMessages` → `adId`/`adRef`, murojaatda
`customer_order_requests.ad_id`; reklama `campaignForAd`: ID reklamaning
`marketing_campaigns.meta_ad_ids` ida yoki `ref` = reklama belgisi
(`c_<code>` / `<code>`). Tanilmasa TAXMIN YO'Q — «Reklama» sahifasida
`UnlinkedAdsCard`, rahbar bir marta bog'laydi (`POST
/marketing/campaigns/:id/ads`): avvalgi murojaatlar va ular olib kelgan YANGI
odamlar ham shu reklamaga. Odamga reklama faqat buyurtmasi yo'q bo'lsa
yoziladi (eski mijoz «reklama olib keldi» bo'lib chiqmasin). Migratsiya
`1793560000000`. Guard: `meta/instagram-inbox.int.spec.ts` («referral»).
Instagram TARGET TAHLILI (sarf va ko'rsatkichlarni Meta'dan avtomatik
olish) KEYINGA qoldirilgan (2026-11-20): rahbar o'zi reklama bermaydi —
sinov hisobi yo'q, mijoz korxonalar hisoblari uchun `ads_read` Full Access,
App Review va biznes tekshiruvi kerak. Sarf hozircha qo'lda kiritiladi.
WhatsApp HOZIRCHA KERAK EMAS (rahbar qarori, 2026-11-20) — qilinmasin;
kerak bo'lsa: boshqa korxonalar raqami uchun Meta Tech Provider maqomi va
WhatsApp ruxsatlari kerak. Korxona saytidagi forma — qayerda turishi
belgilanmagan.

**Buyurtmada mijoz manbasi** — `orders.customer_source`: ochilgan PAYTDAGI
`customers.source` nusxasi (mijoz kartasida manba keyin tahrirlanadi).
Yangi buyurtma yaratuvchi yo'l yozsang uni ham to'ldir (split — ota
buyurtmadan). Eski buyurtmalar migratsiyada mijozning hozirgi manbasi bilan.
Hisobotda hali ishlatilmaydi — 1-bosqich (kanal lug'ati) uchun tarix.

**Bot JAVOBLARI — emojisiz sarlavha** (2026-11-14, foydalanuvchi «bachkana»
degan): menyu bo'limlari, oqim qadamlari, xatolar `head()` bilan — faqat
qalin, emoji YO'Q (ilgari har xabarda o'z emojisi: 👋 📦 🔍 📱 ⏳ 🧾 …).
Emoji faqat menyu tugmalarida (`cbtn`) va «Yordam» dagi tugmalar
ro'yxatida. Salomlashuv — ism bilan («Assalomu alaykum, Ali Valiyev!»,
«Siz X mijozisiz» emas). Tutuq belgisi bitta — `esc` → `typeset`
(korxona/AI/baza matnidagi `'` → `‘`). «Ishlarimiz» menyuda emas,
«Narxlar» ostida. «So'rovingiz yuborildi» («qabul qilindi» — rost emas).
AI ishlamasa «Hozir javob bera olmadim» (`aiUnavailable`), «Tushunmadim»
faqat AI o'chiq korxonada.
**Buyurtma oqimi — BITTA panel** (`OrderDraft.panelId`, `showPanel`):
tugmali qadam (tur, xizmatlar, vaqt, xarita tanlovi) o'sha xabarni JOYIDA
tahrirlaydi; mijoz yozgan/joy yuborgan qadamda va pastki klaviatura kerak
bo'lganda (joylashuv tugmasi faqat u yerda ishlaydi — raqam, ism,
joylashuv, izoh) eski panel O'CHIRILIB pastda yangisi chiqadi. Yuborish,
«Bekor qilish» (inline ham, pastki ham — `dropFlowPanel`) panelni olib
tashlaydi. Ilgari har qadam yangi xabar edi (chatda 7–8 ta). Yangi qadam
yozsang `sendMessage` emas, `showPanel`. Guard: `order-flow-panel.spec.ts`. Guard: `telegram-customer-copy.spec.ts`
(«vazmin ko'rinish»). Quyidagi qoida endi STATUS BILDIRISHNOMALARIGA:

**Mijoz xabarlari dizayni — sarlavhada BITTA emoji, faktlar KARTADA.**
Ilgari har qatorda emoji va qalin yorliq turardi («📱 Telefon: …,
📍 Manzil: …»), salomlashuv menyu tugmalarini matnda takrorlar, har
xabar oxiriga to'liq «Aloqa» bloki qo'shilardi — foydalanuvchi «chiroyli
emas» degan. Endi (`telegram-copy.ts` → `fact`, `card`, `foldCard`):
- emoji faqat sarlavhada; fakt — «Yorliq: <b>qiymat</b>» (ko'z qiymatga);
- bir-biriga tegishli faktlar `card` ichida (Telegram blockquote —
  rangli chiziqli karta); `iconLine` / `iconBullet` / `sectionPad` mijoz
  matnida ISHLATILMAYDI (guard);
- buyum qatori IKKI qator: nom — <b>summa</b>, ostida kursivda isboti
  (o'lcham × narx; o'lchanmagan bo'lsa «×» emas «·»);
- ochiq buyurtma qoldig'i «To'lanadi», «Qarz» faqat yopilganda
  («Hisobim» qoidasi bilan bir xil);
- menyu tugmalari matnda faqat «Yordam» da, «Aloqa» — faqat o'z tugmasida.
**Rangli tugma** (Bot API `style`) — ekranda BITTA asosiy harakat yashil
(`success`: «Buyurtma berish», «Yuborish», Click'da to'lash), bekor
qilish qizil (`danger`); qolgani odatiy. `TelegramApiService.inlineKeyboard`
`style` ni o'tkazadi (ilgari ortiqcha maydonlarni tashlab yuborardi).
`icon_custom_emoji_id` ATAYLAB ishlatilmaydi — bot egasida Premium bo'lishi
shart. Xabarni o'zgartirganda KO'RIB tekshir (Telegram ko'rinishidagi
preview sahifa + headless skrinshot). Guard: `telegram-customer-copy.spec.ts`.

**Tugmalar QISQA, qatorda ko'pi bilan 2 ta** (`MAX_BUTTONS_PER_ROW`):
telefonda qatordagi tugmalar enini teng bo'lishadi va uzun yozuv kesilardi
(productionda 3 tugmali qator sig'magan). Til tugmasi menyuda emas —
«Yordam» xabari ostida va `/til` da. Eski yozuvlar `aliases` da: mijoz
telefonida eski klaviatura qolgan bo'lishi mumkin. Guard:
`telegram-customer-copy.spec.ts`.

**Migratsiya faylidan FAQAT migratsiya klassi eksport qilinadi.** TypeORM
glob'dagi fayldan har eksport qilingan funksiyani migratsiya deb `new`
qiladi — yordamchi funksiya eksporti production deployni yiqitgan
(`migration-exports.spec.ts`). Yordamchi raqamsiz nomli faylga.

**Buyruqlar menyusi BITTA manba** — `CUSTOMER_BOT_COMMANDS` (uz + ru);
korxona botiga `companies.service` (saqlashda) va server ishga tushganda
`CustomerBotHealer` yozadi. Ilgari ro'yxat ikki joyda qotirilgan
edi va yangi buyruqlar korxona botining menyusiga yetmagan.

**Deploy'dan keyin bot O'ZI tuzaladi** (`CustomerBotHealer` →
`CompaniesService.healCustomerBots`, FAQAT `NODE_ENV=production`): webhook
manzili kutilganidan farq qilsa qayta ulanadi, buyruqlar yoziladi, tavsif /
qisqa tavsif / nom esa faqat FARQ bo'lsa (`setMyName` Telegramda qattiq
cheklangan; profil rasmi faqat saqlashda). Profil matni BITTA joyda —
`customerBotProfile` (saqlash ham, tekshiruv ham). Ilgari bularning
hammasi faqat «Botni saqlash» da yozilardi.

**Lokal muhit ishlayotgan serverning botini O'G'IRLAMAYDI.** Bitta tokenda
webhook BITTA. Lokal bazada production tokeni bo'lgan: lokalda «Saqlash»
webhook'ni ngrok'ga ko'chirgan va serverdagi bot «eski holatda» qolib,
faqat serverda qayta saqlash tuzatgan (foydalanuvchi topgan). Endi
production bo'lmagan muhitda `webhookOwnedElsewhere` bot boshqa (vaqtinchalik
bo'lmagan — `DEV_WEBHOOK_HOST`) serverga ulangan bo'lsa webhook'ni
ko'chirmaydi va «test bot oching» deydi; healer ham lokalda ishlamaydi.
Guard: `companies/customer-bot-healer.spec.ts`.

**Baho** — `orders.customer_rating` (+ izoh), bir marta (`IsNull` sharti
bilan update). Hodisa `CUSTOMER_RATED` jurnalga; ≤ `LOW_RATING_MAX` (3) da
izoh so'raladi va hodisa IZOHDAN keyin yoziladi (rahbar sababsiz xabar va
alohida izohni o'zi bog'lamasin) → router `customer_rating_low` (rahbar +
menejer, darajasiz). Yulduzlar buyurtma yopilganda mijoz xabari ostida
(`meta.replyMarkup`, `ratingKeyboard`).

**Baho va sifat qo'ng'irog'i — BITTA ish (MUHIM).** Ilgari baho faqat
bazaga yozilib, hech qayerda ko'rinmasdi, sifat qo'ng'irog'i esa undan
bexabar edi: 5 ⭐ qo'ygan mijozga ertasi kuni yana qo'ng'iroq qilinardi,
1 ⭐ va izoh qoldirganiga operator muammoni bilmay qo'ng'iroq qilardi.
- `CUSTOMER_RATED` sifat qo'ng'irog'i iste'molchisini ham uyg'otadi
  (`QUALITY_FOLLOW_UP_TRIGGERS`, `QualityFollowUpHandler.applyBotRating`):
  4–5 ⭐ — qo'ng'iroq «Rozi» bo'lib O'ZI yopiladi (`operator_id` bo'sh =
  botda baholangan; hisobot shu bilan sanaydi); 1–3 ⭐ — qo'ng'iroq qoladi
  va darhol navbatga chiqadi (`scheduled_at` = hozir). Qo'ng'iroq bahodan
  KEYIN yaratilsa ham shu qoida (`fitToBotRating`).
- Ko'rinadi: buyurtma tafsilotida (mijoz kartasi, web va mobil), mijoz
  sahifasida (o'rtacha, soni, oxirgi 5 tasi izohi bilan —
  `customers.findOne` → `ratings`), sifat qo'ng'irog'i kartasida va
  tarixida («Botda baholadi»). Yulduzlar — `RatingStars`.
- Izoh HAMMA bahoda: 1–3 da so'raladi, 4–5 da «Rahmat» ostida ixtiyoriy
  «✍️ Izoh qoldirish» (`rcm:`). Yuqori bahoning izohi jurnalga ikkinchi
  «baholadi» yozuvini qo'shmaydi.
Guard: `follow-ups/quality-bot-rating.spec.ts`.
**«Sifat nazorati» — bitta sahifa, uch bo'lim; shikoyat — ISH** (2026-11-22,
rahbar bilan kelishilgan; kodni tekshirib topilgan kamchiliklar: shikoyatda
mas'ul ham holat ham yo'q edi, bitta shikoyat ikki xabar berardi, izohsiz
past baho jim qolardi, raqamlar davrga qaramasdi va 4 ⭐ «rozi» edi). Menyuda
bitta «Sifat nazorati» (`/follow-ups/quality`), ichida `QualityTabs`:
Qo'ng'iroq navbati · Shikoyatlar (`/follow-ups/complaints`, `ComplaintsPanel`)
· Natijalar (`/follow-ups/quality-results`, `QualityResultsPanel`).
- **Shikoyat** — `quality_complaints` (`QualityComplaint`, migratsiya
  `1793590000000` — oxirgi 30 kundagilarini asl vaqti bilan ko'chiradi),
  `QualityComplaintsService`, `/quality-complaints/*`. Bitta buyurtmaga bitta
  ochiq (qisman unikal indeks). Ikki manba IDEMPOTENT: `openFromBot`
  (`CUSTOMER_RATED` hodisasidan, `QualityFollowUpHandler`) va `openFromCall`
  (sifat qo'ng'irog'ida «norozi»); ikkinchi manba shu shikoyatga qo'shiladi.
  Xabar: botdan — router'ning `customer_rating_low` i (havolasi shikoyatga),
  qo'ng'iroqdan YANGI ochilsa — `quality_complaint` faqat rahbar va menejerga
  (`supervisors`; ilgari hamma operatorga ketardi). 24 soat yechimsiz —
  bitta yig'ilgan `quality_complaint_overdue` (`remindStale`).
- Izohsiz 1–3 ⭐ — 30 daqiqadan keyin hodisa izohsiz yoziladi
  (`CustomerRatingService.finalizeSilentLowRatings`); kech kelgan izoh
  ikkinchi «baholadi» yozmaydi (`isLogged`).
- Mas'ul (rahbar/menejer belgilaydi) va YECHIM: `rewash` · `discount` (pul
  yozuvi avtomatik EMAS — matn shuni aytadi) · `apology` · `unfounded`
  (izoh majburiy); qayta ochish sababi bilan. Shikoyatda buyurtma
  ijrochilari (`staffOf`: ish jurnali + olib kelgan/yetkazgan haydovchi).
- Sifat qo'ng'irog'i: sabab — botdagi bilan BITTA ro'yxat (`RATING_REASONS`,
  `reason_category`); botdagi sabab kartada; oxirgi 30 kunda yakunlangan
  sifat qo'ng'irog'i bo'lgan mijozga yangi qo'ng'iroq YO'Q (past baho
  bundan mustasno); «Javob bermadi» — birinchisida ertaga yana urinish,
  ikkinchisida yopiladi.
- Natijalar (`stats`, davr bo'yicha): bitta 1–5 shkala, «rozi» = 4–5 (pastdagi
  «buyum va ulush» bandi; botda baholangan buyurtmaning qo'ng'irog'i ikki marta sanalmaydi; qo'ng'iroq yakunlanganda `operator_id` yoziladi),
  sabablar, yechimlar, hal qilish vaqti, xodim kesimi (ishlagan buyurtmalari
  va ulardan nechtasiga shikoyat; < 5 da foiz emas son).
**Shikoyat qachon aytilsa — o'sha paytda; buyum va ulush bo'yicha** (2026-11-22,
chizmalar «Mijozlar natijalari» kanvasida: Etiroz-yollari, Shikoyat-buyum, Xodim-kesimi):
- **Bitta 1–5 shkala hamma joyda** — bot, operator qo'ng'irog'i (`RatingScalePicker`,
  `customer_follow_ups.rating`, yozuvlar botniki: Hammasi a'lo … Qoniqarli … Shikoyatim
  bor), 1–3 — shikoyat. Natija: «rozi» = 4–5, o'rtacha baho, taqsimot; eski
  «rozi/o'rtacha/norozi» qo'ng'iroqlar 5/3/2 deb sanaladi.
- **Topshirishda e'tiroz** (`HandoverCheckFields` + `use-handover-check`; haydovchi
  «Yetkazildi», sexdan beruvchi «Mijoz olib ketdi», usta yakunlash oynalari):
  «E'tirozi bor» → `POST /quality-complaints/staff` (`kind: handover`) — shikoyat DARHOL,
  kutilayotgan sifat qo'ng'irog'i `cancelled`. **«Hammasi joyida» HECH NARSANI yopmaydi**
  (`handover-ok` — faqat `orders.handover_check`): xodimning so'zi mijozniki emas, aks holda
  haydovchi o'z kechikishi/muomalasi haqidagi e'tirozni yashirardi. Keyin shikoyat chiqsa —
  `handover_said_ok` (shikoyatda sariq belgi, «Kimning ishiga» da «Joyida» degan» ustuni).
  Tanlov majburiy emas; huquq servisda (`staffOrder`: haydovchi/usta faqat o'z buyurtmasi).
- **Operator «Shikoyatni qayd etish»** — buyurtma sahifasi «Amallar» (`RecordComplaintDialog`,
  `kind: manual`, faqat ofis).
- **Bot:** past bahoda bir nechta buyum bo'lsa «Qaysi buyumda muammo?» (`rit:` →
  `orders.customer_rating_item_ids`, shikoyat shundan oladi); «Buyurtmalarim» da (bitta
  buyurtma kartasi va ro'yxat ostida) «⚠️ Shikoyat qilish» (`cmp:` / `cmpl`, 30 kun ichida
  yakunlangan) — baho qo'ygandan keyin ham: baho 1 ga yangilanadi va «Shikoyatim bor» yo'li;
  `isLogged` faqat SHU bahodan keyingi hodisani sanaydi (`created_at >= customer_rated_at`).
  Asosiy menyuga tugma ATAYLAB qo'shilmagan (8 tugma allaqachon yarim ekran).
  **Mini App ham shu yo'l:** past bahoda (bir nechta buyum bo'lsa) «Qaysi buyumda
  muammo?» chiplari (`itemIds` → `setItems`), baho qo'yilgan buyurtmada «Shikoyat
  qilish» (`POST /customer-app/orders/:n/complaint` → `startComplaint`, sabab va
  izoh birga; bo'sh shikoyat rad — bahoni bekorga 1 ga tushirmasin; `canComplain`
  — yakunlangan, 30 kun). Buyum id'si faqat SHU buyurtmaning tirik buyumidan
  (`ownItemIds`).
- **Qo'ng'iroq vaqti — sozlama** `quality_call_delay_hours` (1–72, odatiy 18 → ertasi kuni;
  `qualityCallTime`): `quality_call_hour` endi «eng erta soat», 20:00 dan keyin — ertasi kun.
- **Kimning ishiga** — sof qoida `follow-ups/quality-attribution-rules.ts`
  (`attributeComplaints`): buyum ko'rsatilsa faqat o'sha buyum ishtirokchilari, rol ichida ish
  jurnali ULUSHI bilan (ish haqi bilan bitta manba); sabab → rol (`REASON_ROLES`: dog' —
  yuvgan, shikast — yuvgan va qadoqlagan, kech — haydovchilar, muomala — yetkazgan va usta,
  narx — hech kim, boshqa — hamma); haydovchi — buyurtma bo'yicha. Bo'limlar Yuvish /
  Qadoqlash / Haydovchi, < 5 ishda foiz emas son, jamoa o'rtachasi bilan. Jazo emas — signal.
Guard: `follow-ups/quality-attribution-rules.spec.ts`, `common/utils/business-time.util.spec.ts`.
Guardlar: `follow-ups/quality-complaints.int.spec.ts`, frontend
`modules/quality-complaints/quality-complaints.spec.ts`.
**Baho tugmalari — YOZUVLI, har biri qatorda** (2026-11-21, rahbar Oqtepa
botini ko'rsatgan): «Hammasi a'lo ⭐⭐⭐⭐⭐» … «Yoqmadi ⭐⭐», «Shikoyatim
bor» (= 1), eng yaxshisi tepada (`ratingKeyboard`, `CUSTOMER_COPY.rateLabel`).
Ilgari bitta qatorda «1⭐ … 5⭐» edi — «3» ma'nosi noma'lum, tugmalar mayda.
Yuz emojisi ATAYLAB yo'q (vazmin bot). Tugmalar tilga bog'liq — xabarda
`replyMarkupRu` (`TelegramChannel.localized` mijoz tiliga qarab tanlaydi).
Past bahodan keyin SABAB tugmalari (`RATING_REASONS`: kech olib kelishdi,
dog'/hid, shikastlangan, muomala, narx, boshqa — `rrs:` callback,
`CustomerRatingService.setReason`, `orders.customer_rating_reason`,
migratsiya `1793570000000`) + «O'tkazish»; yozib yuborsa ham izoh
qabul qilinadi. Sabab rahbar xabarida («Sabab: …», `data.ratingReason` →
`ratingReasons.*`), «Natijalar» dagi «Past baho sabablari» va AI
`lead_results` da. Guard: `telegram-bot/rating-buttons.spec.ts`,
`telegram-bot/customer-rating.int.spec.ts`.

**To'lov** — «Hisobim» ostida faqat summasi YAKUNIY buyurtmalar
(`PAYABLE_STATUSES`: qadoqlangan va keyingi) va faqat onlayn Click sozlangan
korxonada. `createOrderClickCheckout(…, actor = null)` — mijozning o'zi;
avans mijozga yopiq. Qaytish manzili — bot (`t.me/...`), xodim sahifasi emas.

**Xodimning Click havolasi botga** (`CustomerPayLinkService`,
`GET|POST /payments/:paymentId/click/bot-share`). Haydovchi avans yoki
to'lov havolasini ochganda u faqat uning ekranida (QR) turardi — bot
bundan bexabar edi («Hisobim» faqat qadoqlangan buyurtmani ko'rsatadi).
Endi Click oynasida «Mijozga botda yuborish» (web `ClickPayLinkBlock`,
mobil `PendingClickPaySheet`) — faqat yuborib BO'LADIGAN holatda
(korxona boti bor, mijoz unga ulangan, havola amalda; aks holda tugma
chizilmaydi). AVTOMATIK yuborilmaydi: summani xodim mijoz bilan kelishadi.
**Tugma havolani emas, BUYURTMANI olib yuradi** (`cpay:<orderId>`):
summani o'zgartirish YANGI to'lov yozuvi yaratadi, URL tugmasi eski
summaga olib borardi. Bosilganda bot AMALDAGI havolani beradi
(pastdagi «Bitta to'lov so'rovi»). Ruxsat havola
yaratish bilan bir xil; haydovchi/joyida yuvuvchi — faqat o'ziga
tayinlangan buyurtmada. Guard: `telegram-bot/customer-pay-link.spec.ts`.

**Bitta to'lov so'rovi — summani XODIM belgilaydi, mijoz uni AYNAN oladi
(MUHIM).** Botdagi BARCHA to'lov tugmalari — «Hisobim → To'lash» (`pay:`)
va xodim yuborgan so'rov (`cpay:`) — bitta funksiyadan o'tadi
(`TelegramCustomerFlowService.sendPayLink`): mijoz hozir to'layapti →
«to'lov jarayonda»; ochiq havola bor → o'sha, o'zgarmay (summa qoldiqdan
kam bo'lsa «Buyurtma qoldig'i» ham yoziladi); yo'q va summa yakuniy →
butun qoldiqqa yangisi; aks holda «amalda emas». Ilgari ikki tugma ikki
xil ishlardi va «To'lash» haydovchining «20 000 Click, qolgani naqd»
havolasini butun qoldiqqa QAYTA YOZARDI: haydovchining QR'i Click'da summa
mos kelmay rad etilar, kelishuv jimgina buzilardi. Qaror serverda, qulf
ostida: `createOrderClickCheckout` aktorsiz (mijoz) chaqirilsa ochiq
havolani tegmay qaytaradi. **Yagona istisno — mijozning ATAYLAB tanlovi:**
havola qoldiqdan kam bo'lsa botda IKKI tugma — «💳 20 000 so'm to'lash»
(kelishilgan qism) va «Hammasini to'lash · 268 000 so'm» (`payall:`,
`customerFullBalance`), ikkinchisi o'sha havolani butun qoldiqqa
almashtiradi. Aks holda unutilgan qismli havola mijozni ikki marta
to'lashga majburlardi. Mijoz to'lov tasdiqlayotgan (Prepare) havolaga hech
qaysi yo'l tegmaydi. Guard: `telegram-bot/customer-pay-flow.spec.ts`.

**Ochiq havola ≠ «to'lov kutilmoqda» (MUHIM).** Mijoz botda «To'lash»ni
bosib to'lamay qo'yishi odatiy, havolaning esa muddati yo'q. Ilgari
bunday havola haydovchining yakunlash oynasini QULFLARDI (naqd va qarz
yopiq, tasdiqlash to'silgan) va kartada «Click to'lovi kutilmoqda» deb
turardi. Endi backend havola holatini beradi (`onlineClickLinkState`:
`inProgress` — Click Prepare o'tgan, mijoz AYNAN HOZIR to'layapti;
`byCustomer` — botdan ochilgan), ekran esa BITTA sof funksiyadan o'qiydi
(`modules/payments/utils/click-link-state.ts`, web va mobil):
- qulf faqat `inProgress` da (`clickLinkBlocksCollection`) — faqat o'shanda
  naqd olish ikki marta to'lov bo'lishi mumkin;
- shunchaki ochiq havolada naqd va tasdiq OCHIQ: server yakunlashda
  tayyorlanmagan havolani yopadi (`cancelUnpreparedOnlineOrderClicks`),
  naqdda qoldiqqa moslaydi (`fitClickLinksToBalance`), Prepare'da esa
  `reconcileClickLink` ortiqcha to'lovni rad etadi;
- sarlavha rost (`clickLinkLabelKey`): «Mijoz botda Click havolasini
  ochgan — hali to'lamagan» / «Mijoz hozir Click orqali to'layapti».
Guard: `modules/payments/utils/click-link-state.spec.ts`.

**Portfolio — «Ishlarimiz» (oldin / keyin).** Rahbar «Sozlamalar → Mijoz
boti → Ishlarimiz» da (`CustomerBotPortfolioCard`) juftlik joylaydi: oldin
va keyin rasmi, ixtiyoriy nom va xizmat, «Botda» o'chirgichi, tartib.
Jadval `portfolio_items`, modul `modules/portfolio` (`/portfolio`, faqat
rahbar), ko'pi bilan `PORTFOLIO_MAX_ITEMS` (60). **Buyurtma rasmlaridan
OLINMAYDI va bu ataylab** — foydalanuvchi: «portfolio joylash uchun qism
bo'lsa bo'ldi»; mijoz gilamining surati uning roziligisiz reklamaga
chiqmasin.
- Rasm serverda kichraytiriladi va METADATA o'chiriladi
  (`savePortfolioPhoto`, `withMetadata` YO'Q): `/uploads` ochiq, telefon
  suratidagi GPS mijoz uyini ko'rsatardi. Yozuvga faqat o'z korxonasi
  papkasidagi fayl qabul qilinadi (`ownPhoto`).
- Bot: ish bor bo'lsa menyuda «🖼 Ishlarimiz» (Narxlar yonida, qatorda 2 ta)
  → oxirgi 5 ta birlashtirilgan «OLDIN | KEYIN» rasm albom bo'lib
  (`combinedPhoto`, `sendMediaGroup`) + «Hammasini ko'rish» `web_app`
  tugmasi `/tg/<id>/works` ga.
- Mini App: bosh sahifada lenta, `works` ekranida surgichli solishtirish
  (`CompareSlider`); xizmat bog'langan bo'lsa narx va «Shunday buyurtma
  berish» (`new?service=` — xizmat oldindan tanlanadi). Ma'lumot
  `catalog.portfolio` da, faqat `published` va faol xizmat bilan.
Guard: `modules/portfolio/portfolio.spec.ts`.

**Mini App — «Kabinet» (botning YONIDA, o'rnida emas).** Chat yaxshi
qiladigan ish chatda qoladi: bildirishnomalar (chatda kelgani ko'rinadi)
va raqam ulashish. Mini App chat yomon qiladigan ishni oladi. Tablar:
Bosh (faol buyurtmalar bosqich chizig'i bilan — «gilamim qayerda?»,
ochiq so'rov, «Buyurtma berish», hisob, baholanmaganlar), Buyurtmalar,
Narxlar, Men (o'rtada «+» — yangi buyurtma); ichki ekranlar — buyurtma
tafsiloti, yangi buyurtma, ishlar, aloqa, to'lovlar, manzillar (Telegram
«Orqaga» tugmasi bilan). Tuzilma va ko'rinish — pastda «Toza suv».
- Marshrut `/tg/:companyId/*` (`pages/customer-app/`, menyuda YO'Q); bot
  menyusi tugmasi «Kabinet» (`setChatMenuButton`, saqlashda va
  `CustomerBotHealer` da; `FRONTEND_URL` HTTPS bo'lmasa qo'yilmaydi).
- Kimligi FAQAT `initData` imzosidan, KORXONA botining tokeni bilan
  (`verifyTelegramInitData`, 24 soat). Keyin 12 soatlik MIJOZ tokeni
  (`sub` + `cid` + `chat`) — xodim tokenidan boshqa sir
  (`JWT_SECRET:customer-app`) va auditoriya. Har so'rovda mijoz o'sha
  chatga hali ULANGANI tekshiriladi (botdan uzilsa eski token o'ladi).
  **MEHMON REJIMI (2026-11-23, rahbar bilan kelishilgan):** raqami ulanmagan
  odam Kabinetni TO'LIQ ko'radi — narxlar, kalkulyator, ishlar, aloqa, buyurtma
  formasi. `session` unga MEHMON tokeni beradi (`GUEST_AUDIENCE`, o'z siri;
  `resolveViewer`), u bilan FAQAT beshta ochiq endpoint ochiladi: `me`
  (`guestOverview` — shaxsiy ma'lumotsiz bosh ekran), `catalog`, `locale`,
  `geo/search`, `geo/reverse` (guard `customer-app.spec.ts`,
  `customer-app-guest.spec.ts`). Shaxsiy bo'limlar (Buyurtmalar, buyurtma,
  Xabarlar, To'lovlar, Manzillarim, Profil) — «Kirish» kartasi (`sign-in.tsx`,
  ekran o'rami `…Inner` — hook tartibi buzilmasin). Kirish va ro'yxatdan o'tish
  BITTA tugma «Telegram raqami bilan kirish» (`useSignIn`): raqam bazada bo'lsa
  eski kartaga, bo'lmasa yangi hisob; kirgach bosh sahifada «Xush kelibsiz — N
  ta buyurtmangiz topildi» yoki «Hisobingiz ochildi» + «Ismni tekshirish»
  (`?edit=1`). Buyurtma formasida raqam FAQAT «Yuborish» da so'raladi, forma
  to'ldirilganicha qoladi va kirgach so'rov o'zi ketadi; mehmon manzili
  saqlanmaydi (`AddressEditor local`). «Chiqish» Telegram'da ham bor
  (2026-11-27, rahbar talabi): shu Telegram hisobdan uziladi
  (`POST /customer-app/telegram/unlink` → `CustomerProfileService.unlinkTelegram`,
  jurnalda), tasdiqlash oynasi «xabarlar Telegram'da kelmay qoladi» deydi,
  so'ng Kabinet mehmonga qaytadi. Eski server (mehmon tokenisiz) — avvalgi devor.
  **Raqam qaysi kartaga ulanadi** (`pickCustomerToLink`): ASOSIY raqam mos
  kelsa — o'sha karta; faqat QO'SHIMCHA raqam mos kelsa — faqat Telegram hali
  ulanmagan kartaga (mijoz qo'shimcha raqamni o'zi yozadi; aks holda B «Kirish»
  bilan A ning kartasiga tushib, A jimgina uzilardi). Guard
  `pick-customer-to-link.spec.ts`.
  Raqami ulanmagan odamga MIJOZ tokeni yo'q — raqam KABINETNING O'ZIDA so'raladi
  (2026-11-22, `NotLinked` → `WebApp.requestContact`, Telegram 6.9+; eski
  ilovada — botga yo'l). Raqam botga ODDIY kontakt bo'lib keladi; Kabinet
  oldin `session` ga `expectContact` yuboradi (`kabinet-contact-intent.ts`,
  xotirada, 3 daqiqa, bir martalik) va bot shu kontaktni oqim sessiyasidan
  OLDIN Kabinet uchun ulaydi (`linkForKabinet`, faqat O'Z raqami): bazada bor
  — ulanadi, yo'q — odam DARHOL saqlanadi (`registerFromKabinet`, yaratish
  `resolveCustomer` bilan bitta, ism Telegram'dan yoki `nameUnknown`, reklama
  havolasi bo'lsa manbasi o'sha), chatda ism so'rash oqimi ochilmaydi.
  Kabinet `session` ni 30 s qayta so'rab o'zi ochiladi. Hech narsa qilmagan
  Kabinet ro'yxati keyingi so'rovda hamon YANGI mijoz (`isUnusedKabinetSignup`
  — «Soxta» o'chira oladi). Callback'dagi raqamga ishonilmaydi. Guard:
  `kabinet-contact-intent.spec.ts`, `kabinet-signup.int.spec.ts`.
- **YOZISH faqat bot QOIDALARI orqali — ikkinchi qoida yozilmaydi:**
  so'rov — `CustomerBotRequestService.submit` («Murojaatlar»,
  soxta so'rov to'sig'i, bitta ochiq so'rov); to'lov —
  `TelegramCustomerFlowService.resolvePayLink` (botdagi `pay:`/`cpay:`
  bilan BITTA qaror: xodim kelishgan qismli havola o'zgarmaydi,
  «Hammasini to'lash» — ATAYLAB tanlov; ilovada ikki tugma); baho —
  `CustomerRatingService` (yulduz va izoh BIRGA keladi, past baho
  hodisasi darhol izoh bilan yoziladi → sifat qo'ng'irog'i). Xizmat nomi
  va narxi SERVERDAN, mijoz faqat id yuboradi.
- **Mijozga holat — BUYURTMADAN, holat kodidan emas** (`customerOrderStatus`,
  bot ro'yxati/kartasi, «Hisobim», AI va Kabinet): `in_transit` da gilam
  mashinada bo'lsa «Olib ketildi», aks holda «Haydovchi yo'lda»; yetkazishda
  yo'lga chiqmagan — «Mashinaga yuklandi»; o'zi olib ketadiganga «Olib
  ketishga tayyor». Ilgari karta «Buyurtmangiz olinmoqda», ichidagi bosqich
  «Olib ketildi» derdi. Bosqichlar (`customerStages`) va rasm
  (`customerStageScene`) shu qoidada; joriy sex qadami nomi ham holatdan.
  Kabinetda «To'lash» faqat summa yakuniy bo'lsa (`PAYABLE_STATUSES`) YOKI
  xodim oldindan to'lov so'ragan bo'lsa (`advancePay` — ochiq ADVANCE Click
  havolasi; mijoz o'zi avans ocha olmaydi).
- Matnlar (holat, o'lcham, narx, sana, aloqa) bot bilan BITTA manbadan:
  `telegram-order-format.ts` (`customerFacingStatus`, `customerItemView`,
  `customerScheduleFact`), `companyContactOf`, `hoursText`; bosqichlar —
  `customerStages` (mavjud bo'lmagan qadam chizilmaydi).
- **Ko'rinish — «Toza suv» (2026-11-22, foydalanuvchi bilan maket asosida
  kelishilgan; maket: claude.ai/artifact/KDoCKJJ5MndgKVtJWURkWv)**
  (`ui.tsx`). Asosiy rang — chuqur suv ko'ki `#0b72b9` yoki korxonaning O'Z
  rangi (`customer_bot_settings.cabinet.color`, logotipdan taklif); oq matn
  o'qilsin deb `brandTones` juda och rangni to'qlashtiradi
  (`modules/customer-app/brand-color.ts`, test bilan), qorong'ida ochroq
  tus. «Tayyor / to'langan» — yashil, «qarz» — qizil. Gradient, xira dog',
  shisha (`backdrop-blur`) va emoji ikonka YO'Q: avvalgi moviy → ko'k →
  binafsha gradient «texnologiyani» eslatardi, hamma korxona bir xil
  ko'rinardi, emoji telefonda har xil chiqardi. BOYLIK — rasmlardan:
  bosqich SAHNALARI — 2026-11-23 dan REALISTIK hajmli uslub
  (`CustomerStageArt`, Uzum/Yandex 3D ikonkalari naqshi: oq Labo, to'qima
  teksturali gilamlar, kir gilam so'nik, toza — yashil lentali; yulduzcha,
  tezlik chiziqlari, o'yinchoq uy RAD etilgan). Qaysi sahna — SERVER
  (`stageScene` ← `customerStageScene`: kutish, haydovchi yo'lda, mashinada,
  yuvilmoqda, tayyor, yetkazish, topshirildi, mijoz o'zi olib keladi va
  joyida yuvishning to'rt sahnasi; guard `customer-stage-scene.spec.ts`).
  Buyum turiga mos (`itemKind` → `stageItemOf`): ko'rpa — qavima choklari
  bilan taxlam, parda — kir uyum / plyonkali taxlam, «Tayyor»da ilgichda.
  Eski serverda eski `customerScene`. Xizmat rasmlari (`art.tsx` → `ServiceArt`:
  gilam, ko'rpa, parda, divan) va korxonaning ishlari. **Gilam GILAMGA
  o'xshasin** (popuk, naqshli hoshiya, medalyon — `Rug`, `RugRoll`,
  `FloorRug`), **odam ODAMGA** (umumiy `Character`, oddiy shakl rad
  etilgan). Rasm faqat ko'rinish: matnda yuvish usuli («qo'lda yuvamiz»)
  hech qachon aytilmaydi — foydalanuvchi qattiq rad etgan.
  **Sarlavha:** korxona logotipi doim OQ taglikda (`BrandLogo`: faqat
  belgi — yonida nom; nomli — nom qayta yozilmaydi; `auto` — rasm
  shaklidan, `logoKindFromSize`), foydali salom qatori («Aziza, sizda 2 ta
  faol buyurtma» / «Assalomu alaykum, Aziza»; vaqtga qarab «Xayrli tong»
  rad etilgan — kechasi ma'nosiz; mijoz rasmi ATAYLAB yo'q), shior (rahbar yozadi,
  standart «Gilamingiz yana yangidek yashnaydi» — va'dasiz) va tavsif.
  **Menyu — 5 joy:** Bosh · Buyurtmalar · o'rtada «+» (yangi buyurtma) ·
  Narxlar · Profil (2026-11-22 gacha «Men» — nomi tushunarsiz deb rad etilgan;
  ichidagi «Men» guruhi → «Sozlamalar»; tepada «… mijozi · yildan» faqat
  buyurtma bergan odamga, bitta harfli ism o'rniga raqam). «Profil» — hamma bo'lim: oldingi buyurtmalar, baholar,
  To'lovlarim (`GET /customer-app/payments`, korxona + mijoz bilan
  chegaralangan), Manzillarim (yangi jadvalsiz: kartadagi + oldingi
  buyurtmalar; nuqta faqat ANIQ bo'lsa — `pinQuality`, aks holda ilova
  taxminni «mijoz yuborgan» qilib yuborardi), Til (`POST
  /customer-app/locale` → botdagi `saveLocale`), Ishlarimiz, Aloqa,
  «Savol berish». **AI chat ilovada ATAYLAB yo'q** — «Savol berish» ilovani
  YOPADI (`backToChat` → `webApp.close()`): ilova shu botdan ochilgan, yopish
  aynan o'sha chatga qaytaradi (`t.me/<bot>` havolasi u yerda hech narsa
  qilmasdi — foydalanuvchi topgan). Suhbat bitta joyda, operator
  «Murojaatlar» da ko'radi. Buyurtmalar — «Faol» va oy bo'yicha «Tarix»,
  yopilganida «Buyurtmani takrorlash» (`new?from=N` — forma o'sha
  xizmatlar bilan to'ladi, yuborish faqat tugma bilan). «Baholarim» alohida
  bo'lim EMAS (baholash buyurtma qatorida). Yangi buyurtmada har tanlangan
  xizmatga buyumlar: m² — har gilam o'lchami O'NLI son (3,4 × 5,2;
  `DecimalField`, yarimga yaxlitlanmaydi), dona/kg — soni; jami taxmin, va
  o'lchamlar operatorga so'rov izohining boshida boradi. Bosh sahifa —
  sexning yuzi: Xizmatlarimiz vitrinasi, Ishlarimiz karuseli, «Biz qanday
  ishlaymiz» (neytral 4 qadam), «Biz qayerdamiz», «Do'stlarga tavsiya
  qilish» (Telegram ulashish; mukofot va'da qilinmaydi). Burchaklar vazmin
  (karta 18, tugma 14 px). **Qarz muddati o'tgani SERVERDAN**
  (`overdueDays`, Toshkent kuni; `account.debtOverdueDays`, buyurtmada
  `overdueDays`) — bosh sahifa, «Men», ro'yxat chipi va chek bir xil
  aytadi («Muddati o'tgan · 20-oktabr edi — 33 kun o'tdi»). Yakunlangan
  buyurtma sarlavhasi PUL holatidan (`closedOrderStatus`: «Topshirildi —
  qarz qoldi» / «To'lov to'liq — buyurtma yopildi»), «Rahmat» YO'Q (har
  safar takrorlanardi); botdagi `customerFacingStatus` tegilmagan. Yopilgan
  buyurtmada sahna va to'la chiziqlar chizilmaydi (uy rasmi rad etilgan).
  «Topshirilganda to'lanadi» → «Joriy buyurtmalar» + izoh, nolda karta
  yo'q. Xodim hali topshirmagan naqd (qo'lda PENDING) mijozga «tasdiq
  kutilmoqda» emas — to'langan. Bo'sh holat — `EmptyCard` (sahna/personaj,
  sarlavha, izoh, bitta amal: so'rov bor — garniturali operator, faol
  buyurtma yo'q — yuvuvchi), «topilmadi» — `NotFoundState` (noma'lum
  manzil, 404 buyurtma, Telegram'dan tashqari). Til — pastdan chiqadigan
  ro'yxat (hozircha uz/ru — server matnlari ikki tilda). `index.html`
  Caddy'da `no-cache`: sarlavhasiz Telegram eski versiyani ko'rsatib turardi.
  **«Xabarlar» (2026-11-22 kelishilgan — «bildirishnomalar faqat chatda»
  qarorini ALMASHTIRADI):** mijozga botda yuborilgan xabarning nusxasi
  `customer_app_messages` da (`CustomerFeedService`, migratsiya
  `1793640000000`). Yozuvchi BITTA — `TelegramChannel`, faqat Telegram
  QABUL QILGANDA (`res.ok`); qoralama `meta.feed` da (`notifyCustomer` —
  har chaqiruvda `kind`; scheduler: qarz va olib ketish eslatmasi). Matn
  HTML'siz, uz/ru alohida (sarlavha, faktlar, izoh); navbat qayta ursa
  `dedupe_key` (`sourceActivityId:chat:kind`). 90 kun (`CustomerFeedPurge`,
  faqat bildirishnomalar modulida). Ekranda tepada qo'ng'iroqcha (o'qilmagan
  soni — `overview.unreadMessages`) va `/messages` (kun bo'yicha, ochilganda
  hammasi o'qiladi, bosilsa buyurtma). Yangi mijoz xabari qo'shsang `kind`
  ber. Guard: `notifications/customer-feed.spec.ts`. Bo'sh lenta rasmi — `messagesEmpty`
  (telefonda qo'ng'iroqcha va xabar kartochkalari), matn buyurtma bilan
  cheklanmaydi («Buyurtma, to'lov va eslatmalar»). Sarlavhada qo'ng'iroq
  tugmasi YO'Q (faqat qo'ng'iroqcha) — qo'ng'iroq so'rov, haydovchi va
  «Aloqa» da; korxona nomi 2 qatorgacha o'raladi. **Bot avatari** — logo
  oq kvadratga sig'dirilib (`botAvatarFromLogo`, SVG/WEBP ham) yuboriladi,
  rasmi yo'q botga deploy'dan keyin healer qo'yadi (`botPhotoCount`);
  doira shakli — Telegram'niki.
  **Yangi mijoz — bekor qilinmagan buyurtmasi yo'q** (bot `isFreshCustomer`,
  Kabinet `customer.isNew` — bir qoida): unga «buyurtmalaringiz va
  hisobingiz», «Qarzingiz yo'q», «rahmat» aytilmaydi — salomlashuv, raqam
  ulangani, «Hisobim» (`accountFresh`), «Buyurtmalarim» va Kabinet «Men» da
  bitta chaqiriq va «Buyurtma berish» (`ai:order`). **Manzil bitta joyda —
  «Manzillarim» (`customer_addresses`)**: botdagi buyurtma qadamida har
  saqlangan manzil pastki tugma (`savedAddressButtons`, matni bo'yicha
  tanlanadi), menyudagi «📍» joyni kartaga ham yozadi (haydovchi uchun,
  ma'nosi o'zgarmagan) va «Uy / Ishxona / Boshqa nom» so'rab ro'yxatga
  saqlaydi (`saveFromBot`; Uy va Ishxona bittadan — nuqtasi yangilanadi).
  `CustomerAddressesService` bot modulida (Kabinet uni import qiladi).
  Kartadagi manzil Kabinetda «Asosiy manzil» (ilgari «Oldingi buyurtmadagi»
  deb chiqardi). Xizmat tanlashda bir nechtasi mumkinligi ko'rinadi
  (bo'sh doira belgisi, «Bir nechtasini tanlashingiz mumkin», o'lcham
  bo'limida «+ Palos»). So'rov kartasi: xizmat,
  «Olib ketish»/«Usta kelishi», manzil qatorlari va operator qachon qo'ng'iroq
  qilishi (`nextCall`). Bosh sahifada «Xizmatlar va narxlar» BITTA blok
  (kalkulyator ichida), «Biz qayerdamiz» o'rnida bitta qator; «Aloqa» —
  holat + uch amal (qo'ng'iroq, chat, yo'l), xarita, ish vaqti
  (`catalog.contact.hoursView` — yagona oraliq va dam olish kunlari).
  **Kabinet tillari — to'rtta (2026-11-22):** `uz`, `uz-cyrl`, `ru`, `en`
  (`AppLocale`, `telegram_chat_prefs.app_locale`, migratsiya
  `1793650000000`; bot tili `locale` alohida — bot uz/ru da yozadi, kirill
  va inglizcha tanlaganga — o'zbekcha; botda til tanlansa `app_locale`
  tozalanadi). Server: `withAppLocale` — `L(uz, ru, en)` uchinchi argumenti
  (bot kontekstida e'tiborsiz), jadval/sana/oraliq/yo'l taxmini `'en'`
  shoxi bilan. Kirill — tarjima EMAS: javob oxirida `cyrillicDeep`
  (`common/utils/uz-cyrillic.util.ts`; bazadagi nomlar, havola, kodlar —
  `CYRILLIC_SKIP_KEYS`). «Xabarlar» inglizchada sarlavha turdan
  (`feedTitleEn`), uz faktlar ko'rsatilmaydi. Kabinetga yangi server matni
  qo'shsang — inglizchasini ham yoz (guard
  `customer-app/customer-app-locales.spec.ts` uz bilan bir xil chiqsa qizil).
  **Yangi alifbo `uz-new` («Özbek»)** — kirill kabi javob oxirida
  `newLatinDeep` (`toNewLatin`, web `i18n/new-alphabet.ts` bilan bir qoida).
  **Manzillarim (2026-11-22, Uzum Tezkor naqshi):** `customer_addresses`
  (migratsiya `1793660000000`, `CustomerAddressesService`, ≤ 10 ta; Uy /
  Ishxona / o'z nomi, podyezd, qavat, xonadon, mo'ljal; lift so'ralmaydi — rahbar qarori). Xarita —
  `AddressEditor` (butun ekran USTIDA, forma yo'qolmaydi): nuqta markazda
  qotgan, xarita suriladi, manzil nomi `GET /customer-app/geo/reverse` dan
  (xodim formasi bilan BITTA `GeocodeService`; ilgari mijoz ilovasi xodim
  endpointini chaqirib, nom yangilanmas edi), qidiruv `geo/search`. Formada
  saqlangan manzillar bir bosishda (`AddressChooser`), so'rovga `full` matn.
  **So'rovni tahrirlash** — faqat operator bog'languncha
  (`updateByCustomer`, shart bazada: `first_contact_at`, `handled_at`,
  `owner_at` bo'sh, 10 daqiqada qo'ng'iroq yo'q; `customerCanEdit` bilan
  bir xil), `new?edit=<id>`, qoralama `request.draft` (o'girilmaydi —
  `CYRILLIC_SKIP_TREES`). So'rov xizmatlarida miqdor `detail` va xom
  `sizes`/`count` (jsonb, migratsiyasiz).
  Narx
  kalkulyatori — SAVAT (`BasketCalculator`, 2026-11-22: «2 ta gilam, 1 ta ko'rpacha» — har
  xizmatda −/+, gilamga har biriga o'lcham, kg da og'irlik; har qator va jami taxmin;
  «Shu bilan buyurtma berish» formani o'sha buyumlar bilan to'ldiradi — `calc-draft.ts`;
  buyurtmadagi bir xil buyumlar «Gilam × 2» bo'lib yig'iladi — `groupItems`) (`PriceCalculator`, narx serverdan RAQAM — `rate`, `unit`)
  doim «Taxminiy narx… aniq o'lchangandan va chegirmalar hisoblangandan
  keyin chiqadi». Baholar — faqat o'rtacha va soni (≥ 5 baho), boshqa
  mijozning ismi va izohi YO'Q. «Ishlarimiz» — nomi va tavsifi
  (`portfolio_items.description`, migratsiya `1793620000000`); korxona surat
  qo'ymagan bo'lsa «Biz qanday ishlaymiz» (bosqich sahnalari) — boshqa
  sexning «oldin/keyin»i ko'rsatilmaydi. Rahbar sozlamasi — «Mijoz boti →
  Mijoz ko'radi → Kabinet ko'rinishi» (`CustomerCabinetCard`, forma
  maydoni; eski forma saqlasa o'chmaydi — `keepStoredCabinet`).
  Rasm buyumga mos: server `itemKind` yuboradi (`customerItemKind` —
  xizmat nomidan; gilam bo'lsa gilam), ko'rpa/parda buyurtmasida sahnalar
  ko'rpa/parda bilan (`SceneIllustration item`). Kelayotgan haydovchida
  yo'l taxmini (`courier.eta`, botdagi `CustomerEtaService` bilan BIR hisob;
  joy/nuqta bo'lmasa yo'q). Bosqich vaqti (`stage.at`) faqat buyurtma
  ustunida ANIQ yozilgan bo'lsa va faqat o'tgan/joriy qadamda.
  Ko'rib tekshirish: `frontend/src/ca-preview.tsx` + `ca-preview.html`
  kabi vaqtinchalik sahifa (soxta `Telegram.WebApp` va API) — commit
  qilinmaydi.
  **«Aloqa»** — hamma narsa KO'RINADI: har raqam (yonida qo'ng'iroq
  tugmasi), har tarmoq o'z `@nomi` bilan TO'LIQ (qator; ikki ustunda
  qirqilardi), manzil xarita + «Yo'nalish», ish vaqti.
- **Bot bilan bir xil gapiradi (2026-11-22):** yo'lga chiqqan haydovchi /
  usta ismi va raqami bilan (`customerCourier` — faqat yo'lga chiqqanda,
  tayinlanganda emas; «yetib keldi» — `visitArrivedAt`), bosqich
  `in_transit` da gilam mashinaga olinmaguncha «Haydovchi yo'lda»;
  «Hozir ochiq», «Bugun/Ertaga» tugmalari — `flow.scheduleFor`
  (`customerSchedule`: bayram, sex kalendari; bo'lmaydigan kun tugmasi
  yo'q, sababi yoziladi); past baho sababi — botdagi `RATING_REASONS`
  (`setReason`, izohdan oldin); Narxlarda xizmat tavsifi; buyurtma
  ekranlari 30 s da o'zi yangilanadi (`LIVE_REFRESH`).
- **«Oila a'zosi» — bitta Telegram bir nechta kartani kuzatadi** (2026-11-23,
  rahbar bilan kelishilgan: «onamning buyurtmasini o'z telefonimdan»).
  Jadval `customer_family_links` (migratsiya `1793700000000`, modul
  `modules/customer-family`): karta (egasi) + kuzatuvchining RAQAMI
  (`member_phone`). Kuzatuvchi = shu korxonada ASOSIY raqami shu va Telegrami
  ulangan karta — botga keyin kirsa ham karta o'zi paydo bo'ladi. Hozir
  qo'shadi faqat xodim (mijoz kartasi → «Kabinetdan kuzatadiganlar»,
  `CustomerFamilyCard`, `/customers/:id/family`, operator/menejer/rahbar,
  `@ManagerGate`), ≤ 5 kishi, o'z raqami emas; olib tashlaydi xodim, egasi
  (Kabinet «Profil → Oila a'zolari») yoki kuzatuvchining o'zi («Kuzatishni
  to'xtatish»); o'chirilmaydi — `removed_at`, har biri nazorat jurnalida.
  SMS ulangach mijozning o'zi kod bilan shu jadvalga qo'shadi
  (`added_by_kind = 'customer'`) — model o'zgarmaydi. Kabinet tokeni: `sub` —
  ko'rilayotgan karta, `self` — o'ziniki (`resolve` bog'lanish faolligini har
  so'rovda tekshiradi — olib tashlansa token o'ladi); almashtirish «Profil →
  Kimning buyurtmalari» ro'yxatida (`CardsGroup`, `POST /customer-app/cards/switch`);
  bosh sahifa tepasidagi «Men · Zuhra» tugmalari rad etilgan (2026-11-25),
  har yaqin qatorida «⋯» → markazdagi oyna (`RelativeSheet`): «Botga xabar
  kelsin» O'CHIRGICHI (bosiladigan qator emas), «Buyurtmalarini ko'rish»,
  «Kuzatishni to'xtatish» — bir nechta yaqin ulansa har biri o'z joyida
  boshqariladi (2026-11-28; alohida «Oila a'zosi» bo'limi olib tashlangan).
  Mijozga «oila a'zosi» EMAS, «yaqin» deyiladi (Kabinet, bot: «👪 Yaqiningiz: …»);
  bosh sahifada faqat yaqinning kartasi ochiq bo'lsa bitta qator
  «Zuhra buyurtmalari · O'zimnikiga qaytish» (`FamilyCardLine`). Mijozga «karta» so'zi AYTILMAYDI (rahbar, 2026-11-26) — «buyurtmalari», «oila a'zosi»; kodda nomlar tarixiy (`Card*`). Oila a'zosining
  kartasida buyurtma, qarz, so'rov, to'lov, baho — ha; ism, raqam, manzil —
  yo'q (`assertOwnCard`, `FAMILY_READ_ONLY`). Kartalar orasida almashish —
  «Kimning buyurtmalari» ro'yxati. Mijozga
  ketadigan HAR Telegram xabarining nusxasi kuzatuvchilarga
  (`NotificationsService.withFamilyCopies`, `familyChatsFor`): boshida «👪 Oila
  a'zosi: Zuhra Karimova», TUGMASIZ (baho/to'lov tugmalari egasining chatiga
  bog'langan), kuzatuvchi kartani o'chirib qo'ysa (`muted`) — yo'q. Egasida
  Telegram bo'lmasa router baribir `to: ''` bilan Telegram nusxasini yasaydi
  (egasiga SMS alohida); kuzatuvchilar botdagi xabarni o'chirgan bo'lsa ham
  «Xabarlar» ga bir marta yoziladi (kuzatuvchisiz SMS mijozida — yo'q).
  «Kuzatadi» xabarlari (`familyNotice`) nusxalanmaydi. Oila a'zosi onasining
  kartasidan so'rov yuborsa o'zining AI suhbati murojaati o'zida qoladi
  (`submit` → `reuse`). Botdagi «Buyurtmalarim» faqat o'z kartasi — oila
  kartasi Kabinetda.
  Guardlar: `customer-family/customer-family.int.spec.ts`,
  `family-copies.spec.ts`, `customer-app/customer-app-family.spec.ts`.
- **Profilni mijoz o'zi tahrirlaydi** (2026-11-23, rahbar bilan kelishilgan;
  «Profil» → «Tahrirlash», `CustomerProfileService` — bot moduli, Kabinet
  ham shundan): ism (2–60 belgi, `nameUnknown` tushadi) va QO'SHIMCHA raqam
  (`phoneNumber2`, asosiyga teng emas, bo'sh — olib tashlash) — o'zi yozadi.
  ASOSIY raqam qo'lda YOZILMAYDI — u mijozning kimligi: «Almashtirish» →
  `POST /customer-app/profile/phone` (belgi `markKabinetPhoneChangeIntent`) →
  `requestContact` → bot O'Z kontaktini (`user_id`) qabul qiladi; raqam boshqa
  kartada bo'lsa almashtirmaydi («operator bilan bog'laning» — birlashtirish
  rahbar qarori). Har o'zgarish mijoz kartasining nazorat jurnalida (aktyorsiz,
  izoh «Mijozning o'zi o'zgartirdi»). Guard: `customer-profile.int.spec.ts`.
  Almashtirish — «Profil → Telefon raqamim» (`PhoneSheet`; «Tahrirlash» da
  raqam faqat ko'rinadi), ikki yo'l qaysi biri bor bo'lsa: Telegram kontakti
  va istalgan joyda (Telegram'da ham) SMS kod — `customer.phoneChangeSms`.
  **Yangi raqamga SMS kod** (2026-11-27, rahbar bilan kelishilgan;
  `POST /customer-app/profile/phone/code|verify`, kod maqsadi `phone`): kod
  FAQAT SMS bilan YANGI raqamga (bot eski raqam egasining chatiga yuborardi —
  isbot emas), chegaralar kirish kodi bilan bir (raqamga kutish va sutkada 5,
  korxona sutkalik SMS'i, so'rovchiga sutkada 5). Boshqa kartadagi raqam —
  `PHONE_TAKEN`. Tasdiqlansa eski raqam qo'shimcha bo'lib qoladi (bo'sh
  bo'lsa — `changePhone(..., { via: 'sms' })`), joriy sessiya yangi raqamga
  o'tadi, boshqa qurilmalar chiqariladi, ESKI raqamga ogohlantirish (bot —
  `kabinetPhoneChanged`, aks holda SMS `phone_changed` — Eskiz shabloni
  «Kirish kodlari» guruhida). Guard: `customer-app-login.int.spec.ts`.
- Buyurtma formasida hamma qadam IXTIYORIY (botdagidek): operator baribir
  qo'ng'iroq qiladi; majburlansa mijoz o'ylamay biror narsa tanlardi.
- Frontend umumiy `api` mijozini va til do'konini ISHLATMAYDI (xodim
  tokeni va xodim tili aralashmasin); token faqat xotirada; tarjima
  kalitlari kodda TO'LIQ (`customerApp.…`) — `check-i18n-keys` shunday
  izlaydi (qisqa kalit build'ni yiqitgan).
Guardlar: `modules/customer-app/customer-app.spec.ts` (backend — imzo,
bosqichlar, har endpoint token bilan, so'rovlar korxona + mijoz bilan
chegaralangan, bazaga o'zi yozmaydi, uzilgan mijoz tokeni; frontend —
ajratilganlik), `face-login-flow.spec.ts` (mijoz tokeni xodim siri bilan
imzolanmaydi).

**Mijoz ko'radigan qoldiq = SERVER qoldig'i — kutilayotgan kechish ham
ayiriladi (MUHIM).** Limitdan oshgan kechish rahbar tasdig'iga ketadi va
`waived_amount` ga hali yozilmaydi, lekin qarz va Click havolasi uni
ayirib hisoblaydi (`orderRemainingBalance`, `PENDING_WAIVER_SUM_SQL`).
Ilgari bot va Mini App faqat `waived_amount` ga qarardi: bosh sahifada qarz
260 000, buyurtma ichida 268 000, havola esa «qisman» deb o'ylanib ortiqcha
«Hammasini to'lash · 268 000» tugmasi chiqardi (foydalanuvchi topgan).
Endi mijozga ko'rsatishdan oldin buyurtma NUSXASIGA kutilayotgan kechish
qo'shiladi — `telegram-bot/customer-balance.ts` → `withPendingWaivers`
(chek «Kechish» qatorini ko'rsatadi, «tasdiq kutilmoqda» deyilmaydi; rad
etilsa server qayta hisoblaydi). Mijozga qoldiq ko'rsatadigan yangi joy
yozsang shu funksiyadan o'tkaz. Guard: `customer-pay-flow.spec.ts`.

**Mijozga chegirma va kechish — BITTA «Chegirma» (MUHIM).** Mijoz uchun
ikkalasi ham «kamroq to'layman», «Kechish» / «Списано» esa ichki
buxgalteriya so'zi («списано» — «qarz hisobdan chiqarildi» deb o'qiladi).
Ilgari «Kechish» qatori «Yakuniy summa»dan YUQORIDA turib, unga kirmas edi
(200 000 − 20 000 − 10 000 ≠ 180 000). Endi qoida BITTA sof funksiyada —
`telegram-order-format.ts` → `customerTotals`: Yakuniy summa = jami −
kechish, Chegirma = Xizmatlar jami − Yakuniy summa, qoldiq = Yakuniy summa
− to'langan. Foiz («Chegirma (5%)») faqat chegirmaning yolg'iz manbai
bo'lsa. Qo'llanadi: bot buyurtma kartasi va ro'yxati, Mini App (bosh
ekran, chek), yopilish xabari («Jami» kutilayotgan kechishsiz —
`debt` dan farq bilan topiladi). XODIM interfeysida ikkalasi ALOHIDA
qoladi (hisobot, javobgarlik, rahbar tasdig'i). Guardlar:
`telegram-order-format.spec.ts`, `notification-customer-journey.spec.ts`.

**«Hisobim»da ikki raqam ALOHIDA:** `debtBalance` (yopilgan buyurtmalar
qarzi) va ochiq buyurtmalar qoldig'i. Qo'shilsa mijoz hali olmagan gilami
uchun «qarzdor» bo'lib ko'rinardi.

**Xarita** — «Aloqa» dagi sex nuqtasi davomat sozlamasidagi sex joyidan
(`attendanceRules.location`). Bu nuqta korxonaning YAGONA joyi: mijozlar
xaritasi («Mijozlar → Xaritada») ham shuni o'qiydi. Ikki joyda tahrirlanadi —
«Sozlamalar → Davomat → Sex joyi» (radius bilan) va «Sozlamalar → Korxona →
Mijozlar uchun aloqa → Xaritadagi joy» (faqat nuqta, `workshopLocation`).
Ikkinchisi `withWorkshopLocation` orqali yozadi: davomat radiusi va boshqa
qoidalar tegilmaydi. Sozlamalar formasi bitta va har saqlash hammasini
yuboradi, shuning uchun nuqta faqat shu formada O'ZGARTIRILGANDA ketadi
(`workshopLocationTouched`) — aks holda davomatda keyin o'zgartirilgan joy
eski qiymat bilan bosilardi. Ilgari joy faqat davomat telefon usuli yoniq
bo'lganda kiritilardi va davomatsiz korxona xaritada ko'rinmasdi.

**Qo'shimcha aloqa — `companies.contact_links`** (JSONB,
`common/settings/contact-links.ts` → `sanitizeContactLinks`): asosiy
raqamdan tashqari ko'pi bilan 3 telefon va ijtimoiy tarmoqlar RO'YXATI
(`socials: [{kind, handle}]`). Asosiy raqam va manzil avvalgidek
`customer_phone` / `address` da.
- **Tarmoqlar — qat'iy maydon EMAS, «Tarmoq qo'shish» ro'yxati**
  (`SOCIAL_KINDS`: Telegram, Instagram, Facebook, YouTube, TikTok,
  veb-sayt; har tur bir marta, korxona qo'shgan tartibda). Qat'iy
  maydonlarda ko'pchilik korxonada bo'sh maydon turib formani shishirardi;
  foydalanuvchi variant bilan qo'shishni so'ragan. Eski shakl
  (`telegram` / `instagram` maydonlari) o'qishda ro'yxatga o'tadi.
- **Havola emas, NOM saqlanadi** (`@nom`, `t.me/nom`, to'liq havola —
  hammasi nomga keltiriladi), URL serverda yasaladi (`socialUrl`): erkin
  URL qabul qilinsa mijoz botida korxona nomidan istalgan saytga havola
  chiqardi. Veb-sayt — faqat domen (+ yo'l), doim `https://`.
- **Botda tarmoq MATNDA yozilmaydi, faqat URL tugmasi** (`socialButtons`,
  qatorda 2 ta): Telegram matndagi `@nom` ni Telegram akkaunti deb havola
  qiladi — `@navoiy.gilam` (Instagram) begona Telegram profiliga olib
  borardi. Telefonlar kartada HAR BIRI o'z qatorida, `+998 90 123 45 67`
  shaklida (`prettyPhone`) — vergul bilan tizilganda o'qilmasdi.
- Kiritish — «Sozlamalar → Korxona» dagi ALOHIDA «Mijozlar uchun aloqa»
  kartasi (`CustomerContactCard`). Har qator BIR XIL shaklda — chapda
  belgi va nom, o'rtada TO'LIQ kenglikdagi maydon, o'ngda olib tashlash.
  Yonidagi «bot ko'rinishi» ATAYLAB yo'q: sinab ko'rilgan, maydonlarni
  yarmigacha siqib qo'yardi va foydalanuvchi uni keraksiz deb topgan. Telefonlar BITTA ro'yxat: birinchi qator asosiy
  (`customer_phone`), qolgani `contact_links.phones`; manzil ham shu
  kartada. «Korxona» kartasida faqat nom, logo va `phone` — bu CLEANET
  bilan aloqa raqami (obuna/to'lov), mijozga ko'rsatilmaydi. Ilgari bitta
  sahifada uch xil telefon maydoni turardi.
- Forma shakli web va mobil uchun BITTA (`contact-links-form.ts`; mobil
  tarmoqlarni tahrirlamaydi, lekin saqlashda bo'shatib yubormasin).
- Kabinet «Aloqa»: katta kartalar faqat asosiy amal (qo'ng'iroq, yo'l),
  tarmoqlar — ixcham dumaloq ikonkalar qatori (ulashish panelidek),
  ro'yxatda takrorlanmaydi; Telegram `openTelegramLink` bilan ilova
  ichida. Ikonkalar BITTA joyda — `components/common/social-icons.tsx`
  (lucide'da brend ikonkalari yo'q).
Guardlar: `common/settings/contact-links.spec.ts`,
`telegram-customer-format.spec.ts`.

Guardlar: `telegram-customer-format.spec.ts`, `telegram-customer-copy.spec.ts`,
bildirishnoma guardlari (yangi turlar to'rt tilda),
`notification-activity-coverage.spec.ts` (`customer-rating.service.ts`
yozuvchi sifatida ro'yxatda).

## E'lonlar — mijozlar uchun aksiya va yangiliklar (2026-11-27)

Rahbar «Mijozlar bilan ishlash → E'lonlar» da (`/announcements`, faqat
rahbar; chizma claude.ai/artifact/7S8FVxr8b6x4WnAt74f3c4) yozadi: sarlavha,
matn (≤ 800 — Telegram izohi 1024 ga sig'sin), rasm (EXIF/GPS o'chiriladi,
`/uploads/announcements/<korxona>/`), tugma (`order` — xizmat oldindan
tanlanadi, `details`, `none`), muddat, kimga (`all` / `customers` — bekor
qilinmagan buyurtmasi bor / `prospects` — yo'q, mehmon ham), «birinchi tursin».
Jadval `announcements` (modul `modules/announcements`, migratsiya
`1793800000000`). Holat USTUNDA emas — `announcementPhase` (qoralama /
rejalashtirilgan / amalda / tugagan). Faqat MIJOZLAR uchun: xodimlarga ichki
e'lon bu emas.
- **Kanallar:** Kabinet bosh sahifasida «Yangiliklar» karuseli
  (`pages/customer-app/news.tsx` → `NewsFeature`), `/news` va `/news/:id`;
  API `GET /customer-app/announcements[/:id]` (mehmon ham), `POST …/seen`
  (`click` — tugma; mehmon sanalmaydi, bir odamga bitta qator —
  `announcement_views`). Amaldagi e'lonlar BITTA so'rovdan —
  `activeAnnouncements` (Kabinet, AI ma'lumoti `announcements` qatori).
  **E'londa SMS YO'Q** — SMS tarqatma alohida «SMS xabarnoma» sahifasida
  (`modules/promo-sms`, `docs/agents/eskiz-sms-rules.md`); e'lonlar moduli
  SMS'ga tegmaydi (guard).
- **Botga ixtiyoriy** (`bot_status`: scheduled → sending → sent / cancelled):
  navbat `AnnouncementBroadcastService` (har 10 s, `BOT_BATCH_SIZE` chat,
  `announcement_deliveries` — boshlanganda auditoriya surati; 403 — `blocked`,
  429 — keyinroq), **faqat production** (`ANNOUNCEMENT_BOT_DEV=1` — lokalda),
  kechasi (21:00–09:00 Toshkent) yubormaydi — vaqt ertalabga suriladi
  (`botSendTime`), yarim qolgani ertalab davom etadi. Botga haftasiga ko'pi
  bilan `ANNOUNCEMENT_BOT_WEEKLY_MAX` (2) — saqlashda rad. Yuborilgan xabar
  qaytmaydi, tahrir faqat Kabinetni o'zgartiradi. Qoralamada niyat
  `bot_send_at` da, e'lon qilinganda rejaga tushadi. Tugmalar web_app
  (`/news/<id>`, `/new?service=…&ann=<id>`; havola yo'q bo'lsa `ai:order`) va
  «Bunday xabarlar kerak emas» (`an:off:<id>` → `customers.promo_opt_out_at`,
  yetkazish qatorida `opted_out_at`; «Qayta yoqish» — `an:on`). Buyurtma
  xabarlari voz kechganga ham boradi.
- **Natija — murojaat ANIQ bog'lanadi** (2026-11-28): e'londagi «Buyurtma
  berish» formani `?ann=<id>` bilan ochadi, Kabinet so'rovni `announcementId`
  bilan yuboradi va murojaatga `customer_order_requests.announcement_id` +
  `announcement_title` (nusxa) yoziladi (`CustomerAppAnnouncementsService.
  attachRequest`, migratsiya `1793810000000`). «Murojaat keldi» — shu
  murojaatlar, «Buyurtma ochildi» — ulardan `converted`; tugmani bosib keyin
  boshqa yo'l bilan bog'langanlar (7 kun, `ANNOUNCEMENT_REQUEST_DAYS`) —
  ALOHIDA `later`, aralashtirilmaydi. «Murojaatlar» da manba «E'lon: …».
  Ko'rdi — Kabinetda e'lon sahifasini ochganlar; yetkazildi / bloklagan /
  voz kechgan — botdan.
- Hali YO'Q: e'lon matnining tarjimasi (rahbar bitta tilda yozadi, kirill va
  yangi alifbo avtomatik), «Xabarlar» lentasiga yozish, Kabinetda voz kechish
  sozlamasi, mobil ilova.
Guard: `announcements/announcement-rules.spec.ts`.

## Meta (Instagram) — platformaning BITTA ilovasi

Instagram Direct va reklama natijalari Meta ilovasi orqali keladi. Ilova
butun platformaga bitta (Telegram platforma boti kabi): uni super admin
«Sozlamalar → Meta (Instagram)» da sozlaydi (`PlatformMetaTab`), korxonalar
esa keyin o'z Instagram'ini shu ilova orqali ulaydi. Foydalanuvchi bilan
kelishilgan (2026-11-19): App Secret serverning `.env` iga EMAS, paneldan.
- `platform_settings.meta_app_id`, `meta_app_secret` (SHIFRLANGAN —
  `seal`/`open`, ekranga faqat maska), `meta_login_config_id`,
  `meta_webhook_verify_token` (App ID saqlanganda server o'zi yaratadi,
  «Yangi so'z yaratish» bilan almashtiriladi). Runtime — `getMetaConfig()`;
  env zaxirasi YO'Q. Migratsiya `1793420000000`.
- Yangi ilovalarda oddiy «Instagram login» YO'Q — faqat **Unified login**
  (`facebook.com/dialog/oauth` + `config_id`, system-user token, muddatsiz).
  Redirect URL — FRONTEND sahifasi `META_REDIRECT_PATH`
  (`/integrations/instagram/callback`), Meta panelida ro'yxatga olingan:
  marshrut aynan shu yo'l bilan quriladi.
- Webhook — `GET|POST /meta/webhook` (`modules/meta`, ochiq marshrut,
  tenant yo'q). GET `hub.verify_token` ni tekshirib `hub.challenge` ni
  qaytaradi; POST `X-Hub-Signature-256` ni XOM tanadan tekshiradi
  (`main.ts` → `rawBody: true`; JSON qayta yozilsa imzo mos kelmaydi),
  logga faqat TUZILISH (`describeWebhook` — matn yozilmaydi), so'ng
  `InstagramInboxService.handleWebhook`.
- **Korxona ulashi** (`InstagramConnectService`, faqat rahbar): «Sozlamalar →
  Instagram» (`InstagramConnectTab`) → `POST /instagram/connect-url`
  (imzolangan `state`: korxona + xodim, 15 daqiqa) → Meta oynasi →
  `/integrations/instagram/callback` (`InstagramCallbackPage`, kod bir
  martalik) → `POST /instagram/connect`: token SHIFRLANIB
  `company_instagram_accounts` ga, har hisob `subscribed_apps`
  (`messages`) ga obuna. Boshqa korxonaga ulangan hisob o'tkazib yuboriladi
  (faol hisob platformada bitta — qisman unikal indeks). Uzish — obunani
  olib, `disconnected_at` (suhbatlar qoladi). Meta xatosi `last_error` da.
- **Direct → murojaat** (`InstagramInboxService`): xabar `instagram_messages`
  ga (`mid` unikal — Meta 36 soatgacha qayta yuboradi), shu IGSID + hisobning
  OCHIQ murojaatiga, bo'lmasa yangi `source = 'instagram'` murojaat (qulf
  `ig:korxona:hisob:igsid`). Echo (biz Instagram ilovasidan yozgan javob)
  murojaat OCHMAYDI, birinchi bog'lanishni yozadi. Xabar
  `instagram_request` (yangi) / `instagram_message` (o'sha murojaatga,
  10 daqiqada bir).
- **Instagram yuboruvchisida TELEFON yo'q** (qaror 2026-11-19): murojaat
  ODAMSIZ ochiladi (`instagram_username`, `instagram_sender_id`); oldingi
  murojaatda odam bog'langan bo'lsa o'sha odam. Operator raqamni yozsa
  (`POST /order-requests/:id/phone`, `attachPhone`) odam topiladi yoki
  yaratiladi (manba INSTAGRAM). «Kelishildi» raqamsiz BOSILMAYDI — aks
  holda buyurtma ochilgach murojaat yopilmasdi.
- **Javob — murojaat kartasidan** (`InstagramChatPanel`,
  `GET|POST /order-requests/:id/instagram`): faqat mijozning oxirgi
  xabaridan keyingi 24 soat ichida (`replyWindowOpen`; `HUMAN_AGENT` 7 kun
  ATAYLAB ishlatilmaydi), ≤ 1000 bayt; yopiq oynada sababi ekranda.
- **Nashr qilinmagan ilovaga haqiqiy webhook UMUMAN kelmaydi** (Tester
  hisobdan ham) — faqat panel «Test» i. Ilova 2026-11-19 nashr qilingan,
  ochiq sahifalar `/privacy`, `/data-deletion` (uz/ru/en, `?lang=en`).
  Har korxonaning Instagram ilovasida «Ulangan vositalar → Xabarlarga
  ruxsat berish» yoqilishi SHART — busiz Direct kelmaydi (jonli sinovda
  oxirgi to'siq shu edi). Boshqa korxonalar uchun Advanced Access (App
  Review + biznes tasdig'i) hali olinmagan.
- Super admin «Meta (Instagram)» tabida «Oxirgi webhook xabarlari»
  (`MetaWebhookJournal`, XOTIRADA, oxirgi 20, matnsiz) — server jurnalisiz
  «Test keldimi, imzo to'g'rimi».
- **AI agenti** (`InstagramAiAgentService`, qoidalar sof —
  `instagram-ai-rules.ts`; foydalanuvchi bilan kelishilgan 2026-11-19):
  `companies.instagram_ai_enabled` (standart o'chiq, Telegram AI'dan
  ALOHIDA, «Sozlamalar → Instagram»). Model, qoidalar, tekshiruv va sarf —
  Telegram AI bilan BIR (`CustomerBotAiBridge`, ma'lumot
  `CustomerBotAiReplyService.instagramFacts`, prompt `channel:
  'instagram'` — tugma/karta yo'q, tafsilotni birma-bir so'raydi, so'ng
  telefon). Telefonni SERVER mijoz xabaridan topadi (`findUzPhone` →
  `attachPhoneFor`), qoralama faqat bo'sh murojaat maydoniga. Ketma-ket
  xabarlarga 4 s kutib bitta javob, fonda (webhook kutmaydi). AI javobi
  `instagram_messages.by_ai`; echo matn bo'yicha ham tanilib AI'niki
  qoladi. **Operator shu murojaatga yozsa (Cleanet'dan yoki Instagram
  ilovasidan) yoki «AI'ni to'xtatish» ni bossa AI JIM; «AI'ga qaytarish»
  (`POST /order-requests/:id/instagram/ai`, `ai_resumed_at` / `ai_paused_at`)
  bilan qaytadi — undan oldingi operator xabarlari hisobga olinmaydi, javobsiz
  mijoz xabari bo'lsa AI darhol javob beradi, operator yozgan oxirgi 3 xabar
  AI ma'lumotida (`operatorSaid` — zid gapirmasin). Avtomatik qaytish ATAYLAB
  yo'q (operator «hozir aniqlab aytaman» deb ketgan bo'lishi mumkin).**
  Yozishma kun bo'yicha ajratilgan (kun scroll'da tepada yopishadi), xabarda
  faqat soat (`businessDayKey`, `formatTimeOfDay`), chiquvchida ✓ / ✓✓
  (`read_at`). Instagram yuboruvchisi chegarasi — ulangan mijozniki (20),
  mehmonniki (5) EMAS. AI javob bermasa sababi yozishmada (`aiIssue`,
  texnik tafsilot faqat rahbarga) va operatorga «yana yozdi» xabari boradi
  (`handlesAlone`); shablon ketma-ket takrorlanmaydi. Profil surati
  (`instagram_profile_pic`, Meta havolasi — suhbat ochilganda sutkada bir
  yangilanadi).
  **Xotira — Instagram yozishmaning O'ZIDAN** (`conversationMemory`: 7 kun,
  20 xabar, operator xabarlari «(Operator)» bilan; bridge `history` /
  `customerText`) + murojaatda yig'ilgani (`requestSummary`) + `continuing`
  (qayta salomlashmaydi). AI jurnali (2 soat, 3 savol) faqat Telegram'da —
  jonli sinovda zayavka qoldirgan mijozga AI qayta tanishtirgan edi. Telefon
  har xabarda qaraladi: mijoz tuzatsa almashtiriladi (shu murojaat yaratgan
  buyurtmasiz odamning raqami), AI'ga haqiqiy raqam beriladi, «yangiladim /
  qayd etdim» da'vosi `DONE_CLAIM_RE` bilan rad etiladi.
  Mijoz odam so'rasa / model yiqilsa / chegara — `ai_handoff_at` +
  `instagram_ai_handoff` xabari va kartada «Operator kerak», lekin bu
  faqat BELGI: AI suhbatni davom ettiradi (dastlab jim bo'lardi — jonli
  sinovda chegirma so'ragan mijoz «nega jim bo'lib qoldingiz?» deb qolgan).
  Model yiqilsa mijozga BIR marta shablon («operatorga yetkazdim»).
  Instagram uchun alohida USLUB qoidalari (`INSTAGRAM_ORDER_RULES`:
  salom faqat birinchi javobda, avval javob keyin bitta savol, narx
  e'tirozida tushunish + qiymat + davom). Mijoz «Ko'rildi» va «yozmoqda…»
  ni ko'radi (`senderAction`), Cleanet'da «AI yozmoqda» (`aiTyping`) va
  «Ko'rildi» (`messaging_seen` → `instagram_messages.read_at`; obuna
  maydoni deploy'da o'zi yangilanadi, Meta panelida ham `messaging_seen`
  yoqilishi kerak). AI faol paytda «mijoz yana yozdi» xabari operatorga
  ketmaydi. AI javobi birinchi bog'lanish (`first_contact_at`) sanalmaydi.
  Migratsiyalar `1793440000000`, `1793450000000`, `1793460000000`,
  `1793470000000`.
Guardlar: `modules/meta/meta-webhook-rules.spec.ts`,
`modules/meta/instagram-inbox.int.spec.ts`.

## Mijoz botida AI — faqat GAPIRADI, hech narsa yozmaydi

Foydalanuvchi bilan kelishilgan (2026-11-13). 1-bosqich (erkin matnga
javob) va 2-bosqich (suhbatdan buyurtma so'rovi) QILINGAN. 3-bosqich (jonli
operator chati) — foydalanuvchi «hozircha qilma» degan (2026-11-14).
- **2-bosqich — qoralama, MAVJUD tasdiqlash kartasi.** `intent = order` va
  mijoz ulangan bo'lsa model `order*` maydonlarini qaytaradi, server
  tekshiradi (`judgeOrderPrefill`: xizmat katalogda va o'sha turda; «bugun /
  ertaga» mijozning O'Z so'zida — `TODAY_RE`/`TOMORROW_RE`; manzil mijoz
  yozgan matnning ICHIDA, aks holda tashlanadi), bot esa
  `TelegramCustomerFlowService.startOrderFromAi` → `askConfirm` — oddiy
  oqimning kartasi va to'siqlari (buyurtma o'chiq, to'silgan chat, ochiq
  so'rov). Yuborish faqat «Yuborish» bilan, `submit` orqali. **Istakning
  o'zi karta EMAS** (foydalanuvchi rad etgan, 2026-11-18: «gilam
  yuvdirmoqchi edim» ga AI «nechta?» deb so'rab turib karta chiqarardi):
  karta faqat mijoz OCHIQ so'raganda («olib keting», «rasmiylashtiring»,
  oxirgi xabar «ha» — `ORDER_GO_RE` / `ORDER_YES_RE`) yoki xizmat aniq VA
  tafsilot aytilganda (son/o'lcham, manzil, kun). Aks holda AI bitta savol
  beradi, ostida «Buyurtma berish» tugmasi; matn «tayyorladim» desa —
  `order_text` bilan qayta yozdiriladi. Izoh — mijozning shu suhbatdagi
  xabarlari (`orderComment`, salom va «ha» siz; javob olmagan savollar ham —
  `customerWords`), oxirgisi emas. Saqlangan joy kartada manzil matni
  bilan. Tafsilot = o'lcham yoki SON («2 ta»), har qanday raqam emas
  («soat 18»). Kun mijozning oxirgi xabaridan ham («ertaga» — model
  'agree' desa ham). Karta ochiq turganda yozilgan «ha», «yuboring»,
  «да» — «Yuborish» bosilgani (`confirmByText`, `CONFIRM_YES_RE`):
  ilgari matn AI ga ketib, yana yangi karta chizilardi.
- **Jonli suhbat sinovi — `npm run ai:dialogs`** (`backend/scripts/customer-bot-dialogs.ts`,
  `-- --only <nom>`): haqiqiy model bilan ko'p qadamli ssenariylar (istak →
  tafsilot → «ha», narx, rus/kirill, shikoyat, manipulyatsiya, ochiq so'rov,
  har xil o'lcham), `CustomerBotAiReplyService.reply` orqali; oylik $
  chegarasi sinovda o'chiriladi, chatlar `__eval_` — oxirida o'chadi.
  Prompt yoki model o'zgarsa ishga tushirib suhbatni O'QIB tekshir.
  2026-11-18 sinovida topilib tuzatilgan: har xil o'lchamlar bitta o'lcham ×
  son bo'lib hisoblanardi (`sizes` → `parts`, «3 × 4 + 2 × 3 = 18 m²»; har
  o'lcham mijoz so'zida bo'lmasa yoki oxirgi xabardagi o'lcham hisobda
  bo'lmasa hisob tashlanadi — `groundedEstimate`); «qabul qildik» yolg'on
  da'vosi (`claim` — faqat so'rov oti / 1-shaxs fe'li; «Buyurtma qabul
  qilindi» — HOLAT nomi, o'tadi); ochiq so'rovli mijozdan qayta savol
  (`open_request`); operator izohi ikki marta; «robotmisan?» ga «yo'q» —
  endi HALOL «AI yordamchiman». Ikkalasi ham `CUSTOMER_AI_RETRYABLE`. Manzil yozilmasa kartadagi saqlangan joy. Mehmon —
  oddiy oqim (kontakt). Ikkinchi yangi oqim YOZILMAGAN — ataylab.
- **Mijoz AI borligini qayerdan biladi** (`aiChatOn` = sozlama VA super
  admin o'chirgichi): yozish maydonidagi «Savolingizni yozing…»
  (`input_field_placeholder`, eng ko'rinadigan joy), salomlashuv, «Bog'landingiz»
  va «Yordam» da MISOLLI qator (`aiHintLine`). /start dan keyin raqam
  kutilayotganda raqamga o'xshamagan matn — AI javobi («raqam noto'g'ri»
  emas). AI o'chiq korxonada hech biri chiqmaydi.
- Gemini 3 da `lowThinking` (`thinkingLevel: low`) — o'lchangan: o'ylash
  tokeni ~3 marta kam, javob tezroq; 2.x modelga yuborilmaydi (400).
- Kirish — `TelegramCustomerBotService.answerFreeText`: tugma, buyruq va
  oqim bo'lmagan matn. AI o'chiq / kalit yo'q / javob rad etildi — eski
  «Tushunmadim». Sozlama `customer_bot_settings.ai` (`enabled`, standart
  O'CHIQ — pul; `faq`), «Sozlamalar → Mijoz
  boti → AI javoblari» (`CustomerBotAiCard`). Super admin `ai_enabled` ustun.
- **Modul aylanasi:** bot moduli `AiAssistantModule` ni import qila OLMAYDI
  (davomat/obuna → `CompaniesModule` → `TelegramBotModule`). Yo'nalish
  teskari: `CustomerBotAiModule` ishga tushganda `CustomerBotAiBridge` ga
  o'zini yozadi. Bot tomoni (`customer-bot-ai-reply.service.ts`) ma'lumot
  yig'adi va javobni chizadi, AI tomoni (`modules/customer-bot-ai`) —
  chegara, xotira, model, tekshiruv, sarf, jurnal.
- **Ma'lumotni kod beradi** (`factsText`): korxona, katalog, va FAQAT shu
  chatga ulangan mijozning ochiq buyurtmalari/qarzi (matnlar bot bilan bir
  manbadan). Mehmonga shaxsiy ma'lumot yo'q. Shuningdek: hozirgi Toshkent
  vaqti va «hozir ochiqmi» (`tashkentNowText`, `customerSchedule` — pastda),
  xizmat
  hududi radiusi (faqat ishlaydigan hudud), to'lov usullari, korxonaning o'z
  matni (salomlashuv + bot tavsifi, `aboutText`; aksiya faqat shundan
  aytiladi) va har ochiq buyurtmaning vaqti — bot kartasidagi qator bilan
  BIR manba (`customerScheduleFact`). Xizmat haqida (nima kiradi, dog',
  quritish) AI faqat ikki manbadan gapiradi: xizmat TAVSIFI
  (`services.description`, «Xizmatlar» formasida, migratsiya
  `1793350000000`) va korxonaning SAVOL-JAVOBLARI (`customer_bot_settings.ai.faq`,
  ≤ 30 ta, bitta tilda — model o'giradi; «Mijoz boti → AI javoblari»
  kartasida). Ularda yo'q savol — «operator aniqlaydi».
- **Javob tili — mijoz XABARIDAN, bot tilidan emas** (`detectReplyLang`:
  rus, o'zbek lotin, o'zbek KIRILL — ў/қ/ғ/ҳ va so'zlar bo'yicha; harfsiz
  xabarda suhbatdagi oldingi xabar, keyin bot tili). Boshqa yozuvdagi javob
  rad etilib qayta yoziladi (`language`). Karta va tugmalar javob tilida
  (`withBotLocale`); o'zbek kirillda karta lotinda qoladi (bot matnlari
  faqat uz/ru). Ilgari ruscha yozgan mijozga o'zbekcha javob berilardi.
- **Dam olish kuni ham so'rov QABUL QILINADI — mijozga bugun nima
  bo'lmasligi va eng erta qachon aytiladi** (foydalanuvchi bilan kelishilgan,
  2026-11-17). Jadval BITTA sof funksiyada — `common/settings/customer-schedule.ts`
  → `customerSchedule`, lekin IKKI savol ALOHIDA: (1) OPERATOR qachon javob
  beradi — bot ish vaqti (`customer_bot_settings.hours`), bayramda yopiq
  (`openNow`, `next`, sabab `closedReasonText`, jumla `operatorCallText` —
  soatsiz ham grammatik); (2) OLIB KETISH qaysi kun mumkin — sex kalendari
  (`attendance_rules.workDays/holidays`; `canToday` / `canTomorrow` /
  `earliestPickup`, izoh `pickupLimitText`). Birlashtirilsa operator yakshanba
  ishlaydigan, sex dam oladigan korxonada «yopiq» deyilardi. Biri kiritilmagan
  bo'lsa ikkinchisidan; ikkalasi ham yo'q — noma'lum, hech narsa taqiqlanmaydi.
  Qo'llanadi: «Qachon?» qadami (bo'lmaydigan kun tugmasi YO'Q, nega va eng
  erta kun izohda, «Ertaga (dushanba)»), «So'rov yuborildi» xabari, «Aloqa»
  dagi «hozir ochiq», AI ma'lumoti (`closedNote`, `pickupNote`; «so'rov HOZIR
  HAM qabul qilinadi») va so'rovning o'zi: bo'lmaydigan kun (eski tugma,
  Kabinet, AI qoralamasi) `CustomerBotRequestService.submit` da `feasibleWhen`
  bilan «qo'ng'iroqda kelishiladi» ga tushadi. AI raqam tekshiruvida hozirgi
  vaqt qatori manba EMAS («14:20» da «20% chegirma» o'tmasin). Yangi joyda
  «hozir ochiqmi» kerak bo'lsa SHU funksiyani chaqir, `isWithinCustomerHours`
  emas (u bayram va sex kalendarini bilmaydi). Kabinet formasi hali «Bugun»
  ni yashirmaydi — server tushiradi. Savol-javoblarni bilmaydigan eski mijoz
  saqlasa `keepStoredFaq` saqlanganini qoldiradi.
- **Narx — Air Canada qoidasi** (bot aytgani korxona va'dasi): model summani
  YOZMAYDI, faqat `estimateServiceId` + o'lcham qaytaradi, summani server
  hisoblaydi (`estimateTotal`) va «yakuniy summa o'lchangandan keyin»
  kartasi qo'shiladi. Javobdagi har raqam ma'lumotda yoki mijoz xabarida
  bo'lishi shart (`ungroundedNumbers`), havola rad — aks holda shablon.
  Ruxsat manbalari: ma'lumot, mijoz xabari, mijoz sonlaridan HISOBLANGAN
  ko'paytma (`derivedCustomerNumbers`: «3×4» → 12 — ilgari «3 × 4 = 12 m²»
  javobi rad etilardi; javobda faqat `m²` yonida, aks holda «2 ta 3×4»
  savolida «24 soat» va'dasi o'tardi) va shu suhbatdagi avvalgi javoblarimiz
  (jurnalga server taxmini bilan yoziladi — `historyAnswerText`). Katalog
  narxi bilan ko'paytma (jami summa) KIRMAYDI. Rad etilsa model BIR marta
  sababi bilan qayta yozadi (`retryInstruction`, jami 45 s —
  `CUSTOMER_AI_TOTAL_BUDGET_MS`), jurnalda `retried: …`.
  Chegirma, aniq sana — taqiq (prompt) va raqam tekshiruvi ushlaydi.
- **Tugmani server qo'yadi** (`intent` → `ai:*` callback → MAVJUD bo'lim:
  buyurtma, narxlar, aloqa, buyurtmalarim, hisobim — to'lov o'sha yerdagi
  `resolvePayLink` dan). «Operator» — «Aloqa» tugmasi VA
  2026-11-22 dan murojaatga «Operator kerak» belgisi + mas'ulga xabar
  (pastda «Sotuvchi agent»; ilgari navbatga yozilmasdi).
- Chegara (kodda, siljuvchi 24 soat, `customer_bot_ai_messages` dan): chat
  20, mehmon 5, korxona 400 — chat chegarasiga faqat JAVOB OLGAN savol
  (`answered`) sanaladi, yiqilgan/rad etilgani mijozni yemaydi; korxona
  chegarasi har model chaqiruvini sanaydi; chatda jami urinishlar ham
  chegara × 3 bilan cheklangan (`CUSTOMER_AI_ATTEMPTS_FACTOR`). «Yozmoqda…» javob tayyor
  bo'lguncha har 4 s qayta yuboriladi (`AI_TYPING_REPEAT_MS`).
  Cleanet kalitida oylik $ tugasa to'xtaydi.
  Sarf `ai_usage_days` da `AI_CUSTOMER_BOT_USER_ID` qatori
  (`recordCustomerBot`) — xodimlar ro'yxatiga kirmaydi, rahbarga «Mijoz
  boti» qatori. Jurnal — xotira (oxirgi 3 savol, 2 soat) va 30 kunlik iz.
  Javob keshlanmaydi.
- **Kutish 30 s** (`CUSTOMER_AI_TIMEOUT_MS`, `LlmGenerateInput.timeoutMs`):
  Gemini JSON standarti 12 s o'ylovchi modelda uzun o'zbekcha javobga
  yetmasdi — production'da HAR savol «Tushunmadim» bo'lgan. Raqam
  tekshiruvi bosh nollarni e'tiborsiz qoladi (`9:00` = `09:00`).
- **Sabab ko'rinadi** (`customer_bot_ai_messages.detail`, `GET
  /customer-bot-ai/recent`, kartada «Oxirgi savollar»): AI javob bermagan
  har savol sabab kodi bilan (`model:`, `numbers:`, `config:`, `budget:`,
  `facts:`) — serverga kirmasdan topiladi. Ro'yxat bo'sh qolsa — AI umuman
  chaqirilmagan (sozlama). Xato matnida `key=` yashiriladi.
- Jonli sinov production'da (lokal Gemini kaliti bepul, kvotasi tugagan);
  Gemini JSON chaqiruvi endi `maxOutputTokens` ni hisobga oladi (512 da kesilardi).
Guard: `modules/customer-bot-ai/customer-bot-ai-rules.spec.ts` (summa
serverda, asossiz raqam rad, mehmon doirasi, tugmalar, servis faqat o'z
jurnaliga yozadi).
**Sotuvchi agent — ikkala kanalda bir xil (2026-11-22 tahlili).**
- USLUB (`salesStyleRules`) endi Telegram'da ham: avval javob, keyin BITTA
  savol/taklif bilan buyurtma tomon; bir xil taklif ketma-ket takrorlanmaydi;
  e'tirozda tushunish + afzallik; ikkilanishda bosimsiz; boshqa xizmatni
  suhbatda bir marta taklif qilish mumkin. Ilgari faqat Instagram'da edi.
- **«Operator kerak» Telegram'da ham** (`TelegramChatService.handOff`,
  xabar `bot_ai_handoff` — mas'ulga / `forLead`, savol matni bilan):
  AI niyati `operator` (chegirma, shikoyat, bilmaydi), chegara yoki javob
  bera olmasa. Ilgari AI «operator aniqlab beradi» derdi-yu, hech kimga
  xabar bormasdi va murojaat «AI gaplashyapti» da qolardi. Belgi AI'ni
  TO'XTATMAYDI (Instagram qoidasi), `failed`/`limit` keyingi yaxshi
  javobda tozalanadi (`clearAiFailure`).
- **Belgi = «Javob kutmoqda»** (`aiHandoffWaitingSql`, ikkala kanal, AI
  keyin yozgan bo'lsa ham): tugaydi — operator yozsa (belgi tozalanadi),
  belgidan keyin `first_contact_at` / `handled_at`, «AI'ga qaytarish».
  «Olish» tugatmaydi. AI faol bo'lgani uchun avtomatik taqsimlashga
  tushmaydi (u AI suhbatini olmaydi). Javobda `aiHandoffAt` endi yuqori
  darajada (bot ham), ekran `requestState` shundan o'qiydi.
- **Telegram xotirasi — yozishmadan** (`telegram_chat_messages`, 7 kun / 20
  xabar, `buildChatMemory` — Instagram bilan BIR funksiya): operator
  xabarlari «(Operator)» bilan, `operatorSaid`, `continuing` (qayta
  salomlashmaydi). Ilgari AI jurnalidan 2 soat / 3 savol edi. Yozishma
  bo'lmasa — eski jurnal yo'li.
- **Murojaat faqat kerak bo'lsa** (rahbar tanlagan, 2026-11-22;
  `leadNeedOf`): `sales` — buyurtma niyati, narxlar, taxmin, qoralama;
  `human` — operator niyati, AI javob bera olmadi, chegara, AI o'chiq;
  qolgani (buyurtma holati, to'lov, aloqa, salom, «rahmat») — murojaat
  OCHILMAYDI. Ilgari har erkin xabar (`chat.inbound`) murojaat ochardi: xizmat
  savoli voronkaga «keldi» bo'lib tushar va 3 kundan keyin «bog'lanib
  bo'lmadi» — yo'qotilgan lead bo'lib yopilardi. Yozishma baribir saqlanadi
  (`request_id` bo'sh); murojaat keyin ochilsa 7 kunlik murojaatsiz xabarlar
  unga biriktiriladi. Ochiq murojaat bo'lsa yangi xabar avvalgidek unga.
- **Xizmat savolida AI ishni o'zi hal qiladi:** holat va vaqt ma'lumotdan,
  to'lamoqchi bo'lsa «Hisobim» emas DARHOL to'lash tugmalari
  (`flow.payButtons` — «Hisobim» bilan bir qoida, ≤ 3 ta, `pay:` yo'li);
  summasi yakuniy bo'lmagan buyurtma (`payable: false` — `PAYABLE_STATUSES`
  dan tashqari) uchun «o'lchanmoqda, to'lov keyin», onlayn to'lov faqat
  yakuniy summaga. Ochiq buyurtmasi yo'q mijozdan buyurtma raqami
  so'ralmaydi (boshqa raqam bilan bergan bo'lishi mumkin — operator).
  Ma'lumotda yakunlangan buyurtmalar soni — yangi / qaytgan / doimiy mijoz
  (`completedOrders`). Ichki atamalar («tizimda qayd etilgansiz») aytilmaydi.
  Javobdagi «#12» / «№12» — «№ 12» ga keltiriladi. Hozirgi vaqt raqam
  manbai (foiz/muddatni baribir oqlamaydi).
- **Yangi odamning savoli — sotuv** (`leadNeedOf` → `existingCustomer`,
  `isExistingCustomer`): buyurtmasi yo'q odamning oddiy savoli («gilam
  yuvasizlarmi?») ham lead — ilgari faqat narx/buyurtma sanalib, bunday
  potentsial mijoz izsiz yo'qolardi. Salom / rahmat (`SMALL_TALK_RE`) va
  mehmonning «buyurtmam qayerda?» si — lead emas.
- **Instagram ham shu qoidada** (`InstagramAiAgentService.claimLead` /
  `dropIfNotLead`). Tuzilma sababli murojaat qatori birinchi DM'da ochiladi,
  lekin AI yoqiq va matn bo'lsa «yangi murojaat» xabari KECHIKTIRILADI:
  AI javobidan keyin — sotuv bo'lsa `instagram_request` (inbox'ning
  `notifyNewLead`, bir marta, kalit `igLead:<id>`), odam kerak bo'lsa
  `handOff`. Lead bo'lmagan, odam tegmagan murojaat (raqam, reklama, xizmat,
  manzil, izoh, mas'ul yo'q) O'CHIRILADI, yozishma `request_id` siz qoladi va
  keyingi murojaatga biriktiriladi (`store`). Mijoz raqam yozsa yoki
  reklamadan kelsa — lead. AI o'chiq yoki faqat rasm — avvalgidek darhol.
- **Instagram'da to'lov HAVOLASI** (tugma yo'q): `pay` niyatida server
  javob ostiga «To'lash № N · summa: <havola>» qo'shadi
  (`CustomerBotAiReplyService.payLinks` → `payButtons` + `resolvePayLink`,
  botdagi bilan bir qoida, ≤ 3 ta). Model havola yozmaydi (rad).
- Bir xil taxminiy narx kartasi qayta chiqmaydi (`notRepeated` — oldingi
  javobda o'sha hisob bo'lsa). «Sexda yuvamizmi yoki olib ketamizmi?»
  savoli taqiqlangan (bu bitta narsa).
- **Ochiq so'rovni AI BILADI** (`openRequest`, `requestFactsText`): nima
  yuborilgan (xizmat, tur, kun, manzil, izoh), qachon («18-noyabr 10:20» —
  `tashkentWhenText`) va holati (operator hali qo'ng'iroq qilmagan /
  N marta javob bo'lmadi / gaplashgan / qayta qo'ng'iroq vaqti). Manba —
  o'zi yuborgan (bot, Kabinet / Mini App), bo'lmasa BOSHQA kanaldagi ochiq
  murojaati (qo'ng'iroq, Instagram) — bitta odam, bitta murojaat. Ilgari
  faqat «so'rovi bor» deyilardi va «so'rovim nima bo'ldi?» ga javob yo'q edi.
  Ochiq so'rovda: karta va «Buyurtma berish» tugmasi YO'Q (takror so'rov
  ochardi), «Yuborish ni bosing» — rad (`OPEN_REQUEST_RESEND_RE`), «belgiladim
  / qo'shib qo'ydim» — yolg'on da'vo. Qo'shimcha ma'lumot (intent `order`)
  — mas'ulga `telegram_message` (`reply.hadOpenRequest` → `notifyOperator`),
  ya'ni AI'ning «operatorga yetkazdim» gapi rost.
- **Instagram raqam TUZATISHI — server** (`phoneFromMessage`,
  `findUzPhones`): oxirgi RAD ETILMAGAN raqam («76 emas, 77» → 77; ilgari
  birinchisi — xatosi — olinardi), faqat bo'shliq bilan ajralgan ikki raqam
  ham ajratiladi, qisman tuzatish («uzr, oxiri 77» — faqat tuzatish so'zi va
  ma'lum raqam bilan), bir necha xabar ketma-ket. Raqam HAR kiruvchi xabarda
  yangilanadi (`InstagramAiAgentService.syncPhone`, inbox `afterStore`) —
  operator olgan, AI jim murojaatda ham; ilgari faqat AI javob berganda.
- `ai:dialogs -- --channel instagram` — Instagram agenti yo'li (o'sha
  faktlar, `buildChatMemory`, `instagramReplyText`).
- DeepInfra'ga ULANISH uzilsa (vaqt tugashi emas) bir marta darhol qayta
  urinadi — sinovda birinchi so'rov ~10 s da «fetch failed» bo'lardi.
- **Ketma-ket xabarlar — bitta javob** (`aiBusy`/`aiAgain`, chat bo'yicha,
  jarayon XOTIRASIDA — bitta server): javob tayyorlanayotganda kelgan xabar
  yozishmaga tushadi, so'ng BITTA javob hammasiga (javobsiz xabarlar 15
  daqiqa / 5 tagacha; qolmagan bo'lsa model chaqirilmaydi — `'nothing'`).
  AI javobi suhbatga yozishma O'QILGAN payt bilan yoziladi (`readAt`,
  Instagram'da ham) — aks holda o'ylash paytida kelgan xabar javobdan
  oldinga tushib, javobsiz yo'qolardi. Ilgari har xabarga parallel javob
  ketardi.
- **Kichik sonli va'da ham tekshiriladi** (`promiseNumbers`): foiz va
  muddat yonidagi son (≤ 7 bo'lsa ham) va so'z bilan yozilgani («ikki
  soatda», «пять дней») manbada ham FOIZ/MUDDAT bo'lib turishi shart —
  mijozning «2 ta gilam» idagi 2 «2 kunda tayyor» ni oqlamaydi. Bitta so'z ichida lotin
  + kirill («tumanда») — `language` rad, qayta yozdiriladi.
- Joyida narx: ikkala turdagi xizmatda mijoz «joyida» desa (`orderMode`)
  taxmin joyida narxida.
- `npm run ai:dialogs -- --only <aniq nom>` (masalan `chegirma-etiroz`,
  `xotira-operator`) — endi haqiqiy bot yo'li: xabar `chat.inbound` bilan
  yozishmaga, javob `outboundAi` bilan; «OP: …» qatori — operator xabari.

## «Yo'l» tugmasi — Yandex yoki Google (korxona sozlamasi)

`companies.navigation_app` (`yandex` | `google`, default **`yandex`** —
«defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB istisno,
foydalanuvchi bilan kelishilgan: O'zbekistonda haydovchilar asosan Yandex
ishlatadi; ilgari Google ochilardi). «Sozlamalar → Ish qoidalari», hamma
rolga `/companies/branding` orqali, mijozda `useNavigationApp()`.

Bu Cleanet ICHIDAGI xarita EMAS — u OpenStreetMap'da qoladi. Faqat tashqi
ilovaga HAVOLA, shuning uchun kalit, limit va litsenziya yo'q. Ichki xaritani
Yandex'ga o'tkazish ATAYLAB qilinmagan: tekin Yandex API tijoriy va login
bilan kiriladigan tizimda taqiqlangan, pullik litsenziya ~195 000 ₽/yil,
va har xarita komponenti ikki nusxa bo'lardi.

Havolalar BITTA joyda — `frontend/src/lib/geocode.ts` (`buildRouteLink`,
`buildPlaceLink`, `buildAddressSearchLink`, `buildNavigatorAppLink`; mobil
`~/lib/geocode` orqali o'sha fayl). Mobil ilovada Yandex'da avval
`yandexnavi://` (Navigator), rad etilsa veb havola — `canOpenURL` ATAYLAB
yo'q (iOS'da ro'yxatsiz doim `false`). Guard: `lib/navigation-links.spec.ts`
xodim ekranlarida (web + mobil) qotirilgan Google/Yandex xarita manzilini
rad etadi; mijoz Mini App'i bundan mustasno.

## Haydovchi joyini kuzatish — telefondan, FAQAT yo'lda

Haydovchining joyi uning telefonidagi Cleanet ilovasidan keladi. Mashinaga
o'rnatilgan GPS tracker — alohida manba (pastdagi «Mashinalar»), xarita
ikkalasini birga chizadi. Rahbar/menejer/operator «Operatsiyalar → Logistika → Xaritada»
(`/operations/logistics?view=map`, `DriversMap`) da ko'radi.

**QACHON — «A variant», foydalanuvchi bilan kelishilgan:** faqat haydovchi
YO'LDA bo'lganda — `OrderQueryService.driverRoadOrders` (olib kelish:
`en_route` + `in_van`; yetkazish: `in_van` + `en_route`). Bosqichlar
haydovchi vazifalari bilan AYNAN bir filtrdan (`applyDriverTasksPhaseFilter`)
— ikkinchi qoida yozilsa «Yo'lda» turgan buyurtma xaritada ko'rinmasdi.
«Tayinlangan» kirmaydi. Butun smena («B variant») kerak bo'lsa faqat shu
qaror o'zgaradi. **Sexga TOPSHIRILGAN** (`pending_intake` + `pickup`) va
**«qaytardim»** (`return_handed_at`) buyurtma vazifalar ro'yxatida qoladi
(haydovchi bekor qila oladi), lekin yo'lda EMAS — kuzatuv to'xtaydi va
haydovchi dispetcherga bo'sh ko'rinadi. Ilgari sex qabulni tasdiqlamasa u
abadiy «yo'lda» qolardi (telefon uyda ham kuzatardi). Uzoq kutish —
`stuck_handover`; «signal yo'q» shu qadamlarda chiqmaydi (`isTracked`).

**Haydovchi trackerli mashinada bo'lsa telefon JIM** — joyni tracker beradi
(pastdagi «Bitta haydovchi — bitta joy manbai»).

**Qaror SERVERDA, telefon faqat bajaradi.** Telefon `GET /driver-tracking/me`
so'raydi (45 s, ilovaga qaytganda va har muvaffaqiyatli amaldan keyin);
`POST /driver-tracking/points` yo'lda bo'lmasa YOZMAYDI va `track: false`
qaytaradi — fon vazifasi o'zini to'xtatadi. Yagona istisno: safarning
kechikib kelgan oxiri (oxirgi nuqtadan 20 daqiqa ichida, internet uzilgan
payt) — `acceptTrackBatch`. Qoidalar sof funksiyalarda:
`modules/driver-tracking/driver-tracking-rules.ts` (tozalash, qabul,
masofa — noaniq nuqta va mumkin bo'lmagan sakrash km'ga qo'shilmaydi).
Jadval `driver_location_points` (faqat qo'shiladi), 30 kun saqlanadi
(`purgeExpired`, har kecha).

**Web — brauzerdan, sahifa OCHIQ paytda** (`useWebDriverTracking`, `DashboardLayout`
da; qoidalar sof — `modules/driver-tracking/utils/web-track.ts`). Tracker yo'q va mobil
ilova o'rnatilmagan korxonada ham dispetcher haydovchini xaritada ko'rsin: o'sha
`GET /driver-tracking/me` (45 s), `track` bo'lsa `watchPosition`, nuqta 30 s yoki 50 m
da, navbat 30 s da `POST /driver-tracking/points` ga `source: 'web'` bilan (navbat
≤ 200, internet yo'q bo'lsa qoladi). Ruxsat berilmasa jim. Fon kuzatuvi EMAS — sahifa
yopilsa yoki ekran o'chsa to'xtaydi, shuning uchun nuqta manbasi yoziladi
(`driver_location_points.source`, migratsiya `1793210000000`) va BRAUZER jimligi «signal
yo'q» bermaydi (`lastSeenSource !== 'web'`, `logistics-rules.ts`) — u nosozlik emas.
Guard: `utils/web-track.spec.ts`, `operations/logistics-rules.spec.ts`.

**Mobil** (`features/tracking`): `expo-task-manager` fon vazifasi
(`defineTask` modul darajasida, `_layout.tsx` import qiladi), navbat
AsyncStorage'da (internetsiz yig'iladi), fondagi ruxsatdan OLDIN izoh oynasi.
**Expo Go'da fon vazifasi ishlamaydi** — u yerda faqat ilova ochiq paytda
(`watchPositionAsync`). Haqiqiy ish uchun alohida o'rnatilgan ilova kerak
(Android `.apk`; iOS — Apple Developer hisobi bilan TestFlight/Ad Hoc).
Identifikator `uz.cleanet.app` (o'zgartirilsa o'rnatilgan ilova yangilanmaydi).

**Xaritada holat** — `driverMapState` (web va mobil): `live` (yo'lda, joy
3 daqiqadan yangi), `stale` (joy kelmay qoldi — «N daqiqadan beri»),
`noSignal` (yo'lda, bugun nuqta yo'q), `idle` (yo'lda emas — normal).
Taxmin qilinmaydi. Ro'yxatda e'tibor talab qiladigani tepada. Xarita
yangilanishda SILJIMAYDI (faqat birinchi yuklashda sig'diriladi).
Korxona belgisi mijozlar xaritasi bilan bitta (`components/maps/map-markers.ts`).
**Logistika xaritasi — DISPETCHER ish joyi, xaritasi «Mashinalar» bilan BITTA**
(`DriversMap` → `FleetMap` + `dispatch` qatlami: `MapPerson` — telefondagi
haydovchi, `MapTarget` — buyurtma belgisi, `MapLink` — punktir va masofa).
Avval alohida eski xarita edi va «Mashinalar»dagi yaxshilanishlarning
birortasi (silliq siljish, kartalar, joy nomi, «● Jonli») yo'q edi —
foydalanuvchi rad etgan. Logistikaga xos narsani `dispatch` ga qo'sh,
ikkinchi xarita yozma. Ekranda:
- tepada sonlar (Yo'lda · Bo'sh · Navbatda · Signal yo'q);
- o'ngda ikki tab — «Haydovchilar» (karta: holat, joy nomi, buyurtmalar va
  mijozgacha «3,9 km · 7 daqiqa») va «Navbat» (haydovchiga BERILMAGAN
  buyurtmalar, `pool`; tanlansa eng yaqin bo'sh haydovchilar, yashil
  punktir bilan);
- xaritada tayinlangan buyurtma ko'k «#151», navbatdagisi sariq, shoshilinch
  qizil; yo'ldagi haydovchi → mijoz ko'k punktir.
**Masofa YO'L BO'YLAB** (`RoutingService`, OSRM `table`, BITTA so'rovda butun
matritsa, 3 daqiqa kesh, ~55 m katak; `ROUTING_URL`, bo'sh — OpenStreetMap
ochiq serveri, `off` — o'chiq). Xizmat javob bermasa to'g'ri chiziq ×1,3
taxmini `approx: true` → ekranda «≈». Qoidalar sof — `routing-rules.ts`.
Navbat `OrderQueryService.dispatchPoolOrders` — haydovchi vazifalaridagi
«Navbat» bilan AYNAN bir filtr (`applyDriverTasksPhaseFilter`, `pool`).
Eng yaqinlar — `GET /driver-tracking/pool/:orderId/nearest` (yo'lda
buyurtmasi yo'q, joyi ma'lum haydovchilar; mashinada bo'lsa mashina joyi).
Xarita belgilardan OLDIN yaratiladi (aks holda birinchi chizishda belgilar
tashlanib, 30 s keyin paydo bo'lardi); boshlang'ich sig'dirish sexsiz.
Guardlar: `routing-rules.spec.ts`, frontend `utils/eta.spec.ts`.
**«Hammasini boshqasiga berish»** (haydovchi paneli, `AssignDriverDialog
bulk`, `useHandOffAll`) — mashina buzildi yoki haydovchi ishni davom
ettira olmaydi: berib bo'ladigan HAMMA buyurtma bitta amal bilan tanlangan
haydovchiga (har biri oddiy tayinlash yo'lidan — qoida va jurnal bir xil,
biri yiqilsa qolgani to'xtamaydi, sababi aytiladi). Nima o'tadi —
`canHandOff`: tayinlangan/navbatdagi va olib kelishda «Yo'lda» (gilam hali
mijozda). MASHINADAGI gilam o'tmaydi — u jismonan shu mashinada; oynada
«Mashinada qoladi: #…» deb aytiladi. «Yo'lda» buyurtma boshqasiga
berilsa holat `pending` ga qaytadi va `pickup_en_route_at` tozalanadi —
yangi haydovchi o'zi «Yo'ldaman» bosadi (aks holda u bosmagan safar va
«bir vaqtda bitta mijoz» to'sig'i uning nomiga tushardi).
Logistika xabari kalitlari HODISANI aniqlaydi (`logisticsAttentionClaimKey`,
kalit bazada tozalanmaydi): haydovchi holati — kuniga bitta, buyurtma —
bosqichi bilan, «to'xtashdan qaytmadi» — to'xtash boshlangan vaqt bilan.
Ilgari kalit faqat `driverId` edi va «joy kelmayapti» har haydovchiga
umrida bir marta ketardi.
Guardlar: `driver-tracking/driver-tracking-rules.spec.ts`,
frontend `modules/driver-tracking/utils/driver-freshness.spec.ts`.

### Mashinalar — GPS tracker, 24 soat

Zanjir: tracker (SIM, 4G) → **Traccar** (`deploy/docker-compose.yml`,
`deploy/traccar.xml`; port 5013 — H02, SinoTrack ST-901) → ichki tarmoqdan
`POST /vehicle-tracking/traccar` (JSON forwarding, sir `X-Tracker-Secret` =
`TRACKER_SECRET`) → `vehicles` (`last_*` — oxirgi joy) +
`vehicle_location_points`. Protokolni o'zimiz yozmaymiz: Traccar 200+
qurilmani tushunadi, boshqa marka olinsa kod o'zgarmaydi. Traccar'da
qurilmani qo'lda ro'yxatga olish shart emas (`registerUnknown`) — mashina
Cleanet'da `tracker_id` (yorliqdagi «ID») bo'yicha topiladi, notanish
tracker jim tashlanadi. `TRACKER_SECRET` bo'sh bo'lsa nuqta qabul
qilinmaydi va oyna «serverda yoqilmagan» deydi.

- **«Faqat yo'lda» qoidasi bu yerga TAALLUQLI EMAS** — tracker odamni emas,
  korxona mulkini kuzatadi va 24 soat ishlaydi (foydalanuvchiga tavsiya
  qilingan; boshqacha so'ralsa qaror `liveRows` da).
- **Tracker IXTIYORIY va mashinaning maydoni EMAS** — o'rnatish yozuvi
  (`vehicle_trackers`, `VehicleTracker`: qurilma ID, SIM raqami,
  `installed_at` / `removed_at`). Ochiq qator — hozir o'rnatilgani; tracker
  almashtirilsa yoki yechilsa eski qator yopiladi (tarix qoladi), oxirgi
  joy tozalanadi. Bitta qurilma platformada bitta ochiq qator (unikal
  indeks). Traccar nuqtasi OCHIQ o'rnatish orqali mashinaga yoziladi —
  yechilgan qurilmaniki qabul qilinmaydi. **Trackersiz mashina — oddiy
  holat** (`noTracker`): xaritada yo'q, ro'yxatda «Trackersiz», haydovchi
  navbati ishlaydi, «Diqqat kerak» ga KIRMAYDI. «Ulanmoqda» (tracker bor,
  signal yo'q) birinchi sutkada ham oddiy (`TRACKER_CONNECT_GRACE_MS`),
  undan keyin diqqat. Avval trackersiz mashina «diqqat» sanalardi —
  foydalanuvchi buni tartibsizlik deb ko'rsatgan. Holat qoidasi va filtr
  sanog'i bitta joyda (`vehicle-status.ts`).
- **Tracker beradigan ma'lumot — ikki yo'nalish.** (1) Joy
  (`POST /vehicle-tracking/traccar`): joy, tezlik (uzel → m/s), yo'nalish,
  ACC, zaxira batareya %. (2) HODISA (`POST /vehicle-tracking/traccar/event`,
  Traccar `event.forward`, o'sha sir): `vehicle_events` jurnaliga —
  `powerCut` (kimdir trackerni o'chirgan bo'lishi mumkin), `sos`,
  `overspeed`, `vibration`, `lowBattery`, `offline` / `online`
  (`parseTraccarEvent`, `VEHICLE_EVENT_KINDS`). O't oldirish va harakat
  hodisalari ATAYLAB yozilmaydi — ular nuqtalardan hisoblanadi.
  Qurilma holati tracker yozuvida (`last_message_at`, `offline_since`,
  `power_cut_at`, `battery_level`) va panelning «Qurilma» bo'limida
  ko'rinadi. Hodisalar dalil sifatida 365 kun saqlanadi, nuqtalar 30 kun.
  Kunlik hisob nuqtalardan (`drivingStats`: yurgan / SALT turgan / dvigatel
  daqiqalari, ACC ulanmagan trackerda `null` — «0» yolg'on bo'lardi;
  `findStops`: ≥5 daqiqalik to'xtashlar, kam yuborilgan bo'shliq ham
  to'xtash ichida) — `history` javobida `stats`, `stops`, `events`.
  Xabarlar — pastdagi «Mashina xabarlari va qoidalari».
- **Mashina panelida KUN** (`VehicleDaySection`): ‹ Bugun › bilan 30 kungacha
  orqaga (`VEHICLE_HISTORY_DAYS` — nuqtalar shuncha saqlanadi), to'rt raqam
  (yurgani, yo'lda, SALT turish — 30 daqiqadan oshsa sariq, dvigatel) va
  XRONOLOGIYA: safar («08:05–08:42 · 11,8 km · eng yuqori 72 km/soat»,
  `findTrips` — to'xtashlar orasi, 0,3 km dan qisqasi emas), to'xtash
  (dvigatel yoniq bo'lsa sariq) va hodisa bitta vaqt chizig'ida
  (`buildTimeline`, umumiy qatlam; «onlayn» qatori ATAYLAB yo'q — u faqat
  oflaynning yopilishi). Xaritada o'sha kunning yo'li, to'xtash («P») va
  hodisa («!») belgilari; kun almashsa xarita yangi yo'lga sig'adi
  (`routeKey`). «Kim haydadi» ham tanlangan kun bo'yicha. Mashina
  almashsa kun bugunga qaytadi.
- **Zaxira telefon XARITADA ham** (`phoneFallback`, `liveRows` →
  `phoneFallbacks`): tracker 15 daqiqa jim qolgan trackerli mashinada
  haydovchi telefonining bugungi oxirgi nuqtasi (tracker nuqtasidan yangi
  bo'lsa) — mashina belgisi o'sha joyda «telefon orqali» yozuvi bilan,
  ro'yxatda «Tracker jim — telefon orqali» (diqqat). Joy qaroridagi BITTA
  funksiya — `vehiclePosition` (ikkala xarita va panel); `v.last` ni
  to'g'ridan-to'g'ri chizma.
- **O'chirish YO'Q — arxiv** (`vehicles.archived_at`, `POST
  /vehicles/:id/archive|restore`): haydovchi navbati yopiladi, tracker
  yechiladi, yo'l va haydovchilar tarixi qoladi. Arxiv — ro'yxat oxiridagi
  «Arxivdagi mashinalar» (`/vehicles/archive`).
- **Huquq — sozlanadigan amal `VEHICLE_MANAGE`** («Mashinalarni boshqarish
  huquqi», default rahbar + menejer, sozlamada operator): qo'shish,
  tahrir, arxiv, haydovchiga berish, qoidalar va mashina xabarlari
  qabul qiluvchilari. Ko'rish — logistikani ko'radiganlar; haydovchi o'z
  mashinasini doim o'zi tanlaydi. To'rt ulash: endpoint
  (`@RequiresAction`), menyu/sahifa (`canManageVehicles`), bildirishnoma
  (`NotificationRecipientsService.vehicleManagers`), AI bilim bazasi.
- **Haydovchi mashinaga DOIMIY bog'lanmaydi — VAQT jurnali**
  (`vehicle_assignments`, `VehicleAssignment`). Bu biznesda bir mashinani
  kun ichida bir necha odam haydaydi, haydovchi kasal bo'lsa boshqasi oladi
  (foydalanuvchi ko'rsatgan); `vehicles.driver_id` maydoni shuning uchun
  olib tashlangan. Ochiq qator (`ended_at IS NULL`) — hozir haydayotgan
  odam; bir mashinada bitta, bir haydovchida bitta ochiq qator (qisman
  unikal indekslar). Almashtirish — `POST /vehicles/:id/driver`
  (`assignDriver`, mashina qulfi ostida): eski qator yopiladi, haydovchi
  boshqa mashinada bo'lsa o'sha qator ham; o'chirilmaydi. Mashina
  panelida «Hozir haydayapti · 10:30 dan beri» + «Almashtirish»
  (`VehicleDriverSection`, mashinani ko'radigan hamma — operator ham) va
  «Bugun kim haydadi»: oraliq, haydovchi, km — kunlik yo'l jurnal bo'yicha
  bo'linadi (`splitRouteByDrivers`); hech kim belgilanmagan paytdagi km
  ALOHIDA sariq qator (ruxsatsiz yurish yashirilmasin). Mashina formasida
  haydovchi maydoni YO'Q.
- **Haydovchi o'zi tanlaydi — «Bugun qaysi mashinadasiz?»** (web VA mobil,
  qoida bitta: `GET|POST /vehicles/mine`, `POST /vehicles/mine/release`).
  Kunning birinchi ISH amalidan keyin (umumiy api qatlamidagi
  `announceWorkStarted` — davomat bilan bir signal) bir marta so'raladi;
  ishni TO'SMAYDI. So'rash qarori serverda (`shouldAskVehicle`): mashina
  bor, ochiq navbat yo'q va bugun javob bermagan (`users.vehicle_answered_on`
  — «Mashinasiz» ham javob, aks holda web va telefonda qayta-qayta chiqardi).
  Oxirgi haydagan mashina oldindan tanlangan (`suggestVehicleId`), band
  mashina ham tanlanadi — kim haydayotgani yoziladi va unga o'tadi;
  «Mashinasiz» (shaxsiy mashina / piyoda) varianti bor — aks holda odam
  yolg'on mashina tanlardi. Tartib umumiy (`orderPickOptions`).
  **Oynalar NAVBAT bilan** (`holdWorkNudge` / `whenWorkNudgeIdle`,
  `work-start-nudge.ts`): davomat oynasi ochiq bo'lsa mashina savoli u
  yopilgach chiqadi — ikkalasi ustma-ust chiqqan bo'lardi. Vazifalar
  ekrani tepasida «Bugungi ishim» — mashina va SAFAR BITTA kartada
  (`MyVehicleStrip` + ichida `DriverTripBar embedded`, web va mobil;
  ilgari ikki alohida panel tepani to'ldirardi). Mashina qatori ixcham
  (nomi, raqami, «08:10 dan beri»), bosilsa VARAQ: «Boshqa mashinaga
  o'tish», «Mashinani topshirish» (tasdiq bilan). Alohida sahifa ATAYLAB
  yo'q — mashina ish boshlanganda so'raladi, sahifaga haydovchi kirmaydi;
  so'rovlar (yuborgan / menga kelgan) kartada doim ochiq. Topshirilmagan navbat
  o'sha kunning OXIRIDA o'zi yopiladi (`closeStaleAssignments`, har 10
  daqiqa) — aks holda ertangi «kim haydadi» yolg'on bo'lardi.
- **Mashina xabarlari va qoidalari** (`VehicleNotifier`, mavzu `vehicles`).
  Auditoriya — `VEHICLE_MANAGE` egalari, OPERATOR EMAS (u mashina haqida
  qaror qilmaydi; foydalanuvchi «nega operatorga?» deb ko'rsatgan).
  - Doim keladi (darajasiz — o'g'irlik/suiiste'mol belgisi):
    `vehicle_power_cut` (Traccar `powerCut` hodisasi, 1 soatdan eski
    hodisa xabar bermaydi) va `vehicle_after_hours`.
  - «Muammo» darajasi (`watch`): `vehicle_offline` (`offline_since`
    1 soatdan oshdi — scheduler har 5 daqiqa, bitta jimlikka bitta),
    `vehicle_overspeed` (+ haydovchining O'ZIGA bajaruvchi nusxasi),
    `vehicle_driver_conflict`.
  - Mashinani boshqa odam olsa (`assignInTx` → `AssignChange`) ajratilgan
    haydovchiga `vehicle_taken`; rahbarlarga FAQAT u yo'lda bo'lsa
    (`driverRoadOrders` > 0) — oddiy almashinuv shovqin bo'lardi. Xabar
    commitdan KEYIN, yiqilsa navbat orqaga qaytmaydi.
  **Qoidalar — korxona sozlamasi, ikkalasi ham standartda O'CHIQ**
  (`companies.vehicle_rules`, `common/settings/vehicle-rules.ts`,
  `GET|PUT /vehicles/settings`, sahifada «Qoidalar» → `/vehicles/settings`,
  `VehicleRulesDialog`): «Ish vaqtidan tashqari harakat» (o'z soati —
  davomatnikidan ATAYLAB alohida: haydovchi ertaroq chiqadi, davomatsiz
  korxonada esa umuman yo'q) va «Tezlik chegarasi» (20–200 km/soat). Hukm
  sof funksiyada (`judgeVehicleFix`, faqat ≥5 km/soat yurganda), tracker
  nuqtasi kelganda (`checkFixAlerts`): 10 daqiqadan eski nuqta xabar
  bermaydi; tezlik — mashinaga 15 daqiqada bitta, ish vaqti — kuniga
  bitta (claim kaliti). Buzilish xronologiyaga HODISA bo'lib ham tushadi
  (`overspeed`, `afterHours` — ikkinchisini tracker emas, Cleanet yozadi).
  **Tezlik oshdi — CHEGARA hodisaga muzlatiladi** (`vehicle_events.detail` =
  o'sha paytdagi `speedLimit.kmh`); ekranda «43 km/soat · chegara 40
  km/soat» (`overspeedText`, web va mobil). Hozirgi sozlamadan olinsa
  chegara keyin o'zgarganda «43 · chegara 70» kabi zid yozuv chiqardi.
  Chegarasi yozilmagan (eski / trackerning o'zi aytgan) hodisada faqat tezlik.
  Mobilda xabar bosilsa o'sha mashina ekrani ochiladi.
  Guard: `common/settings/vehicle-rules.spec.ts`.
- **Oylik HISOBOT — kunlik YIG'INDIDAN** (`VehicleReportService`,
  `GET /vehicles/report?month=`, sahifada «Xaritada | Hisobot» bo'limi →
  `/vehicles/report`, `VehicleReportView`). Joy nuqtalari 30 kun saqlanadi,
  oyning raqami esa undan uzoq kerak — shuning uchun tugagan kun
  `vehicle_day_stats` ga HAYDOVCHI bo'yicha yig'iladi (`driver_id` bo'sh =
  hech kim belgilanmagan): har kecha 01:30 da (tozalashdan OLDIN,
  `materializePending`, oxirgi 2 kun kechikkan nuqtalar uchun qayta) va
  hisobot ochilganda yetishmagan kunlar. Bugun jonli hisoblanadi,
  saqlanmaydi. Bo'lish sof funksiyada (`summarizeDayByDriver`): nuqta o'sha
  paytda haydagan odamga, km va vaqt bo'lak ICHIDA — ikki haydovchi
  orasidagi sakrash hech kimga qo'shilmaydi; jami = qatorlar yig'indisi.
  Hisobot avval XULOSA («3 ta mashina 1 240 km yurdi» + buzilishlar,
  `vehicleReportVerdict`), keyin to'rt raqam va ikki jadval (mashinalar,
  haydovchilar; belgilanmagan km — alohida sariq qator). Salt turish ACC
  bo'lmasa «—». Hisob boshlangan kundan oldingi kunlar taxmin qilinmaydi —
  `dataFrom` aytiladi. Buzilishlar `vehicle_events` dan (365 kun).
  Guardlar: `vehicle-tracking-rules.spec.ts` (`summarizeDayByDriver`),
  frontend `utils/vehicle-report.spec.ts`.
- **Bitta haydovchi — BITTA joy manbai** (`vehicleCoversDriver`,
  foydalanuvchi bilan kelishilgan). Haydovchi ISHLAYOTGAN trackerli
  mashinada bo'lsa (ochiq navbat + oxirgi signal 15 daqiqadan yangi)
  telefon kuzatuvi to'xtaydi: `GET /driver-tracking/me` → `track: false`,
  `POST /driver-tracking/points` yozmaydi. Ikkalasi birga ishlasa xaritada
  bitta odam ikki nuqta, ikki xil km va bekorga o'tirgan telefon bo'lardi;
  tracker ishonchliroq. Telefon — ZAXIRA: mashinasiz haydovchi, trackersiz
  mashina yoki tracker 15 daqiqa jim qolsa (`TRACKER_SILENCE_FALLBACK_MS`)
  o'zi yoqiladi, signal qaytsa o'zi to'xtaydi. Mobil ilova o'zgarmagan —
  qaror serverda. «Telefon va tracker birga yurganini ko'rib taklif
  qilish» ATAYLAB rejadan olib tashlangan: haydovchi mashinasini o'zi
  tanlaydi, taklif esa ikkala manbani doim yoqiq ushlashni talab qilardi.
  Hozir haydayotgan haydovchi xaritada MASHINA orqali ko'rinadi (telefon
  nuqtasi chizilmaydi — bitta odam ikki joyda turardi), buyurtmalari
  mashina qatorida.
- Takror nuqta yozilmaydi (`(vehicle_id, recorded_at)` unikal, `orIgnore`),
  xotiradan kechikib kelgan eski nuqta `last_*` ni orqaga qaytarmaydi
  (`isNewerFix` + bazadagi shart). `valid: false` (GPS joy topmagan)
  yozilmaydi. Tezlik Traccar'da UZEL — m/s ga o'giriladi.
- Holat (`vehicleMapState`): to'xtab turgan mashina kam yuborishi NORMAL,
  shuning uchun «signal uzildi» faqat YURIB turgan mashinada (10 daqiqa),
  «signal yo'q» — bir sutkadan keyin. Taxmin qilinmaydi.
- **Alohida bo'lim — «Operatsiyalar → Mashinalar»** (`/vehicles/:id?`,
  `VehiclesPage`; ko'rish — logistika xaritasini ko'radiganlar, qo'shish va
  tahrir — rahbar va menejer: `canManageVehicles`). Shakl tizimning boshqa
  sahifalari kabi: `PageHeader` + «Mashina qo'shish» tugmasi, to'rtta
  `MetricCard` (Jami / Yuryapti / Turibdi / Diqqat kerak — bosilsa FILTR,
  xarita ham, ro'yxat ham; son va filtr bitta qoidadan —
  `matchesVehicleFilter`), ostida ikki bo'lim — «Ro'yxat | Hisobot» (xarita — «Logistika → Xarita»,
  tizimda bitta). **Ro'yxat — JADVAL** (`VehicleTable`: mashina, holat, kim
  haydayapti, tracker; qator oxirida «⋯» — tahrirlash, tracker biriktirish,
  haydovchini almashtirish, arxivga). Holat va tracker — rangli NUQTA
  (`StatusDot`): jonli holat (harakatda, onlayn, signal kutilmoqda)
  miltillaydi (`animate-ping`, `motion-reduce` da yo'q), muammo sariq va
  qotib turadi; tracker — «● Onlayn / Oflayn» belgisi (`TrackerPill`),
  mashina ikonkasi doira (holat rangida; o'q faqat xaritada), diqqat qatori och
  sariq fonda. Qator bosilsa mashinaning **ALOHIDA
  SAHIFASI** (`/vehicles/:id`, `VehicleDetailPage`: chapda kun yo'li
  xaritada, o'ngda holat, kun hisobi, kim haydayapti, qurilma). Amal
  oynalari BITTA joyda (`VehicleActionDialogs`) — jadval ham, sahifa ham
  shuni ochadi; qo'shish/tahrir, tracker, haydovchi, qoidalar, arxiv —
  DIALOG. **Tahrirlash va tracker — ALOHIDA oynalar:** «Tahrirlash» faqat
  nomi va raqami (`VehicleFormDialog`), «Tracker biriktirish /
  almashtirish» o'z oynasi (`VehicleTrackerDialog`: hozirgi tracker, yangi
  ID va SIM, «Trackerni yechish»). Ilgari ikkalasi bitta oynani ochardi
  (faqat kursor joyi boshqa) — foydalanuvchi «o'z vazifasiga to'g'ri
  yondashmagan» deb rad etgan. Tracker faqat «Mashina qo'shish» da
  ixtiyoriy qadam bo'lib qoladi. Tarixi (uch marta rad etilgan): xarita ichidagi modal; ro'yxat +
  alohida sahifa; xarita + o'ng panel (ro'yxat, mashina va forma bitta tor
  panelda) — «chalkash, hammasini bitta joyga tiqib qo'yibsan, jadval
  bo'lishi kerak». Xaritani asosiy ko'rinishga QAYTARMA — u «Logistika → Xarita» da.
  ikkalasi ham rad etilgan. Holat matni BITTA joyda (`modules/driver-tracking/utils/vehicle-status.ts`:
  `text` — to'liq, `short` — ro'yxat), logistika xaritasi ham shuni
  ishlatadi. Menyu bandi faqat `NavFlags.vehicles === true` — web va mobil
  (`MOBILE_NAV_FLAGS`, `mobile/src/lib/nav.ts`) uzatadi.
- Nuqtalar telefon nuqtalari bilan bir xil 30 kun saqlanadi.
- **Mobil** (`mobile/app/vehicles/`): ro'yxat (xarita + filtr + holat),
  mashina (kun: yo'l xaritada, to'rt raqam, xronologiya; haydovchi va
  «Almashtirish»; qurilma) va oylik hisobot — KO'RISH va haydovchini
  almashtirish. Qo'shish, tahrir, arxiv, qoidalar va tracker ulash
  qadamlari web'da (mobil buni ochiq aytadi). Xarita — WebView ichidagi
  Leaflet (`FleetMapView`, mijoz joyi tanlash bilan bir xil yo'l). Holat
  matni, vaqt va km BITTA umumiy joydan (`modules/driver-tracking/utils/
  vehicle-status.ts` → `vehicleStatus`, `vehicleDurationText`, `kmText`) —
  web va mobil bir mashinani bir xil gapiradi.
- **Traccar bazasi — Postgres**, o'sha serverdagi ALOHIDA `traccar` bazasi
  (`deploy/traccar.xml`, login/parol muhitdan `DATABASE_USER/PASSWORD`).
  Mavjud serverda ikkinchi bazani bir martalik `traccar-db` servisi ochadi
  (bor bo'lsa tegmaydi). Traccar'ning nuqtalari faqat bufer —
  `database.historyDays` = 7, backup'ga kirmaydi; asl nusxa Cleanet
  bazasida. H2 fayli ATAYLAB ishlatilmaydi: o'sib borardi va zaxiralanmasdi.
- **Relay IKKI TOMONLAMA** (`deploy/tracker-relay.mjs`, foydalanuvchi bilan
  kelishilgan): tracker paketi Traccar'ga va `TRACKER_MIRROR` (SinoTrack)
  ga ketadi, IKKALASINING buyrug'i trackerga o'tadi — SinoTrack ilovasidan
  dvigatel, tezlik signali, parol boshqarilaveradi. SinoTrack'dan qilingan
  amal Cleanet jurnaliga yozilmaydi (`onCommandResult` kutilayotgan
  buyruqsiz javobni e'tiborsiz qoldiradi). Manzil trackerning `RCONF`
  javobidan (ST-901M: `45.112.204.246:8090`); `.env` o'zgarsa `up -d`.
- **«Ishdan ketdim» mashina navbatini ham yopadi** — davomatda o'zi
  belgilagan ketish (`AttendanceService.mark`, `direction === 'out'`).
  «Topshirish» bilan BITTA funksiya (`driver-tracking/vehicle-shift.ts` →
  `closeOpenVehicleShift`), u bugungi «qaysi mashinadasiz?» javobini ham
  tozalaydi — odam qaytib kelib ish boshlasa savol yana chiqadi. Oddiy
  funksiya, Nest servisi emas: davomat `DriverTrackingModule` ni import
  qila olmaydi (Orders → Attendance → … aylana). Rahbar o'tgan kunga
  qo'lda kiritgan ketish bugungi navbatga TEGMAYDI. Guard:
  `driver-tracking/vehicle-shift.spec.ts`.
Guardlar: `driver-tracking/vehicle-tracking-rules.spec.ts`, frontend
`modules/driver-tracking/utils/vehicle-state.spec.ts`.

### Dvigatelni masofadan bloklash / yoqish

Tracker relesi (ST-901: sariq sim → 12/24V rele → yoqilg'i nasosi) mashinani
o't oldirmaydigan qiladi. XAVFLI amal, shuning uchun:

- **Alohida huquq** `VEHICLE_ENGINE_CONTROL` («Dvigatelni bloklash huquqi»),
  `VEHICLE_MANAGE` dan ATAYLAB ajratilgan: default faqat rahbar, sozlamada
  faqat menejerga (operatorga emas — dispetcherlik mashinani to'xtatishni
  talab qilmaydi). To'rt ulash: `@RequiresAction` (`POST /vehicles/:id/engine`),
  `canControlVehicleEngine`, `vehicleEngineControllers`, AI bilim bazasi.
  Holatni mashinani ko'radigan HAMMA ko'radi (operator «nega o't olmayapti?»).
- **Qaror sof funksiyada** — `driver-tracking/vehicle-engine-rules.ts`
  (`engineCommandBlock`, `engineState`; frontend oynasi
  `modules/driver-tracking/utils/vehicle-engine.ts`, raqamlar bir xil — guard).
  Bloklash: sabab majburiy; tracker ulangan (5 daqiqada xabar, oflayn emas);
  oxirgi joy 5 daqiqadan yangi; < 5 km/soat — turibdi; 5–20 — faqat ATAYLAB
  tasdiq bilan (`confirmMoving`, o'g'irlik: svetoforda sekinlaganda); > 20 —
  RAD (tracker o'zi ham bajarmaydi, buyruq «yuborildi» bo'lib yolg'on
  turardi). Takror bloklash faqat javob kelmaganida. YOQISH har doim mumkin.
- **Buyruq navbatga QO'YILMAYDI** (`noQueue`, `TraccarCommandClient`):
  ulanganda kechikib bajarilgan bloklash mashinani noma'lum paytda, noma'lum
  joyda to'xtatardi. Ulanmagan bo'lsa — SMS yo'li.
- **Holat ustunda SAQLANMAYDI** — `vehicle_engine_commands` (faqat qo'shiladi,
  yiqilgani ham `failed` bo'lib iz) ning oxirgi yiqilmagan qatoridan:
  `stopPending` → tracker javobi (`commandResult`, `event.forward`) kelsa
  `blocked`, 3 daqiqada kelmasa `stopNoReply` («javob bermadi», SMS bilan
  takrorlash taklif qilinadi). Yoqish tasdiqsiz «yoqildi» DEMAYDI.
  **«Javob» = buyruq TRACKERGA yetdi, nasos uzilgani EMAS:** ekranda
  «Tracker bloklash buyrug'ini qabul qildi» (avval «Dvigatel bloklangan» —
  foydalanuvchi bloklangan deb ko'rsatilgan mashinani o't oldirib ko'rgan),
  trackerning o'z javob matni («Tracker javobi: …», `last.result`) va
  «o't olmasligini tekshiring — o't olsa rele ulanmagan bo'lishi mumkin»
  izohi (web va mobil).
- **SMS — teng huquqli zaxira:** oyna `940`+parol / `941`+parol buyrug'ini,
  SIM raqamini va `sms:` havolani ko'rsatadi; «SMS yubordim» jurnalga
  `manual` bo'lib yoziladi (`blockedSms`). Parol tizimda saqlanmaydi.
  ST-901 GPRS orqali `S20` ni QABUL QILADI — haqiqiy qurilmada sinalgan
  (2026-10-25): javob `S20,OK,<vaqt>`. «OK» faqat trackerning rele chiqishi
  yoqilganini bildiradi; mashina baribir o't olsa — rele (sariq sim) yoqilg'i
  nasosiga ulanmagan, bu o'rnatish masalasi, dastur emas (sinovda aynan
  shunday bo'lgan).
- Serverda `TRACCAR_API_TOKEN` (= Traccar `web.serviceAccountToken`) bo'sh
  bo'lsa GPRS yopiq (`setup.engineGprs`), faqat SMS.
  Qurilma `GET /api/devices?all=true` (FILTRSIZ) ro'yxatidan ID bo'yicha
  topiladi. Trackerlar o'zi ro'yxatdan o'tadi (`registerUnknown`) va hech
  kimga biriktirilmagan: parametrsiz so'rov ham, `uniqueId` filtri bilan
  so'rov ham (Traccar u holda `all` ni e'tiborsiz qoldiradi) bo'sh qaytib,
  onlayn tracker «serverda hali ko'rinmagan» (409) deb rad etilardi — ikki
  marta tuzatilgan. Topilmasa logda qaytgan qurilmalar soni (0 — token admin
  emas). Guard: `traccar-command.client.spec.ts`.
- Xabar `vehicle_engine_stopped` / `_resumed` (+ `_sms` matni) — darajasiz,
  huquq egalariga va mashinani haydayotgan haydovchiga, amal qilganga emas.
  Kun xronologiyasida har urinish (kim, nega, natija). Mobilda ham TO'LIQ
  (`features/vehicles/VehicleEngineCard.tsx`, web oynasi qoidalari bilan):
  o'g'irlik paytida rahbar aynan telefon bilan bo'ladi.
- **«Bloklash» — «⋯» menyusida**, katta tugma EMAS: kamdan-kam kerak xavfli
  amal har kuni ko'zga tashlanib turmasin. Bloklangan / javob kutilayotgan
  holatda esa aksincha — rangli karta va katta «Dvigatelni yoqish».
Guardlar: `driver-tracking/vehicle-engine-rules.spec.ts`, frontend
`modules/driver-tracking/utils/vehicle-engine.spec.ts`.

### Mashina sahifasi — HOZIR va KUN TARIXI, aralashmaydi

Foydalanuvchi bilan kelishilgan tuzilma (web `VehicleDetailBody`, mobil
`app/vehicles/[id].tsx` — bir xil tartib). Ilgari kun tanlovi ustun
o'rtasida turar, undan keyingi bloklarning bir qismi tanlangan kunni,
qolgani hozirni ko'rsatardi; kecha tanlansa «Hozir haydayapti» kechagi
ro'yxat bilan yonma-yon turardi, xaritada esa kechagi yo'l va bugungi belgi.

- **HOZIR** (kun tanlovidan mustaqil): holat jumlasi → muammo bo'lsa
  «Nima qilish kerak» → kim haydayapti → dvigatel.
- **«Nima qilish kerak» — faktdan, taxminsiz** (`vehicleAttention`, web va
  mobil): jimlikdan oldin quvvat uzilgan → «kimdir o'chirgan bo'lishi
  mumkin»; yurib turganida uzildi; batareya past edi; boshqa sabab ko'rinmaydi
  → «SIM'da internet/balans» + SIM raqamini nusxalash. Muammo yo'q —
  hech narsa chizilmaydi. Haydovchiga qo'ng'iroq kartada TAKRORLANMAYDI —
  pastdagi haydovchi qatorida bor. Hali signal kelmagan tracker bu yerda
  yo'q (ulash qadamlari tushuntiradi).
- **KUN TARIXI** — kun tanlovi SARLAVHADA va faqat shu bo'lim hamda xaritaga
  ta'sir qiladi: raqamlar (harakatsiz kunda bitta jumla — `isIdleDay`), kim
  haydagani, xronologiya (5 tadan ko'p bo'lsa «Hammasini ko'rsatish»).
- **O'tgan kunda xaritada jonli belgi YO'Q** — faqat o'sha kunning yo'li va
  tepada «Kecha · 23,4 km» yorlig'i.
- **Qurilma yopiq**, faqat muammo bo'lsa ochiq (`deviceNeedsAttention`:
  oflayn, oxirgi sutkada quvvat uzilgan, batareya < 20%). `power_cut_at`
  tozalanmaydi — eski uzilish bo'limni abadiy ochiq ushlamasin.
- Bir sutkadan eski jimlik har doim «signal yo'q» (`vehicleMapState`):
  41 soat oldingi «yurib turgan edi — signal uzildi» chalg'itardi.
- **Tugma o'z ishini AYTADI:** «Haydovchi belgilash» (yo'q bo'lsa) /
  «Haydovchini almashtirish» (bor bo'lsa), `vehicles.driverAction.*`.
  Yolg'iz «Almashtirish» sarlavha menyusida «Trackerni almashtirish» bilan
  yonma-yon turib, nima almashishini aytmasdi (foydalanuvchi ko'rsatgan).
  Haydovchisiz holatda NEGA muhimligi yoziladi (km shu odamga yoziladi).
- **«Kim haydadi»da egasiz km — «Haydovchisiz» qatori** (sariq, izohi bilan:
  «Bu vaqtda tizimda haydovchi belgilanmagan edi»). Nazorat signali —
  yashirilmaydi; yolg'iz «Haydovchi belgilanmagan paytda» tushunarsiz edi.
- **Xronologiya — matn emas, ikonka + BELGI:** rangli doira (safar —
  asosiy rang, to'xtash — kulrang, dvigatel yoniq to'xtash — sariq,
  bloklash — qizil), sarlavha, o'ngda vaqt, ostida chiplar (davomiylik,
  «maks. 55 km/soat», «Dvigatel yoniq turdi»). Ilgari bitta «To'xtash ·
  30 daqiqa · dvigatel yoniq» satri edi va «km/soat» qatorga uzilardi.
- **Yig'ilgan voqealar ro'yxati ketma-ket** (`collapseTimeline`, web va
  mobil): eng yangi 5 tasi; yashirin diqqat qatorlari soni tugmada
  (`hiddenNotableCount`) — oradan sakrab qo'shish vaqtni uzib yuborardi.
- **Xarita izohi — «Belgilar», DOIM to'liq** (`MAP_LEGEND_VEHICLE` +
  `MAP_LEGEND_MARKS`, web paneli xaritada chap pastda — yig'iladi va shu
  brauzerda eslab qolinadi; mobilda xarita OSTIDA). Xaritaga qarab
  o'zgaradigan izoh sinab ko'rilgan va rad etilgan: ma'lumotnoma har kuni
  boshqacha ko'rinardi, «!» ma'nosi u birinchi chiqqanda bilinardi. Har
  belgi ustiga borilsa (mobilda bosilsa) — tafsilot: to'xtash vaqti va
  davomiyligi, hodisa nomi va vaqti, A/B vaqti, sex.
- **Mobil ranglari web bilan BIR XIL** (`vehicle-colors.ts`): turibdi
  kulrang, signal yo'q sariq, ulanmoqda ko'k; yo'l yashil, «P» oq doira.
  Ilgari mobilda boshqa sxema edi — bitta izoh ikki xil ma'no berardi.
- **Yo'l boshi A va oxiri B** — yo'nalish ko'rinsin; B faqat o'tgan kunda
  (bugun oxirgi nuqta — mashinaning o'zi).
- **«Butun yo'lni ko'rsatish»** — mashina sahifasida kun yo'lini (bugun —
  hozirgi joy bilan) sig'diradi. Ilgari u ham butun parkni va sexni
  sig'dirib, xarita boshqa joyga sakrardi. «Hammasini ko'rsatish» faqat
  park xaritasida. Ochiq «Belgilar» paneli uchun chapda qo'shimcha joy.
- **To'liq ekran** (web — o'ng tepadagi tugma, Esc; `body` ga portal, aks
  holda kartaning `sticky` qatlami yon menyu ustidan chiqarmasdi; mobil —
  xarita burchagidagi tugma, katta varaq). Kun yorlig'i (`caption`) va
  «Belgilar» to'liq ekranda ham turadi.
- **Jonli kuzatish (bugun):** kun yo'li 10 s da yangilanadi (o'tgan kun
  so'ralmaydi), oxiri mashinaning hozirgi joyiga ulanadi (`liveRoute`) —
  aks holda belgi chiziqdan uzilib «oldinda» turardi. Yurayotgan mashina
  belgisida yo'nalish o'qi (`course`), «Kuzatib borish» tugmasi xaritani
  mashina ortidan suradi.
- **Yo'lni qayta o'ynatish** (`route-playback.ts`, web `RoutePlaybackBar`
  xarita ichida — to'liq ekranda ham; mobil `RoutePlaybackControls` xarita
  ostida): ▶/⏸, tezlik (sekin/o'rta/tez), joriy vaqt va km/soat, bosib
  o'tilgan qism to'q chiziq. Xronologiya qatori bosilsa o'ynatish AYNAN o'sha
  paytga o'tadi (`nearestPointIndex`) — «14:20 da qayerda edi?» bir bosishda.
  Mobilda surgich yo'q (yangi native modul qo'shilmagan): jarayon chizig'i va
  ±1 daqiqa tugmalari.
Guardlar: `modules/driver-tracking/utils/vehicle-attention.spec.ts`,
`vehicle-state.spec.ts`, `vehicle-timeline.spec.ts`, `route-playback.spec.ts`.

### Mashina matnlari — faqat NOANIQ so'z almashtiriladi

Foydalanuvchi «Salt turish degani nima — tushunarsiz» degan. Ekranda:
«Salt turish» → **«Dvigatel yoniq turdi»** (izohi: mashina joyida —
yoqilg'i bekorga ketgan). Kun kartalaridagi «Dvigatel ishladi» OLIB
TASHLANDI — u yurgan + yoniq turgan vaqt yig'indisi edi va foydalanuvchi
«ikkovining farqi nima?» deb so'radi; o'rnida «Harakat oralig'i» (birinchi
safar boshi – oxirgi safar oxiri, `dayWorkSpan`; nuqta emas — tracker
kechasi ham yuboradi). Avval u «Ish vaqti» deb atalgan edi — foydalanuvchi:
«qat'iy jadvaldek tuyuladi»; bu fakt, belgilangan soat emas. Xuddi shu
sababdan holat «Yuryapti» emas, **«Harakatda»**, «Turibdi» emas
**«To'xtab turibdi»** (bir juft: harakatda ↔ to'xtab turibdi), «Quvvat uzildi» → «Tracker quvvatdan
uzildi» (kimning quvvati — aytilmasdi), «Zaxira batareya» → «Tracker
batareyasi». Kodda nomi eskicha (`idle`). «Onlayn / Oflayn», «Yurgani»,
«Yo'lda», «Xronologiya», «Tebranish» — TUSHUNARLI, foydalanuvchi ularni
o'zgartirmaslikni so'ragan: atamani faqat haqiqatan noaniq bo'lsa almashtir,
hammasini birdan emas.

### Xarita — yo'l TEZLIK bo'yicha, joy SO'Z bilan (SinoTrack naqshi)

Foydalanuvchi: «strelkadan keyin xunuk», «Qayta ko'rish yaxshi qurilmagan»,
«yo'l yaxshi chizilmayapti — SinoTrack'da zo'r», «qayerdaligini aytib turadi
— qishloq, mahalla», «hover'da tezlik, batareya». Tuzatilgan:
- **Yo'l** — oq ramka (`ROUTE_CASING_COLOR`) ustida TEZLIK rangidagi
  bo'laklar: sekin (< 15 km/soat) sariq, oddiy yashil, tezlik chegarasidan
  (`history.speedLimitKmh`; o'chiq bo'lsa 90) tez qizil. Har ~1 km da oq
  yo'nalish strelkasi; chiziq ustiga borilsa «12:04 · 52 km/soat» (eng yaqin
  nuqta). Qoida BITTA sof faylda — `utils/route-style.ts` (`routeSegments`,
  `routeArrows`, `nearestRoutePoint`); web `FleetMap` ham, mobil
  `FleetMapView` ham shu bilan chizadi. Izohda «Yurgan yo'li» guruhi
  (`MAP_LEGEND_ROUTE`).
- **Mashina belgisi — DOIRA**, yurayotganda ichida navigatsiya o'qi aylanadi
  (belgining o'zi — o'q), turganda mashina ikonkasi; ostida raqam lavhasi
  (`formatPlate`). Kvadrat ustiga yopishtirilgan uchburchak QAYTARILMASIN.
  Ustiga borilsa karta (`vehicleTooltipHtml`, pastda «Hover»).
- **Xarita «qotib turibdi» bo'lib ko'rinmasin** (foydalanuvchi ko'rsatgan):
  mashina belgilari BIR MARTA yaratiladi va har yangilanishda (10 s) yangi
  joyga 1,2 s da SILLIQ siljiydi (`glideMarker`; 3 km dan uzoq sakrash —
  darhol). Ilgari hammasi o'chirib qayta chizilar va belgi sakrar edi.
  Ikonka faqat holat/tanlov/yo'nalish o'zgarganda almashtiriladi
  (`iconKey`). Park xaritasida chap tepada «● Jonli · 4 soniya oldin»
  (`LiveBadge`, `liveUpdatedAt` = `dataUpdatedAt`; 1 daqiqadan eski —
  sariq «Yangilanmayapti»; eni eng uzun matn bo'yicha QOTIRILGAN — soniya
  o'zgarganda belgi qimirlamasin). Boshlang'ich sig'dirish faqat MASHINALARGA —
  sex boshqa shaharda bo'lsa xarita butun mamlakatga sig'ib, mashinalar
  nuqtaga aylanardi. 11-masshtabdan kichikda raqam yozilmaydi (yonma-yon
  mashinalar ustma-ust tushardi), tanlangan mashinada doim. Mobil
  `FleetMapView` ham AYNAN shunday (WebView ichida doimiy `markers`,
  `glide`, `lowzoom` sinfi).
- **Hover — o'zimizning KARTA** (`vehicle-tip` sinfi, `index.css`): nom va
  raqam lavhasi, holat rangli nuqtali belgida (jadval ohangi), ikonkali
  qatorlar — joy (ko'cha qalin, mahalla kulrang), haydovchi, batareya
  (foizga qarab rang). Ranglar mavzu tokenlaridan: qorong'i rejimda
  Leaflet tooltip'i karta rangida. Qolgan belgilar (to'xtash, hodisa, A/B,
  yo'l chizig'i, sex, hudud) ham SHU uslubda — `mapTipHtml` + `MAP_TIP`
  (`map-tip` sinfi): rangli doira, sarlavha, kulrang qatorlar (vaqt, joy
  nomi), ixtiyoriy rangli belgi. Oddiy kulrang «A · B · C» satriga qaytarma.
- **Voqealar ro'yxati** (avval «Xronologiya» — foydalanuvchiga yoqmagan):
  ENG YANGISI TEPADA (`buildTimeline`). Yig'ilganda eng yangi 5 tasi
  KETMA-KET (`collapseTimeline`) — avval pastdagi «muhim» qatorlar oradan
  sakrab qo'shilar va vaqt uzilib, ro'yxat aralash ko'rinardi; endi
  yashirin diqqat qatorlari soni tugmada («Hammasini ko'rsatish (24) · 3
  tasi diqqat talab qiladi», `hiddenNotableCount`, sariq).
- **Qayta o'ynatish paneli** (`RoutePlaybackBar`) — video pleyer naqshi:
  dumaloq ▶, vaqt va tezlik yo'l rangida (`speedBand`), o'zimizning surgich
  (`playback-range`, ostida kun boshi/oxiri), ko'rish tezligi BITTA tugma
  «1× → 4× → 12×». «Sekin / O'rta / Tez» ATAYLAB yo'q — xaritadagi «Sekin
  (tirbandlik)» bilan to'qnashib, mashina tezligi deb o'qilardi.
- **Xarita kartaning ICHIDA, hoshiya bilan** (`Card p-1.5` + `ring-1`):
  chegarasiz xarita sahifa foniga qo'shilib ketardi. Yo'nalish
  strelkalari oralig'i masshtabga qarab (400 m … 6 km) — uzoqda yo'l
  «tikanli sim»ga aylanardi. Joy bloki — hoshiyali, ikonka och yashil
  kvadratda (fonga qo'shilib ketmasin).
- **Boshqaruv** — o'ng tepada BITTA ustun (to'liq ekran, butun yo'l,
  kuzatib borish), «▶ Qayta ko'rish» — chap tepada alohida tugma.
- **Joy nomi** — SinoTrack'dagidek «Ko'cha, mahalla, shahar» («Orzu
  ko'chasi, Xoncharbog' mahallasi, Navoiy shahri»; `POST /vehicles/places`,
  `usePlaceNames`): holat kartasida (web va mobil) va xronologiyadagi
  to'xtash qatorida. Manba — OpenStreetMap Nominatim, ~55 m katakda
  (0,0005°) BAZADA keshlanadi (`geo_places`, `GeoPlaceService`): so'ralmagan
  katak fonda navbatga tushadi (soniyasiga ko'pi bilan bitta so'rov,
  `User-Agent` bilan), javob `pending` bo'lsa mijoz 3 s da qayta so'raydi.
  **Ko'cha IKKI aniqlikda** (`mergeAddresses`): Nominatim ko'chani eng
  yaqin OBYEKTdan oladi va u ko'pincha nomsiz — `zoom=17` mahalla ichida
  nomsiz tor ko'chaga, `zoom=18` Chilonzorda ko'chasiz uyga tushardi;
  avval 18, ko'cha chiqmasa 17. Kirill nomlar lotinga o'giriladi
  (`toLatin`: «Навоий Тумани» aralash chiqqan). Nom sof funksiyada
  (`shortPlaceName`): ko'cha, mahalla (`residential` → `neighbourhood` → …
  qishloq), shahar (yo'q bo'lsa tuman); ko'pi bilan uch qism. Overpass
  (eng yaqin NOMLI ko'cha) ko'rib chiqilgan, lekin ishlatilmagan:
  ishlab chiqish muhitidan ulanib bo'lmadi va Nominatim ikki aniqlikda
  sinov nuqtalarining hammasida ko'chani topdi. Google/Yandex geokoderi
  pullik va litsenziyasi cheklangan («Yo'l» tugmasi bo'limiga qarang).
  Nom kelmasa joy aytilmaydi. **Ekranda IKKI qator** (`splitPlaceName`,
  web va mobil): ko'cha qalin, ostida «mahalla · shahar» kulrang, har biri
  bitta qatorda kesiladi (to'liq nom `title` da). Holat kartasida joy —
  ALOHIDA blok (holat jumlasi yonida uzun nom ikonka ostiga o'ralib
  ketardi), xronologiyada to'xtash sarlavhasi ostidagi qator (chip ichida
  sig'may chegaradan chiqardi), xarita kartasi ko'pi bilan 260 px va
  o'raladi. Manzil uzunligi har xil — yangi joyda ham shu qoida.
  Qoida o'zgarsa keshni migratsiya bilan
  tozalang (`GeoPlacesStreet`, `GeoPlacesRefresh`). Mijoz katak qoidasi
  (`snap`) backenddagi `placeKey` bilan BIR XIL bo'lishi shart.
Guardlar: `utils/route-style.spec.ts`, backend `geo-place-rules.spec.ts`.

### Davlat raqami — raqam LAVHASIDEK

Bazada bo'shliqsiz (`85A141AA`), ekranda hamma joyda `PlateNumber` (web
`components/vehicles/PlateNumber.tsx`, mobil `features/vehicles/PlateNumber.tsx`):
oq fon, qora ramka, chapda viloyat kodi, o'ngda bayroq va «UZ» — har mavzuda
oq (haqiqiy raqam shunday). Bo'linish BITTA qoida —
`modules/driver-tracking/utils/plate-number.ts` → `formatPlate`
(jismoniy `85 A 141 AA`, yuridik `01 123 ABC`, boshqasi o'zgarmaydi), matn
ichida `vehicleTitle` («Damas · 85 A 141 AA»), xabar matnida backend
`plateText` (bir xil qoida, test bilan). Xom `plateNumber` ni ekranga
yozma — foydalanuvchi uni «xunuk» deb ko'rsatgan.

### Mashina ↔ haydovchi — o'zi olish, SO'ROV, rahbar SABAB bilan

Foydalanuvchi: «ixtiyoriy joydan haydovchini o'zgartirib qo'yish imkoni
bor, hech narsaga ahamiyat berilmayapti». Ilgari haydovchi band mashinani
egasini so'ramasdan tortib olardi (yo'lda, gilam bilan ketayotganini ham),
uydan turib istalgan mashinani «meniki» qilardi, rahbar esa sababsiz
almashtirardi. Endi (Samsara / Wialon / Fleetio naqshi, kelishilgan):

- **Qoidalar sof** — `driver-tracking/vehicle-assignment-rules.ts`
  (`presenceCheck`, `pickDecision`, `requestApprovers`, `canDecideRequest`,
  `managerAssignBlock`, `closesAtDayEnd`); servis — `VehicleAssignmentService`
  (`VehicleTrackingService` dan ajratilgan: barcha navbat o'zgarishi BITTA
  `assignInTx` dan, mashina qulfi ostida — guard tekshiradi).
- **O'zi oladi** faqat: mashina bo'sh yoki o'zida, doimiy haydovchisi
  boshqa odam EMAS, va u MASHINA YONIDA (telefon joyi tracker nuqtasidan
  `vehicle_rules.assignment.presenceRadiusM` ichida, standart 300 m —
  «defaultlar bugungi xatti-harakat» dan ATAYLAB istisno; 0 = tekshirilmaydi;
  telefon xatoligining ko'pi bilan 100 m i hisobga olinadi). Trackersiz
  yoki joy yubormagan mashinada tekshirilmaydi (solishtiradigan nuqta yo'q).
- **Aks holda SO'ROV** (`vehicle_handover_requests`): band (`occupied`),
  begona (`foreign`), uzoqda (`far`) yoki joy aniqlanmadi (`noLocation`) —
  oxirgi ikkisida ish TO'XTAMAYDI, qarorni odam beradi. Tasdiqlovchi:
  hozirgi haydovchi, doimiy haydovchi yoki `VEHICLE_MANAGE` egasi; huquq
  QAROR paytida qayta tekshiriladi. Muddat `requestTtlMin` (standart 30),
  o'tsa `expired` (har daqiqa) va so'raganga xabar. Haydovchida bitta ochiq
  so'rov; tasdiqlansa mashinaga boshqa so'rovlar `superseded`.
- `POST /vehicles/mine` to'silsa XATO EMAS — `outcome.status = 'blocked'`
  va sababi (oyna «So'rov yuborish» ni taklif qiladi): xato javobining
  maydonlari frontendga yetib bormaydi (axios faqat matnni o'tkazadi).
- **Rahbar almashtirishi** — sabab majburiy (`reason` / `end_reason` navbat
  qatorida), yo'ldagi buyurtmasi bor haydovchidan olish — `confirmRoadOrders`
  (oyna sonni `useDriversLive` dan oldindan ko'rsatadi, server 409 bilan
  qayta tekshiradi). Ikkala haydovchiga xabar (`vehicle_assigned`,
  `vehicle_taken` + sabab). Navbatda `source`: `self` | `request` | `manager`.
- **Doimiy haydovchi** (`vehicles.default_driver_id`) — bir haydovchida
  bitta doimiy mashina; ertalab o'z mashinasi birinchi va so'rovsiz.
- **«Kechasi haydovchida qoladi»** (`vehicles.keeps_overnight`) — uyiga
  olib ketadigan haydovchi: navbat kun oxirida (`closeStaleAssignments`) va
  «Ishdan ketdim» da (`closeOpenVehicleShift(..., 'dayEnd')`) YOPILMAYDI,
  «bazaga qaytmadi» ro'yxatiga kirmaydi; kechki yurish shu haydovchiga
  yoziladi. «Topshirish» (`explicit`) — har doim yopadi. Belgilanmagan
  mashina uyga olib ketilsa — kechqurun «bazaga qaytmadi» signali (to'g'ri).
- **Jim trackerning eski nuqtasi isbot EMAS** (`trackerIsStale`: 30 daqiqadan
  ortiq oflayn yoki 3 soat xabarsiz) — `presence = 'stale'`, blok
  `trackerStale`, so'rov bilan. Mezon nuqta yoshi emas, tracker ALOQASI:
  onlayn tracker turgan mashinada kam yuboradi va bu normal.
- **Yo'ldagi buyurtma bilan mashinani qoldirib bo'lmaydi** (`leaveBlock`):
  «Topshirish», «Mashinasiz» va boshqa mashinaga o'tish/so'rov — gilam shu
  mashinada. Blok `roadOrders` so'rov bilan yechilmaydi (`blockAllowsRequest`);
  chiqish — buyurtmani yakunlash yoki rahbar almashtirishi. Davomatdagi
  «Ishdan ketdim» bunga bo'ysunmaydi.
- **Navbat IZI** (`vehicle_assignments`: `start_check`, `start_distance_m`,
  `end_source`, `end_lat/lng`, `end_away_m`, migratsiya `1792890000000`):
  olishdagi joy tekshiruvi (`skipped` — trackersiz, tekshirilmagan) va
  topshirish joyi (tracker, bo'lmasa telefon; bazadan masofa —
  `VehicleZoneService.awayFromBase`). Bazadan tashqarida topshirish —
  `vehicle_released_away` («muammo», `VEHICLE_MANAGE`; «kechasi uyda»
  mashinada yo'q). «Kim haydadi» qatorida iz chip bo'lib (`shiftTrace`, web
  va mobil): shubhali — sariq, qolgani so'nik.
- Ekranda: haydovchi — `VehiclePickDialog` / `VehiclePickSheet` (o'zi
  oladigan → «Olish», band/begona → «So'rov yuborish» + izoh, to'silsa
  sababi) va «Mashinam» da yuborgan so'rovi va unga kelganlar («Berdim» /
  «Rad etish»); rahbar — mashina sahifasida doimiy haydovchi, ochiq
  so'rovlar («Tasdiqlash»), almashtirish oynasi sabab bilan. Holat matni
  BITTA joyda (`modules/driver-tracking/utils/vehicle-handover.ts`, web va
  mobil). Sozlama — «Qoidalar → Mashina olish».
Guardlar: `driver-tracking/vehicle-assignment-rules.spec.ts`,
`vehicle-tracking-rules.spec.ts` («haydovchini almashtirish»),
`vehicle-shift.spec.ts`, frontend `utils/vehicle-pick.spec.ts`.

### Hududlar (geozona) — doira, kirdi/chiqdi va «bazaga qaytmadi»

Foydalanuvchi bilan kelishilgan: shakl — DOIRA (ko'pburchak emas), xabar —
faqat kechqurungi «bazaga qaytmadi», «Sex» hududi sex nuqtasidan O'ZI.

- **Jadval** `vehicle_zones` (`VehicleZoneService`, qoidalar sof —
  `driver-tracking/vehicle-zone-rules.ts`), radius 30–1000 m, korxonada
  ko'pi bilan 30 ta. «Baza» (`is_base`) — mashina kechqurun turishi kerak
  bo'lgan joy.
- **«Sex» hududi (`kind = 'workshop'`) — korxonada BITTA, o'zi yaratiladi**
  (sex nuqtasi bor bo'lsa, ro'yxat o'qilganda; unikal indeks), doim baza,
  o'chirilmaydi. Markazi SAQLANMAYDI — har safar `attendance_rules.location`
  dan o'qiladi (sex nuqtasi YAGONA joy); ekranda faqat radius va nom
  (`WorkshopLocationPicker pointLocked`). Nuqta ko'chirilsa eski holat
  (`vehicle_zone_states`) tozalanadi — soxta «chiqdi» yozilmasin.
- **Kirdi / chiqdi** har tracker nuqtasida (`onFix`, `ingestTraccar` dan),
  `vehicle_events` ga `zoneEnter` / `zoneExit`, `detail` = hudud NOMI
  (o'sha paytdagi — keyin nomi o'zgarsa ham tarix to'g'ri). GPS chegarada
  tebranadi, shuning uchun `zoneStep`: kirish — radius ichida ketma-ket 2
  nuqta, chiqish — radiusdan 30 m TASHQARIDA ketma-ket 2 nuqta; birinchi
  kuzatuv hodisa bermaydi; kechikib kelgan eski nuqta holatni qaytarmaydi
  (`fix_at`). Hodisa XABAR BERMAYDI (kun bo'yi shovqin bo'lardi) — faqat
  xronologiyada oddiy qator («Sex hududiga kirdi»), xaritada «!» emas.
- **«Kechqurun bazaga qaytmadi»** — `vehicle_rules.returnToBase`
  (standartda o'chiq, soat default 21:00), «Qoidalar» oynasida. Har 10
  daqiqa, soatdan keyingi 3 soat ichida (`isReturnCheckTime`, yarim tundan
  o'tsa o'sha kechga — `returnCheckDay`): trackerli mashinaning OXIRGI joyi
  hech bir baza ichida emas (30 m zaxira bilan) → korxonaga BITTA xabar
  `vehicle_not_returned` (darajasiz, `VEHICLE_MANAGE` egalariga; ro'yxat
  `data.people` da, har qatorda bazadan masofa va eskirgan signal vaqti).
  Hamma bazada bo'lsa xabar yo'q va oyna davomida qayta tekshiriladi
  (kechroq chiqib ketgan ham ko'rinsin); yuborilsa kuniga bitta (claim).
  Bazasi yo'q korxonada hukm yo'q — oyna buni ogohlantiradi.
- Eski mijoz `returnToBase` ni yubormaydi: `saveSettings` yuborilmagan
  qoidani saqlanganidan oladi (DTO'da ixtiyoriy).
- Ekranda: «Mashinalar» sarlavhasida «Hududlar» (`VehicleZonesDialog`,
  faqat huquq egalari), xaritalarda punktir binafsha doira (web
  `FleetMap`, mobil `FleetMapView`), izohda `zone`. Mobilda faqat KO'RISH.
Guardlar: `driver-tracking/vehicle-zone-rules.spec.ts`,
`common/settings/vehicle-rules.spec.ts`.

### Haydovchi mijozga YETIB KELDI — joydan, tugmadan emas

«Yo'lda» va «Mashinaga oldim / Yetkazildi» orasida tizim haydovchi mijozga
haqiqatan borganini bilmasdi. Endi tashrif JOYDAN aniqlanadi
(`order_visits`, bitta qator = buyurtma × `leg` (`pickup` | `delivery`),
`OrderVisitService`, qoidalar sof — `driver-tracking/order-visit-rules.ts`):
mijoz nuqtasidan 150 m ichida kamida 2 daqiqa (svetofor va qo'shni ko'cha
tashrif emas). Joy manbai — haydovchining ochiq navbatidagi mashina trackeri,
bo'lmasa telefoni (aniqlik ≤ 100 m). Taxmin qilinmaydi: joy yoki mijoz
nuqtasi bo'lmasa natija ham yo'q.

- **Ikki yo'l:** jonli (`scanLive`, har daqiqa — `liveVisitStep`) hodisani
  darhol yozadi; yakunlovchi (`finalizeDue`, amaldan 30 daqiqa keyin) butun
  yo'ldan `detectVisit` qiladi, amal paytidagi masofani yozadi va jonli
  yo'l ko'rmagan tashrifni `late: true` bilan yozadi.
- **Hodisa `DRIVER_ARRIVED`** (jurnal, `metadata.leg/distanceM/source/late`).
  Mijozga Telegram «Haydovchi yetib keldi» FAQAT yetkazishda va faqat jonli
  (`!late`) — olib ketishda mijoz uyda kutib turibdi, kechikkan xabar esa
  yolg'on bo'lardi (foydalanuvchi bilan kelishilgan).
- **Haydovchi QADAMLARI — Tookan/Onfleet naqshi** (foydalanuvchi «hamma narsa
  birdan chiqadi» deb rad etgan karta o'rniga). Qoida BITTA sof funksiyada —
  `frontend/src/modules/orders/utils/driver-stop.ts` → `driverStopState`
  (web va mobil): «Yo'lda» → (Yetib keldim) → «Mijoz oldida». «Yo'lda» da
  YAGONA asosiy tugma «Yetib keldim»; buyum formasi, to'lov, «Tezkorga
  o'tkazish» faqat yetib kelgach. «Yetib keldi» = tugma YOKI joydan
  tasdiqlangan tashrif (`visitArrivedAt` — taxta, «Diqqat», vazifalar BIR
  qoida). Server eshikdagi amalni yetib kelmaganlikka rad ETMAYDI — eski
  mobil ilova to'xtab qolmasin; qadam ekranda. Olib ketishda buyum yozilgan
  bo'lsa ham «yetib kelgan» (yarim yo'ldagi ish to'xtamasin).
- **Bir vaqtda BITTA faol manzil** (Onfleet: boshlangan vazifa tugamaguncha
  boshqasi boshlanmaydi) — `OrderSupportService.assertNoOtherActiveStop`
  (`confirmEnRoute` va `startDelivery`, haydovchi bo'yicha qulf). Faol =
  olib ketishda «Yo'lda» (mashinaga olinmagan), yetkazishda yo'lga
  chiqilgan (qaytarilgani emas). Keyingisini haydovchi O'ZI tanlaydi.
  Shundan dispetcher xaritasida «Hozir: #7 · 7 daqiqa / Mijoz oldida»,
  «Keyin: #4, #3» (`driverStopPlan`), chiziq faqat hozirgi manzilga;
  qoidadan oldingi bir nechta «Yo'lda» bo'lsa tizim tanlamaydi.
- **«Mijozga yetib bormadi»** (`stuck_en_route`, `logistics_en_route_minutes`,
  standart 120, sozlanadi — Tookan kechikish ogohlantirishi kabi): yo'lga
  chiqqanidan beri yetib kelmagan. Ilgari «Yo'lda» faqat kelishilgan vaqt
  o'tganda signal berardi — vaqtsiz buyurtma 17 soat «yo'lda» turgan.
- **«Yetib keldim» tugmasi — Yandex/kuryer naqshi** (`OrderVisitService.markArrived`,
  `POST /driver-tracking/orders/:id/arrived`, web va mobil haydovchi kartasi,
  umumiy hook `useMarkArrived`). Haydovchi bosadi — hodisa (`source: 'button'`)
  va mijoz xabari DARHOL; joydan aniqlash (2 daqiqa) ZAXIRA bo'lib qoladi va
  tugmadan keyin ikkinchi xabar yubormaydi. Joy TO'SIQ EMAS, DALIL: bosilgan
  paytdagi joydan (tracker/telefon, bo'lmasa so'rovdagi) TASDIQLANGAN nuqtagacha
  masofa `order_visits.button_at / button_distance_m` ga (GPS tashrifidan
  alohida — yakuniy hisob qayta yozmaydi); 500 m dan uzoq — buyurtma sahifasida
  ogohlantirish. Faqat o'z yo'ldagi buyurtmasida, bir marta (`button_at IS NULL`).
- **«Joy mos emas» — HUKM EMAS, DALIL** (`isVisitMismatch`: yakunlangan,
  tashrif yo'q, amal paytida 500 m dan uzoq). Bildirishnoma YO'Q — GPS
  adashadi; faqat buyurtma sahifasida va dispetcher taxtasida belgi.
- **Mijoz joyi yo'q bo'lsa — TAKLIF** (`suggestStop`: amal paytida turgan
  joy), operator «Mijoz joyi qilib saqlash» bilan TASDIQLAYDI — avtomatik
  yozilmaydi (haydovchi do'konga ham to'xtagan bo'lishi mumkin).
- **ANIQ joyni HAYDOVCHI belgilaydi** (foydalanuvchi bilan kelishilgan,
  2026-11-11: «operator faqat boshida, zakaz olishda ishtirok etadi —
  buyumni olishga haydovchi boradi, aniq manzilni u biladi»). Haydovchi
  (joyida yuvuvchi) o'ziga tayinlangan ochiq buyurtmada HAR QANDAY nuqtani
  (operator taxminini ham) tuzata oladi; nuqtasi `field` — ANIQ, kim
  belgilagani `*_unverified_by_id` da (tarixiy nom). Faqat SHU buyurtmaning
  tashrif isboti emas (`ORDER_PIN_SELF`, `CARD_PIN_SELF` — kartadagi nuqta
  buyurtma ochilgandan keyin o'sha haydovchi tomonidan qo'yilgan):
  aks holda turgan joyini qo'yib «yetib keldi»ni o'zi isbotlardi; keyingi
  buyurtmalarda oddiy aniq nuqta. Operatorning «Nuqtani tasdiqlash»i va
  «allaqachon bor — operatorga ayting» to'sig'i OLIB TASHLANGAN. Eski
  nuqta jurnalda qoladi. Saqlash joyi: buyurtmaning o'z manzili bo'lsa
  buyurtmaga (`pinTarget`), aks holda mijoz kartasiga.
  Haydovchi kartasida taxminiy nuqtada amal bloki «Nuqta taxminiy … Aniq
  joyni belgilash» (`markExactPin`), oynada «Shu yerda turibman — joyni
  belgilash» (telefon GPS'i) va xarita (`fieldMode` — «taxminiy» va xizmat
  hududi izohlari chiqmaydi).
- Ekranda: buyurtma tafsilotida haydovchi qatori ostida `OrderVisitLine`
  («Yetib keldi 14:20 · 12 daqiqa turdi» + «Xaritada ko'rish» →
  `/vehicles/:id?date=&at=` — o'sha paytdan qayta o'ynatish); taxtada
  `boardVisitLabel` (web va mobil bitta funksiya; server `boardVisit`).
- `GET /vehicles/visits/order/:orderId` — mashinalarni ko'radiganlar.
Guardlar: `driver-tracking/order-visit-rules.spec.ts`, frontend
`modules/driver-tracking/utils/order-visit.spec.ts`.

## Mijoz nuqtasining MANBASI — taxminiy nuqta aniq bo'lib ko'rinmasin

Ilgari har xarita nuqtasi bir xil «aniq» edi: operator manzil qidiruvidan
ko'chani tanlasa pin ko'chaning O'RTASIGA tushar va tizim uni mijoz uyi deb
olardi — tashrif isboti, «joy mos emas» belgisi shu taxmin ustida ishlar,
haydovchi esa farqni ko'rmasdi (foydalanuvchi: «taxminanmi yoki aniqmi —
haydovchi bilmaydi»). Ko'cha nomlari OpenStreetMap bilan mos kelmasligi
ODDIY hol, shuning uchun matn va nuqta ajratilgan: matn (manzil + mo'ljal)
odam uchun, nuqta yo'l uchun, va nuqtaning MANBASI yoziladi.

**Yagona manba:** `backend/src/common/utils/pin-source.util.ts`, web/mobil
oynasi `frontend/src/modules/customers/pin-source.ts`. Ustunlar:
`customers.location_source`, `orders.service_pin_source` (migratsiya
`1793170000000-PinSource`).

| Manba | Kim / qayerdan | Daraja | Tashrif isboti |
|---|---|---|---|
| `search` | operator manzil qidiruvidan tanlagan | TAXMINIY | yo'q |
| `map` | operator xaritada qo'ygan / surgan | TAXMINIY | yo'q |
| `field` | haydovchi mijoz oldida belgilagan | aniq | shu buyurtmada yo'q, keyin ha |
| `customer` | mijoz botdan yuborgan | aniq | ha |
| `visit` | haydovchi ish qilgan joy (tashrifdan) | aniq | ha |
| `office` | operator ATAYLAB «Aniq joy deb belgilash» bosgan | aniq | ha |
| `null` | manbasi yozilmagan eski nuqta | aniq | ha |

- **Ofisdan qo'yilgan nuqta ODATDA TAXMIN — «aniq» faqat ATAYLAB belgi
  bilan** (`office`). Qidiruvdan tanlash (`search`) va xaritada qo'yish /
  surish (`map`) hech qachon o'zi «aniq» qilmaydi (foydalanuvchi: «biroz
  boshqa joyni belgiladim xolos — bu aniq degani emas»). Lekin operator ham
  aniq joyni biladigan holat bor: mijoz Telegram/WhatsApp'da lokatsiya
  yuborgan, qo'ng'iroqda xaritada birga aniqlashtirilgan, taniqli joy —
  shunda taxminiy izoh ichidagi «Aniq joy deb belgilash» (foydalanuvchi:
  «operator ham aniq manzilni kiritishi mumkin-ku»). Belgi IXTIYORIY va
  qaytariladi («Taxminiyga qaytarish»), nuqta surilsa o'zi tushadi (`map`).
  Boshqalar qo'ygan nuqtani operator tasdiqlamaydi va tasdiqlash qadami
  qo'shilmaydi. Izoh matni SHAXSSIZ («Haydovchi aniq joyni mijoz oldida
  belgilaydi…») — uni kiritayotgan odamning o'zi operator; «Operator
  belgilagan» faqat haydovchi kartasida. Forma maydoni `locationSource`
  (`FORM_PIN_SOURCES` — `office` ham, qayta ochilganda ko'rinsin); zod
  sxemasiga qo'shilmasa tashlab yuboriladi. Nuqta joyida turib faqat belgi
  o'zgarsa ham yuboriladi (`pinDeclarationChanges`).
- **Manzil MATNI tahrirlansa ANIQ nuqta o'chmaydi** (foydalanuvchi bilan
  kelishilgan): imlo tuzatish mijoz yuborgan yoki xaritada qo'yilgan nuqtani
  yo'qotmasin. Faqat qidiruvdan olingan TAXMINIY nuqta matnga bog'liq — u
  tozalanadi. Aniq nuqta qolganda maydon ostida «Xaritadagi nuqta
  o'zgarmadi. Boshqa joy bo'lsa — ro'yxatdan tanlang yoki xaritada
  belgilang» (`pinKept`); yangi natija tanlansa nuqta almashadi. Ilgari
  har harf nuqtani o'chirardi.
- **Ofis saqlashi aniq nuqtani buzmaydi** — `staffPinSource`: nuqta
  KO'CHSA so'rovdagi manba (ofis taxmini; tashrifdan — `visit`) va kim
  belgilagani tozalanadi; JOYIDA qolsa manba va belgilagan odam o'zgarmaydi —
  istisno: taxminiyni `office` qilish va o'z `office` belgisini olish
  (forma o'zgarmagan nuqtani qayta yuboradi — haydovchi yoki mijoz qo'ygan
  joy «taxminiy»ga tushmasin). Nuqta yozadigan yangi yo'l shu funksiyani
  chaqirsin.
- **Isbot qoidasi** — `isProofPin` = SQL `proofPinSql` (`order-visit.service`
  → `verifiedPin`): taxminiy nuqta bilan «yetib keldi» joydan ANIQLANMAYDI
  va «joy mos emas» chiqmaydi — haydovchi «Yetib keldim» tugmasini bosadi.
  Taxminiy nuqtada tashrif joyi operatorga TAKLIF («Mijoz joyi qilib
  saqlash» → `visit`).
- **Haydovchi kartasi aytadi** (`pinNoteKey`, `CustomerLocationLinks`):
  taxminiy — sariq «Nuqta taxminiy — operator belgilagan …», mijoz
  yuborgani — «Joyni mijozning o'zi yuborgan», haydovchi belgilagani —
  «Haydovchi mijoz oldida belgilagan», operator belgilagani — «Aniq joy —
  operator mijoz bilan aniqlashtirgan», eski nuqtada izoh YO'Q (har kartada «aniq» shovqin bo'lardi). Yig'ilgan reys kartasida
  manzil ostida «Nuqta taxminiy». Javobda `customer.locationSource` /
  `locationApprox` (`taskCustomerLocation`).
- **«Shu yerda turibman» — telefon VA mashina trackeri** (sof qoida
  `modules/customers/here-position.ts` → `pickHerePosition`, server
  `GET /driver-tracking/me/vehicle-position`). Tracker uyni emas, MASHINA
  turgan joyni beradi (tor mahallada mashina katta yo'lda qoladi) va
  IXTIYORIY (mashinada yo'q, jim, haydovchi mashinasiz) — server faqat ochiq
  navbatdagi, 3 daqiqadan yangi va TURGAN mashina nuqtasini beradi. Tartib:
  telefon ±30 m gacha — telefon; aks holda tracker (telefon doirasi + 100 m
  ichida bo'lsa); faqat noaniq telefon — sariq ogohlantirish («±300 m —
  ochiq joyga chiqing yoki nuqtani suring»); hech narsa yo'q — to'siq.
  Tugma xaritadagi GPS tugmasi bilan BIR yo'l (`applyCoords` — nuqta,
  yorliq va «Manzil» birga yangilanadi; alohida yo'l manzilni eski joyda
  qoldirgan edi). Doira — telefonning HAQIQIY aniqligi. Joylashuv o'chiq /
  ruxsat yo'q bo'lsa — platformaga qarab qadamlar (Android / iPhone) va
  ekranga qaytilishi bilan O'ZI qayta urinadi: brauzer telefonning «Joylashuvni
  yoqing» tizim oynasini OCHA OLMAYDI (bu faqat o'rnatiladigan ilovada —
  mobil qayta boshlanganda Android'da `enableNetworkProviderAsync`). Saqlash
  hech qachon to'silmaydi — nuqtani xaritada qo'lda qo'yish doim mumkin.
- Kartadagi nuqta buyurtmaga nusxalanganda manbasi ham ko'chadi
  (`buildOrderServiceAddressSnapshot`).
- Reys vaqti taxminiy nuqtada ham hisoblanadi (yo'lga yaraydi); reys
  qatorida alohida «≈» hali YO'Q — kartadagi izoh aytadi.
- **Jarayonda mijozdan botda joy SO'RALMAYDI — ataylab** (foydalanuvchi
  qarori, 2026-11-11): operator telefonda — «botni oching» deyish suhbatni
  cho'zadi, tugma faqat botga ulangan mijozda bo'lardi, aniq joyni esa
  haydovchi eshikda belgilaydi. «Mijozdan botda so'rash» qilingan va olib
  tashlangan; qaytarma. Bot joyni faqat mijoz botning O'ZIDAN buyurtma
  berganda so'raydi.
- **Tashrifdan O'RGANISH** (Veho «learned geocodes» naqshi, sof
  `learnedSpot` — `order-visit-rules.ts`). Yakuniy hisob «joy mos emas»
  tashrifda ham haydovchi amal paytida turgan joyni yozadi (`suggest_*`;
  ilgari faqat nuqta yo'q bo'lganda). Mijoz kartasidagi ANIQ nuqtada
  ko'rinishda faqat ko'chirish taklifi ishlatadi: oxirgi «mos emas»
  tashriflarning eng yangisi atrofida (100 m) kamida 2 ta TURLI buyurtma
  va markazi nuqtadan 500 m dan uzoq bo'lsa — `relocate` («Oxirgi 2 ta
  buyurtmada haydovchi … har safar bir joyda ish qilgan»). Bitta tashrif
  dalil EMAS (do'kon, GPS). Avtomatik ko'chirilmaydi — operator xaritada
  ko'rib «Nuqtani shu yerga ko'chirish» (`visit` manbasi); ko'chirilgach
  taklif o'zi tushadi. Buyurtmaning o'z manzili bo'lsa hisobga olinmaydi.
  Ekranda `RelocatePinHint` (`OrderVisitLine`) — tashrif hali bo'lmasa
  ham olib kelish qatorida, haydovchi borishidan oldin tuzatilsin.
Guardlar: `common/utils/pin-source.util.spec.ts`,
`customers/customer-location-patch.spec.ts`,
`orders/logistics-assignment-guards.spec.ts`,
`driver-tracking/order-visit-rules.spec.ts` («tashrifdan o'rganish»), frontend
`modules/customers/pin-source.spec.ts`.

## Xizmat hududi — sex atrofidagi doira, XODIMNI TO'SMAYDI

Operator manzilni qidiruvdan tanlaganda boshqa shahardagi shu nomli ko'cha
chiqardi («Navoiy ko'chasi» → Toshkent), bot esa mijoz joyini qayerdan
yuborsa ham qabul qilardi. Boshqa tizimlar hujjatidan olingan naqsh
(CleanCloud, Housecall Pro, Shopify, Redbox — 2026-11-11): hudud MIJOZ
kanalini cheklaydi, xodim qo'lda ochgan ishni esa to'smaydi, faqat aytadi.

**Yagona manba:** `backend/src/common/settings/service-area.ts`
(`sanitizeServiceArea`, `serviceAreaCheck`, `serviceAreaSearchBox`),
web/mobil oynasi `frontend/src/modules/customers/service-area.ts`. Saqlash:
`companies.service_area` (JSONB `{radiusKm, outside}`, migratsiya
`1793180000000`).

- **Shakl — bitta DOIRA**, markazi SAQLANMAYDI: korxonaning yagona nuqtasi
  (`attendance_rules.location`, sex joyi). Indeks O'zbekistonda
  ishlatilmaydi, chizilgan shakl va bir nechta zona ATAYLAB yo'q (zona
  bo'yicha narx / yo'l haqi — alohida qaror).
- **Radius kiritilmaguncha hudud YO'Q** (`radiusKm: null` — standart):
  tizim bilmagan chegarani o'zi o'ylab topmaydi. Sex nuqtasi bo'lmasa ham
  hukm yo'q; `/companies/branding` hududni faqat ISHLAYDIGAN holda yuboradi
  (`serviceAreaView`: radius + markaz), aks holda `null`.
- **Xodim — ogohlantirish, to'siq EMAS:** forma xaritasi ostida «Nuqta
  sexdan 350 km uzoqda — xizmat hududidan tashqarida. Manzil to'g'ri bo'lsa
  davom eting» (`CustomerLocationPicker`, `useServiceArea`); saqlash ochiq.
  Server xodim yo'lida hududni TEKSHIRMAYDI.
- **Qidiruv avval hudud ICHIDAN** (`GeocodeService.search(q, near)`,
  `areaFor`): Nominatim `viewbox` + `bounded`, Yandex `bbox` (u faqat
  ustuvorlik — natija o'zimizda kesiladi); to'rtburchak hududdan 20% keng.
  Hududda topilmasa — oddiy qidiruv (uzoq manzil ham topilsin, forma uni
  ogohlantiradi). Kesh kaliti hududni o'z ichiga oladi — bir korxonaning
  natijasi boshqa shahardagi korxonaga chiqmasin. Korxona hududi xotirada
  1 daqiqa turadi: radius o'zgarsa qidiruvga shuncha kechikib yetadi.
- **Mijoz kanali (bot, Kabinet) — korxona tanlaydi** (`outside`):
  `flag` (STANDART) — so'rov qabul qilinadi, «Murojaatlar» kartasida
  manzil ostida «Xizmat hududidan tashqarida · sexdan 48 km»
  (`outsideAreaKm`); `reject` — `CustomerBotRequestService.submit`
  `outside_area` qaytaradi: botda `orderOutsideArea` (telefon bilan),
  Kabinetda `code: OUTSIDE_SERVICE_AREA`. Faqat mijoz JOY yuborgan bo'lsa —
  joysiz so'rovda hukm yo'q.
- Masofa to'g'ri chiziq bo'yicha (yo'l bo'ylab emas) — sozlama kartasi buni
  aytadi. UI: «Sozlamalar → Ish qoidalari → Logistika → Xizmat hududi»
  (`ServiceAreaCard`, formaning maydoni — sahifa saqlashi bilan).
- Tekshirilmagan: bot va Kabinetdagi `reject` yo'li va so'rov kartasidagi
  belgi jonli sinalmagan (lokal bazada bot so'rovi yo'q edi) — faqat sof
  qoida testlari.
Guardlar: `common/settings/service-area.spec.ts`, frontend
`modules/customers/service-area.spec.ts`.

## Demo avatarlar — chizilgan, surat EMAS

Demo korxona xodimlariga profil rasmi `modules/seed/demo-avatars.ts` dan
CHIZILADI (ismdan kelib chiqadigan SVG, har safar bir xil) va
`/uploads/demo-avatars` ga yoziladi. Haqiqiy odam surati ishlatilmaydi.
Seed (`seedDemoAvatars`) faqat rasmi YO'Q xodimga qo'yadi — qo'lda
yuklangan rasm almashtirilmaydi, rahbarga tegilmaydi. Mavjud bazaga
qo'yish: `npm run db:seed-avatars`. Bu YUZ IZI EMAS — yuz orqali kirish va
davomat uchun haqiqiy yuz alohida kiritiladi.

## Fayl yuklash — foydalanuvchi SO'ROVDAN olinadi

Multer callbacklari (`destination`, `filename`, `fileFilter`) fayl oqimi
hodisasidan chaqiriladi va u yerda `TenantContext` (AsyncLocalStorage)
ko'rinmasligi mumkin: so'rov tanasi sarlavhalardan KEYIN kelsa (proksi
ortida, ya'ni serverda doim) kontekst bo'sh bo'ladi. Shu sababdan serverda
profil rasmi «Foydalanuvchi aniqlanmadi», logo esa «Korxona aniqlanmadi»
bilan rad etilardi — lokalda tana sarlavhalar bilan birga kelgani uchun
xato umuman sezilmasdi. Callback ichida kim yuklayotgani `req.user` dan
olinadi (`uploads.controller.ts` → `uploader(req)`); handler ichida
kontekst odatdagidek ishlaydi. Guard: `modules/uploads/upload-context.spec.ts`.

Web'da profil rasmi yuklashdan oldin brauzerda kichraytiriladi
(`lib/resize-image.ts`): telefon surati 2 MB chegaradan katta bo'ladi.

## Platforma (super admin) tomoni

**Platformaning o'z korxonasi mijoz EMAS.** Super admin ham bir korxonaga
biriktirilgan (`users.company_id` majburiy), lekin u SaaS mijozi emas:
ro'yxat, statistika, MRR va trendlarga kirmaydi, arxivlash/o'chirish esa
umuman taqiqlangan (u bilan birga super admin hisobi ham o'chib ketardi).
Belgisi ustunda saqlanmaydi — **super admin qaysi korxonada bo'lsa, o'sha
korxona platformaniki**: `common/services/platform-tenant.service.ts`
(`applyCustomerScope` / `isPlatform`). Yangi «mijozlar bo'yicha» so'rov
yozsang, shu scope'ni qo'sh.

**`super_admin` rolini korxona ichidan berib bo'lmaydi.** Rol ro'yxati
`COMPANY_ASSIGNABLE_ROLES` (enum'dan hosil bo'ladi) bilan qulflangan — aks
holda korxona rahbari o'ziga platforma huquqini ochib olardi. Guard:
`modules/users/user-role-guard.spec.ts`.

**Platforma paneli raqamlari bitta sof funksiyadan.** `platform-portfolio.ts`
(`buildPortfolio`) — kartalar, doiraviy diagramma va ish navbati SHU yerdan
chiqadi va hammasi **hisoblangan holat** (`resolveSubscription`) bo'yicha
sanaladi, xom `subscription_status` bo'yicha emas. Yangi ko'rsatkich qo'shsang
shu funksiyaga qo'sh, alohida `COUNT(*)` yozma — ilgari shu sababdan bitta
ekranda «4 faol» va «3 faol» yonma-yon turardi.

**Rahbarsiz korxona — o'lik korxona.** Unga hech kim kira olmaydi va ichidan
tuzatib bo'lmaydi, shuning uchun rahbar tayinlash/parol tiklash faqat
platformada: `POST /companies/:id/admins`,
`POST /companies/:id/admins/reset-password`. Panelda alohida karta va
`/companies?admin=none` filtri bor.

**Korxonani o'chirish — bog'lanish TARTIBIDA va bitta tranzaksiyada.**
Tenant jadvallari orasida `RESTRICT` bog'lanishlar bor (`orders → customers`,
`order_items → services`, `money_transfers → money_places`), shuning uchun
tozalash tartibi sxemadan hisoblanadi: `company-purge-order.ts` →
`orderTablesForPurge` (bola otadan oldin). Ilgari tartib tasodifiy edi va
buyurtmasi bor korxona umuman o'chmasdi, jurnalda esa «o'chirildi» yozuvi
qolardi — audit endi tranzaksiya ICHIDA. «Bo'sh korxona» ta'rifi ham
kengaygan: buyurtmasiz, lekin pul izi bor korxona (`OTHER_BUSINESS_TABLES` —
kassa o'tkazmasi, oylik, obuna to'lovi …) darrov o'chirilmaydi. Yangi
`RESTRICT` bog'lanish qo'shsang hech narsa qilish shart emas; yangi PUL
jadvali qo'shsang uni shu ro'yxatga yoz. Guard:
`modules/companies/company-purge.int.spec.ts` (haqiqiy baza — mock bu
xatoni ko'rmaydi).

**Demo korxona — `companies.is_demo`.** Ko'rsatish/sinov uchun ochilgan
korxona ichida buyurtma va to'lov to'planadi, lekin u haqiqiy mijoz emas;
belgisiz uni o'chirish uchun arxivda 365 kun kutish kerak edi. Belgi
korxona ochishda yoki keyin korxona sahifasida qo'yiladi («Demo deb
belgilash»). YAGONA oqibati: `isPurgeEligible` uni darrov o'tkazadi — nom
tasdig'i baribir so'raladi. Himoya — obuna to'lovi: to'lagan korxonaga
belgi qo'yilmaydi (`assertCanBeDemo`), belgi qo'yilgandan keyin to'lagan
bo'lsa esa belgi kuchini yo'qotadi (`hasPaidInvoice`). Platforma
statistikasiga ta'sir QILMAYDI — demo korxona hozircha sonlarda sanaladi.

**Rahbar telefoni serverda kanonik shaklga keltiriladi** (`+998XXXXXXXXX`,
`common/utils/login-phone.util.ts`): login aynan mos satrni qidiradi, ya'ni
boshqacha yozilgan raqam ikkinchi foydalanuvchi bo'lib ketardi. Korxona
ochilishi ham jurnalga tushadi (`note: 'create'`).

**Jurnalning yashash muddati ikki xil.** `domain_audit_logs` ilgari faqat
`companies.audit_retention_days` bo'yicha tozalanardi — ya'ni MIJOZ o'z
muddatini pasaytirib, platformaning to'lov/obuna dalilini o'chirib yubora
olardi. Endi «platforma dalili» (`entity_type = 'subscription'` YOKI
`actor_role = 'super_admin'`) alohida `platform_settings.
platform_audit_retention_days` bilan boshqariladi, **standart 0 = cheksiz**.
Korxonaning o'z sozlama tarixi esa o'z muddati bo'yicha qoladi. Guard:
`common/services/audit-retention.spec.ts`.

**Platforma izlari `/platform/audit` da ko'rinadi.** Korxona ichidagi «Nazorat
jurnali» tenant bilan chegaralangan, shuning uchun korxona ochish/arxivlash/
o'chirish va obuna amallari alohida sahifada. Jurnaldagi `note` — ichki kod,
UI'da `platformAudit.notes.*` orqali o'zbekchaga o'giriladi (yangi kod
qo'shsang tarjimasini ham qo'sh).

## Buyurtma ochishda manzil — Kabinet uslubida (2026-11-22)

`OrderAddressBlock` (`components/orders/address`, «Buyurtma ochish» →
manzil kartasi; `CustomerLocationPicker` boshqa ekranlarda qoladi): tepada
mijoz Kabinetda saqlagan manzillar (`GET /customers/:id/addresses`, bir
bosishda — nuqta `office`, aniq), tanlangan manzil kartasi (kichik OSM
plitkasi, nuqta holati, «Xaritada o'zgartirish»), podyezd · qavat ·
xonadon · mo'ljal ALOHIDA maydonlarda, pastda «Haydovchi ko'radi: …».
Bazaga avvalgidek BITTA `address_details` matni (`composeAddressDetails` ↔
`parseAddressDetails`, `modules/customers/address-details.ts`); Kabinet/bot
yozgan to'liq matn (« · » bilan) `splitFullAddress` bilan ko'cha va
tafsilotga ajraladi (ilgari hammasi «Manzil» maydonida, «Mo'ljal» bo'sh edi).
Xaritada belgilash — `MapPickDialog`: nuqta markazda qotgan, xarita
suriladi, nom o'zi yangilanadi (uy raqami ko'cha bilan), qidiruv tepada;
koordinata va texnik yozuv yo'q; tanlangan nuqta `map` (taxminiy).

## Xizmat ≠ buyum, tayyor shablonlar, tarjimalar (2026-11-22)

`services.item_name` («Gilam») — BUYUM, mijoz ko'radi: Kabinet («Nimani
yuvamiz?», narxlar, buyurtma qatorlari), bot ro'yxatlari, chek («Gilam ·
3 ta»), yorliq. `services.name` («Gilam yuvish») — XIZMAT: narx, hisobot,
ish haqi tariflari, xodim ro'yxatlari, operator ko'radigan so'rov.
`services.item_kind` (`carpet|quilt|curtain|sofa|other`) — rasm shundan
(ilgari nomdan taxmin, «Palos» adashardi). Qoida BITTA faylda —
`common/settings/service-catalog.ts` (`serviceItemName`, `serviceItemKind`,
`localizedService`); maydon bo'sh eski xizmatda — nomdan taxmin. Migratsiya
`1793670000000` mavjudlarni to'ldiradi. Yangi «mijozga xizmat nomi» joyi
yozsang `localizedService(...).itemName` dan ol, `service.name` dan emas.
**Tarjimalar** — `services.translations` (`{ru:{name,itemName,description},
en:{…}}`, `sanitizeServiceTranslations`): bo'sh — o'zbekchasi; o'zbek kirill
va yangi alifbo YO'Q — avtomatik o'giriladi (Kabinet javobi oxirida). Faqat
mijoz yo'lida (Kabinet tili, bot uz/ru); xodim interfeysi va chop etish
o'zbekcha nomda. **Tarjima kiritilmagan bo'lsa — lug'at** (`ITEM_DICTIONARY`,
`dictionaryItemName`: Gilam → Ковёр/Carpet, Palos, Ko'rpacha, Parda, Divan …),
lug'atda yo'q nom o'zbekcha qoladi; migratsiya `1793680000000` mavjud
xizmatlarga lug'atdan yozadi. Birliklar ham tilda (`м`, `м²`, `кг`). **Shablonlar** — `SERVICE_TEMPLATES` (`GET
/services/templates` — korxonada yo'qlari, `POST /services/from-templates`
— har biri oddiy `create`): nom, buyum, tur, birlik, tavsif va ru/en tayyor;
narx va xodim haqi ATAYLAB yo'q, tavsifda va'da/muddat/chegirma/usul yo'q
(guard `service-catalog.spec.ts`). UI: «Xizmatlar» → «Shablondan qo'shish»
(`ServiceTemplatesDialog`: belgilash → narx va haq; haqsiz qator sariq,
«Ishga tayyorlik» to'sig'i aytiladi), formada «Buyum nomi», «Buyum turi» va
yig'iladigan «Boshqa tillarda».

## Mobil ilova ↔ web ulashilgan qatlami

**MOBIL ISHLAB CHIQISH TO'XTATILGAN (2026-11-01, foydalanuvchi qarori).** Avval
WEB to'liq tugallanadi va tizim to'g'ri quriladi, mobil keyin qilinadi — parallel
EMAS. Yangi funksiya va ekranni `mobile/` ga yozma, web bilan birga moslashtirma,
«mobilda ham» deb reja tuzma. Ulashilgan `frontend/src/modules/*` o'zgarsa mobilni
qo'lda to'g'rilash ham shart emas. Foydalanuvchi ochiq aytmaguncha to'xtab turadi.

`mobile/` — Expo (SDK 54) + expo-router + NativeWind. Unda **web bilan
ulashilgan domen qatlami** ishlatiladi: `frontend/src/modules/*` (axios
chaqiruvlari, zod sxemalari, tiplar, react-query hooklari) va
`frontend/src/i18n/locales` (tarjimalar). Nusxa YO'Q — Metro aliaslari
orqali o'sha fayllarning o'zi bog'lanadi (`mobile/metro.config.js`).

**Amaliy oqibati:** backend shartnomasi yoki menyu o'zgarsa, web va mobil
BIR VAQTDA yangilanadi. Modulga o'zgartirish kiritayotganda ikkala
platformani ham nazarda tuting.

- `mobile/src/lib/role-access.ts` — `frontend/src/lib/role-access.ts` ning
  re-eksporti. Sidebarga qo'shilgan yangi band mobil «Yana» ro'yxatida
  o'z-o'zidan chiqadi; mobil marshrutlari ham web yo'llari bilan bir xil
  yozilgan (`/my-account`, `/debtors`, `/cash-handover` ...).
- Platformaga bog'liq qismlar mobil `src/` da: axios mijozi (SecureStore
  token'i), toast, i18n do'koni, dizayn tizimi.
- **Ikki fayl mobilda import qilinmaydi** (web'ga bog'langan):
  `modules/auth/hooks/useAuthMutations.ts` va
  `modules/notifications/hooks/useRealtimeStream.ts`. Ularni chiqaradigan
  barellar o'rniga chuqur import ishlatiladi.
- Yangi tarjima kaliti **to'rtala tilga** qo'shiladi; mobil-only matnlar
  `mobile.*` bo'limida. Guard: `mobile/npm run check:i18n`.

**Push bildirishnoma — to'rtinchi kanal.** `NotificationChannel.PUSH` mobil
ilovaga boradi (`notifications/channels/push.channel.ts`, `user_push_tokens`).
U ham mavzu sozlamasiga bo'ysunadi, ya'ni yangi bildirishnoma qo'shganda
«Bildirishnoma mavzulari» qoidasi push'ga ham taalluqli. Mijozga push yo'q —
u ilovadan foydalanmaydi.

Batafsil: `mobile/AGENTS.md`.

**Ulashilgan qatlam UI'ga bog'lanmasin.** `modules/*` dagi fayl web
komponentini import qilsa (masalan `@/components/ui/badge`), mobil uni
o'qiy olmaydi. Shu sababli sof ma'lumot/mantiq alohida faylga ajratiladi
va web ustiga o'z uslubini qo'yadi — namunalar:
`modules/reports/waiver-type-ids.ts` va
`modules/notifications/notification-icons.ts`.

## Buyruqlar (mobile/)
- `npm start` — Metro
- `npm run check` — i18n guard + TypeScript
- `npm run bundle:check` — iOS/Android bundle'ini haqiqatan yig'ib ko'rish
- `./scripts/web-preview.sh` — ilovani web'ga eksport qilib, brauzerda
  ko'rish/suratga olish (faqat vizual tekshirish uchun)

## Buyruqlar (backend/)
- `npm run start:dev` — ishga tushirish
- `npm test` — testlar (`.int.spec` chetlanadi)
- `npm run test:ai-sync` — AI sinxronlik guardlari (bilim bazasi + sahifa lug'ati)
- `npm run test:knowledge` — faqat bilim bazasi guardi
- `npm run migration:run` — migratsiyalar

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
