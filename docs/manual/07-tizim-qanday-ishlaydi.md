# 7. Tizim qanday ishlaydi

Bu bo'lim tugmalarni emas, tizimning ishlash mantiqini tushuntiradi:
buyurtma qanday tug'iladi, kim nima qiladi, pul qayerdan o'tadi.

## Butun oqim: murojaatdan pulgacha

1. **Murojaat** — mijoz bot orqali yoki qo'ng'iroq bilan murojaat qiladi.
   Operator «Murojaatlar»da ko'radi, qo'ng'iroq natijasini kiritadi.
2. **Buyurtma** — operator «Yangi buyurtma» orqali buyurtma ochadi:
   bajarish turi (sexda/joyida), tur, muddat, mijoz, manzil, buyumlar.
3. **Olib kelish** — haydovchi mijozdan buyumlarni oladi: «Qabul qildim»,
   «Mashinaga oldim» (shartnoma rasmi bilan). Yorliq bosiladi.
4. **Sexga qabul** — buyum sexga keladi, yorliq skanerlanadi («buyum qo'lda»
   isboti). Buyum «Sexga qabul qilindi» holatiga o'tadi.
5. **Yuvish** — yuvish liniyasi navbatida: «Yuvishni boshlash».
6. **Quritish / qadoqlash** — quritish joyi, qadoqlash javoni; tayyorlik
   tekshiruvi.
7. **Ombor** — tayyor buyum omborga qo'yiladi (`stored_at`, olish sanasi).
8. **Yetkazish** — haydovchi reysga chiqadi: «Yo'lga chiqish», «Yetib
   keldim», mijozga topshiradi. To'lov naqd yoki Click.
9. **Kunlik yopish** — kassir kunning naqdidini sanaydi, farq sababi bilan
   yopadi. Kunlar zanjir bo'lib ketma-ket yopiladi.

## Kim nima qiladi (rollar)

| Rol | Asosiy vazifa |
|---|---|
| Operator | Buyurtma ochish, «Murojaatlar», buyumlar |
| Kassir | Naqd, kunlik yopish, pul topshirish |
| Haydovchi | Reys, olib kelish/yetkazish, «Hozir»/«Reja» |
| Yuvuvchi / qadoqlovchi | Yuvish navbati, qadoqlash, ombor |
| Menejer | Kuzatish, vazifa taqsimlash (yoqilgan amallar) |
| Rahbar | Hisobotlar, sozlamalar, AI, ruxsatlar |

Har xodim faqat o'z roliga mos menyu bo'limlarini ko'radi. Tugma ko'rinmasa —
ruxsat yo'q (server qarori).

## Pul qayerdan o'tadi

- Mijoz to'lovi → kassa (naqd) yoki Click (onlayn).
- Haydovchi yig'gan pul → «To'lov qabul qilish»da qabul qilinmaguncha hech
  qaysi kassada emas («Xodimlar qo'lida»).
- Qabul qilingan pul → kassaga o'tadi; rahbar kassasi alohida.
- Kun oxirida → «Kunlik yopish»: sanalgan pul, farq, sabab.
- Kamomad/ortiqcha → rahbarga xabar; «Javobgarlikka yozish» — rahbar qarori.

## Eslatmalar va bildirishnomalar

- Har bir hodisa harakatlar jurnaliga yoziladi: kim, nima, qachon.
- Muddat yaqinlashgani, kechikish, yo'qotish, kamomad — tegishli xodimlarga
  xabar boradi (topic bo'yicha).
- Xabar sozlamalari: «Sozlamalar → Bildirishnomalar» (kim nimani oladi).

## Kundalik tartib

1. Ertalab: haydovchi «Ishni boshlash» → tizim vazifa bera boshlaydi.
2. Kunduzi: sex oqimi (qabul → yuvish → qadoqlash → ombor), haydovchi reyslari.
3. Kechqurun: kassir «Kunlik yopish», rahbar hisoblarni ko'radi.
4. Doim: «Tahlil» va AI yordamchi muammolarni ko'rsatadi.