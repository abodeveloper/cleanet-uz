# Eskiz SMS — shartnoma qoidalari

Manba: Eskiz (BEST INTERNET SOLUTION XK) bilan SAFURA 64 MCHJ (Cleanet)
shartnomasi №3096-2026, 24.11.2026 (12 oy, o'zi uzayadi; bekor qilish —
30 kun oldin yozma). SMS yuboradigan kodga tegishdan oldin O'QING: qoidaning
buzilishi jarima va xizmatni uzish bilan tugaydi.

## Nimani yuborish MUMKIN

| Qoida | Band | Kodda |
|---|---|---|
| Faqat xizmat (ma'lumot-xabarnoma) SMS: tasdiqlash kodi, buyurtma holati, to'lov/qarz eslatmasi | 4.1.5, 3.1 | `sms/customer-sms.ts` dagi shablonlar (buyurtma holati, vaqt, to'lov, qarz, bekor qilish, Kabinetga kirish kodi `login_code`, oila kodi `family_code`) + `passwordResetSmsText` |
| Matn bizning xizmatimizga tegishli bo'lsin | 2.5 | Faqat buyurtma/qarz/kirish haqida |
| Telefon to'g'ri formatda | 2.2 | `toEskizMobilePhone` (998XXXXXXXXX) |

## Nimani yuborish TAQIQLANGAN

| Taqiq | Band | Oqibat |
|---|---|---|
| **Reklama**: aksiya, chegirma, yangilik, «qaytib keling», ommaviy tarqatma | 2.2, 4.1.5, 4.1.9 | 30 BHM jarima (5.5), uzish (4.5.2) |
| Rozilik olinmagan odamga SMS, SPAM | 2.2, 4.1.2, 4.1.8 | 30 BHM jarima |
| Voz kechgan odamga SMS davom etishi | 2.6, 4.1.3 | Shikoyat va zararni biz qoplaymiz |
| Boshqa xalqaro xizmatlarning kodlarini (Telegram, Google, Facebook, Instagram, WhatsApp, taksi, to'lov tizimlari, o'yinlar…) bizning shlyuz orqali o'tkazish | 4.1.6 | Har SMS uchun 100 000 so'm jarima, ogohlantirishsiz bloklash (4.1.7) |
| Qonunga zid, haqoratli, siyosiy, diniy adovat, erotik va h.k. matn | 2.4 | Uzish, zarar |

Shuning uchun:
- **Marketing / reklama kanaliga SMS QO'SHILMAYDI** (Reklama, qaytarish ro'yxati,
  «Mijozlarga yozish» kabi joylarga). Ular Telegram/Instagram'da qoladi.
- **Ommaviy SMS (bir tugma bilan ko'p odamga) YO'Q.** SMS faqat aniq hodisadan
  (shu mijozning shu buyurtmasi) chiqadi.
- **Erkin matnli SMS yo'q** — faqat `sms/customer-sms.ts` shablonlari (Eskiz
  moderatsiyasi ham shuni talab qiladi). Yangi shablon — faqat xizmat mazmunida.
- Matnda «chegirma», «aksiya», «%», «bonus», «sovg'a», «skidka» bo'lmasin
  (guard: `sms/customer-sms.spec.ts`).

## Rozilik va voz kechish

- **Rozilik** (2.2, 4.1.8): abonent avval bizning tizimda ro'yxatda bo'lishi
  shart. Mijozga SMS faqat korxonada mijoz kartasi bor (raqamni o'zi bergan,
  buyurtma bergan) odamga ketadi — begona raqamga emas. Xodim OTP — faqat
  tizimdagi faol xodim raqamiga. Yagona istisno — Kabinetga brauzerdan
  kirish/ro'yxatdan o'tish kodi (2026-11-26): kodni raqam egasining O'ZI
  saytda so'raydi (rozilik — so'rovning o'zi), boshqa SMS bu raqamga kod
  to'g'ri kiritilib karta ochilgandan keyingina ketadi. Raqam va korxona
  kunlik chegaralari (5 / 50) va IP cheklovi suiiste'molni ushlaydi.
- **Voz kechish** (2.6, 4.1.3, 4.2.5): mijoz «SMS yubormang» desa yoki Eskiz
  shunday xat yuborsa — mijoz kartasida «SMS yubormaslik»
  (`customers.sms_opt_out`) belgilanadi va `CustomerSmsService.claim` unga
  hech qachon SMS chiqarmaydi (iz `opted_out`). Belgi faqat qo'lda olinadi.

## Pul

- Oldindan to'lov 100%, har to'ldirish kamida 300 000 so'm (3.2). Balans
  tugasa SMS ketmaydi — iz `failed`, Telegram davom etadi.
- Xizmat SMS narxi (QQSsiz): 95 so'm (asosiy), Perfectum 110, Uzmobile 145,
  Ucell va Beeline 160, Mobiuz 170. Reklama turi ancha qimmat (340–370) —
  yana bir sabab reklama yubormaslik.
- Hisob HAMMA yuborilgan SMS bo'yicha (yetkazilmagani ham, 2.10) — shuning
  uchun takror yuborilmaslik (`dedupe_key`) va oylik chegara muhim.
- Hisob-faktura elektron (Didox), 10 kunda imzolanadi, 15 kunda to'lanadi (3.5–3.7).

## Boshqa

- Eskiz kontentni ko'rishi mumkin (2.8); tasdiqlangan shablonga mos bo'lmagan
  SMS rad etiladi.
- Eskiz narx/limitni 5 kun ogohlantirib o'zgartira oladi (4.5.3).
- Ochiq savol: Cleanet hisobidan boshqa korxonalar (gilam yuvish sexlari)
  nomidan SMS — 2.5 («kontent buyurtmachi xizmatiga mos») bo'yicha Eskiz bilan
  aniqlashtirish kerak (har shablon boshida korxona nomi o'zgaradi).

## Eskiz moderatsiya yo'riqnomasi (shablon qanday yuboriladi)

- Matn moderatsiyaga ASL ko'rinishida — abonentga qanday borsa shunday
  («EcoWash Navoiy: #12434 …»). Maska (`{raqam}`, `#NAME#`, `[order_id]`)
  bilan yuborilgan matn rad etiladi; o'zgaruvchi joylarni moderator o'zi
  belgilaydi. Moderatsiya 1 soatdan 1 ish kunigacha.
- Tasdiqlash kodli har SMS'da resurs nomi (loyiha/sayt/bot) va kod NIMA
  uchun ekani yoziladi, aks holda operatorlar qabul qilmaydi.

## Belgilar va narx (Eskiz «Как тарифицируются SMS», sms-symbols.pdf)

- Lotin (1 SMS = 160, keyin har qism 153): faqat `A–Z a–z 0–9`, bo'shliq,
  yangi qator va `. , ! ? : ; ' " @ # $ % & ( ) * + - / < = > _`;
  `{ } [ ] \ ^` — har biri ikki joy.
- Bitta boshqa belgi — kirill, «» “” ‘’, uzun chiziq, «…», «№», `` ` ``,
  `~`, `|`, «€», emoji (ikki joy) — butun SMS Unicode tarifida (70, keyin 67).
- Kodda: hisob `smsSegments` (Eskiz to'plami bilan aynan), har qiymat
  `smsPlain` dan o'tadi (« » → ", — → -, № → No, … → ...). Shablonlar 1 SMS
  (guard `customer-sms.spec.ts`).
