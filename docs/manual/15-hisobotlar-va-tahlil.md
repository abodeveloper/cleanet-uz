# 15. Hisobotlar va tahlil

«Hisobotlar» va «Tahlil» bo'limlari — rahbar/menejer uchun raqamlar va
tavsiyalar.

## Hisobotlar

- **Kirim/Chiqim**: naqd va onlayn to'lovlar, xarajatlar, kechishlar.
- **Buyurtmalar statistikasi**: soni, summasi, bajarilish vaqti, yo'qotishlar.
- **Xodimlar ishi**: davomat, ish haqi (rag'bat/jarima bilan), «Natijalarim».
- **Kunlik yopish tarixi**: «Yopilgan kunlar» ro'yxati — sana, kassa, kim yopdi,
  bo'lishi kerak, sanalgan, farq, sabab.
- Kamomad/ortiqcha foydadan ayriladi (`CASH_OVER_SHORT`).

## Tahlil (Insights)

- «Tahlil» sahifasi — biznesdagi muammolar va topilmalar (AI tahlili).
- Topilmalar (findings) har xil turda: muddat buzilishi, kamomad, yo'qotish,
  mijoz yo'qotish.
- Har bir topilma «Bajarildi / Qoldi» holatiga ega.

## AI yordamchi

- Savollar bilan ishlaydi: buyurtmalar, pul, davomat, reyslar, murojaatlar.
- Xato matnlari UI tiliga mos tarjima qilingan (backend `code` + frontend
  `aiErrors.<code>` kalitlari).
- Sarf ichki taxmin: STT — audio davomiyligi (ms), TTS — belgi soni; admin
  «birlik narxi»ni kiritadi. Real provayder fakturasi olinmaydi.
- Ovoz tanlash: «Sozlamalar → AI yordamchi» tabidagi «Javob ovozi» kartasida
  (`ttsReady: true` bo'lsa ko'rinadi).

## Eslatmalar

- Hisobotlar korxona darajasida (`company_id` token'dan).
- Yopilgan kunlar zanjiri: faqat oxirgi yopilgan kun qayta ochiladi.
- AI javoblari har doim o'zbekcha (provayder matni foydalanuvchiga
  ko'rsatilmaydi) — status kodidan sabab aytiladi.