# SmartWash mobil ilova — yo'riqnoma

Expo (SDK 54) + React Native 0.81 + expo-router. **Kod yozishdan oldin
aynan shu versiya hujjatini o'qing:** https://docs.expo.dev/versions/v54.0.0/

## Stek

| Qatlam | Tanlov | Nega |
| --- | --- | --- |
| Navigatsiya | `expo-router` (fayl asosida) | Marshrutlar web bilan bir xil yozilgan — deep link va AI havolalari ikkala platformada ishlaydi |
| Uslub | NativeWind v4 (Tailwind) | Web'dagi token nomlari (`bg-card`, `text-muted-foreground`) aynan ishlaydi; runtime hisob-kitob yo'q |
| Ma'lumot | `@tanstack/react-query` | Web bilan bir xil kesh kalitlari — ulashilgan hooklar o'zgarishsiz ishlaydi |
| Varaqlar | RN `Modal` (`~/components/ui/Sheet`) | Pastdan chiqadigan varaq. `@gorhom/bottom-sheet` bu ilovada umuman ochilmagani uchun olib tashlandi |
| Ro'yxatlar | `@shopify/flash-list` | Uzun navbatlarda silliq aylantirish |
| Animatsiya | `react-native-reanimated` | Skelet, toast va layout o'tishlari UI oqimini bloklamaydi |
| Diagramma | `react-native-svg` (o'z primitivlarimiz) | Og'ir chart kutubxonasi shart emas; ranglar mavzu tokenlaridan |
| Real vaqt | `react-native-sse` | Brauzerdagi `EventSource` RN'da yo'q; backend SSE endpointi bir xil |
| Push | `expo-notifications` + Expo Push | Ilova yopiq bo'lganda SSE ishlamaydi — xabar tizim banneri orqali |

## Web bilan ULASHILGAN kod (MUHIM)

`frontend/src/modules/*` — domen qatlami: axios chaqiruvlari, zod sxemalari,
tiplar va react-query hooklari. Unda DOM ham, react-router ham yo'q, shuning
uchun React Native'da o'zgarishsiz ishlaydi va **nusxa ko'chirilmaydi**.
Metro aliaslari `metro.config.js` da, TypeScript aksi `tsconfig.json` da.

| Import | Qayerdan keladi |
| --- | --- |
| `@/modules/*` | `frontend/src/modules` (ulashilgan) |
| `@/schemas/*`, `@/api/types` | `frontend/src` (sof zod/tip) |
| `@/api`, `@/lib`, `@/stores`, `@/i18n`, `@/components` | mobil `src/` (platformaga bog'liq) |
| `~/*` | mobil `src/` |
| `shared-locales/*` | `frontend/src/i18n/locales` (tarjimalar) |
| `lucide-react` | avtomatik `lucide-react-native` ga o'giriladi |

Ulashilgan fayl `react` kabi paketni so'rasa, Metro uni **mobil**
`node_modules` dan oladi — aks holda ilovada ikki xil React bo'lib,
hooklar ishlamay qoladi (`metro.config.js` dagi `resolveRequest`).

**Ikki fayl web'ga bog'langan, ularni import qilmang:**
- `modules/auth/hooks/useAuthMutations.ts` (react-router-dom)
- `modules/notifications/hooks/useRealtimeStream.ts` (import.meta + sonner)

Shuning uchun `@/modules/auth` va `@/modules/notifications` **barellari**
o'rniga chuqur import qiling (`@/modules/auth/api/auth.api`).

## Account shell (profil / sozlamalar)

Bitta model — dublikat yo'q:

| Nuqta | Vazifa |
| --- | --- |
| `AppTopBar` avatar | Settings (Account) |
| `AppTopBar` qo'ng'iroq | Bildirishnomalar — **yagona** kirish |
| «Yana» profil kartasi + Hisob | Settings + **chiqish** |
| Settings | Profil, parol, tema/til, korxona… |

Tema/til faqat Settings da. Bildirishnoma «Yana» ro'yxatida takrorlanmaydi.
Chiqish Settings da emas — faqat «Yana»da.

## Dashboard (bosh sahifa)

Har rol uchun bir xil mobil shakl (web grid 1:1 emas):

1. **Tezkor amal** (CTA) — yangi buyurtma / kassa / vazifalar
2. **E'tibor** — hozir qo'l tegishi kerak bo'lgan ishlar (`AttentionRow`)
3. **Ko'rsatkichlar** — `MetricGrid` da, web'dagi bo'limlar bilan bir xil
   (rahbarda «Moliya» + «Ish jarayoni», haydovchida «Yetkazish shoshilinchligi»)
4. **Mening statistikam** — `MyStatsSection` (operator/kassirda `variant="pay"`)

**Tarkib web bilan bir xil bo'lsin.** `app/(tabs)/index.tsx` dagi rol switch'i
`frontend/src/pages/DashboardPage.tsx` bilan bir xil sakkiz rolni qamraydi va
har rol fayli web'dagi tegishli panel bilan yonma-yon o'qiladi. Web panelga
yangi ko'rsatkich qo'shsangiz, mobil faylga ham qo'shing — aks holda xodim
telefonda boshqa raqam ko'radi.

Maydon xodimida CTA — vazifalar ro'yxati (`TasksHero`), web hero'dagi
tugma bilan bir xil.

**Mobilda web'da yo'q imkoniyat yaratilmaydi.** Ilgari bu yerda qisqa ID
skaneri (kamera + qo'lda kiritish) bor edi — web'da bunday oqim yo'q, ya'ni
bir xodim telefonda boshqacha ishlardi. U olib tashlandi; yangi funksiya
kerak bo'lsa avval web'ga qo'shiladi, keyin mobilga.

**Tuzoq:** `MetricGrid` bolalarni ikkitadan qatorlarga bo'ladi. Fragment
(`<>…</>`) bitta bola sanaladi, shuning uchun u ochib yuboriladi
(`flattenCards`) — shartli kartalar bir ustunga tushib qolmasin.

Pastki panel badge'lari (`useTabBadges`): ish jarayoni / qo'ng'iroq /
kassa / vazifalar — web sidebar navbatlari bilan bir xil manba.

## Menyu — web MENYUSIDAN hosil bo'ladi

`src/lib/role-access.ts` — `frontend/src/lib/role-access.ts` ning
re-eksporti. Ya'ni sidebarga yangi band qo'shilsa, mobilda ham darhol
«Yana» ro'yxatida chiqadi. `src/lib/nav.ts` faqat shundan qaysilari
pastki panelga chiqishini hal qiladi.

**Pastki panelda ko'pi bilan 5 band** (oxirgisi «Yana»). Bu qat'iy chegara:
oltinchisidan boshlab yorliqlar qisqarib o'qilmay qoladi.

## Tarjimalar

Tarjima fayllari web bilan ulashilgan (`frontend/src/i18n/locales`).
Yangi kalit kerak bo'lsa — **to'rtala tilga** qo'shing. Mobil-only matnlar
`mobile.*` bo'limida.

`t()` da `defaultValue` YO'Q: kalit topilmasa ekranga kalitning o'zi chiqadi.
`npm run check:i18n` shuni build oldidan tutib qoladi.

## UI qoidalari

- Ekranlar faqat `~/components/ui` dan komponent oladi. Yangi variant
  yaratmang — mavjudini kengaytiring (loyihaning umumiy qoidasi).
- Tegish maydoni 44pt dan kichik bo'lmasin (`Button`, `ListRow` shunga sozlangan).
- Muhim amaldan keyin haptik (`haptic="success"`) — sexda ekranga qaramay
  ham amal o'tgani sezilsin.
- Qaytarib bo'lmaydigan amal `ConfirmSheet` bilan: mobilda tasodifiy bosish
  ehtimoli sichqonchadagidan yuqori.
- Rang faqat mavzu tokenlaridan (`bg-card`, `text-destructive`). To'q rejim
  o'z-o'zidan ishlaydi.
- **Radius — uch rol, boshqasi yo'q:** konteyner (karta/varaq) `rounded-2xl`
  14px, boshqaruv (tugma/input/chip) `rounded-xl` 12px, kichik ikonka o'rami
  `rounded-lg` 10px, pill (badge/avatar/FAB) `rounded-full`. Ilgari bir ekranda
  beshta har xil burchak bor edi va o'lchamlar web'nikidan ikki baravar yirik
  edi — mobil boshqa mahsulotdek ko'rinardi.
- **Ikonka ustidagi son (`CountBadge ring`)** — badge ikonka o'ramining emas,
  IKONKANING o'ng-yuqori burchagida turadi va panel rangidagi halqa oladi.
  Halqasiz badge fokus pillasi bilan qo'shilib ketadi, o'ram burchagida esa
  ikonkadan uzilib «osilib» qoladi (ikkalasi ham bo'lgan edi).

### Shaffoflik shkalasi (tuzoq)

`bg-primary/12` kabi **5 ga bo'linmaydigan** qiymat standart Tailwind'da
YO'Q — sinf jimgina tushib qoladi va fon shaffof bo'ladi (holat pillalari
oddiy matnga aylanib qolgan edi). `tailwind.config.js` da to'liq 0–100
shkala ochilgan, lekin baribir 5 qadamli qiymatlarni ishlating.

### Ro'yxat ekranining shakli

Web'da jadval + sahifalash bor; mobilda ikkalasi ham ishlatilmaydi (11 ustun
390pt ga sig'maydi, sahifa raqami barmoq uchun mayda). O'rniga cheksiz
aylantirish, lekin `InfiniteList` jadval bergan uchta narsani qaytaradi:
**natija paneli** (nechta topildi + filtrni tozalash), **sana bo'limlari**
(`groupByDate` — Bugun/Kecha/sana) va **chapga surib amal** (`swipeActions`)
+ uzun ro'yxatda «Yuqoriga» tugmasi. Yangi ro'yxat ekranida shu uchtasini
ham berish kerak.


Tartib doim bir xil: `AppTopBar/ScreenHeader` → `SearchField` →
`FilterBar` (sana + qo'shimcha filtrlar + saralash) → `FilterChips`
(asosiy filtr) → `InfiniteList` → `Fab`.

Saralash web'da ustun sarlavhasi bosilishi bilan ishlaydi; mobilda
jadval yo'q, shuning uchun `FilterBar` dagi saralash chipi varaqcha
ochadi (`useListFilters(..., { sort })`). Ustunlar ro'yxati web sahifasi
bilan bir xil bo'lsin — backend `sortBy` qiymatlari umumiy.

- **Yaratish amali sarlavhada emas, `Fab` da.** 390pt ekranda yuqori o'ng
  burchak bosh barmoqdan eng uzoq nuqta. `Fab` qo'ysangiz ro'yxatga
  `hasFab` bering — aks holda oxirgi karta tugma ostida qoladi.
- Filtr holati `useListFilters` da (`~/lib/use-list-filters`). `params`
  shakli web'dagi `useListFilters` bilan bir xil — backend shartnomasi bitta.
- Filtr yoqilgan holdagi bo'sh natija `common.emptyFiltered.*` va
  «tozalash» tugmasi bilan ko'rsatiladi.

### Amal shartlari ikki joyda yozilmaydi

«Bu tugma qachon ko'rinadi» degan shartlar ulashilgan modulda:
`modules/orders/order-actions.ts` → `resolveOrderActions(order, roles)`.
Web sahifasi ham, mobil amallar varag'i ham SHU funksiyani chaqiradi.

Ilgari mobil o'zicha hisoblardi («yopilmagan bo'lsa ko'rsat») va natijada
yuvilmagan buyurtmaga «yopish», qadoqlanmaganiga «yetkazuvchi tayinlash»
taklif qilardi — xodim serverdan xato olardi. Yangi amal qo'shsangiz shartni
o'sha modulga yozing, ekranda emas.

### Web komponentini «tarjima qilmang»

Web'dagi ko'rinishni bir-biriga o'xshatib ko'chirish mobilda ishlamaydi.
Misol: buyurtma tafsilotidagi 10 qadamli gorizontal stepper — 390pt da
yorliqlari sig'maydi, yorliqsiz nuqtalar esa hech nima aytmaydi va tepadagi
holat pillasini takrorlaydi. Mobil variant boshqa savolga javob berishi
kerak: **hozir nima bo'lyapti va keyin nima** — holat nomi, jarayon chizig'i,
«Keyingisi: …» (`OrderStatusCard`). Ma'lumot bir xil, shakl boshqa.

### Sana/vaqt maydonlari

Ekranlarda `@react-native-community/datetimepicker` **to'g'ridan-to'g'ri
ishlatilmaydi** — `DateField` (sana yoki `mode="datetime"`) va `DatetimeField`
(`datetime-local` matn qiymati) bor. Sabab ikkita, ikkalasi ham real xato edi:

- **Android'da `mode="datetime"` yo'q.** Kutubxonada faqat `date` va `time`
  dialoglari bor; `datetime` bersang yopilishda «Cannot read property
  'dismiss' of undefined» bilan ilova yiqiladi. Umumiy komponent Android'da
  sana → vaqt zanjirini imperativ ochadi.
- **iOS'da `display="inline"` picker o'zini yopmaydi.** «Qo'llash» tugmasi
  qo'shilmasa foydalanuvchi undan chiqa olmaydi (7 ta ekranda shunday edi).

### Ohang (tone) plumbingi

`Card tone="destructive"` kartani to'liq bo'yamaydi — chap chetiga rangli
chiziq qo'yadi. Ichidagi `CardHeader` ga `iconTone` ni ham bering, aks
holda qizil kartada yashil ikonka chiqadi.

Bir qatorli ogohlantirish uchun karta emas, **`Callout`** ishlating.

### Android'da yumaloq sirtga soya qo'yilmaydi (tuzoq)

Android tizim soyasi (`elevation`) rangni qabul qilmaydi va yumaloq
burchaklarda **quyuq dog'** qoldiradi. Shuning uchun `shadow.card` va
`shadow.overlay` (toast) Android'da `elevation: 0` — karta 1px chegara bilan
ajraladi (Material 3 «outlined card»). iOS'da rangli yumshoq soya qoladi.
`shadow.float` (doira FAB) va `shadow.bar` (to'g'ri to'rtburchak panel)
qoladi: bu shakllarda artefakt yo'q.

Ikkinchi qoida: soya va kesish bitta View'da bo'lmasin —

- tashqi View — soya + `rounded-*` + fon + chegara (`overflow-hidden` YO'Q)
- ichki View — `overflow-hidden rounded-*`, kesish kerak bo'lgan bola
  (ohang chizig'i, bosilish qatlami) o'sha yerda

Kesish shart bo'lmasa (`MetricCard`) — `overflow-hidden` umuman qo'yilmaydi,
bosilish qatlamining o'ziga `rounded-*` beriladi.

### O'lchamga bog'liq tuzoqlar

- `MetricCard` qiymat shriftini belgilar soniga qarab kichraytiradi
  (`adjustsFontSizeToFit` RN Web'da ishlamaydi). Yorliqqa doim ikki qator
  joy band qilinadi — yonma-yon kartalarda raqamlar bir chiziqda tursin.
  **Pog'onani `MetricGrid` tanlaydi**, karta emas: eng uzun qiymatga mos
  o'lcham hammasiga qo'llanadi, aks holda «37» yonidagi «4 820 000 so'm»
  ikki xil shrift va ikki xil balandlik berardi. Shu sababli **pul va sanoq
  kartalarini bitta gridga aralashtirmang** — aralashsa, sanoqlar ham pul
  o'lchamiga tushib mayda ko'rinadi (platforma panelida ikkita grid).
- `SegmentedControl` 3 tadan ko'p (yoki juda uzun) yorliqda gorizontal
  siljiydigan bo'ladi.
- Pastki panel balandligi ikonka+yorliq+react-navigation'ning 5px'iga
  yetishi shart (`app/(tabs)/_layout.tsx` dagi izohga qarang), aks holda
  yorliq flex bilan siqilib qirqiladi.
- Tab yorliqlari uchun qisqartma `nav.ts` dagi `TAB_LABEL_OVERRIDE` da —
  menyu nomlari o'zgarmaydi.

## Vizual tekshirish

`./scripts/web-preview.sh` ilovani `react-native-web` ga eksport qiladi
(`.expo/web-preview`). So'ng Playwright'da 390×844 oynada ochib suratga
olinadi: statik fayllarni ham, API javoblarini ham `page.route` bilan
berish mumkin (server ko'tarish shart emas). Layout/uslub xatolarini shu
yo'l bilan **ko'rib** tekshiring, taxmin qilmang.

Eslatma: eksport faqat tekshirish uchun — nishon platforma mobil.
`react-native-web` ba'zi narsalarni boshqacha chizadi (masalan `Switch`
thumb rangi), shuning uchun native'ga xos shubhali holatni
`npm run bundle:check` va qurilmada tasdiqlang.

## Real vaqt va push

Ikkalasi bir-birini to'ldiradi, ikkitasi ham `app/_layout.tsx` dagi
`RealtimeBridge` da ulanadi:

- **SSE** (`useRealtimeStream`) — ilova ochiq turganda: o'qilmaganlar soni,
  toast, vazifa ro'yxatlari va operatsiya doskalari yangilanadi. Ilova fonga
  o'tganda ulanish yopiladi (batareya), qaytganda qayta ulanadi va faol
  so'rovlar yangilanadi.
- **Push** (`usePushNotifications`) — ilova yopiq bo'lganda. Token har
  kirishda serverga yuboriladi, chiqishda o'chiriladi: bir telefonga boshqa
  xodim kirsa, oldingisining xabari unga tushmasligi kerak.
- Ilova old planda bo'lganda push banneri **ko'rsatilmaydi** — u yerda
  allaqachon SSE toast'i bor (`setNotificationHandler`).
- Deep link: `data.url` (web bilan bir xil), zaxira `orderId` /
  `customerId` (`notification-href.ts`). SSE toast bosilsa ham shu yo'lga
  o'tadi.

Backend tomoni: `NotificationChannel.PUSH`, `channels/push.channel.ts`,
`user_push_tokens` jadvali. Push mavzu sozlamasiga bo'ysunadi — korxona uni
«Sozlamalar → Bildirishnomalar» dan o'chira oladi.

## Buyruqlar

- `npm start` — Metro
- `npm run check` — i18n guard + TypeScript
- `npm run bundle:check` — iOS va Android bundle'ini haqiqatan yig'ib ko'radi
  (alias va Hermes muammolari shu yerda chiqadi)
