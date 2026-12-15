# 10. Davomat va ish haqi

## Davomat asoslari

- Davomat sozlamasi: «Sozlamalar → Davomat» (`attendance_enabled`, default
  **o'chirilgan**). Yoqilganda xodim kuniga **ikki marta** yuz orqali belgi
  qo'yadi: kelganda va ketganda.
- Ikki usul: **o'z telefoni** (yuz + bosh burish tekshiruvi + joy) yoki
  **sexdagi qurilma/kiosk** (avtomatik liveness, joy so'ralmaydi). Korxona
  birini yoki ikkalasini yoqadi.
- Joy tekshiruvi: sex nuqtasiga yaqinlik. Mos kelmasa — **rad etiladi**
  (default «strict»); «review» rejimida rahbar/menejer qabul qiladi yoki rad
  etadi. Joy aniqligi past bo'lsa («±850 m») — «Joy aniq emas» deb ko'rsatiladi.

## Davomat ishini to'xtatmaydi (default)

- Belgilanmasdan ishlagan bo'lsa ham ishlash mumkin — faqat eslatma chiqadi.
- Ish boshlanganda «Kelganingiz hali belgilanmagan» dialogi chiqadi: «Ishga
  keldim» / «Keyinroq» (bir soat ichida so'ramaydi).
- «Belgilamasdan ishlagan» — rahbar «Bugun» bo'limida ko'radi va «Kelgan
  vaqtini kiritish» bilan qo'lda kiritadi.
- «Kelmasdan ish boshlab bo'lmaydi» — korxona **o'zi** yoqadi
  (`requireCheckIn`, default o'chirilgan). Yoqilsa faqat **ishni boshlash**
  to'xtaydi (9 kirish nuqtasi: yuvish, qadoqlash, joyida yuvish, olib
  kelish/yetkazishni olish); tugatish, tayinlash, to'lov — to'xtamaydi.
  Chiqish yo'li: rahbar kelgan vaqtini qo'lda kiritadi.

## Ish haqi bilan bog'liqlik

- `paysWorkDay` (default o'chirilgan): yoqilsa — belgilangan kun «ishlagan
  kun» hisoblanadi («faqat ishlagan kuni» to'lovida). Sex/joyida — faqat
  qo'shiladi; ofis rollari (operator, menejer, kassir) uchun davomat — yagona
  manba.
- Rag'bat/mukofot/jarima — «Ish haqi» bo'limida; jarima turlari sozlamadan.
- Muhrlash (davr yopish) — oylik yopilganda summa qotadi; ochilmaganlar joriy
  sozlama bo'yicha.
- To'lov kuni — «Maosh berish» sahifasi.

## Eslatmalar

- Yuz bilan **kirish** (face login) davomat sozlamasidan mustaqil; yuz ma'lumoti
  bitta (`user_face_profiles`).
- Mobil ilovada hali belgilash ekrani yo'q — xodim qurilmada yoki brauzerda
  belgilaydi.
- Kechikish/kelmaganlik jarimasi avtomatik yozilmaydi — rahbar qarori.