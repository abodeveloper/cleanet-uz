# Umumiy qoidalar, brend va texnologiyalar

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.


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
