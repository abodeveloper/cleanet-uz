# 5. Sex xodimlari

Sex oqimi: buyum mijozdan chiqadi → yorliq bosiladi → sexga qabul qilinadi →
yuviladi → qadoqlanadi → omborga qo'yiladi → mijozga topshiriladi. Har bir bosqich
o'z navbatida («gate») tekshiriladi.

## Yorliqlar (QR)

- Ekranda har doim «buyum» deyiladi — «gilam» emas (ko'rpa, parda ham yorliq oladi).
- Yorliq **bir marta va hammasi birden** bosiladi. Chop etishdan keyin tizim
  «Yorliqlar chiqdimi?» deb so'raydi; «Qayta chop etish» hammasini yangi kodlar
  bilan qayta bosadi.
- Qayta chop etish — bitta buyum uchun va **yangi kod** bilan (eski kod o'ladi):
  buyum qatoridagi «⋯» → «Yorliqni qayta chop etish». Ikkita bir xil kodli
  yorliq bo'lmasligi uchun.
- «Kodsiz davom etish» yo'li yo'q: QR shikastlangan bo'lsa, yorliqdagi kod qo'lda
  kiritiladi («Tasdiqlash» tugmasi bilan).
- Noto'g'ri kodlar soni cheklangan (sozlamadan; default 10 / 10 daqiqa).
- Printer ishlamasa — «Printer ishlamadi» deb belgilanadi: «Buyumni marker bilan
  belgilang. Yorliq sexga qabulda chop etiladi». Ish mijoz oldida to'xtamaydi,
  lekin yorliqsiz buyum sexga qabuldan o'tmaydi.
- Buyum ma'lumoti (nomi, o'lchami, vazni) o'zgarsa — «Yorliq eskirgan» ko'rinadi
  va «Yangi yorliq» so'raladi; «Mashinaga oldim» uni kutadi.

## Sexga qabul

- Haydovchi «Sexga topshirish» amali — buyumlar sexga o'tadi; holat
  «Sexga qabul qilindi» deb qayd etiladi.
- Qabulda yorliq skanerlanadi (yoki kod kiritiladi) — bu «buyum qo'lda» degan
  isbot. Skanersiz yuvish «yuvildi» bo'lib qolmasligi uchun «Kodsiz davom etish»
  yo'q.
- Buyum tahriri (nomi, o'lchami, vazni) yorliqni saqlaydi; faqat qo'shilgan
  buyumlar yangi raqam oladi.
- «Sexga kelmadi» — buyum kelmagani haqida qayd: haydovchiga xabar boradi.
  Skanerlangan buyum «Kelmadi» belgilanmaydi (server rad etadi).

## Yuvish va qadoqlash

- Yuvish navbati yuvish liniyasi bo'yicha ko'rinadi (masalan «Rotor», «Nozik
  buyumlar») — xodim faqat o'z liniyasi navbatini ko'radi.
- «Yuvishni boshlash» tugmasi navbatdagi buyumda; qayta yuvish uchun
  «Qayta yuvishni boshlash».
- Joyida yuvish uchun «Joyida yuvishni boshlash» — tashrif vaqtigacha.
- Quritish joyi, qadoqlash javoni, ombor joylari — alohida stansiyalar; har biri
  o'z tanlash oynasiga ega.
- Qayta yuvish (rewash) — alohida amal; ish haqi hisobida ham alohida.

## Ombor va topshirish

- Buyum «Omborda» holatiga o'tganda saqlash joyi (`stored_at`) va olish sanasi
  ko'rsatiladi.
- Mijozga topshirishda buyum izi (trace) saqlanadi: qayerda, kim, qachon.
- «Kelmadi» / «topilmadi» — yakuniy holat; skanerlangan buyum «Kelmadi»
  belgilanmaydi (server rad etadi).