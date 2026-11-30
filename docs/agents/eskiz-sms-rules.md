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

## Reklama SMS'i — Eskiz bilan kelishuv (2026-11-28)

Eskiz qo'llab-quvvatlash xizmati (Bunyod, Telegram, 2026-11-28, skrinshot
rahbarda) yozdi: reklama SMS'i mumkin — matn «Mening matnlarim» orqali
moderatsiyadan o'tadi, so'ng kabinet yoki API orqali yuboriladi; reklama
xizmat SMS'idan alohida tarifda; alfa-nomni har korxona nomiga almashtirish
mumkin (aks holda 4546). «Qo'shimcha shartnoma kerak emas, faqat yetkazilgan
SMS uchun haq olinadi» — rahbarning Eskiz bilan suhbatdan keyingi xabari
(yozma tasdiq emas; shartnoma 2.10 esa hamma yuborilgan SMS deydi).
Shartnoma MATNI o'zgarmagan — pastdagi taqiq jadvali xizmat SMS yo'li
uchun amalda qoladi va reklama faqat ALOHIDA yo'ldan ketadi.

Reklama yo'lining qoidalari:
- **Faqat roziligi bor odamga** — `customers.promo_sms_consent_at`
  (manba `kabinet` | `staff`, kim yozgani). Buyurtma berish rozilik EMAS.
  Qaror BITTA joyda: `modules/sms/promo-sms-rules.ts` → `canReceivePromoSms`.
  Rozilik raqamga tegishli: asosiy raqam almashsa yoki «SMS yubormaslik»
  bosilsa tozalanadi; birlashtirishda ko'chmaydi. Ommaviy belgilash yo'q.
- Xizmat SMS shablonlari (`customer-sms.ts`) va ularning «chegirma»
  guardi o'zgarmaydi — reklama ular orqali ketmaydi.
- **Korxona SMS balansi** (2026-11-29, `modules/sms-balance`): oldindan
  to'lov, faqat qo'shiladigan daftar (`sms_balance_entries`: topup,
  reserve, settle, release, adjust; balans = SUM), to'ldirish
  `sms_topups` — platformaning Click hisobi (Click webhook'ning uchinchi
  turi `sms_topup`) yoki super admin qo'lda (sabab bilan). Kassaga
  YOZILMAYDI. Sozlamalar — «Platforma → SMS»: ustama (20%), eng kam
  to'ldirish (100 000), kirish kodlari zaxirasi (300 000), Click orqali
  to'ldirish o'chirgichi — standart O'CHIQ (yuborish yo'li tayyor
  bo'lmaguncha). Yuborishda: avval taxmin band (`reserve`, korxona qulfi,
  manfiyga tushmaydi), keyin `total-by-dispatch` haqiqiy narx + ustama
  bilan `settle`, yuborilmasa `release`.
- **SMS xabarnoma** (2026-11-29, `modules/promo-sms`, menyu «Mijozlar bilan
  ishlash → SMS xabarnoma», `/promo-sms`, faqat rahbar). E'lonlardan ATAYLAB
  ALOHIDA (rahbar qarori: e'lon Kabinet va botda turadi, xabarnoma —
  bir martalik pullik tarqatma; bitta formada chalkashtirardi). UCH qism
  (chizma claude.ai/artifact/HxWxuCfxFHAdXDXyvgUGUN; Eskiz «Mening
  matnlarim», Mailchimp/Brevo naqshi):
  - MATNLAR (`promo_sms_templates`, tab «Matnlar», migratsiya
    `1793870000000`): matn yozilgan zahoti moderatsiyaga; tasdiqlangani
    O'ZGARMAYDI va qayta-qayta ishlatiladi, rad etilgani tuzatiladi; SMS
    nomi o'zgarsa «Qayta yuborish kerak» (`stale`).
  - TARQATMA (`promo_sms_campaigns`, `/promo-sms/new`, 3 qadam: matn →
    kimga → qachon): faqat tasdiqlangan matndan, ochilishi bilan
    `scheduled` (qoralama YO'Q); matn nusxasi (`text`, `full_text`)
    saqlanadi — matn o'chirilsa ham natija qoladi (`template_id` → NULL).
  - NATIJA (`/promo-sms/:id`): faqat o'qish; rejadagisida «Bekor qilish»,
    yuborilganida «Shu matnni boshqa guruhga yuborish».
  Holat `scheduled → sending → sent`, `cancelled` + `error`; yetkazish
  `promo_sms_deliveries`. Migratsiya `1793860000000` e'londagi SMS
  ustunlarini va `announcement_sms_*` ni o'chiradi.
  - Matn serverda «<SMS nomi>: <matn>» (`composePromoSms`, faqat lotin,
    ko'pi bilan 2 qism; «Rad etish» qatori YO'Q — rahbar qarori, voz kechish
    Kabinet o'chirgichi va kartadagi «SMS yubormaslik»). AYNAN shu matn
    (`full_text`) moderatsiyaga va yuborishga. Holat cron bilan Eskiz
    ro'yxatidan (matnlar bo'yicha).
  - KIMGA (`promo-sms-audience.ts`): hamma rozilar · buyurtma berganlar ·
    hali bermaganlar · oxirgi buyurtmasidan N kun o'tganlar (7–730, tez
    tanlov 30/60/90/180/365) · doimiy (3+ yakunlangan) · yo'qotilgan
    («Mijozlar → Yo'qotilgan» bilan bitta qoida — `lapsedForStage`).
    Doim `promoSmsRecipientSql` (TS `canReceivePromoSms` bilan int-testda
    teng) bilan kesishadi. Taxmin = qismlar × oluvchilar × «bir qism narxi»
    (platforma, standart 370) + ustama.
  - Yuborish (`PromoSmsSenderService`): «Hozir» yoki vaqt; kechasi
    (21:00–09:00) yubormaydi — ertalabga (`botSendTime`). Boshlashda (tik
    30 s): matn tasdiqlangan va hamon o'sha, korxona SMS siyosati, oluvchilar
    (bir mijozga 30 kunda ko'pi bilan 2 ta — `PROMO_SMS_MONTHLY_MAX`), Eskiz
    balansi − narx ≥ kirish kodlari zaxirasi (`eskiz_low`), so'ng korxona
    balansidan taxmin BAND (ref = xabarnoma). Oluvchilar surati,
    `dispatch_id` (`promo_sms_dispatch_seq`), `send-batch` 200 tadan,
    `callback_url` `/sms/eskiz-callback/<maxfiy kalit>`. Qator so'rovdan
    OLDIN `submitted`; javobsiz partiya `unknown` va QAYTA YUBORILMAYDI.
    Callback faqat holatni yozadi. 48 soatdan keyin `total-by-dispatch`
    (`is_ad=1`), xom javob `settle_raw`; summa tanilsa `settle`, tanilmasa
    band QOLADI (birinchi haqiqiy javobdan keyin `parseDispatchSpent` ni
    tekshiring). Hech narsa ketmasa `release`.
  - Moderatsiyaga yuborish va yuborish faqat production'da (yoki
    `PROMO_SMS_DEV=1`). Xizmat SMS yo'liga (`claim`, `SmsChannel`) tegmaydi
    — guard.
- **Rozilik qayerda so'raladi** (2026-11-30, rahbar bilan kelishilgan;
  manba `customers.promo_sms_consent_source`, sozlamada soni manba bo'yicha):
  1) botda YUQORI bahodan keyin bitta savol «Ha, yuboring / Kerak emas»
     (`psc:` callback, `bot`), BIR MARTA — `promo_sms_asked_at`
     (`claimPromoSmsQuestion`: SMS yoqilgan korxona, rozi emas, voz
     kechmagan, O'zbek mobil raqami); 2) Kabinet buyurtma formasida katak,
     standartda BELGILANMAGAN (`kabinet`, faqat o'z kartasi); 3) operator
     buyurtma ochganda katak, standartda BELGILANGAN (rahbar qarori) —
     operator so'raydi, «yo'q» desa olib tashlaydi (`staff`, kim yozgani
     saqlanadi). Rozi yoki voz kechgan mijozda savol chiqmaydi.
- Eskiz API'sida matnni O'CHIRISH va O'ZGARTIRISH YO'Q (faqat `POST
  /api/user/template` va `GET /api/user/templates`, 2026-11-30 hujjatdan
  tekshirilgan). Shuning uchun: tizimdan o'chirilgan matn Eskiz kabinetida
  QOLADI — o'chirish oynasi buni aytadi; Eskiz kabinetidan o'chirilgani
  (moderatsiyadagi ham, tasdiqlangani ham) ro'yxatda 15 daqiqadan ko'p
  topilmasa «Eskiz'da topilmadi» (`moderation_raw = 'missing'`) bo'ladi va
  undan tarqatma ochilmaydi. Solishtirish cron'da (10 daqiqa) va «Matnlar»
  ochilganda (korxonaga daqiqada bir).
- 2026-11-29 o'lchov (faqat o'qish): Eskiz balansidan QQSsiz ro'yxat narxi
  yechiladi (Ucell 160, Uzmobile 145; sentyabrdagi reklama — 340).
- Hali qilinmagan: QQS masalasi. Kiruvchi SMS («STOP») API'si Eskiz'da
  YO'Q. Click orqali to'ldirish hali O'CHIQ — yoqishdan oldin Eskiz
  balansini to'ldiring (2026-11-29: 303 235, zaxiradan zo'rg'a yuqori).

## Nimani yuborish TAQIQLANGAN (xizmat SMS yo'li)

| Taqiq | Band | Oqibat |
|---|---|---|
| **Reklama** xizmat shabloni orqali (aksiya, chegirma, yangilik) — reklama faqat alohida yo'ldan va roziligi borga | 2.2, 4.1.5, 4.1.9 | 30 BHM jarima (5.5), uzish (4.5.2) |
| Rozilik olinmagan odamga SMS, SPAM | 2.2, 4.1.2, 4.1.8 | 30 BHM jarima |
| Voz kechgan odamga SMS davom etishi | 2.6, 4.1.3 | Shikoyat va zararni biz qoplaymiz |
| Boshqa xalqaro xizmatlarning kodlarini (Telegram, Google, Facebook, Instagram, WhatsApp, taksi, to'lov tizimlari, o'yinlar…) bizning shlyuz orqali o'tkazish | 4.1.6 | Har SMS uchun 100 000 so'm jarima, ogohlantirishsiz bloklash (4.1.7) |
| Qonunga zid, haqoratli, siyosiy, diniy adovat, erotik va h.k. matn | 2.4 | Uzish, zarar |

Shuning uchun:
- **Xizmat SMS yo'lidan reklama/ommaviy SMS YO'Q** (Reklama, qaytarish ro'yxati,
  «Mijozlarga yozish» kabi joylar). Reklama yo'li (yuqorida) qurilguncha —
  umuman yo'q; qurilgach ham faqat o'sha alohida yo'ldan va roziligi borga.
- Xizmat SMS'i faqat aniq hodisadan (shu mijozning shu buyurtmasi) chiqadi.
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
