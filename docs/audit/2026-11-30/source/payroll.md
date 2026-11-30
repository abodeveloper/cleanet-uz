# Ish haqi (payroll) — agent qoidalari

> CLAUDE.md dan ko'chirilgan. Ish haqi, xodim hisobi, rag'bat, to'lov jadvali yoki
> muhrlashga tegishli kodni o'zgartirishdan oldin o'qing.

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

## Ish haqi davri — KUN chegarasi va tashib ketish

**Chegara — BIZNES KUNI (Toshkent), lahza emas.** Yagona manba:
`common/utils/date-range.util.ts` → `businessDayEdge`, uni `parsePeriod`
chaqiradi. Hisobotlardagi `resolveDateRange` ham shu ikki helper ustida
(`startOfBusinessDay` / `endOfBusinessDay`) — ikkalasi bitta qoidaga
bo'ysunadi.

**Mijoz KALENDAR KUNINI yuboradi** (`2026-09-19`), `…T00:00:00` /
`…T23:59:59` satrini EMAS. Ilgari shunday satr yuborilar, jarayon esa UTC da
ishlagani uchun (`timezone.setup.ts`) chegara Toshkent yarim tuniga emas,
ERTALABKI 05:00 ga tushardi. Oqibati to'rt joyda ko'rinardi: davr boshidagi
00:00–05:00 ish kirmasdi, davr oxiridan keyingi 00:00–05:00 ish kirib ketardi,
SALARY chiqimi (`spentAt = to`) bir kun keyinga yozilardi va ekranda oxirgi
kun bir kun oldinga surilib ko'rinardi. Guardlar:
`common/utils/business-day-edge.spec.ts` (backend) va
`modules/payroll/period-boundary.spec.ts` (frontend — butun `frontend/src` da
shu shakl qaytib kelmaganini tekshiradi).

**Davr sanasi ekranda ham, qog'ozda ham ANIQ** — «Bugun/Ertaga» emas
(`useFormatDate().formatDateAbsolute`). Nisbiy nom o'qilgan kunga bog'liq:
imzolanadigan ro'yxatda «Davr: 1 sentabr — Ertaga» bo'lib chop etilgan qog'oz
ertasiga qaysi kun haqida ekanini ayta olmaydi. Guard:
`lib/format-date.absolute.spec.ts`.

### Yopilgandan KEYIN tushgan haq yo'qolmaydi

**Sex ishi — ISH TUGAGAN kuni (MUHIM).** Yuvish, qadoqlash va joyida
yuvish haqi `work_log.completedAt` ga bog'lanadi — buyurtma yakunlanishini
KUTMAYDI va buyurtma HOLATIGA qaramaydi (bekor qilingan buyurtmada ham
bajarilgan ish to'lanadi). Summa m² × tarif — ish tugaganda aniq («Narx
ulushi» olib tashlangan). Ilgari buyurtma yopilgan kun olinardi: yuvuvchi
mijoz omborda saqlagan gilam uchun haftalab kutar, bekor qilingan
buyurtmada esa umuman olmasdi — foydalanuvchi: «ular ishlaganidan darrov
yoziladigan bo'lishi kerak».

**Qayta yuvish — o'sha summa AVTOMATIK qaytariladi.** Buyum qaytganda
(`markWorkCompletionsReturned` — yagona nuqta) har qaytgan yozuv uchun
tizim jarimasi `rewash_pay_back` yoziladi (`reverseWorkPayForReturn`):
aynan hisobga tushgan summa (`logMeasureAndEarn` × ulush), yozuv esa
`pay_reversal_adjustment_id` bilan bog'lanadi. Yuvilgan kunda +, qaytgan
kunda − — tarix va muhrlangan oy o'zgarmaydi. Hisob QAYTARILGAN yozuvni
faqat shu bog'lanish bilan oladi: eski qaytarilganlar hech qachon hisobga
tushmagan. Sozlanadigan qat'iy qayta yuvish jarimasidan (`rewash`)
ALOHIDA — u xato uchun jazo, bu olingan pulning qaytishi. Faqat haqiqatan
hisobga tushgan ish qaytariladi (ish tarifi yoqilgan yoki o'chirishda
yozib qo'yilgan). Migratsiya `1792220000000-WorkPayOnWorkDone`.

**Haydovchi foizi va operator komissiyasi — buyurtma YAKUNLANGANDA**
(`ord.completedAt`): ular buyurtma SUMMASIDAN, summa esa shunda aniq.
Bekor qilingan buyurtmada ular YO'Q va bu ataylab: aks holda operator
soxta buyurtma ochib, bekor qilib komissiya yozib olardi.

**Haydovchining SAFAR summasi — safar KUNI** (`driverPickupFee` /
`driverDeliveryFee`, korxona sozlamasi va shaxsiy reja). Olib kelishda
`pickedUpAt`, yetkazishda `deliveredAt` kuni yoziladi va buyurtma keyin
bekor qilinsa ham QOLADI — safar bajarilgan, u sex ishi bilan bir qoida.
Soxta buyurtma xavfi yo'q: summa buyurtma summasiga bog'liq emas va safar
haqiqiy harakatdan (topshirish/yetkazish) keyin yoziladi.
- Summa safar paytida buyurtmaga MUZLATILADI (`orders.driver_*_fee`,
  `freezeOrderPickupPercent` / `freezeOrderDeliveryPercent` foiz bilan
  birga). Muzlatilmagan eski safar = 0: aks holda funksiya yoqilgan kuni
  o'tgan safarlar birdan pul bo'lib chiqardi.
- Muhr FOIZDAN ALOHIDA (`pickup_fee_payroll_id`, `delivery_fee_payroll_id`):
  ikkalasi boshqa-boshqa kunda yoziladi va biri yopilganda ikkinchisi hali
  ochiq bo'lishi mumkin.
- Safar sanog'i (`pickups` / `deliveries`) ikki marta qo'shilmaydi: safar
  summasi bor buyurtmada safar SAFAR kuni sanaladi, foiz qatori esa sanoqsiz.
- Hisob: `addDriverTripFees`; kunlik grafik va «qaysi buyurtmadan» ham shu
  qoida (`getWorkerDailyVariable`, `getWorkerOrderBreakdown`). Migratsiya
  `1792280000000-DriverTripFee`.

Shuning uchun yopish preview'ida (`includePaid = false`) so'rovda
PASTKI CHEGARA ATAYLAB YO'Q — faqat `paidAt IS NULL` va
`completedAt <= to`. Ya'ni qachondir o'tib ketgan, hali to'lanmagan ish
keyingi yopishda o'zi tushadi. Uchala manbada ham shunday: yuvish/qadoqlash
(`work_log.paidAt`), haydovchi (`pickup/deliveryPayrollId`), operator
(`operatorPayrollId`). Bu ustunlarni yangi shox yozsang ham tekshir —
ularsiz ish ikki marta to'lanadi.

`includePaid = true` (ko'rish/hisobot) esa aksincha, qat'iy oyna:
`completedAt BETWEEN from AND to`.

**Yakunlanmagan buyurtma yopishga kirmaydi va bu KO'RSATILADI** —
`getPendingCompletionStats` yopish ekranida «N ta buyurtmada ish bor, lekin
hali yetkazilmagan» deb ogohlantiradi. Ogohlantirishni olib tashlama: aks
holda odam yopgach haq qayerga ketganini bilmay qoladi.

**Kunlik asosiy haq esa KUN bo'yicha va faqat BIR MARTA.** U buyurtma
yopilishidan mustaqil (`collectDailyActivityDays` — yuvuvchida
`work_log.completedAt`, haydovchida `pickedUpAt`/`deliveredAt`, operatorda
`createdAt`), lekin `markDay` allaqachon yopilgan davr kunlarini o'tkazib
yuboradi (`isBusinessDayCovered`) — ikki marta to'lamaslik uchun. Oqibati:
kun yopilgandan KEYIN o'sha kunga birinchi ish yozuvi tushsa, o'sha kunning
kunlik bazasi olinmay qoladi. Shu sababdan davr kun OXIRIDA yopiladi.

### Xodim hisobi JONLI — yopish qoldiqni o'zgartirmaydi

Qoldiq = **tasdiqlangan + to'planmoqda + cho'ntak chiqim − berilgan**:

```
accrued  payroll_entries (FINALIZED) + payroll_adjustments
pending  computeEmployeePay(yopilmagan oyna, includePaid = false)
```

**`pending` — formulaning TO'LA a'zosi, ko'rsatkich emas**
(`payroll-math.ts` → `computeAccountBalance`). Ilgari qoldiq faqat
YOPILGAN davrlardan yig'ilar, jarima esa (qayta yuvish, kechish, qo'lda)
hodisa kunida darhol ayirilardi — ya'ni **minus bugun, plyus oy
oxirida**. Kunlik ishlab kunlik oladigan xodimda bu ochiq yolg'on
berardi: bugun ishladi-yu qoldiq 0 bo'lar, jarima olgan bo'lsa MANFIY
chiqib «xodim qarzdor» deb turardi — holbuki kassir unga pul berishi
kerak edi. Sahifada buning uzr banneri turardi («Avval hisoblang, keyin
to'lang»).

**Yopish endi qoldiqni O'ZGARTIRMAYDI** — u faqat `pending` ni `accrued`
ga ko'chiradi (buxgalteriya muhri). Shuning uchun kassir yopishni
kutmasdan istalgan kuni to'lay oladi va `employee_payments` ning avans
mexanizmi oy oxirida o'zi hisob-kitob qiladi.

**Oyna — `resolveOpenPeriod`:** oxirgi yopilgan **DAVR** ertasidan
bugungacha — keyingi yopish aynan shu oraliqni muhrlaydi, ya'ni
yopilgandan keyin qoldiq sakrab o'zgarmaydi. Hech narsa yopilmagan
bo'lsa **O'TGAN oy boshidan** (joriy oy boshidan emas): aks holda har
oyning 1-kuni, avtomatik yopish o'tgan oyni muhrlaguncha, o'tgan oyning
asosiy maoshi qoldiqdan jimgina tushib qolardi. Undan uzoqqa ataylab
bormaydi — tizimga ulanishdan oldingi oylarning maoshi allaqachon
tashqarida to'langan pul. Yakka (`worker`) yopishlar oynani
qisqartirmaydi va `isBusinessDayCovered` filtridan o'tadi.

Ro'yxat va tafsilot BIR XIL oynadan oladi (`pendingByWorker`) — ikki
joyda ikki oyna bo'lsa qoldiqlar bir-biriga to'g'ri kelmasdi. Tafsilotdagi
ochiq formula ham `pending` ni ko'rsatadi (faqat noldan farqli bo'lsa),
aks holda hadlarni qo'shgan odam qoldiqdan boshqa son olardi.

Guard: `modules/payroll/live-balance.spec.ts`.

**Ekranda — OYLIK KO'CHIRMA, buxgalteriya atamasi EMAS (MUHIM).** Xodim
hisobi (web, xodimning o'z sahifasi, mobil) bank ko'chirmasi modelida:
tepada bitta raqam («Bu xodimga beriladi»), ostida oy bo'yicha KUNMA-KUN
qatorlar va har kun oxiridagi qoldiq. Ilgari bitta hisob uch xil
ko'rinishda turardi — hamma vaqt uchun jamlangan kvitansiya, to'rtta tab
(jurnal / mukofotlar / jarimalar / cho'ntak chiqimlari) va «Avans»,
«Hisob-kitob», «Mukofot berildi», «Ish haqi yopildi» turlari bilan
jurnal; foydalanuvchi «hamma narsa chalkashib ketyapti» deb ko'rsatgan.
Jamlangan summalar vaqt o'tgan sari tekshirib bo'lmas bo'lib o'sardi,
kunlik ish esa jurnalda UMUMAN yo'q edi — qoldiq har kuni o'sardi-yu,
nega o'sgani yozilmasdi (Uber/Wolt daromad ekrani shu savolga javob).

Ekranda faqat BESH so'z: **Ish** (kun qatori: o'sha kuni yopilgan
buyurtmalar + kunlik tarif; oklad alohida «Oylik maosh» qatori),
**Mukofot**, **Jarima**, **Xarajat qaytariladi**, **Berildi**. Avans,
hisob-kitob va xarajat qaytarish — kassir uchun bitta harakat, shuning
uchun hammasi «Berildi» turida (filtr ham bitta). Lekin qator SARLAVHASI
pul nima uchun berilganini aytadi: «Avans» va «Xarajat qaytarildi»
(`rows.reimbursement`) — ilgari xarajat qaytarish «Berildi» bo'lib,
sababi ostida kichik harfli izoh bo'lib turardi. Avans alohida tushuncha emas: qoldiqdan ko'p
berilsa qoldiq minusga o'tadi. Naqd berilgan mukofot BITTA qator
(`paidOut`, qoldiqqa ta'siri 0) — ilgari ikki qator bir-birini bekor
qilardi. Oyni muhrlash ko'chirmada qator bo'lmaydi.

**Yagona manba:** backend `modules/payroll/account-statement.ts`
(`buildAccountStatement`, `reconcileEvents`) va
`PayrollService.getStatement` (`GET /payroll/accounts/:id/statement`,
`GET /payroll/me/statement`, `?month=YYYY-MM`); web/mobil oynasi
`frontend/src/modules/payroll/account-statement.ts`, ekranlar
`AccountStatementView` (web) va `AccountStatementList` (mobil).

**INVARIANT: oy boshi + qatorlar = oy oxiri, joriy oyda oy oxiri =
xodim qoldig'i — so'mma-so'm.** Buning uchun oy boshi TO'G'RIDAN
hisoblanmaydi: `balance − Σ(oy boshidan keyingi barcha qatorlar)`.
Hisob va ko'chirma bitta joydan o'qiydi (`loadAccountCore`).
- Ish kunlarga `computeEmployeePay(..., { collectDays: true })` bilan
  bo'linadi (`dayWork`): o'zgaruvchi haq buyurtma YOPILGAN kunga,
  kunlik tarif ishlangan kunga. Oynadan oldin yopilgan, lekin hali
  to'lanmagan ish oyna BOSHIGA yoziladi.
- Muhrlangan oy kunlari qayta hisoblanadi, jami esa varaqadagi summaga
  tenglashtiriladi — farq alohida «Oylik varaqadagi tuzatish» qatori
  (`reconcileEvents`). Farqni yashirish ko'chirmani qoldiqdan jimgina
  ajratib yuborardi.
- Eng eski oy — birinchi ishga kirgan oy, qo'shilgan oy YOKI eng eski yozuv (`firstMonth`).

**«Nimadan daromad keldi?» — buyurtma va ISH TURI bilan.** «Ish haqi»
qatori ostida har bir yopilgan buyurtma: raqami, xodim nima qilgani va
summasi — «#3 · Yuvish: Ko'rpacha yuvish 2 dona · Qadoqlash: Gilam yuvish
12 m² — 46 000» (`orderRefs[].lines`: `WorkLine` = rol + xizmat + birlik +
o'lcham; `groupWorkLines` ish oqimi tartibida). Faqat «Ish · 18 m² · 2 dona»
yozilganda xodim yuvdimi, qadoqladimi — bilinmasdi (foydalanuvchi shuni
ko'rsatgan). «Kutilmoqda» kartasi ham xuddi shu `lines` bilan.

**«Ish haqi» qatori YIG'ILGAN** (`openWorkDays`): yopiq holda faqat
«Ish haqi | N ta buyurtma yopildi | summa ⌄»; bosilsa ichki panelda
buyurtmalar (raqam belgisi · qilingan ish · summa) va pastida «Qanday
hisoblandi» (to'liq jadval oynasi). Ochiq ro'yxat kunlarni cho'zib,
hisob tarixini o'qib bo'lmas qilardi. Ajratgich hamma joyda «|».

**Kunlik maosh va ish haqi — IKKI qator** (`daily` tepada, `work` ostida). Kunlik
tarif ishlagan KUN uchun, ish haqi yopilgan BUYURTMALAR uchun: ular bitta
«Ish haqi · 3 ta buyurtma yopildi» qatoriga qo'shilganda kunlik maosh
go'yo buyurtmadan kelgandek ko'rinardi (foydalanuvchi shuni ko'rsatgan).
Jamida ikkalasi alohida: «Asosiy maosh» (`totals.salary` = oylik ulushlari
+ kunlik) va «Ish haqi» (`totals.earned`). Ish haqi qatorida har buyurtma
faqat QILINGAN ISH va summa bilan («#2 · Yuvish: Gilam yuvish 6 m² —
15 000»); formula, ulush, o'lcham va sana — «Batafsil» oynasida
(foydalanuvchi bitta kartaga yig'ishni ham, qatorda formulani ham rad
etgan: «kunlik maosh tepada, pastda qilgan ishi — shunisi yaxshi edi»).

**Oylik maosh — kunlarga bo'linadi, ekranda BITTA blok.** Backend okladni
kunlik ulushlarga bo'ladi (`earningEvents`, qoldiq oxirgi kunga — yig'indi
bo'lakka AYNAN teng), shuning uchun «Kun oxirida» qoldig'i to'g'ri. Ekran
ulushlarni `salaryBlocks` bilan oy boshidagi bitta blokka yig'adi va
kunlardan chiqaradi (`daysWithoutSalary`). Ilgari bo'lak oxirgi kunga
tushardi: «Bugun: Oylik maosh +416 667» go'yo bugun shuncha pul
tushgandek ko'rinardi. Jamida oylik alohida (`totals.salary`),
«Ish haqi» (`totals.earned`) — oyliksiz.

**«Yakunlanishi kutilmoqda» — FAQAT haydovchi va operator** (`pendingWorkOf`,
faqat joriy oyda): ularning haqi buyurtma summasidan, buyurtma yopilganda
tushadi. Sex xodimida bu karta YO'Q — uning ishi ish tugagan kuni
hisobga tushadi. Karta buyurtma raqami, holati, o'lchami va taxminiy
summani ko'rsatadi, lekin QOLDIQQA KIRMAYDI (Uber/Wolt «pending»):
buyurtma summasi o'zgarishi yoki buyum qaytishi mumkin. Qoidalar
hisob-kitob bilan bir xil: `resolveRates` + `logMeasureAndEarn`,
to'lanmagan ish, operatorning minimal summa sharti.

**Hisob sahifasi — qoldiq + IKKI TAB.** Bitta ekranda ma'lumot ko'payib
ketgan edi (qoldiq, tarif kartasi, kutilayotgan ish, ko'chirma). Endi:
qoldiq kartasi har doim tepada va uning ostida bir qatorlik xulosa —
maosh turi belgisi + «Pul beriladi: …» (+ «Batafsil») — «qanday maoshda
ishlaydi» tab almashtirmasdan ko'rinsin; so'ng tablar (`?tab=`):
«Hisob tarixi» (odatiy — kutilayotgan ish + oy bo'yicha harakatlar) va
«Tarif» (to'liq tarif kartasi). Ikki tab telefonda ham yonma-yon.
Ekranda «ko'chirma» so'zi YO'Q — bank atamasi, sex rahbari uni ishlatmaydi
(foydalanuvchi «nega ko'chirma?» deb so'ragan); kodda nom qolgan.

**Tafsilot SAHIFANING O'ZIDA — yig'iladi, oyna YO'Q (qoida).** Qatori
ko'p bo'lgan bloklar («Ish haqi» qatori, «Yakunlanishi kutilmoqda» kartasi)
yopiq turadi: sarlavhada son va summa, bosilganda o'sha yerda jadval
ochiladi (`WorkOrderCards`). Oyna faqat AMAL uchun (to'lov, jarima, tahrir):
u ma'lumotni kontekstdan uzib, sahifa ustida sahifa ochardi. Ilgari
«Qanday hisoblandi» oynasi (`WorkPayDialog`) bor edi — o'chirildi.
- Jadval: Buyurtma | Ish (tur, xizmat, buyum, vaqt, ulush) | O'lcham |
  Hisob («6 m² × 2 500», «280 000 × 5%») | Ish haqi; pastida jami.
  «O'lcham» faqat sex ishida (`hasShop`) — haydovchi/operatorda yo'q.
  «Kutilmoqda» da buyurtma raqami ostida HOLATI (nega hali yopilmagan).
- Mijoz ismi/telefoni YO'Q — foydalanuvchi: «haydovchiga mijoz
  ism-familiya nimaga kerak, buyurtma raqami, puli va qanday hisoblangani
  yetadi». `WorkOrderContext` da mijoz yo'q.
- Ochiq qatorda hover YO'Q — qator ichidagi jadval bilan birga bo'yalib,
  qora mavzuda hammasi qo'shilib ketardi.
Guard: `pay-terms.spec.ts` (oyna qaytib kelmasin, mijoz yo'q).

**Hisob tarixidagi HAR qator ham shunday** (`openRows`, `rowText` →
`summary` + `details`). Yopiq holda: nom, BITTA qisqa izoh, summa va ⌄;
ochilganda ikonkali kichik kartochkalar (`DETAIL_ICON`) — «Turi / Izoh / Bergan», «Toifa / Holati»,
«Asl yozuv / Sabab / Bekor qildi». Ilgari hammasi «Avans | oylikdan ushlab
qolinadi | Avans berdim | Bergan: …» bo'lib bitta satrga tiqilardi —
foydalanuvchi «parametri ko'p joylar» deb ko'rsatgan. Aytadigan qo'shimcha
narsasi bo'lmagan qator (masalan faqat izohli jarima) ochilmaydi.

**Mukofot/jarima qatori — MANBASI bilan** (`detail`). Backend
`PayrollService.adjustmentDetails` har yozuvga kim yozganini, buyurtma/buyum
va yo'qotish ishini, qayta yuvish yozuvida esa ish yozuvidan (`penaltyAdjustmentId`
/ `payReversalAdjustmentId`) qaysi ish, qachon qilingan, kim qachon va nega
qaytargani, o'lcham × tarif × ulushni qo'shadi. Web — `AdjustmentRowPanel`
(fakt kartochkalari + sabab chiplari + formula), mobil — meta qatorlari.
Ilgari qayta yuvish qatorida faqat izoh turardi va u yonidagi belgini
takrorlardi («Qayta yuvish — ish haqi qaytarildi» ikki marta): qaysi gilam
va summa qanday chiqqani ko'rinmasdi. Shuning uchun qayta yuvish qatorining
yopiq izohi — «#3 · 3-1 · Gilam yuvish · Dog' qolgan», izoh matni emas.
Qiymatlar YOZILGAN paytdagi haqiqat (ish yozuvidagi snapshot tarif).
Guard: `modules/payroll/adjustment-row-detail.spec.ts`.

**Tarif izohi xodimning HAQIQIY shartini aytadi** (`CompensationPlanCard`
→ `roleHintKey`): «faqat ish» xodimga `roleHint*WorkOnly` («asosiy maosh
yo'q; daromad faqat …»). Ilgari izoh rolning umumiy imkoniyatini
yozardi va maoshsiz haydovchiga «asosiy maosh + foiz» deyilardi.

**«Tarif» — hisob sahifasida, qoldiqdan keyin.** Web'da bu xodim
sahifasidagi AYNAN o'sha tarif kartasi (`CompensationPlanCard`, o'rami
`AccountPlanCard`): asosiy oylik/kunlik, ish bo'yicha tarif yoki foiz,
izohlar va xizmat tariflari jadvali — ikki sahifada ikki xil ko'rinish
chalg'itardi (foydalanuvchi aynan shuni so'ragan). Sarlavha ostida «Pul
beriladi: oyda bir marta · keyingisi 5 oktabr · maosh turiga qarab» —
server hisoblaydi (`getStatement` → `payout`), chunki xodim korxona to'lov
sozlamasini o'qiy olmaydi. Rahbarda «Sozlash» → `CompensationPlanDialog`;
saqlanganda hisob ham yangilanadi (tarif qoldiqqa ta'sir qiladi).
Mobilda katta karta «tarjima qilinmaydi» (`mobile/AGENTS.md`): u yerda
ixcham matn — `modules/payroll/pay-terms.ts` (`payTermsLines`,
`payoutLine`). Guard: `modules/payroll/pay-terms.spec.ts`.

**Tab nomi «Tarif», «Maosh sharti» EMAS** (foydalanuvchi: «notog'ri
tanlangan nom»). Tepadagi «Maosh turi» kartochkasida belgi («Asosiy maosh
va ish») qoladi — foydalanuvchi raqamli qatorlarni sinab ko'rib, belgini
afzal ko'rgan. «Batafsil» tugmasi YO'Q: butun karta bosiladi → «Tarif».

**Hisob tepasi — qoldiq + IKKI QATOR.** Chapda qoldiq, o'ngda (karta emas, `divide-y` qatorlar — alohida kartalar bo'sh cho'zilardi)
«Maosh turi» va «To'lov kuni» (`HeroFact`). «To'lov kuni»da katta qator —
sana («Bugun» / «4 oktabr»), ostida so'nik jadval («Har hafta ·
yakshanba»). Ilgari «To'lov jadvali» va «Keyingi to'lov» ALOHIDA karta
edi — foydalanuvchi so'ragan: jadval hammaga bir xil (korxona sozlamasi),
sana esa shu qoidadan chiqadi, ya'ni ikki karta bitta gapni ikkiga
bo'lardi. Jadval nomi uchun server `payout.weekday` / `dayOfMonth` ni ham
qaytaradi — xodim korxona sozlamasini o'zi o'qiy olmaydi.

**Katta raqam — HOZIRGI qoldiq, oy raqamlari — faqat tanlangan oy.**
Ikkalasi bitta kartada turganda foydalanuvchi «bu faqat shu oynikimi yoki
hisobidagi pulmi?» deb so'ragan. Shuning uchun katta raqam yolg'iz turadi
(«Hisobidagi pul — bugungi holat»; «barcha oylar bo'yicha» degan qo'shimcha chalkashtirardi — bu shunchaki qoldiq), oy raqamlari
esa ko'chirma kartasida, oy almashtirgich ostida TENGLAMA bo'lib:
oy boshida + ishlab topdi + … − berildi = oy oxirida / hozir.

**Eski oklad (`monthly`) rejasi — meros kod.** Oylikchida ikki raqam:
«bugungacha ishlab topilgan» va «to'lov kuni taxminan». Qoldiq jonli — oklad kunma-kun to'planadi (bu ataylab:
jarima darhol ayiriladi, maosh ham to'planmasa oy o'rtasida qoldiq
minusga tushardi). Lekin to'lov kuni O'TGAN oy uchun beriladi, ya'ni
23-sentabrda «98 333 — 5 oktabr kuni beriladi» deyish yolg'on edi
(foydalanuvchi: «oy tugamasdan nega hisobiga pul tushyapti?»). Endi katta
raqam «Bugungacha ishlab topilgan», ostida «5 oktabr kuni beriladi ·
taxminan X». Taxmin SERVERDA (`payoutWithForecast` → `payout.forecast`,
`payout.periodEnd`): qoldiq + davr oxirigacha (`payoutPeriodEndDay`)
qolgan OKLAD, ish davri chegarasi bilan. O'zgaruvchi haq, mukofot,
jarima va avans oldindan noma'lum — shuning uchun «taxminan». Davr
tugagan bo'lsa (to'lov kuni keldi) taxmin kelmaydi.

**Davr — TO'LOV DAVRI (haftalik jadvalda).** Pul haftada beriladi-yu hisob
oyma-oy bo'lsa oy chegarasi haftani kesardi (foydalanuvchi: «haftada
yopyapmiz, nega oylik hisobot?»). Shuning uchun korxona jadvali HAFTALIK
bo'lsa xodim hisobi va «Xodim hisoblari» odatiy davri — to'lov davri
(`weeklyPeriodContaining`: hafta DOIM dushanba–yakshanba, to'lov kuni —
yakshanbadan keyingi birinchi sozlangan kun; `payoutPeriodEndDay` — to'lov
kunidan oldingi tugagan yakshanba). Ilgari davr «to'lov kunidan oldingi 7
kun» edi va shanba to'lanadigan korxonada maosh haftasi «shanba–juma»
bo'lib, rag'bat va hisobot haftasiga to'g'ri kelmasdi (foydalanuvchi
tanlovi: haftani dushanbaga bog'lash; kechikish — to'lov kuni dushanba
bo'lmasa, o'sha kunlar). Qaror BITTA joyda — `resolveViewPeriod`
(`?month=` qiymati: `YYYY-MM-DD` — shu kun tushgan hafta, `YYYY-MM` — oy
(har jadvalda), `all`). TO'LOV KUNIDA odatiy davr — bugun TO'LANAYOTGANI
(o'tgan dushanba–yakshanba), bugun tushgan hafta emas. Javobda `period`
(`kind/from/to/payday/prev/next/current`), formula o'sha
(`buildStatementRange`). Ekranda: «‹ 19–25 sentabr ›» (`WeekSwitcher`),
«Davr boshida / Davr oxirida», yonida «Bugun beriladi / 3 oktabr kuni
beriladi»; davrning birinchi kunidagi to'lov «12–18 sentabr uchun» (o'tgan
davr). «Har kuni» kunlik stavka davr ichida BITTA blok
(`fixedDailyBlocks`: «7 kun × 70 000») — har kun uchun bir xil qator
ko'chirmani to'ldirardi. «Kun natijasi» yashirilgan qatorlarni ham
sanaydi (`dayNet`), aks holda «Kun oxirida» bilan zid chiqardi. Oylik
muhr (buxgalteriya) kalendar oyi bo'yicha qoladi. Guardlar:
`common/utils/payout-period.spec.ts`,
`modules/payroll/fixed-daily-blocks.spec.ts`.

**«Mening statistikam» ham SHU davrda.** Bosh sahifadagi shaxsiy
ko'rsatkichlar (`MyPayCard`, `MyEarningsCards`, mobil `MyStatsSection`) va
«Natijalarim → Statistika» ning odatiy davri — korxonaning JORIY TO'LOV
DAVRI: `GET /payroll/me/pay-period` → `getCurrentPayPeriod`
(`resolveViewPeriod` ustida — hisob sahifasi bilan bir xil qaror), mijozda
`useMyPayPeriod` / `payPeriodToDate` (davr boshidan bugungacha). Ilgari
hamma joyda kalendar oy edi va sarlavhaga «(shu oy)» qotirilgan edi —
haftada haq oladigan xodim oylik raqamni ko'rar va qo'liga tegadigan pul
bilan solishtira olmasdi. Sarlavha davrni o'zi aytadi («to'lov haftasi:
5 — 11 oktabr» / «shu oy»). Statistikada davrni odam o'zi o'zgartirsa —
uniki ustun. Guard: `frontend/src/modules/payroll/pay-period.spec.ts`.

**Ro'yxat va xodim sahifasi — BITTA DAVR QOIDASI.** «Xodim hisoblari»
ustunlari ilgari jimgina «hamma vaqt» jamlanar, xodim sahifasi esa bitta
oyni ko'rsatardi; foydalanuvchi «jarimalar tizim ochilgandan beri
ko'rinadimi?» deb so'ragan. Endi ikkalasida bir xil tanlagich
(`PeriodSwitcher`: ‹ oy › | «Hammasi», `?month=YYYY-MM|all`):
- «Beriladi» — HAR DOIM bugungi qoldiq; qolgan hamma raqam tanlangan davrniki.
- Qator TENGLAMA: oy boshida + ishlab topdi + mukofot − jarima + xarajat −
  berildi = oy oxirida (`periodColumns`; bekor qilingani o'z ustunidan
  ayriladi). O'tgan oyda oxirgi ustun «Oy oxirida», ostida «Bugun: …».
- «Jami» qatorida faqat HARAKATLAR — qoldiqlar yig'indisi tepadagi
  «Xodimlarga beriladi» kartasidan farq qilib chalkashtirardi.
- Xodim sahifasida «Hammasi» — har oy bitta qator (`summarizeMonths`),
  oyni bosish o'sha oyning kunlarini ochadi.
Hisob BITTA: `ledgerEvents` + `earningEventsFor` (hodisalar) va
`summarizePeriod` (formula) — `getStatement` ham, `getAccounts` ham shu
yerdan; ro'yxat hamma xodimni bir yo'la hisoblaydi (`periodSummaries`).
«Maosh berish» davr hisobini chaqirmaydi (`withPeriod: false`).
Telefonda ro'yxat — karta (jadval «Beriladi» ni ekrandan chiqarardi).
Guardlar: backend `account-statement.spec.ts`, frontend
`modules/payroll/period-summary.spec.ts`.

**Oy bo'limi — KARTOCHKALAR, chip qatori emas.** Oy tanlagichi ostida
ikonkali kartochkalar: oy boshida + ish haqi + mukofot − jarima + xarajat
− berildi = hozir / oy oxirida (`MonthTile`). Kartochka bosilsa ro'yxat
shu tur bo'yicha filtrlanadi, sarlavhada «Filtr: Jarima ✕». Ilgari
tenglama mayda kulrang tasma edi, oltita filtr chipi esa (ikkinchi
«Hammasi» bilan) sarlavhani siqardi. Davr tanlagichidagi tugma endi
«Barcha oylar». Kun sarlavhasida kun natijasi va kun oxiridagi qoldiq.

**Qator amallari — ochilgan qator ICHIDA, ko'rinadigan tugmalar.** Yopiq
qatorda o'ngda faqat summa va BITTA «⌄» (`RowTrail`); amali bor qator doim
ochiladi, pastida «Qaytarish / Tahrirlash / O'chirish» (xavflisi qizil,
oxirida). Ilgari «⌄» va «⋮» bir joyni talashar, «Qaytarish» esa sarlavha
ichida tugma bo'lib turardi — foydalanuvchi «chalkashtiradi» deb ko'rsatgan.
**Telefonda:** summa va «⌄» sarlavha qatorida, belgilar o'z qatorida, izoh
to'liq kenglikda va QIRQILMAYDI (kengda — bitta qator);
filtrlar bitta suriladigan qator; «Orqaga» faqat keng ekranda.

Kunlik tafsilot oynasi («Batafsil») ATAYLAB yo'q: qatorning o'zi hammasini
aytadi (m², dona, buyurtma, kunlik haq), eski oyna esa «Yopish summasi»
kabi yopish atamalari bilan qatorni takrorlardi. Ro'yxat sahifasidagi
ustunlar (`EmployeeAccountsPage`) ham shu so'zlar bilan. Kvitansiyada
tiyin yo'q: oklad butun so'mga yaxlitlanadi (`prorateMonthlyBase`).
Kunlik xodimning `workDays` i — HAQ TO'LANGAN kunlar, ish yozuvi bor
barcha kunlar emas.

Guardlar: `modules/payroll/account-statement.spec.ts` (backend —
invariant, naqd mukofot, tuzatish qatori) va
`frontend/src/modules/payroll/account-statement.spec.ts` (filtrlar,
qoldiqqa ta'sir backend bilan bir xilligi, web/mobil ko'chirmani
chizishi va eski kvitansiya/tablar qaytib kelmagani).

### ISH DAVRI — asosiy maosh vaqt o'qida

**Asosiy maosh xodimning ISH DAVRLARI ichidagi kunlar uchun
hisoblanadi** — `employment_periods` jadvali (`EmploymentPeriod`:
`started_on`, `ended_on`, ikkalasi ham kiradi, `NULL` = hozir ishlayapti).
Qaror BITTA sof modulda: `modules/payroll/employment.ts` →
`isEmployedOn`; `computeEmployeePay` (`ctx.employment`) va to'lov kuni
taxmini (`payoutWithForecast`) uni chaqiradi.

**Nega bir nechta davr.** Gilam yuvish mavsumiy ish: xodim ketib,
keyingi mavsumda qaytadi. Ilgari bitta davr bor edi (`users.created_at`
→ `users.terminated_at`) va u ikki xato berardi:
- qayta faollashtirishda `terminated_at` tozalanar va oradagi kunlar
  ORQAGA qarab to'lanardi;
- boshlanish `created_at` ga qotgan edi: 23-sentabrda kiritilgan, lekin
  1-sentabrdan ishlayotgan xodimning 22 kunlik oyligi yo'qolardi
  (foydalanuvchi «nega 2 kun hisoblayapti?» deb so'ragan).
Undan ham oldin faqat `is_active` bool bor edi (sanasiz): ketgan
oylikchi har oy to'liq oklad olardi.

**Bloklash ≠ ishdan bo'shatish.** `is_active` faqat «tizimga kira
oladimi» degani va ish davriga TEGMAYDI — vaqtincha bloklangan xodimning
oyligi to'xtamaydi. Amallar (`modules/users/employment.service.ts`,
`/users/:id/employment/*`, faqat rahbar):
- **yaratish** — `startedOn` (ishga kirgan kun, odatiy bugun) bilan
  ochiq davr (`openInitial`);
- **ishdan bo'shatish** — oxirgi ish kuni (bugundan keyin emas) + sabab;
  xodimni BLOKLAYDI ham. O'zini bo'shatib bo'lmaydi;
- **qayta ishga olish** — YANGI davr, oradagi kunlar to'lanmaydi; xodim
  qayta faollashadi;
- **sanani tuzatish** — kiritish xatosi; `endedOn: null` = xato
  bo'shatishni bekor qilish (qayta faollashtiradi). Bo'shatish esa faqat
  o'z amali orqali (sabab so'raladi).
Har o'zgarishda ikki tekshiruv: davrlar KESISHMAYDI (`validateSpans`) va
MUHRLANGAN oy kunlariga tegilmaydi (`firstChangedDay` ≤
`lastSealedDayKey` → rad; farq mukofot/jarima bilan). O'zgarish
`USER_UPDATED` xavfsizlik jurnaliga `employmentStart/End` bilan tushadi.

**Davri yo'q xodim** (korxona ochilganda yaratilgan rahbar, seed) —
qo'shilgan kundan ochiq davr: hisob buni xotirada qiladi
(`PayrollService.spansOf`), ekran birinchi o'qishda bazaga yozadi.

**O'zgaruvchi haq bunga BO'YSUNMAYDI va bu ataylab:** buyurtma xodim
ketganidan keyin yopilishi mumkin, lekin ishni O'SHA xodim qilgan.

Ekranda: web xodim sahifasi «Profil» tabida `EmploymentCard`
(`components/users/`), menyuda «Ishdan bo'shatish / Qayta ishga olish»,
ro'yxatda «Ishdan ketgan: …» belgisi (`leftOn`, bloklanganidan alohida).
Mobilda `EmploymentSection` — ko'rish, bo'shatish va qayta ishga olish;
sanani tuzatish faqat web'da. Ekran chegaralari
`modules/users/employment.ts` da (faqat taklif, qaror serverda).
Migratsiya `1792150000000-EmploymentPeriods` (har xodimga bitta davr,
`terminated_at` tashlanadi).
Guardlar: `modules/payroll/employment-period.spec.ts` (backend),
`modules/users/employment.spec.ts` (frontend + mobil).

### Ish haqi o'zgarishining YAGONA eshigi

Xodimning pulga tegadigan sozlamasi FAQAT
`PayrollService.updateCompensationPlan` orqali o'zgaradi. Faqat o'sha
yerda uchala majburiy ish bajariladi: **tarif tarixi** yoziladi
(`recordBaseRateChange`), **domain audit** ga tushadi va **to'lanmagan
ish haqi** saqlanadi (`settleUnpaidWorkPay`).

Ilgari yana ikkita yo'l bor edi va ikkalasi ham jimgina noto'g'ri
ishlardi:

1. **`PATCH /users/:id` dagi `monthlySalary`** (`syncPlanBase`) —
   `compensation_plans.base_monthly` ni to'g'ridan-to'g'ri yozardi.
   Tarixi bor xodimda o'zgarish UMUMAN ishlamasdi (hisob timeline'dagi
   eski qiymatni olardi), tarixi yo'q xodimda esa butun ochiq oynaga
   RETROAKTIV tushardi. Maydon `UpdateUserDto` dan olib tashlandi —
   web'da allaqachon yo'q edi, lekin mobil/eski mijoz/to'g'ridan-to'g'ri
   so'rov shu yo'ldan kirardi. `syncPlanBase` faqat `create` da qoladi
   (bo'sh reja yaratadi).
2. **ROL o'zgarishi** — `resolveRates` ish tariflari yo'q rolda
   (`hasWorkRates`) `workRatesEnabled: false` qaytaradi, ya'ni yuvuvchini
   kassirga o'tkazganda to'lanmagan o'zgaruvchi haq qoldiqdan jimgina
   tushib ketardi. Endi `UsersService.update` `settleUnpaidWorkPay` ni
   chaqiradi — **saqlashdan OLDIN**: settle xodimning ESKI roli bazada
   turganda ishlashi shart, aks holda `resolveRates` allaqachon
   `false` qaytarib, settle 0 so'm topardi.

`UsersModule` shu sababli `PayrollModule` ni import qiladi (aylanma
bog'lanish yo'q: `PayrollModule` `UsersModule` ni import qilmaydi, u
`User` ni repozitoriy sifatida oladi).
Guard: `modules/users/pay-change-entry-point.spec.ts`.

**`settleUnpaidWorkPay` yozgan PAYTNI qaytaradi.** Ilgari
`updateCompensationPlan` ikkinchi `new Date()` yozar va `planRepo.save`
uni tranzaksiyadagi qiymat ustiga bosardi — ikki lahza orasida yopilgan
buyurtma na settle'ga, na keyingi hisobga tushardi. To'lanadigan haq
bo'lmasa ham payt QO'YILADI: tarif keyin qayta yoqilsa oradagi
buyurtmalar «hech qachon hisoblanmagan» bo'lib turmasin.

### Tarif o'zgarishi EKRANDA ko'rinadi

Bazada har yozuv faqat O'ZINI biladi («kunlik 100 000, 24-sentabrdan»),
odamning savoli esa boshqacha: **nimadan nimaga va qachondan.** Ilgari
javob faqat rahbarning TAHRIR OYNASIDA, xom ro'yxat bo'lib turardi
(«24.09.2026 · Kunlik 100 000») — maosh TURI o'zgargani ham, yangi tarif
qaysi kundan ishlashi ham hech qayerda aytilmasdi. Foydalanuvchi buni
«o'zgardi, lekin qanaqa qilib o'zgargani haqida hech narsa yo'q» deb
ko'rsatgan.

**Yagona manba:** `frontend/src/modules/payroll/base-rate-history.ts` —
`describeRateChanges` (qo'shni ikki yozuvni SOLISHTIRADI: `from` → `to`),
`currentRateSince` va `upcomingRateChange`. Fayl UI import qilmaydi
(ulashilgan qatlam qoidasi), ko'rinish esa BITTA komponentda —
`components/payroll/BaseRateHistoryBlock.tsx`.

Ikki joyda AYNAN o'sha blok chiziladi: tarif kartasi
(`CompensationPlanCard` → xodim sahifasi va hisobdagi «Tarif» tabi,
xodimning o'zida «Hisobim → Tarif») va tahrir oynasi. Ikki ko'rinish bo'lsa ular ajralib ketardi.

- **Summa ostida «24-sentabrdan amal qiladi»** — summa yolg'iz turganda
  «bu qachondan beri shunaqa?» degan savol javobsiz qolardi.
- **Tarix bloki YIG'ILGAN** (CLAUDE.md: «Tafsilot sahifaning o'zida,
  oyna YO'Q»). Yopiq holda sarlavhada oxirgi o'zgarish sanasi turadi,
  ya'ni ochmasdan ham javob ko'rinadi.
- **KELAJAKDAGI o'zgarish alohida banner** (`upcomingRateChange`):
  rahbar oldindan kelishilgan oshirishni kiritib qo'yishi mumkin va u
  kartada «amaldagi» bo'lib ko'rinsa, xodim bugun ko'proq oladi deb
  o'ylardi. `currentRateSince` shu sababdan bugundan keyingi yozuvlarni
  tashlab yuboradi.
- **Xodim O'ZI ham ko'radi** — `GET /payroll/me/base-rates`. Maoshi
  o'zgargan odamning birinchi savoli aynan shu, lekin eski endpoint
  (`plans/:workerId/base-rates`) faqat rahbar/kassirga ochiq edi.
- `1970-01-01` — SANA emas, «boshidan beri» belgisi (`isInitialBaseRate`).

Guard: `modules/payroll/base-rate-history.spec.ts` — mantiqni ham,
uchala ekran shu blokni chizishini ham tekshiradi.

### Asosiy maosh — HAMMADA KUNLIK STAVKA, oklad YO'Q

Foydalanuvchi: «oylik degan tushunchani olib tashlaymiz — qanaqa xodim
bo'lsa ham kunlik oklad oladi; ishlasa ham, ishlamasa ham yoziladi yoki
yozilmaydi — shunga qarab tuzilishimiz kerak». Rahbar faqat QACHON
yozilishini tanlaydi:

| Rejim (`WageType`) | Ma'nosi |
|---|---|
| `daily_fixed` — «Har kuni yoziladi» | stavka har KALENDAR kuni (ish davri ichida), ish bo'lmasa ham |
| `daily` — «Faqat ishlagan kuni» | faqat ish qayd etilgan kun (`collectDailyActivityDays`) |
| `none` — «Faqat ish» | asosiy maosh yo'q |
| `monthly` — eski oklad | **tanlanmaydi**, faqat tarif TARIXIDA (o'tgan oylar o'z turi bilan) |

| Lavozim | Ruxsat | Odatiy |
|---|---|---|
| yuvuvchi, qadoqlovchi, joyida yuvuvchi, haydovchi | ikkala rejim, faqat ish | ishlagan kuni |
| operator | ikkala rejim, faqat ish | **har kuni** |
| menejer, kassir | ikkala rejim | **har kuni** |
| rahbar | — ish haqi hisoblanmaydi | — |

**Korxona rahbariga ish haqi HISOBLANMAYDI** (2026-11-09, foydalanuvchi:
«u o'z biznesi uchun oylik olmaydi»; `role-pay.ts` → `isPayrollStaff`).
Rahbar — egasi: pulni «Rahbar hisobi» dagi «Pul olish» bilan oladi
(`owner_movements`, xarajat emas). Hisobda (`computeEmployeePay` →
`ensure`) uning ishi, kunligi va mukofot/jarimasi sanalmaydi, rejasini
saqlab bo'lmaydi (`updateCompensationPlan` rad etadi), «Xodimlar hisobi»da
faqat ESKI pul izi bo'lsa chiqadi. Rahbar sahifasida maosh, «Natijalar»,
«Ish kunlari», davomat tabi va ish davri kartasi yo'q; «Xodimlar» hisobotida
ham, guruh sanoqlarida ham, cho'ntak chiqimi to'lovchilarida ham yo'q (o'z
puli — «Pul kiritish»). Mukofot, jarima va maosh berish rad etiladi
(`assertPayrollRecipient`). Eski yozuvlar migratsiya
`1793150000000-RemoveOwnerPayroll` bilan tozalangan (varaqa jami, oylik
chiqimi va daftar ham). `requiresPayPlan` shu qoidaga
bog'langan.

**Menejer sexda ISHLAMAYDI** (2026-11-09, foydalanuvchi: «menejer faqat
nazorat qiladi»): ish tarifi va «faqat ish» yo'q, yuvish/qadoqlash amallari
va jamoaga qo'shilish unga yopiq (`workshop-labor.util.ts`). Eski ish
yozuvlari tarixda qoladi.

- **Ofisda «ishlagan kun» = tizimda AMAL bajargan kun** (buyurtma jurnali,
  to'lov qabul/tasdiq, xodimga pul, xarajat, nazorat jurnali —
  `OFFICE_ACTIVITY_ROLES`). Foydalanuvchi: operatorga ham tanlov kerak
  («buyurtma tushishi unga bog'liq emas» — shuning uchun odatiy har kuni),
  menejerga ham («loqayd menejer kelmay ham pul olaverishi mumkin»).
  Kamchiligi ochiq aytilgan: kelib tizimga tegmagan kun yozilmaydi. Ilgari
  kassir/rahbarning kunligi har kalendar kunga yozilardi — endi bu
  alohida rejim (`daily_fixed`).
- **Oy uzunligi** — stavka × kalendar kun: oyiga ±3% farq, ataylab.
  Oynada «≈ oyiga X so'm (30 kun)» (`CALENDAR_DAYS_PER_MONTH`).
- **Kelmagan kun** («har kuni» rejimida) — «Jarima». Davomat pulni
  KESMAYDI va bu ataylab: kelmagan kun uchun jarimani rahbar qo'yadi.
- **Ofisda davomat — YAGONA manba** (2026-11-09, `attendancePaysOfficeFrom`):
  «Ish haqi» o'chirgichi yoqiq korxonada operator, menejer va kassirning
  ish kuni FAQAT tasdiqlangan kelishdan; tizimdagi amal (pastdagi
  `OFFICE_ACTIVITY_ROLES` manbalari, operatorning buyurtma kuni) o'sha
  kunlardan boshlab hisobga olinmaydi. Sabab: amal kelganini isbotlamaydi —
  uydan bitta to'lovni tasdiqlagan menejer butun kunlik haq olardi.
  Zaxira (amal): davomat/o'chirgich o'chiq, xodim ozod (`exempt`), sanoq
  boshlanmagan kun. Belgilamay ishlagan kunni rahbar «Bugun → Belgilamasdan
  ishlagan» dan kiritadi. Sex va maydonda o'zgarmagan — pastdagi qoida.
- **Sex va maydonda davomat faqat QO'SHADI** («faqat ishlagan kuni» rejimida, korxona
  «Sozlamalar → Davomat → Ish haqi» da yoqsa — `attendance_rules.paysWorkDay`):
  kelgani tasdiqlangan kun ish kuni sanaladi (`collectDailyActivityDays`).
  Ofisdagi «kelib tizimga tegmagan kun yozilmaydi» teshigini yopadi. Rad
  etilgan va joyi shubhali (qaror kutayotgan) belgilash sanalmaydi — rahbar
  tasdiqlagach sanaladi; davr yopilgandan keyin tasdiqlansa `markDay` o'sha
  kunni o'tkazib yuboradi (ikki marta to'lamaslik qoidasi), shuning uchun
  davrni yopishdan oldin tasdiqlash kerak.
  «Ish kunlari» kalendari (`getWorkerActivityDays`) «Faqat ishlagan kuni»
  maoshda o'sha funksiyaning O'ZINI chaqiradi va manbani belgilaydi
  (`markDay(..., 'office' | 'attendance')`) — kalendar to'lanadigan
  kunlardan farq qilmasin. Avval u o'zicha hisoblardi: davomat bilan
  kelgan kun to'lanar-u kalendarda chiqmasdi, ish tarifi yo'q lavozimda
  (kassir, rahbar) esa oyning HAMMA kuni chiqardi. Har kalendar kuni
  (`mode: 'calendar'`) endi faqat «Har kuni» (`daily_fixed`) maoshda.
  Guard: `daily-work-days.spec.ts`.
- **Avans YO'Q** — hamma pul ishlab topilgan (oklad oy oxirida
  berilmaydi); ko'p berilsa qoldiq minusga o'tadi. Avans/«oylik faqat
  o'tgan oy uchun»/forecast kodi faqat eski `monthly` reja uchun qolgan
  (migratsiyadan keyin bunday reja yo'q).
- **Qaror SERVERDA** — `applyPlanDto` ruxsat etilmagan turni RAD etadi.
  Oynada rejim — segment tugmalari (`compensationPlan.mode.*`), eski
  `monthly` reja ochilsa «har kuni» ga aylantirib ko'rsatiladi (÷ 30).
- **Lavozim o'zgarsa** (`convertBaseWage`): eski oklad → «har kuni» (÷ 30);
  «faqat ish» ish tarifi yo'q rolga → odatiy rejim, 0 stavka.

Migratsiyalar: `1792230000000-DailyFixedWageType` (enum qiymati — ALOHIDA:
Postgres yangi qiymatni o'sha tranzaksiyada ishlatmaydi) va
`1792240000000-DailyRateForAll` (oklad → `daily_fixed`, stavka = oklad ÷
30, tarif tarixiga BUGUNDAN qator, ustun defaulti `daily_fixed`). Lokal
bazada (`DB_SYNCHRONIZE=true`) enum qiymatini qo'lda qo'shing:
`ALTER TYPE compensation_plans_wage_type_enum ADD VALUE 'daily_fixed'` —
aks holda sync enum'ni qayta yaratib yiqiladi.
Guardlar: `common/settings/role-pay.spec.ts`,
`modules/payroll/wage-type-by-role.spec.ts` (frontend).

### Sex ishi — FAQAT birlik tarifi, «Narx ulushi» YO'Q

Yuvuvchi, qadoqlovchi va joyida yuvuvchi ish haqini faqat BIRLIK tarifi
bilan oladi (xizmat bo'yicha so'm/m², dona, kg — korxona tarifi yoki
shaxsiy tarif). Ilgari ikkinchi model bor edi — «Narx ulushi»
(`pay_model = 'percent'`, buyum narxidan foiz) — va u olib tashlandi:
- operator mijozga chegirma bersa yuvuvchi ham kam olardi — xodim
  o'zi ta'sir qila olmaydigan narsa uchun jazolanardi;
- xizmat narxi o'zgarsa ish haqi tarif o'zgarishi tizimini (sana, kimga,
  xabar) CHETLAB o'zgarardi.

Migratsiya `1792200000000-DropPercentPayModel` foizni tarifga AYLANTIRGAN:
`tarif = xizmat narxi × foiz / 100` (shaxsiy foizli reja → shaxsiy
tariflar, avval rejalar, keyin korxona). Bugungi haq o'zgarmaydi, faqat
chegirma endi unga ta'sir qilmaydi.

- **Haydovchi va operator foizlari TEGILMAGAN** — ular buyurtma
  qiymatidan ulush, boshqa tushuncha.
- **Eski ish yozuvidagi `percent` o'qiladi** (`tariffMeasureAndEarn`
  legacy shoxi): o'tgan oylar puli qayta hisoblanmasin. Yangi yozuvga
  foiz snapshot qilinmaydi (`snapshotWorkCompletionRates` → `percent: null`).
- `pay_model` / `*_percent` ustunlari tarix uchun qoladi, O'QILMAYDI;
  DTO ularni qabul qilmaydi. Tarif o'zgarishi tarixida eski `percent`
  qatorlari chizilaveradi (tiplar shu sababli qolgan).

Guard: `modules/payroll/no-percent-pay-model.spec.ts` (DTO, snapshot va
web/mobil ekranlarda model tanlovi qaytmasin).

### Ish TARIFI o'zgarishi — QACHONDAN va KIMGA

Ish tarifi (so'm/m², dona, foiz) ish TUGAGAN paytda buyumga yoziladi
(`order_item_work_logs.unit_rate`). Ilgari yangi qiymat saqlangan zahoti
amal qilardi va buni hech kim ko'rmasdi: kun o'rtasida o'zgarsa ertalabki
gilam 1500 dan, kechqurungisi 1700 dan hisoblanar, xodimga esa xabar
bormasdi.

**Yagona eshik:** `modules/payroll/rate-change/pay-rate-change.service.ts`.
Uch kirish nuqtasi ham shu yerdan o'tadi: `PUT /payroll/settings` (foizlar,
hisoblash usuli), `PUT /payroll/service-rates` va `PATCH /services/:id`
(xizmat tarifi), `PUT /payroll/plans/:id` (shaxsiy tarif). Controller
`payrollService.update*` ni to'g'ridan-to'g'ri CHAQIRMAYDI.

- **Qachondan** — `rateEffectiveFrom`: `now` | `tomorrow` | `YYYY-MM-DD`.
  Berilmasa **ertadan** (kun ikki narxga bo'linmasin). Bugun/o'tgan sana
  rad etiladi: orqaga sanalash yo'q, farq mukofot bilan beriladi.
  Rejalashtirilgan o'zgarish `pay_rate_changes` da turadi, joriy qiymat
  o'sha paytgacha ESKI qoladi; `PayRateChangeScheduler` (har daqiqa)
  `patch` ni MANBANING O'Z yo'li bilan qo'llaydi (`updateSettings` /
  `updateServiceRates` / `updateCompensationPlan`) — ikkinchi yozish yo'li
  yo'q. Holat `scheduled → applied` ATOMAR almashadi.
- **Kimga** — har xodimning amaldagi tariflari o'zgarishdan OLDIN va KEYIN
  solishtiriladi (`PayrollService.workRateEntries` → `diffWorkRates`).
  Simulyatsiya saqlash bilan BIR qoidada: `applySettingsDto` /
  `applyPlanDto`. Shaxsiy tarifi bor xodimga korxona tarifi o'zgarsa farq
  chiqmaydi va xabar BORMAYDI. Hech kimga ta'sir qilmasa sana ahamiyatsiz —
  darhol saqlanadi (`status: 'none'`).
- **Pasaytirish «hozirdan» emas** (`hasReduction`): xodim bugun eski
  tarifni bilib ishlagan. Istisno — BUGUN kuchga kirgan tarifni tuzatish
  (`isCorrection`): 15 000 o'rniga 1 500 yozilgan xato ertagacha kutmaydi.
  Oyna buni OLDINDAN biladi: `GET /payroll/rate-changes/correctable`
  (`canCorrectToday`, `isCorrection` bilan bir qoida) → `useRateCorrectable`
  → tanlagichning `correctable` propi. Tuzatish bo'lmasa «Hozirdan» O'CHIQ
  (mobilda ko'rsatilmaydi) va tanlangan bo'lsa «Ertadan» ga qaytadi. Ilgari
  variant ochiq edi, sariq ogohlantirish chiqar va saqlashda server rad
  etardi — foydalanuvchi xato oynasiga tushgan. Rag'batda qaror mijozda
  (`canCorrectToday(rule)`: bugundan amal qiladigan versiya bugun yozilgan).
  Guard: `modules/payroll/rate-effective-correction.spec.ts`.
  Hisoblash usuli almashishi va ish haqini o'chirish ham pasaytirish
  sanaladi.
- **Rejalashtirilgan hisobga olinadi** (`submitChange`): so'ralgan qiymat
  kuchga kirish sanasidagi KUTILGAN holat (hozirgi + shu sanagacha
  rejalar) bilan, shuningdek HOZIRGI qiymat bilan solishtiriladi —
  ikkalasiga teng maydon o'zgarish emas. Ilgari faqat hozirgi bilan
  solishtirilardi: haydovchi foizi ertaga 10 → 9 qilingach, boshqa tarifni
  saqlash o'sha 9 ni ikkinchi marta rejalashtirar va ekranda bir xil ikki
  karta turardi. Bir sanaga — BITTA yozuv (birlashadi); yangi qaror
  keyingi rejalardagi o'sha maydonni olib tashlaydi (`supersede`); hech
  narsani o'zgartirmaydigan reja qayta hisoblashda jimgina yopiladi
  (`recompute`). Rejani qaytarish — faqat «Bekor qilish». Saqlashdan
  keyin forma AMALDAGI qiymatga majburan qaytadi (react-query bir xil
  javobda eski obyektni saqlaydi va forma o'zi yangilanmasdi).
  Guard: `rate-change/rate-change-flow.spec.ts`.
- **Hamma manba BIRGA qayta hisoblanadi** (`recomputeAll`): korxona tarifi
  xodimga ta'sir qiladimi — uning REJASIGA bog'liq. Ertaga korxona foizi
  5 → 4 va o'sha kuni xodimga shaxsiy 10% rejalashtirilsa, korxona rejasi
  unga tegmaydi. Ilgari manbalar alohida hisoblanar va xodim kartasida
  korxonaning «5 → 4» i turardi. Bir lahzada shaxsiy reja oldin sanaladi.
  Xodim ko'radigan ro'yxat (`forWorker`) bir lahzadagi o'zgarishlarni
  bitta NATIJAGA birlashtiradi (`netDiffs`).
- **Faqat o'zgargan maydon rejaga tushadi** — forma hammasini yuboradi,
  o'zgarmaganini saqlash kuchga kirganda keyingi tahrirni bosib ketardi.
  To'lov jadvali, qayta yuvish jarimasi, xizmat nomi/narxi va asosiy maosh
  tarif EMAS — darhol saqlanadi (asosiy maoshning o'z sanasi bor).
- **Xabar** — `pay_rate_changed` (farq + «Amal qiladi»), bekor qilinsa
  `pay_rate_cancelled`, oylik/kunlik o'zgarsa `pay_base_changed`; mavzu
  `payroll`. Qo'llashda farq QAYTA hisoblanadi va keyin qo'shilgan xodim
  ham xabar oladi.

Ekranda: tahrir joylarida `RateEffectivePicker` (faqat TARIF o'zgarganda
chiqadi; ko'rinishi JOYLASHUVGA qarab — sahifada oq karta, dialogda
qo'shni panellar kabi so'nik ramka: `useInDialog()` —
`components/ui/dialog.tsx` konteksti. Dialog ichidagi oq, soyali karta
qolgan bloklardan rangi bilan ajralib turardi), tepada `PendingRateChanges` (kuchga kirmaganlar + «Bekor
qilish») — rejalashtirilgandan keyin formada ESKI qiymat turadi, aks holda
rahbar «saqlanmadi» deb qayta kiritardi. Xodim kartasida
`WorkRateHistoryBlock` (kelgusi o'zgarish banneri + yig'iladigan tarix).
Mantiq `modules/payroll/rate-changes.ts` da (web va mobil ulashadi).
Migratsiya: `1792140000000-PayRateChanges`.
Guardlar: `modules/payroll/rate-change/rate-change.spec.ts` (backend),
`modules/payroll/rate-changes.spec.ts` (frontend + mobil ekranlar).

### RAG'BAT QOIDALARI — tarifdan ALOHIDA

«Sex bir kunda 400 m² yuvsa — har m² uchun +200», «haydovchi haftada 30
buyurtma qilsa — +100 000». Qoida TO'RT o'lchov bilan belgilanadi
(Yandex Eda / Uber Quest / savdo bonuslari modeli) va ular faqat
YARATISHDA tanlanadi — boshqa o'lchov boshqa qoida:

| O'lchov | Qiymatlar |
|---|---|
| `metric` (rol shundan, `incentive-catalog.ts`) | `washed_area`, `packed_area`, `on_site_area` (m²), `driver_orders` (dona) |
| `scope` | `team` — «Jamoa rejasi», minimum + pog'ona; `individual` — «Shaxsiy reja», har kim o'zi |
| `period` | `day` / `week` (dush–yak) / `month` (kalendar) |
| `reward_kind` | `per_unit` — +so'm/birlik; `fixed` — qat'iy summa, FAQAT eng yuqori yetilgan pog'ona (qo'shilmaydi); jamoada — umumiy pul, minimumdan o'tganlar orasida hissaga qarab |

**Bir o'rinda (metric × scope × period) BITTA arxivlanmagan qoida**
(`incentiveSlotKey`, server `assertSlotFree` + forma oldindan aytadi,
yangi qoida oynasi BO'SH o'rindan ochiladi). Ilgari bitta natija uchun
bir nechta qoida yaratilar va pog'onalari ustma-ust tushib, bir m² ikki
marta pullanardi; qo'shimcha daraja kerak bo'lsa — o'sha qoidaga pog'ona.

**Davr bir butun** — `snapPeriodStart`: haftalik qoida dushanbadan, oylik
1-sanadan (formada «… dan boshlanadi» deb aytiladi). Natija davr boshiga
yoziladi (`incentive_days.day_key` = boshi, `period_to` = oxiri), versiya —
davr BOSHIDA amal qilgani. `min_measure` va `reward_mode` faqat
`team` / `per_unit` da ma'noli.

**Haydovchi hajmi** — `driver_id` + `picked_up_at` va `delivery_driver_id`
+ `delivered_at`, har biri 1. Ish yozuvi yo'q, shuning uchun alohida shox
(`contributions`).

**Ekranda birlik va davr PARAMETR** — shablonlarda `{{unit}}` (m² / ta),
`useIncentiveT` uni har matnga qo'shadi; bildirishnomaga xom `unit` va
`periodFrom/periodTo` yuboriladi. Shaxsiy rejani KUZATUVCHI (rahbar)
«maqsadingiz 0/40» emas, «N / M xodim yetdi» + xodimlar ro'yxatini ko'radi
(`WatchIndividual`). Shaxsiy maqsadga yetganda — `incentive_goal_reached`.
Migratsiyalar `1792250000000-IncentiveDimensionsEnum`,
`1792260000000-IncentivePeriodTo`. Guard:
`modules/incentives/incentive-dimensions.spec.ts`.
Natijalar ro'yxati davrga qarab nomlanadi («Kunlik / Haftalik / Oylik
natijalar»), shaxsiy maqsadda qatorda «jamoa» emas, «Maqsadga yetdi: N / M».
**Yuqoriroq pog'ona KAMROQ bermaydi** (`tierOrderIssue` — backend
`cleanTiers` rad etadi, formada xato qatorda yoziladi va misol bloki
yashiriladi). «Eng yuqori pog'ona» qoidasida 200 → 50 000, 300 → 30 000
ko'proq ishlaganni jazolardi; foydalanuvchi aynan shunday kiritib
«200 da 50, yana 100 da 30 qo'shiladimi?» deb chalkashgan.

**Hisoblash usuli formada TANLANMAYDI** — hammasi «bitta narxda»
(yetilgan pog'ona narxi butun hajmga). «Pog'ona-pog'ona» va «faqat
oshgani» ikki marta «tushunarsiz» deb qaytarilgan. `reward_mode` ustuni
va hisob-kitob shoxlari eski versiyalar uchun qoladi; tafsilotda qator
faqat `flat` bo'lmasa chiqadi.

**Misol bloki — ORALIQLAR, faqat kiritilgan sonlar** (`RulePreview`):
«200 dan 300 m² gacha — +50 000», «300 m² va undan ko'p — +80 000»,
qat'iy summada «Pog'onalar qo'shilmaydi: 300 m² qilsa +80 000, 130 000
emas», birlik narxida «300 m² × 300 = +90 000». Ilgari chegara 500 bo'lsa
misol «550 m² qilsa» derdi — to'qima son.

**Jamoa rejasida qat'iy summa — UMUMIY pul, bo'linadi (MUHIM).** Nomi
KIMNIKI bilan birga (`rewardKindKey`): jamoada «Umumiy summa — bo'linadi»,
shaxsiyda «Qat'iy summa — har xodimga»; pog'ona belgisi `tierLabelKey`
(«800 m² → umumiy 500 000»), ustun «Umumiy summa, so'm». Ilgari «Qat'iy
summa · jamoaga +500 000» yozilar va foydalanuvchi «har biriga 500 000 mi
yoki bo'linadimi?» deb so'ragan. Misol bloki — JADVAL (oraliq → summa) va
aniq hisob: «500 000 × 200 ÷ 800 = 125 000» (bo'linish minimumdan
o'tganlar jami bo'yicha). Birlik narxida bo'linish yo'q — matn ham
«bo'linish» demaydi.

**Hafta/oy BO'LINMAYDI — o'zgarish KEYINGI davrdan (MUHIM).** Shart,
to'xtatish va qayta yoqish haftalik/oylik qoidada keyingi davr boshidan
kuchga kiradi (`snapPeriodStart` sanani OLDINGA suradi: 16-sentabr →
1-oktabr); boshlangan davr qaysi shart bilan boshlangan bo'lsa, oxirigacha
shu bilan hisoblanadi (Uber Quest / savdo bonus rejalari modeli). Bugun
davr boshi bo'lsa «shu davrdan» ham mumkin (kamaytirishda — faqat
tuzatish). Tanlov ANIQ sanalar bilan: `IncentivePeriodStartPicker`
(«Keyingi oydan — 1-oktabr», `periodStartOptions`); kunlik «Bugundan /
Ertadan» bu yerda yolg'on edi — «ertadan» tanlangan to'xtatish aslida
2 hafta keyin kuchga kirardi. Kunlik qoida avvalgidek `RateEffectivePicker`.
Oy o'rtasida to'xtatilib, o'sha oyda qayta yoqilsa — rejalashtirilgan
to'xtatish BEKOR qilinadi (`undoIfRevert`); ilgari «1-oktabrdan faol»
degan bo'sh o'zgarish qolardi.

**Arxivlash — DAVR OXIRIDA (Stripe `cancel_at_period_end` modeli).**
Kunlik qoida bugun oxirigacha, haftalik/oylik — joriy davri oxirigacha
(`archiveEndDay`, javobda `archiveEndsOn`) odatdagidek ishlaydi va to'liq
to'lanadi, keyin arxivga o'tadi. Shu vaqtda holat `ending` («30 sentabr
gacha, keyin arxivga»): «Faol» bo'limida, progress va eslatmalar
ishlaydi (`runsOn`), shart o'zgarmaydi (`assertNotArchived`), yagona amal —
«Arxivlashni bekor qilish». Arxiv sanasidan keyingi rejalashtirilgan
o'zgarishlar bekor qilinadi. Ilgari davr arxiv kunida KESILAR va yarim oy
to'liq oylik reja bilan solishtirilardi — xodim yarim oylik ishi uchun
hech narsa olmasdi. O'rin (slot) ham davr oxirigacha band: almashtiruvchi
qoida keyingi davrdan boshlanishi mumkin.
**Arxivdan chiqarish** — davr tugagan bo'lsa qayta yoqish bilan bir qoida:
«qachondan?» so'raladi (`IncentiveRestoreDialog`), faqat OLDINGA, arxivda
turgan davrlar `skipped`. Ilgari oy o'rtasida chiqarilsa butun oy (arxiv
kunlari ham) hisoblanib ketardi. Darhol to'xtatish uchun alohida mexanizm
YO'Q — davr tugagach «Natijalar» da o'sha davr rag'bati sabab bilan bekor
qilinadi.

**Joyi — «Moliya → Rag'batlar» (`/incentives`), SOZLAMALAR EMAS (MUHIM).**
Rag'bat — boshqaruv ishi: jonli holat, davr natijalari va pul amali
(bekor qilish). Ilgari u «Sozlamalar → Rag'bat qoidalari» da tor ustunda
bitta uzun kartaga tiqilgan edi (4 qoida — 5 800 px, har kartada
«Tugmalar nima qiladi» takrori). Endi `/losses` naqshi:
- ro'yxat (`IncentivesPage`) — bo'limlar `Faol | Boshlanmagan | Arxiv`
  (`ruleSection`), har qoida BITTA qator: joriy davr holati va shu
  holatda yoziladigan summa (`periodEstimate`, `goalReachedCount` —
  web/mobil ulashadi);
- tafsilot `/incentives/:id` (`IncentiveRuleDetail`) — chapda joriy davr
  va natijalar, o'ngda shartlar va «Amallar» kartasi: har amal OQIBATI
  bilan (`ActionRow`, `incentives.actionsCard.*`) — bosishdan oldin nima
  bo'lishi ko'rinsin. Sarlavhada tugma YO'Q (4 ta tugma izohsiz qatorni
  to'ldirardi), holat belgisi sarlavha YONIDA (`PageHeader.titleAdornment`).
  Telefonda tartib: joriy davr → shartlar/amallar → natijalar.
  Joriy davr kartasi — UCH RAQAM (`StatTile`): «Hozir», «Keyingi
  pog'onagacha» (nima beradi bilan) va «Xodimlarga yoziladi»; chiziq
  ostida «30 sentabr kuni tugaydi · 3 kun qoldi». Jamoaning umumiy
  summasida xodim qatorida ULUSH (%), hammada bir xil pog'ona belgisi
  emas. Ilgari pul raqami kichik yashil satrda formula bilan turardi,
  keyingi qadam va qolgan kunlar aytilmasdi. Sarlavha ostida faqat nima
  sanalishi — qolgani «Shartlar»da (takror yo'q). Karta oq (bo'yalmaydi).
Ko'rish — rahbar va kassir (`canAccessFinance`), o'zgartirish faqat
rahbar (`canManageIncentives`); kassir ham supervisor (`SUPERVISOR_ROLES`,
aks holda ro'yxat jonli holatsiz bo'lardi). Mobilda faqat O'QISH
(`app/incentives*`). Eski `/settings?tab=incentives` → `/incentives`
(`SettingsRoute`). Guard: `modules/incentives/progress.spec.ts`.

Demo: `npm run db:seed-incentives` — demo qoidalarni o'tmishdan boshlatib,
pog'onalarni demo hajmga moslaydi va o'tgan davrlarni HAQIQIY
`evaluatePeriod` bilan hisoblaydi (yangi ish yaratmaydi; hisoblangan qoidaga
tegmaydi).

Quyidagi qoidalar jamoa + kunlik + m² misolida yozilgan, lekin har davrga
taalluqli («kun» = davr).

**Yagona manba:** `modules/incentives/` — `incentive-math.ts` (sof
qoidalar), `incentives.service.ts`, `incentives.scheduler.ts` (har 5
daqiqa). Frontend: `modules/incentives/` (web + mobil), ekranlar
`components/incentives/`.

- **Hajm** — kunning ISH HAQI TO'LANADIGAN yuvishlari: `washer`,
  `counted`, faqat m² xizmat, ulush bilan — ish haqi bilan BIR qoida.
  QAYTA YUVISH HAM sanaladi (u yangi `counted` yozuv, haqi to'lanadi —
  jamoa o'sha kuni haqiqatan shu gilamni yuvgan); qaytarilgan sifatsiz
  yuvish (`returned`) sanalmaydi (haqi yo'q, jarima bor). Ilgari «faqat
  birinchi yuvish» sharti (`NOT EXISTS`) bor edi — foydalanuvchi: «ish
  sifatida tan olinadi-ku, o'shani qo'sh». Kun hisoblangach muzlatiladi:
  keyin qaytarilgan yuvish o'tgan kundan avtomatik ayirilmaydi (kerak
  bo'lsa rahbar rag'batni bekor qiladi).
- **«Har bir xodim kamida» (ilgari «Shaxsiy minimum») — QAT'IY m²** (`min_measure`, default **30**), hamma
  pog'onaga BITTA; 0 = yuvgan har kim oladi. Minimumdan o'tgan xodim jamoa
  yetgan ENG YUQORI pog'ona narxini oladi. Ilgari ikki bosqich bo'lgan:
  avval kunlik o'rtachaning 60% i, keyin (70 m² yuvgan xodim 600 da hech
  narsa olmay qolgani uchun) har pog'onaning o'z foizli minimumi.
  Foydalanuvchi bilan tanqidiy ko'rib chiqildi va rad etildi: pul har
  kimning O'Z m² iga yoziladi, ya'ni kam ishlagan baribir kam oladi —
  foiz «adolat» bermasdi, lekin kun davomida siljir, yuvayotganlar soniga
  bog'liq bo'lar (menejer 2 m² yuvsa ham hammaning minimumi pasayardi) va
  ekranda hamma joyda «~» turardi. Qat'iy raqamni xodim ertalab biladi.
  Minimum pog'ona qatorlarida TAKRORLANMAYDI — bir marta tepada va izohda.
  `min_share_percent` ustunlari faqat tarix (o'qilmaydi). Migratsiya
  `1792180000000-IncentiveFixedMinimum`.
- **Qo'shimcha — «+200 so'm/m²»** (mutlaq «1700» emas: shaxsiy tarifli
  xodim kam olardi).
- **Hisoblash usuli — versiyada SOZLANADI** (`reward_mode`,
  `teamPool`). Pog'onalar 400 → +200, 600 → +400, jamoa 500:
  | Usul | Jamoa puli |
  |---|---|
  | `flat` — butun kun bitta narxda (**DEFAULT**) | 500×200 = 100 000 |
  | `bracket` — pog'ona-pog'ona | 400×200 + 100×400 = 120 000 |
  | `excess` — faqat rejadan oshgani | 100×200 = 20 000 |
  `flat` default, chunki xodim uni YODDAN hisoblaydi. `bracket` avval
  default qilingan edi va foydalanuvchi uni «juda chalkash» deb qaytargan:
  narx yaxlit chiqmas (222,22) va kun davomida o'zgarardi. Formada
  usul tanlanmaydi (yuqoriga qarang). Birinchi
  chegaraga yetilmasa pul yo'q. Xodim narxi — `stepRate`: `flat` da
  pog'ona narxi, qolganlarida hajm keyingi pog'ona CHEGARASIDA
  to'xtatiladi (undan yuqorisiga hissasi yetmagan). Usulni almashtirish
  — pasaytirish (`isVersionReduction`). Migratsiya
  `1792170000000-IncentiveRewardMode`.
- **Kartada pog'ona ZINASI** (`selfLadder`): har pog'ona uchun kerakli
  m², «Olasiz: +X» / «Sizga yana N m²» / «Jamoaga yana N m²». Xodim
  nega 600 niki emas, 400 niki tushganini shu yerda ko'radi; kun
  natijasi xabarida ham «600 m² pog'onasi uchun 72 m² kerak edi».
- **Chiziqda pog'ona belgilari** (`progressMarkers`): shkala keyingi
  pog'ona, undan pastdagi chegaralar chiziqda belgi — 450 / 600 da «400»
  o'tilgani faqat rangdan bilinmasin.
- **Versiyalar** (`incentive_rule_versions`) — pog'ona, minimum va holat
  SANADAN amal qiladi; to'xtatish/yoqish ham versiya. Kun bir butun:
  «Hozirdan» emas, «Bugundan» (`INCENTIVE_EFFECTIVE_COPY`). Pasaytirish
  (`isVersionReduction` — to'xtatish, summa kamayishi, chegara/minimum
  oshishi) bugundan emas; istisno — bugun yozilgan versiyani tuzatish.
  Bir kunga bitta versiya. Hisoblangan qoida o'chirilmaydi — arxivlanadi.
  Minimum m² i oshishi ham pasaytirish.
- **Kun natijasi BIR MARTA** (`incentive_days` noyob `(rule_id, day_key)`)
  va MUZLATILADI: keyingi o'zgarish o'tgan kunni qayta hisoblamaydi.
  Server o'chsa oxirgi 7 kun to'ldiriladi. Natijada «kim olmadi» ham
  saqlanadi (`incentive_awards.qualified = false`).
- **Pul — o'z KUNIGA MUKOFOT** (`payroll_adjustments.incentive_award_id`,
  `writeBonus`): kun oxiri sanasi (23:59:59) bilan, SALARY chiqim + defter,
  boshqa mukofotlar bilan bir yo'l (qoldiqqa darhol). Ilgari rag'bat ish
  yozuviga (`bonus_unit_rate`) yozilib BUYURTMA YOPILGANDA tushardi:
  «Yakunlanishi kutilmoqda» da buyurtmalarga bo'linib turar, hisoblangan
  kunida esa hech narsa ko'rinmasdi. Foydalanuvchi: «rag'bat bir kunlik
  yuvilganlarni yig'ib chiqadi-ku» — ya'ni u buyurtma ishi emas.
  `bonus_unit_rate` endi O'QILMAYDI; `logMeasureAndEarn` — faqat tarif.
  Hisob tarixida qator «Rag'bat» (kubok), «Mukofot» emas (`row.incentive`).
  Scheduler'da tenant konteksti yo'q — defterga `companyId` aniq uzatiladi.
- **Bekor qilish** (sabab majburiy, xodim yoki butun kun) — mukofot yozuvi
  hisobdagi «Bekor qilish» bilan bir xil yopiladi (O'CHMAYDI, qoldiqqa
  bekor qilingan kunda qaytadi). IKKI TOMONLAMA: hisobdan bekor qilinsa
  rag'bat ham (`cancelAdjustment` → `IncentiveAwardStatus.CANCELLED`).
  Tizim yozuvi (`isSystemAdjustment`) — «O'chirish» yo'q. Migratsiya
  `1792190000000-IncentiveBonusAdjustment`.
- **Xabarlar** (`payroll` mavzusi): qoida o'zgarishi
  (`incentive_rule_*`), jamoa pog'onaga yetdi (`incentive_team_reached`,
  claim kaliti bilan pog'ona boshiga bir marta), kun natijasi
  (`incentive_awarded` / `incentive_missed`), bekor qilindi.
- **Progress** — `GET /incentives/progress`: yuvuvchining bosh sahifasi,
  yuvish navbati tepasi (web va mobil) va rahbar paneli.
- **Hisoblash usuli — FAQAT `flat`** (migratsiya
  `1792270000000-IncentiveFlatOnly`): eski `bracket`/`excess` qoidalar
  kelgusi davrdan yangi versiya bilan o'tkazilgan, server boshqa usulni
  yozmaydi. Pog'onalar hech qayerda QO'SHILMAYDI — eng yuqori yetilgani.
- **Xodimning shaxsiy maqsadi — pog'ona YO'LAGI** (`IncentiveMilestoneTrack`,
  Uber Quest uslubi): teng bo'laklar, har bosqich ostida chegara va summa,
  «+» siz. Izoh yozilmaydi («… o'rniga», «… emas» kabi) — foydalanuvchi
  ularni rad etgan: kartani matn bilan tushuntirish emas, chizib ko'rsatish.
- **Haydovchi o'lchovi — «safar»**: olib kelish va yetkazish har biri bitta.
- **Rahbarning bosh sahifasida — XULOSA, xodim kartasi emas**
  (`IncentiveDashboardSummary`): har qoida bitta qator (holat chizig'i +
  taxminiy summa), «Diqqat» blokidan KEYIN. Sarlavhada jami summa YO'Q
  (foydalanuvchi: «qatorlardagi natijalar yetadi»). Ilgari xodimning katta kartalari «Moliya» dan
  tepada turardi va 3–4 qoidada tushum ekrandan surilib ketardi: rahbar
  uchun rag'bat kuzatuv, ish navbati emas. Guard: `progress.spec.ts`.

**Boshlanmagan qoida ≠ kelgusi o'zgarish; ishlab turganida — BITTA kelgusi
o'zgarish (MUHIM).** Gusto/BambooHR/Stripe modeli: kelajak sanali YOZUV
«Boshlanadi: …» holatidagi oddiy yozuv — tahrir uni JOYIDA o'zgartiradi
(shartlar ham, boshlanish kuni ham: `notStartedVersion` → versiya
yangilanadi), o'chirish uni olib tashlaydi; «Kelgusi o'zgarishlar» bloki,
«Bugun» qutisi, «To'xtatish» va kunlik natijalar yo'q. Ilgari birinchi
versiya ikkinchi marta «kelgusi o'zgarish» bo'lib chiqar va uni bekor
qilish «qoidaning yagona versiyasi» xatosini berardi (foydalanuvchi:
«ustma-ust tushib qolish»). Ishlab turgan qoidada bir vaqtda BITTA kelgusi
versiya (ish haqi rejasi bilan bir qoida): u turganda «Tahrirlash» va
«To'xtatish» yo'q, «avval bekor qiling» izohi; server ham boshqa kunga
ikkinchisini rad etadi (`writeVersion`), boshlanmagan qoidani to'xtatishni
ham. Bir xil xato xabari bitta toast (`appToast` — `id`).

**Qoida oynasi** (`IncentiveRuleDialog`): har pog'ona ostida jonli gap
(«Jamoa kunda 400 m² ga yetsa — har m² uchun +200 so'm»), pastda shu
qoida raqamlari bilan «Qanday ishlaydi — misol» (`RulePreview`: jamoa
kunidagi jami rag'bat, minimumdan o'tgan/o'tmagan xodim, rejaga yetmagan
kun). Sana bloki yangi qoidada «Qoida qachondan boshlanadi»
(`INCENTIVE_EFFECTIVE_COPY_NEW` — «eski tarif» yo'q), tahrirda «Yangi
shartlar qachondan» (`_EDIT`). Ilgari yangi qoidada ham «Yangi tarif…
bugungi ish eski tarifda qoladi» deyilardi.

Nazorat izi — versiyalarning o'zi (kim, qachondan, nima) va bekor
qilingan mukofotdagi kim/qachon/nega. Migratsiya
`1792160000000-IncentiveRules`. Guardlar:
`modules/incentives/incentive-math.spec.ts`,
`modules/payroll/incentive-bonus-pay.spec.ts` (backend),
`modules/incentives/progress.spec.ts` (frontend + mobil).

### Maosh TURI o'zgarganda sana qisilmaydi

`normalizeBaseEffectiveFrom(wageType, dayKey, prevWageType)` amal qilish
sanasini faqat **oklad SUMMASI** o'zgarganda (oylik → oylik) oy boshiga
keltiradi. Haq TURI o'zgarsa (kunlik ↔ oylik ↔ faqat ish) kun AYNAN
saqlanadi.

Ilgari kalit faqat YANGI turga qarab qisilardi: 23-sentabrda kunlik
xodimni oylikka o'tkazsangiz kalit `2026-09-01` bo'lar va 1–22 sentabrda
KUNLIK ishlab topilgan haq tarixdan tushib qolardi — odam ishlab bo'lgan
puli bitta tugma bilan yo'qolardi. `computeBaseSegments` aralash turdagi
oyni allaqachon qo'llaydi (1–22 kunlik + 23–30 oklad ulushi), ya'ni
qisishning hojati yo'q edi.

Oyna ham shunga ergashadi (`CompensationPlanDialog` → `askMonth`): tur
o'zgarayotgan bo'lsa «shu oy / keyingi oy» o'rniga KUN so'raladi va izoh
`effectiveSwitchHint` bo'ladi.

**«Qachondan» — HAR DOIM bitta savol, bitta joyda (MUHIM).** Oyna pastida
`RateEffectivePicker` (Bugundan / Ertadan / Sanadan, odatiy — ertadan) va
izoh — NIMA o'zgarganidan qat'i nazar (`anyDirty` = `baseDirty ||
workDirty`). Asosiy maosh ham, ish tarifi ham shu bitta kundan
(`unifiedDay`). Ilgari faqat asosiy maosh o'zgarsa stavka ostida alohida
sana maydoni, ish tarifi ham o'zgarsa pastda boshqa ko'rinishdagi tanlov
chiqardi — bitta savol ikki joyda, ikki xil, ikki sana (oradagi kunlar
ikki marta to'lanardi). Foydalanuvchi buni ikki marta ko'rsatgan. Oklad
olib tashlangani uchun «shu oy / keyingi oy» tanlovi ham yo'q; o'tgan
sanadan qo'yish yo'q (farq — mukofot/jarima). Sarlavha va izohlar
o'zgarishga qarab: to'lov shakli — `effectiveUnified.*`, faqat summa —
`effectiveBase.*`, faqat ish tarifi — `rateChange.effective.*`. Matnlar ham
SHART haqida (`compensationPlan.effectiveUnified.*`) — «Tarif pasaymoqda»
emas: TO'LOV SHAKLI o'zgarganda (`structureChanging` — faqat ish ↔ asosiy
maosh ↔ ikkalasi) ish haqi bilan kunlik stavkani solishtirib bo'lmaydi
(foydalanuvchi: «pasayotganini qaydan biladi?»). «Ertadan» qoidasi qoladi,
lekin sababi boshqa: bitta kun ikki shartga bo'linsa ikki marta to'lanardi.
«Pasaymoqda» faqat BIR XIL son kamayganda (tarif, foiz, har buyurtma). Asosiy maosh tanlangan-u kunlik stavka 0 bo'lsa «Saqlash» O'CHIQ
(`baseRateMissing`): xodim umuman pul olmay qolardi.

**Kartadagi shart — BUGUNGI holat** (`getCompensationPlan`). Reja ustunida
asosiy maosh saqlangan zahoti YANGI qiymat turadi (sanasi tarif tarixida),
ish tarifi esa rejalashtirilgan o'zgarish kuchga kirguncha ESKI — ikkalasi
aralashib, «Faqat ish → Asosiy maosh (ertadan)» dan keyin kartada
«Asosiy maosh va ish» chiqardi. Shuning uchun `resolved` ning asosiy
maoshi bugun amaldagi tarix qatoridan olinadi; ertangi o'zgarish banner.
Ish haqi o'chirilayotgan farqda xizmatma-xizmat «2 500 → —» qatorlari
ko'rsatilmaydi (`visibleRateDiffs`), yorliq «Ish bo'yicha haq
hisoblanmaydi» (zamonsiz — kelgusi ham, tarix ham).

**Xodimda bir vaqtda BITTA kelgusi shart (MUHIM).** Kelgusi shart
(asosiy maosh tarixida kelajak sanasi yoki rejalashtirilgan shaxsiy ish
tarifi) turganda reja oynasi FORMANI ko'rsatmaydi — o'sha shart
(`UpcomingPlanChange`) va «avval bekor qiling» izohi (`upcomingDay`).
Server ham rad etadi (`PayRateChangeService.updateCompensationPlan` →
BadRequest). Sabab: shart ustiga shart qo'yish hal qilib bo'lmaydigan
savollar tug'dirardi — forma bugungimi yoki rejadagimi, qaysi sana,
«hozirgiga qaytarish» o'zgarishmi yoki yo'q; oqibatda qaror jimgina
yo'qolardi (foydalanuvchi: «o'zgartirdim, saqlanmadi», «chalkashib
ketdim»). Tuzatish — bekor qilish + qaytadan (bitta ortiqcha bosish,
lekin hech narsa noaniq emas). Forma har doim BUGUNGI shartni ko'rsatadi.
Oldingi shartga qaytgan kelajak tarix qatori saqlanmaydi
(`recordBaseRateChange` — o'zidan oldingi qator bilan bir xil bo'lsa).

**Kelajakdagi shart — BITTA narsa, BITTA bekor qilish (MUHIM).** Asosiy
maosh qismi tarif tarixida (`compensation_base_rates`, kelajak sanasi
bilan), ish tarifi qismi `pay_rate_changes` da — lekin bu bitta shart.
Ilgari faqat ish tarifi rejasi bekor qilinardi va asosiy maosh qismi
qolib, ertadan hech kim tanlamagan shart boshlanardi (foydalanuvchi:
«bekor qildim, lekin warning turibdi»). Endi:
- shaxsiy reja o'zgarishi bekor qilinsa, o'sha kundagi asosiy maosh qismi
  ham o'chadi va reja ustuni oldingi holatga qaytadi
  (`PayrollService.cancelUpcomingBaseRate`, `PayRateChangeService.cancel`);
- `DELETE /payroll/plans/:workerId/upcoming/:day` — ikkalasini birga;
- kartada kelgusi shart BITTA sariq blok, kun bo'yicha, «Bekor qilish»
  bilan (`UpcomingPlanChange`); `BaseRateHistoryBlock` / `WorkRateHistoryBlock`
  faqat BOSHLANGAN o'zgarishlarni ko'rsatadi («Oxirgi o'zgarish» kelajak
  sana bo'lmasin). Bugun yoki o'tgan tarix qatoriga tegilmaydi.

### Oylar AVTOMATIK muhrlanadi — QO'LDA YOPISH YO'Q

Qoldiq jonli bo'lgach yopish kassir uchun HECH NARSA qilmaydi — pul
«Berdim» bilan beriladi. Uning faqat ikki ishi qolgan, ikkalasi ham
buxgalteriya: **oylik varaqani muhrlash** (`payroll_entries`, keyin
o'zgarmaydi, chop etiladi) va **ish haqini oy xarajatiga yozish**
(SALARY — moliya hisobotidagi `profit = tushum − xarajat` busiz ish
haqisiz, ya'ni oshirib chiqardi). Foydalanuvchi avval «pul darhol
tushsa, yopish nima qiladi?», keyin «qo'lda yopish ortiqcha» deb haqli
ravishda ko'rsatgan: shuning uchun qo'lda yopish BUTUNLAY olib
tashlandi — endpoint (`POST /payroll/finalize`), `PAYROLL_CLOSE` amali,
sozlamadagi o'chirgichlar, web «Qo'lda yopish» bo'limi va mobil
`/payroll/close` ekrani. Migratsiya `1792070000000-RemoveManualPayrollClose`.

**`PayrollCloseScheduler`** (payroll modulida) har soat, korxonaning
kunlik eslatma soatidan keyin, **oxirgi muhrdan keyingi har bir TUGAGAN
oyni** muhrlaydi (`monthsToSeal`) va rahbarga «Oylik varaqa tayyor»
yuboradi (`payroll_closed_auto`).

**Haftalik jadvalda — TO'LOV DAVRI bo'yicha, GURUHSIZ (MUHIM).**
Foydalanuvchi: «haftalik to'lanyapti-yu, nega oylik varaqa chiqyapti?».
Oklad olib tashlangach hamma bitta jadvalda, ya'ni guruhlarning ma'nosi
qolmadi. Korxona jadvali HAFTALIK bo'lsa muhrlovchi har to'lov kuni o'tgan
dushanba–yakshanba haftasini (hafta tugashi bilan emas — TO'LOV KUNI,
`w.payday > todayKey`) BITTA guruhsiz varaqa qilib muhrlaydi (`weeksToSeal`; boshlanish —
UMUMIY oxirgi muhr, `lastSealedDayKey(companyId)`, chunki guruhsiz hujjat
hamma guruh bilan kesishadi; birinchisi qisman bo'lishi mumkin). Kassir
o'sha kuni chop etib imzolatadi. Davr IKKI OYGA tushsa `finalize` SALARY
xarajatini ikkiga bo'ladi (`firstMonthPart`: birinchi oy qismi o'sha qoida
bilan aniq hisoblanadi) — moliya hisobotidagi OYLIK foyda to'g'ri qolsin.
Oylik/kunlik jadvalda eski oyma-oy guruhli muhrlash qoladi. Sahifa —
«Ish haqi varaqalari»; «Kim yopdi» ustuni YO'Q (varaqani tizim muhrlaydi —
rahbar ismi chalg'itardi); muhr sanasi ham YO'Q — u doim davrning
ertasi (to'lov kuni), ya'ni yangi hech narsa aytmaydi. «Turi» va «Holat» ustunlari/filtrlari faqat ESKI hujjat
(yakka yopish, bekor qilingan) bo'lsa chiqadi — yangi varaqa doim «Davr ·
Yopilgan», har qatorda bir xil yozuv hech narsa aytmasdi. Ro'yxat tepasida
MUHRLANMAGAN joriy davr kartasi (`CurrentPeriodCard`): davr, «N kuni
muhrlanadi» va hozirgacha yig'ilgan summa (asosiy + ish haqi) — bosilsa
«Xodim hisoblari». U varaqa emas, shuning uchun jadvaldan tashqarida. Guard: `modules/payroll/weekly-seal.spec.ts`.

**Har guruh O'Z TARIXI bo'yicha muhrlanadi (MUHIM).** Oxirgi muhr sanasi
`PayrollService.lastSealedDayKey(companyId, payGroup)` dan olinadi
(guruhsiz eski hujjat hammasini qamraydi — `collidingPayGroups` bilan bir
xil qoida), claim kaliti ham guruhni o'z ichiga oladi
(`payrollSeal:<guruh>:<oy>:<kun>`). Ilgari bitta `MAX(period_to)`
olinar va uch guruh bitta kalit ostida yopilardi: bir guruh yiqilsa
(tranzaksiya xatosi, uzilish) ertasi kuni `monthsToSeal` allaqachon
KEYINGI oydan boshlanar va o'sha guruhning oyi HECH QACHON muhrlanmasdi.
`hasSomethingToClose` ham endi o'sha guruh doirasida tekshiradi — guruhsiz
`preview` butun korxonani sanab, bo'sh guruhni ham «yopadigan narsa bor»
deb ko'rsatardi.

**Ochiq oyna ENG ORQADA qolgan guruh bo'yicha ochiladi.**
`resolveOpenPeriod` `SEALED_PAY_GROUPS` bo'yicha MIN oladi, MAX emas:
aks holda yuqoridagi holatda o'sha kunlar na `accrued` da, na `pending`
da qolar — pul ikki hujjat orasidagi yoriqqa tushardi. Oynani
kengaytirish XAVFSIZ: `computeEmployeePay` har xodimning muhrlangan
kunlarini `isBusinessDayCovered` bilan o'zi chiqarib tashlaydi,
o'zgaruvchi haqda esa pastki chegara umuman yo'q.

Qolgan tafsilotlar:
- hech narsa muhrlanmagan bo'lsa — faqat o'tgan oy (tizimga ulanishdan
  oldingi oylar ochilmaydi);
- oxirgi eski yopish oy o'rtasida tugagan bo'lsa — avval o'sha oyning
  QOLDIG'I bitta guruhsiz hujjat bilan (`partial`), aks holda o'sha
  kunlarning asosiy haqi hech qachon muhrlanmas edi;
- joriy oy hech qachon; bir yo'la eng ko'pi 12 oy;
- claim kaliti `payrollSeal:<oy>:<kun>` — o'tmasa ertasi kuni yana
  urinadi (faqat log: pul berish to'xtamaydi, rahbardan hech narsa
  talab qilinmaydi).

**Kassa kuni qulfi muhrlashni TO'SMAYDI.** `finalize` ilgari
`periodLock.assertOpen(to)` ni tekshirardi, «Kunlik yopish» esa SALARY ni
umuman sanamaydi («kassadan chiqim emas»). Kassani har kuni yopadigan
korxonada oy oxiri doim qulflangan bo'lib, oyni muhrlash HECH QACHON
o'tmasdi.

**Varaqani BEKOR QILISH YO'Q — tuzatish mukofot/jarima bilan.** Ilgari
rahbar oxirgi oyni bekor qila olardi va oy ertasi kuni qayta
muhrlanardi. Foydalanuvchi: «pul allaqachon berilgan bo'ladi — buni
nima qizig'i bor?» — va u haqli: qoldiq jonli, berilgan pul joyida
qoladi, bekor qilishdan faqat FARQ qolardi. Farqni mukofot/jarima
aniqroq yozadi (izohi bilan, darhol, varaqa va hisobotga tegmasdan).
Ekranda esa bekor qilingan qatorlar o'rnida hech narsa ko'rinmay
chalkashtirardi. Olib tashlandi: `POST /payroll/:id/void`, `voidOne`,
web tugma va oyna, mobil varaq. Eski `VOIDED` hujjatlar tarixda
o'qiladi (ro'yxatda faqat «Holat» filtri bilan — odatiysi amaldagilar).

**Nega avtomatik** (sanoat tajribasi): hamma tizimda HISOBLASH va PUL
BERISH alohida (1C: «Начисление» ↔ «Ведомость»; Cleanet: qoldiq ↔
«Berdim»). Gusto AutoPilot va QuickBooks Auto Payroll yopishni o'zi
bajaradi; QuickBooks o'zgaruvchan haqni avtomatlashtirmaydi, chunki u
yerda yopish pulni BANKDAN o'tkazadi — bizda odam nazorati «Berdim» da.
1C da «Начисление» qo'lda, chunki u SOLIQ hisoblaydi — Cleanet
hisoblamaydi.

- **Yopadigan narsa yo'q oy — jim** (`hasSomethingToClose` — `preview`).
- **DRAFT saqlanmaydi:** snapshot darhol eskirardi (`includePaid = false`
  da pastki chegara yo'q). `PayrollStatus.DRAFT` enumda qoladi.
- **`TenantContext.run` ichida**, har guruh alohida, aktyor — korxona
  rahbari, xarajat izohida «· avtomatik».

**Muhr — PUL HOLATI EMAS.** Oy muhrlangani «xodimga to'landi» degani
emas: qoldiq jonli, pul muhrdan qat'i nazar istalgan kuni beriladi.
Shuning uchun muhrni hech qayerda «To'langan / Hali to'lanmagan» deb
ko'rsatma. «Ishlangan kunlar» kalendari ilgari aynan shunday qilardi
(kun `isBusinessDayCovered` bilan bo'yalar, tepada «Hali to'lanmagani ≈
kunlar × tarif» turardi) va foydalanuvchi «bu tushunchani qayerdan
olyapsan?» deb ko'rsatgan. Endi kalendar faqat qaysi kunlari ishlaganini
aytadi, pul holati — xodim hisobida. Guard:
`modules/payroll/activity-days-no-paid-state.spec.ts`.

**Sahifa `/payroll` — «Oylik varaqalar»**: faqat ARXIV (muhrlangan oylar,
chop etish). Pul bo'yicha ish ekranlari ikkita:
«Maosh berish» va «Xodim hisoblari».

Guard: `modules/payroll/payroll-close-scheduler.spec.ts` — oy tanlash,
qo'lda yopish va varaqani bekor qilish qaytib kelmagani, qulf
tekshirilmasligi.

### Mukofot va jarima — BITTA daftar

Har qanday mukofot va jarima `payroll_adjustments` ga qator bo'lib
tushadi va qoldiqdan DARHOL ta'sir qiladi — yopishni kutmaydi:

| Manba | Qachon yoziladi |
|---|---|
| Qo'lda mukofot / jarima | kassir yozganda |
| Qayta yuvish (qat'iy jarima, sozlanadi) | buyum qaytarilganda (`RewashPenaltyService`) |
| Qayta yuvish — ish haqi qaytarildi | buyum qaytarilganda, aynan hisobga tushgan summa (`reverseWorkPayForReturn`) |
| Kechish rad etilganda | rad etilganda (`waiver-requests.service.ts`) |
| Yo'qotish ishi | tovon/jarima yozilganda |
| Kun yopishdagi kamomad | rahbar «Javobgarlikka yozish» bosganda (`cash_close_id`, qo'lda, majburiy emas) |

**O'CHIRISH yoki BEKOR QILISH — yagona qoida** (`payroll/adjustment-removal.ts`):

| Holat | Amal |
|---|---|
| Qo'lda yozilgan, oyi muhrlanMAGAN | «O'chirish» — «xato yozdim» |
| Oy muhrlangan | «Bekor qilish» (sabab majburiy) |
| TIZIM yozgan yoki MANBAGA bog'langan (qayta yuvish, kechish radi, to'lov farqi, `loss_case_id`, `cash_close_id`) | faqat «Bekor qilish» |

Bekor qilingan yozuv O'CHMAYDI (`cancelled_at`, `cancelled_by_id`,
`cancel_reason`): o'z kunida chizilgan bo'lib qoladi, qoldiqqa esa
BEKOR QILINGAN kunda qaytadi (ko'chirmada `cancellation` qatori) —
o'tgan oy ko'chirmasi va imzolangan varaqa o'zgarmaydi. Ilgari yagona
cheklov kassa kuni qulfi edi: kassani har kuni yopmaydigan korxonada
jarima abadiy o'chirilar, tizim jarimasi esa manbasidan (yo'qotish ishi)
izsiz uzilardi. Model — 1C «сторно» / Gusto «void».
- Bekor qilingan yozuv HECH BIR yig'indiga kirmaydi: `a.cancelled_at IS
  NULL` — hisob, ro'yxat, jarimalar sahifasi, yo'qotish ishi, hisobot,
  daftar (`deriveFromAdjustment`). Yangi yig'indi yozsang shu shartni qo'sh.
- Kassa kuni qulfi faqat NAQD berilgan mukofotda (jarima kassa harakati
  emas). Naqd mukofot bekor qilinsa to'lov QOLADI — pul haqiqatan
  chiqqan, xodim uni qaytaradi.
- Qaysi tugma chiqishini SERVER aytadi (ko'chirma qatorida `removal`),
  ekran shartni o'zi hisoblamaydi. Yo'qotish sahifasida jarima ham
  faqat bekor qilinadi.
Guardlar: `payroll/adjustment-removal.spec.ts`,
`payroll/account-statement.spec.ts` (o'tgan oy o'zgarmasligi).

Yangi mukofot yoki jarima turi yozsang SHU jadvalga yoz. Yopish paytida
hisoblanadigan ikkinchi yo'l OCHMA: u jarimani xato qilingan kundan
uch hafta keyin ko'rsatardi va kassirga ikkita lug'at yasardi.

**Ish tariflari O'CHIRILSA, to'lanmagan haq hisobga YOZILADI.** Xodim
«faqat asosiy maosh»ga o'tkazilganda o'zgaruvchi haq (stavka/foiz)
qayta hisoblanmay qoladi — qoldiq jonli bo'lgani uchun o'sha pul
jimgina tushib ketardi (ekranda «avval ochiq davrni yoping» deb
yozilardi, holbuki qo'lda yopish YO'Q). Endi saqlashdan oldin
`settleWorkPayBeforeRatesOff` to'lanmagan summani hisobga ALOHIDA qator
qilib yozadi (mukofot bilan bir xil yo'l: SALARY chiqim + adjustment +
defter) va `compensation_plans.work_settled_at` ga paytni qo'yadi.
`isWorkSettled` o'sha paytgacha yopilgan buyurtmalarni uch manbada ham
(ish yozuvi, haydovchi, operator) o'tkazib yuboradi — tarif keyin qayta
yoqilsa ish ikki marta to'lanmasin. Migratsiya
`1792120000000-WorkSettledAt`. Guard:
`payroll/work-rates-off-settle.spec.ts`.

**Tarif tarixidagi `1970-01-01` — SANA EMAS**, «boshidan beri» degan
belgi (`recordBaseRateChange` birinchi yozuvni shunday yaratadi).
Ekranda u «Boshlang'ich» deb ko'rsatiladi, aks holda «1 yanvar 1970»
bo'lib chiqardi.

**`compensation_plans.pending_bonus` O'CHIRILDI** — mukofotning ikkinchi
yo'li edi va yopilguncha kutardi. Birorta ekranda ko'rsatilmagan, ya'ni
unga faqat xom API bilan yetib borilardi. Migratsiya
`1792030000000-DropPendingBonus` noldan farqli qiymatni oddiy mukofotga
aylantiradi (xarajat + defter + adjustment), keyin ustunni tashlaydi —
va'da qilingan pul izsiz yo'qolmasin.
Guard: `payroll/live-balance.spec.ts`.

**`staff_liabilities` ning OCHIQ shoxi ATAYLAB qoldirilgan.** Bugun
kechish jarimasi darhol `payroll_adjustments` ga yoziladi va yozuv
`SETTLED` bo'lib yaraladi, ya'ni yangi `OPEN` qator umuman paydo
bo'lmaydi. Lekin `1788910000000-BackfillWaiverPenaltyToAccount` faqat
`penalty_type = 'waiver_rejected'` ni ko'chirgan, shuning uchun eski
bazada boshqa turdagi ochiq qator qolgan bo'lishi mumkin. Shoxni
o'chirish o'sha jarimalarni jimgina yo'q qilardi — u bo'sh bazada
bittagina indeksli so'rov, narxi yo'q.

### To'lov JADVALI — HAMMAGA BITTA, xodimga sozlanmaydi

Ish haqida uch tushuncha bor; ularni aralashtirmang:

| Tushuncha | Nimani hal qiladi | Qayerda |
|---|---|---|
| **Maosh turi** (`wage_type`) | qancha va QACHON yoziladi (har kuni / ish kuni) | `compensation_plans` |
| **To'lov jadvali** | pul qachon beriladi | BITTA korxona sozlamasi |
| **Hisob davri** | buxgalteriya qachon yozadi | `payrolls` (oylik muhr) |

**Jadval — `payroll_settings.workPayoutRhythm`** (ustun nomi tarixiy:
`work_only_payout_rhythm`): har kuni / har hafta (**odatiy**) / oyda bir
marta. Asosiy maosh (kunlik stavka) ham, ish haqi ham SHU kuni beriladi
(`payoutComponents` — hamma qism bir ritmda; ekranda bitta qator,
`mergePayoutParts`). Sozlamalar: «Pul qachon beriladi», hafta kuni faqat
haftalikda, oy sanasi faqat oylikda.

Tarix (nega shunday): avval jadval maosh TURIDAN chiqardi (oylik — oyda
bir, kunlik — istalgan kuni), keyin pulning turiga qarab bo'lindi (oklad —
5-sanada, ish haqi — dushanba). Foydalanuvchi ikkalasida ham chalkashgan:
«bugun oylik beryapmizmi yoki ish haqimi?», «haftada beryapmiz-u nega
hisobot oyma-oy?». Oklad olib tashlangach jadval bitta bo'ldi — to'lov
davri va xodim hisobining davri bir (hisob tarixini to'lov davri bo'yicha
guruhlash — keyingi bosqich). Eski `monthly` reja (migratsiya
qilinmagan) o'z oylik jadvalida qoladi.

**Hisob-kitob O'ZGARMAGAN** — qoldiq bitta qozon. O'zgargani faqat
«BUGUN qancha berish kerak» (`payoutSplit`):
- `payable` = qoldiq − okladning hali muddati kelmagan ulushi − ish
  haqining hali muddati kelmagan ulushi (har qism O'Z oxirgi to'lov
  kunidagi davr chegarasidan keyin tushgani — `lastPayoutDay` +
  `payoutPeriodEndDay`). «Maosh berish» qatori va to'lov oynasi
  taklifi shu.
- `nonAdvance` (`payout.due`, `salaryDue`) = qoldiq − FAQAT okladning
  kutib turgan ulushi. **AVANS faqat oklad to'lov kunidan oldin** — ish
  haqi ishlab topilgan pul, uni jadvaldan oldin berish avans EMAS (aks
  holda kassir hafta o'rtasida bergan ish haqi «avans» bo'lib yozilardi).

Ekranda BITTA jadval: xodim hisobi tepasida «To'lov kuni» kartochkasi
(sana + so'nik jadval), «Maosh berish» da sabab oddiy gap bilan («19–25 sentabr
maoshi», «… kunlik va ish haqi»). Qismlar (`base`/`work`) faqat hisobda
alohida — ritmi bir xil.
Guardlar: `common/utils/payout-rhythm.spec.ts` (backend),
`modules/payroll/payout-rhythm.spec.ts` (frontend).

**Xodimga qo'lda ritm tanlovi OLIB TASHLANDI.** Ilgari reja oynasida
«Odatdagidek / Har kuni / Haftada …» turardi: oylikchiga «Har kuni»
qo'yish mumkin edi. Foydalanuvchi: «oylik xodimga kunlik pul
berolmayman-ku — avans berishim mumkin, lekin bu ishlagan puli emas».
Endi oynada tanlov ham, «Pul beriladi» qatori ham YO'Q: jadval KORXONANIKI
(hammaga bitta) va bu oynada hech narsa uni o'zgartirmaydi — qator faqat
takror edi (foydalanuvchi: «hammaga bir kunda beriladigan qildik-ku, bu
yerda ko'rsatish shartmi?»). Xodimga jadval hisob tepasidagi «To'lov
kuni» kartochkasida, kassirga «Maosh berish» da.
«Alohida sozlanmaydi» kabi texnik gap ekranda YO'Q; DTO'da `payoutRhythm` yo'q (so'rovda
kelsa 400), `compensation_plans.payout_rhythm` ustuni O'QILMAYDI
(migratsiya `1792090000000-PayoutRhythmFromWageType` tozalagan; undan
oldingi `1792050000000-PayoutRhythmByWageType` `on_demand` ni tozalagan).

> **Eslatma:** quyidagi AVANS / «Oylik faqat o'tgan oy uchun» / yakuniy
> hisob bo'limlari eski oklad (`monthly`) reja uchun yozilgan. Oklad olib
> tashlangach (hammada kunlik stavka) `salaried` doim `false` — avans
> tanlovi chiqmaydi, to'lov turi «Maosh». Kod eski reja qolgan bo'lsa
> ishlashi uchun saqlangan.

**Avans qoidasi SERVERDA ham bor (MUHIM).** Ilgari u faqat web
oynasining ichida yozilgan edi: mobil ekran uchala turni doim
ko'rsatar va odatiysi «Avans» edi, server esa `dto.type` ni umuman
tekshirmasdi — kunlik xodimga `advance` yozilib ketardi. Endi uch
qatlam ham bitta qoidada:
- server — `assertPaymentTypeAllowed` (yaratishda ham, TAHRIRDA ham:
  aks holda «Ish haqi» ni keyin «Avans» ga aylantirib qo'yish mumkin
  bo'lardi);
- ekranlar — `modules/payroll/payment-kinds.ts` → `allowedPaymentKinds`
  (web va mobil ulashadi; taqiqlangan turni ko'rsatish kassirni tugma
  bosib xato oynasiga tushirardi);
- ko'chirma — `isAdvancePayout(row)` endi FAQAT yozuvga qaraydi. Ilgari
  joriy `payout.salaried` ham tekshirilar va tarix joriy sozlamaga qarab
  qayta o'qilardi: xodim oylikdan kunlikka o'tkazilsa, o'tgan oylardagi
  «Avans» qatorlari jimgina oddiy «Berildi» ga aylanardi.

Guardlar: `modules/payroll/payment-record.spec.ts` (backend),
`modules/payroll/payment-kinds.spec.ts` (frontend + mobil).

**Pul berish nazorat jurnaliga tushadi.** `updatePayment` va
`deletePayment` yozilar edi-yu, `recordPayment` yozilmasdi — ya'ni eng
muhim hodisa (pulning kassadan chiqqani) auditda yo'q edi.

**Kassadagi naqd yetmasa — OGOHLANTIRISH, to'siq emas.** Pul berish
oynasi (web `RecordEmployeePaymentDialog`, mobil `EmployeeAccountView`)
tanlangan kassaning bo'sh pulini oladi (`GET /money/places`) va summa
undan katta bo'lsa `payDialog.cashShort` chiqadi.
To'silmaydi va bu ATAYLAB: kassaga boshqa joydan (rahbar kassasi,
karta) pul qo'yish hali tizimda yo'q — to'silsa xodimga oylik berib
bo'lmay qolardi. Ogohlantirish TANLANGAN manba
bo'yicha (kassaning bo'sh puli); karta va bankda chiqmaydi.

**Pul qayerdan berildi — tanlanadi.** «Qayerdan beriladi»: o'z kassasi,
«Asosiy kassa», rahbar kassasi, karta yoki bank
(`employee_payments.source_place_id`). Ilgari har to'lov daftarda «Naqd» dan
chiqardi — kartaga o'tkazilgan oylik kechqurun kassada yolg'on kamomad
chiqarardi. Odatiysi `defaultMoneySource`; server manbani
`assertUsableSource` bilan tekshiradi (kassir rahbar kartasidan bera olmaydi).
Mukofotdan naqd to'lov va eski yozuvlarda manba bo'sh — naqd, aktyor kassasi.

**Xarajat qaytarish taqsimoti to'lov TURIGA bo'ysunadi.**
`ExpenseReimbursementService.reallocate` ilgari turni umuman ko'rmas va
FIFO faqat sana bo'yicha ketardi: kassir «Ish haqi 500 000» deb bergan
pul eng eski cho'ntak chiqimini «qaytarilgan» qilib qo'yar, keyin
ataylab yozilgan qaytarish esa qaytaradigan narsa topmasdi — oyna
kassirdan savol so'rab, javobini tashlab yuborardi. Endi
`reimbursement` turidagilar BIRINCHI taqsimlanadi. Boshqa turdagilar
ham taqsimlanaveradi va bu ataylab: qoldiq bitta qozon, ortiqcha
berilgan pul cho'ntak chiqimini ham qoplaydi — ularni butunlay chiqarib
tashlansa, yetarlicha pul olgan xodimda chiqim abadiy «Qaytarilmagan»
bo'lib turardi.

**Avans — FAQAT oklad (oylik) xodimda.** «Faqat ish» xodimning ham
to'lov kuni bor (har dushanba), lekin qoldig'i ISHLAB TOPILGAN pul —
uni erta berish avans emas, shuning uchun unga faqat «Ish haqi» chiqadi
(server `payout.salaried` qaytaradi, qaror `hasAdvance` da). Ilgari
ritm bo'yicha qaralardi va oyliksiz xodimga «Avans | Oylik» chiqardi. To'lov oynasi
(`RecordEmployeePaymentDialog`, `payout` prop) tanlovni xodimga qarab
quradi: oylikchida «Avans | Oylik» (to'lov kuni emas — avans, izoh bilan;
to'lov kunida — oylik), kunlikda faqat «Ish haqi»; qaytariladigan xarajat
bo'lsa «Xarajatni qaytarish». «Hisob-kitob» so'zi ekranda yo'q.
**«Oylik» — faqat O'TGAN OY uchun, ortig'i AVANS (MUHIM).** Qoldiq bitta
qozon: 5-oktabrda unda sentabr okladi VA 1–5 oktabr ulushi bor. Ilgari
to'lov oynasi butun qoldiqni taklif qilar va hammasi «Oylik» bo'lib
yozilardi — joriy oyning tugamagan kunlari yashirin avans edi. Endi:
- server `payout.due` beradi (`salariedPayoutDue`): qoldiq − oxirgi to'lov
  kuni davri oxiridan KEYIN ishlab topilgani (`withPayoutPeriodSplit`
  bilan bir hisob). To'lov kunidan oldin ham, sentabr to'langandan keyin
  ham u 0 — o'sha paytdagi pul avans;
- oyna shu summani taklif qiladi (tez to'ldirish ham «Oylik uchun»),
  ko'p kiritilsa «X — oylik, Y — avans bo'lib yoziladi» deb oldindan aytadi;
- `recordPayment` «Oylik» ni `splitSalaryPayment` bilan IKKI yozuvga
  bo'ladi (bitta tranzaksiya, har biri defter + audit bilan). Qaror
  SERVERDA — mobil va eski mijoz ham shu yo'ldan o'tadi. Tahrirda
  bo'linmaydi. Kunlik va «faqat ish» xodimga taalluqli emas.
- `due = 0` bo'lsa (to'lov kunidan oldin) oynada «Oylik» varianti YO'Q —
  faqat «Avans» va izoh «Oylik 5 oktabr kuni beriladi…»
  (`allowedPaymentKinds`). Ilgari u ko'rsatilar, tanlansa ham server
  hammasini avansga aylantirar edi — tugma hech narsa qilmasdi.
- **Ishdan KETGAN xodim — YAKUNIY HISOB.** Avans yo'q (ushlab qoladigan
  oylik qolmagan; server ham rad etadi — `assertPaymentTypeAllowed`),
  yagona tur «Yakuniy hisob» (`settlement`), summa — butun qoldiq, to'lov
  kunini kutmaydi. `salariedPayoutDue` `final: true` qaytaradi va
  `recordPayment` uni BO'LMAYDI: ortiqcha berilgani avans emas, minus
  qoldiq (xodim qarzdor). Ilgari ketgan xodimga ham «Avans — oylikdan
  ushlab qolinadi» chiqar va «Oylik» avansga aylanardi.
Guardlar: `payroll/payment-record.spec.ts` (backend),
`modules/payroll/payment-kinds.spec.ts` (frontend + mobil).

Hisob tarixida avans qatori «Avans · oylikdan ushlab qolinadi»
(`isAdvancePayout` — web va mobil bitta funksiya). Oylikchi hisobining
tepasida «5 oktabr kuni beriladi» — oy o'rtasida pul «hozir beriladi»
bo'lib turmaydi. Qoldiq matematikasi o'zgarmagan: avans qoldiqdan
ayiriladi.

**Ritm hech narsani qayta hisoblamaydi** — qoldiq jonli, ritm faqat
«Maosh berish» ro'yxatini tuzadi. «Maosh berish» — ESLATMA,
cheklov emas.

**Yagona manba:** `common/utils/payout-rhythm.util.ts` →
`resolvePayoutRhythm` (amaldagi ritm) va `isPayoutDue` (shu kunmi);
web/mobil ko'zgusi `frontend/src/modules/payroll/payout-rhythm.ts`.
Serverda maosh turi `resolveRates` dan olinadi — hisob-kitob bilan bir
manba. Qaror KALENDAR kuni (`YYYY-MM-DD`) ustida — `new Date()` dan hafta
kuni olinsa mintaqa javobni o'zgartirardi.

- «Oyda ikki marta» (`semi_monthly`) OLIB TASHLANDI: oylikchiga pul oyda
  BIR marta, undan oldingisi — avans (alohida tushuncha, ritm emas). Enum
  qiymati qoladi, o'qishda «oyda bir marta»; migratsiya
  `1792110000000-DropSemiMonthlyPayout` sozlamani `monthly` ga o'tkazgan.
- `monthly` — 31 tanlansa qisqa oyda oxirgi kunga qisiladi.
- Jadval KUNI korxonada (`payout_weekday` / `payout_day`).

**Sahifa `/payroll/payday` — «Maosh berish»** (ilgari «Bugun to'lanadi»;
foydalanuvchi nomni ham, «Berdim» tugmali jadvalni ham yoqtirmagan).
Dizayn qoidasi — SOKIN va ANIQ. Birinchi versiya (katta raqamlar,
«Oylik · 31 avgustgacha» chiplari, «Hisobda yana …» qatorlari) haqida
foydalanuvchi: «bugun oylik beryapmizmi yoki ish haqimi — chalkashib
ketdim». Endi:
- tepada BITTA javob — «To'lov kuni: Bugun beriladi — 19–25 sentabr
  kunlari ishlangani uchun. Bugungi ish 3 oktabr kuni beriladi»
  (`paydayToday().work`; oklad yo'q, alohida «Oylik» qatori chizilmaydi),
  ostida bir qatorlik jami / kechikkan / berildi;
- har qator: xodim | sabab ODDIY gap bilan — «19–25 sentabr ish haqi»,
  «5–25 sentabr ish haqi · 3 hafta», «Avgust oyligi + … ish haqi»,
  «Ishlagan kunlari (kunlik)» (`paydayReasons`, davrning boshi HAM oxiri)
  + oxirgi to'lov | summa | «Pul berish»;
- bugungi summadan tashqari qoldiq («Hisobda yana») KO'RSATILMAYDI —
  bugungi ish qachon berilishini tepadagi javob aytadi;
- bo'limlar: «To'lov kuni o'tib ketgan», «Bugun beriladi», «Bugun
  berildi» (`paidToday` — pul berilgach qator izsiz yo'qolmasin).
Mantiq sof faylda — `modules/payroll/payday-reason.ts` (web/mobil).
Backend har qismga `missedCount`, `firstMissedDay`, `sinceKnown`
beradi. Guardlar: `payday-reason.spec.ts`, `payout-rhythm.spec.ts`.

Demo: `npm run db:seed-payday` (backend) bazani TOZALAB, bugungi hafta
kunini to'lov kuni qiladi va har xil holatni yaratadi (kechikkan,
hafta o'rtasida olgan, yangi xodim, kunlik + ish, faqat kunlik, oylikchi,
bugun olgan). Hikoya hisob bilan so'mma-so'm mos. Skript buyurtmalari
`PAYDAY_DEMO_MARKER` bilan belgilanadi va `SeedService` bunday korxonaga
o'z demo harakatlarini (mukofot, xarajat, qayta yuvish) QO'SHMAYDI — aks
holda `SEED_DATA=true` serveri har boot'da hikoyani buzardi.

Kassirning kunlik ish joyi: ro'yxat,
summa va «Berdim». Hech narsa hisoblamaydi va yopishni talab qilmaydi.
Qoldig'i musbat bo'lmagan xodim ro'yxatga kirmaydi.

**Ro'yxat faqat BUGUNNI bilmaydi — KECHIKKANI ham (MUHIM).** Ilgari u
faqat `isPayoutDue` bo'yicha tuzilardi, ya'ni eslatma BIR KUNLIK edi:
kassir 5-oktabrda to'lay olmay qolsa, 6-oktabrda ro'yxat bo'sh bo'lar va
to'lanmagan oylik hech qayerda ko'rinmasdi. Endi qator ikki sababdan
chiqadi:
- `due` — bugun to'lov kuni;
- `overdue` — oldingi to'lov kuni (`previousPayoutDay`) o'tib ketgan va
  o'shandan beri pul BERILMAGAN (`MAX(employee_payments.paid_at)`).
  Kechikkanlar TEPADA turadi va sanasi bilan belgilanadi.

**Bugun ham to'lov kuni bo'lsa ham OLDINGISI tekshiriladi.** Ilgari
`missedDay = due ? null : …` edi: ikki haftadir olmagan xodim aynan
navbatdagi to'lov kunida oddiy «bugun» qatori bo'lib ko'rinardi. Qatorda
ENG BIRINCHI o'tkazib yuborilgan kun (`missedDay`) va nechtasi
(`missedCount`) keladi. Hech qachon pul olmagan xodimning ISH HAQI uchun
son sanalmaydi (qaysi haftada ish bo'lganini bilmaymiz), oklad uchun
sanaladi. Kechikish xodim o'sha to'lov kuni to'laydigan DAVRDA ishlagan
bo'lsa (`payoutPeriodEndDay(missedDay) >= startedOn`) — to'lov kunining
o'zi bilan solishtirilsa 1-avgustda kelgan oylikchi 5-avgustdagi (iyul
uchun) to'lov kunida «kechikkan» chiqardi.

**Kunlik ritmda kechikish tushunchasi YO'Q va bu ataylab:** u yerda har
kun to'lov kuni, ya'ni «o'tkazib yuborildi» degan holat bo'lmaydi
(`previousPayoutDay` kunlikda `null` qaytaradi). Xodim o'sha to'lov
kunidan KEYIN qo'shilgan bo'lsa ham kechikkan sanalmaydi — u paytda hali
ishlamagan.

**Summa — BUGUN beriladigani, qoldiq emas.** Dushanba to'lov kunida
qoldiqda o'tgan hafta VA bugungi ish turadi; qatorda butun qoldiq chiqsa
kassir kelgusi to'lov davrining pulini ham berib yuborardi. Qatordagi summa
`payable` (yuqorida); qolgan qoldiq ko'rsatilmaydi — bugungi ish qachon
berilishini tepadagi javob aytadi.

Davr oxiri har QISM ritmidan — `payoutPeriodEndDay`: **oylikda o'tgan oy
oxiri** (oylik «o'tgan oy uchun» beriladi, to'lov kuni esa keyingi oy
ichida turadi), **haftalikda to'lov kunidan oldingi yakshanba** (hafta dushanba–yakshanba), kunlikda
`null`. Hisob `payoutSplit` da, `includePaid = true` bilan — QAT'IY oyna
kerak va oyna oxirgi muhrdan keyin yotgani uchun u yerda to'langan ish
yo'q. Davr oxirlari odatda ikkita (oy va hafta) — har biri uchun bitta
hisob, korxona yuki bir marta (`pay-compute-cost.spec.ts`).

Guardlar: `common/utils/payout-rhythm.spec.ts` va
`common/utils/payout-overdue.spec.ts` (backend),
`modules/payroll/payout-rhythm.spec.ts` (frontend — ko'zgu, reja
oynasida tanlov yo'qligi, avans qoidasi, to'lov oynasi va kechikkan
belgisi ekranda chizilishi).

### Hisob narxi — takroriy yukni oshirma

`computeEmployeePay` bitta chaqiruvda o'nlab so'rov yuboradi. Ko'chirma
esa uni HAR MUHRLANGAN VARAQA uchun qaytadan chaqirardi va «Hammasi»
davrida bu 12 oy × 3 guruh = **36 ta to'liq qayta hisob** bo'lardi.
Sahifa vaqt o'tgani sari sekinlashar, hech qachon tezlashmasdi.

Uchta qoida:
1. **Guruhlash DAVR bo'yicha, varaqa bo'yicha emas** (`earningEventsFor`
   → `byPeriod`). Bir oy uchta hujjat bilan muhrlanadi, lekin ularning
   `[from, to]` oralig'i AYNAN bir xil va xodim bir vaqtda faqat BITTA
   guruhda bo'ladi — bitta hisob uchalasiga yetadi.
2. **Korxona yuki bir marta** — `loadPayContext` (sozlama, xodimlar,
   rejalar, tarif tarixi) `PayComputeContext` bo'lib uzatiladi. Yangi
   takroriy chaqiruv yozsang shu ctx'ni uzat.
3. **Bir xil so'rovni ikki marta yuborma** — `computeEmployeePay` ilgari
   `users` va `allUsers` uchun bir xil so'rovni ikki marta yuborardi;
   endi ro'yxat bir marta o'qilib xotirada filtrlanadi.

Guard: `modules/payroll/pay-compute-cost.spec.ts`.


## Xodimning shaxsiy sahifalari — IKKITA (MUHIM)

Foydalanuvchi: «xodim uchun sahifalar juda ko'payib ketgan». Ilgari
maydon xodimida beshta edi — «Ish haqim», «Hisobim», «Jarimalarim»,
«Ish statistikasi», «Bajarilgan ishlarim» — va bir xil pul raqami uch
joyda (davr hisobi, oy kartochkalari, statistikadagi pul bloki), tarif
ikki joyda, jarimalar ikki joyda turardi. Uber/Bolt/Yandex Pro modeli:
**pul — bitta joyda, ish natijasi — bitta joyda.**

- **«Hisobim» (`/my-account`)** — qoldiq va to'lov kuni, tablar:
  «Hisob tarixi» | «Tarif». **Jarimalar ALOHIDA tab/sahifa EMAS** —
  ular hisob tarixidagi qatorlar, «Jarima» filtri bilan
  (`?filter=penalty`, web va mobil). Ilgari «Jarimalar» tabi bor edi va u
  `getMyPenalties` orqali jarimani ESKI modeldan yig'ardi (kechish
  majburiyatlari + yozuvlar + eski yopish qatorlari): «Kutilayotgan
  ushlab qolish» (endi hamma narsa darhol ushlanadi), tizim yozuvlarini
  (`rewash_pay_back`, `incentive_revoked`) «Qo'lda yozilgan» deb sanash,
  bekor qilingan kechish jarimasini yig'indida qoldirish va 2 yillik
  oyna — ko'chirma bilan zid chiqardi. Endpoint va ekranlar olib
  tashlandi; bitta hisob — bitta qoida.
- **«Natijalarim» (`/my-work`)** — «Bajarilgan ishlar» (faqat maydon xodimi)
  | «Statistika» (`?view=stats`). Statistika PULSIZ:
  `WorkerDetailStats withPay={false}` pul bloklarini, xizmatlar
  jadvalidagi «Ish haqi» ustunini va kunlik haq grafiklarini yashiradi.
  Ofis xodimida (operator, menejer, kassir) faqat statistika.
- Eski manzillar YO'NALTIRILADI: `/my-pay` → `/my-account`,
  `/my-penalties` → `/my-account?filter=penalty`, `/my-stats` →
  `/my-work?view=stats`, `/my-reports` → `/my-account` (web va mobil).
  Bildirishnomalar yangi manzilga havola beradi (tarif o'zgarishi →
  `?tab=terms`, jarima → `?filter=penalty`). AI lug'atida eski manzillar
  YO'Q (`assistant-pages-sync.spec.ts` qaytib kelmasligini tekshiradi).


## Rahbar uchun XODIM KARTASI — bitta xodim = bitta sahifa (MUHIM)

`/users/:id` tablari xodimning o'z menyusini takrorlaydi: **Profil** |
**Hisob** (= «Hisobim»: `EmployeeAccountPanel`, pul amallari bilan) |
**Natijalar** (= «Natijalarim»: `WorkerResultsPanel` — «Statistika»
pulsiz + «Ish kunlari»). Ilgari bitta xodim uch sahifada edi (xodim
sahifasi, `/payroll/accounts/:id`, `/reports/workforce/:id`), tarif ikki
joyda, pul ikki joyda; eski manzillar tablarga yo'naltiriladi
(`?tab=account` / `?tab=results`, `?reimburse=`, `?from=&to=` saqlanadi).

- Tab ROLGA qarab (`canOpenWorkerCard`): rahbar — hammasi; kassir —
  Hisob + Natijalar; menejer — faqat Natijalar (tab paneli yashirin,
  backend `GET /users/:id` unga `monthlySalary` ni bermaydi). `/users`
  ro'yxati — faqat rahbar.
- `AccountStatementView` ning `tabParam` i kartada `accountTab` — `?tab=`
  kartaning o'z tablari uchun band.
- Tarif oynasi (`CompensationPlanDialog`) faqat rahbarga chiziladi: u
  yopiq holda ham sozlamalarni so'raydi va boshqa rolga 403 berardi.
- Xodim tahriri `monthlySalary` YUBORMAYDI — u `UpdateUserDto` da yo'q va
  server butun tahrirni 400 bilan rad etardi.
Guard: `frontend/src/modules/users/worker-card.spec.ts`.

## «Qayta yuvish» sahifasi (`/rewash`)

Rag'batning teskari tomoni va shuning uchun uning YONIDA (Moliya guruhi,
rahbar + kassir): qoida va oy natijasi bitta sahifada. Ilgari qoida
«Sozlamalar → Ish haqi tariflari» ichida, tariflar orasida turardi va
«bu oy kimdan qancha ushlandi» degan savolga hamma xodim bo'yicha javob
yo'q edi — har kartani birma-bir ochish kerak edi.

- **Sahifa oynasi — KALENDAR OYI** (`?month=YYYY-MM`) — bu HISOBOT oynasi.
  Jarima limiti esa oyga emas, ISHGA bog'liq (pastda «Limit — oxirgi N ta
  ish»). To'lov ritmiga ham bog'lanmaydi: ritm xodimga qarab har xil.
- **Summa hisob yozuvlarining O'ZIDAN** (`GET /payroll/rewash`,
  `RewashOverviewService` → sof `buildRewashOverview`): qaytarilgan ish
  yozuvi + unga bog'langan qat'iy jarima (`penalty_adjustment_id`) va
  qaytarilgan haq (`pay_reversal_adjustment_id`), `cancelled_at IS NULL`.
  Shuning uchun qator bosilganda ochiladigan «Hisob → Jarimalar» bilan
  raqam doim bir xil.
- **Bitta qaytarish = buyum + qaytarish payti** (bir nechta ish yozuvi
  bo'lishi mumkin). Bir gilam bir oyda ikki marta qaytsa — ikki qaytarish.
- **Limit ustuni** faqat «Limit + jarima» da: xodim oynasining HOZIRGI
  holati (oy oxiriga yoki hozirga), `windowReturnCounts` dan.
- **Qoida oynasi** (`RewashRuleDialog`) faqat qayta yuvish maydonlarini
  yuboradi — u ish TARIFI emas, «qachondan» so'ralmaydi. Tahrir faqat
  rahbar (`canManageRewashRule`). Mobil faqat o'qiydi.

Guardlar: `modules/payroll/rewash-overview.spec.ts` (backend),
`pages/rewash-page.spec.ts` (frontend + mobil).

**Odatiy qoida — «Limit + jarima», oxirgi 100 ta ishda 2 tasi bepul**
(`DEFAULT_REWASH_MODE`, `DEFAULT_REWASH_FREE_QUOTA`, `DEFAULT_REWASH_WINDOW`).
«Har biriga» bir marta adashgan xodimni ham jazolaydi; limit xatoni TAKRORIY
xatodan ajratadi. Jarima baribir o'chiq holda keladi. Usul faqat IKKITA:
«Har biriga» va «Limit + jarima». «Bir martalik» (`flat_if_any`) olib
tashlangan — u ham oylik sanoq edi; eski versiyalar `effectiveRewashMode`
bilan «Limit + jarima» kabi o'qiladi.

**Limit — OXIRGI N TA ISH, oy emas (MUHIM).** «Oyiga 3 tasi bepul» 600 ta
va 40 ta gilam yuvgan ikki xodimga bir xil limit berardi — ko'p ishlagan
odam jazolanardi (0,5% va 7,5% bir xil baholanardi). Endi: xodimning shu
paytgacha tugatilgan oxirgi N ta ish yozuvi (yuvish, qadoqlash, joyida
yuvish; `counted`/`returned`) ichida K tagacha qaytish bepul. N
(`window_size`, 1…1000) va K (`free_quota`) ni korxona sozlaydi, K < N
(server va oyna tekshiradi). «Ish» — ish YOZUVI, dona bo'yicha: jamoa bo'lib
yuvilgan gilam har ishtirokchida bitta ish, qayta yuvilgan gilam — yangi ish.
- **Qaror qaytish PAYTIDA va MUHRLANADI** (`order_item_work_logs.
  rewash_window_ordinal`). Oyna keyingi ish bilan siljiydi, shuning uchun
  keyin qayta hisoblab bo'lmaydi — `RATE_THRESHOLD` (foiz) aynan shu sababdan
  olib tashlangan edi. Sahifadagi «limit ichida» belgisi muhrdan o'qiladi;
  muhrsiz eski qaytarishlar uchun eski xronologik sanoq zaxira.
- **Sanoq qoida (versiya) kuchga kirgan paytdan** (`rewashCountFrom`): yangi
  qoida — yangi sanoq. Oyna SQL'i BITTA joyda (`rewash-window.ts` →
  `windowReturnCounts`): jarima ham, sahifa ham shuni chaqiradi.
- Oynani kattalashtirish — xodimga og'irroq (ko'proq qaytish to'planadi),
  kichraytirish — foydaliroq (`isRewashChangeFavourable`).
- Migratsiya `1792590000000-RewashWorkWindow`: limitli qoidasi YONIQ
  korxonada amaldagi qoida nusxasi HOZIRDAN yangi versiya bo'ladi — oylik
  davrdagi qaytishlar yangi oynada xodimga qarshi sanalmaydi; «Bir
  martalik» → limit (birinchi N−1 tasi bepul).

**Oyna ichida sanoq — QAYTARISH bo'yicha, buyum bo'yicha emas (MUHIM).**
Bitta qaytarish = buyum + qaytarish payti (soniyagacha). Bir gilam ikkinchi
marta qaytsa — ikkinchi xato. Ilgari `COUNT(DISTINCT order_item_id)` va
joriy BUYUM chiqarilardi: qayta qaytgan gilamning birinchi qaytishi sanoqdan
tushib, limitdan oshgan xodimga jarima yozilmasdi.

**Jarima faqat SHU qaytarishga (`latestReturn`).** Ilgari shu buyumning
hamma jarimasiz qaytgan yozuvi olinardi — limit ichida bepul o'tgan oldingi
qaytarish ham. Jarima unga orqaga qarab bo'linar, sana va sabab eski
qaytarishdan olinardi. Ikkala xato «Qayta yuvish» sahifasida ko'rinib qoldi.

**Sahifa nega jarima YO'Qligini aytadi** (`rewashChargeStatus`): limit
ichida / ulushi 0% / bekor qilingan / jarima o'chiq. «Limit ichida» faqat
xronologik tartibda haqiqatan limit ichida bo'lsa — aks holda izoh yo'q
(yolg'on sabab yozilmaydi). Qaytish ulushi ISH (yozuv) bo'yicha: qayta
yuvilgan gilam qaytadan ishlanadi, buyum bo'yicha sanalsa ulush 100% dan
oshardi.

**Qoida VERSIYALANADI — bir oy, bitta qoida (MUHIM).** `rewash_rule_versions`
(`RewashRuleService`, `PUT /payroll/rewash/rule`). Oy o'rtasidagi o'zgarish
ilgari ikki joyda chalkashlik berardi: «3 tasi bepul» ga o'tilgan kuni oy
boshidagi qaytarishlar limitni yeb qo'yardi (xodim birinchisidayoq jarima
olardi), o'tgan oylar esa joriy qoida bilan o'qilardi.
- Yoqilgan qoidaning o'zgarishi — KEYINGI OY boshidan (Toshkent 1-kun);
  bitta kutilayotgan o'zgarish, bekor qilsa bo'ladi (`DELETE …/pending`).
- O'chirish — darhol (xodim foydasiga); o'chiqdan yoqish — darhol, limit
  shu paytdan sanaladi (`rewashCountFrom`).
- Joriy qoida bo'yicha HALI BIRORTA QAYTISH bo'lmagan bo'lsa — darhol
  (`isLocked`): qoida hech kimga qo'llanmagan, chalkashadigan narsa yo'q.
  Yangi korxona birinchi kunlari sozlamani bemalol tuzatadi (5-oktabrda
  yoqib, 7-sida summani o'zgartirsa 1-noyabrni kutmaydi). Birinchi
  qaytishdan keyin qoida «qotadi». Holat javobida `locked` — oyna shuni aytadi.
- Sana — KALENDAR oyi, korxona ochilgan kun emas (5-oktabrda boshlagan
  korxonada ham keyingi o'zgarish 1-noyabrdan, 5-noyabrdan emas).
- Jarima va sahifa har qaytarishni O'SHA paytdagi versiya bilan o'qiydi
  (`ruleAt`). `payroll_settings.rewash_*` — faqat ko'zgu; `PUT
  /payroll/settings` ularni endi yozmaydi.
- Versiyalar jadvali alohida enum turida (`rewash_rule_versions_mode_enum`):
  `payroll_settings` bilan ulashilgan tur TypeORM `synchronize` da yiqilardi.
- Oyna saqlashdan OLDIN aytadi (`rewashEffectiveNote`, backend ko'zgusi).
Migratsiya `1792300000000-RewashRuleVersions` (hozirgi qoida «boshidan beri»
birinchi versiya bo'lib ko'chadi). Guard: `rewash-rule.spec.ts`.

Sahifa ikki bo'limli: «Natijalar» (oy kesimi) va «Qoida» (amaldagi qoida,
kutilayotgan o'zgarish «eski → yangi», «Qanday ishlaydi», tarix).

**Qoida o'zgarishi — xodim FOYDASIGA bo'lsa darhol** (`isRewashChangeFavourable`):
summa kamaydi va/yoki bepul limit oshdi (usul va ulushlar o'sha). Og'irroq
o'zgarish (summa oshdi, limit kamaydi, usul yoki ulush) — keyingi oydan. Bir
nechta narsa birga o'zgarib, bittasi og'irroq bo'lsa — hammasi keyingi oydan
(qoidaning yarmi bu oy, yarmi keyingi oy bo'lmasin). Sabab (`reason`)
oynada oldindan aytiladi.

**Xodim pul tomonini BILADI.**
- Qaytish paytida `rewash_charged` hodisasi yoziladi (o'sha tranzaksiyada,
  metadata'da har xodim: jarima, qaytarilgan haq, holat, oxirgi N ta ishda
  nechanchi qaytish, oyna, limit). Xabar navbatdan ketadi: «Qayta yuvish: hisobingizdan
  48 850 so'm ushlandi — #29 · Jarima · Ish haqi · Oxirgi 100 ta ishingizda 4-qaytish · Bepul
  limit». Limit ichida — «jarima yozilmadi»; jarima o'chiq/ulush 0% —
  «ish haqi qaytarildi». Mavzusi «Ish haqi», «qayta yuving» vazifa xabaridan
  ALOHIDA.
- Qoida o'zgarganda yoki kutilayotgan o'zgarish bekor qilinganda — sex
  xodimlariga (yuvuvchi, qadoqlovchi, joyida yuvuvchi, menejer) DARHOL xabar,
  keyingi oydan kuchga kiradigan bo'lsa ham (`notifyStaff`).
- Xodim kartasi (`MyRewashCard`, web va mobil) — bosh sahifada va «Hisobim»
  da: shu oy qaytishlar, ushlangan, limit katakchalari, amaldagi qoida,
  kelgusi o'zgarish, oxirgi qaytishlar. Manba `GET /payroll/rewash/me` —
  faqat o'z ushlanmasi.
Guardlar: `rewash-notify.spec.ts`, `components/payroll/my-rewash-card.spec.ts`.
Migratsiya `1792310000000-RewashChargedActivity`.

**Xodim ekranlari — bosh sahifa «hozir», batafsili «Natijalarim» da.**
Bosh sahifada (yuvuvchi, qadoqlovchi, joyida yuvuvchi, haydovchi) faqat ish
ko'rsatkichlari va bir qatorli «Bugun» kartasi (`MyTodayCard`): eng yaqin
rag'bat maqsadi va — faqat diqqat kerak bo'lsa — qayta yuvish holati. To'liq
rag'bat kartalari «Natijalarim → Rag'bat», qayta yuvish kartasi «Natijalarim →
Qayta yuvish», «Hisobim» da bitta qator (`MyRewashCard compact`). «Mening
statistikam» sex rollarida bosh sahifadan olindi — «Natijalarim → Statistika»
ni takrorlardi. Ilgari bosh sahifa telefonda bir necha ekranlik edi va
navbatdagi ish ko'milib ketardi. Guardlar: `my-rewash-card.spec.ts`,
`modules/incentives/progress.spec.ts`.
Ish navbatida (`/workshop/wash`, `/workshop/pack`, mobil `WorkshopLocationsScreen`)
ham to'liq rag'bat kartalari o'rniga ixcham LENTA (`IncentiveStrip`) — har reja
bitta qator: nomi, ingichka chiziq, qancha qolgani va summa. Navbat xodimning
asosiy ish joyi, to'liq kartalar uni ekrandan surib yuborardi. «Bugun» kartasi
bilan bir xil hisob — `goalSummary` (`modules/incentives/progress.ts`).

**Qayta yuvish sabablari — FAQAT yuvish sifati** (`REWASH_CATEGORIES`):
Dog' qolgan · Chang / qum chiqyapti · Hid qolgan · Shampun qoldig'i · Rang
yuqqan · Boshqa (izoh majburiy). Ilgari «Noto'g'ri o'lcham», «Qadoq» va
«Shikast» ham tanlanardi: buyum yuvish navbatiga qaytar, yuvuvchidan jarima
va ish haqi ushlanardi — uning aybi bo'lmagan xato uchun, toza gilam esa
qaytadan yuvilardi. «To'liq tozalanmagan» noaniq edi. Eski qiymatlar enumda
qoladi (`LEGACY_REWASH_CATEGORIES`) — tarix, hisobot va jarima qatorlari
ularni o'z nomi bilan o'qiydi, server esa yangi so'rovda ularni qabul qilmaydi
(`@IsIn(REWASH_CATEGORIES)`). Web va mobil tanlovi shu ro'yxatdan —
yorliqlar lug'atidan emas (unda eski nomlar bor). Tanlov oynasida har
sababning qisqa izohi va «o'lcham, qadoq, shikast — qayta yuvish emas»
eslatmasi. Guardlar: `modules/orders/rewash-categories.spec.ts` (backend
va frontend).

