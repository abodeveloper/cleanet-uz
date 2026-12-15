# 16. Bildirishnomalar va nazorat jurnali

«Sozlamalar → Bildirishnomalar» — kim qaysi hodisadan xabar olishini
boshqaradi. Har bir xodim o'z telefonida/brauzerida xabar oladi.

## Kanallar

| Kanal | Nima uchun |
|---|---|
| Ilovada | Tizim ichida (bellar, ro'yxatlar) |
| Telefonga bildirishnoma | Push (brauzer/telefon) |
| SMS | Faqat **mijozlarga** — xodimlarga SMS emas |
| Telegram | Xodimlarga Cleanet boti orqali; mijozlarga korxonaning o'z boti |

## Mavzular (topic)

Har bir hodisa guruhi — alohida sozlanadigan mavzu:

- **Xodimlar uchun**: yangi buyurtma, logistika diqqati, olib kelish, joyida
  yuvish, sexga qabul qilish, yuvish navbati, qadoqlash, buyurtma tayyor,
  yetkazish, to'lov va kassa, ombor, tayyor bo'lish muddati, qayta qo'ng'iroq,
  sifat nazorati, davomat, mashinalar, ish haqi, yo'qotish ishlari, chiqim
  tasdig'i, kassa va pul topshirish, buyum chiqarildi/yuqoldi.
- **Mijozlar uchun**: olib kelish xabari, tashrif xabari, yetkazish
  xabarlari, yakunlash va topshirish, buyurtma holati (bekor qilish, pul
  qaytarish), qarz muddati.

## Sozlash

- Har bir xodim o'z rollari uchun «Bildirishnomalarim»da qaysi mavzularni
  olishini tanlaydi (faqat kuzatuvchi rollarda — haydovchi/yuvuvchi faqat o'z
  vazifasini oladi).
- Mijozlarga SMS: «Kimga SMS ketadi» — «Faqat Telegramda bo'lmagan mijozga»
  (tejamli) yoki «Hamma mijozga».
- SMS'dagi nom: korxona nomi yoki qisqa nom (maksimal belgilar soni bilan).
- Kabinet — brauzerda kirish havolasi (QR/nusxalash): telefon raqami + SMS kod.

## Nazorat jurnali (audit)

- Har bir hodiza qayd etiladi: kim, nima, qachon (`order_activity_logs`,
  `domain_audit_logs`).
- Jurnal bo'limlari: foydalanuvchilar, buyurtmalar, sozlamalar, moliya,
  xavfsizlik.
- Kamomad/ortiqcha, kechish rad etilishi, «Belgilamasdan ishlagan» — hammasi
  jurnalda iz qoldiradi.

## Eslatmalar

- Bot ulanmagan bo'lsa — mijozga Telegram xabari bormaydi; SMS faqat mijozlarga.
- Xabar matni tilga mos: UI tili + tarjima kalitlari (4 til).