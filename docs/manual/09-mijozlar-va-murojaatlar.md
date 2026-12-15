# 9. Mijozlar bilan ishlash

«Mijozlar bilan ishlash» guruhidagi bo'limlar: «Murojaatlar», «Mijozlar»,
«Qarzdorlar», «Qo'ng'iroqlar». Bu bo'lim operator va menejer uchun.

## Murojaatlar (lead inbox)

«Murojaatlar» — bitta sahifada barcha murojaatlar: bot, qo'ng'iroq, Instagram,
SMS. Har bir murojaat — bitta odamning bitta kanaldagi qiziqishi.

### Qo'ng'iroq natijalari

Har bir qo'ng'iroqdan keyin natija kiritiladi:

- «Kelishildi» — buyurtmaga aylantirildi
- «Javob bermadi» — qayta urinish kerak
- «Keyinroq» — vaqt belgilanadi
- «Voz kechdi» — vaqt o'tadi
- «Soxta» — spam
- «Boshqa masala» — sabab yoziladi

Javobsiz qolgan qo'ng'iroqlar ham ro'yxatda ko'rinadi («Qo'ng'iroq keldi»).

### Bosqichlar

Mijoz bosqichi avtomatik hisoblanadi: **Qiziqqan → Mijoz → Doimiy / Yo'qotilgan**.
Bosqich «yangi mijozlar» hisobiga ta'sir qiladi. Ismi yo'q odam — kartochkasiz;
nusxa kartochkalar birlashtiriladi (merge).

### Tayinlash

Murojaat xodimga tayinlanadi yoki avtomatik taqsimlanadi (`leadAutoAssign`).
Kimsga tayinlansa — o'sha xodimga bildirishnoma boradi. Inson javob bergandan
keyin AI jim bo'ladi.

## Mijozlar va Qarzdorlar

- «Mijozlar» — profil: buyurtmalar tarixi, qarz, manzillar, yaqinlar.
- «Qarzdorlar» — qarz miqdori bo'yicha ro'yxat; to'lov qabul qilish orqali
  qoplansin.

## Natijalar va reklama

- «Natijalar» — lead voronkasi, kanal vs manba, yutuq/yo'qotish foizlari.
- «Reklama» — reklama kampaniyalari; har bir e'lon kanaliga bog'lanadi.
- AI topilmalari: «Tahlil» sahifasida mijozlar bo'yicha tavsiyalar.

## Eslatmalar

- Mijoz boti ulanmagan bo'lsa — e'lonlar faqat Kabinetda chiqadi; bot
  «Sozlamalar → Mijoz boti»da ulang.
- Instagram ulanmagan korxonada Direct arizalari kelmaydi.