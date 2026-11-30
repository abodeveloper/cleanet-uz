# Mijoz nuqtasining manbasi va xizmat hududi

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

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
