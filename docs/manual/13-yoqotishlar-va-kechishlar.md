# 13. Yo'qotishlar va kechishlar

«Yo'qotishlar» bo'limi — buyum yo'qolishi va qarzdorlik kechishlari.

## Yo'qotish ishi (loss case)

- Buyum yakuniy holatga o'tganda — «Kelmadi» yoki «topilmadi» — yo'qotish ishi
  ochiladi (`/losses`).
- «Kelmadi» / «topilmadi» — terminal holatlar: skanerlangan buyum «Kelmadi»
  belgilanmaydi (server rad etadi).
- Yo'qotish ishida: sabab, aybdor, jarima/kechish qarori. Rahbar hal qiladi.
- Qayta yuvish jarimi — korxona sozlamasi bo'yicha; ish haqining qaytarilishi —
  alohida qatorda.

## Kechishlar (waiver)

Qarz yoki qoldiq mijozdan undirib bo'lmasa — kechish so'rovi:

- Turlar: «Ixtiyoriy kechish», «Izohsiz limit ichidagi kichik kechish»,
  «Mijozdan undirib bo'lmadi yoki topilmadi».
- Har kechishda izoh majburiy («Kechish izohini kiriting»).
- Summa sozlamadagi chegaradan oshmasligi kerak («Kechish summasi {{max}} dan
  oshmasligi kerak») — chegara «Sozlamalar → Ish qoidalari»da
  (`waiverMaxAmount`, izohsiz chegara `waiverCommentThreshold`).
- Kechish so'rovi rad etilsa — «Kechish jarimasi» yoziladi va darhol hisobdan
  ayriladi.

## Eslatmalar

- Kechish — server qarori: limit va izoh tekshiruvi serverda.
- Yo'qotish ishi yopilmasa — «Ochiq shikoyat yo'q» kabi holatlar hisobda qoladi.
- Kamomad/ortiqcha kunlik yopishda rahbarga xabar boradi; «Javobgarlikka
  yozish» — rahbar qarori.