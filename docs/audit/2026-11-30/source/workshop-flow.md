# Sex oqimi — yorliq, shartnoma, jismoniy joylar, muddatlar, ishga tayyorlik

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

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
