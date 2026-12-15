# 2. Operator

Operator — buyurtma qabul qiluvchi va kuzatuvchi asosiy xodim.

## Buyurtmalarni ochish

«Buyurtmalar» sahifasida uchta filtr bor, biri ikkinchisi ichida ishlaydi:

1. **Bosqich**: «Jarayonda | Yopilgan | Hammasi». Default — «Jarayonda».
2. **Turi**: «Hammasi | Sexda | Joyida».
3. **E'tibor**: «Kechikkan | Bugun | Shoshilinch | Tezkor».

Ochiq ro'yxat ish tartibida keladi (muddat va navbat bo'yicha), sana bo'yicha emas.
Hisoblagichlar filtr ichida ko'rsatiladi: «Sexda (19)», «Kechikkan (3)» — har bir
son o'zidan yuqori filtrlar bilan hisoblanadi.

## Ish stansiyalari

Buyurtma oqimi alohida sahifalarda davom etadi:

| Sahifa | Vazifa |
|---|---|
| «Sexga qabul» | Mijozdan buyumlar qabuli, yorliq skani |
| «Tayyor buyurtmalar» | Tayyorlik tekshiruvi |
| «Sexdan berish» | Haydovchiga topshirish |
| «Ombor» | Saqlash joyi, olish sanasi |

## Yangi buyurtma

1. «Yangi buyurtma» tugmasini bosing.
2. Birinchi savol — **bajarish turi**: «Sexda» yoki «Joyida». Bu savol keyingi
   savollarni belgilaydi:
   - **Sexda**: tur (standart/tezkor), shoshilinchlik, muddat so'raladi.
   - **Joyida**: tur va shoshilinchlik SO'RALMAYDI — faqat tashrif vaqti
     («Tashrif vaqti») bilan.
3. Mijozni tanlang yoki qo'shing. Manzil kartochkasida: saqlangan manzillar,
   kirish/podyezd/qavat/xonadagi raqam/mo'ljal alohida maydonlarda, xaritada
   nuqta («Xaritada o'zgartirish»).
4. Buyumlar: har bir buyum kartochkasi — rasm, nomi, o'lchami/vazni, ishlar, narx.
   Kartochkani bosib ochiladigan oynada bitta ekranda barcha ma'lumot; saqlash
   darhol.
5. Qo'shimcha ishlar (yig'ib olish, solib berish) mijoz tomonidan tanlangan
   bo'lsa — avvaldan belgilangan; operator tahrirlashi mumkin. Narx buyumning
   `unit_price` ichida, alohida qator emas.

## Murojaatlar

«Murojaatlar» — mijozlarning arizalari kiradigan quti. Har bir murojaat bosqich
bo'ylab o'tadi: qiziqqan → mijoz → doimiy / yo'qotilgan. Qo'ng'iroq natijasini
kiritish unutilmasin.

## Foydali eslatmalar

- Buyurtma tarixi (jurnal) — har bir buyurtmada: kim nima qildi.
- «Kelmadi» / «topilmadi» holati — yakuniy buyum holatlari; yo'qotish ishi
  ochiladi.
- Aksiya/bonus: bonus buyurtma summasini kamaytiradi, naqddaga tegmaydi.
- Qo'shimcha ishlar (yig'ib olish, solib berish) narxi buyumning birligi ichida
  hisoblanadi — alohida pul qatori emas.