---
name: cleanet-copy
description: Cleanet'da foydalanuvchiga ko'rinadigan HAR QANDAY matnni yozish yoki tekshirish qoidalari — bildirishnoma (ichki, Telegram, push, SMS), mijoz botidagi xabar va tugma, interfeys yorlig'i, izoh (InfoCallout), xato xabari, bo'sh holat, sozlamalardagi misol. Yangi xabar qo'shishda, mavjud matnni o'zgartirishda yoki «matn yaxshi yozilmagan», «tushunarsiz», «content» degan shikoyatda ishlat.
---

# Cleanet matn qoidalari

Matn — interfeysning bir qismi. Foydalanuvchi uni o'qib, **nima bo'lganini,
o'ziga nima qilish kerakligini va nega** darhol tushunishi kerak. Har qoida
real shikoyatdan chiqqan (CLAUDE.md da tarixi bor).

## 0. Yozishdan oldin uch savol

1. **Bu o'quvchi uchun YANGILIKmi?** Mijoz gilamni o'zi bergan — «sexga qabul
   qilindi» unga yangilik emas. Hozirgina kelishilgan muddat haqida o'sha
   kuni eslatma — shovqin. Yangilik bo'lmasa, xabar YO'Q.
2. **Rahbar hal qilmagan narsani olib ketmaydimi?** Nomuvofiqlik, taxminiy
   summa (o'lchanmagan buyum), tekshirilmagan holat mijozga bormaydi.
3. **Kim o'qiydi — bajaruvchimi, kuzatuvchimi, mijozmi?** Ularga BIR XIL
   matn yuborilmaydi (pastda).

## 1. Har xabar uch savolga javob beradi: KIM, QANCHA, KIMGA

- **Kim qildi** — LAVOZIM + ISM: «Haydovchi Bekzod Ergashev». Tartib
  ataylab: avval bosqich, keyin ism.
- **Qancha** — pul doim aniq raqam bilan: «To'lanadi: 268 000 so'm».
- **Qaysi mijoz / buyurtma** — `#25`, mijoz ismi faqat YORLIQ bilan:
  `Mijoz: Sardor Rahimov` (yolg'iz ism «bu kim?» savolini tug'diradi).
  Son ham yorliq bilan: «Buyumlar soni: 3 ta», «3 ta buyum» emas.

«Haydovchi buyurtmani qabul qildi» — foydasiz: korxonada o'nlab haydovchi bor.

## 2. Sarlavha va tana

- **Sarlavha — nima BO'LDI** (bitta holat). Tana — tafsilot va KEYINGI QADAM.
- Sarlavhadagi so'z tanada TAKRORLANMAYDI («…rahmat!» + «Rahmat!» — yo'q).
- Boshqa xodimning ishi haqida — aktyor sarlavhada ega bo'ladi
  («{{actor}} to'lovni qabul qildi»). O'quvchining o'z vazifasi haqida —
  sarlavha buyruq, aktyor tanada («{{actor}} tayinladi»).
- **Buyruq faqat BAJARUVCHIGA.** Kuzatuvchiga (rahbar/operator) alohida
  `_watch` varianti: buyruqsiz yoki uning O'Z amali bilan («Haydovchi
  tayinlang»). Rahbarga «O'zingizga oling» deb yozilmaydi.
- Buyurtma darajasidagi xabarda aktyor yo'q («Buyurtma tayyor» — oxirgi
  buyumni qadoqlagan odam butun buyurtmani qadoqlamagan).

## 3. Mijozga (korxona boti, SMS)

Shakl — `telegram-copy.ts` / `notifyCustomer`:

```
🧺 <Korxona>

✅ <b>#2 buyurtmangiz yakunlandi — qarz qoldi</b>      ← BITTA emoji, sarlavhada

│ Jami: <b>280 000 so'm</b>                             ← faktlar KARTADA
│ To'landi: <b>20 000 so'm</b>                             (`customerFacts` → fact/card)
│ Qarz: <b>260 000 so'm</b>
│ To'lash muddati: <b>20-oktabr (ertaga)</b>

Qarzni muddatigacha to'lashingizni so'raymiz.         ← keyingi qadam (`note`)
Qarz holati — «💳 Hisobim» bo'limida.
```

- Fakt: `Yorliq: <b>qiymat</b>` — ko'z qiymatga tushadi. Qatorlarga emoji
  qo'yilmaydi (`iconLine`/`iconBullet` mijoz matnida YO'Q).
- **Pul, sana, muddat aytilmasa — xabar yarim.** Qarz bo'lsa: jami,
  to'langan, qarz VA muddat. Yo'lda: to'lanadigan summa (pulni tayyorlasin).
- Sana kun bo'yicha kelishilgan bo'lsa — SOATSIZ: `formatBusinessDay`
  («20-oktabr (ertaga)»). `formatBusinessDate` soat qo'shadi («Ertaga 05:00»).
- Har matn IKKI tilda: `{ uz, ru }` va `L('…', '…')`; faktlar har tilda
  ALOHIDA yig'iladi (valyuta «so'm/сум», sana ham tilga bog'liq).
- Mijozga ichki atama yozilmaydi («PENDING», «havola reconcile») — u
  ko'radigan nom: tugma nomi `cbtn('ACCOUNT')` → «💳 Hisobim».
- Tugmalar qisqa, qatorda ko'pi bilan 2 ta, ekranda BITTA yashil asosiy
  harakat (`style: 'success'`).
- SMS — bitta qator, o'zbekcha, faktlar vergul bilan, oxirida nuqta.
- Mijoz matnida tutuq belgisi `‘` (o‘, g‘, to‘lov) — butun bot shunday.
  Oddiy `'` bilan yozilgani bir xabarda aralashib qoladi («To'lanadi:
  … so‘m»).
- Sarlavha oxirida nuqta yo'q. Bitta tushuncha — bitta so'z: joyida
  yuvishda mijozga doim «yuvuvchi» (ru «мойщик», en «washer»; «usta» rahbar
  qarori bilan olib tashlangan, 2026-11-23).
- Xodim telefoni mijozga FAQAT «yo'lga chiqdi / yo'lda» xabarida
  (haydovchi yoki yuvuvchi, `comingFacts`) — rahbar qarori: kelayotgan odam
  bilan mijoz to'g'ridan-to'g'ri gaplashsin. Boshqa xabarlarda faqat ism.

## 4. Xodimga (ichki bildirishnoma, Telegram, push)

- Tana — `·` bilan ajratilgan faktlar: summa · usul · `Mijoz: …` · keyingi
  qadam. Frontend bo'sh qismni o'zi tashlaydi — har kombinatsiyaga kalit
  yozma.
- **Xom qiymat yubor, tayyor matn emas:** `amount` (raqam), `method: 'cash'`
  (kod). Nom va format frontendda, o'quvchi tilida.
- **Valyuta so'zi FAQAT shablonda** (`{{amount}} so'm`). Rendererda
  `formatMoney` ishlatilmaydi — «so'm so'm» chiqadi.
- Son 0 bo'lsa parametr yuborilmaydi («0 ta buyum» chiqmasin).
- **Raqamlar HODISADAN** (`event.metadata`, `metaNum`), buyurtma qatoridan
  emas — u commit bo'lmagan bo'lishi mumkin.
- Muddat sutkadan oshsa — kun bilan: «1 kun 15 soat», «39 soat» emas.

## 5. Interfeys matni (web va mobil)

- **Avval XULOSA so'z bilan, raqamlar — uning isboti.** «50 000 so'm kam
  chiqdi», ostida «Bo'lishi kerak edi …, sanaldi …». Raqamlar to'ri
  odamga «menga nima qilish kerak?» degan javobni bermaydi.
- **Holat ROST bo'lsin.** Ochiq havola «to'lov kutilmoqda» EMAS («Mijoz botda
  havolani ochgan — hali to'lamagan»). Bajarib bo'lmaydigan tugma
  ko'rsatilmaydi.
- **Sozlanadigan amalda ROL NOMI yozilmaydi.** «Qadoqlovchi omborga
  qo'yadi» — korxonaning yarmida yolg'on. Rolsiz: «Buyurtma omborga
  joylashtirilishi kutilmoqda».
- **Tizimning O'Z atamasi.** Ekranda «Kechish» bo'lsa, matnda ham
  «kechish» («kechirim» emas). Sahifa va tugma nomlari `«...»` ichida va
  aynan menyudagidek.
- **Buyurtma nomidan yoz, buyum nomidan emas** — javob buyurtma darajasida
  bo'lsa («Buyurtma omborda»).
- Inson birliklari: «1 soat 51 daqiqa» (`durationText`), joy — xaritada.
- Izoh/ogohlantirish — faqat `InfoCallout` (oynada o'zi ixcham).
- Izoh qisqa: BITTA qator. «Izoh ko'payib ketgan» — tez-tez eshitiladigan
  shikoyat. Tushuntirish kerak bo'lsa — «Qanday ishlaydi?» varag'iga.
- Bo'sh holat — nol kartalar emas, bitta jumla.

## 6. Tarjima va texnik qoidalar

- Yangi kalit **to'rtala tilda**: `frontend/src/i18n/locales/{uz-latn,uz-cyrl,ru,en}.ts`.
  Kalitni to'g'ri obyektga qo'y — satr boshi bilan izla (`^  section: {`),
  aks holda ichkaridagi bir xil nomli obyektga tushib qoladi.
- `t()` da `defaultValue` YO'Q — topilmasa kalitning o'zi chiqadi.
- Bildirishnoma: kalit `NOTIFICATION_MESSAGE_KEYS` ga, tur `TOPIC_BY_TYPE`
  ga, misol `notification-topics.ts` → `examples` (+ to'rt tilda
  `notificationSettings.examples.<id>`), kuzatuvchi nusxasi `addWatchers`
  va `WATCH_LEVEL_BY_TYPE`.
- Jurnal hodisasi matni: `describeOrderActivity` + to'rt tilda
  `orderDetail.activity.*` va `auditHub.orders.activity.*` + ikonka.

## 7. Tekshirish

- **Ko'rib tekshir.** Bot xabarini render qilib chiqar (vaqtinchalik spec
  bilan `router.resolve(...)` → `outbound[0].text` va `meta.textRu`),
  ekranni headless suratga ol. Koddan «tushunarli»ligini bilib bo'lmaydi.
- Guardlar: `npm test` (backend: `notification-messages-coverage`,
  `notification-topics-coverage`, `notification-customer-journey`,
  `telegram-customer-copy`), `mobile: npm run check:i18n`.

## Tekshiruv ro'yxati (yozib bo'lgach)

- [ ] O'quvchi uchun yangilikmi? Takror emasmi?
- [ ] Kim / qancha / kimga — hammasi bormi, yorliq bilan?
- [ ] Sarlavha = nima bo'ldi; tana = tafsilot + keyingi qadam; takror so'z yo'q?
- [ ] Buyruq faqat bajaruvchiga? Rol nomi sozlanadigan amalda yo'qmi?
- [ ] Pul aniq, sana kerakli shaklda (kun yoki soat bilan)?
- [ ] Ikki tilda (bot) / to'rt tilda (interfeys)?
- [ ] Holat rostmi — matn haqiqatda bo'layotgan narsani aytadimi?
- [ ] Ko'rib tekshirildimi?
