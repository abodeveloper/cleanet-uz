> ESKIRGAN (2026-11-30 tekshiruvi): bu 2026-11-18 dagi reja. «1. Hozirgi holat» va «Kamchiliklar» bo'limlari kodga zid — javobsiz qo'ng'iroq endi murojaat ochadi, buyurtmada manba (`customer_source`), javob tezligi (`first_contact_at`) va reklama kuzatuvi (`marketing_campaigns`) bor. Joriy holat: `docs/agents/leads-inbox.md`. Tadqiqot manbalari (`reports/`, `research_notes/`) uchun saqlangan.

# Lead, marketing va AI sotuv agentlari — kontekst

Sana: 2026-11-18. Holat: **tavsiyalar egasi tomonidan qabul qilingan (2026-11-18), tez ishlar qilindi, 1-bosqich rejasi navbatda.**

### Qilingan (2026-11-18)
- Javobsiz Zadarma qo'ng'irog'i → murojaat (`MissedCallRequestsService`); sahifa «Botdan so'rovlar» → «Murojaatlar»; yangi natija «Buyurtma emas».
- Buyurtmaga ochilgan paytdagi mijoz manbasi yoziladi (`orders.customer_source`).
- 5-bo'limdagi tavsiyalar (mijoz faqat «Kelishildi» da, sabab majburiy + oldindan tanlovsiz, norasmiy konnektor yo'q, lead yadrosi bepul / AI va Instagram pullik) — QABUL QILINGAN.

Maqsad (rahbar so'zi bilan): Cleanet ERP ichida marketing, leadlar bilan ishlash va
Instagram, Telegram, Facebook (va WhatsApp) ga ulangan AI sotuv agentlari. Kod
yozishdan OLDIN ishlayotgan yaxshi tizimlarni o'rganib, foyda/zararini tahlil qilib,
keyin bitta yo'nalish tanlash.

Batafsil hujjatlar:
- To'liq hisobot: `reports/Lead va AI agentlar tadqiqoti.md`
- Xom tadqiqot qaydlari (manba havolalari bilan): `research_notes/Lead va AI agentlar tadqiqoti/`
  - `crm_lead_models.md` — HubSpot, Kommo, Bitrix24, Zoho, Pipedrive
  - `omnichannel_inbox.md` — Respond.io, Intercom, ManyChat, Wazzup, MDH konnektorlari
  - `ai_sales_agents.md` — Fin, Kommo AI, Breeze, hodisalar, narxlar
  - `channel_api_limits.md` — Meta (Instagram/Messenger), WhatsApp, Telegram qoidalari
  - `laundry_vertical.md` — CleanCloud, Cents, Housecall Pro, ServiceTitan
  - `uzbekistan_market.md` — kanallar, CRM amaliyoti, qonunlar

---

## 1. Hozirgi holat (kod tahlili)

Leadlar uch xil, bir-biriga ulanmagan yo'l bilan keladi:

| Oqim | Joy | Holati |
|---|---|---|
| Operator qo'ng'irog'i | `backend/src/modules/follow-ups` (`handleOperatorCall`, `customer_follow_ups` kind=sales, `customer_call_logs`) | Natija: buyurtma / keyinroq / rad. Yangi odam natijadan OLDIN `Customer` qilib yaratiladi — rad etgan ham mijozlar bazasiga tushadi |
| Botdan so'rovlar | `backend/src/modules/order-requests`, jadval `customer_order_requests` | Eng to'g'ri qurilgani: tuzilgan maydonlar, natijalar (kelishildi / javob bermadi / keyinroq / voz kechdi / soxta), urinishlar, «qo'ng'iroq qilyapti» belgisi, buyurtma ochilsa o'zi `converted` |
| Telefoniya (Zadarma) | `backend/src/modules/telephony` | Qo'ng'iroq raqam bo'yicha mijozga bog'lanadi; javobsiz kiruvchi `CallStatus.MISSED` bo'ladi, lekin HECH QANDAY vazifa yaratilmaydi |

Qo'shimcha: mijoz botidagi AI bilan gaplashib buyurtma bermagan odamning izi faqat
`customer_bot_ai_messages` jurnalida qoladi — lead emas.

Manba: faqat `customers.source` (`instagram` / `telegram` / `referral` / `manual`),
mijozga bir marta qo'yiladi. Buyurtmada manba YO'Q.

### Kamchiliklar
1. **Lead = Customer.** Qiziqqan/rad etgan odam mijozlar bazasini va «yangi mijozlar»
   hisobotini shishiradi.
2. **Uch navbat, uch xil lug'at.** `OperatorCallOutcome`, `FollowUpCallResult`,
   `OperatorDeclineReason` va bot so'rovining natija/sabab kodlari farq qiladi —
   bitta voronka hisoboti chiqmaydi.
3. **Javobsiz qo'ng'iroq ishga aylanmaydi** (kod izohida «eng qimmatli signal» deyilgan).
4. **Reklama samarasini o'lchab bo'lmaydi** — manba qo'lda, kampaniya/UTM yo'q,
   buyurtmaga yozilmaydi.
5. **Javob tezligi (speed-to-lead) va operator kesimidagi konversiya o'lchanmaydi.**

---

## 2. Tadqiqot xulosalari (qisqa)

### CRM lead modellari
- Ikki yondashuv: «lead → konvertatsiya» (Zoho, HubSpot Leads, Pipedrive) va
  «deal-first + kiruvchi bosqich» (Kommo, Bitrix24 Simple).
- HubSpot ekspertining o'zi: birinchi qo'ng'iroqdayoq mijoz aniq bo'lsa, alohida lead
  obyekti faqat murakkablashtiradi → gilam yuvishga **yengil model** mos.
- Javob tezligini to'liq o'lchab, SLA ogohlantirishi beradigan tizim topilmadi
  (HubSpot vaqtni operator biriktirilgandan sanaydi — kutish ko'rinmaydi).
- Manba: tizim qo'yadigan o'zgarmas `origin` + tahrirlanadigan `channel` alohida;
  xom reklama identifikatorlari (`ctwa_clid`, `referral.source_id`) saqlanadi.
- Majburiy rad sababi — xodimlar birinchi variantni bosib o'tib ketadi.
- Dublikat: raqam bo'yicha kelishda tekshirish, avtomatik birlashtirish faqat
  «kiruvchi» bosqichda (Kommo naqshi).

### Omnikanal inbox
- G'arb tizimlari (Respond.io, Intercom, ManyChat) — faqat rasmiy API; Telegram faqat
  bot orqali, Telegram Business/shaxsiy akkaunt yo'q.
- MDH tizimlari (Wazzup, Radist, i2crm, Umnico) — shaxsiy WhatsApp/Telegram'ni QR
  orqali, norasmiy → bloklanish xavfi (raqamlar faqat anekdot).
- Integratsiya uchun eng qulayi Wazzup: partner/child akkaunt, har mijozga token va
  webhook, iFrame chat.
- Instagram/Telegram kimligini telefon bilan avtomatik birlashtirib bo'lmaydi.

### AI sotuv agentlari
- Hammasi bilimlar bazasidan javob beradi; Kommo, Respond.io, HubSpot CRM'da amal
  ham bajaradi.
- Hodisalar: Air Canada (sud chatbot gapi uchun kompaniyani javobgar qildi),
  Chevrolet dileri ($1 mashina), DPD, Cursor (to'qilgan qoida), Klarna (sifat tushib,
  odam qaytarildi). **Saboq: narx, chegirma, va'da — koddan, modeldan emas**
  (Cleanet mijoz botida allaqachon shunday).
- Narx: Fin $0,99 / hal qilingan suhbat, HubSpot $0,50; Kommo kredit.
- Natija raqamlari faqat vendor (Fin: vendor 51–76%, mustaqil sinov 38%). Foyda
  ishontirishdan emas, tez javob va 24/7 qabuldan.
- Odamga topshirish: bitta xabar, bot jim, operator butun suhbatni ko'radi; ish
  vaqtidan tashqarida operator qachon javob berishini aytish kerak.

### Kanal qoidalari (2026)
- **Instagram/Messenger:** 24 soat oyna (reklamadan kelganda 7 kun). `HUMAN_AGENT`
  (7 kun) — faqat odam yozgan xabar, AI emas. Instagram'da shablon yo'q → oyna
  o'tgach AI qayta yoza olmaydi. Ko'p korxonaga xizmat uchun App Review (Advanced
  Access) + Business Verification. Bot ekani aytilishi tavsiya etiladi. Messenger
  ba'zi taglari 2026-04-27 dan ishlamaydi.
- **WhatsApp Cloud API:** 2025-07-01 dan har shablon pullik; **2026-10-01 dan** AI'ning
  oddiy javoblari raqamga oyiga 1 000 tagacha bepul. Umumiy maqsadli AI yordamchilar
  2026-01-15 dan taqiqlangan (biznesning o'z sotuv agentiga ruxsat — taxmin, Meta
  ochiq yozmagan). O'zbekiston tarifi tasdiqlanmagan (~$0,066 marketing, uchinchi tomon).
- **Telegram:** bot birinchi yoza olmaydi; Telegram Business — bot shaxsiy akkauntda
  javob beradi, faqat so'nggi 24 soatda yozganlarga; Premium kerakmi — manbalar zid.
  Xizmat to'lovi odatiy provayderlar, Stars shart emas.

### Gilam/kir yuvish sohasi
- 2025–26 da AI buyurtmani o'zi qabul qiladi (CleanCloud AI Voice, Cents Assist,
  ServiceTitan, Jobber, Housecall Pro CSR AI) — natijalar vendor.
- Javobsiz qo'ng'iroqqa darhol SMS (Housecall Pro) — bizda bot/AI javobi o'rnini bosadi.
- Retention: segment xabarlari, tayyor ketma-ketliklar, sharh so'rash, bonus, referral,
  promokod — raqamli natija e'lon qilinmagan.
- Reklama atributsiyasi: Housecall Pro — yakunlangan ish, kampaniyadan 30 kun ichida,
  oxirgi kampaniyaga; ROI xarajat kiritilmaguncha ko'rsatilmaydi.
- Telegram/Instagram'ni asosiy kanal qilgan soha dasturi yo'q — bo'sh joy.
- Cleanet'dagi «yo'qolgan mijoz — o'z ritmi + o'tgan yil mavsumi» qoidasi ularning
  qotirilgan muddatidan yaxshiroq.

### O'zbekiston bozori
- Telegram asosiy messenjer (70–88%), Instagram asosiy vitrina (reklama qamrovi 14,1M,
  +42%), Facebook 2,3M, WhatsApp asosiy deb 18%. TikTok rasman bloklangan.
- CRM: Bitrix24 va amoCRM yetakchi; odatiy usul — CRM + Telegram bot + Click/Payme.
- Qonun: 2026-11-01 dan reklama SMS/qo'ng'iroqlariga oldindan rozilik, 18:00–09:00
  taqiq (faqat mobil aloqa, Telegram emas).
- **Xavf:** 2026-03-27 o'zgarishidan keyin biometrik ma'lumot (yuz izi, davomat
  suratlari) O'zbekistondagi serverda saqlanishi shart. Server Contabo'da bo'lsa zid
  bo'lishi mumkin — **yurist bilan tekshirish kerak** (tasdiqlanmagan).

---

## 3. Yo'nalishlar

| | Mazmuni | Foyda | Zarar |
|---|---|---|---|
| A — o'zimiz quramiz | Murojaatlar ham, kanal ulanishlari ham Cleanet ichida | To'liq nazorat, ERP bilan bir ma'lumot | Ko'p ish, har kanal API'sini o'zimiz yuritamiz |
| B — tashqi tizim | Kommo / Wazzup kabi CRM yoki inbox ulanadi | Tez boshlash | Ikki tizim, ma'lumot ikkiga bo'linadi, qo'shimcha to'lov, ERP qoidalari (narx serverda) yo'qoladi |
| **C — gibrid (tavsiya)** | Murojaat yadrosi va asosiy kanallar Cleanet ichida, tashqi adapter faqat kerak joyda | Nazorat + moslashuvchanlik | Adapter interfeysini to'g'ri loyihalash kerak |

## 4. Tavsiya va bosqichlar (C)

1. **Yagona murojaat yadrosi** (asosi — `customer_order_requests`):
   kanal (qo'ng'iroq, javobsiz qo'ng'iroq, bot, AI suhbat, Instagram, qo'lda),
   o'zgarmas origin + tahrirlanadigan channel + xom atributsiya, bitta holat sikli
   (yangi → bog'lanilmoqda → kelishildi / keyinroq / yo'qotildi(sabab) / soxta),
   yagona sabab lug'ati, mas'ul, uch vaqt belgisi (kelgan, biriktirilgan, birinchi
   javob). Odam faqat «Kelishildi» da mijoz bo'ladi. Manba buyurtmaga yoziladi.
   Javobsiz Zadarma qo'ng'irog'idan murojaat + vazifa. Bitta voronka hisoboti.
   Taxminan 3–5 hafta (faqat web).
2. **Telegram ichida marketing:** bot havolasi belgisi (`t.me/bot?start=...`) bilan
   manba/referral, qaytmagan mijozlarga taklif (`lapsed_customers`), yaxshi bahodan
   keyin sharh so'rash; rozilik bilan, kechki-tungi soatlarda emas.
3. **Instagram Direct:** Meta Business Verification va App Review ni HOZIRDAN,
   1-bosqich bilan parallel boshlash. Taxminan 6–10 hafta + Meta tekshiruvi.
4. **Telegram Business** — talab chiqsa.
5. **WhatsApp Cloud API / tashqi adapter (Wazzup)** — talab bo'lsa (masalan, qo'shni
   davlatlarga chiqishda).

AI qoidasi barcha kanalda o'zgarmaydi: AI faqat gapiradi, narxni server hisoblaydi,
buyurtma tasdiqlash kartasi orqali.

## 5. Egasi hal qilishi kerak bo'lgan qarorlar

- Odam qachon mijoz bo'ladi; hozir mijozlar ro'yxatidagi rad etganlar bilan nima qilinadi.
- Rad etish sababi majburiymi.
- Operator jonli chati qayta ko'riladimi (2026-11-14 da «hozircha qilma» deyilgan, lekin
  Instagramda 24 soatdan keyin faqat odam yoza oladi).
- Meta ilovasi bitta, Cleanet nomidan ochiladimi; yuridik hujjatlar; Instagram Login
  yoki Facebook Login yo'li.
- Norasmiy (QR, shaxsiy akkaunt) konnektorlarga ruxsat beriladimi.
- Marketing xabarlari uchun rozilik qanday olinadi, qancha tez-tez yuboriladi.
- Kanallar va AI korxonalarga pullik bo'ladimi.
- Biometrik ma'lumot saqlanish joyini huquqiy tomondan kim tekshiradi.

## 6. Tasdiqlanmagan nuqtalar

- Telegram Business uchun Premium kerakmi (2024 e'lon ↔ hozirgi hujjat).
- Meta App Review muddati va talablari.
- Wazzup Instagram'ni qo'llaydimi; Wazzup/Kommo/Intercom/ManyChat/Respond.io aniq narxlari.
- Instagramda 24 soatdan keyin shablon yo'li yo'qligi — xulosa, Meta matni emas.
- Instagram Login yo'lida reklama atributsiyasi keladimi.
- O'zbekiston uchun rasmiy WhatsApp tarifi.
- Davlat reestriga kim ro'yxatdan o'tadi: Cleanet yoki har korxona.
- AI agentlar natijasi bo'yicha mustaqil (nazorat guruhli) tadqiqot topilmadi.
