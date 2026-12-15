# 14. Bonus, aksiyalar va SMS

«Bonus» va «SMS» bo'limlari — mijozga chegirma, qaytish va ommaviy xabarlar.

## Bonus dasturi

- Mijozda **bonus balansi** (so'mda) bor: «Bonusingiz».
- Bonus buyurtmaga **o'zi qo'llanadi** — summaning foizigacha (sozlamadagi
  chegaragacha): «Bonus buyurtmaga o'zi qo'llanadi — summaning N% igacha».
- Keshbek: «Har buyurtmadan N% qaytadi» — buyurtma summasidan qaytariladi.
- Bonus kartochkasi QR ko'rinishida beriladi («Bonus kartangiz»).
- Tug'ilgan kun sovg'alari, «yaqin»lar uchun bonus — alohida imkoniyatlar.
- Bonus buyurtma summasini kamaytiradi, **naqddaga tegmaydi** — kassa
  hisobiga aralashmaydi.
- Dastur o'chirilgan bo'lsa — «Hozircha bonus dasturi yo'q».

## Aksiyalar (promo)

- Promo kod, kanal bonusi, chegirma turlari.
- Hisoblash: `computeOrderTotals` — qo'lda narx vs promo; staff foizi promo
  dan **oldin** hisoblanadi (`orderPayBase`).
- Chegaralar va buyurtmani bo'lish (split) — sozlamadan.

## SMS

- «SMS → Hisob» — SMS puli/balansi (obuna alohida).
- «SMS → Xabarnomalar» — promo SMS jo'natmalar («Jo'natmalar», «Yangi SMS
  jo'natma»).
- «SMS → Avtomatik xabarlar» — mijoz xabarlari (Telegram + SMS bitta joyda).
- Mijoz roziligi: «Aksiyalar haqida xabarnoma olish» — rozilik/rozilikni
  olib tashlash Kabinetda («Aksiya SMS'iga rozi deb yozildi»).
- SMS tarifi: korxona «at_cost» rejimida — SMS xaridi tannarx bo'yicha.

## Eslatmalar

- Bonus naqddaga tegmaydi — kassa daftariga aralashuvchi amal yo'q.
- Promo kodning amal muddati va bir marttalikligi tekshiriladi.
- SMS jo'natma yuborilmasdan oldin balans tekshiriladi.