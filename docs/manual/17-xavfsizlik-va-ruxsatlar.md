# 17. Xavfsizlik va ruxsatlar

«Sozlamalar → Xavfsizlik» guruhi — kirish, qurilmalar va ma'lumot saqlash.

## Yuz bilan kirish (face login)

- «Yuz orqali kirish» sozlamasi (`faceLoginRequired`): yoqilsa — kirishda yuz
  skaneri talab qilinadi.
- Yuz ma'lumoti bitta (`user_face_profiles`); model bitta (`FaceAuthService`).
- Yuz bilan **kirish** davomat sozlamasidan mustaqil — ikkalasi alohida
  o'rnatiladi.
- Yuz xatosi 400 qaytaradi (401 emas) — client 401 da sessiyani yopadi, shuning
  uchun farq muhim.

## Qurilmalar va sessiyalar

- «Qurilmalar» tabi: aktiv sessiyalar, chiqish.
- Parol o'zgarishi — «Parol» tabi; parolni hech kim bilmaydi.

## Ma'lumot saqlash muddatlari

«Jurnallar va tarix muddati» — har bir jurnal uchun alohida sozlama:

| Sozlama | Nima |
|---|---|
| Buyurtma tarixi saqlash (kun) | `orderHistoryRetentionDays` |
| Davomat suratlari saqlash (kun) | `attendancePhotoRetentionDays` |
| Yozuvlar saqlash (kun) | `recordingRetentionDays` (qo'ng'iroq yozuvlari) |
| Nazorat saqlash (kun) | `auditRetentionDays` |

- «Cheklangan muddat» — muddati o'tgan yozuvlar o'chiriladi.
- Qo'ng'iroq yozuvlari — shaxsiy ma'lumot; saqlash muddati rahbar qarori.

## Ruxsatlar (sozlanadigan amallar)

- Har bir amal katalogda (`COMPANY_ACTION_CATALOG`): `@RequiresAction`,
  `role-access.ts`, bildirishnoma oluvchilar, AI bilimlar bazasi — to'rtta
  ulanish kerak.
- Menejer/operatorga ba'zi amallar berilishi mumkin (masalan: yorliqni qayta
  chop etish, buyurtmani tahrirlash, davrni yopish).
- Matn hech qachon rol nomlamaydi — faqat amal nomi.

## Eslatmalar

- Qarorlar serverda qabul qilinadi: frontend faqat ko'rsatadi/yashiradi.
- Tugma ko'rinmasa — ruxsat yo'q; sozlamalardan berish mumkin.