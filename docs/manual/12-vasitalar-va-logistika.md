# 12. Vasitalar va logistika nazorati

«Vasitalar» bo'limi — korxona mashinalari: GPS tracker, haydovchi tarixi,
hududlar, qoidalar va oylik hisobot.

## Mashina

- Mashina — korxona mulki; GPS tracker **ixtiyoriy** (Traccar orqali).
  Trackersiz mashina ham ro'yxatda bor, lekin joyi kelmaydi.
- Har bir mashinada: nomi, davlat raqami, joy nomlanishi, haydovchilar tarixi.
- Mashina sahifasi: xarita, traektoriya (replay), hodisalar arxivi.

## Haydovchi biriktirish

- Haydovchi mashinani **o'zi oladi** (yonida turib) yoki **so'rov** yuboradi;
  rahbar almashtira oladi.
- «Mashina olish» sozlamasi: radius (m), so'rov kutish vaqti (daqiqa) —
  «Sozlamalar → Logistika».
- «Kechqurun saqlash» (`keeps_overnight`) — mashina kechqurun sexda turadi.
- «Ishdan ketdim» — mashina topshiruvi yopiladi.

## Qoidalar va hududlar

- **Tezlik chegarasi**: mashina chekkadan tez yursa — xabar (haydovchiga ham).
- **Ish vaqtidan tashqari harakat**: shu vaqtdan tashqari yursa — kuniga bir
  marta xabar.
- **Kechqurun bazaga qaytmadi**: «Baza» hududidan tashqarida qolgan mashinalar
  — bitta ro'yxat (kuniga bir marta).
- **Hududlar**: mashina hududga kirsa/chiqsa kun xronologiyasiga yoziladi.
  «Baza» — kechqurun turishi kerak bo'lgan joy; «Sex» hududi avtomatik
  paydo bo'ladi (sex nuqtasi «Sozlamalar → Korxona»da).
- Doim keladigan xabarlar: tracker quvvatdan uzilsa, bir soat signal bo'lmasa,
  yo'ldagi haydovchi mashinasiz qolsa — sozlamasiz, «Mashinalarni boshqarish»
  huquqi borlarga.

## Hisobot

- Oylik hisobot: masofa, ish vaqti, tezlik buzilishlari, bazaga qaytmaslik.
- «Yo'qotishlar» bilan bog'liq: mashinadagi buyum yo'qotilishi — alohida
  yo'qotish ishi.

## Eslatmalar

- Serverda tracker qabul qilish yoqilmagan bo'lsa — mashina qo'shiladi, lekin
  joyi kelmaydi («Serverda tracker qabul qilish hali yoqilmagan»).
- Joy manbasi bitta: tracker yoki telefon — ikkita manba aralashtirilmaydi.