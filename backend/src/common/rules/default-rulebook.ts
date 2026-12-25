import { UserRole } from '../enums';
import { COMPANY_ACTIONS } from '../permissions/action-permissions';
import type { RuleTemplateSection } from './rulebook';

/**
 * Ichki tartib-qoidalarning STANDART shabloni.
 *
 * Bazaga seed qilinmaydi: sozlanmagan korxonada `company_rule_sections`
 * bo'sh turadi va o'qishda aynan shu matn qaytadi. Korxona bo'limni
 * tahrirlasa — faqat o'sha bo'lim bazaga tushadi.
 *
 * ── MATN QOIDALARI ─────────────────────────────────────────────────────
 *
 * 1. **Tizimning O'Z atamasi bilan yozing.** Ekranda «Kechish» bo'lsa,
 *    qoidada ham «kechish» bo'lsin — «kechirim» emas. Xodim qoidani o'qib,
 *    tugmani ekrandan darhol topishi kerak. Sahifa va tugma nomlari
 *    «qo'shtirnoq» ichida beriladi.
 *
 * 2. **Sozlanadigan amalning ROL NOMINI yozmang.** «Qadoqlovchi omborga
 *    qo'yadi» — korxonaning yarmida yolg'on: omborga kim qo'yishi
 *    `WAREHOUSE_DISPATCH` sozlamasidan keladi. Bunday bo'lim ikkinchi
 *    shaxsda («siz») yoziladi. Bo'lim AYNAN o'sha rolga atalgan bo'lsa
 *    (`roles: [WASHER]` → «yuvuvchi») nomlash mumkin — u yerda rol
 *    sozlanmaydi. Guard: `default-rulebook.spec.ts`.
 *
 * 3. **Oqibatini ayting.** «Belgilang» yetarli emas: xodim nima uchun
 *    belgilashini bilsin (ish haqi, KPI, jarima, mijozga aytilgan muddat).
 */
export const DEFAULT_RULEBOOK: RuleTemplateSection[] = [
  {
    key: 'general',
    title: 'Umumiy ish tartibi',
    body: `Bu bo'lim korxonadagi barcha xodimlarga taalluqli.

## Ish vaqti
- Ish boshlanishidan **10 daqiqa oldin** ish joyida bo'ling: smenani qabul qiling va ish joyini tekshiring.
- Kechikish yoki kelolmaslik ehtimoli bo'lsa, bilgan zahotingiz rahbarga xabar bering. Kechikkandan keyin aytilgan sabab kechikishni oqlamaydi.
- Kun boshida **«Mening vazifalarim»** sahifasini oching: sizga biriktirilgan ishlar va muddati o'tganlari o'sha yerda, tepada turadi.
- Smena oxirida ish joyini keyingi smenaga tayyor holda qoldiring.

## Tashqi ko'rinish
- Ish kiyimi toza va butun bo'lsin.
- Mijoz ko'radigan joyda (qabul, yetkazish, mijoz manzili) tashqi ko'rinish korxonaning yuzi hisoblanadi.

## Ish joyidagi tartib
- Shaxsiy telefon ish jarayonini to'xtatmasin. Zarur qo'ng'iroqni tanaffusda qiling.
- Tsexda chekish, spirtli ichimlik va ularning ta'siri ostida ishga kelish **qat'iyan taqiqlanadi**.
- Ish joyidan uzoq vaqtga ketsangiz, ishingizni kim davom ettirishini rahbar bilan kelishing.

## Hisob va parol
- Har bir amal uni bajargan odam nomidan yozilishi kerak. **Boshqa xodimning hisobiga kirib ish qilmang** va o'z parolingizni hech kimga bermang.
- Ish joyidan ketayotganda hisobingizdan chiqing — ochiq qolgan hisobda boshqa odam qilgan amal sizning nomingizga yoziladi.
- Korxonada yuz orqali kirish yoqilgan bo'lsa, tizimga kirishda parol bilan birga **yuzingiz ham tekshiriladi**. Yuzi kiritilmagan xodim kira olmaydi — bunday holda rahbarga murojaat qiling.`,
  },
  {
    key: 'conduct',
    title: 'Mijoz bilan muomala',
    body: `Mijoz bilan har qanday aloqada siz butun korxona nomidan gapirasiz.

- Salomlashing, o'zingizni tanishtiring va nima qilayotganingizni tushuntiring.
- **Narx haqida o'zingizdan gapirmang.** Narx xizmat katalogidan olinadi va uni ish joyida o'zgartirib bo'lmaydi.
- **Muddat haqida o'zingizdan va'da bermang.** Gilam qachon tayyor bo'lishi — buyurtmadagi **«Tayyor bo‘lish muddati»**, olib borish vaqti esa mijoz bilan alohida kelishiladi. Mijoz bilan boshqa sana kelishilsa, u tizimda ham o'zgartirilishi shart, aks holda buyurtma «kechikkan» bo'lib qoladi.
- **Chegirma va kechish — sizning qaroringiz emas.** Qoldiqni kechish tizimda alohida amal va u limitdan oshsa tasdiqqa yuboriladi. Og'zaki «qo'ying, kerak emas» degan gap tizimda mavjud emas.
- Mijoz sifatdan norozi bo'lsa, bahslashmang: shikoyatni to'liq eshiting va rahbarga yetkazing. Qayta yuvish uchun mijozdan **qo'shimcha haq olinmaydi**.
- Mijoz oldida hamkasb, boshqa mijoz yoki korxona haqida salbiy gapirmang.
- Mijozning telefon raqami, manzili va buyurtma ma'lumotlari **maxfiy**. Ularni tashqariga chiqarish ishdan bo'shatishga olib keladi.`,
  },
  {
    key: 'item_care',
    title: "Buyumga ehtiyot bo'lish",
    body: `Mijozning buyumi — bizga ishonib topshirilgan omonat. Uning yo'qolishi yoki shikastlanishi korxona zarari va aybdor xodimning javobgarligi bilan tugaydi.

## Saqlash
- Buyumni **hech qachon polga tashlab qo'ymang**: faqat belgilangan joyga, javonga yoki taxtaga qo'ying.
- Har bir buyumning tizimda o'z qisqa kodi bor (masalan **1055-1**). Kod ko'chib tushsa yoki o'chib ketsa, darhol qayta yopishtiring — kodsiz buyum kimniki ekani noma'lum bo'lib qoladi.
- Har bosqichda buyum qayerga qo'yilganini tizimda ko'rsating. **Joyi yozilmagan buyum — yo'qolgan buyum bilan barobar.**

## Nuqson
- Buyumdagi mavjud nuqson (yirtiq, dog', rang ketishi, eskirish) **ishni boshlashdan OLDIN** qayd etiladi: **«Nuqson kiritish»** tugmasi orqali rasm va izoh bilan.
- Qayd etilmagan nuqson keyin bizning aybimiz bo'lib qoladi — chunki uning oldindan bor ekaniga hech qanday dalil bo'lmaydi.
- Ishlov paytida buyum shikastlansa, yashirmang: darhol to'xtating va rahbarga xabar bering. O'z vaqtida aytilgan shikast — hodisa, yashirilgani — intizomiy buzilish.

## Buyum topilmasa
1. Avval o'z joyingizni, yaqin javonlarni va o'sha buyurtmaning boshqa buyumlari turgan joylarni tekshiring.
2. Topilmasa buyumni tizimda **«Yo'qolgan deb belgilash»** bilan qayd eting — shundan keyin qidiruv butun korxona bo'ylab boshlanadi va rahbar xabardor bo'ladi.
3. Buyum keyin topilsa **«Topildi»**ni bosing: buyum aynan o'zi turgan bosqichga qaytadi va ish davom etadi.

Yo'qolgan buyum uchun mijozdan haq olinmaydi. Xodimning aybi aniqlansa, **«Buyum yo'qolgan»** turidagi jarima yoziladi.`,
  },
  {
    key: 'system_use',
    title: 'Tizimda ishlash tartibi',
    body: `Tizimdagi yozuv — korxonaning yagona xotirasi. Bajarilgan ish tizimda belgilanmasa, u bajarilmagan hisoblanadi.

## Har amalni O'Z VAQTIDA belgilang
- Ishni boshlaganda va tugatganda tegishli tugmani darhol bosing — smena oxirida bir yo'la emas.
- Kechikkan belgi uch narsani buzadi: mijozga aytilgan muddatni, sizning **«Hisobim»**dagi hisobingizni va **«Natijalarim»**dagi ko'rsatkichlaringizni.
- **Bajarmagan ishni «bajarildi» deb belgilamang.** Bu ish haqi hisobiga ta'sir qiladi va intizomiy javobgarlikka olib keladi.

## Xato qilsangiz
- Ko'p amallarning bekor qilish tugmasi bor (masalan **«Yuvishni bekor qilish»**, **«Qadoqlashni bekor qilish»**, **«Topshirishni bekor qilish»**). Xato bosilganini sezsangiz darhol bekor qiling.
- Bekor qilib bo'lmaydigan holatda rahbarga ayting. **Xatoni yashirishga urinmang** — har bir amal kim va qachon bajargani bilan jurnalga yoziladi, tuzatish esa izi bilan birga qoladi.

## Kuzatib boring
- Bildirishnomalarni kun davomida tekshiring: sizga tegishli yangi vazifa va eslatma o'sha yerdan keladi.
- **«Natijalarim»** — sizning ishingiz va ko'rsatkichlaringiz, **«Hisobim»** — shu ishdan hisoblangan haq, mukofot va jarimalar. Raqamda xatolik ko'rsangiz, darhol rahbarga ayting.`,
  },
  {
    key: 'pickup',
    title: 'Buyumni olib kelish',
    body: `Ish **«Mening vazifalarim» → «Olib kelish»** bo'limida boradi. Buyurtma bosqichma-bosqich siljiydi: Biriktirilmagan → Menga biriktirilgan → Yo'lda → Mashinada → Tsexga qabul qilingan.

1. **«Vazifani olish»** — biriktirilmagan buyurtmani o'zingizga oling yoki sizga biriktirilganini boshlang. Mijozga qo'ng'iroq qilib borish vaqtini tasdiqlang.
2. **«Yo'lga chiqishni tasdiqlash»** — manzilga jo'naganingizda bosing.
3. Manzilda buyumlarni mijoz bilan **birga sanang** va o'sha yerda tizimga kiriting: xizmat turi, soni va kerak bo'lsa o'lchami. O'lchamni bo'sh qoldirsangiz, tsexda o'lchanadi.
4. Nuqsonli buyumni mijozning o'zi ko'rib turganda **«Nuqson kiritish»** orqali rasmga oling.
5. **«Mashinaga oldim»** — buyumlar yuklangach bosing. Shu paytdan buyum sizning javobgarligingizda.
6. Tsexga yetib borgach **«Tsexga topshirish»**ni bosing.

## Topshirish ikki tomonlama
Siz tugmani bosganingiz bilan mas'uliyat o'tmaydi: buyurtma **«Mashinada»** ro'yxatingizda «qabul tasdiqlashi kutilmoqda» belgisi bilan qoladi va **tasdiqlangunicha buyum sizda hisoblanadi**. Xato bosilgan bo'lsa **«Topshirishni bekor qilish»** bor.

## Qolgan qoidalar
- Mashinada buyum ochiq, ho'l yoki iflos joyda turmasin.
- Bir reysda bir nechta buyurtma bo'lsa, ularni aralashtirmang — har buyurtma alohida to'plamda qolsin.
- Mijoz oldindan to'lov bersa, **«Avans qabul qilish»** orqali kiriting. Naqd olingan pul **«Kassaga topshirish»** ro'yxatingizga tushadi.
- Mijoz uyda bo'lmasa yoki topshirishdan voz kechsa, o'zingizcha qaror qilmang — rahbarga xabar bering.`,
    roles: [UserRole.DRIVER],
  },
  {
    key: 'intake',
    title: 'Tsexga qabul qilish',
    body: `Qabul — buyum uchun javobgarlik tsexga o'tadigan nuqta. Siz tasdiqlamaguningizcha buyum olib kelgan odamning zimmasida turadi, tasdiqlaganingizdan keyin — tsexning.

Ish **«Tsexga qabul»** sahifasida boradi.

1. Buyumlarni ro'yxat bo'yicha **bittalab sanab** qabul qiling.
2. Har bir buyumning holatini ko'zdan kechiring; yangi nuqson ko'rsangiz rasm va izoh bilan qayd eting.
3. Sozlamada so'ralsa, buyurtma tsexning qaysi joyiga qo'yilganini kiriting.
4. Hammasi to'g'ri bo'lsa qabulni tasdiqlang — buyumlar yuvish navbatiga tushadi.

## Ro'yxat mos kelmasa
- **Ro'yxatda bor, lekin kelmagan buyum** → **«Kelmadi»** deb belgilang. Bu buyumni o'chirish EMAS: yozuv tarixda qoladi va xabar birinchi navbatda **olib kelgan haydovchiga** boradi — buyum hali mashinada bo'lishi mumkin. Topilsa, u aynan qabul kutish holatiga qaytariladi.
- **Ro'yxatda yo'q, lekin kelgan buyum** → uni qo'shing: xizmat turi va sonini ko'rsating. Narx katalogdan olinadi, o'lcham ixtiyoriy.

**Nomuvofiqlikni hech qachon o'chirish bilan hal qilmang.** Buyumning kelmagani uch xil ma'no berishi mumkin — noto'g'ri yozilgan, yo'lda yo'qolgan yoki mijoz qaytarib olgan. Qaysi biri ekanini qabulda aniqlab bo'lmaydi, shuning uchun sizning vazifangiz — **xabar berish**, qaror rahbarniki.`,
    action: COMPANY_ACTIONS.INTAKE_CONFIRM,
  },
  {
    key: 'washing',
    title: 'Yuvish',
    body: `Ish **«Mening vazifalarim»**dagi yuvish navbatida boradi: **«Yuvishni boshlash»** → **«Yuvildi deb belgilash»**.

## Boshlashdan oldin
- Buyum kodini va xizmat turini tekshiring: noto'g'ri rejim buyumni butunlay yaroqsiz qilishi mumkin.
- O'lcham kiritilmagan bo'lsa, uni yuvishni boshlashda kiriting — narx shundan hisoblanadi.
- Rang beradigan buyumni oq va och rangli buyum bilan birga yuvmang.

## Ish paytida
- Kimyoviy vositalar belgilangan me'yorda ishlatiladi. Me'yordan ortiq solish buyumga ham, uskunaga ham zarar yetkazadi.
- Uskuna nosozligini darhol xabar qiling va nosoz uskunada ishlashda davom etmang.

## Jamoa bo'lib ishlash
Bitta buyumni bir necha yuvuvchi yuvishi mumkin: yordamchi **«Yuvishga qo'shilish»** so'rovini yuboradi, buyumning asosiy yuvuvchisi tasdiqlaydi va **ish haqi ulushi teng bo'linadi**. Birga ishlagan bo'lsangiz, qo'shilishni albatta rasmiylashtiring — aks holda ish faqat bitta odam nomiga yoziladi.

## Yakunlash
- **«Yuvildi deb belgilash»**dan oldin natijani o'zingiz tekshiring. Dog' ketmagan yoki hid qolgan bo'lsa, buyumni o'zingiz qayta yuving — mijozga chala ish ketmasin.
- Yuvish tugagach buyumni belgilangan quritish joyiga qo'ying va o'sha joyni tizimda ko'rsating.
- Mijoz shikoyati bilan qaytgan buyum **«Qayta yuvish»** bo'lib qaytadi: bunda mijozdan haq olinmaydi va sabab (dog' qolgan, hid qolgan, to'liq tozalanmagan, rang muammosi) yozib qo'yiladi. Bu ko'rsatkich sifat statistikasiga va jarimaga ta'sir qiladi.`,
    roles: [UserRole.WASHER],
  },
  {
    key: 'packaging',
    title: 'Quritish va qadoqlash',
    body: `Ish **«Qadoqlashni boshlash»** → **«Qadoqlandi deb belgilash»** tartibida boradi.

## Nam buyum qadoqlanmaydi
- Buyum to'liq quriganiga ishonch hosil qiling: nam holda o'ralgan buyum bir kunda hid oladi va qayta yuvishga qaytadi.
- Korxonada quritish muddati belgilangan bo'lsa, muddati tugamagan buyum navbatingizda **umuman ko'rinmaydi**. Ko'rinmayotgan buyumni qo'lda olib qadoqlamang — u hali quriyapti.

## Qadoqlashdan oldin
- Buyumni oxirgi marta ko'zdan kechiring. Dog' qolgan yoki shikastlangan buyum qadoqlanmaydi — uni **«Qayta yuvish»**ga qaytaring.
- Qadoqqa buyum kodi yopishtirilishi **shart**: kodsiz buyum keyingi bosqichda topilmaydi.

## Javon raqami
- Buyumni belgilangan javon joyiga qo'ying va o'sha joyni tizimda tanlang. Javon sxemasi sozlangan bo'lsa, joy **ro'yxatdan tanlanadi** — qo'lda yozilmaydi, chunki har kim o'zicha yozgan raqamni keyin hech kim topa olmaydi.
- Bitta buyurtma bir nechta javonda turishi mumkin. Yangi joy tanlaganingizda tizim buyurtmaning boshqa buyumlari qayerda turganini ko'rsatadi — iloji bo'lsa ularni birga saqlang.
- Taklif qilingan javon to'lgan bo'lsa, boshqasini tanlashingiz mumkin: majburiy emas.

Qadoqlangan buyurtma keyingi bosqichga — omborga qo'yish yoki yetkazishga tayyorlanadi.`,
    roles: [UserRole.PACKAGER],
  },
  {
    key: 'warehouse',
    title: 'Ombor va tsexdan berish',
    body: `Ombor — tayyor buyum mijozga ketguncha turadigan joy. Bu yerdagi tartibsizlik butun oqimni to'xtatadi.

**«Ombor»** sahifasi ikki bo'limdan iborat va ular aralashmaydi:
- **«Omborga qo'yish»** — bajariladigan navbat: qadoqlangan buyurtmalar javonga qo'yilishini kutmoqda.
- **«Omborda»** — javonda turgan zaxira: mijoz so'raganda yetkazish rejalashtiriladi.

## Omborga qo'yish
- Buyurtmani belgilangan ombor joyiga qo'ying va joyni tizimda ko'rsating.
- Bir buyurtmaning barcha buyumlarini imkon qadar bir joyda saqlang.
- Ombordan chiqib qaytgan buyurtma bo'lsa, tizim uning oldingi joyini taklif qiladi. Joy band bo'lsa boshqasini tanlang.

## Javondagi zaxira
- **Yetkazish rejalashtirilgani buyumni javondan olib qo'ymaydi**: u tsexdan berilgunicha o'z joyida turadi. Ya'ni «Yetkazish rejalashtirilgan» yozuvi sizdan hech qanday amal talab qilmaydi.
- Uzoq turgan buyurtmalarni davriy ko'zdan kechiring va rahbarga eslating.

## Tsexdan berish
- Berishdan oldin buyumlar sonini ro'yxat bilan solishtiring.
- Ro'yxatda bor buyum joyida bo'lmasa, uni **«Topilmadi»** deb belgilang va qolganlarini bering. Buyum tizimda darhol yo'qolgan bo'lib qayd etiladi va rahbar xabar oladi — keyin topilar deb indamay o'tkazib yubormang.
- Topshirish **ikki tomonlama tasdiqlanadi**: siz berasiz, qabul qiluvchi oladi. Ikkala tasdiq bo'lmaguncha buyurtma yo'lga chiqmaydi — tasdiqsiz buyumni qo'ldan chiqarmang.
- Mijoz o'zi olib ketsa: buyurtma raqamini va mijozning kimligini aniqlang, to'lov holatini tekshiring va topshirishni tizimda qayd eting.`,
    action: COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
  },
  {
    key: 'delivery',
    title: 'Yetkazish',
    body: `Ish **«Mening vazifalarim» → «Yetkazib berish»** bo'limida boradi: Biriktirilmagan → Menga biriktirilgan → Mashinada → Yo'lda → Yetkazilgan.

**«Menda»** va **«Mashinada»** farqini eslang: buyum tsexdan hali olinmagan bo'lsa u birinchi ro'yxatda (javonga borish kerak), olingandan keyin ikkinchisiga o'tadi. **«Yetkazishni boshlash»** tugmasi faqat **«Mashinada»** bo'limida bo'ladi.

1. **«Biriktirilmagan»** dan vazifani oling (ofis tayinlamagan bo'lsa ham). Xato olgan bo'lsangiz — tsexdan olinmaguncha **«Egallashni bekor qilish»**.
2. Vazifani olgach mijozga qo'ng'iroq qilib yetkazish vaqtini tasdiqlang.
3. Buyumlarni tsexdan olayotganda **sanab oling** va qabul qilganingizni tizimda tasdiqlang — topshirish ikki tomonlama.
4. Yo'lga chiqqaningizda **«Yetkazishni boshlash»**ni bosing.
5. Mijozga topshirganda buyumlarni birga sanang va holatini ko'rsating.
6. Yakunlashda to'lovni qayd eting: **«To'lov bilan yakunlash»** yoki to'lovsiz — qolgan summa mijoz qarzi bo'lib yoziladi.

## To'lov
- Naqd olingan pul **«Kassaga topshirish»** ro'yxatingizga tushadi va topshirib tasdiqlanmaguncha sizda hisoblanadi.
- Click yoki bank terminali orqali to'langan bo'lsa, chek rasmini biriktirish mumkin — tasdiqlashda yordam beradi.

## Mijoz qabul qilmasa
- Sababini so'rang va **«Tsexga qaytarish»** oynasida sababni tanlang: tsexda shu bo'yicha ish qilinadi.
- Buyumni **albatta qaytarib olib keling** — o'zingizcha qoldirib ketmang.
- Qaytarish ham ikki tomonlama: siz qaytardingiz, tsex tasdiqlashi kerak. Tasdiqlangunicha buyum sizda hisoblanadi va **«Qaytarishni bekor qilish»** mumkin.

Yetkazish vaqti o'zgarsa, mijozni **oldindan** ogohlantiring. Kechikkan yetkazish alohida jarima turi.`,
    roles: [UserRole.DRIVER],
  },
  {
    key: 'on_site',
    title: 'Joyida yuvish',
    body: `Joyida yuvishda siz mijozning uyida ishlaysiz — bu yerda ish sifati bilan bir qatorda o'zingizni tutishingiz ham baholanadi.

Ish **«Joyida yuvish vazifalari»** bo'limida boradi: Biriktirilmagan → Biriktirilgan → Yo'lda → Ish jarayonida → Bajarilgan.

1. **«Vazifani olish»**, so'ng **«Yo'lga chiqishni tasdiqlash»**. Tashrif vaqtiga **o'z vaqtida** boring; kechikish ehtimoli bo'lsa mijozni oldindan ogohlantiring.
2. Manzilda **«Ishni boshlash»**ni bosing va bajariladigan xizmatlarni kiriting: har xizmat uchun alohida qator, miqdor va kerak bo'lsa o'lcham.
3. Ish maydonini ko'zdan kechiring, buyum holatini mijoz bilan birga belgilang; nuqsonni rasm bilan qayd eting.
4. Mebel, pol va devorga zarar yetmasligi uchun himoya qo'ying.
5. Ish tugagach maydonni tozalab qoldiring va natijani mijozga ko'rsating.
6. **«Yakunlash»** — to'lov bilan yoki to'lovsiz. Naqd olingan pul **«Kassaga topshirish»** ro'yxatingizga tushadi.

## Muhim farqlar
- Joyida yuvishda **navbat emas, tashrif jadvali** bor: vazifalar tashrif vaqti bo'yicha tartiblanadi. Vaqti o'tgan tashrif ro'yxatda qizil belgi bilan turadi.
- Mijoz shikoyat qilsa, qayta yuvish **qo'shimcha haqsiz** bajariladi. Joyida qaysi buyum(lar) qayta yuvilishini belgilaysiz — faqat o'shalar sifat ko'rsatkichiga tushadi.
- Mijozning uyidagi, ishingizga aloqasi bo'lmagan narsalarga tegmang.`,
    roles: [UserRole.ON_SITE_WASHER],
  },
  {
    key: 'cash',
    title: "Mijozdan pul olish",
    body: `Pul bilan bog'liq har bir harakat izsiz qolmasligi kerak.

## Pulni kim qabul qiladi
- Korxonada pulni **faqat kassir qabul qiladi**: kassani u sanaydi va kamomad uchun u javob beradi.
- Qolgan xodimlar — haydovchi, joyida yuvuvchi, tsex stolida avans olgan xodim — pulni mijozdan **yig'adi** va kassirga topshiradi. Rahbar ham pulni o'zi qabul qilmaydi.
- Yig'gan pulingiz kassir qabul qilmaguncha korxona kassasida emas, **sizning zimmangizda** turadi.

## To'lovni yozish
- Mijozdan olingan har qanday to'lov **darhol tizimga kiritiladi**: summa, usul (naqd / Click) va qaysi buyurtma uchun ekani ko'rsatilgan holda.
- Mijoz pulni kartaga o'tkazgan bo'lsa, **qaysi kartaga** o'tkazganini tanlang — pul o'sha kartaga yoziladi, kassaga emas.
- Click bo'lsa, chek rasmini biriktiring. Yozuv bilan chek mos kelmasa **«Click farqi»** yoziladi.

## Yig'ilgan pulni topshirish
- Yig'ilgan naqd pul **«Kassaga topshirish»** ro'yxatida turadi. Uni iloji boricha shu kunning o'zida kassirga topshiring.
- Kassir pulni **sanab** qabul qiladi. Kam olib kelsangiz, u faqat olgan summasini qabul qiladi va sababini yozadi — **qolgan summa sizning zimmangizda qoladi**.
- Naqd pulni shaxsiy pulingiz bilan aralashtirmang va shaxsiy ehtiyojga ishlatmang — keyin qaytarish niyatida bo'lsangiz ham.

## Qoldiqni kechish
- To'lovda kichik qoldiq qolsa, u belgilangan **limit ichida avtomatik kechiladi**.
- Limitdan ortiq summani o'zingiz kecha olmaysiz: **kechish so'rovi** yuboriladi va u tasdiqlanishi kerak.
- **So'rov rad etilsa, o'sha summa sizning qarzingiz bo'lib qoladi** («Kechish jarimasi»). Shuning uchun kechish so'rashdan oldin sababini aniq yozing va mumkin bo'lsa rahbar bilan kelishing.

## Qarz
- Mijoz to'liq to'lay olmasa, qolgan summa qarz sifatida yoziladi va muddati kelishiladi.
- **Og'zaki kelishuv tizimga kiritilmasa, u mavjud emas.** Qarz muddati kelganda mijozga eslatma tizim orqali boradi.`,
    roles: [
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.ON_SITE_WASHER,
      UserRole.WASHER,
      UserRole.PACKAGER,
    ],
  },
  {
    key: 'money_flow',
    title: 'Kassa va pul aylanishi',
    body: `Kassani siz ushlab turasiz: pulni siz qabul qilasiz, siz berasiz va kun oxirida siz sanaysiz. Shuning uchun «pul qayerda?» degan savolga javob ham, kassadagi har bir so'm uchun javobgarlik ham sizda.

## Pulni qabul qilish
- Mijozdan to'lovni ham, xodimlar yig'ib kelgan pulni ham **faqat siz** qabul qilasiz — **«To'lov qabul qilish»** sahifasida.
- Xodim olib kelgan pulni **avval sanang**, keyin qabul qiling. Kam bo'lsa faqat olgan summangizni kiriting va **sababini yozing**: qolgani o'sha xodimning zimmasida qoladi. Sanamasdan qabul qilingan pulning kamomadi sizniki bo'ladi.
- Qabul qilingan naqd siz ishlaydigan kassaga tushadi.

## Kassadan pul berish
- Chiqimni o'zingiz yozsangiz, pul kassadan darhol chiqadi.
- Chiqimni boshqa odam yozgan bo'lsa, u **«Kassadan berilishi kutilmoqda»** bo'lib turadi. Pulni haqiqatan bergan bo'lsangiz **«Pul berildi»**ni bosing; bermagan bo'lsangiz sababini yozib **«Rad etish»**ni bosing. Bermagan pulni «Pul berildi» deb belgilamang — u sizning kassangizdan ayiriladi.
- Xodimga oylik yoki avansni kassadan faqat siz berasiz va bergan zahotingiz yozasiz.
- **Yozuvsiz berilgan pul kun yopilganda kamomad bo'lib chiqadi** va uning sababini siz tushuntirasiz.
- Har bir chiqimni rahbar keyin ko'rib chiqadi. Asossiz deb topilgan sarf uchun jarima yozilishi mumkin — chiqimga doim aniq izoh yozing.

## Rahbarga pul topshirish
- Rahbar kassadan pulni o'zi olmaydi: siz **«Pul topshirish»** orqali berasiz, u **«Qabul qildim»** deydi. Shungacha pul sizning kassangizda turadi va siz javobgarsiz.
- Pulni qo'ldan-qo'lga bergan zahoti tizimga yozing, keyinga qoldirmang. Xato summa yozgan bo'lsangiz, oluvchi qabul qilguncha topshirishni bekor qila olasiz.
- Sizga pul topshirilgan bo'lsa, **avval sanang, keyin** «Qabul qildim» bosing. Pul kam bo'lsa yoki umuman kelmagan bo'lsa — sababini yozib rad eting.

## Kunni yopish
- Kun oxirida kassadagi naqdni sanang, **«Kunlik yopish»** sahifasida yozing va **«Kunni yopish»**ni bosing.
- «Kassadan berilishi kutilmoqda» turgan chiqim bo'lsa, kun **yopilmaydi** — avval har birini hal qiling.
- Sanagan summa tizimdagidan farq qilsa, **sababini yozmasdan yopib bo'lmaydi** va rahbar darhol xabar oladi. Kamomad uchun javobgarlik aniqlansa, **«Kassa yetishmovchiligi»** jarimasi yozilishi mumkin.
- Yopilgan kunga keyin oddiy yozuv bilan tegib bo'lmaydi. O'sha kuni berilib, yozish unutilgan pul topilsa — **«Yopilgan kunni tuzatish»**: kassadagi pul o'zgarmaydi, kamomad esa izohlanadi.

## Kassada bir nechta kassir ishlasa
- Navbat bilan ishlasangiz, almashayotganda **«Smenani topshirish»**ni bosing: ketayotgan kassir pulni sanaydi, kelayotgani sanab ko'rib qabul qiladi. Farq o'sha payt chiqadi va **topshirgan kassirga** yoziladi.
- Smena topshirilmasa, kun oxirida chiqqan kamomad kimniki ekanini ajratib bo'lmaydi: u shu kuni kassada ishlagan har biringizga yozilishi mumkin. Smenani sanab topshirish — birinchi navbatda o'zingizni himoya qilish.`,
    roles: [UserRole.CASHIER],
  },
  {
    key: 'loss_cases',
    title: "Topilmagan buyum bo'yicha qaror",
    body: `Buyum yo'qolgan yoki tsexga kelmagan deb belgilangan zahoti tizimda **ish** ochiladi va u **«Topilmagan buyumlar»** sahifasida turadi. Ish yopilmaguncha masala hal qilinmagan hisoblanadi: mijoz javob kutadi, hisobotdagi zarar esa noaniq qoladi.

1. Qayerdan izlashni ishning o'zi aytadi: **oxirgi marta ko'rilgan bosqich** va o'sha bosqichga o'tkazilgan **vaqt** yozilgan, yonida esa buyum yo'qolgan deb belgilangan vaqt. Gilam shu ikki vaqt orasida yo'qolgan — kim bilan ishlagan, mashinada yoki javonda qolib ketmaganini shundan boshlab aniqlang.
2. Ishda muddat ko'rsatilgan bo'lsa, unga qadar qaror chiqishi kutiladi; muddat o'tsa eslatma keladi.
3. Buyum topilsa **«Topildi»**ni bosing — u aynan o'zi turgan bosqichga qaytadi va ish avtomatik yopiladi. Tugma ishning o'zida ham, buyum menyusida ham bor; telefondan ham bosiladi, ya'ni javon oldidan turib qayd etish mumkin. Bunday buyum umuman bo'lmagani aniqlansa — **«Xato yozuv edi — bekor qilish»** (bu boshqa huquq: buyumni chiqarish). Huquqingiz bo'lsa, bu tugma ishning o'zida ham bor.
4. Buyum haqiqatan yo'qolgan bo'lsa **«Ishni yopish»** oynasida natijani tanlang va **xulosa yozing**: nima aniqlandi va nima qilindi. Xulosa — nizoda dalil bo'ladigan yozuv, bir so'zli javob yetarli emas.

Ish alohida xodimga **biriktirilmaydi**: qaror bu huquq berilgan har kimda, kim yopgan bo'lsa xulosa ostida uning ismi qoladi. Ochiq ish esa ro'yxatda va menyudagi belgida turadi — u yerda eng eskisi tepada.

## Natijalar
- **«Tovon to'lanadi»** — mijoz bilan tovon kelishilgan.
- **«Tovon to'lanmaydi»** — zarar korxona hisobiga yoziladi.

## Pul ishdan ALOHIDA yoziladi
- Mijozga to'lanadigan tovon ish sahifasidan yoziladi va **«Chiqimlar»**ga **«Mijozga tovon»** bo'lib tushadi, xodim javobgarligi esa **«Buyum yo'qolgan»** turidagi jarima. Ikkalasi ham shu ishga bog'lanadi va uning sof zarariga tushadi. Yopilgan ishni sababini yozib qayta ochish mumkin — tovon yoki jarimani tuzatish kerak bo'lsa.
- **Summani ish yopilishi uchun majburan o'ylab topmang.** Tovon mijoz bilan kelishiladi, aybdor ko'pincha darrov ma'lum bo'lmaydi. Yozilmagan pul ishni yopishga to'sqinlik qilmaydi, o'ylab topilgan raqam esa hisobotni soxta qiladi.
- Yo'qolgan buyum uchun mijozdan haq olinmaydi — bu avtomatik. Mijoz ko'proq to'lab qo'ygan bo'lsa, ortiqcha summa ko'rsatiladi va uni qaytarish alohida qaror bilan bo'ladi.`,
    action: COMPANY_ACTIONS.LOSS_RESOLVE,
  },
  {
    key: 'safety',
    title: 'Xavfsizlik texnikasi',
    body: `- Kimyoviy vositalar bilan ishlaganda qo'lqop, kerak bo'lsa niqob va ko'zoynak taqing.
- Vositalarni asl idishida, yorlig'i ko'rinadigan holda saqlang. Ovqat idishiga quyish **taqiqlanadi**.
- Har xil kimyoviy vositani bir-biriga aralashtirmang.
- Ho'l polga «Ehtiyot bo'ling» belgisini qo'ying va suvni darhol arting.
- Elektr uskunani ho'l qo'l bilan ushlamang; simi shikastlangan uskunani ishlatmang.
- Og'ir yukni bel bilan emas, tizza bilan ko'taring; juda og'irini yolg'iz ko'tarmang.
- Yong'in o'chirgich va chiqish yo'li qayerdaligini bilib qo'ying; ular oldini to'sib qo'ymang.
- Jarohat yoki yong'in xavfi bo'lsa, avval odamlar xavfsizligi — keyin mol-mulk. Har qanday hodisa haqida rahbarga **darhol** xabar bering.`,
  },
  {
    key: 'discipline',
    title: 'Intizom va javobgarlik',
    body: `Qoidaga rioya qilmaslik oqibati oldindan ma'lum bo'lishi kerak — shuning uchun u shu yerda yozilgan.

## Ogohlantirish beriladigan holatlar
- Kechikish, ish joyini tartibsiz qoldirish.
- Bajarilgan amalni tizimda o'z vaqtida belgilamaslik.
- Mijoz bilan noto'g'ri muomala.

## Tizimda yoziladigan jarimalar
Jarima tasodifiy qo'yilmaydi — har birining turi va sababi bor. Ular **«Hisobim»** dagi hisob tarixida ko'rinadi va qoldiqdan darhol ayriladi:

- **«Intizom»** — ichki tartib buzilishi.
- **«Sifat buzilishi»** — ish sifati talabga javob bermagan.
- **«Qayta yuvish»** — mijoz shikoyati bilan buyum qayta yuvilgan.
- **«Kechish jarimasi»** — kechish so'rovi rad etilgan, summa xodim zimmasida.
- **«Kassa yetishmovchiligi»** — qo‘ldagi naqd tizimdagidan kam.
- **«Click farqi»** — Click yozuvi chek bilan mos kelmagan.
- **«Kechikkan yetkazish»** — olib kelish yoki yetkazish kechikkan.
- **«Buyum yo'qolgan»** — buyum yo'qolgan yoki mijozga yetkazilmagan.

Har bir jarima sababi bilan yoziladi va siz uni o'z sahifangizda ko'rasiz. **Rozi bo'lmasangiz e'tiroz bildirish huquqingiz bor** — e'tiroz ham tizimda qayd etiladi va rahbar ko'rib chiqadi.

## Ishdan bo'shatishga olib keladigan holatlar
- O'g'irlik yoki olingan pulni yashirish.
- Mijoz ma'lumotini tashqariga chiqarish.
- Buyumga yetkazilgan zararni ataylab yashirish.
- Boshqa xodimning hisobidan foydalanish yoki ish yozuvini qasddan soxtalashtirish.
- Ish joyida spirtli ichimlik yoki giyohvand modda ta'siri ostida bo'lish.`,
  },
];

export const DEFAULT_RULEBOOK_KEYS = DEFAULT_RULEBOOK.map((s) => s.key);
