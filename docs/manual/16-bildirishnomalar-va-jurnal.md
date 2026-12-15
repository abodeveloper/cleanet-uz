# 16. Bildirishnomalar va nazorat jurnali

«Sozlamalar → Bildirishnomalar» — kim qaysi hodisadan xabar olishini
boshqaradi. Har bir xodim o'z telefonida/brauzerida xabar oladi.

## Qabul rejimi va darajalar

«Bildirishnomalarim»da har bir xodim xabarlarni qanday olishini tanlaydi:

- **Rejim**: «O'chiq», «Faqat ilovada», «Telefonga ham» (ilova + push + Telegram).
- **Daraja guruhlari**: «Muammolar», «Sex oqimi», «Oddiy jarayon» va boshqalar.

O'z vazifangiz va qaroringiz kerak bo'lgan xabarlar (tasdiqlash so'rovlari, sizga
topshirilgan pul, kassa farqi, xavfsizlik) bu sozlamaga bog'liq emas — doim keladi.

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

- Har bir hodisa qayd etiladi: kim, nima, qachon (`order_activity_logs`,
  `domain_audit_logs`).
- Jurnal bo'limlari: foydalanuvchilar, buyurtmalar, sozlamalar, moliya,
  xavfsizlik.
- Kamomad/ortiqcha, kechish rad etilishi, «Belgilamasdan ishlagan» — hammasi
  jurnalda iz qoldiradi.

## Eslatmalar

- Bot ulanmagan bo'lsa — mijozga Telegram xabari bormaydi; SMS faqat mijozlarga.
- Xabar matni tilga mos: UI tili + tarjima kalitlari (4 til).