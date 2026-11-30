# Payroll — monthly plans, advance, final settlement (legacy)

Applies to: `backend/src/modules/payroll/payroll.service.ts`, `frontend/src/modules/payroll/payment-kinds.ts`
Guard specs: `backend/src/modules/payroll/payment-record.spec.ts`, `frontend/src/modules/payroll/payment-kinds.spec.ts`
Last verified: 2026-11-30

> Legacy since 2026-11-30: the `monthly` salary plan no longer exists after migration `1792240000000-DailyRateForAll` (every plan is a daily rate); the code is kept only for old plans.
> The text below is moved VERBATIM in Uzbek from the old `payroll.md`; the incentive-method table at the end is superseded by `FLAT`-only calculation.
> Current rules: [docs/agents/payroll/README.md](../agents/payroll/README.md) (see [employment-wage.md](../agents/payroll/employment-wage.md) and [payout-payday.md](../agents/payroll/payout-payday.md)).

## Monthly plan: forecast on the account (legacy)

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

## Advance, «Oylik» for the past month, final settlement (legacy)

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

## Incentive calculation method table (superseded)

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
