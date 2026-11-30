# SMS (Eskiz) va Kabinetga brauzerdan kirish

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## SMS — Eskiz.uz, Cleanet hisobi (2026-11-24)

**SHARTNOMA QOIDALARI — `docs/agents/eskiz-sms-rules.md`** (Eskiz №3096-2026,
24.11.2026). SMS kodiga tegishdan oldin o'qing. Reklama SMS'i Eskiz bilan 2026-11-28
chatda kelishilgan (yozma tasdiq — rahbar xabari) — faqat ALOHIDA yo'l va faqat ROZI odamga
(`customers.promo_sms_consent_at`, qoida `sms/promo-sms-rules.ts`; Kabinet
«Profil» o'chirgichi va mijoz kartasi «⋯»; so'raladi: botda yuqori bahodan
keyin bir marta, Kabinet buyurtma formasida (belgilanmagan katak) va operator
buyurtma ochganda (standartda BELGILANGAN katak — rahbar qarori); rozilar
soni manba bo'yicha «Sozlamalar → SMS» da). Korxona SMS balansi — `modules/sms-balance` (daftar, Click
to'ldirish standartda O'CHIQ, super admin qo'lda; reserve → settle/release).
SMS xabarnoma — `modules/promo-sms`, alohida sahifa `/promo-sms` (e'londan
ALOHIDA, rahbar qarori 2026-11-29). Uch qism: «Matnlar» (moderatsiya
matnga — bir marta, qayta-qayta ishlatiladi), tarqatma (tasdiqlangan matn
→ kimga → qachon, qoralamasiz) va faqat o'qiladigan natija. Kimga (rozilar ×
buyurtma berganlar / bermaganlar / oxirgi buyurtmadan N kun / doimiy /
yo'qotilgan), rejalashtirib yuborish — `send-batch` + `dispatch_id`,
callback, 48 soatdan keyin `total-by-dispatch` bilan yakun; 30 kunda 2 ta;
javobsiz partiya qayta yuborilmaydi. Xizmat yo'li bo'yicha qisqasi: faqat XIZMAT SMS
(kod, buyurtma holati, to'lov/qarz eslatmasi); REKLAMA, aksiya, chegirma,
ommaviy tarqatma SMS bilan YO'Q (30 BHM jarima); faqat tizimda ro'yxatdagi
odamga; voz kechgan mijozga hech qachon (`customers.sms_opt_out`, mijoz
kartasi «⋯» → «SMS yubormaslik», iz `opted_out`); boshqa xizmatlarning
(Telegram, Google, taksi…) kodlarini shlyuzdan o'tkazish taqiq (har SMS
100 000 so'm jarima). Marketing/qaytarish oqimiga SMS qo'shilmaydi.

Platformaning BITTA Eskiz hisobi (super admin «Platforma → SMS»: email, API
paroli, sender, korxonaga oylik chegara `platform_settings.sms_monthly_company_limit`,
standart 300 qism, 0 — cheklanmagan). Servis `modules/sms/EskizSmsService`.
- **Xodim parolini tiklash** (`AuthOtpService`): Telegram bog'langan bo'lsa
  Telegram (bepul), aks holda SMS `passwordResetSmsText`; yuborilmagan kod
  o'chiriladi (60 s kutishsiz qayta so'rash). Javobda `channel`.
- **Mijozga SMS — faqat QAT'IY shablon** (`sms/customer-sms.ts`): Eskiz har
  matnni moderatsiyadan o'tkazadi, router yig'adigan erkin matn SMS bilan
  KETMAYDI; SMS outbound `meta.smsKind` siz bo'lsa `SmsChannel` tashlab
  yuboradi. Turlar (2026-11-25 kengaytirilgan — botdagi asosiy mijoz
  xabarlarining hammasi): `on_way` (olib ketish / yuvuvchi / yetkazish —
  to'lov summasi bilan), `ready`, `pickup_reminder`, `debt`, `schedule`
  (vaqt belgilandi/o'zgardi), `visit_failed`, `cancelled`, `done` (jami,
  to'langan, qarz, muddat), `paid`, `refund`, `login_code`, `family_code`.
  Yangi tur: shablon funksiyasi + `customerSmsTemplateSamples` +
  router'da `notifyCustomer(..., { sms })` + to'rt tilda
  `settings.platform.smsKind.*`. **Matn qoidalari (rahbar bilan
  kelishilgan 2026-11-25):** buyurtma raqami «#12434» va gap boshida
  («EcoWash Navoiy: #12434 buyurtmangiz …», `smsOrderNo`) — interfeysdagi
  «№ 12» dan ATAYLAB istisno: «№» SMS'ni UCS-2 ga o'tkazib (70 belgi)
  narxni ikki baravar qilardi; xodim ISMI yozilmaydi («haydovchimiz»,
  «yuvuvchimiz», «usta» emas), telefon faqat «yo'lga chiqdi»da; faqat GSM
  (ASCII `'`, `-`; har qiymat `smsPlain` dan), har shablon 1 ta SMS
  (namunaviy uzunlik ≤ 135 + korxona nomi ≤ 24). **Eskiz yo'riqnomasi:**
  moderatsiyaga matn ASL ko'rinishida (maska `{raqam}`/`#NAME#` EMAS —
  o'zgaruvchi joylarni moderator o'zi belgilaydi), shuning uchun «Platforma
  → SMS» dagi namunalar haqiqiy SMS'dek («EcoWash Navoiy», #12434);
  tasdiqlash kodli SMS'da resurs nomi va maqsad SHART («EcoWash Navoiy:
  shaxsiy kabinetingizga kirish uchun tasdiqlash kodi» — yolg'iz «kabinet»
  «ish xonasi» deb o'qiladi, rahbar «shaxsiy kabinet»ni tanlagan), «Cleanet platformasidagi
  hisobingiz parolini tiklash uchun kod»).
- **SMS boshqaruvi — uch qavat, qaror BITTA joyda** (2026-11-25, rahbar
  bilan kelishilgan; `CustomerSmsService.policy`): 1) platforma o'chirgichi
  `platform_settings.sms_enabled` («Platforma → SMS» tepasida) — o'chiq
  bo'lsa HECH QANDAY SMS ketmaydi (`EskizSmsService.deliver` qaytaradi
  `null`; xodim parol kodi faqat Telegram — `isActive`; Kabinetga
  brauzerdan kirish yopiq). Faqat test SMS (`ignoreSwitch`) o'tadi;
  2) super admin korxonaga ruxsat (`companies.sms_allowed`, standart ruxsat)
  va alohida oylik chegara (`companies.sms_monthly_limit`: bo'sh —
  platformaniki, 0 — cheklanmagan) — korxona sahifasi → «Obuna» →
  `CompanySmsCard` (`GET /platform/sms/companies/:id`, saqlash
  `PATCH /companies/:id`, nazorat jurnali); ruxsat olinsa korxona
  o'chirgichi ham o'chadi; 3) korxona tanlaydigan SMS GURUHLARI
  (`companies.customer_sms_groups`, `CUSTOMER_SMS_GROUPS`: buyurtma holati,
  vaqt, to'lov va qarz, kirish kodlari; `null` — hammasi) — «Mijozlarga SMS»
  kartasida. «Kirish kodlari» o'chiq bo'lsa Kabinetga brauzerdan kirish
  ham yo'q (`webLoginAvailable`). Ataylab o'chirilgan SMS iz qoldirmaydi.
  Migratsiya `1793730000000`. Guard: `sms/customer-sms.int.spec.ts`.
- **Kod SMS'i — BITTA platforma shabloni, korxona nomi o'zgaruvchan qism**
  (2026-11-27, Eskiz bilan kelishilgan — avvalgi «har korxonaga alohida
  shablon» olib tashlangan, jadval `company_sms_templates` o'chirilgan,
  migratsiya `1793790000000`). Matn: «EcoWash Navoiy ilovasiga kirish uchun
  tasdiqlash kodi 4812. Kodni hech kimga bermang.» (`smsLoginCode` — ikki
  nuqta va WebOTP qatori YO'Q, kelishilgan matnga aynan mos). Moderatorga
  izoh namunaning o'zida (`annotateSmsSample` → `note`: o'zgaruvchan qismlar
  va nega korxona nomi o'zgaradi — SaaS, har korxonaning o'z ilovasi);
  rahbar «Platforma → SMS → Shablonlar» dan o'zi moderatsiyaga yuboradi.
  **SMS'dagi qisqa nom** — `companies.sms_name` (≤ 24, lotin; migratsiya
  `1793770000000`), korxona «SMS» sahifasida va super admin korxona
  kartasida (`POST /platform/sms/companies/:id/name`); bo'sh — asosiy nom
  (uzuni qirqiladi). HAMMA SMS shu nomdan (`smsSenderName`).
  **VAQTINCHA SINOV — OLIB TASHLANSIN (2026-11-27):** kod SMS'i HOZIR
  platformaning tasdiqlangan parol tiklash matni bilan ketadi (standartda
  yoqiq, `SMS_CODE_TEST_FALLBACK=0` — o'chiq; `codeSmsTestFallback`,
  `passwordResetSmsText`). Yangi kirish shabloni tasdiqlangach koddan olib
  tashlang.
- **Kimga SMS — korxona tanlaydi** (`companies.customer_sms_also_telegram`,
  migratsiya `1793740000000`, «Mijozlarga SMS» kartasida «Kimga SMS ketadi»):
  standart — faqat Telegram boti orqali yetib bormaydigan mijozga; yoqilsa
  Telegramdagi mijozga ham. Router va scheduler SMS'ni HAR DOIM navbatga
  qo'yadi (`meta.hasTelegram`), qaror BITTA joyda — `CustomerSmsService.claim`
  (iz qoldirmaydi). Kabinet kirish kodi ham shu qoida: botga yetib borgan kod
  «hammaga» da SMS bilan ham ketadi (brauzerda avtomatik to'lishi uchun).
- **Korxona o'zi yoqadi** — `companies.customer_sms_enabled`, standart O'CHIQ
  (pul), «Sozlamalar → SMS» (alohida band, «Integratsiyalar» ostida —
  `CustomerSmsSettingsTab`, saqlash `UnsavedChangesBar`; ilgari
  «Bildirishnomalar» ichida turib topilmasdi, u yerda endi faqat havola).
- **Iz va takror** — `sms_messages` (`CustomerSmsService.claim/finish`):
  holat (`sent`/`failed`/`limit`/`not_configured`), qismlar soni, telefonning
  oxirgi 4 raqami; navbat qayta ursa `dedupe_key` (`<activity>:sms:<tel>`)
  pullik SMS'ni ikkinchi marta yubormaydi. Oylik chegara QISMLAR bo'yicha
  (Toshkent oyi), tugasa SMS to'xtaydi, Telegram davom etadi.
- Parol kodi SMS bilan bitta raqamga sutkada ko'pi bilan 5 ta
  (`OTP_SMS_DAILY_MAX` — endpoint ochiq, SMS pullik).
- **Shablon holati Eskiz API'dan** (`GET /platform/sms/templates/eskiz` →
  Eskiz `GET /api/user/templates`; yuborish `POST /platform/sms/templates/eskiz`
  → `POST /api/user/template`): «Platforma → SMS → Shablonlar» kartasida holat
  (tasdiqlangan / moderatsiyada / rad etilgan / yuborilmagan) va «Eskiz'ga
  yuborish». Moslash MATNI bo'yicha (`matchEskizTemplate`, bo'shliq farqisiz),
  holat so'zi `eskizTemplateState` (hujjatda faqat `moderation` — tanilmagani
  `unknown`, xom so'z ko'rsatiladi). Faqat platforma NAMUNASI yuboriladi (erkin
  matn emas), tasdiqlangan/moderatsiyadagisi qayta yuborilmaydi.
- Test hisobda faqat «Bu Eskiz dan test» o'tadi — production shartnoma va
  shablonlar tasdig'idan keyin. Mijozning SMS-kod bilan kirishi — pastdagi
  «Kabinet brauzerda» bo'limi.
Guardlar: `sms/customer-sms.spec.ts` (router/scheduler SMS faqat `smsKind`
bilan), `notifications/channels/sms.channel.spec.ts`.

## Kabinet brauzerda — telefon + SMS kod (2026-11-24 kelishilgan)

Telegramsiz mijoz Kabinetni oddiy brauzerda ochadi. Reja va chizma:
claude.ai/artifact/HWEdDiLmqMiqaPuenKEwUS. Bitta Kabinet — ikkinchi ilova
yo'q: `/tg/<korxona>` Telegramdan tashqarida ochilsa «Telegramda oching»
emas, mehmon rejimi va «Telefon raqami bilan kirish» (`CustomerAppPage` →
`bootWeb`); qisqa havola `/c/<korxona>` shu yerga o'tadi. Havola va QR —
«Sozlamalar → SMS» (`KabinetLink`). Korxona
TANLASH yo'q — raqam bo'yicha «qaysi korxonada mijozman» ro'yxati begona
raqamni oshkor qilardi.
- **Bitta o'chirgich** — `companies.customer_sms_enabled` («Mijozlarga SMS»):
  o'chiq bo'lsa brauzerda faqat mehmon rejimi (`webBoot.webLogin`), kod
  so'rash 403 `WEB_LOGIN_OFF`.
- **Kirish VA ro'yxatdan o'tish — ikki usul** (2026-11-26, rahbar bilan
  kelishilgan; avvalgi «yangi odam brauzerda ro'yxatdan o'tmaydi» qarorini
  ALMASHTIRADI). Kirish oynasi `WebLoginSheet` (`web-login.tsx`):
  1) **Telefon + SMS kod** — kod HAR raqamga (kodni so'ragan odam o'z
  raqamini tasdiqlaydi), javob HAMMA raqamga bir xil (`CodeSentView`) —
  javobdan kim mijoz ekani bilinmaydi. Kod to'g'ri, karta yo'q —
  `registerWebCustomer` (ismsiz karta, `sourceNote = 'Kabinet (brauzer)'`,
  raqam qulfi bot bilan BIR; «Soxta» o'chira oladi — `isUnusedKabinetSignup`),
  javobda `isNew` → «Hisobingiz ochildi». Faqat «Kirish kodlari» guruhi
  yoqilgan korxonada (`webLoginAvailable`).
  2) **Telegram orqali** — bepul: chipta (`customer_app_tg_logins`,
  `KabinetWebLoginService`, 10 daqiqa, nonce xeshi) va korxona botiga havola
  `t.me/<bot>?start=wl_<nonce>`; botda «Start» — chat ulangan bo'lsa darhol,
  aks holda raqam so'raladi (`linkForKabinet` — yangi odam karta oladi);
  chipta `ready`, brauzer so'rab turib (`login/telegram/poll`) sessiya oladi
  (bir marta). Faqat korxona boti bor bo'lsa (`webBoot.telegramLogin`), SMS
  sozlamasidan MUSTAQIL. Telegram «Login Widget» ATAYLAB yo'q — har bot uchun
  BotFather'da domen sozlash kerak bo'lardi.
  Sessiya ikkala usulda BITTA yo'ldan (`openSession`).
- **Yetkazish:** karta Telegramga ulangan — korxona boti (bepul), aks holda
  SMS faqat `CustomerSmsService.claim` orqali (korxona o'chirgichi,
  `sms_opt_out` — istisnosiz, oylik chegara, iz `login_code` / `family_code`,
  korxona hisobiga). Yetkazib bo'lmasa javob baribir o'sha.
- **Qoidalar** (`customer-app/web-login-rules.ts`, sof): 4 xona
  (`crypto.randomInt`), 5 daqiqa, 5 urinish (atomar `attempts < 5` UPDATE),
  raqamga 60 s kutish va sutkada 5 ta, korxonaga sutkada 50 ta kirish SMS'i
  (raqam tekshirilishidan OLDIN — bildirishnomalar bilan umumiy oylik chegara
  yeyilmasin), IP `@Throttle`. Kod qatorga bog'lab xeshlanadi
  (`customer_app_codes`, xodim `auth_otp_codes` dan ATAYLAB alohida), bir
  martalik, javobda HECH QACHON yo'q; production'dan boshqa muhitda logda.
  Xato javobida `code` (`CODE_WRONG`, `CODE_COOLDOWN` …) — ekran o'z tilida
  aytadi (`code-login.tsx` → `codeError`).
- **Sessiya serverda** (`customer_app_sessions`, 60 kun — har kirish pullik
  SMS): token `sid` bilan (`chat` yo'q), `resolve` →
  `CustomerAppSessionsService.assertOpen`: qator ochiq VA kartaning asosiy
  raqami hamon kod yuborilgan raqam. «Chiqish» (`POST /customer-app/logout`)
  yoki raqam o'zgarsa token darhol o'ladi; birlashtirishda qator ko'chadi
  (`CUSTOMER_REF_TABLES`). Brauzer tokenni `web-session-store.ts` da saqlaydi
  (`cleanet-kabinet-<korxona>`) — faqat shu fayl `localStorage` ga tegadi;
  Telegram tokeni avvalgidek faqat xotirada. 401 — sahifa mehmonga qaytadi.
- **Chatsiz mijoz** (`ctx.chatId = null`): soxta chat id hech qayerga
  yozilmaydi. So'rov yuborishda chat bo'yicha qidiruvlar (AI suhbati
  murojaati, reklama havolasi, chatni ulash) o'tkazib yuboriladi — `chat_id
  IS NULL` boshqa odamning murojaatini topib olardi; «Soxta» to'sig'i karta
  bo'yicha (`isCustomerBlocked`). Til faqat brauzerda; asosiy raqam brauzerda
  SMS kod bilan almashadi (pastda «Profilni mijoz o'zi tahrirlaydi»).
- **Kabinet rangi ochilishdanoq** (2026-11-27, rahbar: «avval ko'k, keyin
  o'z rangi»): rang birinchi javobda (`session` / `web` → `brandColor`) va
  qurilmada eslab qolinadi (`brand-cache.ts`, `cleanet-kabinet-color-<id>` —
  faqat ko'rinish, token emas). Rang noma'lum bo'lsa (birinchi ochilish)
  yuklanish BETARAF kulrang (`ThemeRoot accent`), Telegram tepa paneliga
  standart ko'k qo'yilmaydi.
- **Telegram ichida boshqa raqam bilan kirish** (2026-11-27, rahbar:
  «nega faqat Telegram orqali?»): «Kirish» kartasida «Telegram raqami bilan
  kirish» ostida «Boshqa raqam bilan kirish» — korxona SMS'i yoqilgan bo'lsa
  (`catalog.smsLogin`). Mehmon tokeni bilan (chat Telegram imzosidan,
  `telegramGuestOf`): `POST /customer-app/telegram/link/code` — kod FAQAT SMS
  (`requestLoginCode(..., { smsOnly })`: bot kodni kartaga ulangan BOSHQA
  Telegram'ga yuborardi), `…/link/verify` → `linkTelegramByCode`: karta
  topiladi yoki ismsiz ochiladi, shu chat unga ulanadi (boshqa Telegram'ga
  ulangan bo'lsa — bu yangisiga o'tadi, kod raqam egasi ekanini isbotlaydi),
  so'ng sahifa qayta yuklanib oddiy Telegram sessiyasi olinadi.
- **Kod kiritish va kirish — MARKAZDAGI oyna** (`CenterSheet`, `ui.tsx`;
  2026-11-28, rahbar: «pastda juda qisilib qolyapti»): `CodeSheet` (SMS kod,
  raqam almashtirish, oila kodi) va `WebLoginSheet`. Balandligi Telegram
  `--tg-viewport-height` dan — klaviatura ochilsa oyna uning ustida to'liq
  turadi. Uzun tanlov ro'yxatlari `BottomSheet` da qoladi.
- **Tasdiq — Kabinetning O'Z oynasi** (2026-11-27, rahbar: «alert ishlatish
  to'g'rimi?»): `confirmAsk(webApp, { title, text?, confirm, danger? })` →
  MARKAZDAGI kichik oyna `ConfirmHost` (`confirm.tsx`, holat `confirm-store.ts`;
  forma va tanlov oynalari pastdan — `BottomSheet`).
  Brauzer `confirm` i («app.cleanet.uz says») va Telegram `showConfirm`
  ishlatilmaydi. Matn qisqa — savol sarlavhada, izoh faqat haqiqiy oqibat
  bo'lsa (masalan Telegram'dan chiqishda «xabarlar kelmay qoladi»).
- **Telegram SDK moslamasi** (`browser-webapp.ts`): ekranlar `webApp` ni
  avvalgidek chaqiradi, farq bitta joyda — «Orqaga» ekrandagi tugma
  (`BrowserBackButton`, sarlavha `--ca-hero-top` bilan pastroq), havolalar
  yangi oynada, «Savol berish» korxona botiga (bot yo'q bo'lsa qator yo'q).
  Ekran fayllariga `if (telegram)` tarqatma — `AppCtx.web` faqat matn va
  «Chiqish» uchun.
- **Oila a'zosi kod bilan** («Profil → Yaqinimning buyurtmalarini kuzatish»,
  Telegram va brauzerda): kirgan mijoz yaqinining raqamini yozadi → kod karta
  EGASIGA boradi (rozilikni ma'lumot egasi beradi) → kodni faqat so'ragan
  odam ishlata oladi (`requester_id`) → `CustomerFamilyService.addByCustomer`
  (`added_by_kind = 'customer'`, qoidalar xodim qo'shishi bilan bir —
  `familyAddBlock`, jurnalda `family_add_code`). Bu yerda raqam bazada
  yo'qligi aytiladi — kirgan odam va HAR urinish (topilmagani ham, `none`
  qatori) sutkada 5 tagacha (`FAMILY_DAILY`), raqamlarni sinab bo'lmasin. Egasi o'zi kuzatuvchi
  qo'shishi — hali yo'q.
- **Kod maydoni:** iPhone — `autocomplete="one-time-code"` (klaviatura
  ustida taklif). Android WebOTP qatori («@domen #kod») 2026-11-27 dan SMS'da
  YO'Q — Eskiz bilan kelishilgan matnga qo'shilmaydi (`CodeSheet` dagi
  `navigator.credentials.get({ otp })` zararsiz qoldi).
- Kirish kodi FONDA yuboriladi (`track`, testda `settled()`) — Eskiz yoki
  bot kutilsa mavjud raqam sekinroq javob berib, kim mijoz ekani vaqtdan
  bilinardi. Oila SMS'ida so'rovchining ISMI emas, raqami oxiri
  («**-45-67», `smsPhoneTail`) — ismni mijoz o'zi yozadi; oila kodi
  so'rovchiga sutkada 5 ta va korxonaning kunlik chegarasiga kiradi.
- Hali qilinmagan: «Xabarlar» lentasi Telegramsiz mijozda bo'sh (u faqat
  Telegram xabaridan yoziladi); brauzerda push yo'q.
Guardlar: `customer-app/web-login-rules.spec.ts`,
`customer-app/customer-app-login.int.spec.ts`, `customer-app/customer-app.spec.ts`
(tokensiz faqat to'rt kirish yo'li), frontend `modules/customer-app/customer-app.spec.ts`.
