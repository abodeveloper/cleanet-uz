# Yuz orqali kirish va qurilma sessiyalari

> CLAUDE.md dan so'zma-so'z ko'chirilgan (2026-11-30). Bu soha bo'yicha yangi qaror va qoida SHU faylga yoziladi, `AGENTS.md` ga emas.

## Yuz orqali kirish — parol yolg'iz o'zi yetmaydi

Korxona sozlamasi `companies.face_login_required` (default **`false`** —
bugungi xatti-harakat). Yoqilsa kirish = parol + SERVERDA yuz tekshiruvi.
Maqsad bitta: parolni bilib olgan begona odam kira olmasin. Qurilmaning
o'z Face ID'si buni QILMAYDI (u qurilma egasini tekshiradi, akkaunt
egasini emas) — shuning uchun tekshiruv serverda.

**Ikki qadam, token faqat ikkinchisida:**
1. `POST /auth/login` — parol to'g'ri bo'lsa token EMAS,
   `{ faceRequired: true, challenge: { id, action, expiresAt } }`.
2. `POST /auth/login/face` (multipart: `challengeId`, `front`, `action`) —
   to'g'ri qaragan kadr va buyruq (`turn_left` / `turn_right`) bajarilgan
   kadr. O'tsa `face: true` belgili token.

**Token FAQAT `AuthService.signToken` da beriladi.** `FaceAuthService`
«o'tdi» deb foydalanuvchini qaytaradi, xolos — token beradigan ikkinchi
joy paydo bo'lsa qoidalar ajralib ketardi. Token QAYTA beriladigan joylar
(profil, avatar) joriy tokendagi `face` belgisini UZATADI: aks holda yuz
majburiy korxonada profilni saqlash odamni tizimdan chiqarib yuborardi.
Yangi token beradigan yo'l yozsang belgini uzat.

**Yuzsiz token QABUL QILINMAYDI** (`jwt.strategy.ts`): korxonada sozlama
yoniq va tokenda `face` yo'q bo'lsa — 401. Shu sababli yoqilishi bilan
parol bilan ochilgan HAMMA sessiya yopiladi (rahbarniki ham): allaqachon
ichkarida bo'lgan begona odam 7 kun qolavermasin. Kechikish — ko'pi bilan
`SESSION_CHECK_TTL_MS`; kesh kaliti belgini o'z ichiga oladi.

**Qarorlar (foydalanuvchi bilan kelishilgan — o'zgartirishdan oldin so'ra):**
- **Yuzi kiritilmagan xodim KIRA OLMAYDI** («Rahbaringizga murojaat
  qiling»). Kiritilmagan har bir akkaunt himoyada teshik bo'lardi.
- **Rasm `/uploads` ga HECH QACHON yozilmaydi** — u yer ochiq xizmat
  qilinadi. Solishtirish yuz izi bo'yicha (`embedding`, 128 son);
  KIRITILGAN kadrning kichraytirilgan nusxasi (480 px, EXIF'siz) BAZADA
  turadi (`user_face_profiles.photo`, `bytea`, `select: false`) — rahbar
  kimning yuzi kiritilganini ko'rib tekshirishi uchun. Avval rasm umuman
  saqlanmasdi; foydalanuvchi «kiritilgan rasmni ko'rish imkoniyati
  bo'lishi kerak» degan va u haqli: ko'rmasdan kim kiritilganini (yoki
  noto'g'ri odam kiritilganini) bilib bo'lmasdi. Rasm faqat
  `GET /face-auth/users/:id/photo` orqali — rahbar, o'z korxonasi, token
  bilan, `no-store`; mijozda blob bo'lib ochiladi va keshlanmaydi
  (`FacePhotoDialog`). Ochiq manzil qilib berma. Rasm kiritilishidan oldingi
  izlarda rasm yo'q (`hasPhoto: false`) — qayta kiritilsa paydo bo'ladi.
- **Rad etilgan urinish kadrlari SAQLANADI — faqat XAVFSIZLIK sababida**
  (`isSecurityReject`: yuz mos emas / tirik emas / kadrlar har xil odamniki).
  Ilgari kirish kadrlari umuman saqlanmasdi va rahbar «Yuz tasdiqlanmadi»
  xabarini olib, kim urinib ko'rganini bilmasdi. Sifat xatolari
  (qorong'i, «yuz topilmadi») va muvaffaqiyatli kirish SAQLANMAYDI.
  Video emas, RASM (ikki kadr); faqat RAHBAR ko'radi; ko'pi bilan 90 kun.

  **Jurnal emas, ISH NAVBATI (MUHIM).** Rad etishlarning aksariyati
  xodimning o'zi — har urinish alohida qator va xabar bo'lsa ro'yxat
  shovqinga to'lib, haqiqiy hujum ko'milardi (foydalanuvchi shuni
  ko'rsatgan). Shuning uchun `face_attempt_incidents` (HODISA) +
  `face_login_attempts` (urinish va kadrlar), `FaceAttemptsService`:
  - bitta akkauntga 15 daqiqadagi urinishlar BITTA hodisa;
  - **avtomatik yopish faqat aniq FAKT bo'yicha** (`attemptExplainedBySuccess`,
    sof funksiya): o'sha sinov ichida o'tdi, YOKI keyin (30 daq.) yuz bilan
    kirildi va rad etilgan kadrdagi yuz izi o'sha odamniki. Qurilma/IP
    bo'yicha EMAS — sexda kompyuter va Wi-Fi umumiy, hamkasb hujumi
    yashirinardi. **Tiriklik (`spoof`) da yuz solishtirish ISHLAMAYDI** —
    ekrandagi rasm aynan xodimning yuzi; u faqat o'sha sinov bilan yopiladi;
  - **xabar hodisaga BITTA va faqat sinov O'TMAY tugaganda** (urinishlar
    tugadi — darhol; tashlab ketildi — muddat o'tgach, `notifyDue` cron).
    `notified_at` atomar egallanadi. Xodim keyingi urinishda o'tsa xabar
    umuman ketmaydi. Rahbar navbatida faqat xabari ketganlar;
  - rahbar qarori: «Xodimning o'zi» / «Begona odam». **«Xodimning o'zi»
    bo'lsa kadr VA yuz izlari DARHOL o'chadi** (avtomatik yopilganda ham) —
    begona bo'lmasa biometrikani ushlashga asos yo'q. «Begona» — dalil
    90 kun qoladi, oyna keyingi qadamni beradi (hamma qurilmalardan
    chiqarish, yangi parol). Qaror qayta yozilmaydi.
  **Xavf darajasi — HUKM EMAS** (`assessIncidentRisk`, sof funksiya).
  «Begona» deb tizim o'zi aytmaydi: yuz mos kelmagani faqat «model
  tanimadi» degani (foydalanuvchining o'zi sinovda «ikki kadrda har xil
  odam» bo'lib rad etilgan). Faktlardan «Yuqori xavf» belgisi: yuz
  kiritilganiga umuman o'xshamaydi (< 0.2), tirik emas-u yuz xodimniki
  (ekrandagi rasm), shu IP'dan 10 daqiqada boshqa akkauntlarga ham
  urinildi. «Notanish qurilma» (kirish tarixida yo'q) YOLG'IZ yuqori xavf
  emas — faqat sabab; kirish tarixi bo'lmasa umuman aytilmaydi. Baho
  navbat tartibi, xabar sarlavhasi («ehtimol, parol boshqa odamda») va
  sabablar matnini belgilaydi; qarorni rahbar beradi. «Ehtimol xodimning
  o'zi» belgisi ATAYLAB yo'q — u rahbarni tinchlantirib, hujumni o'tkazardi.
  Sutkada bir akkauntga 20 tadan ortig'i rasmsiz yoziladi. Bu servisdagi
  xato kirish javobini O'ZGARTIRMAYDI (hujumchi farqni sezmasin, xodim
  kira olsin). UI: «Sozlamalar → Yuz orqali kirish» pastida
  `FaceIncidentsCard` («Qaror kutmoqda | Tarix», avval xulosa so'z bilan);
  xabardagi havola `?tab=face-login&incident=<id>` (faqat rahbarga, akkaunt
  egasiga havolasiz). Guardlar: `face-attempts.spec.ts`,
  `face-login-flow.spec.ts`.
- **Rozilik majburiy** (`consent_at`): yuz — biometrik ma'lumot. Rozilik
  matni ATAYLAB QISQA: rasm saqlanishi va kirish/davomatda suratga olinishi.
  Muddat («90 kun») va tafsilot unda YO'Q — foydalanuvchi «kerak emas»
  degan. Lekin matn saqlanishni YASHIRMAYDI (guard: `face-login.spec.ts`
  roziliqda «saqlanadi + suratga olinadi» ni, `secureNote` / `privacy` da
  «90» ni tekshiradi).
- **Rahbar o'z yuzisiz YOQA OLMAYDI** (`assertCanEnable`) va yoniq
  paytda o'z yuzini o'chira olmaydi — aks holda o'zini qulflab qo'yardi.
- **Super admin tekshirilmaydi** (platformaniki). Platforma sozlamani
  faqat O'CHIRA oladi (`PATCH /companies/:id`, `false`) — hamma rahbar
  qulflanib qolgan korxonani qutqarish uchun; yoqish faqat rahbarda.
  UI: platformadagi korxona sahifasida sozlama yoniq bo'lsa ogohlantirish
  va «Yuz orqali kirishni o'chirish» tugmasi (`useDisableCompanyFaceLogin`).
  Avval faqat API'da edi va super admin qulflangan korxonani ekrandan
  qutqara olmasdi — foydalanuvchi sinovda shunga duch kelgan.
- **OTP bilan parol tiklash aylanib o'tmaydi:** u token bermaydi, kirish
  baribir ikki qadamdan o'tadi.
- **Eski mijoz** (`faceCapable` yubormaydigan) token ololmaydi —
  «Ilovani yangilang». U tokensiz javobni «kirdim» deb saqlab qo'yardi.

**Hukm BITTA sof funksiyada** — `face-auth/face-rules.ts` →
`judgeChallenge` (chegaralar ham shu yerda). Tartib ATAYLAB: avval SIFAT
(yuz yo'q / kichik / to'g'ri qaramagan — qayta urinish, signal yo'q),
keyin buyruq, so'ng XAVFSIZLIK (kadrlar bir odamniki emas / tiriklik /
yuz mos emas). Aks holda qorong'i xonadagi haqiqiy xodim «begona yuz» deb
rahbarga xabar qilinardi. Xavfsizlik sababida `security_face_rejected`
(rahbarlar + akkaunt egasi): parol to'g'ri, yuz emas — parol
o'g'irlanganining belgisi. Foydalanuvchiga uchala xavfsizlik sababi BIR
XIL matn bilan aytiladi (hujumchiga qaysi tekshiruv ushlaganini bildirmaslik).

**Sinov bir martalik:** 2 daqiqa, 3 urinish; urinish kadr tahlilidan
OLDIN, atomar `UPDATE` bilan sanaladi (og'ir model chaqiruvini cheksiz
takrorlab bo'lmasin). Buyruq tasodifiy — oldindan yozilgan video to'g'ri
yo'nalishni bilmaydi.

**KADR KO'ZGULANMAGAN bo'lishi SHART (MUHIM).** Server burilish
yo'nalishini 5 nuqtadan o'qiydi (`headPose` → `yaw`, `expectedYawSign`):
odam O'Z chapiga burilsa burun rasmda o'ngga siljiydi. Web ko'rinishni
ko'zgulab chizadi (`FaceCameraView`, `-scale-x-100`), lekin `capture()`
kadrni ko'zgulamasdan oladi. Canvas'ga ko'zgu qo'shilsa har ikkinchi
kirish «buyruq bajarilmadi» bilan rad etiladi.

**Modellar** (`backend/models/face`, `NOTICE.md`): YuNet (aniqlash),
SFace fp32 (iz), MiniFASNet ×2 (tiriklik) — hammasi tijoratga ruxsatli.
SFace 38 MB, repoda YO'Q: `npm run face:models` (Dockerfile'da ham).
InsightFace og'irliklari notijorat — ishlatilmaydi. Model o'rnatilmagan
serverda (`engineReady = false`) sozlamani yoqib bo'lmaydi.
`FACE_MODEL_VERSION` o'zgarsa eski izlar «kiritilmagan» sanaladi.

**Kamera oynasi — TO'LIQ EKRAN** (`FaceScanScreen`, kirish sinovi va yuz
kiritish ulashadi): qorong'i fon, o'rtada katta doira (halqa — jarayon),
tepada qadamlar, pastda bitta asosiy tugma. Avval u kirish kartasi va
modal ICHIDA edi — doira kichrayib, qadam/matn/tugmalar ustma-ust
taxlanardi; foydalanuvchi «xunuk» degan. Qobiq `dark` sinfini o'zi
qo'yadi (yorug' mavzuda ham qorong'i) va `document.body` ga portal
qilinadi (kirish kartasidagi `transform` ichida `fixed` ekranni
qoplamaydi). Kadrlar haqidagi izoh FAQAT kirishda va u ochiq aytadi:
yuz tasdiqlanmasa kadr rahbarga 90 kun saqlanadi (bu ogohlantirish ham). Sozlamalar tabida chiziq/ramka emas, yumshoq fon
(`bg-muted/40`): qorong'i mavzuda `border` qo'pol chiqadi.

**Yuz kiritiladigan YAGONA joy — «Sozlamalar → Xodimlar yuzlari»**
(`?tab=faces`, `StaffFacesCard`). Yuz xodimniki va bir marta kiritiladi;
uni ikki MUSTAQIL funksiya ishlatadi — yuz orqali kirish va davomat. Avval
ro'yxat «Yuz orqali kirish» tabining ICHIDA edi: faqat davomatni yoqqan
korxona yuz kiritish uchun o'chiq turgan boshqa funksiya sahifasiga
yuborilardi (foydalanuvchi: «juda chalkash — bular mustaqil funksiyalar»).
Ro'yxatning ikkinchi nusxasi boshqa tablarga QO'YILMAYDI, lekin **yuz
ko'ringan joyning O'ZIDA ochiladi** (`useStaffFace`: ko'rish, kiritish /
almashtirish, o'chirish — oynalari bilan bitta hook). Davomat jadvalidagi
«Yuz» katagi shuni ishlatadi: «Kiritilgan» bosilsa menyu (rasmni ko'rish /
almashtirish / o'chirish), «Yuzni kiritish» bosilsa darhol kamera oynasi.
Oraliq variantda u yerda faqat boshqa tabga havola edi; foydalanuvchi:
«kiritilgan yuzni o'sha joyning o'zida ko'rmoqchi bo'ladi-ku». Yuz holati
ko'rsatiladigan yangi joy yozsang `useStaffFace` ni ishlat — o'z oynangni
yozma (rozilik, kesh va xabar qoidalari ajralib ketadi). «Yuz orqali
kirish» tabi esa qadamlarda holatni ko'rsatib, ro'yxatga havola beradi
(`FACES_TAB_HREF`). Kesh kalitlari umumiy
(`face-staff.ts`); yuz o'zgarsa davomat so'rovlari ham yangilanadi.

**Xodimlar ro'yxatida — faqat sozlama YOQILGANDA.** Yuzi yo'q xodim kira
olmaydi, ya'ni bu HISOB holati: «Hisob» ustunida «Ochiq» o'rniga qizil
«Kira olmaydi — yuzi yo'q» (bosilsa yuz kiritish oynasi, `useStaffFace`),
filtrda «Yuzi kiritilmagan» (`isActive=no_face`). `GET /users` `faceMissing`
ni faqat `faceLoginRequired` korxonada yuboradi. Alohida «Yuz» ustuni
ATAYLAB yo'q: jadval allaqachon sig'maydi, ko'p korxonada yuz umuman
ishlatilmaydi, faqat davomat yoqilganda esa yuzsiz xodim kira oladi.

**UI:** «Sozlamalar → Yuz orqali kirish» (`FaceLoginSettingsTab`) —
o'chirgich, qadamlar va rad etilgan urinishlar. Yoqishdan oldin nechta
xodimning yuzi kiritilmagani QADAMLARDA ko'rinib turadi. Yoqilgach mijoz o'zi chiqib ketadi (server
rad etishini kutmaydi). **Mobilda faqat KIRISH** (ikki surat, tizim
kamerasi — `expo-image-picker`, jonli oyna uchun yangi native modul
qo'shilmagan); yuz kiritish va sozlama web'da. Web va mobil ulashadigan
sof qatlam: `frontend/src/modules/face-auth/face-login.ts`.

Guardlar: `modules/face-auth/face-rules.spec.ts` (hukmning har shoxi,
modelsiz), `modules/face-auth/face-login-flow.spec.ts` (aylanib o'tish
yo'llari manba matnidan: token bitta joyda, belgi uzatiladi, yuzsiz token
rad etiladi, rasm diskka yozilmaydi), frontend
`modules/face-auth/face-login.spec.ts` (ikkala mijoz sinovni hal qiladi,
kadr ko'zgulanmaydi, rozilik).

## Qurilma sessiyalari — parol o'zgarsa boshqalar CHIQADI

Ilgari token faqat imzo bo'yicha tekshirilardi: parol o'zgargandan keyin
ham ikkinchi qurilma token muddati (7 kun) tugaguncha ishlayverardi.
Foydalanuvchi buni «parol o'zgarsa profildan chiqib ketmayapti» deb
ko'rsatgan. Endi har kirish — `user_sessions` qatori, tokenda `sid`, va
`JwtStrategy` har so'rovda qator yopilmaganini tekshiradi.

**Qachon yopiladi** (`SessionRevokeReason`):
- o'zi parolni o'zgartirdi — JORIY qurilmadan boshqasi (`exceptSessionId`);
- SMS bilan tiklandi, rahbar/platforma yangi parol berdi — HAMMASI;
- hisob bloklandi yoki ishdan bo'shatildi — HAMMASI (aks holda qayta
  ochilganda o'g'irlangan eski sessiya tirilardi);
- qo'lda: «Chiqish», «Chiqarish», «Boshqa qurilmalardan chiqish».

**Yopish UCH narsani birga qiladi** (`SessionsService.close`), aks holda
«chiqarildi» yarim bo'lardi: qator + tekshiruv keshi (keyingi so'rov
DARHOL 401, 30 soniya kutilmaydi); ochiq SSE oqimiga `session_revoked`
yuboriladi va u uziladi (ekran login'ga o'tadi); shu sessiya ro'yxatdan
o'tkazgan push token o'chadi (chiqarilgan telefon xabar olmasin).

**Eski tokenlar (`sid` siz)** — `users.legacy_tokens_invalid_before` dan
oldin imzolangani rad etiladi. Joriy token eski bo'lsa parol o'zgarganda
u ham yopiladi, shuning uchun `changePassword` shu qurilmaga yangi token
qaytaradi va mijoz uni SAQLAYDI. Eski tokenlar muddati o'tgach ustun
ortiqcha bo'ladi.

**Birinchi kirish — «yangi qurilma» EMAS.** `users.first_login_at`
atomar yoziladi (`markFirstLogin`); birinchi kirishda rahbarga
`security_first_login` («Xodim birinchi marta kirdi») boradi, «Yangi
qurilmadan kirish» esa faqat ilgari kirgan odamga. Ilgari oldingi kirish
topilmasa ham «yangi qurilma» ogohlantirishi ketardi. Xodimlar ro'yxatidagi
«Faollik» ustuni «Hali kirmagan» (sariq, «Hisob ochilgan: …») ni «uzoq
vaqt kirmagan» dan ajratadi (`hasNeverSignedIn`, web va mobil).
Migratsiya `1792560000000-UserFirstLogin` mavjud xodimlarni jurnal,
sessiya va oxirgi faollikdan to'ldiradi.

**«Bitta akkaunt — bitta qurilma» cheklovi ATAYLAB YO'Q** (foydalanuvchi
bilan kelishilgan): rahbar kompyuter va telefonni birga ishlatadi, xodim
telefon almashtirsa bekordan chiqib ketardi. Bitta login bilan bir nechta
odam ishlashi «Faol qurilmalar» ro'yxatida ko'rinadi, rahbar o'zi chiqaradi.
Kerak bo'lib qolsa — «bitta web + bitta telefon» shaklida.

**Profil boshqa qurilmalarga DARHOL yetadi.** Mijoz profilni (ism, rasm,
korxona nomi) token bilan birga O'Z xotirasida saqlaydi va uni serverdan
qayta so'ramasdi: bir qurilmada rasm almashtirilsa, ikkinchisida eski rasm
keyingi kirishgacha turardi (foydalanuvchi topgan). Endi `updateProfile`,
rasm qo'yish va o'chirish `announceProfile` → oqimga `{ kind: 'profile' }`
yuboradi (ma'lumotsiz — faqat «qayta so'ra»), mijoz `GET /auth/me` bilan
yangilaydi (web `useRealtimeStream`, mobil `use-realtime-stream`). Zaxira:
web sahifa ochilganda va oynaga qaytilganda ham so'raydi (daqiqada ko'pi
bilan bir marta) — oqim uzilgan payt va korxona logotipi shu bilan
ushlanadi. Profilni o'zgartiradigan yangi yo'l yozsang `announceProfile`
ni chaqir.

**Qoidalar:**
- Parolni almashtiradigan yangi yo'l yozsang `sessions.revokeAll(...)` ni
  chaqir (guard `\w+.passwordHash =` dan keyin shuni qidiradi).
- Token beradigan har joy `signToken(user, sid, face)` — `sid` UZATILADI
  (profil/avatar qayta beradi), aks holda qurilma ro'yxatdan «yo'qoladi».
- Yangi SSE ulanishi sessiya kanaliga ham obuna bo'lsin.

UI: web «Sozlamalar → Qurilmalar» (`?tab=devices`) va xodim sahifasidagi
«Faol qurilmalar» (faqat rahbar) — bitta komponent `ActiveSessionsCard`;
mobil `app/settings/devices.tsx`. Umumiy qatlam `modules/sessions`
(qurilma nomi `describeSession`). Mobil kirishda `clientPlatform` va
`deviceName` yuboradi — RN brauzer User-Agent'ini bermaydi.
Guard: `modules/auth/session-revoke.spec.ts`.
