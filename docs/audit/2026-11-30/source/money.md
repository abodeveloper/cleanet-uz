# Kassalar (pul joylari)

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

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
