# Kassa modeli — kam qoida, har holatga javob

Holat: **AMALDA** (2026-10-06 kiritilgan; 2026-10-07 — 0-qoida qo'shildi:
pulni faqat kassir qabul qiladi). Jadval holatlari
`backend/src/modules/ledger/cash-scenarios.int.spec.ts` da haqiqiy Postgres'da
tekshiriladi. Qoidani o'zgartirsangiz — avval shu hujjatni, keyin testni.

Nega kerak: kassa qoidalari yamoq ustiga yamoq bo'lib o'sdi — «tasdiq» uch
xil ma'noda, tasdiqlanmagan chiqimning biri ayiriladi, biri yo'q, rahbar
qabul qilgan pul qutida turib «Rahbar kassasi»ga yoziladi. Hisob to'g'ri,
lekin odam tushunmaydi. Quyidagi qoidalar qolganlarining o'rnini bosadi.

---

## 0-qoida — PULNI FAQAT KASSIR QABUL QILADI

Kassani kim sanasa va kamomad kimga yozilsa, pulni ham o'sha qo'lga oladi.
Boshqa har kim (haydovchi, yuvuvchi, qadoqlovchi, RAHBAR) pulni YIG'ADI va
kassirga topshiradi; operator va menejer pulga umuman tegmaydi.

| Rol | Pul bilan |
|---|---|
| Kassir | Qabul qiladi: naqd, Click/karta chekini tekshirish, qarz to'lovi, haydovchidan pul, xodim qarzini naqd yopish. Pul qaytarish (refund) ham kassadan — kassir |
| Rahbar | Pul QABUL QILMAYDI va «Asosiy kassa»ga tegmaydi (chiqim yozsa — kassir «Pul berildi» deydi; oylikni kassadan bermaydi, faqat o'z kassasi/karta/bankdan). Hammasini KO'RADI; pulni kassirdan «Pul topshirish» orqali oladi. Qaror qiladi: kechish, ko'rib chiqish, kunni qayta ochish |
| Haydovchi, yuvuvchi, qadoqlovchi | Yig'adi → kassirga topshiradi |
| Operator, menejer | Pulga tegmaydi |

**Kassirsiz sex ishlay olmaydi** — pulni qabul qiladigan odam yo'q.
«Ishga tayyorlik» bunda TO'SIQ ko'rsatadi: kassir qo'shilmaguncha haydovchi
puli «topshirilishi kutilmoqda» da qoladi. Istisno ATAYLAB yo'q: istisno —
xato kiradigan joy.

Click va kartaga o'tkazma kassaga tushmaydi, lekin ularni tekshirish ham
«qabul qilish» — shuning uchun ham kassir.

## Besh qoida

**1. Kassa — joy. Pul qayerda tursa, o'sha yerga yoziladi.**
Kassir qabul qilgan naqd — u ishlaydigan kassaga (odatda «Asosiy kassa»,
qo'shimcha kassa mas'uli bo'lsa — o'sha). «Rahbar kassasi» — rahbar
cho'ntagidagi korxona puli; unga pul faqat kassir topshirganda o'tadi.

**2. Pulni kassadan BERGAN odam tasdiqlaydi — boshqa tasdiq yo'q.**
- Chiqimni o'sha kassani ushlab turgan odam yozsa — pul DARHOL chiqadi.
- Boshqa odam yozsa (operator; rahbar) — kassir «Pul berildi» deguncha pul
  kassadan chiqmagan hisoblanadi.
- Oylik: beruvchi yozadi, darhol chiqadi (tasdiq so'ralmaydi). Kassadan
  oylikni faqat kassir beradi; rahbar — o'z kassasi, karta yoki bankdan.
- Cho'ntagidan to'langan chiqim (kassaga tegmaydi, korxona xodimga qarzdor
  bo'ladi) — rahbar tasdiqlaydi, chunki bu QARZ qarori.

**3. Rahbar chiqimlarni KEYIN ko'rib chiqadi — kassa hisobiga ta'sir qilmaydi.**
«Ko'rib chiqilmagan» ro'yxati. Rozi bo'lmasa ikki yo'l:
- «Xato yozuv» — bekor qilinadi (kun ochiq bo'lsa pul hisobda kassaga
  qaytadi; yopilgan bo'lsa — 4-qoida orqali);
- «Asossiz sarf» — chiqim qoladi (pul haqiqatan ketgan), yozgan xodimga
  jarima yoziladi.

**4. Yopilgan kunning naqd raqami — SANOQ. Unga keyin naqd tegmaydi.**
O'tgan kun xatosi «Yopilgan kunni tuzatish» bilan yoziladi: unutilgan
chiqim yoki xodimga berilgan pul kamomadni izohlaydi, «Xato yozuv» deb
bekor qilingan chiqim — ortiqchani. Kassadagi pul o'zgarmaydi, foyda-zarar
to'g'ri bo'ladi. Yozilmay qolgan KIRIM (ortiqcha pul) uchun tuzatish yo'q —
uning sababi yopishdagi majburiy izohda (pul qayerdan kelganini kassa
bilmaydi va taxmin qilmaydi). Oddiy tahrir/o'chirish yopilgan kunga tegmaydi va shu amalga
yo'naltiradi. Kunlar zanjiri buzilmaydi, «faqat oxirgi kunni qayta ochish»
qoidasi esa endi kamdan-kam kerak bo'ladi.

**5. Kassirning hamma kutilayotgan ishi BITTA ro'yxatda** — «Kunlik yopish»
va «Kassalar» tepasida: haydovchi olib kelgan pul, kelgan o'tkazmalar,
«Pul berildi» kutayotgan chiqimlar. Kunni yopishni faqat «Pul berildi»
kutayotgani to'sadi (u kassa hisobini o'zgartiradi); qolganlari ogohlantirish.

**6. Bitta qutida bir nechta kassir — SMENA TOPSHIRISH (ixtiyoriy).**
Korxonalar turlicha ishlaydi va tizim ikkalasini ham SOZLAMASIZ ko'taradi:
- har kassirda o'z qutisi — qo'shimcha kassa (mas'uli bilan); har biri o'z
  kunini yopadi, kamomad aniq o'ziniki;
- bitta quti, kassirlar navbat bilan — kun o'rtasida «Smena topshirish»:
  KETAYOTGAN kassir pulni sanaydi, KELAYOTGAN kassir «Qabul qildim» deydi.
  Farq (kamomad/ortiqcha) shu payt daftarga yoziladi va TOPSHIRGAN kassirga
  tegishli — kechqurun kunni yopgan odamga emas. Sanoqdan keyin kassada
  harakat bo'lgan bo'lsa qabul qilinmaydi (qayta sanaladi): aks holda sanoq
  eskirgan pul bilan solishtirilardi. O'zi sanaganini o'zi qabul qilmaydi.
Smena topshirish MAJBURIY EMAS: ishlatilmasa hamma narsa avvalgidek, farq
kun yopishda chiqadi. Kun hisobida «Kim qancha» jadvali har kassir qabul
qilgan va bergan pulni ko'rsatadi (daftardagi aktyor bo'yicha).

---

## Holatlar jadvali

| # | Holat | Nima bo'ladi |
|---|---|---|
| 1 | Kassir mijozdan naqd oldi | Asosiy kassa |
| 2 | Mijoz rahbarga pul uzatdi | Rahbar qabul qilmaydi — mijozni kassirga yo'naltiradi (tizimda rahbar uchun qabul tugmasi yo'q) |
| 3 | Rahbar sex stolida avans oldi | Rahbar — YIG'UVCHI: avans «topshirilishi kutilmoqda», kassir qabul qiladi |
| 4 | Haydovchi pul olib keldi | Kassir «Qabul qildim» → Asosiy kassa. Kam bo'lsa — sabab majburiy, qoldiq haydovchida |
| 5 | Kassir kassadan chiqim berdi | Darhol chiqadi. Rahbar keyin ko'radi |
| 6 | Operator chiqim yozdi, pulni kassir berdi | Kassir «Pul berildi» → chiqadi; «Berilmadi» → sabab bilan rad |
| 7 | Rahbar Asosiy kassadan chiqim yozdi | 6 bilan bir xil |
| 8 | Rahbar o'z cho'ntagidan (Rahbar kassasi) to'ladi | Darhol |
| 9 | Kassirsiz sex | Ishlamaydi: «Ishga tayyorlik» — to'siq «Kassir yo'q». Kassir qo'shiladi (yoki xodimga kassir roli beriladi) |
| 10 | Kassir rahbarga pul topshirdi | Rahbar «Qabul qildim» — ikki tomonlama |
| 11 | Rahbar kassadan pul olmoqchi | Kassir topshiradi, rahbar qabul qiladi |
| 12 | Kun oxiri | Kutilayotganlar hal qilinadi → sanaladi → farq bo'lsa sabab majburiy, rahbarga xabar |
| 13 | Kecha yozish unutilgan 30 000 chiqim topildi | «Yopilgan kunni tuzatish»: kechagi 30 000 kamomad izohlanadi, kassa o'zgarmaydi |
| 14 | Yopilgan kundagi chiqim summasi xato (100 000 emas, 80 000) | Tuzatish orqali: farq qayta izohlanadi |
| 15 | Rahbar chiqimga rozi emas | «Xato yozuv» yoki «Asossiz sarf → jarima» (3-qoida) |
| 16 | Mijozga pul qaytarildi | Kassir qaytaradi; bugun kassadan chiqadi, eski kunga tegmaydi |
| 17 | Ikki kassir bitta qutida, YONMA-YON (smena topshirmasdan) | Bitta Asosiy kassa; kunni biri yopadi. Kamomad yopgan odamga qotirilmaydi: rahbar «Javobgarlikka yozish»da o'sha kuni ishlagan kassirlardan kimga va qancha yozishni tanlaydi, bo'lib yozsa ham bo'ladi |
| 18 | Mas'ul kassir ishdan ketdi | Kassa umumiy bo'ladi, pul qulflanmaydi |
| 19 | Kamomad uchun jarima yozilgan, keyin kamomad izohlandi | Tuzatish oynasi bog'langan jarimani ko'rsatadi va bekor qilishni taklif qiladi |
| 20 | Click / kartaga o'tkazma | Kassaga tushmaydi, o'z joyiga |
| 21 | Bir nechta rahbar | Har birida o'z Rahbar kassasi; 2-qoida har biriga |
| 22 | Ikki kassir navbat bilan, tushda almashadi | Ketayotgani sanab «Smena topshirish», kelayotgani «Qabul qildim»; farq ketayotganiga yoziladi (6-qoida) |
| 23 | Smena sanalgandan keyin kassaga to'lov tushdi | Qabul rad etiladi — qayta sanaladi |
| 24 | Rahbar: «bugun kim qancha oldi va berdi?» | «Kunlik yopish» → «Kim qancha» jadvali |

---

## Hozirgidan nima o'zgaradi

**Olib tashlanadi** (tushunish qiyin bo'lgan qismlar):
- «Tasdiqlanmagan chiqim kassadan ayiriladi» va undan kelib chiqqan
  istisnolar (`pendingCashOut`, tasdiqda yopilgan kunga yozish ruxsati).
- Chiqimni rahbar oldindan tasdiqlashi (korxona puli uchun) — o'rniga
  keyingi ko'rib chiqish. `EXPENSE_APPROVE` huquqi «ko'rib chiqish» bo'ladi.
- Alohida `awaiting_cash_ack` belgisi — u `pending` holatining o'zi bo'ladi.

**Qo'shiladi:**
- «Yopilgan kunni tuzatish» — alohida jadvalsiz: chiqim/oylik yozuvi
  yopishga bog'lanadi (`cash_close_id`), xato chiqim — `voided_close_id`.
  Daftar uni manbadan aynan qayta quradi; kun qayta ochilsa bog'lanish
  tozalanib, oddiy yozuvga qaytadi.
- Kassirning yagona «Kutilayotganlar» ro'yxati.

**Saqlanadi** (to'g'ri ishlaydi, testlangan): daftar, ikki tomonlama
o'tkazma, kunlar zanjiri, kamomad sababi va xabari, egasiz kassa qoidasi,
takroriy bosishdan himoya.

**Holat nomlari (ekranda):** «Kassadan berilishi kutilmoqda» (kassa puli,
beruvchi tasdiqlaydi) va «Rahbar tasdig'i kutilmoqda» (cho'ntak puli, qarz).
Bitta «Tasdiqlanmagan» so'zi endi ishlatilmaydi.

---

## O'tish (mavjud korxonalar)

- Eski yozuvlar o'zgarmaydi — yangi qoida faqat yangi harakatlarga.
- Rahbar ilgari o'zi qabul qilgan pul «Rahbar kassasi»da turibdi, lekin
  jismonan qutida bo'lishi mumkin. Rahbarga «Kassalar»da BIR MARTALIK savol
  chiqadi: «Rahbar kassasida N so'm bor — bu pul sexdagi qutidami?»
  (`MoneyPlacesService.ownerMoveHint`, `POST /money/places/:id/move-hint`).
  N — rahbar kassasiga to'g'ridan-to'g'ri TO'LOVDAN tushgan naqd (kassir
  topshirgani kirmaydi), hozirgi bo'sh puldan oshmaydi. «Ha, qutida» —
  Asosiy kassaga TOPSHIRILADI va kassir sanab «Qabul qildim» degach o'tadi
  (0-qoida: rahbarning so'zi bilan o'zi o'tib ketmaydi); «Yo'q, pul menda»
  — hech narsa ko'chmaydi. Javob `money_places.move_hint_resolved_at` ga
  yoziladi, savol qayta chiqmaydi.
- Hozir rahbar tasdig'ini kutayotgan korxona puli chiqimlari «Kassadan
  berilishi kutilmoqda» bo'lib qoladi — kassir hal qiladi.

---

## Ish tartibi (tasdiqdan keyin)

1. Backend: 1-qoida (pul joyi) + «Pul o'zimda qoldi».
2. Backend: 2–3-qoida (chiqim holatlari, ko'rib chiqish), eski
   ayirish mantiqini olib tashlash.
3. Backend: 4-qoida (tuzatish yozuvi + daftar + qayta qurish).
4. Web + mobil: holat nomlari, «Kutilayotganlar», tuzatish oynasi.
5. Jadvaldagi 21 holat — integratsiya testi (haqiqiy Postgres), keyin
   ekranlar suratga olinib tekshiriladi.
6. `docs/agents/money.md`, AI bilim bazasi va «Qanday ishlaydi?» yo'riqnomasi yangilanadi.

---

## 2026-10-07: «Pul o'zimda qoldi» belgisi OLIB TASHLANDI

U rahbarning qabul qilishi uchun kerak edi: «pul qutigami yoki
cho'ntagimgami?» Rahbar pul qabul qilmagach, savolning o'zi yo'qoldi.
Oynada «Kassaga: 135 000» yonida «Pul o'zimda qoldi» belgisi turishi
foydalanuvchini aniq chalkashtirgan edi.
