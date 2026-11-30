# Mijoz Kabineti (Mini App) va e'lonlar

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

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
