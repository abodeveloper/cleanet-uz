import { foldText } from '../actions/action-text.util';
import {
  focusContent,
  foldForMatch,
  queryTerms,
  scoreText,
  termWeights,
} from './focus';
/**
 * Cleanet — AI bilim bazasi (o‘zbekcha, lotin).
 * Maqsad: Gemini faqat shu matnga tayanib tushuntirsin (umumiy ChatGPT emas).
 * Mijoz/telefon/buyurtma ID kabi PII yo‘q.
 *
 * Qidiruv ikki bosqichli:
 *  1) scoreSections() — path + kalit so‘z + so‘z ustma-ustligi (leksik).
 *  2) knowledge-retriever.service — embedding (semantik) bilan gibrid.
 */

import { STAFF_GUIDE_TEXT } from './staff-guide.generated';
import { buildSystemFactsBlock } from './system-facts';

export type KnowledgeSection = {
  id: string;
  title: string;
  pathPrefixes: string[];
  keywords: string[];
  content: string;
};

export type ScoredSection = {
  section: KnowledgeSection;
  score: number;
};

/** Rol bo‘yicha aniq imkoniyatlar — har so‘rovda yuboriladi. */
export const ROLE_CAPABILITIES: Record<string, string> = {
  super_admin: `
Super admin (platforma):
- Barcha korxonalarni ko‘rish/yaratish/obuna holati.
- Platforma sozlamalari: Telegram bot, Gemini AI kaliti va modeli.
- Korxona ichki buyurtma/yoki ish jarayoniga aralashmaydi (tenant kontekstida emas).
Menyular: Dashboard, Korxonalar, Sozlamalar.
`.trim(),

  company_admin: `
Korxona rahbari:
- To‘liq menyu: buyurtmalar, mijozlar, operatsiya, moliya, hisobotlar, xodimlar, xizmatlar, audit.
- Buyurtma yaratish/tahrirlash, yopish, o‘chirish (policy bo‘yicha).
- Xodimlarni boshqarish, ish haqi rejalari, ombor/qabul/logistika.
- Chiqimlarni TASDIQLASH/RAD ETISH, to'lov qabul qilish (handover).
- Hisobotlar (buyurtma, xizmat, workforce, mijoz, moliya) va audit jurnallari.
`.trim(),

  manager: `
Menejer (kunlik ish jarayoni rahbari):
- Operatsiya to‘liq: buyurtmalar, mijozlar, qo‘ng‘iroqlar, tsex/ombor/logistika, vazifalar nazorati.
- Yangi buyurtma, tahrirlash, bekor qilish, shoshilinch, buyum chiqarish.
- Tsexda o‘zi ishlamaydi, faqat nazorat qiladi: bo‘lim sahifalarida (/workshop/line/:lineId) kim nima qilayotganini ko‘radi.
- Operatsiya hisobotlari (buyurtma, xizmat, workforce, mijoz) — moliya hisoboti YO‘Q.
- Korxona moliyasi menyusi YO‘Q: to‘lov, kassa, qarz, oylik yopish, chiqim tasdiqi, kechish.
- Shaxsiy «Mening ish haqim» BOR — tsexda qilgan ishi ko‘rinadi.
- Sozlamalar YO‘Q: xodimlar, xizmatlar/narx, korxona sozlamalari, tartib-qoida tahriri.
- Buyurtmani to‘lov bilan yopish YO‘Q (kassir/operator).
`.trim(),

  operator: `
Operator:
- Yangi buyurtma ochish, mijozlar, follow-up qo‘ng‘iroqlar.
- Operatsiya doskalari (tsex, logistika), tayyor buyurtmalar, ombor (ko‘rish/boshqarish).
- Buyurtmalarni tahrirlash/bekor qilish, to‘lov bilan yopish.
- Moliya to‘liq menyusi YO‘Q; ish haqi/hisob/statistika (shaxsiy) bor.
- Tsex yuvish/qadoqlash vazifalar doskasiga odatda kirmaydi.
`.trim(),

  cashier: `
Kassir (hisobchi):
- Moliya: to'lov qabul qilish (handover), kunlik kassa yopish, kirim, chiqim, kechilgan, qarzdorlar.
- Chiqimni tasdiqlash — korxona sozlamasiga bog'liq (default: yo'q, faqat rahbar).
- To‘lov qabul qilish, qarz yopish (repay debt), buyurtmani ofisda yopish huquqi.
- Mijozlarni ko‘rish (read).
- Buyurtma yaratish odatda YO‘Q; asosiy ish — pul, kassa va qarz.
- Shaxsiy: ish haqi, hisob, statistika.
`.trim(),

  driver: `
Haydovchi:
- Asosiy: Vazifalar (olib kelish / yetkazib berish).
- Kassaga topshirish (my-cash), bajarilgan ishlar, ish haqi, hisob, statistika.
- Buyurtmalar ro‘yxatini tsex rejimida ko‘rish mumkin (o‘qish/cheklangan).
- Chiqim kiritish (o‘ziniki, tasdiqqa boradi). Ombor/qabul/admin moliyasi yo‘q.
Oqim: vazifani ko‘rish → yo‘lda (buyum yozish, tahrir, nuqson, avans) → «Mashinaga oldim» → mashinada faqat «Olib kelindi» (tsexga topshirish) → yig‘ilgan naqdni kassaga topshirish. Tahrir/avans uchun «Mashinadan qaytarish». Yetkazishda mijoz olmasa «Tsexga qaytarish».
Avans (onlayn Click yoqilgan korxonada): «Avans qabul qilish» → «Avans qanday olinadi?» — Naqd yoki Click; bir marta bitta usul. Aralash avans ketma-ket olinadi: Click havolasi ochiq bo‘lsa «Naqd qo‘shish», naqd olingan bo‘lsa «Click bilan qo‘shish» (havola qolgan summadan oshmaydi). Havoladan keyin naqd olinsa, havola summasi qoldiqqa o‘zi kamaytiriladi (mijozga yangi QR ko‘rsatiladi), qoldiq qolmasa havola yopiladi; mijoz havolani ochib bo‘lgan bo‘lsa naqd qoldiqdan oshmasligi kerak. Click havolasining muddati yo‘q — u buyurtma hayoti bilan yashaydi va buyurtmada doim BITTA to‘lanadigan havola bo‘ladi: yangi havola (masalan, yetkazishda yakuniy) mijoz ochmagan eskisini almashtiradi va to‘liq qoldiqqa yaratiladi; narx kamaysa yoki naqd olinsa havola qoldiqqa kamaytiriladi; buyurtma yopilsa yoki bekor qilinsa yopiladi (qarz qolsa mijoz botdagi «Hisobim» orqali yangi havola oladi). Summasi o‘zgargan havolaning SMS bilan yuborilgan eski nusxasi ishlamaydi (Click rad etadi, pul yechilmaydi) — botdagi «To‘lash» tugmasi doim amaldagi havolani beradi.
`.trim(),

  washer: `
Yuvuvchi:
- Vazifalar → yuvish navbati: boshlash/yakunlash, yordamchilar ulushi.
- Mening ishlarim, ish haqi, hisob, statistika.
- Qayta yuvish (rewash) holatlarida ishtirok.
- Agar korxona sozlamasida tsexga qabul/tsexdan berish berilgan bo‘lsa — /intake va /dispatch; mijoz stolida avans/to‘lov va /my-cash.
- Buyurtma yaratish, kassa, admin sozlamalari yo‘q.
`.trim(),

  packager: `
Qadoqlovchi:
- Vazifalar → qadoqlash navbati.
- Operatsiya: tsexga qabul (intake), tayyor buyurtmalar, ombor — korxona sozlamasidan.
- Mijoz o‘zi olib kelganda /intake da buyum yozish va avans; olib ketganda /dispatch da to‘lov + berish; yig‘ilgan naqd /my-cash orqali kassaga.
- Mening ishlarim, ish haqi, hisob, statistika.
- Admin moliya/hisobotlar yo‘q.
`.trim(),

  on_site_washer: `
Joyida yuvuvchi:
- Vazifalar: ochiq navbatdan vazifa olish, yo‘lda, «Yetib keldik», buyum qo‘shish (joyida ko‘rib), nuqson (ixtiyoriy), yakunlash (m²/kg o‘lchami kiritilmaguncha yakunlab bo‘lmaydi; Click cheki ixtiyoriy).
- Buyumlar faqat ish jarayonida qo‘shiladi. Jamoa default tashrifga, kerak bo‘lsa alohida buyumda o‘zgartiriladi.
- Xato bosilgan amal: «Egallashni bekor qilish» (navbatga), «Yo‘lda»ni bekor, «Yetib keldik»ni bekor (buyum yozilmagan bo‘lsa). Yakunlash orqaga qaytmaydi.
- Kassaga topshirish (pul yig‘ish bo‘lsa), ish haqi, hisob, statistika.
- Tsex yuvish/qadoqlash oqimi emas — on_site rejim.
`.trim(),
};

export const KNOWLEDGE_SECTIONS: KnowledgeSection[] = [
  {
    id: 'overview',
    title: 'Cleanet — umumiy',
    pathPrefixes: ['/'],
    keywords: [
      'erp',
      'cleanet',
      'tizim',
      'saas',
      'platforma',
      'dastur',
      'servis',
      'umumiy',
    ],
    content: `
Cleanet — gilam/soft yuvish korxonalari uchun multi-tenant SaaS.
- Har korxona (company) ma’lumotlari company_id bilan ajratiladi.
- Kirish: telefon + parol (rolga bog‘liq menyu). Parolni unutsa — OTP orqali tiklash.
- Ikki bajarish turi (fulfillmentMode):
  1) workshop (tsex) — olib kelish → tsex yuvish/qadoq → yetkazish
  2) on_site (joyida) — yuvish mijoz manzilida
- Buyurtma TURI (orderType) — mijoz bilan tuzilgan shartnoma, ya’ni MUDDAT.
  FAQAT TSEX oqimida (workshop):
  1) standard (standart) — sozlamadagi kun soni, default 3 kun
  2) express (tezkor) — qisqartirilgan muddat, default 1 kun
  Turni qabulda operator tanlaydi; keyin admin/operator o‘zgartira oladi va
  bunda tayyor bo‘lish muddati qayta hisoblanadi.
  JOYIDA YUVISHDA (on_site) TUR YO‘Q va bo‘lishi ham mumkin emas: ish mijoz
  manzilida bajariladi, tashrif kuni boshlanib o‘sha kuni tugaydi — «3 kunda
  yoki 1 kunda» degan tanlov ma’nosiz. Qabul formasida standart/tezkor
  kartalari umuman ko‘rsatilmaydi, bazada orderType = bo‘sh (NULL) qoladi,
  «Tezkor» filtri va hisobotlar joyida yuvishni sanamaydi.
- JOYIDA YUVISHDA SHOSHILINCH HAM YO‘Q. Shoshilinch — NAVBATDAGI o‘rin,
  joyida yuvishda esa navbat emas, TASHRIF JADVALI bor: yuvuvchi belgilangan
  vaqtda manzilga boradi. «Tezroq bo‘lsin» degani u yerda tashrif vaqtini
  oldinga surish demakdir — buyurtmani tahrirlab yangi vaqt qo‘yiladi.
  PATCH /orders/:id/urgent joyida yuvishda xato qaytaradi, qabul formasida
  shoshilinch tugmasi ko‘rsatilmaydi. Yuvuvchining vazifalar ro‘yxati eng
  yaqin tashrif bo‘yicha saralanadi (vaqti belgilanmaganlari oxirida).
- SHOSHILINCH (isUrgent) — FAQAT TSEX oqimida, turdan MUSTAQIL bayroq: «hamma ishni qo‘yib turib
  shuni qiling». Standart buyurtma ham, tezkor buyurtma ham shoshilinchga
  olinadi. Muddatni o‘zgartirmaydi — faqat navbatdagi o‘rnini: shoshilinch
  buyum barcha ish kartalarida va ro‘yxatlarda ENG TEPADA turadi.
  Sabab majburiy, jurnalga tushadi. Kim shoshilinchga ola olishi korxona
  sozlamasidan («Ish qoidalari» → amal huquqlari, default: operator va rahbar;
  menejerga — «Menejer huquqlari» dan; korxona haydovchiga ham berishi mumkin — u mijoz bilan
  yuzma-yuz bo'ladi).
  Shoshilinchga olinganda joriy bosqich xodimlariga (olib kelish/tsexga qabul/
  yuvish/qadoq/yetkazish) va operator/rahbarga bildirishnoma ketadi; ochiq
  qolsa yoki bosqichda tiqilib qolsa alohida shoshilinch eslatma yuboriladi
  (tezkordan qat'iyroq muddat bilan). Belgilagan odamning o'ziga xabar ketmaydi.
- Joyida yuvishda MUDDAT = TASHRIF VAQTI (onSiteScheduledAt). U
  hisoblanmaydi va qo‘lda kiritilmaydi: tashrif vaqti ko‘chsa muddat ham
  o‘zi ko‘chadi. «Muddat va eslatma» sozlamasidagi kun sonlari
  (standard_lead_days / express_lead_days) va «avtomatik va’da» o‘chirgichi
  joyida yuvishga taalluqli emas.
- Joyida yuvishda «Topshirish muddati o‘tgan» degan belgi YO‘Q. Muddat
  signali TASHRIF haqida («Tashrif bugun» / «Tashrif vaqti o‘tgan») va faqat
  yuvuvchi hali YETIB BORMAGANDA ko‘rinadi. U yetib kelgach belgi so‘nadi:
  tashrif vaqti tabiiy ravishda o‘tmishda qoladi, ya‘ni «kechikkan» deyish
  noto‘g‘ri bo‘lardi. Shu sababli joyida yuvish buyurtmasi ish boshlangach
  «Kechikkan» filtriga ham tushmaydi va operatorga muddat
  eslatmalari yuborilmaydi. Yakunlangan ishda «vaqtida/kechikib
  topshirildi» ham chiqmaydi — yuvish soatlab davom etadi, uni tashrif
  boshlanishi bilan solishtirish har doim «kechikdi» berardi.
- Tayyor bo‘lish muddati eslatmalari (promisedAt bo‘yicha, tur/shoshilinchdan
  ALOHIDA): muddatdan oldin (default 1 kun), o‘sha kuni va kechikkan har kuni —
  operator va rahbarga, FAQAT buyurtma hali tayyor bo‘lmaguncha. Sozlama: «Ish qoidalari → Muddat va eslatma»
  (promise_notice_days). Kartalarda «Bugun / Kechikkan» badge ham shu
  muddatdan chiqadi.
- Navbat tartibi: shoshilinch → kechikkan → bugun → tezkor → standart →
  eng yaqin muddat. Bu tartib buyurtma ro‘yxatlarida bir xil.
- Tsex xodimining navbati (yuvish, qadoqlash, qo‘shimcha ish) boshqacha:
  «qachongacha boshlash kerak» bo‘yicha. Tayyor bo‘lish muddatidan quritish va
  qolgan ishlarga odatda ketadigan vaqt ayriladi. To‘rt guruh: Shoshilinch →
  Muddati o‘tgan → Bugun boshlash kerak → Keyinroq bo‘ladi. Shuning uchun uzoq
  quriydigan ko‘rpa muddati keyinroq bo‘lsa ham gilamdan oldin turishi mumkin.
  Soat faqat ish vaqti saqlangan va odatdagi vaqtlar ma’lum bo‘lsa yoziladi.
  Bosh sahifada soni va birinchi buyum turadi.
- Tsex xodimining bosh sahifasi faqat o‘zi haqida: bugun nechta buyumni boshlash
  kerak va birinchisi, qo‘lidagi ish, har bo‘limida uni nima kutayotgani («Sizni 4 ta
  yuvish, 1 ta dazmol kutyapti») va o‘z natijasi. Bo‘lim qatorini bossa o‘sha
  bo‘limning «Asosiy» sahifasi ochiladi: bosqichlar (yuvish, quritish, qo‘shimcha ish,
  qadoqlash — navbati, eng uzoq kutgani, ishlanayotgani, bugun tugagani), shu
  bo‘limdagi yaqin muddatli buyurtmalar (qaysi buyumi tayyor, qaysi birini shu xodim
  qiladi) va hamkasblar hozir nima qilyapti. Buyurtma narxi, mijoz telefoni va
  hamkasb bitta buyumni qancha vaqtdan beri qilayotgani xodimga ko‘rsatilmaydi:
  hamkasb vaqti faqat rahbar va menejerda (Tsex → Umumiy).
- Tsex eslatmalari: xodimga kuniga ko‘pi bilan ikki
  eslatma boradi: ertalab va boshlanmay qolgan buyum bo‘lsa kunduzi.
- TAYYOR BO‘LISH MUDDATI (promisedAt; ilgari «va’da muddati» deb atalardi) —
  gilam qachongacha qadoqlanib TAYYOR bo‘lishi kerak. Bu TOPSHIRISH muddati
  EMAS: buyurtma tayyor bo‘lgach (hamma buyum qadoqlangan) muddat BAJARILGAN,
  omborda yoki javonda mijozni kutayotgan buyurtma «kechikkan» emas. Tayyor
  buyurtmada kechikish faqat kelishilgan yetkazish vaqtidan (oraliq oxiridan)
  sanaladi. Qayta yuvishga qaytgan buyurtma yana tayyor emas — muddat yana
  sanaladi. «Vaqtida tayyorlandi» ko‘rsatkichi («Tahlil», «Tsex → Umumiy»,
  ertalabki xabar) bitta qoida: muddati shu kunlarga to‘g‘ri kelgan
  buyurtmalardan nechtasi muddatida TAYYOR bo‘lgani (topshirilgani emas);
  muddati o‘tib hali tugamagani ham kechikkan deb sanaladi.
  Mijoz botida bu sana «Tayyor bo‘ladi» deb ko‘rinadi. AVTOMATIK
  hisoblanadi: buyum qo‘lga tekkan kundan (haydovchi olib keldi yoki mijoz
  o‘zi keltirdi) turga mos kun qo‘shiladi, sozlamadagi soatga qo‘yiladi.
  Buyum qo‘lga tekkanda muddat qayta hisoblanadi — telefonda bugun yozilgan,
  ertaga olinadigan buyurtma ertadan sanaladi. Kun soni tsexning ISH KUNLARI
  bo‘yicha sanaladi («Sozlamalar → Ish qoidalari → Tsexning ish kunlari» —
  davomatdagi ish kunlari va bayramlar bilan bir xil): dam olish va bayram
  kunlari o‘tkazib yuboriladi, muddat ularga tushmaydi. Korxona ish kunlarini
  kiritmagan bo‘lsa har kun sanaladi. Bu faqat avtomatik hisob: mijoz bilan
  «Boshqa sana kelishildi» orqali istalgan kun (bayram ham) kelishiladi —
  forma faqat «Bu kun tsexda dam olish kuni» deb eslatadi, to‘smaydi; bayram
  kuni ishlash ham to‘silmaydi. Hisoblangan muddat buyum
  olingan paytdan oldin qolsa (masalan «o‘sha kuni 18:00», gilam 19:00 da
  olindi) keyingi kunning o‘sha soatiga suriladi. Operator qo‘lda boshqa sana
  kiritsa, avtomatik hisoblash uni BOSMAYDI. Muddat KEYINGA
  ko‘chirilsa, birinchi muddat saqlanadi (buyurtma sahifasida «Birinchi
  muddat»): navbat va «Kechikkan» yangi muddat bilan ishlaydi, «vaqtida
  tayyorlandi» esa birinchisi bilan o‘lchanadi — muddatni surish kechikishni
  hisobotdan o‘chirmaydi. Mijozga bu haqda xabar o‘zi ketmaydi. Joyida yuvishda muddat — tashrif
  vaqti. Yetkazish rejasidan oldin «Bugun / Kechikkan» shu maydondan chiqadi.
  UI da ⚠️ Shoshilinch, ⚡ Tezkor va Bugun/Kechikkan alohida badge.
- Shoshilinchgа o‘tkazilganda butun jamoa (tsex, haydovchi) kartada sababni ko‘radi.
- Logistics: driver (haydovchi) yoki customer (mijoz o‘zi olib keladi/oladi).
AI yordamchi amallarni O‘ZI bajarmaydi — ularni TAKLIF qiladi, xodim «Bajarish» ni bosgandan keyin bajariladi (har karta bir martalik): yangi buyurtma ochish, buyurtmani bekor qilish, shoshilinch qilish yoki olib tashlash, izoh, eslatma, kuzatuv, xodimga xabar. Pul amallari (chiqim, qarz to‘lash, to‘lov havolasi) faqat rahbar yoqqan bo‘lsa.
Doimiy xotira: xodim «Eslab qol: javobni qisqa yoz» yoki «Meni Abdulloh deb chaqir» desa, AI buni hamma suhbatda biladi. Ko‘rish, qo‘shish, o‘chirish — suhbatlar ro‘yxatidagi «Xotira» bo‘limi (20 tagacha, faqat o‘ziga ko‘rinadi); suhbatda «nimalarni eslab qolgansan» va «… ni unut» ham ishlaydi. Vaqti bor ish — xotira emas, eslatma.
`.trim(),
  },
  {
    id: 'menus-pages',
    title: 'Asosiy sahifalar (marshrutlar)',
    pathPrefixes: [],
    keywords: [
      'meny',
      'sahifa',
      'qayer',
      'qayerda',
      'qayerdan',
      'modul',
      'navigatsiya',
      'bo‘lim',
      'bolim',
      'topaman',
      'link',
      'havola',
      'menyu',
      'tugma',
    ],
    content: `
Muhim yo‘llar (qaysi sahifada nima bor):
- / — Dashboard (rolga qarab boshqa kartochkalar)
- /assistant — «AI yordamchi» sahifasi (har xodim; menyuda emas, yon paneldagi «Alohida sahifada ochish» tugmasi bilan): chapda suhbatlar (30 kun, hamma qurilmada, qidiruv), o'rtada keng chat — uzun tahlil va jadvallar uchun. Yon panel tez savol uchun qoladi.
- /insights — «Tahlil» (rahbar va menejer): korxona holati bitta jumlada; «Birinchi navbatda» — eng muhim uchta muammo va nima qilish kerakligi; keyin oltita yo'nalish kartasi (savdo, murojaatlar, tsex, yetkazish, pul, xodimlar — menejerda pul yo'q): har birining holati (yaxshi, e'tibor kerak, muammo bor), asosiy raqamlari o'tgan davrning shu soatigacha bo'lgan qismi bilan solishtirilgan va shu yo'nalishning muammolari. Muammo qatorini ochsa: «Ko'rdim» — ertalabki xabarda takrorlanmaydi; «AI'dan so'rash» — yordamchi shu muammo bo'yicha tushuntiradi. Raqamlar tanlangan davrniki (7, 30, 90 kun), muammolar esa hozirgi holat. «Hal bo'lganlar» — hal qilingan muammolar tarixi. Chegaralar (qaysi foizdan «e'tibor» / «jiddiy») — shu sahifadagi «Chegaralar» oynasida, o'zgartirish faqat rahbar
- /orders — Buyurtmalar; /orders/new — «Yangi buyurtma» formasi («Buyurtmalar» sahifasidagi tugma; menyuda yo‘q); /order-requests — «Murojaatlar», kiruvchi qo‘ng‘iroq ham shu yerda («Qo‘ng‘iroq keldi»); /orders/items — buyum tafsiloti (admin)
- /order-requests/overview — «Murojaatlar → Umumiy holat» (faqat rahbar va menejer; telefonda pastki paneldagi «Murojaatlar» ham shu sahifani ochadi): hozir nechta mijozga javob kerak va eng uzog'i qancha kutgan. «Qaror kerak»: hech kim olmagan mijozlar («Operatorga berish» — hammasi tanlangan xodimga bir bosishda), 1 soatdan beri tizimda yo'q xodimning kutayotgan mijozlari («Boshqaga berish»), javobni kechiktirgan xodim va va'da qilingan vaqtda qilinmagan qo'ng'iroq. «Kimda qancha»: har operatorda nechta mijoz javob kutyapti, eng uzog'i, o'tib ketgan qo'ng'iroqlar, jami ochiq, bugun nechta oldi va nechtasi buyurtma bo'ldi, tizimdami. «Bugun»: keldi, buyurtma bo'ldi, buyurtmasiz yopildi, birinchi javob — kechagi shu payt bilan. Ilgari bu «Jamoa» tabi edi.
- /order-requests/stages — «Murojaatlar → Bosqichlar» (rahbar, menejer va operator; operatorda avval «Meniki» — o'ziniki va hali hech kim olmagan yangilari, «Hammasi» bosilsa korxonaniki): murojaatlar ustunlarda — Yangi, AI gaplashyapti, Ishlanmoqda, Keyinroq, Buyurtma ochildi, Buyurtmasiz yopildi (oxirgi ikkitasi 7, 30 yoki 90 kun uchun). Kutayotgan mijoz ustun boshida turadi, kartada qancha kutayotgani yoziladi, bosilsa suhbat ochiladi. Kartani sudrab bo'lmaydi: natija yozilganda o'zi o'tadi. Buyurtmaga aylanish foizi «Hisobotlar → Murojaatlar bo'yicha» da.
- /order-requests — Murojaatlar: mijoz bilan ishlashning YAGONA joyi — har qiziqqan odam, kanalidan qat'i nazar (Telegram botdan so'rov, botda AI bilan suhbat — so'rov qoldirmagan bo'lsa ham, Instagram Direct, korxona raqamiga kelgan JAVOBSIZ qo'ng'iroq — 3 daqiqa ichida gaplashilmasa o'zi tushadi, operator yozgan qo'ng'iroq va reja) BITTA ro'yxatda (rahbar, menejer, operator). Rahbar va menejer menyusida «Murojaatlar» uch sahifa: «Umumiy holat», «Suhbatlar» (shu sahifa) va «Bosqichlar»; operatorda ikkitasi: «Suhbatlar» va «Bosqichlar». Ro'yxat ustida bitta tab qatori — kimniki: «Meniki» (siz mas'ul), «Mas'ulsiz» (hali hech kimniki emas), «Hammasi». Tabdagi son — JAVOB KERAK bo'lgan mijozlar (yozib kutayotgani va va'da qilingan qo'ng'iroq vaqti o'tgani), hamma ochiq murojaat emas; javob kerak bo'lmasa son yozilmaydi. Ro'yxat tepasidagi qatorda ikkalasi ham turadi: nechtasiga javob kerak va jami nechta ochiq. Tab bo'sh bo'lsa ochiq murojaatlar hozir KIMDA ekani ko'rinadi: AI bilan, hech kim olmagan yoki qaysi xodimda. Sahifa ish bor joyda ochiladi, kompyuterda eng uzoq kutgan mijozning yozishmasi tayyor turadi (ochish murojaatni o'zingizga olmaydi). Holat alohida tab EMAS, ro'yxat ichida sarlavha, tartibi ish tartibi: «Javob kutmoqda» (mijoz yozgan yoki so'ragan, hali hech kim javob bermagan yoki AI 3 daqiqadan ko'p javob bermagan — eng uzoq kutgan tepada; «Mijozga javob muddati» tugashiga oz qolgani sariq, o'tgani qizil), «Qo'ng'iroq vaqti keldi», «Ishlanmoqda» (gaplashilgan, natija yozilmagan), «AI gaplashyapti», «Keyinroq qo'ng'iroq qilinadi»; ochiq murojaat faqat bitta sarlavha ostida turadi. Qidiruv yonidagi filtr tugmasida: kanal (Telegram, Instagram, Qo'ng'iroq), «Yopilgan» murojaatlar, rahbar va menejerda mas'ul va «Bir nechtasini xodimga berish». Menyudagi son ham shu qoidadan: operatorga — o'ziniki va hech kim olmagani, rahbar va menejerga — butun korxona; bosh sahifadagi son bilan bir xil. Murojaat ochilsa o'rtada odam bilan bo'lgan hamma gap BITTA oqimda: Instagram, Telegram, qo'ng'iroqlar va ichki izohlar vaqti bo'yicha, har xabarda qaysi kanaldan ekani belgisi va javob yozgan xodim ismi. Pastda bitta yozish qatori: maydon ichidagi kanal belgisi — javob qayerga ketishi (o'zi mijoz oxirgi yozgan kanalni tanlaydi, almashtirsa bo'ladi); «+» ostida «AI javob yozsin», tez javoblar («/» yozib ham chiqadi; rahbar va menejer shu yerdan sozlaydi), «Ichki izoh yozish» (mijozga ham, AI'ga ham ko'rinmaydi) va «AI'ga qaytarish». Instagram'ga mijozning oxirgi xabaridan 24 soatgacha yozish mumkin; Telegram javobi korxona boti orqali ketadi (bot ulanmagan bo'lsa qo'ng'iroq qilinadi). Suhbatni AI olib borayotgan bo'lsa tepada «AI'ni to'xtatish» turadi; operator yozsa yoki murojaatni odam olgan bo'lsa AI jim bo'ladi. Telefonda ro'yxat, suhbat va mijoz haqidagi ma'lumot uchta alohida ekran: suhbat tepasidagi qator bosilsa mijoz ekrani ochiladi. Bitta odam ikki kanaldan yozsa (masalan, Instagram va Telegram) yozishma uning ochiq murojaatiga qo'shiladi; raqam keyin bog'lanib ikkita ochiq murojaat qolsa, o'ngda «Shu odamning yana bitta ochiq murojaati bor» chiqadi — «Shu yerga qo'shish» yozishma, izoh va eslatmalarni bitta murojaatga ko'chiradi. Tepada «Qo'ng'iroq» (IP telefoniyasiz ham telefon ilovasini ochadi). O'ngda uchta tugma va odam haqida: bonus va qachon yonishi, sovg'a, qarz, ochiq buyurtma, telefon, «Sahifasi» (mijoz sahifasi), «Nima xohlaydi» va eslatmalar (murojaatga vazifa — «ertaga 10:00 da rasm yuborish»; vaqti kelganda qo'ygan odamga xabar). Tugmalar: «Buyurtma ochish» (mijoz nima xohlagani ma'lum bo'lsa qisqa tasdiq oynasi, bo'lmasa to'liq forma; raqami yo'q odamdan raqam so'raladi), «Keyinroq» (vaqt va sabab bilan yoki «Javob bermadi»), «Yopish» (voz kechdi, boshqa masala — mavjud buyurtma, savol yoki shikoyat, savdo hisobotiga kirmaydi — yoki soxta). «Olish» tugmasi YO'Q: kim javob yozsa, qo'ng'iroq qilsa yoki natija yozsa, murojaat o'shaniki bo'ladi. Mas'ul suhbat tepasida: bosilsa «Bo'shatish» yoki boshqa xodimga berish. Rahbar «Sozlamalar → Ish qoidalari → Murojaatlar» dagi «Murojaatlarni kim oladi» da «Tizim taqsimlaydi» ni tanlasa, javob kutayotgan murojaat oxirgi 20 daqiqada tizimda bo'lgan, murojaati eng kam operatorga o'zi beriladi va unga xabar keladi. Mijoz jim qolsa murojaat o'zi yopiladi, sababi «Mijoz jim qoldi» (hisobotdagi sabablarda ham alohida); necha kun kutilishi sozlanadi (standart 3 kun). Mijoz qo'ng'iroqni ko'tarmasa ham sozlangan urinishdan keyin (standart 3 marta) «Bog'lanib bo'lmadi» deb yopiladi. Mijoz BIZDAN javob yoki qo'ng'iroq kutayotgan bo'lsa murojaat o'zi yopilmaydi: 1 kundan va 3 kundan keyin mas'ulga (bo'lmasa operatorlarga) «mijoz javobingizni kutyapti» degan xabar boradi. Narx yoki buyurtma so'rab jim qolgan mijozga AI ertasi kuni kunduzi bitta eslatma yozadi (botda va Instagram'da; suhbatni AI olib borayotgan bo'lsa, «kerak emas» degan odamga yozilmaydi; «Sozlamalar → Ish qoidalari → Murojaatlar» da o'chiriladi); raqam bazadagi boshqa mijozga mos kelsa «Shu odammi?» so'raladi. Murojaatni boshqa xodimga berish — suhbat tepasidagi mas'ul nomini bosib (operator o'zinikini yoki mas'ulsizini, rahbar va menejer istalganini; oluvchiga xabar boradi). SIGNALLAR: mijoz yozsa yoki qo'ng'iroq qilsa mas'ulga (bo'lmasa operatorlarga) xabar chiqadi, qisqa ovoz chalinadi va brauzer yorlig'ida javob kerak bo'lganlar soni turadi (ovozni har kim o'z qurilmasida qo'ng'iroqcha panelining tepasidagi karnay tugmasi bilan o'chiradi). «Mijozga javob muddati» (standart 15 daqiqa; «Sozlamalar → Ish qoidalari → Murojaatlar», 0 — o'chiq) tugashiga 5 daqiqa qolganda operatorning o'ziga, o'tib ketganda rahbar va menejerga xabar boradi (chorak soatda ko'pi bilan bitta). Muddat faqat ish vaqtida yuradi: kechasi yozgan mijozniki ertalab ish boshlanganda ketadi. Va'da qilingan qo'ng'iroq vaqti shuncha o'tib, hech kim natija yozmasa ham rahbar va menejerga xabar keladi. Eski «Yozishmalar» va «AI suhbatlar» sahifalari shu yerga birlashtirilgan Mijoz botga yuborgan rasm yozishmaning o'zida ko'rinadi, ovoz, video va fayl tugmasini bosib ochiladi (20 MB gacha); AI rasmda nima borligini bir gapda yozib, mijozga javob beradi, lekin rasmdan o'lcham yoki narx aytmaydi. Mijoz AI'si (bot yoki Instagram) yoqilgan bo'lsa, operator murojaatni ochganda AI yozishmani o'qib «Nima xohlaydi» ni to'ldiradi (buyum va soni, manzil, kun va soat — faqat mijozning o'zi aytgani, «AI yozishmadan yig'di, tekshirib oling» deb belgilanadi) va uzun suhbat tepasiga qisqacha mazmun qo'yadi: nima so'radi, nima kelishildi, nima aniqlanmagan. «Buyurtma ochish» oynasi shu bilan to'ladi, buyurtmani operator o'zi tasdiqlaydi. Mijoz formada tanlagan yoki xodim yozgan narsani AI o'zgartirmaydi. Suhbatni operator olib borayotganda «+» ostidagi «AI javob yozsin» javob matnini tayyorlab beradi: operator tekshiradi, tuzatadi va o'zi yuboradi; qavs ichidagi joy ([vaqtni yozing]) to'ldirilmaguncha yuborilmaydi. Bitta odam bir nechta kanaldan yozsa (Telegram, Instagram, qo'ng'iroq, Kabinet), raqami tasdiqlangan bo'lsa ochiq murojaatlari bittaga o'zi birlashadi; Instagram'da yozib yuborilgan raqamni operator «Ha, shu odam» deb tasdiqlaydi. Mijoz botga ulangan bo'lsa telefon yoki Instagram murojaatidan ham Telegram'ga yozish mumkin. Yopilgandan keyin 7 kun ichida qaytgan mijoz, ishda bo'lsa, oldingi operatoriga beriladi.
- /customers — Mijozlar; /customers/new — yangi mijoz; Qo'ng'iroqlar menyusi: /follow-ups/logs (jurnal), /follow-ups/quality — «Baho va shikoyatlar» (menyuda bitta band, ichida uch bo'lim: «Qo'ng'iroqlar» /follow-ups/quality, «Shikoyatlar» /follow-ups/complaints, «Tarix» /follow-ups/quality-history — qilingan qo'ng'iroqlar), /follow-ups/telephony (telefoniya)
- /tasks — Field vazifalar (faqat haydovchi / joyida yuvuvchi). Tsex ishi — xodimning bo‘lim sahifasida (/workshop/line/:lineId)
- Buyum yorliqlari (QR): korxona «Sozlamalar → Ish qoidalari» da yoqadi, yoqilsa majburiy. Har buyumga yorliq chop etiladi, tsexga qabulda har buyum skanerlanmaguncha yoki yorliqdagi kod kiritilmaguncha buyurtma qabul qilinmaydi. Yorliqni qayta chop etish har doim yangi kod beradi, eski yorliq ishlamay qoladi. Birinchi qabulda skanerlanmagan buyumda buni qabul qiluvchi qiladi, boshqa holatda faqat maxsus huquq bor xodim (standart faqat rahbar; menejerga «Menejer huquqlari» dan beriladi) sabab bilan. Skanerlangan buyumni «Kelmadi» qilib bo'lmaydi. Yoqilgan korxonada yuvish va qadoqlashni boshlash va tugatish, omborga qo'yish, tsexdan berish (tsex ham, haydovchi ham alohida skanerlaydi) va mijozga topshirishdan oldin ham yorliq skanerlanadi, skaner tugma bosilganda o'zi ochiladi. Haydovchi yorliqni mijoz uyida chop etib yopishtiradi: yorliq o'zi chiqmaydi, avval «Tekshirish va yorliq chiqarish» bosiladi, «Hammasi to'g'rimi?» oynasida buyumlar ko'rib chiqiladi va tasdiqlangach chiqadi. Keyin buyumning turi, o'lchami yoki vazni o'zgarsa «Yorliq eskirgan» deb ko'rinadi va «Yangi yorliq» chiqarilmaguncha «Mashinaga oldim» ochilmaydi. Qadoqlash tugagach yakuniy yorliq ham «Yorliq chiqarish» tugmasi bilan chiqadi; printer ishlamasa «Printer ishlamadi» ni sabab bilan belgilaydi va yorliq tsexda chiqadi. Yorliq kodi short_id emas va ekranda ko'rinmaydi.
- Olib ketishda shartnoma: korxona «Sozlamalar → Ish qoidalari → Olib ketishda shartnoma» da yoqadi. Yoqilsa haydovchi mijoz uyida mijoz imzolagan shartnoma blankasini suratga olib buyurtmaga biriktiradi (bir nechta varaq bo'lishi mumkin); rasmsiz «Mashinaga oldim» bosilmaydi. Mijoz imzolamasa «Mijoz imzolamadi» sabab bilan belgilanadi — gilam baribir olinadi, sabab buyurtmada qoladi. Blanka korxonaning o'ziniki, tizim faqat rasmni saqlaydi. Rasmni rahbar, menejer, operator va o'sha buyurtmaning haydovchisi buyurtma sahifasidagi «Shartnoma» blokida ko'radi; ofis rasmni keyin ham biriktira oladi.
- «Tsex» menyusi (gilam tsex ICHIDA, oqim tartibida): /workshop/overview — Umumiy; /workshop/items — Buyumlar; /workshop/places — Joylar; /intake — Tsexga qabul; /returned-orders — Qaytgan buyurtmalar (yetkazishdan qaytgan gilamning taqdiri hal qilinadi); yuvish bo‘limlari (/workshop/line/:lineId — har biri alohida band, masalan «Rotor»); /warehouse — Ombor; /dispatch — Tsexdan berish
- «Logistika» menyusi (gilam tsex bilan mijoz ORASIDA): /ready-orders — Tayyor buyurtmalar (yetkazishni rejalashtirish); /operations/logistics — «Logistika → Haydovchilar» (uch bo'lim: «Hal qilish kerak» — muammolar, mijoz topilmagani ham shu yerda; «Berilmagan»; «Haydovchilar»); /operations/logistics/map — «Logistika → Xarita»; /vehicles — «Logistika → Mashinalar» (GPS tracker). Eski /failed-visits manzili Haydovchilar taxtasiga yo'naltiriladi
- /workshop/overview — «Tsex → Umumiy» (rahbar, menejer, operator): tsexdagi BUYURTMALAR kunlar bo‘yicha. Tepada yakun: bugun nechta buyurtma tayyor bo‘lishi kerak, nechtasi ulgurmasligi mumkin, nechtasining muddati o‘tgan, keyingi kunlardagi nechtasini bugun boshlash kerak. «Qaror kerak»: muddati o‘tgan, muddatiga ulgurmasligi mumkin yoki bir qismi kechadan beri tayyor, qolgani ushlab turgan buyurtma. «Yechim tanlash» tugmasi shu buyurtmada mumkin bo‘lgan yo‘llarni ko‘rsatadi: tayyor qismini hozir yetkazish (buyurtma bo‘linadi), mijoz bilan yangi vaqt kelishish (birinchi muddat hisobotda qoladi, mijozga xabar o‘zi ketmaydi — telefonda aytiladi), xodim tayinlash (faqat rahbar). «Buyurtmalar»: «Bugun va kechikkan», «Ertaga», «Hammasi»; ichida «Qismi tayyor» va «Ikki bo‘limda» saralashi. Har qatorda buyumlar hozir qayerdaligi va holati: «11:00 gacha boshlansin» — ulgurish uchun eng kech boshlash vaqti (ish vaqti kiritilmagan yoki odatdagi vaqt hali yig‘ilmagan bo‘lsa soatsiz, «Bugun boshlansin»), «Hozircha ulguradi», «Ish ketyapti», «Navbatda turibdi». «Bo‘limlar»: har bo‘limda qaysi bosqichda nechta buyum va nechta masala bor. Menyudagi qizil son — «Qaror kerak» dagi buyurtmalar soni. «Keyingi kunlar»: har bo‘limda bugun va keyingi uch ish kunida nechta buyum tayyor bo‘lishi kerak va odatda kuniga nechta chiqadi; odatdagidan ko‘p kun oldindan aytiladi (tsexga hali kelmagan buyumlar kirmaydi, «odatda» 10 ish kunidan keyin chiqadi). Ikkinchi tab «Tahlil» (/workshop/overview?view=analysis, faqat rahbar va menejer): haftalar o‘qlar bilan almashadi; tsexga nechta buyum keldi va nechtasi tayyor bo‘ldi, hafta boshida va oxirida nechta tugallanmagan; buyurtmalarning necha foizi vaqtida tayyor bo‘ldi (muddati shu haftaga tushganlar, birinchi va’da bo‘yicha); kechikkan buyurtmalar nega kechikdi (navbatda turib qolgan, ish cho‘zilgan, muddat qisqa berilgan, tsexga kech kelgan, qayta yuvishga qaytgan yoki sababi aniqlanmadi) — sababni dastur o‘zi topadi, xodim hech narsa yozmaydi; bo‘limlarning oxirgi 30 kunlik xulosasi.
- /workshop/items — «Tsex → Buyumlar» (rahbar, menejer, operator, yuvuvchi, qadoqlovchi): butun tsexdagi har bir buyum bitta ro‘yxatda, eng shoshilinchi tepada. Raqam, mijoz ismi yoki buyum turi bilan qidiriladi. Tablar: «Hammasi», «Navbatda», «Ishlanmoqda», «Qurimoqda», «Tayyor»; bo‘lim va buyum turi bo‘yicha saralash bor. Har qatorda: hozir qaysi bosqichda va qaysi joyda, kimda yoki kim yuvgan, muddati, holati. Bosilsa buyum sahifasi ochiladi: qayerda turgani, yo‘li (yuvish, quritish, qadoqlash) va o‘lchami; tsex xodimi va operatorga narx va mijoz telefoni bu sahifada ko‘rsatilmaydi.
- /workshop/places — «Tsex → Joylar» (o‘sha rollar): tepada joyi yozilmagan buyumlar va «Joyini yozish» tugmasi (rahbar, yuvuvchi, qadoqlovchi yozadi; menejer va operator faqat ko‘radi), pastda «Joylar xaritasi»: «Qabul», «Quritish», «Qadoqlash javoni», «Ombor». Joy bosilsa ichidagi buyumlar chiqadi; sariq belgi — tezkor va shoshilinch buyurtmalar uchun ajratilgan joy. Joylarning o‘zi «Tsex sozlamalari → Joylar» da sozlanadi.
- /workshop/line/:lineId — yuvish bo‘limi sahifalari. Menyuda har bo‘lim (masalan «Rotor», «Nozik buyumlar») ochiladi va ichida alohida sahifalar turadi: «Asosiy» (hammada; xodimda o‘ziga mos, qisqaroq ko‘rinishda), «Yuvish» (/workshop/line/:lineId/wash), «Qadoqlash» (/workshop/line/:lineId/pack) — qo‘shimcha ish («Dazmol») rahbar, menejer va operator menyusida yo‘q: u bitta buyum turining ishi, unga «Asosiy»dagi «Qo‘shimcha ish» kartochkasidan o‘tiladi. Xodimda qo‘shimcha ishga ruxsati bo‘lsa o‘sha sahifa ham menyuda. Rahbar, menejer va operatorda ular «Tsex» ichida; yuvuvchi va qadoqlovchida faqat o‘z bo‘limi va o‘zi qiladigan ishlar. Bo‘limda bir nechta ish qiladigan xodimda «Asosiy»dan keyin «Qo‘limda» turadi: o‘zi hozir ishlayotgan hamma buyum, qaysi ish bo‘lishidan qat’i nazar. Telefonda pastda bo‘lim, sahifa tepasida «Asosiy», «Qo‘limda», «Yuvish», «Dazmol», «Qadoqlash» qatori. Korxonada bo‘lim bo‘lmasa ham shu sahifalar bor, bo‘limga biriktirilmagan buyum bo‘lsa «Bo‘limsiz» ham chiqadi. Rahbar, menejer va operatorda «Asosiy»: tepada «E’tibor kerak» (nima kutib qoldi, qaysi buyum odatdagidan uzoq ishlanyapti, xodimi yozilmagan yoki bloklangan xodimda qolgan buyum), keyin «Buyumlar holati» (yuvish navbatidan qadoqlanmoqdagacha; kartochkani bossa o‘sha ro‘yxat ochiladi, «Qurimoqda» — oynada), buyum turi bo‘yicha jadval (qaysi turdan nechta qayerda va bugun nechtasi tayyor bo‘ldi), keyin hozir kim nima qilyapti (buyum, joyi, vaqti), kim bo‘sh va davomat yuritilsa kim hozir ishda yo‘q; oxirida «AI xulosasi»: oxirgi 30 kun (bugun kirmaydi) bo‘yicha buyum qaysi ish navbatida ko‘p kutayotgani, tsexda o‘rtacha qancha turishi, shu ishni asosan qiladigan xodim ishda bo‘lmagan kunlari navbat uzayganmi va kimga ruxsat berish yordam berishi (oxirgi ikkitasi faqat rahbar va menejerga), «Savol berish» shu bo‘lim haqida chatni ochadi; bitta turdan kamida 5 ta buyum yuvilib, qadoqlanmaguncha «Xulosa uchun ma’lumot hali kam» deb turadi; turga quritish vaqti kiritilmagan bo‘lsa, yuvilgandan keyingi vaqtning qanchasi qurish, qanchasi navbat ekani noma’lumligini aytadi va vaqtni kiritishni so‘raydi (bo‘lim sozlamasida turning «Yo‘l» oynasi). Yuvish tugaganda xodim «Quruq chiqdi» yoki «Ho‘l, quritishga qo‘yaman»ni tanlaydi: quruq buyum darrov keyingi ishga o‘tadi, ho‘li «Qurimoqda»da turadi va qaysi quritish joyiga qo‘yilgani so‘raladi. Bo‘limda quritish joyi «so‘ralmasin» deb qo‘yilgan bo‘lsa ham quriydigan turda joy ixtiyoriy so‘raladi; yozilmay qolsa kartada «Joyi yozilmagan» turadi va qadoqlash boshlanguncha «Joyini yozish» yoki «Ko‘chirish» tugmasi bilan yozsa yoki o‘zgartirsa bo‘ladi (yuvuvchi, qadoqlovchi, rahbar). Qurish vaqti buyum turidan olinadi, lekin yuvuvchi tugatish oynasida «Vaqtni o‘zgartirish» bilan shu buyumga boshqa vaqt qo‘ya oladi. Vaqti to‘lgan, lekin hali ho‘l buyumda kartadagi quritish blokidan «Vaqtni o‘zgartirish» (telefonda qalam belgisi) → «+1 soat» uni «Qurimoqda»ga qaytaradi va eslatma qayta keladi; bu faqat shu buyumga ta’sir qiladi, turning odatdagi vaqti o‘zgarmaydi. Keyingi ish boshlangach vaqt o‘zgarmaydi. Parda avval quriydi, keyin dazmolga, undan keyin qadoqlashga o‘tadi; qurish vaqti to‘lgan buyum navbatga o‘zi tushadi. Ofisning «Yuvish» va «Qadoqlash» sahifasi: har xodim kartasi va qo‘lidagi buyumlar (qabul joyi, qancha vaqtdan beri, ulushi), «Navbatda», «Bajarilgan». «Uzoq turib qoldi» — shu turdagi buyum shu ishda odatda turadigan vaqtdan ikki barobar ko‘p turgan. «Odatda» — korxonaning oxirgi 60 kundagi o‘z ishidan, kamida 5 ta buyum bo‘lsa; undan kam bo‘lsa ishda 1,5 soat, navbatda 3 soat (navbatda chegara hech qachon 3 soatdan oshmaydi). «Sozlamalar → Davomat»da ish vaqti kiritilgan bo‘lsa tun va dam olish kuni sanalmaydi; kiritilmagan bo‘lsa hamma soat sanaladi. Qurish vaqti kechikish emas, navbat buyum qurigandan yoki oldingi qo‘shimcha ish tugagandan sanaladi; quritish vaqti belgilanmagan buyum bir sutkadan keyin eslatiladi. «Xodimi yozilmagan» — ish boshlangan, lekin buyumda xodim yo‘q; «Bloklangan» yoki «Ruxsati olingan» — buyum shu xodimda qolgan, uni boshqa xodimga berish kerak. «Xodim tayinlash» va «Jamoa» faqat rahbarda. Yuvuvchi va qadoqlovchi sahifasi: navbat, qo‘lidagi ish va bajarilgan ishlari, har buyum to‘liq karta bilan; kartada shu buyumning yo‘li ko‘rinadi (qaysi ish tugagan, hozir qaysi, yana nima qolgan); o‘lcham, narx va yordamchilar «Yuvishni boshlash» bosilganda, quritish joyi yoki javon tugatish tugmasi bosilganda oynada so‘raladi. «Tsexda» / «Javonda» tugmasi — qaysi joyda nima turgani
- /workshop/lines — Tsex sozlamalari (faqat rahbar; menyuda «Korxona» ostida): tsexning ichki bo‘limlari, masalan «Rotorda yuviladigan buyumlar» va «Nozik buyumlar». Kategoriya bo‘limga biriktiriladi va buyum o‘sha navbatga o‘zi tushadi; bo‘limga biriktirilmagan buyumni hamma ko‘radi. «Bo‘limlar» tabida har bo‘lim kartasi: buyumlari, xodimlari, har ishga necha kishi va ogohlantirish. Bo‘lim sahifasidagi «Xodimlar» blokida har xodim qatorida ishlari tugma bo‘lib turadi (Yuvish, Dazmol, Qadoqlash) — bosilsa shu zahoti saqlanadi; «Xodim qo‘shish» shu bo‘limda ishi yo‘q tsex xodimini qo‘shadi. Masalan Rotorda faqat yuvadi, Nozik buyumlarda yuvadi, dazmollaydi va qadoqlaydi. Bitta bo‘limda biri hamma ishni, boshqasi faqat dazmolni qilishi mumkin. Shu blokdagi savol «Bitta xodim ham yuvib, ham qadoqlay oladimi?»: «Ha, belgilanganiga qarab» — kim nima qilishi faqat o‘z tugmalariga bog‘liq (kichik tsex); «Yo‘q, alohida odamlar» — bitta xodimga ham yuvish, ham qadoqlash berilmaydi, dazmolga tegmaydi (katta tsex). «Xodimlar» tabi butun tsexni jadvalda ko‘rsatadi; ish bo‘lim sahifasida o‘zgartiriladi. Bo‘lim ochilmagan korxonada hamma buyum «Bitta navbat»da — xodimlar ishi va shu savol o‘sha sahifada. «Joylar» tabida (/workshop/lines?tab=places) qabul, quritish, qadoqlash javoni va ombor joylari sozlanadi: joy qo‘shiladi, joy so‘ralishi (o‘chiq / ixtiyoriy / majburiy), joylar soni va tezkor joylar belgilanadi; bo‘lim qaysi joyni ishlatishi bo‘lim sahifasida «Tahrirlash» oynasida tanlanadi. Ombor o‘zining «Saqlash» tugmasi bilan saqlanadi. Qo‘shimcha ish («Dazmol») buyum turi bilan beriladi («Faqat parda»). Har ish o‘z haqi bilan yoziladi. Bo‘lim sahifasida har buyum turining yo‘li turadi (yuvish, quritish, dazmol, qadoqlash); «Yo‘l» tugmasida quritish yoqiladi yoki o‘chiriladi, vaqti yoziladi va ish qachon qilinishi tanlanadi: har doim, odatda qilinadi yoki mijoz so‘rasa. Belgilanmagan xodim o‘z ishini hamma bo‘limda qiladi. Bo‘limda biror ishga ruxsatli odam bo‘lmasa, shu ishni qiladigan hamma ko‘radi
- Qo‘shimcha ishlar (ruxsati bor xodim menyusida alohida sahifa; rahbar bo‘limning «Asosiy» sahifasidan ochadi va «Xodim tayinlash» bilan ishni kimgadir beradi — ruxsati yo‘q xodimni ham tanlash mumkin; /workshop/works manzili o‘sha yerga olib boradi): yuvishdan oldingi va keyingi ishlar navbati, masalan «Dazmol». Ish tugamaguncha buyum yuvish yoki qadoqlash navbatida ko‘rinmaydi. Ishlar «Xizmatlar» → kategoriya tahririda qo‘shiladi: qachon bajariladi (olib ketishda va yetkazishda — haydovchi; yuvishdan oldin va keyin — tsex), har doim, odatda qilinadi yoki mijoz so‘rasa, mijozga narxi va xodimga haqi. Har doim qilinadigan ishning alohida narxi yo‘q, u xizmat narxining ichida. «Odatda qilinadi» — ishning o‘z narxi bor, yangi buyurtma formasida va haydovchi oynasida belgilangan turadi, mijoz xohlamasa belgi olinadi; Kabinet va bot uni o‘zi belgilamaydi. Yangi qo‘shilgan ish «Mijoz so‘rasa» bo‘ladi. Ho‘l buyum ish sahifasida «Qurimoqda»da turadi, qurigach «Navbatda»ga o‘tadi. Mijozga narxi m² yoki kg ga, «Alohida qator» hisobida donasiga ham yoziladi. Tsexdagi ish haqi xizmat birligiga, haydovchiniki donaga yoziladi va safar haqiga qo‘shiladi. Keyingi ishga ham ruxsati bor xodim tugatish oynasida «Tugatib, dazmolni boshlash» yoki «Tugatib, qadoqlashni boshlash»ni bosa oladi; buyum ho‘l bo‘lsa bu tugma chiqmaydi. Hech kimga ruxsat berilmagan ishni yuvuvchilar (yuvishdan oldin) yoki qadoqlovchilar (keyin) bajaradi
- /services — Xizmatlar katalogi; /users — Xodimlar (jadval); /users/:id — xodim profili
- /cash-handover — To'lov qabul qilish; /finance/* — Moliya (income, cash-close, cashboxes, owner, expenses, waivers)
- /debtors — Qarzdorlar; /payroll/payday — Maosh berish; /payroll — Ish haqi varaqalari
- /reports/* — Hisobotlar (overview, orders, services, workforce, customers, finance)
- /customer-results — «Murojaatlar bo‘yicha» (menyuda «Hisobotlar» ichida; rahbar va menejer; ilgari «Natijalar» deb atalardi): murojaatlar natijasi hisoboti, tepada davr tanlanadi va har raqam o'tgan teng davr bilan solishtiriladi. Olti bo'lim, har biri avval xulosani so'z bilan aytadi: 1) davr qanday o'tdi — nechta murojaat keldi, nechtasi buyurtma bo'ldi (foiz, o'tgan davrdan necha punkt yaxshi/yomon), birinchi javob (o'rtacha daqiqa) va yangi mijozlar (birinchi buyurtmasi shu davrda); 2) voronka — keldi → gaplashildi → buyurtma ochildi, yangi odamlar va oldin buyurtma berganlar alohida; 3) kanallar — qayerdan (Instagram, Telegram, qo'ng'iroq, javobsiz qo'ng'iroq, do'kon…) qancha murojaat, buyurtma, buyurtmaga aylanish foizi va shu murojaatlardan ochilgan buyurtmalar summasi; 4) nega yo'qotyapmiz — voz kechish sabablari; tez javob natijaga ta'siri — 5 daqiqa ichida, 5–30 daqiqa va 30 daqiqadan keyin javob berilgan murojaatlarning nechtasi buyurtma bo'lgani; 5) operatorlar — har xodim nechta murojaat olgan, gaplashgan, buyurtma, foiz, birinchi javob va o'tkazib yuborilgan qayta qo'ng'iroqlar («Keyinroq» da kelishilgan vaqtdan 1 soat ichida natija yozilmagan); 6) yangi mijozlar qaytib kelyaptimi — birinchi buyurtma oyi bo'yicha 1, 3 va 6 oyda ikkinchi buyurtma bergan ulush; qaytarish ishi foyda beryaptimi — nechta doimiy mijoz qaytmagan, davrda nechtasiga qaytarish qo'ng'irog'i rejalashtirilgan, gaplashilgan, qaytgan va tushum (ro'yxatning o'zi «Mijozlar → Yo'qotilgan» da). Mijozlar bahosi bu yerda emas — «Baholar bo‘yicha» hisobotida. Reja (operator o'zi qo'ng'iroq qilishni rejalashtirgani) «murojaat keldi» ga kirmaydi. Tepada to'rt asosiy raqam kichik kunlik grafik bilan (murojaat, buyurtmaga aylanish, murojaatdan tushum, birinchi javob) va oxirgi 12 hafta grafigi. Operatorlar jadvalidagi qator bosilsa operatorning alohida sahifasi ochiladi (/customer-results/operators/<id>): jamoa o'rtachasi bilan solishtirish, haftalik javob tezligi, voz kechish sabablari va kech javob berilgan yoki qayta qo'ng'irog'i o'tkazib yuborilgan murojaatlar ro'yxati. Eski «Hisobotlar → Mijozlar» sahifasi shu yerga yo'naltiriladi; mijozlar qarzi — «Qarzdorlar» da. AI yordamchi ham shu raqamlarni biladi: «murojaatlarning nechtasi buyurtma bo'ldi», «qaysi kanal yaxshi», «nega yo'qotyapmiz», «operatorlar qanday ishlayapti» deb so'rash mumkin; ertalabki tahlil esa buyurtmaga aylanish 10 punktdan ko'p pasaysa, birinchi javob sekinlashsa, qayta qo'ng'iroqlar vaqtida qilinmasa yoki bitta voz kechish sababi keskin ko'paysa ogohlantiradi
- /announcements — E'lonlar (menyuning «Marketing» bo‘limida; faqat rahbar): mijozlar uchun aksiya, yangilik va ish tartibi haqidagi e'lonlar. Har e'londa sarlavha, matn, ixtiyoriy rasm, tugma («Buyurtma berish» — tanlangan buyum bilan, masalan Gilam yoki Parda, turini mijoz formada o'zi tanlaydi; «Batafsil» yoki tugmasiz), boshlanish va tugash sanasi, kimga (hammaga, buyurtma berganlarga, hali buyurtma bermaganlarga) va «bosh sahifada birinchi tursin» belgisi. E'lon mijoz Kabinetining bosh sahifasida «Yangiliklar» karuselida chiqadi, bosilsa to'liq sahifasi ochiladi. «Telegram botga ham yuborish» yoqilsa e'lon korxona botiga ulangan mijozlarga xabar bo'lib boradi: kechasi (21:00–09:00) yuborilmaydi, botga haftasiga ko'pi bilan 2 ta e'lon, yuborilgan xabarni qaytarib bo'lmaydi (keyingi tahrir faqat Kabinetdagi e'lonni o'zgartiradi). Mijoz xabar ostidagi «Bunday xabarlar kerak emas» tugmasi bilan e'lonlardan voz kechadi — buyurtma xabarlari kelaveradi. E'londa SMS yo'q — SMS jo'natma alohida «SMS xabarnoma» sahifasida. Ro'yxatda har e'lonning natijasi: nechta mijoz ko'rdi, tugmani bosdi, bosgandan keyin 7 kunda murojaat qoldirdi, botda nechtasiga yetdi va nechtasi voz kechdi. Botdagi AI amaldagi aksiyalarni biladi va so'ralganda aytadi. E'lon matnidagi promokodning aksiyasi tugasa yoki to'xtatilsa, e'lon mijozlardan o'zi olinadi («Tugagan» tabida «Aksiyasi to'xtagan» deb turadi) va aksiya davom ettirilsa o'zi qaytadi.
- /articles — Maqolalar (menyuning «Marketing» bo‘limida; faqat rahbar): mijozlarga foydali maslahatlar, masalan «Gilam uzoq xizmat qilishi uchun 5 ta qoida». E'londan farqi: muddati yo'q, matni uzun va qismlarga bo'lingan. Maqolada muqova, sarlavha, qisqa mazmun, qismlar (har birida sarlavha, matn va ixtiyoriy rasm; tartibi tutqichdan surib almashtiriladi) va oxirida taklif qilinadigan xizmat bor. O'ngdagi «Tayyor namunalar»dan «Olish» bosilsa matn formaga tayyor tushadi, «AI yozib bersin» esa sarlavhaga qarab qoralama yozadi — ikkalasini ham rahbar o'qib, o'zi chiqaradi. Mijoz maqolani Kabinet bosh sahifasidagi «Foydali maslahatlar»da ko'radi. «Telegram botga ham yuborish» yoqilsa botga qisqa xabar va «O'qish» tugmasi boradi (haftada 2 ta chegarasi e'lonlar bilan umumiy). Ro'yxatda har maqolani nechta mijoz o'qigani va undan nechta buyurtma ochilgani turadi. Maqolani mijozdan yashirish: maqola ichida «⋯» → «Qoralamaga qaytarish».
- /promotions — «Aksiyalar» (menyuda «Marketing → Aksiya va bonus»): promokod va kanal bonusi. Kim yaratadi, o'zgartiradi va to'xtatadi — sozlanadigan «Aksiyalarni boshqarish huquqi» (default faqat rahbar; operatorga «Sozlamalar → Ish qoidalari → Kim nima qiladi» dan, menejerga «Menejer huquqlari» dan beriladi). Buyurtmaga KOD QO'SHISH bu huquq emas: buyurtmani tahrirlay oladigan har kim buyurtma ochishda «Promokod» maydonida yoki buyurtma sahifasidagi «Hisob» → «Chegirma» oynasida kiritadi; noto'g'ri kod bilan buyurtma ochilmaydi, sababi aytiladi (kod yo'q, muddati tugagan, limit tugagan, mijoz allaqachon foydalangan, faqat yangi mijozlar uchun). Ikki turi bor: «Kod kiritilganda» (masalan BAHOR20; katta-kichik harf farqsiz) va «Bot yoki ilova orqali» — mijozning shu kanal orqali BIRINCHI buyurtmasiga avtomatik bonus (botdagi AI suhbatidan kelgan buyurtma ham bot hisoblanadi; operator murojaatsiz, oddiy qo'ng'iroqdan ochgan buyurtmaga bonus berilmaydi). Mijoz kodni o'zi ham kiritadi: botda «So'rovni tekshiring» kartasidagi «🎟 Promokod kiritish» tugmasi, Kabinetda «Buyurtma berish» formasidagi «Promokodingiz bormi?»; kod darhol tekshiriladi, yaroqsiz kod bilan so'rov yuborilmaydi. Kanal bonusi botda kartada, Kabinetda forma tepasida oldindan aytiladi. Murojaat buyurtmaga bog'langanda kod va bonus buyurtmaga o'zi qo'shiladi (buyurtma tarixida yoziladi). Kod va bonus ikkalasi bo'lsa buyurtmada ikkalasi turadi va gilam o'lchangach kattasi qo'llanadi; qo'llanmagani limitni yemaydi. Chegirma foiz (ixtiyoriy «ko'pi bilan» summa bilan) yoki summa; shartlar: buyurtma kamida N so'm (gilam o'lchangandan keyingi YAKUNIY summada tekshiriladi), faqat yangi mijozlar; muddat (tugash kuni ham kiradi), jami limit, bir mijozga necha marta (standart 1). QO'SHILMAYDI: bitta buyurtmaga bitta chegirma — qo'lda chegirma va aksiya (yoki promokod va kanal bonusi) bo'lsa KATTASI qo'llanadi; «Hisob» kartasida qo'llanmagan aksiya sababi bilan ko'rinadi. Haydovchi va operator foizi aksiyadan OLDINGI summadan hisoblanadi — reklama xarajatini kompaniya ko'taradi. Bekor qilingan buyurtma limitni bo'shatadi; aksiya buyurtmada ishlatilgandan keyin kod va chegirmani o'zgartirib bo'lmaydi (nomi, muddati, limitlari va to'xtatish ochiq). Sahifa tepasida bitta karta: bu oy aksiyalar bilan nechta buyurtma (nechtasi yangi mijoz), berilgan chegirma va yakunlangan buyurtmalardan tushum (tushumni faqat rahbar va menejer ko'radi), bonus dasturi holati. «Ishlayotgan va rejadagi» — har aksiya alohida kartada: nomi, kodi, chegirmasi va sharti, muddati, bu oygi buyurtma, yangi mijoz va berilgan chegirma, limitdan qanchasi ishlatilgani. Karta pastida ogohlantirish va bitta tugma chiqadi: 3 kun ichida tugaydi («Uzaytirish»), limit tugay deb qoldi («Limitni oshirish»), kodni 2 hafta va undan ko'p hech kim ishlatmadi («Kodni tarqatish»). «Tugagan va to'xtatilgan» — jadval, jami buyurtma va jami chegirma bilan (holati: To'xtatilgan, Tugagan, Limit tugagan). Aksiya bosilsa o'z sahifasi ochiladi: davr (Bu oy, O'tgan oy, 3 oy, Hammasi) bo'yicha natija, mijozlar qayerdan kelgani (xodimga aytgan, bot, Kabinet, «SMS'dan keyin»), boshqa chegirma kattaroq chiqqan buyurtmalar soni, muddat va limit, buyurtmalar ro'yxati, kodli aksiyada esa kodni SMS, Kabinetdagi e'lon yoki nusxalash bilan tarqatish. «Faqat yangi mijozlarga» kodining SMS va e'loni «hali buyurtma bermaganlar» guruhi bilan ochiladi. SMS xabarnoma matnida aksiya kodi bo'lsa (masalan BAHOR20), jo'natma shu aksiyaga o'zi bog'lanadi — hech narsa tanlanmaydi; «SMS'dan keyin» — SMS olgan va 30 kun ichida kodni ishlatgan mijoz (bu ketma-ketlik, SMS sabab bo'lganini aniq bilib bo'lmaydi); jo'natma sahifasida «Jo'natmadan keyin N kishi kod bilan buyurtma berdi». Har mijozga alohida (shaxsiy) kod yo'q — SMS matni o'zgarmas, umumiy kod ishlatiladi. Uchinchi tur — «Do'st tavsiyasi»: mijoz o'z havolasini do'stiga yuboradi; do'st shu havola orqali botni ochib birinchi buyurtma bersa, unga chegirma (aksiyadagi summa yoki foiz) o'zi qo'llanadi; do'stning buyurtmasi YAKUNLANGANDA taklif qilgan mijozga keyingi buyurtmasiga qat'iy summa chegirma beriladi (muddati standart 90 kun) va botda xabar boradi; mukofot keyingi buyurtmada o'zi qo'llanadi, buyurtma bekor qilinsa qaytadi. Faqat havola orqali hisoblanadi — do'st to'g'ridan-to'g'ri operatorga qo'ng'iroq qilsa, hisobga kirmaydi (operator «kim tavsiya qildi» deb belgilamaydi). Faqat hali buyurtma bermagan odam do'st hisoblanadi; bir vaqtda bitta «Do'st tavsiyasi» faol bo'ladi (muddati tugagani yangisini ochishga to'sqinlik qilmaydi); jami limit faqat kelgan do'stlarni sanaydi, limit tugasa yangi do'stga chegirma va'da qilinmaydi, lekin ishlab topilgan mukofot kuchida qoladi; birinchi do'st buyurtma bergach taklif qilganning mukofot summasi va muddati o'zgarmaydi; boshqa chegirmalar bilan qo'shilmaydi — kattasi. Buyurtma «Hisob» kartasida «Taklif qilgan: …» yoki «Do'st taklifi uchun mukofot: …» yoziladi.
- /promotions/bonus — «Marketing → Aksiya va bonus → Bonus»: mijozlardagi bonus jami, shu oy berilgani (manbasi bilan), ishlatilgani va yongani, 30 kunda muddati tugaydigani, kimda qancha bonus borligi (qidiruv bilan) va xodimlar kimga nima uchun sovg'a bergani. Sozlash — shu sahifadagi «Qoidalar» kartasida «O'zgartirish» (/promotions/bonus/rules, faqat rahbar). BONUS DASTURI (rahbar yoqadi, standart o'chiq): mijozning so'mdagi bonus balansi; Kabinetda ro'yxatdan o'tgani (bir marta, birinchi kirganda, eski mijozlarga ham), tug'ilgan kuni (sana kamida 30 kun oldin kiritilgan bo'lsa) va keshbek (yakunlangan buyurtmaning haqiqatan to'langan pulidan foiz; qarz keyin to'lansa, o'shanda farqidan qo'shiladi; kassir pulni mijozga qaytarsa, shu puldan yozilgan keshbekning ishlatilmagan qismi ham qaytib olinadi) uchun tushadi, keyingi buyurtmada o'zi ishlatiladi (buyurtmaning ko'pi bilan 30% — sozlanadi), har bonus 12 oy amal qiladi. Kassaga tegmaydi — buyurtma summasini kamaytiradi. Dastur o'chirilsa mijozlardagi bonus saqlanadi (muddati o'taveradi), lekin Kabinetda ko'rinmaydi va yangi buyurtmaga qo'llanmaydi; ochiq buyurtmalarda ishlatilgan bonus joyida qoladi. MIJOZGA SOVG'A: shu sahifa tepasidagi «Sovg'a berish» (avval mijoz ismi yoki telefoni bilan topiladi) yoki mijoz sahifasidagi «Bonus va sovg'alar» kartasi → «Sovg'a berish» — norozi bo'lgan, kechikkan, buyumi shikastlangan yoki doimiy mijozga keyingi buyurtmaga bir martalik chegirma (foiz — ko'pi bilan bonus dasturidagi foiz, yoki summa), shaxsiy promokod yoki bonus (dastur yoqilgan bo'lsa). Chegirma va promokod muddati: 1 oy, 3 oy, 6 oy (standart), 1 yil yoki muddatsiz. SHAXSIY PROMOKOD (masalan DILNOZA20): chegirma o'zi qo'llanmaydi, mijoz kodni xohlagan buyurtmasida Kabinet yoki botda yozadi yoxud operatorga aytadi (operator buyurtmadagi «Chegirma» oynasiga kiritadi); faqat shu mijozga, bir marta ishlaydi, boshqa mijozga rad etiladi; kod mijoz sahifasidagi «Sovg'alar»da va mijozning Kabinetida turadi. Kim bera oladi — sozlanadigan «Mijozga sovg'a berish» huquqi (default faqat rahbar; operatorga «Sozlamalar → Ish qoidalari → Kim nima qiladi» dan, menejerga «Menejer huquqlari» dan). Boshqa xodim bersa rahbarga xabar boradi. Mijozga bot va Kabinetda xabar boradi (ichki sabab va izoh aytilmaydi — faqat «Noqulaylik uchun uzr» yoki «Rahmat»). Chegirma mijozning keyingi buyurtmasiga o'zi qo'shiladi (aksiya bilan qo'shilmaydi — kattasi; bonus ustidan ishlatiladi); operator uni buyurtmadan olib tashlasa sovg'a mijozda qoladi; buyurtma bekor qilinsa qaytadi; ishlatilmagan chegirmani «Qaytarib olish» mumkin. Bonus haqida ham bot va Kabinetga xabar boradi: ro'yxatdan o'tgani uchun bonus tushganda, tug'ilgan kun bonusi tushganda va bonus 7 kunda yonadigan bo'lsa; keshbek «buyurtma yakunlandi» xabarida bitta qator. BONUS QR: bonus dasturi yoqilganda Kabinetda «Profil → Hisob» guruhida «Bonus» qatori chiqadi, bosilsa «Bonus» sahifasi ochiladi (balans, sovg'alar, tarix); bosh sahifadagi bonus kartasi ham shu sahifani ochadi. «QR kodni ko'rsatish» tugmasi (Bonus sahifasida va bosh sahifadagi bonus kartasida) katta QR oynasini ochadi. Mijoz kelganda QR'ni xodimga ko'rsatadi; xodim sarlavhadagi «Mijoz QR kodi» tugmasi bilan skanerlaydi (kamera yoki USB skaner) — mijoz, bonusi, kutayotgan sovg'asi va ochiq buyurtmalari chiqadi. QR har daqiqada almashadi (skrinshot ishlamaydi). Bonus baribir buyurtmaga o'zi qo'llanadi — QR mijozni telefon so'ramay topish uchun; haydovchi QR skanerlamaydi, u faqat bonus ayirilgan summani oladi. Yangi bonus (Kabinet sovg'asi, tug'ilgan kun, keshbek, xodim bergan bonus) mijozning hali yopilmagan buyurtmasiga DARHOL qo'llanadi — masalan telefonda buyurtma bergan mijoz gilami o'lchangandan keyin Kabinetga kirsa ham, topshirishda kamroq to'laydi (mijoz Kabinetda shu buyurtmaga bonusni o'chirgan bo'lsa — yo'q).
- /sms — «SMS» (menyuning «Marketing» bo‘limida ochiladigan «SMS» menyusi; faqat rahbar). Ichida uch sahifa, hammasi bitta SMS hisobidan: «Hisob» (/sms) — SMS pulining yagona joyi: «Balans» kartasi — qancha pul bor, taxminan nechta buyurtma SMS'iga yetadi, SMS holati («SMS ishlayapti», «Balans kam qoldi», «SMS'lar ketmayapti», «SMS o'chiq») va sababi, «Balansni to'ldirish» tugmasi, bitta buyurtma SMS'i va bitta xabarnoma SMS'ining taxminiy narxi; «Shu oy» kartasi — tarifdagi tekin SMS'dan nechtasi ketgani va qolgani, balansdan buyurtma SMS'lariga va xabarnomalarga ketgan pul hamda jami; pastda «Harakatlar» — to'ldirishlar, Cleanet sovg'asi, har xabarnoma bitta qator (hisobotiga havola, yuborilayotgani narxi keyin chiqadi), buyurtma SMS'lari oyiga bitta qator; yig'indisi balansga teng. Click to'lovi tasdiqlanmagan bo'lsa tepada aytiladi. «Xabarnomalar» (/promo-sms) — quyida. «Avtomatik xabarlar» (/sms/auto) — mijozga o'zi ketadigan HAMMA xabar bitta joyda, Telegram va SMS birga (ilgari «Sozlamalar → Mijozlarga xabarlar» edi, u olib tashlandi): tepada ikki kanal kartasi — Telegram (mijoz boti ulanganmi, nechta faol mijoz botda, tekin; botsiz mijozlarga faqat SMS yetishi) va SMS (yoqish/o'chirish, bu oy nechtasi ketdi, tekin SMS'dan qancha qoldi, nechtasi ketmadi va «nega?» — sababi bilan); keyin «Qaysi xabar qayerga ketadi» — bosqich bo'yicha (Olib ketish, Tayyor va yetkazish, Pul, Kirish), har xabarda qachon ketishi, mijoz o'qiydigan SMS matni namunasi va ikki o'chirgich: Telegram (tekin) va SMS (bitta SMS taxminiy narxi bilan); Kabinetga kirish kodi faqat SMS'da; keyin kimga SMS (faqat botda yo'q mijozga yoki hammaga), SMS'dagi korxona nomi, Kabinet havolasi va QR. Obuna (Cleanet'dan foydalanish to'lovi) SMS'dan alohida — «Sozlamalar → Obuna».
- /promo-sms — «SMS → Xabarnomalar» (rahbar; menejerga «Menejer huquqlari» dagi «SMS xabarnomalar» o'chirgichi bilan beriladi — u menyuda faqat shu sahifani ko'radi, qoidalarni qabul qilish va balansni to'ldirish faqat rahbarda): mijozlarga reklama SMS jo'natmasi (aksiya, chegirma, yangilik). Faqat aksiya SMS'iga ROZI bo'lgan mijozlarga boradi; qora ro'yxatdagilarga rozilik bo'lsa ham bormaydi (rozilik Kabinet «Profil» o'chirgichida yoki mijoz kartasidagi «⋯» menyusida). Kimga: hamma rozilar, buyurtma berganlar, hali buyurtma bermaganlar, oxirgi buyurtmasidan N kun o'tganlar, doimiy mijozlar yoki yo'qotilgan (o'z ritmida qaytmagan) mijozlar. Sahifada uch tab: «Matnlar» (ustida korxonaning SMS'dagi nomi, rahbar uni shu yerdagi «O'zgartirish» oynasida almashtiradi — buyurtma SMS'lari o'chiq bo'lsa ham; nom o'zgarsa tasdiqlangan matnlar Eskiz tekshiruviga qaytadan yuboriladi) — matn yoziladi va Eskiz moderatsiyasidan bir marta o'tadi (tasdiqlangan matn o'zgarmaydi va qayta-qayta ishlatiladi, rad etilgani tuzatiladi; matn to'liq yoziladi — o'zgaruvchan qism yo'q, mijozga aynan shu matn boradi; boshqa foiz yoki sana kerak bo'lsa yangi matn qo'shiladi); «Jo'natmalar» — «Yangi SMS jo'natma» uch qadam: tasdiqlangan matn, kimga (har guruh yonida odamlar soni), qachon («Hozir» yoki aniq vaqt). «Hozir yuborish» qisqa tasdiqdan keyin ketadi va balans yetmasa ochilmaydi; rejalashtirilganida ro'yxat va narx yuborish paytida hisoblanadi, balans o'shanda yetmasa xabarnoma ketmaydi va pul yechilmaydi. Matn «<korxona SMS nomi>: <matn>» shaklida, faqat lotin, ko'pi bilan 2 SMS. Yuborilgan jo'natma sahifasi — faqat natija (nechtasi ketdi, yetdi, yetmadi; ketmaganlar sababi bilan; yetkazish holati Eskiz'dan avtomatik yangilanadi). Faqat 09:00–18:00 da yuboriladi (qonun bo'yicha 18:00 dan 09:00 gacha reklama SMS taqiqlangan; kechki vaqt ertalab 09:00 ga suriladi, yarim qolgan jo'natma ertasi 09:00 da davom etadi), bir mijozga 30 kunda ko'pi bilan 2 ta. Rozilik faqat mijozning o'zidan — avtomatik «rozi» qilib bo'lmaydi (qonun: yozma yoki elektron rozilik). «Jo'natmalar» tepasida doim (birinchi jo'natmagacha ham) bitta karta: «SMS olishga rozi» — rozi mijozlar soni manbalari bilan va «Ko'paytirish» (Kabinet havolasi, QR kod, bot va xodim orqali rozilik); «Balans yetadi» — balans nechta xabarnoma SMS'iga yetadi, xabarnomaga qolgan summa, bittasining taxminiy narxi va «To'ldirish» tugmasi (jami balans nomi yonidagi «?» da); jo'natma bo'lgach «Shu oy yetkazildi» — yetgan SMS soni va sarf, hali yakunlanmagani bilan. Birinchi jo'natmagacha 4 qadam: qoidalar, tasdiqlangan matn, rozi mijozlar, yetarli balans. Sahifadagi uchinchi tab «Qoidalar» ikki qism: «Tizim o'zi cheklaydi» (faqat rozilarga, 09:00–18:00, 30 kunda 2 ta, faqat Eskiz tasdiqlagan matn, narx faqat so'mda, balans yetganicha — xuddi shu ro'yxat jo'natma formasida «Tizim nimani o'zi cheklaydi?» ostida) va qonun bo'yicha korxona javobgarligi — reklama qonuni, Prezident qarori va Eskiz talablari manbasi bilan; birinchi jo'natmadan oldin rahbar ularni bir marta qabul qiladi, aks holda jo'natma ochilmaydi. Narxni chet valyutasida yozib bo'lmaydi. Matn yozilayotganda ostida mijozga aynan qanday borishi (korxona nomi bilan) va jonli tekshiruv chiqadi: lotin harflari (kirill harfi yoki emoji SMS narxini taxminan ikki baravar oshiradi), SMS soni, chegirma bo'lsa muddati, telefon («Raqamni qo'shish» tugmasi bilan), isbotsiz «eng …» da'vosi, valyuta, sovg'ali aksiya. Namuna bosilsa yozilgan matn o'rniga tushadi, «Yozgan matnimni qaytarish» uni qaytaradi. «Ancha vaqtdan beri kelmaganlar» da muddat hafta/oy/yilda tanlanadi yoki istalgan kun yoziladi. Pul korxonaning SMS balansidan: avval taxminiy summa band qilinadi, 2 kundan keyin haqiqiy narx bilan hisoblanadi va ortgani qaytadi. Ketayotgan va rejadagi jo'natmalar tepada «Hozir va rejada» kartalarida (ketayotganida nechta kishidan nechtasiga ketgani va nechtasiga yetgani, rejadagisida qachon ketishi); tugagan va to'xtatilganlari pastda «Yuborilganlar» jadvalida: matn, qachon, kimga, natija (nechtasidan nechtasiga yetgani; matnda aksiya kodi bo'lsa jo'natmadan keyin shu kod bilan nechta kishi buyurtma bergani) va narxi. Qator bosilsa to'liq natija ochiladi. Mijozga buyurtma SMS'lari va Kabinetga kirish kodlari avval tarifdagi oylik TEKIN SMS'dan ketadi (ishlatilmagani keyingi oyga o'tmaydi); tekin SMS tugagach — shu SMS balansidan (bir SMS taxminiy narxi — buyurtma xabari va xabarnoma alohida — «SMS → Hisob» da yozilgan, operatorga qarab biroz farq qiladi); balans ham tugasa SMS'lar to'xtaydi, lekin Telegram xabarlari va Kabinetga kirish kodlari ketaveradi. Xabarnoma balansning oxirgi 20 000 so'mini buyurtma SMS'lari uchun qoldiradi (bu «Balans yetadi» yonidagi «?» da va balans yetmasa «4 qadam»da yozilgan); buyurtma SMS'lari umuman o'chiq yoki hech bir SMS guruhi tanlanmagan bo'lsa zaxira yo'q — butun balans xabarnomaga ishlaydi. «Mijozlarga SMS» o'chirgichi faqat buyurtma SMS'larini o'chiradi, SMS xabarnoma undan qat'i nazar ishlaydi. Korxona SMS xabarnomani birinchi ochganda, hali jo'natmasi bo'lmasa, Cleanet balansga bir martalik sovg'a qo'shadi (odatda 20 000 so'm; tarixda «Cleanet sovg'asi»). Korxona o'z pulini kiritmaguncha bu sovg'adan buyurtma SMS'lari uchun zaxira ushlanmaydi. Tarifdagi tekin SMS faqat buyurtma SMS'lari va kirish kodlari uchun, aksiya uchun oylik tekin SMS yo'q. Cleanet ba'zi korxonaga tekin SMS bermaydi (faqat Cleanet o'zgartiradi) — unda hamma SMS shu balansdan. SMS pulining yagona joyi — «SMS → Hisob» (/sms). «Xabarnomalar» tepasida balans nechta xabarnoma SMS'iga yetishi ko'rinadi; «To'ldirish» oynasi o'sha joyning o'zida ochiladi va Click to'lovidan keyin rahbar to'ldirishni boshlagan sahifaga qaytadi; harakatlar tarixi faqat «Hisob» da; SMS'lar balansdan ketayotganda balans 20 000 so'mdan kamaysa yoki tugab SMS ketmasa rahbarga kuniga bir marta bildirishnoma keladi.
- /reports/marketing — Reklama (rahbar va menejer ko'radi, reklama qo'shish va sarf kiritish — faqat rahbar): har reklamaga Telegram bot havolasi (t.me/bot?start=c_…, QR bilan — Instagram reklama tugmasi, flayer, banner uchun) va ixtiyoriy alohida telefon raqam (Zadarma). Havolani bosib botga kirgan odamning keyingi murojaati (30 kun ichida) va reklama raqamiga qo'ng'iroq qilganning murojaati shu reklamaga yoziladi; hali buyurtma bermagan odam reklamadan kelsa (bazada oldindan bo'lsa ham), u o'sha reklamaniki bo'ladi, buyurtma bergan eski mijoz esa yo'q. Jadval: botga kirganlar (havolani bosib botni ishga tushirganlar), murojaat, yangi mijoz (reklama olib kelgan odam birinchi buyurtmasini shu davrda bergan — murojaat orqalimi yoki to'g'ridan-to'g'ri, farqi yo'q), 90 kunlik buyurtmalar (o'sha odamlarning birinchi buyurtmadan 90 kun ichidagi buyurtmalari, olingan pul emas), sarflangan pul (Meta'dan rahbar o'zi kiritadi, kassaga yozilmaydi, kelajak sanasi bilan kiritilmaydi) va bitta yangi mijoz narxi; pastda «Reklamasiz» qatori. Instagram «Xabar yozish» reklamasidan kelgan Direct reklama ID si bilan keladi: reklamaga bog'lanmagan bo'lsa sahifa tepasida «Instagram reklamasidan kelgan, reklamaga bog'lanmagan Direct» chiqadi — rahbar reklamani tanlab bir marta «Bog'lash» ni bosadi, avvalgi va keyingi murojaatlar o'sha reklamaga yoziladi. Xato bog'langan bo'lsa: reklama qatoridagi «⋯» → «Havola va QR» → «Ajratish». Reklamasiz to'g'ridan-to'g'ri Direct yozganlar reklamaga yozilmaydi.
- /audit — Nazorat jurnali (faqat admin; menyuda «Nazorat» bo‘limida BITTA band): tepadagi tablar — Xavfsizlik, Moliya o'zgarishlari, Foydalanuvchilar, Buyurtmalar, Sozlamalar, Mijozlar (/audit/security, /audit/finance, /audit/users, /audit/orders, /audit/settings, /audit/customers)
- /companies — Korxonalar (super admin)
- /platform/billing — Tariflar va obuna (tablar: To‘lovlar — faqat obuna to‘lovlari (SMS to‘ldirishlari «SMS xizmati → To‘ldirishlar» da); Tariflar, Qoidalar — sinov, ogohlantirish, imtiyozli muhlat, arxivlash); «Sozlamalar → Ma'lumot saqlash» — arxivda saqlash va platforma jurnali muddati; /platform/sms — SMS xizmati (tablar: «Korxonalar», «To‘ldirishlar» — SMS balansini to‘ldirish to‘lovlari, Click va qo‘lda, va «Sozlamalar» — SMS yoqish, Eskiz holati, ustama va narxlar, tekin SMS, sovg‘a, zaxira, Eskiz ulanishi va shablonlar; avval «Sozlamalar → SMS» da edi; «Korxonalar» tabi faqat ko‘rish, istalgan oy tanlanadi: korxonalar SMS puli jami, Eskiz hisobi va yetishmasligi, «SMS foydasi» bloki — avval xulosa (sof foyda yoki zarar, o‘tgan oyga nisbatan), keyin qatorlar: korxonalardan yechilgan, Eskiz tannarxi, ustamadan foyda, tarifdagi tekin SMS va Cleanet to‘lagan kirish kodlari, boshqa Eskiz sarfi (xodim kodlari, sinov SMS — Eskiz’ning haqiqiy oylik sarfidan), sovg‘a qilingan balans, Click komissiyasi (foizi «Sozlamalar» da), sof foyda; oyda to‘ldirilgan va yechilgan; korxonalar jadvali — balans, jami to‘ldirgan, shu oy SMS va sarf, ketmaganlar; qatorni bosganda korxona nima jo‘natgani — xabarnomalar va so‘nggi buyurtma SMS’lari, matnsiz); /platform/ai — AI nazorat; /platform/audit — Platforma jurnali; /platform/outbox — Hodisa navbati (super admin; menyuda yo'q — «Platforma jurnali» sarlavhasidagi tugmadan yoki Bosh sahifadagi «Bajarilmagan fon ishi» kartasidan ochiladi)
- /my-account — «Hisobim» (xodimning PUL haqidagi yagona sahifasi: qoldiq, to'lov kuni, «Hisob tarixi» va «Tarif» tablari; jarimalar hisob tarixida, «Jarima» filtri bilan); /my-work — «Natijalarim» (ish natijasi: «Bajarilgan ishlar» — faqat maydon xodimida — va «Statistika»: sifat, xizmatlar, buyurtmalar; pul bu yerda yo'q). Eski /my-pay, /my-penalties, /my-stats, /my-reports shu ikkisiga yo'naltiriladi
- /my-cash — Kassaga topshirish (haydovchi/joyida yuvuvchi: yig‘ilgan pulni kassirga berish + «Kechishlar» tabi: kutilayotgan/tasdiqlangan/rad etilgan so‘rovlar va jarimalar)
- /rules — Tartib-qoidalar (korxonaning ichki tartib-qoidalari va xodim vazifalari; hamma rolda bor, agar korxona uni o‘chirmagan bo‘lsa)
- /losses — Topilmagan buyumlar (ilgari «Yo‘qotishlar»; yo‘qolgan, tsexga kelmagan va berishda topilmagan buyumlar bo‘yicha ishlar; sozlanadigan amal — default faqat rahbar)
- /attendance — Davomat (korxona yoqqan bo‘lsa hamma rolda: xodim ishga kelgani va ketganini yuz orqali belgilaydi va o‘z oyini ko‘radi; rahbar va menejerga «Bugun» taxtasi va «Tabel»)
- /kiosk — Davomat qurilmasi (menyuda YO‘Q: tsex eshigi oldidagi planshetda ochiq turadigan sahifa, xodim hisobiga kirmasdan yuzi bilan belgilaydi; qurilmani rahbar «Sozlamalar → Davomat» da ulaydi)
- /tg/<korxona> — mijozning Telegram Mini App'i, «Kabinet» (menyuda YO‘Q: mijoz uni korxona botidagi «Kabinet» tugmasi bilan ochadi; ichida faol buyurtmalar bosqichlari bilan, hisob va qarz, buyurtma berish formasi — so‘rov «Murojaatlar»ga tushadi, Click orqali to‘lash, yopilgan buyurtmaga baho, narxlar va aloqa; raqamini botga ulamagan mijozga «Raqamni ulashish» deydi)
- /privacy va /data-deletion — ochiq maxfiylik siyosati va ma'lumotni o'chirish tartibi (menyuda YO‘Q: tizimga kirmasdan ochiladi, o'zbek/rus/ingliz tilida; Meta (Instagram) ilovasi uchun havola, aloqa «Platforma → Aloqa» sozlamasidan)
- /integrations/instagram/callback — Meta (Instagram) ulash oynasidan qaytish sahifasi (menyuda YO‘Q: rahbar «Sozlamalar → Instagram» da «Instagram'ni ulash» ni bosadi, Meta oynasida hisobini tanlaydi va shu sahifaga qaytadi; ulangan hisobga Direct'da yozilgan xabar «Murojaatlar»ga tushadi, javob murojaat kartasidan yoziladi — faqat mijozning oxirgi xabaridan keyingi 24 soat ichida. Rahbar «Sozlamalar → Instagram» da «AI javob bersin» ni yoqsa (standart o'chiq, Telegram AI'dan alohida), Direct'ga AI darhol javob beradi: narxni hisoblaydi, nima/qayerdan/qachonligini va telefon raqamini so'raydi, raqamni murojaatga tizim o'zi yozadi; operator shu murojaatga yozgach yoki murojaatni odam olgach (qo'ng'iroq natijasi yozildi, «Olish», boshqaga berildi) AI jim bo'ladi va mijozning yangi xabari mas'ulga xabar bo'lib boradi; «AI'ga qaytarish» bilan qaytadi; mijoz odam so'rasa yoki AI javob bera olmasa kartada «Operator kerak» belgisi chiqadi va operatorga xabar boradi)
- /incentives — Rag‘batlar (Moliya bo‘limi → «Ish haqi» guruhida: rag‘bat qoidalari, joriy davr holati va natijalar; yaratish faqat rahbar, kassir ko‘radi). Ilgari Sozlamalarda edi
- /rewash — Qayta yuvish (Moliya bo‘limi → «Ish haqi» guruhida, «Rag‘batlar» yonida): oy bo‘yicha qaytgan gilamlar, har xodimdan ushlangan summa (qat’iy jarima + qaytarilgan ish haqi), limit holati («Limit + jarima» da xodimning oxirgi N ta ishida necha ta bepul qaytish qoldi) va qaytarishlar ro‘yxati; qoidani o‘zgartirish shu sahifada, faqat rahbar, kassir ko‘radi. Ilgari qoida «Sozlamalar → Ish haqi tariflari» ichida edi
- /settings — Sozlamalar (menyuda faqat rahbar va platforma adminida): korxona sozlamalari besh guruhda — «Korxona» (korxona ma'lumotlari, Xodimlarga xabarlar, Obuna — Cleanet obunasi: muddat, to'lash, obuna to'lovlari; SMS puli bu yerda emas, «SMS → Hisob» da), «Ish qoidalari» (har biri alohida sahifa: Kim nima qiladi, Buyurtma va muddatlar, Tsexdagi joylar, Nazorat, Logistika), «Xodimlar» (Davomat, Ish haqi tariflari), «Xavfsizlik» (Yuz orqali kirish, Xodimlar yuzlari, Jurnal muddati), «Ulanishlar» (Mijoz boti, Instagram, Telefoniya, Click to'lov, AI yordamchi); tepada sozlamani nomidan qidirish bor. SHAXSIY sozlamalar (Profil, Parol, Qurilmalar, Telegram, Bildirishnomalarim) HAMMA rolda o'ng tepadagi ism (avatar) menyusida — xodimning chap menyusida «Sozlamalar» bandi yo'q
Menyu bo‘limlarga ajratilgan: tepada sarlavhasiz Bosh sahifa (rahbar va menejerda Tahlil; kassir, haydovchi va tsex xodimida Hisobim, Natijalarim, haydovchida Hozir/Reja ham); keyin «Kundalik ish» (Buyurtmalar, Murojaatlar — rahbar va menejerda ichida Umumiy holat, Suhbatlar, Bosqichlar, Mijozlar, Baho va shikoyatlar, Tsex, Logistika; operatorda Tayyor buyurtmalar ham alohida band), «Marketing» (Reklama; Aksiya va bonus — ichida Aksiyalar va Bonus; E'lonlar, Maqolalar, SMS), «Moliya» («Kassa va to‘lovlar» va «Ish haqi» guruhlari), «Nazorat» (Hisobotlar, Nazorat jurnali, Topilmagan buyumlar), «Korxona» (Xodimlar, Xizmatlar, Davomat, Tartib-qoidalar, Sozlamalar). Operator va menejerda Hisobim, Natijalarim va Tartib-qoidalar oxiridagi «Shaxsiy» bo‘limida. Har rol faqat o‘ziga ochiq bandlarni ko‘radi.
Agar menyuda biror bo‘lim ko‘rinmasa — rolga ruxsat berilmagan.
`.trim(),
  },
  {
    id: 'order-flow-workshop',
    title: 'Tsex (workshop) buyurtma oqimi',
    pathPrefixes: [
      '/orders',
      '/tasks',
      '/intake',
      '/returned-orders',
      '/failed-visits',
      '/operations',
      '/ready-orders',
      '/dispatch',
      '/warehouse',
      '/workshop/overview',
      '/workshop/items',
      '/workshop/places',
      '/workshop/line',
      '/workshop/wash',
      '/workshop/pack',
    ],
    keywords: [
      'buyurtma',
      'buyurtmani',
      'zakaz',
      'oqim',
      'sex',
      'tsex',
      'workshop',
      'status',
      'jarayon',
      'jarayonda',
      'pipeline',
      'bosqich',
      'ketma-ket',
    ],
    content: `
Odatdagi tsex (workshop) oqimi bosqichma-bosqich:
1) Operator/admin buyurtma yaratadi (mijoz, xizmat, muddat, logistika).
2) Olib kelish: haydovchi tayinlanadi (vazifa /tasks da chiqadi) yoki mijoz o‘zi olib keladi. Haydovchi yo‘lda buyum/tahrir/avans qiladi, «Mashinaga oldim» (status hali in_transit, tsex /intake ko‘rmaydi), keyin «Tsexga topshirish» — pending_intake. TOPSHIRISH IKKI TOMONLAMA: haydovchi topshirgani bilan buyurtma undan uzilmaydi — u «Mashinada» ro‘yxatida «qabul tasdiqlashi kutilmoqda» bo‘lib turadi va haydovchi topshirishni bekor qila oladi (qabul tasdiqlangunicha). Mijoz o‘zi olib keladigan buyurtma ochilishi bilan /intake da «Mijoz kutilmoqda»da chiqadi: avval buyumlar yoziladi (tahrirlash mumkin), ixtiyoriy avans, keyin tsexga topshiriladi — pending_intake.
3) pending_intake — tsexga keldi (haydovchi yoki mijoz); qabulchi joyini belgilab «qabul qildim» → queued. Mas'uliyat aynan shu paytda haydovchidan tsexga o‘tadi.
4) Buyumlar/o‘lchov qayd etiladi → queued → washing → washed → packaging → packaged (vazifa doskasida bosqichma-bosqich).
5) Ixtiyoriy: pending_storage / in_storage (ombor /warehouse).
6) ready_for_delivery — tsexdan berish DUAL: tsex beradi VA haydovchi qabul qiladi (tartib ixtiyoriy). Bir odam ikkala tomonni bosolmaydi. Ikkalasi bo‘lgach haydovchi yo‘lga chiqadi (out_for_delivery) yoki mijoz olib ketadi → completed. Mijoz o‘zi olib ketganda faqat tsex tomoni yetarli: /dispatch da to‘lov (ixtiyoriy) + berish bir amalda; naqd keyin /my-cash → kassir. Tsex o‘z berishini yo‘lga chiqilmaguncha bekor qila oladi; haydovchi «Qabul qildim»dan keyin bekor qila olmaydi (faqat olmaganini rad eta oladi). Haydovchi avval bildirishsa tsex «Haydovchi kutmoqda»ni ko‘radi.
7) To‘lov: maydon (haydovchi/tsex stoli) — PENDING + kassa tasdig‘i; ofisda admin/operator/kassir. Avans PENDING haydovchi↔kassa ishi — yetkazishni/yopishni to‘smaydi (mijoz allaqachon to‘lagan); to‘siq faqat yakuniy (ORDER) kutilayotgan to‘lovda.
Bekor qilish: cancelled (+ sabab kategoriya va majburiy izoh).
Bitta buyumni chiqarish (bekor qilish / yo‘qolgan deb belgilash) — sozlanadigan
amal: default faqat rahbar, sozlamada operatorga ham berish mumkin
(«Sozlamalar → Ish qoidalari»). Oxirgi tirik buyumni chiqarib bo‘lmaydi —
u holda buyurtmaning o‘zi bekor qilinadi.
Har buyum uchun ish jurnali (work log) yuritiladi — kim, qachon, qaysi bosqichni bajardi.
Tsexga qabul (intake_confirm) — tsex xodimi (korxona sozlamasi; «Kim nima qiladi»dagi «Tsex xodimi» kartasida «Kimlar»: Yuvadiganlar, Qadoqlaydiganlar, Hamma tsex xodimlari yoki Tanlangan xodimlar — bo‘limlardagi ishiga qarab; ham yuvib, ham qadoqlaydigan ikkala tomon ruxsatini oladi); operator ofisda. Ombor va berib yuborish BITTA huquq (warehouse_dispatch): javonga qo‘yish ham, haydovchi/mijozga topshirish ham — javon bilan ishlaydigan bir odamning ishi. Tsexdan berish — /dispatch (Tsexga qabul jufti). Haydovchi tomoni alohida.
`.trim(),
  },
  {
    id: 'order-create-howto',
    title:
      'Yangi buyurtma qanday ochiladi — «Qo‘ng‘iroq keldi» va «Yangi buyurtma»',
    pathPrefixes: ['/orders/new', '/orders'],
    keywords: [
      'yangi buyurtma',
      'buyurtma ochish',
      'buyurtma yaratish',
      'zakaz ochish',
      'qo‘shish',
      'qoshish',
      'kiritish',
      'yaratish',
      'ochish',
      'yangi zakaz',
      'buyum qo‘shish',
      'mijoz bilan aloqa',
      'qayerdan bildi',
    ],
    content: `
Mijoz qo‘ng‘iroq qilsa (Instagram yoki Telegram'da ko‘rib telefon qilgan bo‘lsa ham) — «Murojaatlar» sahifasidagi «Qo‘ng‘iroq keldi» tugmasi (company_admin, menejer, operator; IP telefoniya ulangan bo‘lsa kiruvchi qo‘ng‘iroq kartasidan o‘zi ochiladi). Raqam yoziladi: odamning ochiq murojaati bo‘lsa o‘sha ochiladi, bo‘lmasa shu odamga yangi murojaat; raqam bazada yo‘q bo‘lsa bugun va kecha raqamsiz yozganlar (Instagram, Telegram) ko‘rsatiladi — «Shu odam» bosilsa raqam o‘sha murojaatga bog‘lanadi, ikkinchi odam ochilmaydi. Keyin murojaatda gaplashiladi va uchta tugmadan biri bosiladi: «Buyurtma ochish», «Keyinroq» yoki «Yopish» (voz kechdi yoki boshqa masala — mavjud buyurtma, savol yoki shikoyat — savdo hisobiga kirmaydi). Murojaat bosqichi (Yangi → Ishlanmoqda → Keyinroq → Buyurtma ochildi / Buyurtmasiz yopildi) natija yozilganda o‘zi o‘tadi; rahbar va menejer hammasini «Bosqichlar» ko‘rinishida ko‘radi.
Do‘konga kelgan mijozga buyurtma — «Buyurtmalar» sahifasidagi «Yangi buyurtma» tugmasi (/orders/new; menyuda alohida band emas). Sahifa faqat buyurtma ochadi: mijoz buyurtma bermasa, «Qo‘ng‘iroq natijasini yozish» havolasi uning murojaatini ochadi, «Keyinroq» yoki «Yopish» o‘sha yerda yoziladi.
Tartib: telefon → (yangi odam bo‘lsa) ism va «Qayerdan bildi» (standarti yo‘q, aytmasa «Bilmayman») → «Qanday bog‘landi» (Qo‘ng‘iroq, Do‘konga keldi, Telegram, Instagram, WhatsApp, Boshqa) → natija. Manzil va xarita faqat «Buyurtma» tanlanganda so‘raladi. Odamning ochiq murojaati bo‘lsa telefondan keyin darhol ko‘rinadi («Murojaatni ochish»), natija o‘sha murojaatni yopadi yoki yangilaydi.
Buyurtma tafsilotlari (suhbat tartibida):
1) Mijoz: telefon, ism, qanday bog‘landi, natija. Tugallanmagan buyurtmasi bo‘lsa darhol aytiladi — ikkinchisi bexosdan ochilmasin.
2) «Nima yuviladi (taxminan)»: avval bajarish turi (olib ketib yuvish yoki joyida), keyin mijoz aytgan buyum va soni («Gilam 3, Parda 1»). Majburiy emas, summaga KIRMAYDI. Turi, o‘lchami va qo‘shimcha ishlar (yig‘ib olish, solib berish) bu yerda so‘ralmaydi: telefonda ma’lum emas, ularni haydovchi mijoznikida (mijoz o‘zi olib kelsa — tsexga qabulda) kiritadi. Haydovchi yo‘lga chiqishdan oldin «Mijoz aytgani: 3 ta gilam, 1 ta parda» ni ko‘radi. Kabinetdan kelgan so‘rovda buyumlar va mijoz belgilagan ishlar o‘zi to‘ladi.
3) «Narxlar»: belgilangan buyumlarning standart, tezkor va qo‘shimcha ish narxlari — mijozga aytish uchun, buyurtmaga yozilmaydi. Boshqa buyum narxi shu yerda qidiriladi.
4) Olib ketish: haydovchi boradimi yoki mijoz o‘zi olib keladimi, manzil, kelishilgan vaqt, standart yoki tezkor, haydovchiga izoh.
5) «Qo‘shimcha sozlamalar» (yig‘ilgan): shoshilinch, olib keluvchi haydovchi, tayyor bo‘lgach yetkaziladimi, kelishilgan narx, chegirma, promokod, umumiy izoh. Yetkazuvchi haydovchi bu yerda tanlanmaydi — buyurtma tayyor bo‘lganda.
   Promokod «Promokod kiritish» oynasida darhol tekshiriladi: to‘g‘ri kelmasa sababi, to‘g‘ri bo‘lsa chegirmasi va sharti chiqadi.
6) «Buyurtmani saqlash» — buyurtma pending holatida ochiladi va oqimga tushadi. Taxminiy buyumlarni keyin buyurtma sahifasida o‘zgartirsa bo‘ladi (haqiqiy buyum kiritilguncha).
Birlik narxi buyum KIRITILGANDA unga yozib qo‘yiladi — keyin katalog narxi o‘zgarsa ham bu buyurtma o‘z narxida qoladi.
To‘lovni shu bosqichda yoki keyin (yopish paytida) kiritish mumkin; to‘lanmagan qism qarzga yoziladi.
`.trim(),
  },
  {
    id: 'order-edit-howto',
    title: 'Buyurtmani qanday tahrirlash (tafsilot sahifasi)',
    pathPrefixes: ['/orders'],
    keywords: [
      'tahrirlash',
      'tuzatish',
      'o‘zgartirish',
      'ozgartirish',
      'chegirma',
      'narx sozlash',
      'kelishilgan narx',
      'hajm chegirmasi',
      'm2 dan',
      'nuqson',
      'muddat',
      'va’da',
      'vada',
      'izoh',
      'prioritet',
      'ustuvorlik',
      'shoshilinch',
      'tezkor',
      'o‘lcham',
      'olcham',
      'narx',
      'javon',
      'buyum tahrirlash',
    ],
    content: `
Buyurtma tafsilotida tahrirlash JOYI ma’lumotning o‘zida — hammasi bitta «tahrirlash» formasiga aralashmaydi. Yopilgan buyurtmani tahrirlab bo‘lmaydi (company_admin / menejer / operator).

Buyurtma darajasi:
- Muddat va tur — «Buyurtma ma’lumotlari» kartasidagi tugma (buyurtma turi: standart/tezkor va tayyor bo‘lish muddati). Operator/admin.
- Haydovchi ham turini o‘zgartira oladi, lekin FAQAT olib kelishda mijoz uyida (yo‘lda, hali mashinaga olinmagan): vazifa kartasidagi «Tezkorga / Standartga o‘tkazish». Muddat shu paytdan hisoblanadi (tsexga topshirilganda yana qayta hisoblanadi).
- Shoshilinch — alohida tugma («Shoshilinchga olish» / «Shoshilinchdan chiqarish»), sabab so‘raladi.
- Izohlar — «Mijoz» kartasidagi tugma (ichki izoh, haydovchi/joyida izoh, yetkazish eslatmasi).
- Narx sozlash — «Narx tafsilotlari» kartasidagi tugma. Ikki mustaqil sozlama: kelishilgan xizmat narxi (katalogdan past/yuqori) va buyurtma chegirmasi (foiz/summa).
- Kelishilgan xizmat narxi HAJMGA bog'liq bo'lishi mumkin («Qaysi hajmdan»):
  masalan «Gilam — 50 m² dan oshsa 11 000 so'm». Bu faqat operator yozgan
  buyurtmaga taalluqli, hamma buyurtmaga emas. Shart buyurtmadagi shu
  xizmatning JAMI o'lchovi (m² / kg / dona) bo'yicha tekshiriladi, chegaraga
  yetgach narx BUTUN hajmga qo'llanadi. m² tsexda o'lchanadi, shuning uchun
  narx o'lchovdan keyin o'zi qo'llanadi; bekor qilingan yoki tsexga kelmagan
  buyum sanalmaydi, bizda yo'qolgani sanaladi. Bitta xizmatga bir nechta
  pog'ona qo'yish mumkin (50 m² dan 11 000, 100 m² dan 10 000) — eng
  kattasi amal qiladi. Narx so'mda yoki tizim narxidan foizda kiritiladi
  (foiz so'mga aylantirib saqlanadi). Narx kartasida har qoida holati bilan
  ko'rinadi: «Amalda» yoki «Hozir 32 / 50 m²».

Buyum darajasi (har bir qator/karta):
- O‘lcham va narx — buyum qatoridagi tuzatish (holat o‘zgarmaydi; sabab jurnalga tushadi).
- Nuqson — «Dalil» ustunida (rasm + izoh).
- Javon raqami — «Joylar» ustunida (qadoqlash javoni sozlamada yoqilgan bo‘lsa).

Buyum qo‘shish / o‘chirish alohida amallar. Haydovchi/yuvuvchi tayinlash ham tahrir emas — o‘z tugmasi.
`.trim(),
  },
  {
    id: 'order-statuses',
    title: 'Buyurtma statuslari (UI matnlari bilan)',
    pathPrefixes: ['/orders', '/tasks', '/workflow'],
    keywords: [
      'status',
      'holat',
      'holati',
      'pending',
      'washing',
      'yuvilmoqda',
      'packaged',
      'qadoqlangan',
      'delivery',
      'yetkazish',
      'completed',
      'yakunlangan',
      'cancelled',
      'bekor',
      'qaytarilgan',
      'ombor',
      'navbat',
      'nima degani',
      'manosi',
    ],
    content: `
Lifecycle statuslari (kod → ma’nosi):
- pending — ochiq / kutilmoqda
- in_transit — olib kelish yo‘lda (mashinada ham shu status: haydovchi «Mashinaga oldim», tsex hali ko‘rmaydi)
- pending_intake — tsexga keldi, qabul kutilmoqda
- queued — yuvish navbati
- washing / washed — yuvilyapti / yuvildi
- packaging / packaged — qadoqlanmoqda / qadoqlandi
- pending_storage / in_storage — omborga joylash / omborda
- ready_for_delivery / out_for_delivery — yetkazishga tayyor / yetkazilmoqda
- completed — yakunlangan
- cancelled — bekor qilingan
- lost — buyum YO‘QOLGAN (faqat buyum darajasida)

BUYURTMADAN CHIQIB KETGAN BUYUM (cancelled yoki lost):
- mijoz u uchun TO‘LAMAYDI — summadan avtomatik chiqadi;
- buyurtmaning yopilishini TO‘SMAYDI (qolgan buyumlar yetkazilsa yopiladi);
- ish navbatlarida ko‘rinmaydi.
Barcha buyum chiqib ketsa buyurtmaning o‘zi ham bekor bo‘ladi.
Yo‘qolgan buyum keyin topilsa — «Topildi» bilan oldingi bosqichiga qaytariladi.

QABULDA «KELMADI»: haydovchi yozgani bilan tsexga kelgani mos kelmasa, qabul
qiluvchi buyumni «Kelmadi» deb belgilaydi. Buyum O‘CHIRILMAYDI — tarixda
qoladi va HAYDOVCHIGA darhol xabar ketadi (mashinasini tekshirsin). Xato
yozuvmi yoki haqiqatan yo‘qolganmi — rahbar hal qiladi. Bu huquq qabul
qilish huquqi bilan bir xil (alohida sozlama yo‘q).

QABULDA ORTIQCHA BUYUM: aksincha, haydovchi yozganidan KO‘P kelsa qabul
qiluvchi «Buyum qo‘shish» bilan qatorni o‘zi qo‘shadi (xizmat + son; narx
katalogdan, o‘lchamni yuvuvchi aniqlaydi). Haydovchiga va rahbarga xabar
ketadi. Nega bu yerda qo‘shishga ruxsat berilgan, «kelmadi» da esa
o‘chirishga yo‘q: ortiqcha gilam jismonan tsexda turibdi va ro‘yxatga
kirmasa umuman kuzatilmaydi. Huquq — qabul qilish huquqi bilan bir xil va
faqat qabul bosqichida ishlaydi.

Joyida (on_site) qisqaroq: pending → in_transit → washing → completed
(sahifada 4 qadam: navbat/tayinlangan → yo‘lda → ish jarayonida → bajarilgan; tsexdagi qadoqlash/yetkazish yo‘q).
"Qayta yuvish/rewash" — alohida ish qaytarish (dog‘/hid/o‘lchov va h.k. sababi bilan).
`.trim(),
  },
  {
    id: 'tasks-field',
    title: 'Vazifalar (field)',
    pathPrefixes: ['/tasks', '/my-work'],
    keywords: [
      'vazifa',
      'vazifalar',
      'tasks',
      'ish',
      'ishim',
      'haydovchi',
      'yuvuvchi',
      'qadoq',
      'qadoqlovchi',
      'navbat',
      'qisqa id',
      'boshlash',
      'yakunlash',
      'yordamchi',
      'bekor',
      'xato',
      'mashina',
      'mashinada',
      'avans',
    ],
    content: `
/tasks — haydovchi va joyida yuvuvchining asosiy ish paneli (yuvish/qadoqlash — /workshop/*).
Haydovchi:
- pickup (olib kelish) / delivery (yetkazish) ro‘yxatlari.
  Olib kelish: yo‘lda (buyum yozish, tahrir, nuqson, avans; standart ↔ tezkor o‘tkazish) → «Mashinaga oldim» (status hali in_transit, tsex /intake ko‘rmaydi) → mashinada faqat «Tsexga topshirish». Tahrir/avans/tur uchun avval «Mashinadan qaytarish».
  Yetkazish: ochiq navbatdan olish (olib kelishdagi kabi) → «Menga biriktirilgan» (tsexdan dual qabul) → «Mashinada» → «Yo‘lga chiqdim» → yo‘lda (to‘lov bilan yakunlash yoki «Tsexga qaytarish»). Xato yo‘lga chiqish: buyumlar hali yetkazilmaguncha «Yo‘lda»ni bekor.
- Yig‘ilgan naqdni oxirida kassaga topshirish (handover).
- Xato egallash: «Egallashni bekor qilish» / «Qaytarish» (olib kelishda yo‘lga chiqmaguncha; yetkazishda tsexdan olinmaguncha va dual boshlanmaguncha); xato olib kelish «yo‘lda»: buyum yozilmaguncha «Yo‘lda»ni bekor. Mashinadan qaytarish — yana yo‘ldaga (tahrir/avans).
- Mijoz boshqa vaqt aytsa: «Qaytarish»dagi «Mijoz boshqa vaqt aytdi» yoki kechikayotganlar ro‘yxatidagi «Yangi vaqt» — yangi kelishilgan vaqt yoziladi, biriktirish SAQLANADI; ertaga/keyinroq qo‘yilsa bugungi reysdan chiqadi (navbatga qaytmaydi).
Yuvuvchi/qadoqlovchi:
- navbatdan vazifa olish, «Boshlash» → «Yakunlash», yordamchilar ulushini belgilash.
- Xato bosilgan amal: «Yuvishni / Qadoqlashni bekor qilish», «Yuvildi / Qadoqlandi»ni bekor qilish (keyingi bosqich boshlanmaguncha), qo‘shilishni bekor qilish. Bu qayta yuvish EMAS.
Joyida yuvuvchi:
- ochiq vazifani olish → yo‘lda → yuvish → «Yakunlash» (ichida pul olindi yoki olinmadi / qarz).
- Xato: «Egallashni bekor qilish» (ochiq navbatga), «Yo‘lda»ni bekor (biriktirilganga), «Ishni boshlash»ni bekor (yo‘ldaga; yakun/to‘lovdan oldin). Yakunlash orqaga qaytmaydi.
YORLIG‘I YO‘Q, yirtilgan yoki o‘qilmayotgan buyum: «yorliq» — buyumga yopishtirilgan kodli qog‘oz (xizmat turi emas). Kimniki ekanini taxmin qilmang va qadoqlab yubormang: buyumni alohida qo‘ying, buyurtmasi ma’lum bo‘lsa yorlig‘i buyurtma sahifasidan qayta chop etiladi (yangi kod beriladi, eskisi ishlamaydi), noma’lum bo‘lsa yoki chop etish huquqi bo‘lmasa — idoraga ayting.
Qisqa ID (masalan 1055-1): buyum yorlig‘idagi kod — ro‘yxat va buyum
tafsilotida ko‘rinadi, qidiruvda buyumni tez topish uchun ishlatiladi.
/tasks — haydovchida «Hozir»: hozirgi ish, mashinasidagi buyurtmalar va keyingi manzillar; /tasks/plan — «Reja»: bugungi reys, keyingi kunlar, vaqtsiz buyurtmalar va korxona navbati. Bosh sahifa ulardan alohida.
/my-work — «Natijalarim»: o‘z bajarilgan ishlari tarixi va statistika (KPI).
  Operator va menejerda bu sahifa boshqacha: murojaatlarga javobi (olgan
  murojaati, buyurtma bo‘lgani, birinchi javob vaqti, vaqtida qilinmagan
  qo‘ng‘iroqlar — oldingi davr va jamoa o‘rtachasi bilan), haftalar
  bo‘yicha javob tezligi, nega buyurtma bo‘lmagani va operator o‘zi ochgan
  buyurtmalar (kunlar bo‘yicha ham). Hamkasblar ismi ko‘rinmaydi. Kutayotgan
  mijozlar bu yerda emas, operatorning bosh sahifasida: sarlavhada nechta mijozga javob
  kerakligi, ostida «Sizniki», «Hali hech kim olmagan» va «Bugun qo‘ng‘iroq qilasiz»
  ro‘yxati, har qatorda qancha kutgani va bitta tugma (javob yozish yoki qo‘ng‘iroq);
  keyin «Bugungi ishim» (oldingiz, buyurtma bo‘ldi, birinchi javobingiz), «Boshqa ishlar»
  (yetkazish, ombor, baho qo‘ng‘iroqlari) va «Mening haqim».
`.trim(),
  },
  {
    // Ekrandagi «Qanday ishlaydi?» matnining o'zi (`npm run gen:guide`).
    id: 'driver-guide',
    title: 'Haydovchi uchun «Qanday ishlaydi?» — har holatda nima qilinadi',
    pathPrefixes: ['/tasks'],
    keywords: [
      'haydovchi',
      'yo‘lga chiq',
      'yetib kel',
      'uyda yo‘q',
      'ochmayapti',
      'sig‘ma',
      'mashina to‘ldi',
      'mashinam buzil',
      'mashina buzil',
      'yoqilg‘i',
      'tushlik',
      'bora olmay',
      'ishni boshla',
      'ishni tugat',
      'olib kelish',
      'yetkazish',
      'yorliq',
      'topshirdim',
    ],
    content: `
Faqat HAYDOVCHI ish tartibi (joyida yuvuvchi va tsex xodimiga tegishli emas).
Shu matn haydovchining «Hozir» sahifasida, sahifa nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.driver}
`.trim(),
  },
  {
    id: 'worker-guide',
    title:
      'Tsex xodimi uchun «Qanday ishlaydi?» — yuvish, qadoqlash, qo‘shimcha ish',
    pathPrefixes: ['/workshop', '/intake', '/dispatch'],
    keywords: [
      'yuvuvchi',
      'qadoqlovchi',
      'yuvishni boshla',
      'yuvib bo‘ldim',
      'qadoqla',
      'qurima',
      'ho‘l',
      'dazmol',
      'qayta yuvish',
      'toza chiqma',
      'dog‘i ket',
      'yorliq',
      'hamkasb',
      'ulush',
      'xato bos',
      'nimadan boshla',
      'haqim',
    ],
    content: `
Faqat TSEX XODIMI (yuvuvchi, qadoqlovchi) ish tartibi. Qabul va haydovchiga berish — faqat ruxsati bor xodimda.
Shu matn bo‘lim sahifasida, nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.worker}
`.trim(),
  },
  {
    id: 'operator-guide',
    title: 'Operator uchun «Qanday ishlaydi?» — har holatda nima qilinadi',
    pathPrefixes: [
      '/order-requests',
      '/ready-orders',
      '/follow-ups',
      '/orders/new',
    ],
    keywords: [
      'operator',
      'mijoz yozdi',
      'qo‘ng‘iroq qildi',
      'javob berma',
      'ko‘tarma',
      'keyinroq',
      'voz kech',
      'yangi buyurtma',
      'kechikyapti',
      'kechikdi',
      'norozi',
      'shikoyat',
      'bekor qil',
      'baho so‘ra',
      'topmabdi',
      'topa olma',
    ],
    content: `
Faqat OPERATOR ish tartibi.
Shu matn operatorning bosh sahifasi, «Suhbatlar» va boshqa ish sahifalarida nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.operator}
`.trim(),
  },
  {
    id: 'cashier-guide',
    title:
      'Kassir uchun «Qanday ishlaydi?» — pul qabul qilish, kunni yopish, maosh',
    pathPrefixes: ['/cash-handover', '/finance', '/payroll', '/debtors'],
    keywords: [
      'kassir',
      'pul olib keldi',
      'kam berdi',
      'kunni yop',
      'smena',
      'qarzini to‘la',
      'pul qaytar',
      'chiqim yoz',
      'maosh ber',
      'oylik ber',
      'o‘zimga pul',
      'pulni rahbarga',
      'kassada farq',
    ],
    content: `
Faqat KASSIR ish tartibi: pulni faqat kassir qabul qiladi.
Shu matn pul sahifalari va bosh sahifada, nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.cashier}
`.trim(),
  },
  {
    id: 'manager-guide',
    title:
      'Menejer uchun «Qanday ishlaydi?» — nazorat va muammolarni hal qilish',
    pathPrefixes: [
      '/order-requests/overview',
      '/workshop/overview',
      '/operations',
      '/attendance',
      '/follow-ups/complaints',
      '/losses',
    ],
    keywords: [
      'menejer',
      'ulgurmay',
      'ulguryapti',
      'kim ishga keldi',
      'kelmagan xodim',
      'ta’til',
      'shikoyatni yop',
      'topilmay',
      'tugma chiqmay',
      'tugma yo‘q',
      'kimga beray',
      'egasiz mijoz',
    ],
    content: `
Faqat MENEJER ish tartibi. Yozish tugmalari rahbar yoqqan huquqqa bog‘liq.
Shu matn menejerning ish sahifalarida, nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.manager}
`.trim(),
  },
  {
    id: 'owner-guide',
    title: 'Rahbar uchun «Qanday ishlaydi?» — pul, xodim, narx va nizolar',
    pathPrefixes: [
      '/finance/owner',
      '/finance/closed-days',
      '/finance/cashboxes',
      '/users',
      '/services',
      '/insights',
    ],
    keywords: [
      'rahbar',
      'o‘zimga pul',
      'pul olsam',
      'kamomad',
      'xodim qo‘sh',
      'narxni o‘zgartir',
      'bankka tush',
      'olmaganini ayt',
      'kelisha olma',
      'kassir pul so‘ra',
      'ishni boshla',
      'chiqimlarni ko‘r',
    ],
    content: `
Faqat RAHBAR ish tartibi.
Shu matn rahbarning bosh sahifasi va pul, xodim, xizmat sahifalarida, nomi yonidagi «?» ichida ham bor.

${STAFF_GUIDE_TEXT.owner}
`.trim(),
  },
  {
    id: 'operations',
    title: 'Operatsiya panellari',
    pathPrefixes: [
      '/intake',
      '/operations',
      '/ready-orders',
      '/dispatch',
      '/warehouse',
      '/workshop/overview',
      '/workshop/items',
      '/workshop/places',
      '/workshop/line',
      '/workshop/wash',
      '/workshop/pack',
    ],
    keywords: [
      'operatsiya',
      'qabul',
      'intake',
      'ombor',
      'warehouse',
      'saqlash',
      'logistika',
      'logistics',
      'tayyor',
      'ready',
      'doska',
      'panel',
    ],
    content: `
Operatsiya guruh (buyurtma statuslarini amal bilan siljitish uchun):
- /intake — tsexga jismonan qabul (sozlanadigan rollar): tablar — Barchasi | Yangi olib kelindi | Qayta yuvish | Yetkazishdan qaytdi | Mijoz kutilmoqda. Mijoz oqimi: buyumlarni yozish → (tahrirlash) → tsexga topshirish → joy + «qabul qildim». Haydovchi oqimi: «qabul qildim» + joy.
- /workshop/wash — yuvish: navbati bor bo‘limning «Yuvish» sahifasiga olib boradi (/workshop/line/:lineId/wash; tepadagi «Joylar» tugmasi — joylar xaritasi).
- /workshop/pack — qadoqlash: navbati bor bo‘limning «Qadoqlash» sahifasiga olib boradi (/workshop/line/:lineId/pack; tepadagi «Joylar» tugmasi — javon xaritasi).
- /ready-orders — yetkazishni rejalashtirish (admin, menejer, operator). Tablar: Rejalashtirilmagan (vaqt hali kelishilmagan) | Rejalashtirilgan (mijoz bilan vaqt belgilangan; tsexda turgani ham shu yerda).
- /dispatch — tsexdan berish navbati (warehouse_dispatch): tablar — Barchasi | Haydovchiga | Mijoz olib ketadi. Haydovchiga dual berish; mijozga to‘lov + berish. Rejalashtirilgan buyurtma gilam tsexda qolguncha shu yerda ham chiqadi.
- /warehouse — ombor: ikki bo‘lim — «Omborga qo‘yish» (hali javonga qo‘yilmagan) va «Omborda» (javondagi zaxira). Ikkala bo‘lim ham sahifani ocha oladigan har kimga ko‘rinadi. Huquq korxona sozlamasidan (warehouse_dispatch — berib yuborish bilan BITTA).
- «Logistika» — menyuda alohida guruh (admin, menejer, operator): «Haydovchilar», «Xarita», «Mashinalar». /operations/logistics («Haydovchilar») — nazorat sahifasi, uch bo'lim: 1) «Hal qilish kerak» — bir turdagi muammolar bitta guruhda (mijoz topilmadi, kechikkan ish hech kimga berilmagan, vaqtidan kechikdi, yetib borilmadi, mashinada turib qoldi, tsexda qabulni kutmoqda, haydovchi ishda emas va hokazo), guruh bosilsa ochiladi; muammo 5 tagacha bo'lsa guruhsiz, hammasi ochiq. Har qatorda muammo hozir kimda turgani («Haydovchiga 12 daqiqa oldin aytilgan», «Ofisda, 18 daqiqa», «Rahbarga chiqdi») va uni yopadigan tugma: «Yangi vaqt» (olib kelishda ham, yetkazishda ham; haydovchi yo'lda bo'lsa keyingi manzilga bo'shaydi, unga va mijozga xabar boradi), «Davronga berish» (eng yaqin haydovchi bilan oyna ochiladi), «Boshqaga berish», «Hammasini boshqasiga berish», «Rad etish», «Nuqtani belgilash», «Qabul sahifasi»; qo'shimchalari «⋯» ichida. «Tavsiya bo'yicha berish» — kechikkan berilmagan ishlarni tizim taklif qilgan haydovchilarga birdan beradi: avval ro'yxat ko'rsatiladi, keraksizi belgidan chiqariladi, tasdiqlangach beriladi. Trackeri jim mashinalar pastda bitta qatorda, soni muammolarga qo'shilmaydi. «Mashina buzildi»: haydovchi «Hozir» sahifasida «⋯» ichidagi shu tugmani bosib, to'rt javobdan birini tanlaydi. «O'zim tuzataman» — to'xtash, buyurtmalar o'zida. «Yura olmayman» — ofisga darrov xabar, ro'yxat tepasida «Boshqasiga berish»: hali olinmagan manzillar darrov o'tadi, mashinadagi gilamlarni tanlangan haydovchi borib oladi va «Oldim» deydi, shungacha gilam eski haydovchining hisobida; sig'magani ofisga qaytadi. Ishda boshqa haydovchi bo'lmasa — «Yangi vaqt berish» (hamma mijozga bitta oynada). «Yuradi, lekin xavfli» — rahbar va mashinalarni boshqarish huquqi borlarga darrov boradi, ular «Yurmasin» yoki «Sekin tsexga qaytsin» deydi. «Kichik nosozlik» — xabarsiz, mashina sahifasida turadi. Buzilgan mashinani «Tuzaldi» bosilmaguncha hech kim ololmaydi; haydovchi boshqa mashina olsa ish o'zida qoladi. Olib kelish haqi gilamni mijozdan olgan haydovchiga, yetkazish haqi mijozga topshirganga yoziladi. 2) «Berilmagan» — haydovchisi yo'q, hali kechikmagan ishlar (kechikkani 1-bo'limda). 3) «Haydovchilar» — har haydovchi BITTA qator: hozir nima qilyapti (masalan «Mijozga ketyapti, № 225», qancha vaqtdan beri, yo'l bo'ylab qancha qoldi), nechta yetkazish va olib kelishi bor, bugun nechta bajardi; qator bosilsa o'ng panelda uning bugungi ishi reys tartibida va «Boshqaga berish»; ishda emaslar pastda bitta qatorda. Menyudagi qizil son — «Hal qilish kerak» soni. Sudrab tashlash YO'Q — tayinlash oyna orqali. /operations/logistics/map («Xarita», eski ?view=map shu yerga yo'naltiriladi) — haydovchilar hozir qayerda. Tepadagi chiplar filtr: «Hammasi», «Yo'lda» (faqat yo'ldagilar va ularning mijozlari), «Bo'sh» va «Navbatda» (bo'sh haydovchilar va berilmagan buyurtmalar). Haydovchi tanlansa xaritada FAQAT u qoladi — joyi, bugungi yo'li va mijozlari reys tartibida raqamlangan («1. № 216»); «Hammasini ko'rsatish» yoki Esc qaytaradi. «Haydovchilar» sahifasidagi xarita tugmasi xaritani o'sha haydovchiga fokuslab ochadi. Xaritada: yashil — yo'lda, joy yangi; sariq — yo'lda, lekin joy kelmayapti (telefon o'chgan, ruxsat yo'q, internet yo'q); kulrang — yo'lda emas. Haydovchi bosilsa uning bugungi yo'li, boradigan mijozi (#raqam) va bugun yurgan km'i chiqadi; korxona — qizil uycha. «Diqqat talab qiladi» (kechikkan, mashinada tiqilgan, signal yo‘q, koordinatasiz, ishda yo‘q haydovchidagi buyurtma) — taxtada ko‘rinadi va xabari AVVAL JAVOBGARGA boradi: haydovchi hal qiladigani (kechikdi, yetib bormadi, gilam mashinada qoldi, to‘xtash cho‘zildi) haydovchining o‘ziga, tsexda qabul kutayotgani qabul qiladigan xodimga, qolgani (berilmagan, mijoz topilmadi, ishda yo‘q haydovchi) operator va menejerga. 15 daqiqada hal bo‘lmasa operator va menejerga, yana 30 daqiqadan keyin rahbarga chiqadi; hal bo‘lgani yuqoriga chiqmaydi. Ofisda hal qiladigan odam (operator yoki huquqi yoqilgan menejer) bo‘lmasa rahbar darrov ofis o‘rnida oladi. Yuqoriga chiqarish faqat 07:00–22:00 da. Xaritada nuqtasi yo‘qligi rahbarga chiqmaydi. Bir turdagi muammolar bitta xabarda ro‘yxat bo‘lib keladi. Korxona sozlamasida alohida mavzu «Logistika diqqati» (kanallarni o‘chirish mumkin); shaxsiy «Bildirishnomalarim → Muammolar» dan ham o‘chiriladi. Koordinatasiz buyurtmada haydovchi «Mashinaga oldim» / yetkazib berishdan OLDIN xaritada nuqta belgilashi shart (server ham rad etadi). Tashrif joyi mos kelmasa ham xabar bor. Haydovchi (yoki joyida usta) yo‘lga chiqqanda mijozga Telegram/SMS ketadi: ism, telefon. Yetkazishda «Mashinada» bo‘limida reys tartibi bor (1/3; kartani sudrash, yuqori/pastga yoki «Optimal tartib») — tsexdan olingach avtomatik oxiriga qo‘shiladi; «Optimal tartib» yo‘l bo‘yicha qisqa ketma-ketlikni hisoblaydi (xarita nuqtasi bo‘lgan manzillar). «Taxminan qoldi: km, daqiqa» reys tartibi bo‘yicha: haydovchidan shu manzilgacha yo‘l + oldingi manzillarda kutish (~10 daqiqa); barcha oraliq manzillarda xarita nuqtasi va haydovchida yangi joy bo‘lishi shart — biri yo‘q bo‘lsa raqam aytilmaydi.
- Buyurtmalarni haydovchilarga TAQSIMLASH — «Sozlamalar → Ish qoidalari → Buyurtmalarni haydovchilarga taqsimlash» (o'zgartirish — faqat rahbar). Uch usul: «Qo'lda» (standart: dispetcher beradi yoki haydovchi navbatdan o'zi oladi), «Tavsiya» (Logistikadagi «Berish» oynasida tizim eng mos haydovchini «Eng mos» belgisi bilan ko'rsatadi: reysiga qo'shilsa qancha qo'shimcha yo'l, kim kechikadi, qo'lida nechta buyurtma; olib kelishda yetkazish yo'lidagi haydovchi ±12 daqiqada olsagina «Yetkazish yo'lida» belgisi va avto/tavsiyada USTUVOR — alohida «ertalab 4 ta uzoq» emas; ishda emas, ish haqi rejasi tasdiqlanmagan yoki shu buyurtmani qaytarganlar pastda sababi bilan), «Avtomatik» (tizim BUGUNGI navbatni har daqiqada ishdagi haydovchilarga o'zi beradi, ish soati bilan to'xtamaydi; «Buyurtma berish boshlanishi» (standart 07:00) — bundan oldin tizim bermaydi, lekin haydovchi kerak bo'lsa navbatdan o'zi oladi va dispetcher biriktira oladi — cheklov faqat tizim rejasiga, ishni to'smaydi; «Mijozlarga borish vaqti» (masalan 08:00–21:00) mijoz qoidasi: faqat vaqti kelishilmagan buyurtmaga qo'llanadi, shu vaqtga ulgurmasa berilmaydi, kelishilgan vaqt doim ustun; borish vaqtidan tashqariga kelishilgan buyurtmani (masalan 06:00 yoki 22:00) tizim hech kimga bermaydi — ishdagi haydovchilarga xabar boradi va kim xohlasa «Reja → Navbat» dan o'zi oladi, hech kim olmasa operator, menejer va rahbarga xabar boradi, ertalabkisi oldingi kechqurundan aytiladi; yarim tundan keyingi vaqt (masalan 01:00) shu kechaning reysi: reys kuni 04:00 da almashadi va «22:00 – 01:00» oralig'ini kiritish mumkin; haydovchiga biriktirilgan vaqtdan tashqari buyurtmaga vaqt yaqinlashganda (masalan kechasi 02:00) u ish kuni yopiq bo'lsa ham kartadan yo'lga chiqa oladi, yo'lga chiqish ish kunini o'zi ochadi; gilam mashinada turganda «Ishni tugatish» bosilsa haydovchi ogohlantiriladi, ish tugaydi, lekin gilam va mashina unda qoladi; ertalab «Hozir» da birinchi ish tsexga topshirish bo'ladi va dispetcherga «Kecha olingan gilam hali mashinada» xabari boradi; tayyor bo'lish muddati gilam tsexga topshirilganda boshlanadi; faqat buyurtmadan haq oladigan haydovchi vaqtini o'zi tanlaydi va «Oxirgi buyurtmalar» ni bossa qo'lidagilarni tugatadi, yangisi berilmaydi (qaytarib yoqiladi); oylik yoki kunlik oladigan haydovchi davomat jadvali bo'yicha ishlaydi, ish vaqtiga sig'maydigan buyurtma unga berilmaydi, tugma ish tugashidan bir soat oldin ochiladi; yo'l deyarli teng bo'lsa bugun kam bajargan haydovchi oldin oladi; ertangi buyurtma ertasi kuni beriladi; ikki chegara bilan: OLIB KELISHDA «oldinda nechta» (standart 4 — haydovchida hali mashinaga olinmagan ko'pi bilan shuncha turadi, biri olinishi bilan keyingisi qo'shiladi; yetkazish safari ochiq haydovchiga yo'lga yaqin olib kelish avvalo beriladi) va YETKAZISHDA «bir safarga ko'pi bilan» (standart 5 — bu ish chegarasi, mashina sig'imi emas: bir partiyada shunchaga qadar beriladi, tsexda hali yuklanmagani turgancha YANGI yetkazish qo'shilmaydi; haydovchi «Mashina to'ldi» yoki «Olib kelishga ketaman» desa qolgan tizim bergan yetkazishlar DARHOL navbatga qaytadi va boshqaga beriladi; yuklab ketib qoldirgani 10 daqiqadan keyin ham shunday; o'sha haydovchiga shu safarda qayta berilmaydi; yo'lda «Mashina to'ldi — tsexga» desa hali olinmagan tizim bergan olib kelishlar ham navbatga qaytadi); yangi haydovchi ishni boshlasa, tizim bergan va hali tsexda turgan yetkazishlar unga sezilarli qulay bo'lsa o'tadi, olib kelishlar esa ko'chirilmaydi — bir haydovchida 3 tadan ko'p olib kelish kutib turgan, boshqasi ishda va bo'sh bo'lsa Logistika «Muammolar» ida dispetcherga «bir qismini berish mumkin» tavsiyasi chiqadi; bera olmasa navbatdagi kartada sababi yoziladi — ishda haydovchi yo'q, manzil xaritada yo'q, kimga bersa ham kechikadi, hamma band; ishdan ketgan yoki kelmagan haydovchining tizim bergan / o'zi olgan buyurtmalarini qayta taqsimlaydi). «Berish» oynasida yo'l ta'siri HAR USULDA ko'rinadi (qo'lda ham) — kimga bersangiz reysga qancha qo'shilishi oldindan aytiladi; soft limmit ALOHIDA: olib kelishda «Oldinda yetarli olib kelish bor», yetkazishda «Bu safarga yetarli yetkazish berilgan» — dispetcher BARIBIR biriktirishi mumkin (avto bermas edi). Dispetcher bergani «Biriktirish» — tizim olib ketmaydi va boshqaga o'tkazmaydi; haydovchi panelida «Dispetcher biriktirgan» belgisi. Har buyurtmada KIM bergani yoziladi: «Dispetcher biriktirgan» — tizim ham, haydovchi ham tegmaydi; «Tizim berdi» va haydovchi o'zi olgani — haydovchi «Qaytarish» bilan sabab tanlab (mashina to'la, ulgurmayman, uzoq, boshqa — izoh bilan) navbatga qaytaradi, faqat hali yo'lga chiqmagan / gilam javonda bo'lsa; «Mijoz boshqa vaqt aytdi» esa YANGI VAQT yozadi va biriktirishni saqlaydi (ertaga qo'yilsa bugungi reysdan chiqadi, navbatga qaytmaydi); kechikayotgan buyurtmada «Yangi vaqt» tugmasi ham shu; dispetcher biriktirganida boshqa sabablar «Qaytarish so'rovi» bilan dispetcherga boradi, mijoz vaqti esa yana yangi vaqt yozishga aylanadi. «Boshqa haydovchiga berish» — haydovchi bugun ishdagi hamkasbiga taklif yuboradi, u vazifalar tepasida «Qabul qildim» / «Rad etish» bosadi; qabul qilinmaguncha (15 daqiqa) buyurtma beruvchida qoladi; dispetcher biriktirganini haydovchi bera olmaydi; haydovchi boshqasidan buyurtma so'ray olmaydi. Olib kelishda mijoz topilmasa haydovchi «Bajarilmadi» bosib sabab tanlaydi: buyurtma undan olinadi va «Logistika → Haydovchilar» taxtasidagi muammolar ro'yxatiga (eng tepada) tushadi, u yerda yangi vaqt kelishiladi, haydovchiga beriladi yoki buyurtma ochilib bekor qilinadi, bu borishga haq yozilmaydi. Haydovchining ISH KUNI — vazifalar tepasidagi «Ishni boshlash» / «Ishni tugatish» tugmasi (davomat yoqilgan korxonada shu tugma yuz so'raydi; yuz yoki joy o'tmasa «Belgilamasdan boshlash» bilan ish baribir boshlanadi va rahbar «Belgilamasdan ishlagan» ni ko'radi; uydan chiqadigan haydovchi uchun joy tekshiruvini davomat sozlamasidan o'chirish mumkin). Haydovchi yo'lga chiqsa yoki mashinani o'zi olsa ish kuni O'ZI boshlanadi — ishlayotgan odamdan tugma talab qilinmaydi. Tizim (avtomatik usul va «Tavsiya») buyurtmani FAQAT ish kunini boshlagan haydovchiga beradi: mashina olgani yoki biror amal qilgani yetmaydi — tavsiyada u «Ishni boshlamagan» deb pastda turadi. «Ishni tugatish» — safar va mashina navbati ham yopiladi (kechasi haydovchida qoladigan mashinadan tashqari). Ish boshlanib bir soatda ishni boshlamagan haydovchining tizim bergan buyurtmalari navbatga qaytadi. Logistika taxtasida ish boshlanguncha «Hali kelmagan, ish 09:00 da» (muammo emas), keyin «Bugun kelmagan»; dispetcher bergan buyurtmani qaytarish so'rovi «Muammolar» da «Rad etish» / «Boshqaga berish» bilan turadi. «Nechta haydovchi kerak» — Logistika sahifasi tepasidagi qator: bugun hali borilishi kerak bo'lgan manzillar soni × bitta manzilga ketadigan vaqt (korxonaning oxirgi 30 kundagi tashriflaridan, tarix kam bo'lsa taxminan 30 daqiqa) ÷ mijozlarga borish vaqti oxirigacha qolgan vaqt; ishda (ish kunini boshlagan) haydovchilar bilan solishtiriladi: «Haydovchi yetmayapti — yana N kishi kerak», «Haydovchilar yetadi» yoki «… kishi ortiqcha» (ortiqcha — xavotir emas, faqat ma'lumot). Bu reja emas, signal: mashina sig'imi va tirbandlik hisobga olinmaydi. Yetmasa operator, menejer va rahbarga «Haydovchi yetmayapti» xabari boradi (kuniga, yetishmovchilik oshgandagina qayta) va qatorda «Haydovchilarni chaqirish» tugmasi chiqadi — ish kunini boshlamagan va ishdan ketmagan haydovchilarga «Ishga chiqish so'ralmoqda» xabari ketadi (korxonaga 15 daqiqada bir marta); kim chiqishini haydovchi o'zi hal qiladi. Navbatdagi buyurtma xabari faqat BUGUN ishdagi haydovchilarga ketadi (hech kim ishda bo'lmasa — hammaga); yetkazish navbatga tushganda ham xabar boradi.
- /vehicles — «Mashinalar» (admin, menejer, operator ko'radi). Qo'shish, tahrirlash, arxivlash va mashinani haydovchiga berish — sozlanadigan «Mashinalarni boshqarish huquqi» (default faqat rahbar; operatorga amal huquqlaridan, menejerga «Menejer huquqlari» dan beriladi; «Sozlamalar → Ish qoidalari»). Tracker IXTIYORIY: trackersiz mashina oddiy holat — xaritada ko'rinmaydi, lekin haydovchi navbati yoziladi, «Diqqat kerak» ga kirmaydi. Tracker almashtirilsa tarix qoladi; mashina o'chirilmaydi — «Arxivga o'tkazish» (ro'yxat oxiridagi «Arxivdagi mashinalar» dan qaytariladi). Korxona mashinalari va ularga o'rnatilgan GPS tracker: tracker 24 soat joy yuboradi (haydovchi telefonidan farqli — «faqat yo'lda» qoidasi yo'q). Har mashina kartasida hozir nima qilyapti («Harakatda, 40 km/soat», «To'xtab turibdi», «Signal yo'q»), haydovchisi. Mashina sahifasida (/vehicles/:id) bugungi yo'li xaritada va bugun yurgan km. Yangi tracker ulash: «Mashina qo'shish» → nom, davlat raqami, tracker ID (qurilma yorlig'idagi «ID»), haydovchi → sahifadagi «Trackerni ulash» kartasidagi SMS buyrug'ini tracker ichidagi SIM raqamiga yuborish; bir necha daqiqada signal keladi. Haydovchi mashinaga doimiy bog'lanmaydi: kim qachondan qachongacha haydagani jurnalga yoziladi. Haydovchi kunning birinchi ishini boshlaganda (web yoki telefonda) «Bugun qaysi mashinadasiz?» deb so'raladi — oxirgi mashinasi oldindan tanlangan, «Mashinasiz» varianti bor, ish to'xtamaydi; «Vazifalar» tepasidagi «Mashinam» qatorida «Almashtirish» va «Topshirish». Mashina olish qoidalari: haydovchi mashinani o'zi faqat u bo'sh (yoki o'zining doimiy mashinasi) bo'lsa va MASHINA YONIDA turgan bo'lsa oladi (telefon joyi tracker nuqtasidan sozlamadagi masofa ichida, standart 300 m; trackersiz mashinada tekshirilmaydi). Band mashina (hozir boshqa haydovchida) yoki boshqa odamning doimiy mashinasi — faqat SO'ROV bilan: hozirgi haydovchi, doimiy haydovchi yoki «Mashinalarni boshqarish huquqi» bor odam «Berdim / Tasdiqlash» yoki «Rad etish» deydi; tasdiqlanmaguncha mashina joyida, so'rov sozlamadagi muddatda (standart 30 daqiqa) javobsiz qolsa eskiradi. Uzoqda yoki joyi aniqlanmasa ham so'rov yuborish mumkin — qarorni odam beradi. Mashina trackeri jim bo'lsa (30 daqiqadan ortiq oflayn yoki 3 soat xabarsiz) uning eski joyi isbot hisoblanmaydi — mashina ham faqat so'rov bilan olinadi. Yo'lda buyurtmasi bor haydovchi o'z mashinasini topshira olmaydi, «Mashinasiz» ga yoki boshqa mashinaga o'ta olmaydi (gilam shu mashinada) — avval buyurtmani yakunlaydi yoki mashinani «Mashinalarni boshqarish huquqi» bor odam almashtiradi. «Topshirish» da topshirish joyi yoziladi (trackerdan, bo'lmasa telefondan); mashina «Baza» hududidan tashqarida topshirilsa huquq egalariga «muammo» darajasida xabar boradi («kechasi haydovchida qoladi» mashinadan tashqari). «Bugun kim haydadi» da har qatorda iz: qanday olingan (o'zi / so'rov bilan / rahbar biriktirdi), trackersiz mashinani o'zi olgan bo'lsa «Joy tekshirilmagan», uzoqdan so'rov bilan olgan bo'lsa masofasi, qayerda topshirilgani («Bazada topshirildi» / «Bazadan … uzoqda topshirildi» / «Topshirish joyi aniqlanmadi»). Rahbar/menejer «Haydovchini almashtirish» da SABAB majburiy (ikkala haydovchiga sababi bilan xabar boradi), haydovchida yo'ldagi buyurtma bo'lsa ogohlantirish va alohida tasdiq so'raladi. Mashina sahifasida «Doimiy haydovchi» (odatiy egasi, so'rovsiz oladi) va «Kechasi haydovchida qoladi» (haydovchi uyiga olib ketadi: navbat kechqurun va «Ishdan ketdim» da yopilmaydi, «bazaga qaytmadi» xabari kelmaydi) sozlanadi. Masofa va so'rov muddati — «Mashinalar → Qoidalar → Mashina olish». Davomat yoqilgan korxonada «Ishdan ketdim» belgilansa mashina navbati ham yopiladi; topshirilmagan navbat baribir kun oxirida o'zi yopiladi. Mashina sahifasida «Bugun kim haydadi»: oraliq, haydovchi, km; haydovchi belgilanmagan paytdagi km alohida sariq qatorda. Hozir haydayotgan haydovchi logistika xaritasida mashina orqali ko'rinadi. Bitta haydovchiga bitta joy manbai: ishlayotgan trackerli mashinada bo'lsa telefon joy yubormaydi (batareya tejaladi, xaritada ikki nuqta bo'lmaydi); mashinasiz bo'lsa yoki tracker 15 daqiqa jim qolsa telefon o'zi yoqiladi. Mashina xabarlari «Mashinalarni boshqarish huquqi» borlarga keladi: tracker quvvatdan uzilsa (kimdir o'chirgan bo'lishi mumkin) va mashina ish vaqtidan tashqari yursa — doim; tracker 1 soat jim qolsa, tezlik chegarasidan oshsa (haydovchining o'ziga ham) va yo'lda buyurtmasi bor haydovchidan mashinani boshqasi olsa — «muammo» darajasida (shaxsiy sozlamada o'chirsa bo'ladi). Mashinasini boshqa odam olgan haydovchiga ham xabar boradi. «Mashinalar» sahifasidagi «Qoidalar» tugmasida ikki ixtiyoriy qoida: «Ish vaqtidan tashqari harakat» (o'z ish soati) va «Tezlik chegarasi» (km/soat) — standartda o'chiq, yoqib-o'chirsa bo'ladi; buzilish mashina kunining xronologiyasida ham ko'rinadi. «Mashinalar» sahifasining «Hisobot» bo'limida oy bo'yicha: har mashina va har haydovchi necha km yurgani, yo'lda bo'lgan vaqt va «Dvigatel yoniq turdi» (mashina joyida turib dvigatel ishlagan — yoqilg'i bekorga ketgan), yurgan kunlar, qoida buzilishlari va haydovchi belgilanmagan paytdagi km. Hisob tracker ulangan kundan boshlanadi; eski oylar ham saqlanadi (kunlik yig'indi), joy nuqtalarining o'zi esa 30 kun. Telefonda (mobil ilova, «Yana» → «Mashinalar») ham ko'rinadi: xarita va ro'yxat, mashinaning kuni, haydovchini almashtirish va oylik hisobot; mashina qo'shish, tahrirlash, qoidalar va tracker ulash — kompyuterda. DVIGATELNI BLOKLASH: mashina sahifasidagi «Dvigatel» bo'limida «Dvigatelni bloklash» / «Dvigatelni yoqish» — tracker relesi yoqilg'i nasosini uzadi (relening sariq simi ulangan bo'lishi kerak). Kim qila oladi — alohida sozlanadigan «Dvigatelni bloklash huquqi» (default faqat rahbar, sozlamada menejerga ham beriladi; «Sozlamalar → Ish qoidalari»); holatni mashinani ko'radigan hamma ko'radi. Ehtiyot qoidalari: sabab majburiy; mashina turgan bo'lishi kerak — sekin yursa (20 km/soatgacha) faqat alohida tasdiq bilan, tez yursa rad etiladi (tracker o'zi ham 20 km/soatdan tez yurganda bajarmaydi); tracker serverga ulanmagan bo'lsa buyruq navbatga qo'yilmaydi — o'rniga SMS yo'li ko'rsatiladi (bloklash 9400000, yoqish 9410000, 0000 — standart parol) va «SMS yubordim» bilan jurnalga yoziladi. Holat: «javob kutilmoqda» → tracker tasdiqlasa «Dvigatel bloklangan»; 3 daqiqada javob kelmasa «javob bermadi» (SMS bilan takrorlash tavsiya qilinadi). Yoqish har doim mumkin. Har urinish (kim, qachon, nega, natija) kun xronologiyasida; xabar huquq egalariga va mashinani haydayotgan haydovchiga boradi. HUDUDLAR (geozona): «Mashinalar» sahifasidagi «Hududlar» tugmasi (Mashinalarni boshqarish huquqi) — xaritada doira (nuqta va radius 30–1000 m), nomi va «Baza» belgisi. «Tsex» hududi korxonaning tsex nuqtasidan o'zi yaratiladi (doim baza, o'chirilmaydi, markazi «Sozlamalar → Korxona» dagi tsex joyidan; bu yerda faqat radius va nom). Mashina hududga kirsa yoki chiqsa kun xronologiyasiga «Tsex hududiga kirdi / hududidan chiqdi» yoziladi (xabar yuborilmaydi; chegara yonidagi GPS tebranishi hisobga olinmaydi). Xaritada hududlar punktir doira. «Qoidalar» dagi uchinchi qoida «Kechqurun bazaga qaytmadi» (standartda o'chiq): sozlangan soatda «Baza» hududidan tashqarida qolgan mashinalar ro'yxati kuniga bir marta huquq egalariga keladi (bazadan qancha uzoqda, signal eskirgan bo'lsa oxirgi signal vaqti). SinoTrack ilovasida ham mashina ko'rinadi va undan boshqarish (dvigatel, sozlamalar) ishlaydi, lekin u yerdagi amallar Cleanet jurnaliga yozilmaydi.
  Joy FAQAT haydovchi yo'lda bo'lganda yoziladi: olib kelishga yo'lga chiqqandan (yoki gilam mashinada) tsexga topshirib, tsex qabul qilguncha; yetkazishda gilamni tsexdan olgandan mijozga berguncha. Buyurtmasiz vaqt va shaxsiy vaqt kuzatilmaydi; nuqtalar 30 kun saqlanadi. Joy haydovchi telefonidagi Cleanet ilovasidan keladi (fonda, ekran o'chiq bo'lsa ham) — buning uchun ilovaning alohida o'rnatilgan versiyasi va joyga «Doim ruxsat» kerak; Expo Go'da faqat ilova ochiq paytda yuboriladi.
`.trim(),
  },
  {
    id: 'dashboard',
    title: 'Bosh sahifa (dashboard) kartalari',
    pathPrefixes: ['/'],
    keywords: [
      'dashboard',
      'bosh',
      'sahifa',
      'e’tibor',
      'etibor',
      'diqqat',
      'karta',
      'kartochka',
      'metric',
      'ko‘rsatkich',
      'korsatkich',
      'kirim',
      'daromad',
      'foyda',
      'sof foyda',
      'qarz',
      'jarayonda',
      'yakunlangan',
      'yuvilgan',
      'mijozlar',
      'attention',
      'kutayotgan',
      'kutilayotgan',
      'tasdiq',
      'chiqim',
      'kassa',
      'qabul',
      'handover',
      'expense',
      'debtor',
      'qarzdor',
    ],
    content: `
Operatorning bosh sahifasi — o‘z ishi: javob kerak bo‘lgan mijozlar («Sizniki», «Hali hech
kim olmagan», bugungi va’da qilingan qo‘ng‘iroqlar), «Siz ochgan buyurtmalar» — o‘zi ochgan
buyurtmalardan e’tibor kerak bo‘lganlari (muddati, yetkazish, olib ketish yoki tashrif vaqti
o‘tgan, ochiq shikoyat bor, tayyor-u yetkazish vaqti kelishilmagan), «Bugungi ishim»,
«Umumiy navbat» (istalgan operator bajaradigan ishlar) va «Mening haqim».

Bosh sahifa (admin/kassir) uchta blok:

A) Moliya:
- Bugungi kirim — bugungi tasdiqlangan daromad (/finance/income).
- Sof foyda — hisobot bo‘yicha foyda (daromad − tasdiqlangan xarajat).
- Chiqimlar — tasdiqlangan xarajatlar jami (link: /finance/expenses).
- Jami qarz — mijozlarning ochiq qarzlari (/debtors).

B) Ishlab chiqarish:
- Jarayonda — hali yopilmagan faol buyurtmalar soni (/orders).
- Bugun yakunlangan — bugun completed bo‘lgan buyurtmalar.
- Yuvilgan buyumlar — KPI (yuvuvchi bajargan ish).
- Mijozlar — jami mijoz + bugungi yangi.

C) «E’tibor talab qiladi» (diqqat kartalari):
0) «Javob kutayotgan mijozlar» (rahbar va menejer) — yozib kutayotganlar va va’da
   qilingan qo‘ng‘iroq vaqti o‘tganlar; menyudagi «Murojaatlar» soni bilan bir xil,
   bosilsa «Murojaatlar → Umumiy holat» ochiladi.
1) «Tsexga qabul qilish» (pendingIntake)
   - Haydovchi buyumni tsexga olib kelgan YOKI mijoz o‘zi olib kelishi kutilayotgan; /intake da ko‘rinadi.
   - Rahbar yoki qadoqlovchi joyini belgilab «qabul qildim» (mijoz uchun — buyumlarni ham yozadi).
2) «Qabul qilinmagan to'lovlar» (pendingHandover)
   - Mijozdan olingan to'lovlar — haydovchi yoki xodim kassirga topshirishi, kassir «To'lov qabul qilish»da qabul qilishi kerak.
   - Sahifa: /cash-handover (To'lov qabul qilish).
3) «Tasdiq kutayotgan chiqim» (pendingExpenses) — MUHIM, ikki xil:
   - KORXONA PULI (kassa/karta/bank): pulni kassadan BERGAN odam tasdiqlaydi.
     Pulni o‘zi ushlab turgan odam (kassir; kassirsiz tsexda rahbar) yozsa chiqim
     DARHOL o‘tadi. Boshqa odam yozsa (operator; kassir ishlaydigan kassada rahbar)
     holat «Kassadan berilishi kutilmoqda»: pul hali kassadan chiqmagan, hisobdan
     ayirilmaydi; kassir «Pul berildi» yoki sabab bilan «Rad etish» bosadi
     («Kassalar», «Kunlik yopish»). Hal qilinmaguncha o‘sha kassa kuni yopilmaydi.
   - CHO‘NTAGIDAN (employee): korxona xodimga qarzdor bo‘ladi — rahbar (sozlamada
     kassir ham) /finance/expenses «Tasdiq kutmoqda» bo‘limida tasdiqlaydi; keyin
     xodimga qaytarib beriladi (Xodim hisoblari).
   - Rahbar o‘tgan chiqimlarni KEYIN «Ko‘rib chiqish» bo‘limida ko‘radi: «To‘g‘ri»,
     «Xato yozuv» (pul chiqmagan — bekor, pul hisobda kassaga qaytadi) yoki
     «Asossiz sarf» (pul ketgan, chiqim qoladi, xodimga jarima yoziladi). Bu kassa
     hisobini o‘zgartirmaydi.
4) «Muddati o‘tgan qarzdorlar» — qarz muddati o‘tgan mijozlar (/debtors).

Agar savol «…nima?» bo‘lsa — yuqoridagi yorliqlarni shu ro‘yxatdan tushuntiring.
`.trim(),
  },
  {
    id: 'expenses-detail',
    title: 'Chiqimlar moduli (/finance/expenses)',
    pathPrefixes: ['/finance/expenses', '/finance'],
    keywords: [
      'chiqim',
      'chiqimlar',
      'xarajat',
      'xarajatlar',
      'harajat',
      'sarf',
      'rasxod',
      'expense',
      'tasdiq',
      'tasdiqlash',
      'pending',
      'approved',
      'rejected',
      'rad',
      'rad etish',
      'kutayotgan',
      'ovqat',
      'yoqilg',
      'benzin',
      'kimyo',
      'reimburse',
      'qoplash',
      'qaytarish',
    ],
    content: `
Chiqim (expense) — korxona xarajati yozuvi.
Holatlar:
- pending = tasdiq kutayotgan (dashboard «Tasdiq kutayotgan chiqim»)
- approved = tasdiqlangan, moliyaga hisobga olingan
- rejected = rad etilgan

Kim yaratadi: admin, kassir, field rollar (ruxsat bo‘yicha).
Kim tasdiqlaydi: korxona SOZLAMASIDAN — «Sozlamalar → Ish qoidalari → Chiqimni
tasdiqlash huquqi». Rahbar (company_admin) har doim; kassirga ham berish mumkin.
Tasdiqlash huquqi bor odam o‘zi yozgan chiqim avtomatik approved bo‘ladi.

To‘lov usuli (paidBy):
- company_cash — kassadan (tasdiqlansa kassadan chiqadi)
- employee — xodim shaxsiy puli; tasdiqdan keyin qaytarib berish (Xodim hisoblari / reimbursement)

Kategoriyalar: suv, elektr, gaz, ijara, kimyo, yoqilg‘i, transport, uskuna,
soliq, ovqat, mijozga tovon (compensation), boshqa…
(Oylik ish haqi «salary» sifatida qo‘lda yozilmaydi — payroll moduli orqali.
Payroll yaratgan «salary» chiqimini bu sahifadan tahrirlab/o‘chirib ham
bo‘lmaydi — u «Ish haqi varaqalari» bo‘limiga tegishli.)

Bosqichma-bosqich:
1) Chiqim qo‘shiladi (/finance/expenses da «Qo‘shish»): summa, kategoriya, to‘lov usuli, izoh.
2) Korxona puli: pulni bergan odam yozsa — darhol o‘tadi; boshqa yozsa — beruvchi
   «Pul berildi» bosadi. Cho‘ntak chiqimi: rahbar «Tasdiqlash» yoki «Rad etish».
   Keyin rahbar «Ko‘rib chiqish» bo‘limida ko‘radi (to‘g‘ri / xato yozuv / asossiz sarf).
3) approved → hisobot/defterda va sof foydada ko‘rinadi.
4) rejected → moliyaga tushmaydi; yaratuvchi tahrirlab qayta yuborishi mumkin.

Bildirishnoma: chiqim kiritilganda tasdiqlash huquqi borlarga «tasdiq
kutmoqda» xabari boradi; tasdiq/rad natijasi esa chiqimni yozgan va
cho‘ntagidan to‘lagan xodimga. Mavzu: «Sozlamalar → Xodimlarga xabarlar →
Chiqim tasdig‘i».

Kassa yopish bilan bog‘liqligi: tasdiqlanmagan NAQD chiqim kunlik kassa
hisobiga kirmaydi, shuning uchun «Kun yopish» sahifasida alohida
ogohlantirish bo‘lib chiqadi. Kun yopilgandan keyin o‘sha sanaga chiqim
tasdiqlab bo‘lmaydi (davr qulfi) — avval kassani qayta ochish kerak.
`.trim(),
  },
  {
    id: 'cash-handover-detail',
    title: "To'lov qabul qilish (/cash-handover)",
    pathPrefixes: ['/cash-handover', '/my-cash'],
    keywords: [
      'kassa',
      'kassaga',
      'handover',
      'topshir',
      'topshirish',
      'inkassatsiya',
      'naqd',
      'pul topshirish',
      "kutayotgan to'lov",
      'qabul qilish',
      "to'lov qabul qilish",
      'qabul qilinmagan',
      'kutilayotgan',
      'my-cash',
      'kassaga topshirish',
      'mening naqd',
    ],
    content: `
«To'lov qabul qilish» — maydon (haydovchi, joyida yuvuvchi va h.k.) yig‘gan to'lovlarning kassir tomonidan qabul qilinishi.
Sahifa: /cash-handover. Kassir yoki admin qabul qiladi.
Oqim:
1) Xodim mijozdan naqd oladi → uning «Kassaga topshirish» (/my-cash) qoldig‘i oshadi.
2) Xodim naqdni ofisga topshiradi → to'lov «To'lov qabul qilish» ro‘yxatiga tushadi.
3) Kassir/admin /cash-handover da qabul qiladi → pul korxona kassasiga o‘tadi.
4) Click (qo‘lda): chek/kabinet summasi solishtiriladi. Farq bo‘lsa —
   firibgarlik → farq xodim hisobidan jarima (payment_discrepancy);
   xato yozuv/kam to‘lov → farq mijoz qarziga qaytadi.
Aralash to‘lov (naqd + Click) kassada HAR BIR qator alohida tasdiqlanadi. Yig‘uvchiga ham har bir usul uchun alohida bildirishnoma ketadi — usul nomi va summa bilan (ikkala xabar ham «naqd qabul qilindi» deb chiqmaydi).
Bu «Tasdiq kutayotgan chiqim»dan farq qiladi: handover = mijozdan olingan pulni kassaga berish; chiqim = xarajat yozuvi.
Qo‘lda Click ba’zan alohida «kassa tasdig‘i» kutishi mumkin (chek bilan yig‘ish — hisobchi/rahbarga bildirishnoma). Korxonada Click onlayn yoqilgan bo‘lsa — QR/havola ochilganda/tahrirlanganda bildirishnoma YO‘Q; faqat mijoz to‘lab webhook tasdiqlaganda («Mijoz Click orqali to‘ladi»).
`.trim(),
  },
  {
    id: 'customers-followups',
    title: 'Mijozlar va follow-up',
    pathPrefixes: ['/customers', '/follow-ups'],
    keywords: [
      'mijoz',
      'mijozlar',
      'customer',
      'klient',
      'telefon',
      'raqam',
      'manzil',
      'follow',
      'follow-up',
      'qo‘ng‘iroq',
      'qongiroq',
      'sifat',
      'shikoyat',
      'baho',
      'segment',
      'qarz',
    ],
    content: `
Mijozlar (/customers): ism, telefon, manzil, profil (segment), ish holati, qarz.
Operator/admin mijozni **nofaol qiladi** (asosiy usul) — yangi buyurtma ochilmaydi, tarix va qarz saqlanadi.
**Qora ro'yxat** — alohida xavf belgisi: buyurtma ochiladi, lekin xodim ogohlantiriladi.
**Butunlay o'chirish** faqat korxona admini: buyurtmasi va qarzi bo'lmagan mijozlar uchun.
Nofaol mijoz telefonini qayta ro'yxatdan o'tkazish uchun avval faollashtiring.
Mijoz profili (segment) — faqat xodim tanlaydi (qo'ng'iroqda yoki mijoz profilida); tanlanmaguncha «Tanlanmagan», o'zi qo'yilmaydi:
- arzon narx qidiruvchi (narx) — narxi arzonroq bo'lishini xohlaydi;
- sifat ustuvor mijoz (sifat) — sifatli bo'lsa bo'ldi, narxiga talashmaydi;
- premium mijoz — yuqori darajadagi xizmat va sifat kutadi.
Operator/admin yaratadi/tahrirlaydi; kassir ko‘radi.
**«Yo'l» tugmasi qaysi ilovani ochadi** — «Sozlamalar → Ish qoidalari → «Yo'l» tugmasi»: Yandex (standart; telefonda Yandex Navigator, o'rnatilmagan bo'lsa Yandex Xaritalar) yoki Google Maps. Haydovchi kartasidagi «Yo'l» va «Xaritada ochish», mijozlar xaritasi va botdan kelgan so'rovlardagi joy shunga qaraydi. Bu tashqi ilovaga havola — Cleanet ichidagi xarita o'zgarmaydi.
**Xaritada ko'rish:** «Mijozlar» sahifasidagi «Xaritada» bo'limi joyi kiritilgan mijozlarni xaritada ko'rsatadi (ro'yxat bilan bir xil filtrlar, jumladan «Ochiq buyurtmasi bor»). Nuqta rangi: sariq — qarzi bor, yashil — ochiq buyurtmasi bor, kulrang — boshqa. Yaqin nuqtalar son bilan guruhlanadi, bosilsa yaqinlashadi. Qizil uycha — korxona (tsex) joyi; u «Sozlamalar → Korxona → Mijozlar uchun aloqa → Xaritadagi joy» da belgilanadi (davomatdagi «Tsex joyi» bilan bitta nuqta — biri o'zgarsa ikkinchisi ham o'zgaradi). Tepada mijozlar tsexdan qanchalik uzoqligi yoziladi (3 km gacha / 3–10 km / 10 km dan uzoq). Nuqta bosilsa karta: telefon, qarz, ochiq buyurtmalar, tsexdan masofa, «Yangi buyurtma», «Mijozni ochish» va yo'nalish tugmasi (korxona sozlamasiga qarab Yandex yoki Google'da yo'l ochiladi). «Katta ko'rish» xaritani butun ekranga ochadi (Esc — yopish), «Hammasini ko'rsatish» hamma nuqtani sig'diradi. Joyi kiritilmagan mijozlar xaritada chiqmaydi — soni pastda yoziladi, «Ro'yxatda ko'rish» ularni «Joy: Joyi kiritilmagan» filtri bilan ro'yxatda ochadi; joy mijoz sahifasida kiritiladi.
Qo'ng'iroqlar menyusi — faqat bajarilgan buyurtma bo'yicha ish va telefoniya:
- /follow-ups/quality — «Baho va shikoyatlar → Qo'ng'iroqlar»: kutilayotgan sifat qo'ng'iroqlari (mijozga baho olish). Qo'ng'iroq vaqti — sozlama: yetkazilgandan N soat keyin, ish vaqtida («Muddat va eslatma sozlamalari → Eslatmalar»: «Sifat qo'ng'irog'i qachon», odatiy 18 soat — ertasi kuni; «eng erta soat» dan oldin yoki kechqurun tushsa shu soatga suriladi). Baho BITTA 1–5 shkalada, botdagi bilan bir xil yozuvlar: Hammasi a'lo (5), Yaxshi (4), Qoniqarli (3), Yoqmadi (2), Shikoyatim bor (1); 1–3 — shikoyat: qaysi buyumda muammo va sabab (botdagi bilan bir ro'yxat) tanlanadi. Botda 4–5 ⭐ qo'ygan mijozga qo'ng'iroq qilinmaydi; oxirgi 30 kunda sifat qo'ng'irog'i bo'lgan mijozga ham qayta qo'ng'iroq yo'q; shikoyat allaqachon ochiq buyurtmaga ham qo'ng'iroq yo'q. «Javob bermadi» birinchi marta yopilmaydi — ertaga yana bir urinish, ikkinchisida yopiladi;
- /follow-ups/complaints — «Shikoyatlar»: sifat shikoyati alohida ISH. Qayerdan ochiladi: (1) topshirishda — haydovchi, tsexdan beruvchi yoki usta yakunlash oynasida «Mijoz buyumlarni qabul qildimi?» savoliga «E'tirozi bor» desa (buyum, sabab, izoh) — shikoyat DARHOL ochiladi va sifat qo'ng'irog'i bekor bo'ladi; «Hammasi joyida» esa HECH NARSANI yopmaydi — bu xodimning so'zi, bot bahosi va sifat qo'ng'irog'i odatdagidek ketadi; (2) botda 1–3 ⭐ (izoh yozilmasa ham 30 daqiqadan keyin) — bir nechta buyum bo'lsa bot «Qaysi buyumda muammo?» deb so'raydi; mijoz «Buyurtmalarim» dagi «Shikoyat qilish» bilan baho qo'ygandan keyin ham shikoyat qila oladi (30 kun ichida yakunlangan buyurtma); (3) operator buyurtma sahifasidagi «Amallar → Shikoyatni qayd etish» (mijoz o'zi qo'ng'iroq qilganda); (4) sifat qo'ng'irog'ida 1–3. Bitta buyurtmaga bitta ochiq shikoyat, keyingi manbalar unga qo'shiladi. Shikoyatda BUYUMMA-BUYUM kim yuvgan va qadoqlagan (jamoa bo'lsa ulushi bilan: 60% / 40%), muammoli buyum ajratilgan, olib kelgan va yetkazgan haydovchi; topshirishda «Hammasi joyida» deyilgan bo'lsa — sariq belgi «Topshirishda «Hammasi joyida» deyilgan». Rahbar yoki menejer mas'ulni belgilaydi va yechim bilan yopadi: bepul qayta yuvish (buyurtma alohida ochiladi), chegirma/kechish (pul yozuvi avtomatik qilinmaydi), uzr — mijoz rozi bo'ldi, asossiz (izoh majburiy). 24 soat yechimsiz turgan shikoyatlar haqida rahbar va menejerga bitta yig'ilgan xabar boradi. Yopilgan shikoyatni sababi bilan qayta ochish mumkin;
- /follow-ups/quality-history — «Tarix»: qilingan baho so'rash qo'ng'iroqlari ro'yxati;
- /reports/ratings — «Hisobotlar → Baholar bo‘yicha» (rahbar va menejer): davr bo'yicha rozi bo'lganlar ulushi (4–5, bot va qo'ng'iroq bitta shkalada), o'rtacha baho va baholar taqsimoti, shikoyatlar soni va hal qilish vaqti, sabablar va «Kimning ishiga shikoyat?» — Yuvish / Qadoqlash / Haydovchi bo'limlari: xodim ishlagan buyumlar (haydovchida buyurtmalar), shikoyat ULUSH bilan (buyum ko'rsatilsa faqat o'sha buyum ishtirokchilariga, sabab ham hisobga olinadi: dog' — yuvganga, shikast — yuvgan va qadoqlaganga, kech — haydovchiga, muomala — yetkazgan haydovchi va ustaga, narx — hech kimga), ulushi foizda (5 tadan kam ishda son) va ko'p sabab; haydovchida ««Joyida» degan» ustuni — «Hammasi joyida» deb topshirib, keyin mijoz shikoyat qilgani. Bu jazo emas — signal;
- /follow-ups/telephony — IP telefoniya jurnali (menyuda faqat telefoniya ulangan korxonada).
Mijoz sahifasi (/customers/:id): tepada «Qo'ng'iroq», «Yozish» (ochiq murojaati bo'lsa), «Buyurtma ochish» va «⋯» (tahrirlash, qora ro'yxat, SMS roziligi, «Boshqa ma'lumotlar» — manba, roziliklar, joylashuv tarixi); qarz, bonus, ochiq buyurtma va jami buyurtmalar. Tablar: «Umumiy», «Buyurtmalar», «To'lovlar», «Yozishma va qo'ng'iroqlar» (murojaatlari va qo'ng'iroqlar jurnali; /follow-ups/logs sahifasi menyuda yo'q). «Umumiy» da «Manzillari» — mijozning ilovasidagi «Manzillarim» bilan BITTA ro'yxat: xodim ham, mijoz ham qo'shadi, o'zgartiradi, o'chiradi va bittasini «Asosiy qilish» mumkin (haydovchi odatda asosiysiga boradi). Mijoz asosiy manzilini almashtirsa ochiq buyurtmalar manzili o'zgarmaydi — buyurtmaniki buyurtmaning o'zida o'zgartiriladi. «Bog'lanish» da telefon, ulangan Telegram va Instagram; mijoz ularni ilovasidagi «Ulangan hisoblarim» da ko'radi.
Qayta qo'ng'iroqlar (sotuvga oid «keyinroq») 2026-11-19 dan alohida «Reja» sahifasida EMAS — «Murojaatlar» (/order-requests) da: operator murojaatda «Keyinroq» tanlasa (vaqt va sabab bilan) yoki AI rejalashtirsa, murojaat ochiq turadi va vaqti kelganda eslatma keladi. Har qo'ng'iroq natijasi (buyurtma, keyinroq, rad etdi) murojaat bo'lib yoziladi — bot so'rovi va javobsiz qo'ng'iroq bilan bitta ro'yxat. IP telefoniya ulangan korxonada kiruvchi qo'ng'iroq kelganda ekranning pastki o'ng burchagida karta chiqadi (kim qo'ng'iroq qilyapti, ochiq murojaati, buyurtmalari, «Murojaatni ochish» — raqamsiz yozgan odam bo‘lsa «Shu odammi?» taklifi bilan); javob berilgach karta faqat javob bergan xodimda qoladi, tugagach «natijani yozing» deydi. Gaplashilgan, lekin 15 daqiqa ichida natijasi yozilmagan qo'ng'iroq (20 soniyadan uzun) o'zi murojaat bo'lib «Javob kutmoqda» ga tushadi — «Gaplashildi, natija yozilmagan», mas'uli javob bergan operator.
Mijozlar bazasi — HAMMA qiziqqan odam saqlanadi (buyurtma bermagan ham). «Mijozlar» sahifasida bosqich chiplari: Qiziqqanlar (buyurtmasi yo'q), Mijozlar, Doimiy (3+ yakunlangan buyurtma), Yo'qotilgan (odatdagi vaqtida qaytmagan doimiy mijoz). «Yo'qotilgan» chipi tanlansa QAYTARISH ro'yxati ochiladi: har mijozning odatiy ritmi («har 3 oyda»), qancha kechikkani, jami buyurtma va qaytarish holati (qo'ng'iroq qilinmagan, rejalashtirilgan, gaplashilgan, voz kechgan). Bir nechtasini belgilab, bitta xodimga birdan «Qo'ng'iroq rejalashtirish» mumkin — har biriga qaytarish murojaati ochiladi va «Murojaatlar → Vaqti keldi» ga tushadi; mas'ul boshqa xodim bo'lsa unga BITTA yig'ilgan xabar boradi, o'ziga rejalashtirgan odamga xabar bormaydi. «Yangi mijozlar» ko'rsatkichi — birinchi buyurtmasi shu davrda bo'lganlar. Javobsiz qo'ng'iroq qilgan notanish raqam «Ismi noma'lum» bo'lib saqlanadi; buyurtma ochishdan oldin ismi kiritiladi. Mijoz sahifasidagi «Murojaatlar» tabida odamning har qiziqishi (qachon, qayerdan, natija, sabab) ko'rinadi. «Hisobotlar → Murojaatlar bo‘yicha» da murojaatlar voronkasi: nechta murojaat keldi, nechtasi buyurtma bo'ldi, yo'qotish sabablari, birinchi javob tezligi va operatorlar kesimi. «Sozlamalar → Ish qoidalari → Murojaatlar» dagi «Mijozga javob muddati» (standart 15 daqiqa, 0 — o'chiq) — tugashiga oz qolganda operatorga, o'tganda rahbar va menejerga xabar boradi, faqat ish vaqtida.
Mijoz manzili xaritada; joylashuv tarixi mavjud.
**Bir mijoz — ko‘p manzil:** mijoz kartasida asosiy manzil bitta. Yangi buyurtmada operator manzilni o‘zgartirsa (uy o‘rniga ish) — o‘zgarish faqat SHU buyurtmaga yoziladi (service_address), asosiy manzil saqlanadi. Haydovchi/ETA/pin shu buyurtma manziliga qaraydi; pin ham buyurtmaga yoziladi, kartani buzmaydi. Birinchi marta manzil to‘ldirilsa yoki faqat orientir o‘zgarsa — hali ham kartaga yoziladi.
**Manzil qidiruvi:** yozayotganda avto-taklif (Yandex Suggest + Places + Geocoder; kalit bo‘lmasa Nominatim). Platforma sozlamalarida Yandex kaliti.
`.trim(),
  },
  {
    id: 'marketing-sms',
    title: 'Aksiya, bonus, sovg‘a, SMS va e’lonlar',
    pathPrefixes: [
      '/promotions',
      '/sms',
      '/promo-sms',
      '/announcements',
      '/articles',
    ],
    keywords: [
      'aksiya',
      'promokod',
      'chegirma kodi',
      'kanal bonusi',
      'bonus',
      'keshbek',
      'cashback',
      'sovg‘a',
      'do‘st tavsiyasi',
      'tavsiya dasturi',
      'tavsiya',
      'referal',
      'sms',
      'sms balans',
      'xabarnoma',
      'reklama sms',
      'e’lon',
      'акци',
      'бонус',
      'промокод',
      'смс',
      'promotion',
    ],
    content: `
- Aksiya ochish: «Marketing → Aksiya va bonus → Aksiyalar» (/promotions) → yangi aksiya. Uch turi: «Kod kiritilganda» (promokod, masalan BAHOR20), «Bot yoki ilova orqali» (shu kanaldagi birinchi buyurtmaga o'zi beriladi) va «Do'st tavsiyasi» (havola orqali kelgan do'stga chegirma, do'stning buyurtmasi yakunlangach taklif qilganga ham). Chegirma — foiz yoki summa; muddat, jami limit va eng kam buyurtma summasi qo'yiladi. Natijasi (nechta buyurtma, yangi mijoz, berilgan chegirma) shu sahifada.
- Promokodni buyurtmaga qo'shish: buyurtma ochishda «Promokod» maydoni yoki buyurtma sahifasida «Hisob → Chegirma». Bitta buyurtmaga bitta chegirma — kattasi qo'llanadi.
- Bonus («Marketing → Aksiya va bonus → Bonus», /promotions/bonus): mijozning so'mdagi balansi. Kabinetda ro'yxatdan o'tgani, tug'ilgan kuni va keshbek uchun tushadi, keyingi buyurtmada o'zi ishlatiladi. Standart o'chiq — rahbar «Qoidalar → O'zgartirish» da yoqadi va foizlarini belgilaydi. Kimda qancha bonus borligi va xodimlar bergan sovg'alar ham shu sahifada.
- Sovg'a (norozi yoki doimiy mijozga): «Aksiya va bonus → Bonus» sahifasi yoki mijoz sahifasidagi «Sovg'alar» kartasi → «Sovg'a berish» — keyingi buyurtmaga o'zi tushadigan chegirma, shaxsiy promokod (faqat shu mijozga, bir marta) yoki bonus.
- SMS puli: «SMS → Hisob» (/sms) — balans, tarifdagi tekin SMS qoldig'i, bitta SMS narxi va harakatlar tarixi. Balansni to'ldirish: shu sahifadagi balans kartasida «To'ldirish» (Click), faqat rahbar.
- Buyurtma SMS'lari avval tarifdagi oylik tekin SMS'dan, u tugasa balansdan ketadi. Balans ham tugasa SMS to'xtaydi, Telegram xabarlari ketaveradi. Qaysi xabar qayerga ketishi — «SMS → Avtomatik xabarlar» (/sms/auto).
- Reklama SMS'i: «SMS → Xabarnomalar» (/promo-sms) — faqat rozi bo'lgan mijozlarga, Eskiz tasdiqlagan matn bilan, 09:00–18:00 da, bir mijozga 30 kunda ko'pi bilan 2 ta.
- E'lon (/announcements): mijoz Kabinetining bosh sahifasida chiqadi, xohlansa Telegram botga ham yuboriladi. SMS emas.
- Maqola (/articles): muddatsiz foydali maslahat; Kabinetda «Foydali maslahatlar»da turadi, xohlansa botga qisqa xabar boradi.
`.trim(),
  },
  {
    id: 'payments-finance',
    title: 'To‘lov, qarz va moliya',
    pathPrefixes: ['/cash-handover', '/finance', '/debtors', '/payroll'],
    keywords: [
      'to‘lov',
      'tolov',
      'to‘lash',
      'tolash',
      'kassa',
      'qarz',
      'qarzdor',
      'debtor',
      'qarz yopish',
      'moliya',
      'kirim',
      'daromad',
      'chiqim',
      'kechish',
      'kechirilgan',
      'inkassatsiya',
      'naqd',
      'click',
      'tasdiq',
    ],
    content: `
To‘lov turlari: naqd, click.
- Buyurtma bo‘yicha to‘liq yoki qisman to‘lov; to‘lanmagan qism qarzga o‘tadi → /debtors.
- Qarz yopish (repay debt): kassir mijoz to‘lovini qabul qiladi, qarz kamayadi.
- Click qo‘lda: chek ixtiyoriy, kassa tasdig‘i. Click onlayn (Sozlamalar → Onlayn to‘lov): QR/havola + webhook — kassa tekshiruvi yo‘q.
- Aralash to‘lov: naqd + Click birga mumkin; onlaynda Click alohida havola, naqd tenderda.
- Rahmat onlayn (Sozlamalar → Onlayn to‘lov, faqat rahbar): Rahmat (Multicard) bilan shartnoma orqali. Bo‘limni har korxonaga Cleanet ochadi: ko‘rinmasa, Cleanet bilan bog‘laning. Yoqilsa mijozga bitta «Onlayn to‘lash» tugmasi chiqadi, karta yoki to‘lov ilovasini mijoz Rahmat sahifasida tanlaydi, Click tugmasi ko‘rinmaydi. Kerakli narsalar: ilova raqami, maxfiy kalit, kassa raqami, MXIK, qadoq kodi, QQS stavkasi. Pul «Kassalar» dagi «Rahmat» hisobiga tushadi, bankka o‘tgani «Bankka tushdi» bilan yoziladi. Xodim Rahmat to‘lovini qo‘lda yozmaydi.
Moliya menyusi (admin/kassir): to'lov qabul qilish, kechishlar (/finance/waivers — tasdiqlar, kechish jarimalari, kechilganlar, ko'rib chiqilganlar), kun yopish, kirim, chiqim, qarzdorlar, ish haqi.
- Kechish — mijozdan olinmay KECHIB yuborilgan pul: buyurtma narxining to‘lanmagan qismidan (masalan 85 000 o‘rniga 80 000 olinganda 5 000 so‘m) korxona voz kechadi. Bu kassadagi kamomad ham, qarz ham EMAS: kechilgan summa mijoz qarziga yozilmaydi.
- Kim kecha oladi: haydovchi, joyida yuvuvchi va tsex stoli (yuvuvchi/qadoqlovchi) avtomatik chegara ichida darhol; undan ortiq — butun summa kassir/rahbar tasdig'iga (/finance/waivers, «Tasdiqlar» tabi). So'rov kelganda kassir va rahbarga bildirishnoma boradi. Tasdiqlansa so‘rovchi xodimga «tasdiqlandi» xabari; rad etilsa «jarima yozildi» xabari ketadi. Tasdiqlanmaguncha mijoz qarziga yozilmaydi. Rad etilsa — xodim hisobidan summa darhol ayriladi (qo‘lda jarima bilan bir xil); «Kechishlar → Kechish jarimalari»da va xodimning «Hisobim» hisob tarixida («Jarima» filtri) ko‘rinadi. Oylik yopilganda maosh + mukofot − jarimalar farqi to‘lanadi. Xodim o‘z so‘rovlari holatini «Kassaga topshirish → Kechishlar» (/my-cash?tab=waivers) da ko‘radi; barcha jarimalar (kechish, qayta yuvish, qo‘lda) — «Hisobim» hisob tarixida, «Jarima» filtri bilan (/my-account?filter=penalty).
- Kassir/admin chegara dan ortiq kechishni darhol qo'llay oladi (izoh majburiy).
- Kassadan naqddan ko‘p pul chiqarib bo‘lmaydi (qoldiq nazorati bor).
- Kun yopish (/finance/cash-close) KASSA bo'yicha: kassani uni ushlab turgan KASSIR yopadi («Asosiy kassa»ni — har qaysi kassir, qo'shimcha kassani — uning mas'uli). Rahbar kunni yopmaydi: u faqat ko'radi va yopilgan kunni qayta ochadi; «Rahbar kassasi» esa kunlik yopilmaydi. Formula: kun boshidagi pul + naqd kirim + kelgan o'tkazma − chiqimlar − xodimlarga berilgan − topshirilgan o'tkazma = kassada bo'lishi kerak. Kassadagi naqd sanaladi va tizim hisobi bilan solishtiriladi. Farq (kamomad yoki ortiqcha) daftarga «Kassa farqi» bo‘lib yoziladi — ertangi kun boshidagi pul sanalgan summadan boshlanadi, ya'ni kechagi kamomad har kuni qaytadan chiqmaydi. Kunni qayta ochish (faqat rahbar) bu yozuvni bekor qiladi, qayta yopilganda yangi farq yoziladi. «Kassadan berilishi kutilmoqda» chiqim hisobdan ayirilmaydi (pul hali berilmagan) va hal qilinmaguncha kun yopilmaydi. Yopilgan kunning naqdi — sanoq natijasi, unga keyin tegilmaydi: o'sha kuni berilib yozilmay qolgan chiqim yoki xodimga berilgan pul «Kunlik yopish»da shu kunni ochib «Yopilgan kunni tuzatish» bilan yoziladi — kassadagi pul o'zgarmaydi, kamomad izohlanadi («Izohlanmagan farq» ko'rinadi). Yopilgan kundagi xato chiqimni rahbar «Ko'rib chiqish»da «Xato yozuv» qilsa, o'sha kunning ortiqchasi izohlanadi. Oddiy tahrir bilan yopilgan kunga tegib bo'lmaydi. Yopilgandan keyingi harakat ertangi kun boshidagi pulga o'tadi. Kamomad uchun xodim javobgar bo‘lsa, unga jarima ALOHIDA yoziladi — tizim kamomadni hech kimga avtomatik yuklamaydi.
- Kassalar (/finance/cashboxes): pul JISMONAN qayerda turgani: «Asosiy kassa», «Rahbar kassasi», bank, kartalar, Click. Bankdagi pul — «Bank». Kassalar o'zi ochiladi, sozlash kerak emas.
- Pul topshirish ikki tomonlama: beruvchi «Pul topshirish» qiladi, oluvchi «Qabul qildim» deb tasdiqlaydi (yoki «Rad etish» — pul kelmagan bo'lsa). Tasdiqlanmaguncha pul beruvchining kassasida turadi; beruvchi uni bekor qila oladi (oluvchi «bekor qilindi» xabarini oladi). Rad etishda sabab yozish majburiy. O'zi topshirgan pulni o'zi qabul qilib bo'lmaydi. Oluvchi kassani ham shu odam boshqarsa (rahbar o'z kassasidan bankka) pul darhol o'tadi. Kassadagi bo'sh puldan (balans − topshirilib kutilayotgani) ko'p topshirib bo'lmaydi.
- Rahbar ilgari mijozdan o'zi qabul qilgan naqd «Rahbar kassasi»da yozilgan bo'lsa, «Kassalar» sahifasida unga bir marta savol chiqadi: «Rahbar kassasida … bor — bu pul tsexdagi qutidami?». «Ha, qutida» bosilsa pul «Asosiy kassa»ga topshiriladi va kassir sanab «Qabul qildim» degach o'tadi; «Yo'q, pul menda» bosilsa hech narsa o'zgarmaydi. Savol qayta chiqmaydi.
- Bir nechta kassir: ikki yo'l bor va ikkalasi ham sozlamasiz ishlaydi. (1) Har kassirda o'z qutisi bo'lsa — rahbar «Kassalar»da qo'shimcha kassa ochib mas'ul kassirni biriktiradi; har biri o'z kassasini o'zi yopadi va kamomad aniq o'ziniki. (2) Bitta qutida navbat bilan ishlashsa — «Kunlik yopish»dagi «Smenani topshirish»: ketayotgan kassir naqdni sanab kiritadi (farq bo'lsa sabab majburiy), kelayotgan kassir sanab ko'rib «Qabul qildim» deydi yoki sabab bilan rad etadi. Farq shu payt yoziladi va smenani TOPSHIRGAN kassirga tegishli — kechqurun kunni yopgan odamga emas; rahbarga xabar boradi. O'zi sanaganini o'zi qabul qila olmaydi; sanoqdan keyin kassada pul harakati bo'lsa qabul qilinmaydi, qayta sanaladi. Smena topshirish ixtiyoriy va korxonada kamida ikki kassir bo'lsagina ko'rinadi. Kim qancha pul qabul qilgani va bergani «Kunlik yopish»dagi «Kim qancha» jadvalida (kassada bir nechta odam ishlagan kunda chiqadi).
- MAOSHNI TASDIQLASH: xodimga maosh, avans yoki naqd mukofot yozilganda unga xabar boradi va u «Hisobim» (/my-account) sahifasida «Oldim» yoki «Olmadim» deb javob beradi. Javob bermasa hech narsa to‘xtamaydi. «Olmadim» bo‘lsa, rahbar «Maosh berish» (/payroll/payday) sahifasida «Berilgan» yoki «Berilmagan» deb belgilaydi. «Berilmagan» yozuvni o‘chirmaydi: pulni yozgan odam o‘sha pulni xodimga berishi kerak (yangi to‘lov yozilmaydi), xodim olgach «Oldim»ni bosadi. To‘lov summasi keyin o‘zgartirilsa, xodimdan qaytadan so‘raladi. Yozuv xato bo‘lsa, uni rahbar xodim hisobidan o‘chiradi.
- AVANS HAQIDA MIJOZGA XABAR: xodim mijozdan avans olsa (haydovchi olib ketishda yoki tsexda), mijozga summa, usul va kim olgani haqida xabar boradi. Avans summasi keyin o‘zgarsa yoki avans bekor qilinsa ham xabar boradi. Xabar korxona boti yoki SMS orqali ketadi («SMS → Avtomatik xabarlar» sozlamasiga qarab): mijoz botga ulanmagan va SMS o‘chiq bo‘lsa, xabar bormaydi.
- NAQDNI KASSIRGA TOPSHIRISH: xodim pulni kassirga bergach, «Kassaga topshirish» (/my-cash) sahifasida «Topshirdim»ni bosadi (ixtiyoriy) — kassirga xabar boradi. Kassir «To‘lov qabul qilish» (/cash-handover)da sanab qabul qiladi, shundagina pul kassaga kiradi. Kassir qabul qilguncha xodim belgini bekor qila oladi. Kassir kam qabul qilsa, sababini yozadi, xodimga xabar boradi va u «Roziman, pul menda» yoki «Noto‘g‘ri» deb javob beradi. «Noto‘g‘ri» bo‘lsa, pul kimdaligini (kassada yoki xodimda) rahbar belgilaydi. Rahbar qarori pulni o‘zi ko‘chirmaydi: kassada desa, kassir o‘sha summani qabul qilishi kerak. Kun yopilishini bu to‘xtatmaydi.
- PULNI FAQAT KASSIR QABUL QILADI: mijozdan naqd, Click/karta chekini tekshirish, qarz to'lovi, haydovchidan pul, pulni qaytarish — hammasi kassirda. Rahbar pul qabul qilmaydi (unda qabul tugmasi yo'q); haydovchi, yuvuvchi, qadoqlovchi va rahbar olgan pul «topshirilishi kutilmoqda» bo'lib turadi va kassir qabul qiladi; operator va menejer pulga tegmaydi. Korxonada kassir bo'lmasa pulni qabul qiladigan odam yo'q — «Ishga tayyorlik»da «Kassir» to'sig'i chiqadi: kassir qo'shiladi yoki xodimga kassir roli beriladi.
- MIJOZGA PULNI QAYTARISH (ortiqcha to'lagan, ikki marta to'lagan, xizmatdan voz kechgan): faqat kassir. Buyurtma sahifasini ochadi, to'lovlar ro'yxatida o'sha to'lov yonidagi «Qaytarish» ni bosadi, summani (to'liq yoki bir qismi) va sababini yozadi. Pul kassadan chiqadi va buyurtma to'lovi shunchaga kamayadi. Bu CHIQIM EMAS: chiqim yozilsa buyurtma to'langan bo'lib qoladi va kassadan pul ikki marta ayrilishi mumkin. «Mijozga tovon» chiqimi boshqa narsa — buyum yo'qolgan yoki shikastlangan uchun beriladigan pul. Ikki marta to'laganini aytgan mijozda avval to'lovlar ro'yxatidan ikkalasi ham borligi tekshiriladi.
- Kim qaysi kassani boshqaradi: «Asosiy kassa» — kassirlar (qutini ular ushlab turadi); qo'shimcha kassa — faqat uning mas'ul kassiri; «Rahbar kassasi» — faqat O'SHA rahbar; «Bank» — rahbarlar. Kassir rahbar kassasi va boshqa kassirlar balansini ko'rmaydi, faqat ularga pul topshira oladi. Rahbar «Asosiy kassa»dan pulni o'zi olmaydi (kassir «Pul topshirish» qiladi, rahbar «Qabul qildim» deydi), unga qo'ygan puli kassir qabul qilmaguncha o'tmaydi, shu kassadan yozgan CHIQIMI kassir «Pul berildi» deguncha kutadi, shu kassadan oylik bera olmaydi (oylikni kassadan kassir beradi; rahbar — o'z kassasi, karta yoki bankdan). Mas'uli ishdan ketgan yoki kassir bo'lmay qolgan qo'shimcha kassa umumiy bo'ladi (kassirlar boshqaradi). Pulli karta yoki kassani, kutilayotgan o'tkazmasi bor joyni arxivlab bo'lmaydi.
- Pul topshirilganda oluvchiga bildirishnoma boradi («Sizga pul topshirildi — qabul qiling»), «Kassalar» menyusida son chiqadi; qabul qilinsa yoki rad etilsa topshirganga xabar keladi.
- Boshlang'ich qoldiq: korxona tizimni ishlata boshlaganda kassa, karta yoki bankda allaqachon bo'lgan pul. Uni faqat rahbar kiritadi — «Kassalar» sahifasida kassa kartasidagi «Boshlang'ich qoldiq» tugmasi (Click hisobida yo'q). Bu daromad emas va hisobotlarda tushum bo'lib ko'rinmaydi; kunlik yopishda «Kun boshidagi pul»ga qo'shiladi. Kiritilmasa kassa manfiy ko'rinishi mumkin (kirimsiz oylik yoki chiqim berilganda) — sahifa buni ogohlantiradi. Keyin tuzatish mumkin, 0 kiritilsa olib tashlanadi.
- Kassa tarixi (/finance/cashboxes/:id): «Kassalar» ro'yxatida kassa qatori bosilsa ochiladi va «bu pul qayerdan?» degan savolga javob beradi — qoldiqni tashkil qilgan har bir harakat: to'lov (buyurtma raqami, mijoz, kim yig'gan), chiqim, xodimga berilgan pul, kelgan/topshirilgan pul, rahbar olgan/kiritgan pul, boshlang'ich qoldiq, kun yopishdagi farq. Har qatorda kim qilgani va shundan keyin kassada qancha qolgani; tepada davr boshi → kirdi → chiqdi → davr oxiri (bugun / 7 kun / shu oy / yil boshidan). Balansi ko'rinmaydigan kassaning tarixi ham ko'rinmaydi. Boshlang'ich qoldiq va kartani tahrirlash shu sahifada.
- Har bir moliya sahifasi (To'lov qabul qilish, Kunlik yopish, Kassalar, Chiqim, Maosh berish, Rahbar hisobi, Kassaga topshirish) sarlavhasida «Qanday ishlaydi?» tugmasi bor: holatlar bo'yicha qadam-baqadam yo'riqnoma (masalan «Haydovchi pul olib keldi», «Kun oxiri: kassani yopish») va har qadamda kerakli sahifaga havola. Xodim «nima qilishim kerak?» deb so'rasa, shu tugmani ham tavsiya qil.
- Pul yo'li (to'rt qadam): 1) mijoz to'laydi — naqd uni qabul qilgan odamning kassasiga tushadi; 2) kun oxirida kassa «Kunlik yopish»da sanaladi va yopiladi; 3) kassir pulni «Pul topshirish» orqali rahbarga beradi, rahbar «Qabul qildim» deydi; 4) rahbar pulni bankka o'tkazadi yoki o'ziga oladi.
- «Rahbar hisobi» (/finance/owner, faqat korxona rahbari) — alohida sahifa: foyda, olingan pul, olish mumkin, korxonaning qarzlari (xodimlarga to'lanishi kerak, mijozlardan olinishi kerak) va rahbar olgan/kiritgan pul tarixi. «Kassalar» sahifasi esa faqat pul qayerda turganini va topshirishlarni ko'rsatadi.
- Rahbar pul olishi: «Rahbar hisobi» sahifasidagi «Pul olish» tugmasi — kassa, karta yoki bankdan (kassirning kassasidan va Click hisobidan emas). Bu CHIQIM EMAS: foyda-zarar hisobotiga ta'sir qilmaydi, faqat kassadagi pul kamayadi. Rahbar o'ziga olgan pulni «Chiqim» qilib yozmasin — aks holda foyda noto'g'ri kamayadi. Naqd kassadan bor puldan ko'p olib bo'lmaydi.
- Rahbar korxonaga o'z pulini kiritsa — o'sha sahifadagi «Pul kiritish». Bu daromad emas, foydani oshirmaydi.
- «Olish mumkin» — maslahat raqami, to'siq emas: «Pul olish» oynasi bo'sh puldan ko'p olinsa ogohlantiradi, lekin to'smaydi. Tarix — o'sha sahifaning pastida; xato yozuv sababi bilan bekor qilinadi (o'chirilmaydi). Bu amallar faqat korxona rahbariga ko'rinadi.
- Kunlik yopishda rahbar olgan va kiritgan pul alohida qatorlarda turadi («Rahbar oldi», «Rahbar kiritdi»).
- Kassa — JOY, odam emas: pul qayerda tursa, o'sha kassaga yoziladi. Kassir qabul qilgan naqd u ishlaydigan kassaga — odatda «Asosiy kassa»ga (tsexdagi kassa) tushadi. «Rahbar kassasi» — rahbar qo'lidagi korxona puli: unga pul faqat kassir «Pul topshirish» qilganda va rahbar qabul qilganda o'tadi. Har kassirga alohida kassa ochilmaydi. Ikkinchi kassa kerak bo'lsa (ikkinchi kassir stoli, filial), rahbar «Kassalar» sahifasida «Kassa qo'shish» bilan nomi va mas'ul kassirini belgilab ochadi — mas'ul qabul qilgan naqd o'sha kassaga tushadi. Puli bor kassani yopib bo'lmaydi.
- Bank va Click kassalari faqat kerak bo'lganda ko'rinadi: onlayn Click orqali birinchi to'lov kelganda ikkalasi o'zi paydo bo'ladi; korxonaning hisob raqami bo'lsa, rahbar «Kassalar» sahifasidagi «Bank qo'shish» bilan ochadi. Hisob raqami yo'q korxonada Bank kerak emas.
- Kunni yopish va pulni topshirish — BITTA amal: «Kunlik yopish»da pul sanaladi, «Rahbarga topshiriladi» maydonida qancha berilishi yoziladi (odatiy — hammasi), qolgani «ertangi razmen» bo'lib kassada qoladi. Yopilganda topshirish o'zi yaratiladi, rahbar «Kassalar»da «Qabul qildim» deydi. Kun qayta ochilsa, qabul qilinmagan topshirish ham bekor bo'ladi. Pastda «Kun harakatlari» — shu kassaning kun bo'yi har bir harakati.
- «Rahbar hisobi» «Olish mumkin»ni FOYDADAN emas, BO'SH PULDAN hisoblaydi: qo'ldagi pul (kassalar, bank, kartalar) − xodimlarga to'lanishi kerak − tasdiqlanmagan chiqimlar − zaxira. Davr yo'q — hozirgi holat; ish haqi haftalik yoki oylik bo'lishiga bog'liq emas. Zaxira — korxonada doim qolishi kerak bo'lgan pul, o'sha sahifada o'zgartiriladi. Click hisobi va mijozlar qarzi kirmaydi (hali qo'lda emas).
- «Yopilgan kunlar» (/finance/closed-days, Moliya menyusida, «Kunlik yopish» ostida; rahbar va kassir — kassir faqat o'z kassasini) — har kun bo'yicha kassa yopilganmi, «bo'lishi kerak» va sanalgan summa, farq (kamomad yoki ortiqcha), kim yopgan, sababi va xodimdan undirilgani; kassada harakat bo'lgan, lekin yopilmagan kunlar ham shu yerda. Qator bosilsa o'sha kun «Kunlik yopish» sahifasida ochiladi.
- «Pul harakati» hisoboti (/reports/cash-flow, Hisobotlar menyusida, faqat rahbar) — pul harakati toifalar bo'yicha («Pul qayerdan keldi va nimaga ketdi») (buyurtma to'lovi, avans, qarz to'lash, chiqim toifalari, xodimlarga berilgan, rahbar olgan/kiritgan). Kassalar orasidagi va bankka o'tkazmalar kirmaydi.
- Menyu: «Moliya» — pul ishi (To'lov qabul qilish, Kunlik yopish, Kassalar, Chiqim, Kechishlar, Kirim, Qarzdorlar, Rahbar hisobi); «Ish haqi» — alohida guruh (Maosh berish, Ish haqi varaqalari, Xodim hisoblari, Rag'batlar, Qayta yuvish).
- Alohida «Pul qoldiqlari» sahifasi YO'Q — u «Kassalar»ga qo'shilgan: rahbar o'sha yerda jami pulni ko'radi; qarzlar «Rahbar hisobi» sahifasida. Daftar tekshiruvi faqat daftarda farq topilganda «Kassalar» pastida ogohlantirish bo'lib chiqadi. «Qayta hisoblash» odatda kerak emas: u qoldiqlarni manba yozuvlaridan qaytadan sanaydi, kassalardagi pul joyidan ko'chmaydi.
- «Kassalar» sahifasi tepasida rahbarga «Korxonadagi jami pul» (naqd + bank va kartalar) ko'rinadi; kassalar «Naqd kassalar» va «Bank va kartalar» guruhlariga bo'lingan.
- Bir nechta rahbar bo'lsa har birining O'Z «Rahbar kassasi» bor (nomida ism turadi: «Rahbar kassasi — Abbos»): kassir kimga topshirsa, pul o'sha rahbarning kassasiga o'tadi; boshqa rahbar uning balansini ko'radi, lekin undan pul ola olmaydi — rahbarlar ham bir-biriga «Pul topshirish» bilan beradi va oluvchi «Qabul qildim» deydi. Kun yopishda kassir «Qaysi rahbarga» topshirishini tanlaydi. Bitta rahbarli korxonada kassa bitta va nomi shunchaki «Rahbar kassasi».
- Kun yopishda KAMOMAD chiqsa (sanalgan pul hisobdan kam): farq sababini yozmasdan kunni yopib bo'lmaydi; rahbarga darhol xabar boradi; farq o'sha kassaga yoziladi va «Foyda va zarar» hisobotida «Kassa kamomadi» bo'lib foydadan ayriladi. «Moliya → Yopilgan kunlar» sahifasida har kun bo'yicha farq, kim yopgani, sababi va yopilmay qolgan kunlar ko'rinadi — kunni bosib o'sha kunning barcha harakatlarini ochish mumkin. Rahbar kamomadni xodimdan undirmoqchi bo'lsa, o'sha kun sahifasida «Javobgarlikka yozish» bilan jarima yozadi (majburiy emas) — jarima shu yopishga bog'lanadi va tarixda «Undirilgan» bo'lib ko'rinadi.
- Rahbarga topshirilgan pul tizimdan chiqib ketmaydi — «Rahbar kassasi»da turadi; rahbar undan bankka o'tkazadi yoki kassirga mayda pul (razmen) beradi.
- Oylik va chiqimda «Qayerdan beriladi / to‘landi» tanlanadi: o‘z kassasi, «Asosiy kassa», rahbar kassasi, karta yoki bank (faqat o‘zingiz boshqaradigan joylar; odatiysi — o‘z kassangiz). Kartadan berilgan oylik kassadan chiqmaydi, ya'ni kechqurun kassada yolg‘on kamomad chiqmaydi. Naqd kassadan berilayotganda bo‘sh pul yetmasa oyna ogohlantiradi, lekin to‘smaydi.
- Kartaga o‘tkazma: to‘lov usuli «Click» tanlanganda (onlayn Click emas, qo‘lda) «Qaysi kartaga o‘tkazildi» so‘raladi — mijoz pul o‘tkazgan kartani tanlang (korxonada bitta karta bo‘lsa o‘zi tanlanadi). Pul o‘sha kartaga tushadi; kassir «To‘lov qabul qilish»da karta nomini ko‘rib, aynan shu kartani tekshiradi. Onlayn Click yoqilgan korxonada qo‘lda Click ham, kartaga o‘tkazma ham taqiqlangan — to‘lov faqat QR/havola orqali yoki naqd.
- Click tushumi (Kassa va to‘lovlar → Kassalar → Click kartasidagi «Bankka tushdi», faqat rahbar): onlayn Click to‘lovlari «Click» hisobida to‘planadi; Click ularni komissiyasini ushlab bankka o‘tkazganda rahbar ikki raqamni kiritadi — bankka tushgan summa va ushlangan komissiya. Birinchisi «Bank»ga o‘tadi, ikkinchisi «Bank / to‘lov tizimi komissiyasi» chiqimi bo‘lib yoziladi va moliya hisobotida ko‘rinadi. Click hisobiga pul topshirib bo‘lmaydi, undan oylik yoki chiqim ham berilmaydi.
- Kartalar (Kassa va to‘lovlar → Kassalar → «Karta qo‘shish», faqat rahbar): korxona ishlatadigan bank kartasi, nomi bilan («Humo •1234») va ixtiyoriy egasi bilan. Kartani rahbar va uning egasi boshqaradi (undan pul topshiradi, oylik/chiqim beradi). Karta o‘chirilmaydi — arxivlanadi.
Faqat approved chiqimlar sof foyda/hisobotga kiritiladi.
`.trim(),
  },
  {
    id: 'payroll',
    title: 'Ish haqi (payroll)',
    pathPrefixes: ['/payroll', '/my-account'],
    keywords: [
      'ish haqi',
      'ishhaqi',
      'payroll',
      'maosh',
      'oylik',
      'avans',
      'hisob-kitob',
      'hisob kitob',
      'stavka',
      'foiz',
      'jarima',
      'mukofot',
      'davr',
      'davr yopish',
      'oyni yopish',
    ],
    content: `
Ish haqi roli/rejasiga bog‘liq (yagona katalog — role-pay):
- Asosiy maosh — HAMMADA KUNLIK STAVKA (oylik/oklad YO‘Q). Rahbar faqat
  QACHON yozilishini tanlaydi: «Har kuni yoziladi» (ish bo‘lmasa ham) yoki
  «Faqat ishlagan kuni». Ba’zi rollarda «Faqat ish» (asosiy maosh yo‘q).
- «Faqat ishlagan kuni»da ish kuni: tsex/joyida — yuvish/qadoqlash
  yozuvi kuni; haydovchi — olib kelish/yetkazish amal kuni; operator —
  buyurtma ochilgan kun; operator, menejer, kassir — tizimda amal
  bajargan kun (buyurtma jurnali, to‘lov, xarajat…). Davomatda «Ish haqi»
  o‘chirgichi yoqilgan bo‘lsa operator, menejer va kassirda ish kuni FAQAT
  davomatda kelgan kun (amal hisobga olinmaydi).
- TSEX ISHI (yuvish, qadoqlash, joyida yuvish) haqi ISH TUGAGAN kuni hisobga
  tushadi — buyurtma yakunlanishini kutmaydi, buyurtma bekor bo‘lsa ham
  bajarilgan ish to‘lanadi. Buyum qayta yuvishga qaytsa, o‘sha ish uchun
  tushgan summa avtomatik jarima bo‘lib ayiriladi («Qayta yuvish — ish haqi
  qaytarildi»; sozlanadigan qat’iy qayta yuvish jarimasidan alohida).
- Haydovchi foizi va operator komissiyasi — buyurtma summasidan, faqat
  YAKUNLANGAN buyurtmada (bekor qilinganda yo‘q — soxta buyurtma ochib bekor
  qilish yo‘li bilan pul yozib bo‘lmaydi).
- Haydovchiga SAFAR SUMMASI ham bo‘lishi mumkin (har olib kelish / yetkazish
  safari uchun qat’iy so‘m). U SAFAR kuni yoziladi — olib kelib tsexga
  topshirgan yoki mijozga yetkazgan payt — va buyurtma keyin bekor qilinsa
  ham saqlanadi: safar bajarilgan. Foiz bilan birga ishlatilishi mumkin
  (foiz baribir yakunlanganda). Sozlama: «Ish haqi → Tariflar → Haydovchi».
  Xodim sahifasi «Ish kunlari» tabida oy kalendari + kunlar jadvali bor.
  «Faqat ishlagan kuni» maoshda kalendar AYNAN kunlik haq yoziladigan
  kunlarni ko‘rsatadi va har kun yonida sababi: bajarilgan ish (yuvdi,
  olib keldi, buyurtma ochdi), «Tizimda ishladi» (kassir, rahbar kabi
  lavozimlar) yoki «Davomat bilan keldi» (davomat sozlamasida «ish kuni
  sanalsin» yoqilgan bo‘lsa). «Har kuni» maoshda oyning har kuni sanaladi.
  Bu kalendar davomatning o‘rnini bosmaydi: kechikish va kelmaganlik
  «Davomat» sahifasida. «Ish haqi» tabida faqat
  kompensatsiya rejasi (maosh/tarif) sozlanadi. KPI/sifat statistikasi
  alohida: Hisobotlar → Xodimlar bo‘yicha → xodim (/reports/workforce/:id);
  xodim o‘zinikini «Natijalarim → Statistika» da ko‘radi.
  «Xodimlar bo‘yicha» sahifasida «Ish turi bo‘yicha» bo‘limi bor: Yuvish,
  Qadoqlash, qo‘shimcha ishlar (masalan Dazmol) — har birida kim nechta
  buyum qilgani, m², kuniga o‘rtacha va qayta yuvish foizi. Bu bo‘lim
  lavozimga emas, qilingan ishga qaraydi: kichik tsexda bitta odam ham
  Yuvishda, ham Qadoqlashda chiqadi. Pul bu yerda yo‘q — ish haqi pastdagi
  «Lavozim bo‘yicha» bo‘limida. U yerda yuvuvchi va qadoqlovchi bitta
  «Tsex xodimi» tabida: har xodimning hamma ishi (yuvish ham, qadoqlash ham)
  bitta qatorda. «Moliya» hisobotidagi ish haqi tarkibida ham bitta «Tsex
  xodimi» bo‘lagi. Ish haqining o‘zi har ishning turiga qarab hisoblanadi.
ASOSIY MAOSH — KUNLIK STAVKA, ikki rejim (hamma lavozimda tanlanadi):
- Yuvuvchi / qadoqlovchi / joyida yuvuvchi / haydovchi — odatiy «Faqat
  ishlagan kuni»; «Har kuni» yoki «faqat ish» ham tanlanadi.
- Operator va menejer — odatiy «Har kuni» (buyurtma tushishi operatorga
  bog‘liq emas); «Faqat ishlagan kuni» ixtiyoriy (masalan, ishga loqayd
  menejer uchun) yoki «faqat ish».
- Kassir va rahbar — «Har kuni» yoki «Faqat ishlagan kuni»; «faqat ish» yo‘q
  (ularda ish tarifi yo‘q).
- Oyiga qancha chiqishi: stavka × kalendar kunlar (oynada «≈ oyiga X, 30
  kun» ko‘rsatiladi; fevralda kamroq, 31 kunlik oyda ko‘proq).
- «Har kuni» rejimida xodim kelmasa — rahbar «Jarima» yozadi (alohida
  davomat yo‘q; bu biznesda belgilangan dam olish kuni ham yo‘q).
- Eski oylik (oklad) rejalar «Har kuni» stavkaga aylantirilgan: oylik ÷ 30.
  O‘tgan oylar tarif tarixida eski oklad bilan qoladi — ishlab topilgan
  pul o‘zgarmaydi.
- «Ish bo‘yicha haq» o‘chirilsa FAQAT asosiy maosh (kunlik stavka).
- Yuvuvchi / qadoqlovchi / joyida: kunlik stavka ixtiyoriy + FAQAT birlik tarifi (har xizmat uchun so‘m/m², dona, kg); shaxsiy tarif mumkin.
  «Narx ulushi» (buyum narxidan foiz) modeli YO‘Q — olib tashlangan: chegirma xodim haqini kamaytirmasin.
  Eski foizlar tarifga aylantirilgan (xizmat narxi × foiz / 100); o‘tgan ish yozuvlari o‘z foizi bilan qoladi.
- Menejer: faqat kunlik stavka — u tsexda yuvmaydi va qadoqlamaydi (nazorat qiladi), ish haqi yo‘q
- Haydovchi: olib kelish/yetkazish foizi (yakunlangan buyurtma summasidan)
  va/yoki safar summasi (har safar uchun qat’iy so‘m, safar kuni)
- Operator: komissiya / dona haqi (+ min buyurtma)
- Kassir: faqat kunlik stavka — ish/buyurtma haqi yo‘q
- Korxona rahbari: ish haqi UMUMAN hisoblanmaydi — u biznes egasi, pulni «Rahbar hisobi» dagi «Pul olish» bilan oladi (xarajat emas, foydani kamaytirmaydi)
AVANS tushunchasi YO‘Q: to‘lov kunidan oldin berilgan pul — ishlab topilgan
pul, «Maosh» bo‘lib yoziladi; qoldiqdan ko‘p berilsa qoldiq minusga o‘tadi
va keyingi ish uni yopadi. Qaytariladigan xarajat bo‘lsa «Xarajatni qaytarish».
Asosiy maosh (oylik/kunlik) faqat xodimning ISH DAVRI ichidagi kunlar
uchun hisoblanadi: ishga kirgan kundan oxirgi ish kunigacha. Ishga
kirgan kun xodim qo'shilganda so'raladi va keyin xodim sahifasidagi
«Ish davri» kartasida tuzatiladi (tizimga kechroq kiritilgan xodim).
«Bloklash» faqat tizimga kirishni yopadi, oylikni TO'XTATMAYDI; xodim
ketgan bo'lsa «Ishdan bo'shatish» (oxirgi ish kuni + sabab) — oylik shu
kungacha hisoblanadi va xodim bloklanadi. Qaytib kelsa «Qayta ishga
olish» yangi davr ochadi, oradagi kunlar to'lanmaydi. Muhrlangan oy
kunlariga sana o'zgarmaydi — farq mukofot/jarima bilan tuzatiladi.
Ketganidan keyin yopilgan buyurtmaning ish haqi baribir unga yoziladi.
Qayta yuvish (rewash) jarimasi reja yoqilgan bo‘lsa ajratilishi mumkin.

Pul modeli MUHIM — qoldiq JONLI, yopish pulni harakatlantirmaydi:
1) Xodim ishlashi, mukofot va jarima «Xodim hisoblari»dagi qoldiqqa
   DARHOL tushadi: qoldiq = tasdiqlangan + to‘planmoqda + cho‘ntak
   chiqimi − berilgan. Oy yopilishini kutish SHART EMAS.
2) Pul berish — «Maosh berish» sahifasidan «Pul berish», yoki istalgan
   kuni xodim hisobidan «To‘lov berish» (xodim o‘zi so‘rab kelsa ham).
   Kassir O‘ZIGA yoki BOSHQA KASSIRGA maosh yoki mukofot yozsa, pul darhol chiqmaydi: so‘rov
   rahbarga boradi va «Maosh berish» sahifasining tepasida turadi. Rahbar
   «Tasdiqlash» ni bossa, pul o‘sha paytda kassirning kassasidan chiqadi;
   «Rad etish» ni bossa, hech narsa yozilmaydi. Buni o‘chirib bo‘lmaydi.
   Boshqa xodimga pul berishda tasdiq so‘ralmaydi.
   Kassada YO‘Q pulni berib bo‘lmaydi: chiqim, maosh yoki naqd mukofot
   kassadagi naqddan ko‘p bo‘lsa, tizim saqlamaydi. Pul boshqa joydan
   berilgan bo‘lsa o‘sha joy tanlanadi; kassada pul bor-u tizimda
   ko‘rinmasa, avval kirim yoki (rahbar) boshlang‘ich pul yoziladi.
3) «Ish haqi varaqalari» — tizim TO‘LOV DAVRI bo‘yicha O‘ZI muhrlaydi:
   haftalik jadvalda har to‘lov kuni o‘tgan hafta uchun bitta varaqa
   (kassir chop etib imzolatadi), oylik jadvalda — oyma-oy. Ish haqi
   xarajatga yoziladi; hafta ikki oyga tushsa xarajat kunlarga qarab ikki
   oyga bo‘linadi (moliya hisobotidagi oylik foyda to‘g‘ri chiqsin). QO‘LDA YOPISH YO‘Q — uni hech kim
   bosmaydi. Rahbarga «varaqa tayyor» xabari keladi. Varaqa O‘ZGARMAS
   arxiv (chop etiladi), uni BEKOR QILIB BO‘LMAYDI: pul allaqachon
   berilgan bo‘ladi. Xato bo‘lsa (masalan tarif noto‘g‘ri edi) — xodim
   hisobiga mukofot yoki jarima yoziladi, izohida sababi bilan.
Asosiy maosh (oklad/kunlik) xodimning ISH DAVRI ichida hisoblanadi:
tizimga qo‘shilgan kundan nofaol qilingan kunga qadar. Oy o‘rtasida
kelgan yoki ketgan xodim o‘sha oyning faqat o‘z kunlari uchun oladi.
Ish bo‘yicha haq bunga bo‘ysunmaydi: buyurtma xodim ketganidan keyin
yopilsa ham ishni O‘SHA xodim qilgan, ya’ni haqi hisobiga tushadi.
Stavka va tarif FAQAT xodim hisobidagi «Tarif → Sozlash» oynasidan
o‘zgaradi (xodim kartasidagi boshqa maydonlardan emas): faqat o‘sha yerda
tarif tarixi yoziladi, nazorat jurnaliga tushadi va to‘lanmagan ish haqi
saqlanadi. Tarif qaysi kundan amal qilishi ham o‘sha yerda so‘raladi —
undan oldingi kunlar eski tarifda qoladi. Maosh TURI o‘zgartirilsa
(kunlik ↔ oylik) o‘sha kungacha ishlangan kunlar eski tur bo‘yicha
hisoblanaveradi. Xodim ish tariflari yo‘q rolga (masalan kassirga)
o‘tkazilsa, to‘lanmagan ish haqi hisobiga alohida qator bo‘lib yoziladi.
ISH TARIFI (so‘m/m², dona, foiz) o‘zgarganda ham QACHONDAN amal qilishi
so‘raladi: «Hozirdan», «Ertadan» (odatiy) yoki tanlangan sana. Uch joyda
bir xil: Sozlamalar → Ish haqi (korxona tariflari va foizlari),
«Xizmatlar» sahifasidagi xizmat tahriri va xodimning «Shartni
o‘zgartirish» oynasi. Tarif ish TUGAGAN paytda yoziladi: «Ertadan»
tanlansa bugun tugagan ish eski narxda qoladi, ertangi ish yangisida.
Kuchga kirmagan o‘zgarish sahifa tepasida «Kuchga kirishi kutilayotgan
tarif o‘zgarishlari» ro‘yxatida turadi va u yerdan bekor qilinadi
(formada hali ESKI qiymat ko‘rinadi — bu normal). Tarifni PASAYTIRISH
«Hozirdan» qilinmaydi (xodim bugun eski tarifni bilib ishlagan) —
faqat bugun kiritilgan xatoni tuzatish uchun ruxsat; o‘tgan kunlar uchun
farq mukofot bilan beriladi. Tarifi HAQIQATAN o‘zgargan har bir xodimga
bildirishnoma boradi («Ish tarifingiz o‘zgardi: Gilam yuvish 1 500 →
1 700. Amal qiladi: …»): shaxsiy tarifi bor xodimga korxona tarifi
o‘zgarsa xabar bormaydi, chunki uning puli o‘zgarmagan. Bekor qilinsa
ham xabar boradi. Oylik/kunlik maosh o‘zgarsa ham xodim xabar oladi.
Xodim o‘z tarif o‘zgarishlarini «Hisobim → Tarif» tabidagi tarif kartasida
ko‘radi (kelgusi o‘zgarish alohida banner bo‘lib turadi).
RAG'BAT QOIDALARI («Rag'batlar» sahifasi — /incentives, Moliya bo'limi → «Ish haqi» guruhida; yaratish va o'zgartirish faqat rahbar, kassir ko'radi):
tarifdan ALOHIDA mukofot. Qoida yaratishda to'rt narsa tanlanadi (keyin
o'zgarmaydi — boshqasi kerak bo'lsa yangi qoida):
- NIMA sanaladi (kimga — shundan): «Yuvish» — tsexda yuvilgan m², yuvgan har
  bir tsex xodimiga (asosiy ishi qadoqlash bo‘lsa ham); «Qadoqlash» —
  qadoqlangan m², qadoqlagan har bir tsex xodimiga; joyida yuvuvchilar — mijoz manzilida
  yuvilgan m²; haydovchilar — SAFARLAR soni (har olib kelish va har
  yetkazish bittadan; ekranda «safar» deyiladi, «buyurtma» emas).
- KIMNIKI: «Jamoa rejasi» — hamma birga chegaraga yetsa, «har bir
  xodim kamida» shartini bajargan har kim oladi; «Shaxsiy reja» — har kim o'z natijasi bilan,
  boshqalarga bog'liq emas (Yandex Eda / Uber shaxsiy rejalari kabi).
- DAVR: kunlik, haftalik (dushanba — yakshanba) yoki oylik (kalendar oyi).
  Davr bir butun: haftalik qoida dushanbadan, oylik — 1-sanadan boshlanadi
  (boshqa sana tanlansa o'sha davr boshiga suriladi).
- NIMA beriladi: «Har m² uchun qo'shimcha» (har birlik uchun +so'm) yoki
  «Qat'iy summa» — rejaga yetsa bir martalik summa; bir necha pog'ona
  bo'lsa FAQAT eng yuqori yetilgani beriladi (qo'shilmaydi). Jamoa
  rejasida qat'iy summa — umumiy pul, «har bir xodim kamida» shartini bajarganlar o'rtasida
  hissasiga qarab bo'linadi.
Bitta natija uchun (nima × kimniki × davr) bitta faol qoida bo'ladi —
bir ish ikki marta pullanmasin; qo'shimcha daraja kerak bo'lsa o'sha
qoidaga pog'ona qo'shiladi. Misol (jamoa, kunlik, har m²): tsex bir kunda
400 m² ga yetsa, har yuvuvchi o'z m² i uchun +200 so'm oladi; 600 m² → +400.
Quyidagi tafsilotlar jamoa rejasi va «har birlik uchun» haqida:
- Hajmga o'sha kuni ish haqi to'lanadigan yuvishlar kiradi, ulush bilan
  (ish haqi bilan bir qoida): qayta yuvishga tushgan gilamni yuvish ham
  o'sha kunning ishi sifatida sanaladi. Sifatsiz deb qaytarilgan yuvish
  sanalmaydi (unga ish haqi ham to'lanmaydi). Dona/kg xizmatlar sanalmaydi.
- «HAR BIR XODIM KAMIDA» (ilgari «Shaxsiy minimum» deyilardi) — qat'iy m² (qoidada sozlanadi, odatiy 30 m²), hamma
  pog'onaga bitta. Kuniga kamida shuncha yuvgan xodim jamoa yetgan eng
  yuqori pog'ona narxini oladi: jamoa 600 ga yetdi, xodim 70 m² yuvdi —
  70 × 400 = 28 000. Shundan kam yuvgan xodim rag'batga kirmaydi — oddiy ish haqini oladi;
  o'sha kuni ishlamagan xodimga hech narsa yozilmaydi. 0 qo'yilsa yuvgan
  har kim oladi (ekranda «Cheklov yo'q»). Bu chegara kun davomida o'zgarmaydi. Asosiy maoshda
  ishlaydigan (ish haqi o'chirilgan) yuvuvchi ham oladi.
- Hisoblash usuli (qoidada sozlanadi), pog'onalar 400 → +200, 600 → +400,
  jamoa 500 m²:
  • «Butun kun bitta narxda» (odatiy): jamoa yetgan pog'ona narxi hamma
    m² ga — xodim o'zi hisoblay oladi (150 m² × 200 = 30 000);
  • «Pog'ona-pog'ona»: har oraliq o'z narxida — 0–400 × 200 + 400–500 ×
    400 = 120 000, ya'ni 240 so'm/m²;
  • «Faqat rejadan oshgan qismi»: 400–500 × 200 = 20 000.
  Birinchi chegaraga yetilmasa hech bir usulda pul yo'q. Usulni
  almashtirish pasaytirish sanaladi — bugundan emas.
- Kartada xodim bugungi pulini («Bugun sizga +40 000 so'm»), keyingi
  maqsadni pul bilan («600 m² ga yetsa ≈ +80 000») va pog'onalar
  bosqichlarini ko'radi.
- Kun tugagach (00:05 dan keyin) BIR MARTA hisoblanadi va o'zgarmaydi.
  Rag'bat o'sha kunga MUKOFOT bo'lib darhol hisobga tushadi (hisob
  tarixida o'sha kun qatorida «Rag'bat»). Buyurtma yopilishini kutmaydi —
  u buyurtma ishi emas, jamoaning kunlik natijasi.
- Qoidani o'zgartirish, to'xtatish yoki qayta yoqish — «Bugundan / Ertadan
  / Sanadan». Kun bir butun hisoblanadi. Kamaytirish yoki to'xtatish
  bugundan qilinmaydi (faqat bugungi xatoni tuzatish). To'xtatilgan kunlar
  hisoblanmaydi, qayta yoqilganda o'tgan kunlarga qaytmaydi. Kuchga
  kirmagan o'zgarishni bekor qilish mumkin. Hisoblangan qoida
  o'chirilmaydi — arxivlanadi. Haftalik va oylik qoidada hafta/oy
  bo'linmaydi: shart o'zgarishi, to'xtatish va qayta yoqish keyingi davr
  boshidan kuchga kiradi; arxivlangan qoida joriy davri oxirigacha
  ishlaydi va to'liq to'lanadi (shu vaqtgacha arxivlashni bekor qilish
  mumkin). Arxivdan chiqarishda qachondan qayta ishlashi tanlanadi —
  arxivda turgan davrlar hisoblanmaydi.
- Kunlik natijalarda kim oldi va kim olmadi ko'rinadi. Rahbar bir
  xodimning yoki butun kunning rag'batini SABAB bilan bekor qila oladi
  (yoki xodim hisobidagi «Rag'bat» qatorida «Bekor qilish»): yozuv
  o'chmaydi, o'z kunida qoladi va summa qoldiqdan BEKOR QILINGAN kunda
  ayiriladi. «O'chirish» yo'q — rag'batni tizim yozgan.
- Xodim joriy davr progressini bosh sahifasida (yuvuvchi va qadoqlovchi
  navbat tepasida ham) ko'radi; rahbar bosh sahifaning pastida «Rag'bat»
  blokida har qoidani bitta qatorda ko'radi: jamoa jami yoki nechta xodim
  yetgani va shu qoida bo'yicha taxminiy summa; «Barchasi»
  «Rag'batlar» sahifasini ochadi. Jamoa rejasida: «Tsex bugun: 320 / 400 m²» va «Siz: 25 m² — rag'bat uchun
  kamida 30 m²» (bu chegara qoidada qat'iy, kun davomida o'zgarmaydi). Jamoa chegaraga
  yetganda, kun natijasi chiqqanda va qoida o'zgarganda bildirishnoma
  keladi; shaxsiy rejaga yetganda xodimning o'ziga ham xabar keladi.
Pul QACHON beriladi — HAMMAGA BITTA korxona jadvali (Sozlamalar → Ish haqi
→ To‘lov jadvali → «Pul qachon beriladi»): har kuni / har hafta (odatiy)
/ oyda bir marta. Asosiy maosh (kunlik stavka) ham, ish haqi ham shu kuni
beriladi; xodimga alohida jadval yo‘q. Haftalik jadvalda hafta DOIM
dushanba–yakshanba (to‘lov kunidan qat’i nazar); to‘lov kuni o‘zidan
oldingi tugagan haftani to‘laydi: dushanba to‘lansa — kechagi yakshanbagacha,
shanba to‘lansa — o‘tgan dushanba–yakshanba (joriy haftaning ishi keyingi
shanbaga o‘tadi). Rag‘bat va hisobotlar ham shu haftada.
Jadvaldan oldin berish mumkin — bu avans emas, ishlab topilgan pul.
Bu hech narsani qayta hisoblamaydi — faqat «Maosh berish» ro‘yxatini
tuzadi; ro‘yxat eslatma, cheklov emas. Ro‘yxatga ikki sababdan tushiladi:
bugun biror qismning to‘lov kuni, YOKI to‘lov kuni o‘tib ketgan-u pul
berilmagan («kechikkan», tepada turadi, qaysi kun o‘tkazib yuborilgani
yozilgan). Kunlik qismda kechikish bo‘lmaydi — u yerda har kun to‘lov kuni.
Qatordagi summa — BUGUN beriladigani: davr oxiridan keyin ishlangani
(masalan bugungi ish) keyingi to‘lov kunida. Sabab oddiy gap bilan:
«19–25 sentabr maoshi», «19–25 sentabr ish haqi», «5–25 sentabr ish haqi
· 3 hafta» (kechikkan). Tepada: bugun to‘lov kunimi va qaysi kunlar uchun.
Jarimalar BITTA yo‘l bilan: yuzaga kelgan paytda xodim hisobiga
yoziladi va qoldiqdan ayiriladi. Ish haqini yopish jarima USHLAMAYDI —
u faqat ishlab topilganni hisoblaydi. Qayta yuvish jarimasi gilam
qaytarilgan payt yoziladi. Ikki usul: «Har biriga» (har qaytishga jarima)
va «Limit + jarima» (odatiy): xodimning OXIRGI N ta ishida K tagacha qaytish
bepul, undan keyingisiga jarima — odatiy 100 ta ishda 2 ta, N va K ni korxona
sozlaydi. Limit OYGA emas, ISH HAJMIGA bog‘liq: ko‘p ishlagan xodim ko‘p
ishlagani uchun jazolanmaydi. Ish = ish yozuvi (yuvish, qadoqlash, joyida
yuvish; jamoa bo‘lib yuvilgan gilam har ishtirokchida bitta ish), dona
bo‘yicha. Qaror qaytish paytida qilinadi va keyin o‘zgarmaydi. «Bir
martalik» usuli endi yo‘q.
Qoida o‘zgarishi KEYINGI OYNING 1-sanasidan kuchga kiradi (oy davomida
bitta qoida); jarimani o‘chirish yoki o‘chiqdan yoqish — darhol. Joriy qoida
bo‘yicha hali birorta gilam qaytmagan bo‘lsa (masalan, yangi korxona sozlayotganda)
o‘zgarish ham darhol kuchga kiradi. Xodim foydasiga o‘zgarish (summa kamaydi, limit oshdi) ham
darhol; og‘irroq o‘zgarish — keyingi oydan. Qayta yuvishda xodimga «hisobingizdan
qancha ushlandi» xabari boradi (jarima, qaytarilgan ish haqi, oxirgi N ta
ishida nechanchi qaytish, limit); qoida o‘zgarsa tsex xodimlariga oldindan xabar ketadi. Xodim
o‘z holatini «Natijalarim → Qayta yuvish» bo‘limida ko‘radi (limit, qoida, oxirgi
qaytishlar); bosh sahifadagi «Mening natijam» kartasida bir qatorli xulosa, «Hisobim»da
shu oy qancha ushlangani. Rag‘bat rejalari ham «Natijalarim → Rag‘bat» da,
bosh sahifada — eng yaqin maqsad bir qatorda. Kutilayotgan
o‘zgarish «Qayta yuvish → Qoida» bo‘limida ko‘rinadi va bekor qilinadi, kechish radi va to‘lov farqi ham
darhol. Barchasi xodimning «Hisobim» hisob tarixida («Jarima» filtri).
Hamma xodim bo‘yicha qayta yuvish ushlanmalari bitta joyda — «Qayta yuvish»
sahifasi (/rewash): har qaytgan gilam uchun ikki ayirma bor — qat’iy jarima
(sozlanadi) va o‘sha ish uchun to‘langan haqning qaytishi.
Mukofot/jarimani OLIB TASHLASH (faqat rahbar, xodim hisobida qator
menyusi «⋯»):
- «O‘chirish» — faqat qo‘lda yozilgan va oyi hali muhrlanmagan yozuv
  («xato yozdim»).
- «Bekor qilish» — oy muhrlangan bo‘lsa yoki jarimani TIZIM yozgan
  bo‘lsa (qayta yuvish, kechish radi, to‘lov farqi, topilmagan buyum ishi).
  Sabab majburiy. Yozuv o‘chmaydi: o‘z kunida «bekor qilingan» bo‘lib
  qoladi, pul esa BUGUN qaytadi — o‘tgan oy ko‘chirmasi va varaqa
  o‘zgarmaydi. Naqd berilgan mukofot bekor qilinsa to‘lov qoladi, ya’ni
  xodim o‘sha pulni qaytarishi kerak bo‘ladi.
Kassa kuni qulfi faqat naqd berilgan mukofotga taalluqli.
Xodim hisobi — «Hisob tarixi» (to‘lov jadvali haftalik bo‘lsa — TO‘LOV DAVRI bo‘yicha, masalan «19–25 sentabr»: hafta doim dushanba–yakshanba, to‘lov kuni o‘tgan haftani to‘laydi; aks holda oy bo‘yicha; bank ko‘chirmasi kabi): tepada bitta
raqam («Bu xodimga beriladi» / «Sizga beriladi») va uning ostida «Maosh
sharti» — xodim qanday maosh olishi (kunlik stavka: har kuni yoki ishlagan kuni / faqat ish, ish
tariflari yoki foizlari) va pul qachon berilishi (ritm + keyingi kun).
Rahbar u yerdan «Shartni o‘zgartirish» ni ochadi. Undan keyin ostida oy bo‘yicha
kunma-kun qatorlar va har kun oxiridagi qoldiq. Qatorlar faqat besh xil:
«Ish» (o‘sha kuni yopilgan buyurtmalar: m², dona, buyurtma, olib
kelish/yetkazish + kunlik stavka; «Har kuni» rejimida har kalendar kun),
«Mukofot», «Jarima», «Xarajat qaytariladi» (xodim o‘z pulidan to‘lagan)
va «Berildi» (qo‘lga berilgan pul). Eski oylarda «Oylik maosh» (oklad)
qatori tarix sifatida ko‘rinadi. Avans yo‘q: ko‘p berilsa qoldiq minusga
o‘tadi va keyingi ish uni yopadi.
Naqd berilgan mukofot bitta qator. «Ish haqi» qatori — o'sha kuni YOPILGAN
buyurtmalar: har biri raqami, xodim nima qilgani va summasi bilan
(«№ 3 · Yuvish: Ko‘rpacha yuvish 2 dona · Qadoqlash: Gilam yuvish 12 m² —
46 000»). Qatorni bossangiz o‘sha yerda jadval ochiladi (oyna emas): har buyum
bo‘yicha formula («6 m² × 2 500 so‘m», jamoada «× 50% ulush», haydovchida
«280 000 × 5%», operatorda «270 000 × 1% + 5 000»). Sana: tsex ishida — ish tugagan kun; haydovchi/operatorda — buyurtma yopilgan kun. Oylik maosh
esa oy boshida alohida blok: «17–21 sentabr · 5 kun × 83 333 · har kuni
qo‘shiladi» — u ishga bog‘liq emas. Haydovchi va operatorda joriy oyda
alohida «Yakunlanishi kutilmoqda» kartasi bor: buyurtma hali yopilmagan —
taxminiy summa bilan. U QOLDIQQA KIRMAYDI: foiz buyurtma yopilgan kuni aniq
summa bilan tushadi. Tsex xodimida bu karta yo‘q — ishi darrov yoziladi. Oy almashtirgich (‹ Sentabr 2026 ›) va
turlar bo‘yicha filtr bor; oy boshi + qatorlar = oy oxiri, joriy oyda oy
oxiri = hozirgi qoldiq. Tahrir/o‘chirish qatorning o‘zida.
Shaxsiy: «Hisobim» (/my-account) — xuddi shu ko‘chirma faqat o‘qish rejimida (jarimalar shu ko‘chirmada, «Jarima» filtri), «Tarif» tabi bilan.
`.trim(),
  },
  {
    id: 'services-users',
    title: 'Xizmatlar va xodimlar',
    pathPrefixes: ['/services', '/users'],
    keywords: [
      'xizmat',
      'xizmatlar',
      'service',
      'katalog',
      'narx',
      'birlik',
      'm²',
      'kvadrat',
      'kg',
      'dona',
      'fulfillmentScope',
      'sexda',
      'tsexda',
      'joyida',
      'xodim',
      'xodimlar',
      'user',
      'ishchi',
      'rol',
      'login',
      'parol',
    ],
    content: `
Bildirishnoma yetkazish: hodisa yozilganda ish NAVBATGA tushadi va yetkazilmasa
avtomatik qayta uriniladi (bir necha marta, oraliq kattalashib boradi). Ya'ni
xabar «yo'qolib qolmaydi». Baribir yetkazilmagan qator super adminning
«Hodisa navbati» (/platform/outbox) sahifasida sababi bilan ko'rinadi va u
yerdan qayta urinishga qo'yiladi.

Operator qo'ng'iroqchasi ikki yorliq: «Menga tegishli» (o'z ishi va o'zi ochgan
buyurtmadagi muammo) va «Umumiy» (haydovchi yetmayapti, buyurtmalar muddati va
boshqa kuzatuv xabarlari). Qo'ng'iroqchadagi son faqat «Menga tegishli» ni
sanaydi; «Umumiy» oynacha chiqarmaydi, takror holat bitta qatorda yangilanadi.
Boshqa rollarda avvalgidek «Hammasi» va «O'qilmagan».
Operatorga o'z ishi haqida boradigan xabarlar: mijozga javob kechikdi (ovoz bilan;
rahbar va menejerga alohida), murojaati boshqa xodimga o'tdi yoki navbatga
qaytarildi, mijoz jim qolib murojaat o'zi yopildi, o'zi ochgan buyurtma past baho
oldi, AI yangi mijoz bilan gaplashyapti (jim), ertalab «Bugun sizda N ta ish bor».

Xizmatlar (/services): nom, birlik (m² / dona / kg), narx, faol/nofaol,
bajarish doirasi (fulfillmentScope).
- Sahifa KATEGORIYA bo'yicha: kategoriya (Ko'rpa) → uning turlari (1 kishilik,
  2 kishilik qalin), har turning o'z narxi va ishchi haqi. Mijoz ham shunday
  ko'radi. «Kategoriya qo'shish» — yangi kategoriya birinchi narxi bilan,
  kartadagi «Tur qo'shish» — shu kategoriyaga yana bir tur.
- O'LCHAM VA TUR: buyum ikki xil farqlansa (adyol: 1 kishilik, 2 kishilik,
  bolalar uchun; yupqa yoki qalin) kartadagi «Narxlar» oynasida o'lchamlari va
  turlari bir martadan yoziladi, har juftlikka narx qo'yiladi. Narxi bo'sh
  juftlik yo'q hisoblanadi va mijozga chiqmaydi. Tezkor va joyida narxi (bo'sh
  qolsa asosiy narx) va ishchi haqi ham shu oynada:
  hammasiga bir xil yoki har biriga alohida; bor turning haqi o'zgarsa qachondan
  amal qilishi so'raladi va xodimga xabar boradi. Mijoz Kabinetda avval o'lchamini, keyin turini tanlaydi.
- Kategoriya tahriri (nomi, rasmi, qo'shimcha xizmatlari) hamma turiga birdan
  qo'llanadi. Hisobotdagi xizmat nomini tizim tuzadi: «Ko'rpa yuvish (qalin)».
- QO'SHIMCHA XIZMAT (faqat tsexda): «Yig'ib olish», «Solib berish» — haydovchi
  mijoz uyida bajaradi, narxi har birlikka qo'shiladi. Mijoz ilovada yoki
  haydovchi buyumni kiritayotganda belgilaydi (operator buyurtma sahifasida
  tuzata oladi); kelishilgan narx ustiga qo'shiladi.
- fulfillmentScope: workshop — faqat tsexda; on_site — faqat joyida;
  both — ikkalasida ham (default). Buyurtmada faqat mos xizmatlar tanlanadi.
- Tsexda va joyida narx HAR XIL bo'lishi mumkin: «Tsexda va joyida» doirasidagi
  xizmatda ikkita narx kiritiladi — «Tsexda narx» va «Joyida narx» (joyida
  yuvishga yo'l va vaqt qo'shiladi). «Joyida narx» bo'sh qoldirilsa tsex narxi
  ishlatiladi. Buyurtma o'z turining narxini oladi: joyida yuvish buyurtmasi —
  joyida narxini, tsex buyurtmasi — tsex narxini. Faqat tsexda yoki faqat joyida
  xizmatda bitta narx bo'ladi.
- TEZKOR NARX (faqat tsexda): xizmatga «Tezkor narx» kiritiladi (faqat joyida
  doirasida maydon yo'q — joyida yuvishda standart/tezkor tur yo'q). Bo'sh —
  tezkor ham standart narxda. Tezkor buyurtmada katalog narxi shu: buyurtma
  ochilganda va buyum yozilganda tezkor narx qo'yiladi, «Kelishilgan narx»
  qatorida ham tezkor narx ko'rinadi va xohlagancha o'zgartiriladi (kelishuv
  ustun). Buyurtma turi keyin standart ↔ tezkor o'zgartirilsa, katalog
  narxida turgan buyumlar yangi tur narxiga o'tadi; qo'lda yoki kelishuvda
  yozilgan narx tegilmaydi. Mijoz botidagi sotuvchi AI ham standart va
  tezkor narxni yonma-yon aytadi.
  Qayerda ko'rinadi: xizmatlar ro'yxatida standart narx ostida («Tezkor
  narxi kiritilmagan» — tezkor ham standart narxda). «Narxlar» oynasida va
  shablondan qo'shishda «Bo'shlarini to'ldirish» tugmasi bo'sh kataklarni
  standartdan necha foiz qimmat deyilsa shunday to'ldiradi: bir martalik
  yordam, doimiy foiz sozlamasi yo'q. Yangi buyurtmaning «Narxlar» qismida
  belgilangan buyumning standart va tezkor narxi yonma-yon turadi.
- Buyurtma bandlari shu katalogdan tanlanadi.
- kg va m² da narx = o‘lchov × birlik narxi; dona da narx = soni × narx.
- KATALOG NARXINI O‘ZGARTIRISH ESKI BUYURTMALARGA TA’SIR QILMAYDI: birlik
  narxi buyurtma qabulida buyumga yozib qo‘yiladi (muzlatiladi). m² va kg da
  o‘lchov keyin (yuvishda) aniqlanadi, lekin birlik narxi qabuldagicha qoladi.
  Yangi narx faqat shundan keyin ochilgan buyurtmalarga qo‘llanadi.
Xodimlar (/users): jadvaldan xodim sahifasiga (/users/:id) o‘tiladi. Yuvuvchi va qadoqlovchi ro‘yxatda, profilda va formada bitta lavozim — «Tsex xodimi»; formada «Asosiy ishi» (Yuvish yoki Qadoqlash) tanlanadi: bo‘limlarda ishlari belgilanmagan xodim shu ishni hamma bo‘limda qiladi. Asosiy ish o‘zgarsa, bo‘limlardagi ishlari qaytadan belgilanadi. Bo‘limlar va qo‘shimcha ishlar «Tsex sozlamalari»da beriladi. Ish tarixida va hisobotda yuvish va qadoqlash alohida ko‘rinadi.
- Yaratishda faqat ism, telefon, parol va rol — oylik/ichki raqam keyin
  xodim sahifasidan tayinlanadi.
- Ichki raqam (telefoniya) faqat IP telefoniya yoqilganda ko‘rinadi.
- Parol tiklash (OTP) va Telegram bog‘lash alohida.
- Rol xodimning menyusi va huquqlarini belgilaydi.
`.trim(),
  },
  {
    id: 'reports-audit',
    title: 'Hisobotlar va audit',
    pathPrefixes: ['/reports', '/audit'],
    keywords: [
      'hisobot',
      'hisobotlar',
      'report',
      'kpi',
      'analitika',
      'tahlil',
      'statistika',
      'audit',
      'jurnal',
      'log',
      'kim qildi',
      'tarix',
    ],
    content: `
Hisobotlar (asosan admin) — /reports/*:
- overview, orders (buyurtma), services (xizmat), workforce (xodim), customers (mijoz), finance (moliya)
- Filtrlar: sana oralig‘i, tsex/joyida rejim.
- Bu yerda ma’lumot o‘zgarmaydi — faqat tahlil/o‘qish.
Audit (admin) — /audit/*:
- security, finance, users, orders, settings, customers
- Kim, qachon, nima qilganini qidirish uchun (o‘zgarishlar jurnali).
`.trim(),
  },
  {
    id: 'on-site',
    title: 'Joyida yuvish (on_site)',
    pathPrefixes: ['/tasks', '/orders'],
    keywords: [
      'joyida',
      'joyida yuvish',
      'on_site',
      'onsite',
      'uyida',
      'manzilda',
      'chiqib',
      'ustaxonasiz',
    ],
    content: `
fulfillmentMode = on_site:
- Yuvish mijoz manzilida bajariladi; asosiy ijrochi on_site_washer.
- Qisqa oqim: ochiq vazifani olish → yo‘lda → «Yetib keldik» → joyida buyum qo‘shish (nuqson ixtiyoriy) → «Yakunlash» (pul olindi yoki olinmadi; Click cheki ixtiyoriy).
- Buyumlar yo‘lda yozilmaydi — avval yetib kelinadi, keyin gilam/mebel ko‘rib kiritiladi. Ish jarayonida ham yangi buyum qo‘shiladi.
- Jamoa default tashrif darajasida; kerak bo‘lsa bitta buyumda boshqa yuvuvchi.
- Buyurtma sahifasidagi stepper va vaqt chizig‘i ham shu 4 qadam — tsexdagi 10 qadam (qadoqlash, yetkazish) chiqmaydi.
- Xato bosilgan amal: egallashni bekor, «yo‘lda»ni bekor, «yetib keldik»ni bekor (buyum yozilmaguncha). Yakunlash orqaga qaytmaydi.
- Tsex yuvish/qadoqlash pipeline odatda ishlatilmaydi.
- Yig‘ilgan naqd keyin kassaga topshiriladi (/cash-handover).
Express + on_site: tezroq olinishi kerak bo‘lgan ochiq vazifa.
`.trim(),
  },
  {
    id: 'cancel-rewash',
    title: 'Bekor qilish va qayta yuvish',
    pathPrefixes: ['/orders', '/tasks'],
    keywords: [
      'bekor',
      'bekor qilish',
      'cancel',
      'rewash',
      'qayta yuvish',
      'qayta',
      'qaytarish',
      'dog',
      'dog‘',
      'hid',
      'rang',
      'sifatsiz',
      'shikoyat',
    ],
    content: `
Bekor qilish (cancel): operator/admin; sabab kategoriyasi + majburiy izoh talab qilinadi.
Qayta yuvish (rewash): yuvish sifati sababi (dog‘, chang/qum, hid, shampun qoldig‘i, rang yuqqan yoki boshqa — izoh bilan). Noto‘g‘ri o‘lcham, qadoq muammosi va shikast qayta yuvish sababi EMAS: o‘lcham buyurtmada tuzatiladi, qadoq qayta qadoqlanadi, shikast rahbarga bildiriladi bilan buyumni jarayonga qaytarish.
- Har urinish work log ga yoziladi. Qayta yuvishga tushganda OLDINGI yuvish/qadoqlash yozuvi RETURNED bo‘ladi — yuvuvchi/qadoqlovchi uchun haq va KPI hisoblanMAYDI (haydovchi mijozdan qaytarganda ham darrov, tsex qabulini kutmaydi). Yangi tsikl yakunlanganda yangi COUNTED yozuv ochiladi.
Haydovchi yetkazishda mijoz qabul qilmasa «Tsexga qaytarish»: qayta yuvish, ombor yoki qayta reja.
Sifat shikoyati follow-up (quality call) orqali ham kelib chiqishi mumkin.
`.trim(),
  },
  {
    id: 'settings-ai',
    title: 'Sozlamalar va AI yordamchi',
    pathPrefixes: ['/settings', '/platform'],
    keywords: [
      'sozlama',
      'sozlamalar',
      'settings',
      'profil',
      'parol',
      'telegram',
      'bot',
      'gemini',
      'yordamchi',
      'assistant',
      'ai',
      'sun’iy intellekt',
      'yuz',
      'yuz orqali kirish',
      'kamera',
      'face',
      'qurilma',
      'qurilmalar',
      'chiqarish',
      'sessiya',
      'ikkita telefon',
      'mening bildirishnomalarim',
      'bildirishnoma ko‘p',
      'xabar ko‘p kelyapti',
      'bildirishnomani o‘chirish',
    ],
    content: `
Shaxsiy sozlamalar — profil, parol o'zgartirish, qurilmalar, shaxsiy Telegram bog'lash, Bildirishnomalarim — HAMMA rolda o'ng tepadagi ism (avatar) menyusidan ochiladi (/settings?tab=profile va h.k.); xodimning chap menyusida «Sozlamalar» bandi yo'q. Til va mavzu tepadagi panelda.
«Qurilmalar» (?tab=devices; mobil ilovada Sozlamalar → Qurilmalar) — hisobingizga qaysi qurilmalardan kirilgani: telefon nomi yoki brauzer, oxirgi faollik va IP. Tanimagan qurilmani «Chiqarish» bilan chiqaring yoki «Boshqa qurilmalardan chiqish» ni bosing — shu qurilmada qolasiz. Chiqarilgan qurilma darhol login sahifasiga qaytadi. PAROL O'ZGARTIRILSA boshqa hamma qurilma o'zi chiqadi (parolni o'zgartirgan qurilma qoladi); parol SMS orqali tiklansa yoki rahbar xodimga yangi parol bersa — hamma qurilma chiqadi. Hisob bloklansa yoki xodim ishdan bo'shatilsa ham qurilmalari yopiladi. Bitta akkauntga bir vaqtda bir nechta qurilmadan kirish taqiqlanmagan (rahbar kompyuter va telefonni birga ishlatadi). Rahbar xodimning qurilmalarini Xodimlar → xodim sahifasidagi «Faol qurilmalar» kartasida ko'radi va chiqara oladi — telefon yo'qolsa yoki xodim ketsa. Bitta login bilan bir nechta odam ishlayotgani ham shu yerdan bilinadi.
«Bildirishnomalarim» (ism menyusida, ?tab=my-notifications; mobil ilovada Sozlamalar → Bildirishnomalarim; sahifa sarlavhasi «Mening bildirishnomalarim») — rahbar, menejer, operator va kassir BOSHQA xodimlarning ishi haqidagi xabarlardan qaysilari o'ziga kelishini tanlaydi. Uch guruh: «Muammolar» (buyum tsexga kelmadi yoki yo'qoldi, mijoz qabul qilmadi, qayta yuvishga qaytdi, tezkor buyurtma kutib qoldi, tayyor bo'lish muddati o'tdi), «Tsex oqimi» (tsexga buyum keldi, yuvildi, qadoqlandi, omborga qo'yildi) va «Oddiy jarayon» (haydovchi buyurtmani oldi, yetkazdi, tsexdan berildi, to'lov qabul qilindi, buyurtma yopildi, muddat eslatmalari). Har guruhda uch tanlov: «O'chiq», «Faqat ilovada» (qo'ng'iroqchada ko'rinadi, telefon jiringlamaydi) yoki «Telefonga ham» (telefonga bildirishnoma va Telegram ham). Odatiy holat rolga bog'liq: rahbarga faqat «Muammolar», menejerga «Muammolar» va «Tsex oqimi», operator va kassirga hammasi yoniq. Bu sozlama O'CHIRMAYDIGAN xabarlar: o'z vazifangiz (sizga tayinlangan ish, tsexga qabul, omborga qo'yish) va sizning qaroringiz kerak bo'lgan xabarlar (kechish so'rovi, chiqim tasdig'i, sizga topshirilgan pul, kassa kamomadi/ortiqchasi, mijoz shikoyati, xavfsizlik, obuna) — ular doim keladi. Rahbarga xabar juda ko'p kelayotgan bo'lsa shu yerdan kamaytiriladi; butun korxona uchun mavzuni o'chirish esa «Bildirishnomalar» tabida (u HAMMA xodimga ta'sir qiladi, bajaruvchiga ham).
Korxona sozlamalari (faqat rahbar, «Sozlamalar» menyusi) besh guruhda: «Korxona» — Korxona, Xodimlarga xabarlar (?tab=notifications), Obuna (?tab=subscription; faqat obuna — SMS puli «SMS» bo'limida, /sms); «Ish qoidalari» — besh alohida sahifa: Kim nima qiladi (?tab=rules-who), Buyurtma va muddatlar (?tab=rules-orders), Murojaatlar (?tab=rules-leads: murojaatlarni kim oladi, mijozga javob muddati, mijozlar uchun ish vaqti, javobda xodim ismi, necha marta qo'ng'iroq qilinadi, jim qolgan mijozga eslatma va necha kun kutilishi, voz kechish sabablari — tayyorini o'chirish yoki o'zinikini qo'shish, «Boshqa» doim turadi), Nazorat (?tab=rules-control), Logistika (?tab=rules-logistics) — tsexdagi joylar «Tsex sozlamalari → Joylar»da (/workshop/lines?tab=places); «Xodimlar» — Davomat, Ish haqi tariflari; «Xavfsizlik» — Yuz orqali kirish, Xodimlar yuzlari, Jurnal muddati (?tab=retention); «Ulanishlar» — Mijoz boti, Instagram, Telefoniya, Onlayn to‘lov (Click yoki Rahmat), AI yordamchi (?tab=company-ai). Tepadagi qidiruv sozlamani nomidan topadi.
«AI yordamchi» (korxona) — qaysi API kaliti ishlatilishi: odatiy Cleanet kaliti yoki korxonaning o‘z Gemini, Claude yoki DeepInfra kaliti. Tanlov alohida — Cleanet ga qaytsa ham kiritilgan kalit o‘chmaydi; o‘z kalitida oylik $ chegarasi ham, Cleanet’ning bir kishiga kunlik maksimumi ham qo‘llanmaydi (pul korxona hisobidan) — savollarni rahbar lavozim chegaralari bilan o‘zi cheklaydi. Kalitni saqlashdan oldin «Kalitni sinab ko‘rish» bilan tekshirish mumkin. O‘z kaliti ishlamay qolsa (noto‘g‘ri kalit, limit tugagan, model topilmadi) xodim «rahbaringizga ayting» degan xabarni ko‘radi, rahbarga esa sababi bilan bildirishnoma keladi. Shu tabda (faqat rahbar) «AI sarfi — shu oy»: kim qancha savol berdi va oylik AI hisobining necha foizi ishlatildi; va «Kimga kuniga nechta savol»: har lavozimga kunlik chegara (standart: menejer 30, operator va kassir 15, haydovchi, tsex xodimi va joyida yuvuvchi 5; 0 — shu lavozimga AI yopiq). Tsex xodimi bitta qator; eski sozlamada asosiy ishi yuvish va qadoqlash bo‘lganlarga har xil saqlangan bo‘lsa, ikki qator «Tsex xodimi (asosiy ishi: …)» turadi, bir xil qilinsa birlashadi. Rahbar bu chegaralarga bo‘ysunmaydi, faqat Cleanet’ning bir kishiga kunlik maksimumiga (o‘z kalitida — hech qanday chegaraga). Oylik AI hisobi 80% ga yetsa rahbarga xabar keladi; tugasa xodimlar oy oxirigacha AI’dan foydalana olmaydi, rahbar foydalanaveradi — hisobni oshirish Cleanet orqali. Haftalik xulosa ham AI orqali yoziladi: savol hisoblanmaydi, lekin oylik hisobga kiradi. Xodim o‘z chegarasini chatda ko‘radi: oxiriga yaqinlashganda yozish maydoni ustida «Bugun yana N ta savol qoldi», tugaganda — sababi (lavozim chegarasi — rahbardan so‘raladi; tarif chegarasi — ertaga; oylik hisob — keyingi oy) va yuborish o‘chadi. «To‘xtatish» bosilgan javob savol hisoblanmaydi. Ovozli suhbat: Cleanet korxonaga yoqqan bo‘lsa, chatdagi yozish maydonida «Suhbat» tugmasi turadi — bosib, yozmasdan gaplashiladi: AI eshitadi, qaraydi va ovozda javob beradi, gapini bo‘lsa to‘xtaydi; to‘liq javob, grafik va tasdiq kartasi ekranda chiqadi, amal baribir ekrandagi tugma bilan tasdiqlanadi. Chat yopilsa suhbat uzilmaydi — pastda kichik panel turadi. Har kishiga kunlik daqiqa bor (Cleanet belgilaydi), 3 daqiqa jim turilsa suhbat o‘zi tugaydi. Suhbat paytida ovoz Google xizmatiga yuboriladi. Berilgan savollar kunlik savol chegarasiga kiradi. Tugma ko‘rinmasa — korxonada yoqilmagan, Cleanet bilan bog‘laniladi. Yonidagi mikrofon boshqa narsa: u gapni matnga aylantiradi. AI yordamchini korxonada Cleanet (platforma) o‘chirishi mumkin — unda chat va ovoz ishlamaydi, AI tugmasi ko‘rinmaydi; «Tahlil» sahifasi va ertalabki xabar ishlayveradi.
«Ish qoidalari» — tsexga qabul kim qiladi, omborga kim qo'yadi, buyurtmani kim shoshilinchga ola oladi (har rol uchun barcha xodimlar yoki faqat tanlanganlar), jismoniy joy maydonlari rejimi, muddat va eslatma sozlamalari (standart/tezkor buyurtma necha kunda tayyor bo'ladi va tayyor bo'lish soati, tayyor bo'lish muddati necha kun oldin eslatiladi, quritish necha soat, eslatma qancha oldin, tezkor/shoshilinch buyurtma qancha kutadi), sifat baholash qo'ng'irog'i yoqilganmi, kechish (write-off) limiti va chegarasi.
«Qo'shimcha ishlar hisobi» (Sozlamalar → Buyurtma va muddatlar) — yig'ib olish, solib berish, dazmol kabi mijoz so'raydigan ishlar narxi qanday hisoblanadi. «Yuvish narxining ichida» (standart): ish narxi m² yoki kg narxiga qo'shiladi, mijoz bitta narx ko'radi, foizli chegirma va xodim foizi umumiy summadan. «Alohida qator»: chek, bot va Kabinetda har ish o'z qatorida turadi, narxini donasiga ham qo'yish mumkin; foizli chegirma va foizli aksiya standart holda faqat yuvish summasidan («Foizli chegirma ishlarga ham tegsin» yoqilsa — hammasidan), haydovchi va operator foizi ham faqat yuvishdan («Xodim foizi ishlardan ham hisoblansin» yoqilsa — hammasidan; ishni bajargan o'z haqini baribir oladi). So'mdagi chegirma va bonus doim umumiy summadan. Buyurtma ochilgan paytdagi hisobda qoladi — sozlama o'zgarsa ochiq buyurtmalar summasi o'zgarmaydi. «Ichida» ga qaytishdan oldin donasiga narxlangan ishlarni «Xizmatlar» da m² yoki kg narxiga o'tkazish kerak.
«Qadoqlash javoni» — javon joylari bir marta ta'riflanadi. Ikki ko'rinish tanlanadi: MATRITSA (masalan 3 qator × 4 joy = 12 joy, kodlari A1…C4 — standart) yoki CHIZIQLI (bitta qator, kodlari A, B, C …). Sxema yoqilgan bo'lsa qadoqlovchi javon raqamini yozmaydi, tayyor joylardan birini tanlaydi va har joyda hozir nechta buyum turgani ko'rinadi. Bitta joyga bir nechta buyum qo'yish mumkin — joy band bo'lib qolmaydi. Buyurtmaning buyumlari qaysi joylarda turgani ko'rsatib turiladi (buyurtma bir nechta javonga tarqalgan bo'lishi mumkin), keyingi buyumga esa OXIRGI qo'yilgan joy TAKLIF qilinadi — lekin majburiy emas: javon to'lgan bo'lsa boshqa joy tanlanadi. «Ombor joylari» ham shunday chiziqli sxema, lekin unda «tezkor uchun» belgisi YO'Q: omborda buyum ish tugagach mijoz kelguncha yotadi, u yerda tezlik tushunchasi qolmagan. Sxema o'chirilgan bo'lsa javon avvalgidek erkin matn. O'lchamni kichraytirish yoki ko'rinishni almashtirish eski joydagi buyumlarni o'chirmaydi — ular «sxemadan tashqarida» bo'lib ko'rinadi.
«Qabul joyi» va «Quritish joylari» — tsexga qabul joyi va quritish javoni joylari ham xuddi shunday ta'riflanadi, lekin ular HAR DOIM chiziqli (A, B, C …): ko'rinish tanlovi yo'q. Joylarni «tezkor uchun» deb belgilash mumkin — tezkor yoki shoshilinch buyurtmaga aynan shu joylar (ulardan eng bo'shi) taklif qilinadi. Bu TAQIQ EMAS: xodim boshqa joyni ham tanlay oladi, oddiy buyurtmani tezkor joyga qo'yish ham mumkin.
Quritish vaqti har buyum turida («Xizmatlar» → buyum turi oynasi → «Quritish»): odatda necha soat-daqiqada quriydi. Bu TAQIQ EMAS: yuvilgan ho'l buyum keyingi ishning (dazmol yoki qadoqlash) «Qurimoqda» ro'yxatida turadi, kartasida qancha vaqt o'tgani ko'rinadi; vaqt to'lganda u navbatga o'zi tushadi va shu ishni qiladigan xodimga «qurigan bo'lishi mumkin» eslatmasi boradi. Vaqt to'lmasdan ish boshlansa faqat «qurigani aniqmi?» deb so'raladi. Vaqt bo'sh bo'lsa eslatma yo'q.
«Jurnallar va tarix muddati» — nazorat jurnali va buyurtma tarixi qancha saqlanadi (kun). Bu ish jarayoniga emas, ma'lumot saqlashga tegishli — alohida tabda.
«Yuz orqali kirish» (?tab=face-login, faqat rahbar) — yoqilsa xodim telefon va paroldan keyin kamerada yuzini ham ko'rsatadi: avval to'g'ri qaraydi, keyin ekranda aytilgan tomonga boshini buradi. Maqsad — parolni bilib olgan begona odam kira olmasin. Xodimning yuzi alohida joyda kiritiladi: «Sozlamalar → Xodimlar yuzlari» (?tab=faces, faqat rahbar) — «Yuzni kiritish», faqat xodim roziligi bilan. Yuz BIR MARTA kiritiladi va ikki mustaqil funksiyada ishlatiladi: yuz orqali kirishda ham, davomatda ham (biri o'chiq bo'lsa ham ikkinchisi ishlaydi). Davomat sozlamalaridagi «Xodimlar jadvali»da ham «Yuz» ustunidan shu amallar ochiladi: «Yuzni kiritish» yoki «Kiritilgan» → rasmni ko'rish / almashtirish / o'chirish. Kiritilgan rasmni faqat rahbar ko'ra oladi (ko'z belgisi) — kimning yuzi kiritilganini tekshirish uchun; rasm ochiq havola bilan berilmaydi. Yuzi kiritilmagan xodim sozlama yoqilganda KIRA OLMAYDI — rahbariga murojaat qiladi. Rahbar o'z yuzini kiritmaguncha sozlamani yoqa olmaydi. Yoqilganda hamma ochiq sessiyalar yopiladi (rahbarniki ham) va hamma qaytadan kiradi. Yuz tasdiqlanmasa 3 urinish beriladi, keyin telefon va parol qaytadan kiritiladi; parol to'g'ri bo'lib yuz mos kelmasa rahbarga va akkaunt egasiga «Yuz tasdiqlanmadi» xabari boradi — bu parol o'g'irlangan bo'lishi mumkinligining belgisi, parolni almashtirish kerak. Bunday urinishning ikki kadri (to'g'ri qaragan va boshini burgan) saqlanadi. Bir akkauntga qisqa vaqtdagi urinishlar bitta HODISA bo'ladi va rahbarga xabar hodisaga bitta, faqat yuz tekshiruvi o'tmay tugaganda boradi — xodim keyingi urinishda o'zi kirsa xabar ketmaydi. Keyin xodim yuz bilan kirsa va kadrdagi odam o'sha bo'lsa, hodisa o'zi yopiladi va kadrlar o'chiriladi. Qolganini rahbar «Sozlamalar → Yuz orqali kirish → Yuz tasdiqlanmagan urinishlar» da («Qaror kutmoqda» bo'limi) kiritilgan yuz bilan yonma-yon ko'rib, «Xodimning o'zi» (kadrlar darhol o'chadi) yoki «Begona odam» deb belgilaydi; begona bo'lsa xodimni hamma qurilmalardan chiqarish va yangi parol berish taklif qilinadi, kadrlar dalil sifatida 90 kun saqlanadi. Tizim hodisaga «Yuqori xavf» belgisini qo'yishi mumkin — sababi bilan (yuz kiritilganiga umuman o'xshamaydi; xodimning rasmi ekrandan ko'rsatilgan; shu IP'dan boshqa akkauntlarga ham urinilgan); bu hukm emas, qarorni baribir rahbar beradi. Kadrlarni faqat rahbar ko'radi. Qorong'i yoki yuz topilmagan kabi sifat xatolari va muvaffaqiyatli kirish kadrlari saqlanmaydi. Yuzni kiritish va sozlamani yoqish faqat kompyuterda (web); mobil ilovada faqat kirish — ikki surat olinadi.
Super admin platforma: platforma Telegram bot + Gemini API kaliti/modeli + AI so'rovlar jurnali.
AI yordamchi: tizim qanday ishlashini tushuntiradi, jonli raqamlarni aytadi va amallarni TASDIQ kartasi bilan bajaradi: yangi buyurtma ochish («Sardorga buyurtma och: 2 ta gilam», «901234567 gilamlarini yuvdirmoqchi ekan» — erkin gap ham bo‘ladi; mijoz bazada bo‘lmasa yangi mijoz qo‘shiladi. Yordamchi yetishmaganini o‘zi so‘raydi: kim, ismi, keyin bitta savolda nima yuvilishi, manzil va olib ketish vaqti. Bilinmagani buyurtmani to‘xtatmaydi — «bilmayman» deyilsa ham ochiladi va kartada «Aytilmagan» deb turadi; gilam o‘lchami so‘ralmaydi, qabulda o‘lchanadi. Karta chiqqach tuzatish shunchaki yoziladi: «vaqti ertaga 15:00», «manzili Chilonzor 5»; to‘xtatish — «bekor qil»), buyurtmani bekor qilish («№ 12 ni bekor qil, mijoz voz kechdi» — sabab shart; to‘lov qabul qilingan buyurtma AI orqali bekor qilinmaydi), buyurtmani shoshilinch qilish yoki shoshilinchlikni olib tashlash, buyurtma izohiga qo‘shish, mijozlarga qo‘ng‘iroq rejalashtirish, haydovchi biriktirish, xodimga ichki xabar, o‘ziga eslatma («30 daqiqadan keyin», «ertaga soat 9:00 da»), buyurtma kuzatuvi («№ 15 30 daqiqa tursa xabar ber», «holati o‘zgarsa xabar ber»), ko‘rsatkich kuzatuvi («bugungi tushum 1 mln dan kam bo‘lsa ayt»). Amal faqat «Bajarish» bosilgandan keyin bajariladi; eslatma va kuzatuv xabari o‘sha vaqtda qo‘ng‘iroqchaga (va telefon/Telegram sozlangan bo‘lsa — u yerga) keladi. Qo‘yilgan eslatma va kuzatuvlar AI oynasida, suhbatlar yonidagi «Eslatmalar» ro‘yxatida turadi (chatda ham so‘rash mumkin: «Qanday eslatmalarim bor?»); o‘chirish — «eslatmani bekor qil», «№ 15 kuzatuvini to‘xtat», «kuzatuvlarni o‘chir» (tasdiq kartasi bilan). Eslatma matni, vaqti va takrori o‘sha ro‘yxatda o‘zgartiriladi, chatda «eslatmani 1 soatga sur» desa ham bo‘ladi. Pul amallari — faqat rahbar «Sozlamalar → AI yordamchi» da yoqqan bo‘lsa: chiqim yozish («85 000 benzinga ketdi»), yopilgan buyurtmalar qarzini qabul qilish («Kamola qarzidan 200 ming berdi» — faqat kassir), to‘lov havolasini yuborish («№ 12 ga havola yubor»). Buyurtmani yopish, ochiq buyurtma to‘lovini qabul qilish, chegirma, maosh, pul qaytarish va kun yopish AI orqali QILINMAYDI.
Jonli ma'lumot (rolga qarab): o‘zidan qaror kutayotgan ishlar («mendan nima tasdiq kutyapti»), tayyor buyurtmalar va kimga qo‘ng‘iroq qilish kerakligi, tsexda hozir kim nima qilyapti, mijoz bonusi, yozilgan jarimalar (rahbar va kassir), xizmat narxlari (haydovchi va tsex xodimiga ham), operatorning o‘z murojaatlari natijasi, reklama SMS natijasi, e‘lonni nechta mijoz ko‘rgani (rahbar), bosh sahifa KPI, moliya jamlanmasi, biznes/hisobot statistikasi, o‘z ish statistikasi, vazifalar soni — savol raqam/statistika bo‘lsa ERP dan o‘qiydi.
`.trim(),
  },
  {
    id: 'customer-bot',
    title: 'Mijoz Telegram boti',
    pathPrefixes: ['/settings', '/order-requests'],
    keywords: [
      'mijoz boti',
      'botdan so‘rovlar',
      'telegram bot',
      'botdan so‘rov',
      'botdan buyurtma',
      'buyurtma berish',
      'baho',
      'yulduz',
      'past baho',
      'ish vaqti',
      'narxlar',
      'click',
      'ruscha',
      'til',
    ],
    content: `
Mijoz boti — mijoz Telegram'da korxona bilan ishlaydigan joy. Bu FAQAT korxonaning o'z boti (Sozlamalar → Mijoz boti); Cleanet platforma boti faqat xodimlar uchun, mijoz u yerda ishlamaydi. Bot ulanmagan korxona mijozlari botdan buyurtma bera olmaydi va ularga Telegram xabari bormaydi. Bitta odam bir necha korxonaning mijozi bo'lishi mumkin — har korxona botida alohida ulanadi. Xodim ham o'z korxonasining botida oddiy mijoz bo'lib ko'rinadi. Chat gaplashish uchun, Kabinet (mini ilova) ish qilish uchun: botda pastki katta tugmalar yo'q, yozish maydoni yonida «Kabinet» tugmasi turadi. /start da qisqa salom va ikki tugma chiqadi: «Buyurtma berish» va «Narxlar», ikkalasi Kabinetni ochadi. Buyurtma berish, buyurtmalar holati, qarz va to'lov, bonus, manzillar va til Kabinetda. Mijozga boradigan buyurtma xabari ostida «Buyurtmani ko'rish», qarz xabari ostida «Hisobimni ko'rish» tugmasi bor. Mijoz narx so'rasa bot hamma buyumni turlari va aniq narxi bilan ro'yxat qilib yozadi (ro'yxatni tizim katalogdan tuzadi, AI emas), ostida «Narxlar va hisoblash» tugmasi. /aloqa — telefon, manzil, ish vaqti va xarita. Raqamini ulamagan odam ham narxlarni ko'radi va botga yoza oladi.
«Buyurtma berish» — mijoz so'rov yuboradi (qayerda yuvish, xizmatlar, lokatsiya yoki manzil, qulay vaqt, izoh). Manzilni matn bilan yozsa bot xaritadan 1–3 ta nuqta taklif qiladi — tanlangach so'rovda koordinata ham bo'ladi; topilmasa yoki «Faqat matn» tanlansa operator keyin aniqlaydi. Bu BUYURTMA EMAS, so'rov: u alohida «Murojaatlar» (/order-requests) sahifasiga tushadi (menyuda «Buyurtmalar» ostida, yangi so'rovlar soni bilan) va operatorlarga xabar boradi. Qo'ng'iroqlar navbatiga aralashmaydi. Har so'rovda mijoz (botdan yangi yozilgan bo'lsa «Yangi mijoz» belgisi), yuvish turi, xizmatlar, qulay vaqt, manzil (xaritada ochish) va izoh alohida ko'rinadi. Kartada so'rov bitta jumla bilan («Gilamni olib ketib, tsexda yuvishni so'radi») va yorliqli qatorlar: xizmat, qachon, manzil, mijoz izohi; mijoz yangi yoki doimiy (buyurtmalar soni, qarzi). Ishlash tartibi: «Qo'ng'iroq qilish» bosiladi — boshqa operatorlar kartada «X hozir qo'ng'iroq qilyapti» ni ko'radi (to'siq emas); gaplashib bo'lgach «Qo'ng'iroq natijasi» tanlanadi: «Kelishildi» — buyurtma formasi so'rov ma'lumoti bilan (mijoz, yuvish turi, izoh) ochiladi, saqlanishi bilan so'rov o'zi yopiladi va mijozga botda «#N buyurtma ochildi» boradi; «Javob bermadi» — urinish yoziladi, mijozga botda «qo'ng'iroq qildik» boradi, 3-urinishdan keyin so'rov «Bog'lanib bo'lmadi» bo'lib yopiladi; «Keyinroq qo'ng'iroq qilish» — vaqt belgilanadi, o'sha vaqtda belgilagan operatorga eslatma keladi; «Mijoz voz kechdi» — sabab tanlanadi (narx, vaqt, kerak emas, boshqa joyga berdi, hududdan tashqarida, boshqa), mijozga xushmuomala javob boradi; «Soxta yoki xato so'rov» — so'rov yopiladi, o'sha Telegram akkaunt 30 kun botdan buyurtma bera olmaydi, bot shu so'rov bilan yaratgan va buyurtmasi yo'q mijoz bazadan o'chiriladi, mijozga hech narsa yozilmaydi (rahbar «Ko'rib chiqilgan» bo'limida «To'siqni olib tashlash» bilan to'siqni olib tashlay oladi). Mijoz ham o'z so'rovini Kabinetdagi «Buyurtmalar» da ko'radi va bekor qila oladi. Bazada yo'q mijoz so'rov yuborsa u avtomatik mijoz bo'lib yoziladi (manba — Telegram) va botga bog'lanadi; buning uchun u o'z raqamini «Kontaktni ulashish» tugmasi bilan beradi (yozib yuborilgan raqam qabul qilinmaydi). Bitta mijozdan bir vaqtda faqat bitta ochiq so'rov turadi.
Baho — buyurtma yopilgach mijozga ketadigan xabar ostida 1–5 yulduz. Baho buyurtma tarixida ko'rinadi. 3 va undan past bahoda bot sababini so'raydi va rahbar hamda menejerga «Mijoz past baho qo'ydi» xabari keladi (izoh bilan). Bir buyurtmaga baho bir marta qo'yiladi.
To'lov — korxonada onlayn Click yoqilgan bo'lsa Kabinet bosh sahifasida summasi yakuniy (yuvilib qadoqlangan yoki yopilgan) buyurtmalar uchun «Click orqali to'lash» tugmalari chiqadi; to'lov tushgach hisob o'zi yangilanadi. Avansni bot orqali olib bo'lmaydi — uni xodim kelishadi.
Sozlash: «Sozlamalar → Mijoz boti» besh bo'limda, tepada bot holati bir qatorda. «Ulanish» — bot nomi va tokeni (@BotFather beradi), bot ishlamay qolsa «Qayta ulash», «Uzish» (yozilgan matnlar saqlanib qoladi, lekin keyin qayta ulansa mijozlar raqamini botda yana bir marta yuboradi). «Telegram bot» — bot tavsifi (mijoz «Start» dan oldin ko'radi) va salomlashuv xabari («Namunani ko'rish» bor), o'zbekcha va ruscha. «Kabinet» — logotip va asosiy rang, bosh sahifa yozuvi (shior, qisqa tavsif), «Biz haqimizda» (korxona haqida matn, ochilgan yil, mo'ljal) va «Ishlarimiz» rasmlari. «Buyurtma va vaqt» — botdan buyurtma qabul qilish va baho so'rash. Javobda xodim ismini yozish (yoqilgan bo'lsa Telegram va Instagram'da mijoz javob tepasida «Dilnoza Yusupova, operator:» deb ko'radi) va mijozlar uchun ish vaqti (kunlar va soatlar) — «Sozlamalar → Ish qoidalari → Murojaatlar» da. «AI sotuvchi» — yoqilsa mijoz botga oddiy matn yozganda (masalan «gilamim qachon tayyor?», «3x4 gilam qancha?») AI shu korxona ma'lumotidan javob beradi — narxlar, ish vaqti, manzil va FAQAT shu mijozning o'z buyurtmalari va qoldig'i. Standartda o'chiq. Telegram va Instagram'dagi ovozli xabarni (2 daqiqagacha) ham eshitadi: mijozga nima eshitganini ko'rsatadi va javob beradi; yozishmada bunday xabar 🎤 belgisi bilan turadi. Eshitib bo'lmasa xabar operatorga o'tadi. Brauzerdagi Kabinet chatida mikrofon bor: aytilgani yozish maydoniga matn bo'lib tushadi, mijoz tekshirib o'zi yuboradi. Rasm va videoni ko'ra olmaydi — ular operatorga boradi. AI chegirma, aniq tayyor bo'lish sanasi va boshqa va'da bermaydi — bunday savolda «Aloqa» ni taklif qiladi. Narx: katalogdagi birlik narxini aytadi, mijoz o'lcham aytsa taxminiy summani tizim o'zi hisoblaydi va «yakuniy summa o'lchangandan keyin» deb yozadi. AI hech narsa yozmaydi (buyurtma ochmaydi, to'lov qilmaydi) — javob ostidagi tugmalar Kabinetdagi buyurtma, narxlar, buyurtmalar va hisob sahifalarini ochadi, «Aloqa» esa shu chatda javob beradi. Raqamini ulagan mijoz suhbatda buyurtma bermoqchi bo'lsa («ertaga gilamlarimni olib keting») AI mijoz aytgan xizmat, kun va manzil bilan so'rov kartasini tayyorlaydi; so'rov faqat mijoz «Yuborish» ni bosgach «Murojaatlar» ga tushadi (oddiy «Buyurtma berish» bilan bir xil). Mijoz AI borligini salomdagi «Savolingizni shu yerga yozing» qatoridan biladi. «Mijoz boti → AI sotuvchi» dagi «AI suhbatlarni ko'rish» tugmasi AI suhbatlarini «Murojaatlar» da ochadi. Sarf korxonaning AI hisobiga yoziladi va «Sozlamalar → AI yordamchi» da «Mijoz boti» qatorida ko'rinadi; bir mijozga kuniga 100 ta (raqamini ulamagan odamga 15 ta) savol. AI javob bera olmasa bot odatdagi «Tushunmadim» javobini beradi. Ish vaqtidan tashqari so'rovga bot «operator ish vaqtida qo'ng'iroq qiladi» deb javob beradi. AI o'rganadi, lekin faqat rahbar tasdiqlagani bilan: har kuni AI javob bera olmagan savollar va operatorning yozishmadagi javoblaridan savol-javob takliflari tayyorlanadi; rahbar ularni «Mijoz boti → AI sotuvchi → Yangi takliflar» da tahrirlab «Savol-javobga qo'shish» yoki «Kerak emas» bosadi (darhol tahlil — «Hozir tahlil qilish», soatiga bir marta). Qo'shilgani savol-javoblar ro'yxatiga tushadi va AI hamma mijozga shunday javob beradi; tasdiqlanmagan taklif AI'ga bormaydi. «Mijoz boti → Kabinet → Biz haqimizda» dagi «Ochilgan yil» (AI «necha yildan beri ishlaysiz?» ga shu yildan hisoblab aytadi; kiritilmasa tajriba raqamini aytmaydi) va «Mo'ljal» (manzil bilan birga aytiladi). Savol-javoblar ostida tayyor savollar bor (dog', hid, vosita, natija yoqmasa, kartaga to'lov va h.k.) — bosilsa savol qo'shiladi, javobni rahbar o'zi yozadi. AI yana biladi: Kabinet (mini ilova) bilan qanday qilinishini (buyurtma, holat, qarz to'lash, manzil, til, shikoyat), mijozning qarzi va to'lash muddatini, mijozlar bahosini (Kabinetdagi bilan bir xil). Shikoyatda uzr so'rab tafsilotni so'raydi va operatorga o'tkazadi — qayta yuvish, chegirma yoki pul qaytarishni o'zi va'da qilmaydi.
`.trim(),
  },
  {
    id: 'ai-live-data',
    title: "AI yordamchi — jonli ma'lumot",
    pathPrefixes: ['/', '/reports', '/finance', '/tasks', '/me'],
    keywords: [
      'bugun',
      'nechta',
      'qancha',
      'statistika',
      'hisobot',
      'qarz',
      'kirim',
      'daromad',
      'vazifalarim',
      'vazifa',
      'ochiq buyurtma',
      'kpi',
      'jonli',
      'hozir',
      'jami',
      'telefon',
      'mijoz kim',
    ],
    content: `
AI yordamchi savol turiga qarab ikki manbadan foydalanadi:
1) Qo‘llanma — tizim qanday ishlashi, qadamlar, ruxsatlar.
2) Jonli ma'lumot — korxonangizdagi hozirgi raqamlar (faqat siz ko‘ra oladigan ma'lumot).

Kim nima so‘rashi mumkin (misol):
- Admin/operator/kassir: «Bugun nechta buyurtma?», «Ochiq buyurtmalar qancha?», «Jami qarz qancha?»
- Admin/kassir: «Moliya jamlanmasi», «Kirim qancha?», «Qarzdorlar kimlar?», «Muddati o‘tgan qarzlar»
- Admin: «Oxirgi 30 kun daromad», «Buyurtmalar tahlili», «Bu hafta kirimlar»
- Barcha (ruxsatli rollar): «№ 452 buyurtma qayerda?», «452-raqamli buyurtma holati»
- Operator/kassir: «Aliyevning qarzi qancha?» (ism) yoki «90 123 45 67 mijoz kim?» (telefon, javobda maska)
- Admin/kassir: «Tasdiq kutayotgan chiqimlar», «Bu oy chiqimlar»
- Admin/operator: «Ochiq buyurtmalar qancha?», «Kechikkan yetkazishlar»
- Admin: «Mijozlar statistikasi», «Yangi mijozlar», «Baho va shikoyatlar»
- Haydovchi/yuvuvchi/qadoqlovchi: «Hozir qaysi ishlarim bor?», «Keyingi qayerga boraman?», «Qaysi mashinadaman?», «Yozgan chiqimim tasdiqlandimi?», «Nega ishim qaytdi?»
- Rahbardan boshqa hamma xodim O‘ZI haqida: «Maoshim qachon va qancha beriladi?», «Avans oldimmi?», «1 m² uchun qancha olaman?», «Bu oy necha marta kechikdim?» — boshqa xodimnikini AI aytmaydi
- Hamma xodim: «№ 452 ichida nechta gilam bor, o‘lchami qancha, qayerda turibdi?»
- Rahbar, menejer, operator: «Bugun nechta qo‘ng‘iroq bo‘ldi?», «Nechta haydovchimiz bor?», «Ertaga nechta olib kelish va yetkazish bor?»
- Rahbar va kassir: «Bugun kassa yopildimi?»; rahbar va menejer: «Qaysi reklama foyda beryapti?»
- Buyurtma kechikishi: «№ 452 nima uchun kechikmoqda?» — holat + tahlil izohi
- Rahbar: «SMS balansim qancha?», «Aksiya nechta buyurtma olib keldi?»; rahbar, menejer, operator: «Ochiq shikoyatlar bormi?», «Javobsiz qo‘ng‘iroqlar»

Nima BUYURISH mumkin (tasdiq kartasi chiqadi, huquqqa qarab):
- Eslatma: «25-dekabr soat 10 da soliq to‘lashni eslat», «ertaga ertalab …», «30 daqiqadan keyin …» (bir yilgacha)
- Takroriy eslatma: «har kuni soat 18 da kassani yopishni eslat», «har dushanba soat 9 da …», «har oyning 5-sida …», «har ish kuni …»
- Eslatmani surish: «eslatmani 1 soatga sur», «hisobot eslatmasini ertaga soat 10 ga sur»; kelgan eslatma xabarida «1 soatdan keyin yana eslat» tugmasi bor
- Hamkasbga eslatma (rahbar, menejer, operator, kassir): «Umidga ertaga soat 9 da eslat: hisobot topshirsin» — matnini faqat qo‘ygan odam o‘zgartiradi, o‘chirishni oluvchi ham qila oladi
- O‘zi keladigan hisobot: «har kuni soat 19 da bugungi tushumni yubor», «har dushanba qarzdorlarni yubor», «har kuni soat 8 da ishlarimni yubor» — matn emas, o‘sha paytdagi raqam keladi. Rolga qarab: kunlik natija (kechqurun so‘ralsa — bugungi, ertalab — kechagi, haftada bir — o‘tgan 7 kun, oyda bir — o‘tgan oy), bugungi va ertangi reja, kechikkan buyurtmalar, qarzdorlar, xodimlar qo‘lidagi pul, davomat, murojaatlar, qaror kutayotgan ishlar, tayyor buyurtmalar, mening ishlarim, mening hisobim
- Buyurtma bosqichga yetganda (hamma xodim): «№ 9 tayyor bo‘lganda ayt», «№ 9 yetkazilganda xabar ber»
- To‘lovni kutish (yuvuvchi va qadoqlovchidan boshqa hamma): «№ 9 to‘lansa ayt» — yopilgan, qarzi qolgan buyurtmada ham
- Buyurtma: «Kamolaga buyurtma och», «№ 9 ni shoshilinch qil», «№ 9 izohiga yoz: …», «№ 9 ga Bekzodni biriktir» (olib kelishga yoki tayyor bo‘lsa yetkazishga; joyida yuvishga — yuvuvchi), «№ 9 ni ertaga soat 15 ga ko‘chir», «№ 9 yetkazishini ertaga 14 dan 17 gacha qilib ko‘chir», «№ 9 muddatini 28-dekabrga sur», «№ 9 ni tezkor qil» yoki «№ 9 ni standart qil» (katalog narxidagi buyumlar yangi tur narxiga o‘tadi), «№ 9 ni bekor qil»
- Davomat (rahbar, ruxsati bor menejer; bugun yoki kecha): «Umid bugun kelmaydi, kasal» — sababi shart (kasal, javob olgan, sababsiz)
- Murojaatni boshqa xodimga berish (operator, menejer, rahbar): «Kamola murojaatini Jasurga ber»
- Kutayotgan chiqim yoki kechishga qaror (pul amallari yoqilgan bo‘lsa; faqat o‘zi hal qila oladigani): «Bekzodning benzin chiqimini tasdiqla», «№ 9 kechishini rad et: mijoz pul beraman degan» — bittalab, rad etishda sabab shart; kechish rad etilsa summa xodim hisobidan ushlanadi
- Qo‘ng‘iroq natijasi (operator, menejer, rahbar; ochiq murojaat bo‘yicha): «Kamola javob bermadi», «Kamola ertaga soat 11 da qayta qo‘ng‘iroq qil dedi», «Kamola voz kechdi, qimmat ekan»
- Shikoyat (rahbar, menejer): «№ 9 shikoyatini yop: qayta yuvib berdik» — yechimi aytilishi shart (qayta yuvish, chegirma, uzr yoki asossiz)
- Hamma xodimga birdan xabar (rahbar, menejer, operator): «hammaga ayt: ertaga soat 8 da yig‘ilish», «haydovchilarga yoz: …», «yuvuvchilarga ayt …». Kartada nechta odamga borishi ko‘rinadi. E’lonlar sahifasi xodimlar uchun EMAS — u mijozlarga.
- Shikoyatni qayd etish (rahbar, menejer, operator): «№ 4 bo‘yicha shikoyat qildi, dog‘i ketmabdi» — karta: buyurtma, sababi (kechikish, dog‘ yoki hid, shikastlangan, xizmat, narx, boshqa) va xodim yozgan gap. Tasdiqlansa shikoyat ochiladi, rahbar va menejerga xabar boradi. Yopish — faqat rahbar va menejer.
- Mijozga xabar (rahbar, menejer, operator, haydovchi, joyida yuvuvchi): «mijozga ayt, 10 daqiqada boraman», «№ 12 mijoziga yoz: tushdan keyin boramiz», «Kamolaga yoz: gilami tayyor». Xabar korxona boti orqali mijozning Telegramiga boradi, kim yozgani ko‘rinadi; matn xodimning o‘z so‘zi. Haydovchi va joyida yuvuvchi faqat o‘ziga tayinlangan ochiq buyurtma mijoziga yozadi. Mijoz botga ulanmagan bo‘lsa xabar ketmaydi, qo‘ng‘iroq qilish kerak. SMS yuborilmaydi.
- Muammoni idoraga aytish (rahbardan boshqa hamma xodim): «mashinam buzildi», «mijoz uyida yo‘q», «ertaga kela olmayman», «shampun tugadi» yoki «rahbarga ayt: …» — AI nima qilishni aytadi va ostida xabar kartasi chiqadi: kimga borishi ko‘rinadi, «Bajarish» bosilgach yuboriladi
- Haydovchi, yuvuvchi, qadoqlovchi ham chiqimini aytib yozdiradi («benzinga 150 ming ketdi»): bu doim O‘Z puli, rahbar tasdiqlagach qaytariladi (pul amallari yoqilgan bo‘lsa)
- Telefon: «Dilnozaning raqami», «№ 12 mijozining telefoni» — rahbar, menejer, operator va kassirga to‘liq raqam
- Xodimga xabar: «Umidga ayt: ertaga erta kelsin»; mijozga qo‘ng‘iroq rejasi: «Kamolaga ertaga soat 11 ga qo‘ng‘iroq qo‘y»
- Kuzatuv: «№ 9 30 daqiqa tursa xabar ber», «bugungi tushum 1 mln dan oshsa ayt»
- Pul (rahbar yoqqan bo‘lsa): «85 000 benzinga ketdi», «Kamola qarzidan 50 ming berdi»

Cheklovlar:
- AI hech narsani O‘ZI bajarmaydi: amalni tasdiq kartasi qilib taklif qiladi, xodim «Bajarish» ni bosgandagina bajariladi (xodimning huquqi yetsa).
- Super admin korxona kontekstisiz faqat qo‘llanma beradi.
- Raqamlar ERP hisobot API dan keladi; AI o‘zi raqam uydirmaydi.
- Telefon bo‘yicha qidiruv: faqat admin/kassir/operator; javobda to‘liq raqam chiqmaydi (…4567).
`.trim(),
  },
  {
    id: 'internal-rules',
    title: 'Ichki tartib-qoidalar (/rules)',
    pathPrefixes: ['/rules'],
    keywords: [
      'qoida',
      'qoidalar',
      'tartib',
      'intizom',
      'nizom',
      'vazifa',
      'vazifam',
      'majburiyat',
      'qollanma',
      'jarima',
      'ichki tartib',
      'nima qilishim kerak',
    ],
    content: `
«Tartib-qoidalar» (/rules) — korxonaning ichki tartib-qoidalari va xodim
vazifalari yozilgan sahifa. Menyuda hamma rolda bor (korxona uni
sozlamalardan o‘chirgan bo‘lsa — ko‘rinmaydi).

- Xodim sahifada FAQAT o‘ziga tegishlisini ko‘radi: hammaga atalgan umumiy
  bo‘limlar va o‘z roliga yo‘naltirilganlar. Boshqa rollarning qoidalari
  ko‘rsatilmaydi. Qoidalarni tahrirlash huquqi bor odamda (rahbar) ikki
  ko‘rinish bor: «Menga tegishli» va «Hammasi» (barcha rollar bo‘limlari —
  tahrir uchun).
- Har bir bo‘lim kimga ko‘rinishi rol bo‘yicha belgilanadi; tsex xodimi uchun —
  ishi bo‘yicha («Yuvadiganlar», «Qadoqlaydiganlar»): ham yuvib, ham
  qadoqlaydigan xodim ikkala bo‘limni ko‘radi. Tsexga qabul,
  ombor kabi sozlanadigan amallarga tegishli bo‘lim esa o‘sha amal
  ruxsat etilgan xodimga ko‘rinadi.
- Matn standart shablondan keladi va korxona uni o‘zi uchun to‘liq
  qayta yozishi, bo‘lim qo‘shishi yoki keraksizini olib tashlashi mumkin.
  Har bir bo‘limni istalgan paytda shablon matniga qaytarish mumkin.
- Tahrirlash huquqi sozlanadigan amal (default faqat rahbar, sozlamadan
  operatorga ham berish mumkin). Har bir o‘zgarish nazorat jurnaliga tushadi.
- Rahbar «Xodimlarga xabar berish» tugmasi bilan qoidalar yangilangani
  haqida bildirishnoma yuboradi (har saqlashda avtomatik yuborilmaydi).
- Sozlamalar: «Sozlamalar → Ish qoidalari → Ichki tartib-qoidalar»
  (bo‘limni butunlay o‘chirish yoki shablonga qaytarish).

MUHIM: qoidalar matni ish TARTIBINI belgilaydi, RUXSATNI emas. Kim qaysi
amalni bajara olishi tizim huquqlaridan keladi.
`.trim(),
  },
  {
    id: 'attendance',
    title: 'Davomat (/attendance)',
    pathPrefixes: ['/attendance', '/kiosk'],
    keywords: [
      'davomat',
      'ishga keldim',
      'keldim',
      'ketdim',
      'kechikdim',
      'kechikish',
      'kelmadi',
      'tabel',
      'oy bo‘yicha',
      'ish vaqti',
      'ish soati',
      'jadval',
      'smena',
      'lokatsiya',
      'planshet',
      'qurilma',
    ],
    content: `
«Davomat» (/attendance) — xodim ishga KELGANI va KETGANINI belgilaydi.
Modul korxona sozlamasida yoqiladi («Sozlamalar → Davomat», default
o‘chiq); o‘chiq bo‘lsa menyu bandi ham yo‘q.

- Belgilashning ikki usuli bor, korxona birini yoki ikkalasini yoqadi:
  1) O‘z telefonida: «Ishga keldim» → kamera (to‘g‘ri qarash, so‘ng
     boshni buyruq bo‘yicha burish) → joy. Yuz xodimning KIRITILGAN yuzi
     bilan solishtiriladi.
  2) Korxonadagi qurilmada (/kiosk — eshik oldidagi planshet): xodim
     hisobiga kirmaydi, kameraga qarab «Belgilash» ni bosadi, tizim uni
     taniydi va ekranda uning kiritilgan rasmi va ismi chiqadi. Joy
     so‘ralmaydi — qurilma tsexda turadi.
- Qurilmada kelish yoki ketish ekanini TIZIM o‘zi biladi (bugun kelgan-
  kelmaganiga qarab), odam tanlamaydi:
  - kelish — bir necha soniyada o‘zi yoziladi (adashsa «Bu men emas»);
  - ketish — HECH QACHON o‘zi yozilmaydi, faqat «Ishdan ketdim» bosilsa;
    ish tugashidan oldin bo‘lsa «erta ketish yoziladi» deb ogohlantiradi;
  - kelgan yoki ketganidan keyin qisqa vaqt ichida (sozlama «Qurilmalar →
    Takror belgilashdan himoya», odatda 30 daqiqa) yana qarasa hech narsa yozilmaydi —
    «allaqachon belgilangan» deydi. Shu vaqt ichida haqiqatan ketayotgan
    bo‘lsa o‘sha ekranda «Ishdan ketyapman» ni bosadi.
- «Ishga kelganingizni belgilang» kartasi ish boshlanishidan oldin chiqadi
  (odatda 1 soat oldin; rahbar «Sozlamalar → Davomat → Ish vaqti» da
  0–240 daqiqa qilib o‘zgartiradi) va ish tugaguncha turadi.
- Qurilma tanimasa ism ro‘yxatidan tanlash YO‘Q: kameraga to‘g‘ri qarab
  qayta urinadi; bir necha marta tanimasa yuzi kiritilmagan bo‘lishi
  mumkin — rahbarga aytadi, u vaqtni qo‘lda kiritadi.
- Qurilmani rahbar ULASH KODI bilan ulaydi: «Sozlamalar → Davomat →
  Qurilma qo‘shish» → nom → kod va QR; planshetda /kiosk ochilib kod
  kiritiladi. Planshetga rahbar paroli bilan kirish shart emas.
- Yuz kuniga IKKI marta so‘raladi: kelganda va ketganda. Har kirishda
  emas. Yuzi kiritilmagan xodim belgilay olmaydi — yuzni rahbar
  «Sozlamalar → Yuz orqali kirish» da kiritadi (kirish uchun ham,
  davomat uchun ham bitta yuz).
- Kechikish: ish boshlanishidan keyin ruxsat etilgan daqiqagacha
  «vaqtida». Undan o‘tsa kechikish ish BOSHIDAN sanaladi. Erta ketish
  ham shu qoida bilan: ruxsatdan ko‘p oldin ketsa ish oxirigacha qolgan
  vaqt «erta ketdi» bo‘lib yoziladi.
- Bayram kunlari («Sozlamalar → Davomat») hech kim «kelmadi» deb
  sanalmaydi, kelgan odam kechikkan hisoblanmaydi.
- Telefonda belgilaganda joy tsex doirasi bilan solishtiriladi. Odatda
  (qat’iy rejim) joy mos kelmasa davomat YOZILMAYDI va sababi aytiladi:
  joylashuv aniqlanmagan (GPSni yoqing, brauzerga ruxsat bering), joy aniq
  emas (ochiq joyga chiqing) yoki tsexdan uzoqda (necha metr uzoqligi
  yoziladi). Rahbar buni «Sozlamalar → Davomat → Tsex joyi» da yumshatishi
  mumkin: «Tsexdan tashqarida belgilash rad etilsin» o‘chirilsa yozuv
  saqlanadi, lekin «rahbar ko‘rib chiqadi» belgisi bilan — rahbar yoki
  menejer tasdiqlaydi yoki rad etadi; rad etilgan yozuv hisobga kirmaydi.
  Joy HAMMA lavozimda tekshiriladi (haydovchi va joyida yuvuvchida ham);
  rahbar ayrim lavozimlarni «Joyi tekshirilmaydigan lavozimlar» ga qo‘shsa
  — ularning joyi yoziladi, lekin tekshirilmaydi. Alohida XODIMGA ham
  belgilash mumkin (lavozim sozlamasidan ustun): «Sozlamalar → Davomat →
  Xodimlar jadvali» da qalam tugmasi → «Joy tekshiruvi» (lavozim bo‘yicha /
  tekshiriladi / tekshirilmaydi); jadvalning «Joy» ustunida har xodimda
  qaysi biri amal qilayotgani ko‘rinadi. Korxonadagi qurilmada
  joy so‘ralmaydi. Rahbar va menejer xodim QAYERDAN belgilaganini ko‘radi:
  «Oy bo‘yicha» da xodimni, keyin kunni bossangiz har vaqt yonida «tsex hududida»
  yoki «tsexdan … uzoqda» yoziladi, «Xarita» tugmasi esa nuqtani va tsex
  hududini xaritada ko‘rsatadi.
- Ketishni unutgan xodimning kuni YO‘QOLMAYDI: «ketish belgilanmagan»
  bo‘lib turadi, rahbar vaqtni sabab bilan qo‘lda kiritadi.
- Ishi yarim tundan o‘tgan odam ketganini o‘sha kechasi belgilasa, vaqt ish
  BOSHLANGAN kunga yoziladi. Tungi smenada ham shunday: yarim tundan keyin
  kelgan odam kecha boshlangan smenaga kechikkan bo‘ladi.
- Ish vaqti yoki ish kunlari o‘zgartirilsa, bu bugundan amal qiladi: o‘tgan
  kunlar o‘sha paytdagi jadval bilan qoladi. Davomat o‘chiq turgan kunlar
  sanalmaydi.
- Ishdan bo‘shagan xodimning ishlagan kunlari «Oy bo‘yicha»da qoladi.
- Kelmagan kunga rahbar sabab qo‘yadi: «Sababli» (kasal, ruxsat olgan,
  ta’tilda — «kelmadi» deb sanalmaydi) yoki «Sababsiz». Dam olish kuni
  «kelmagan» sanalmaydi.
- Ta’til, kasallik va javob olishni OLDINDAN yozish: xodim sahifasi →
  «Davomat» → «Ta’til va sababli kunlar» → «Ta’til qo‘shish» (rahbar va
  davomatni tuzatish huquqi bor menejer; o‘ziga hech kim yozmaydi). Sabab,
  birinchi va oxirgi kun, haq to‘lanadimi yoki yo‘qmi tanlanadi — haq har
  safar so‘raladi, umumiy sozlamasi yo‘q. Bu kunlar «kelmadi» emas, eslatma
  va xabar ketmaydi, «Bugun»da «Ta’tilda va sababli» guruhida turadi.
  Ish haqi: «har kuni» maoshda haq to‘lanmasa ta’tilning har kuni (yakshanba
  ham) yozilmaydi; «faqat ishlagan kuni» maoshda haq to‘lansa ta’tildagi ish
  kunlari yoziladi. Ta’til kuni kelgan bo‘lsa, o‘sha kun oddiy ish kuni.
  Erta qaytsa oxirgi kuni o‘zgartiriladi. Ish haqi yopilgan kunlarga
  tegib bo‘lmaydi. Xodim o‘z ta’tilini «Mening davomatim»da ko‘radi,
  o‘zi so‘rab yubora olmaydi.
- Rahbar va menejer: «Bugun» (kim keldi, kim kechikdi, kim yo‘q) va
  «Oy bo‘yicha» (har xodimga bitta qator; bosilsa oyi kalendar bo‘lib ochiladi).
  Qo‘lda tuzatishda sabab MAJBURIY, har vaqtning (kelish, ketish) o‘z
  sababi bor. O‘z davomatini o‘zi tuzatmaydi — menejernikini rahbar.
- Har o‘zgarish TARIXDA qoladi: kim, qachon, nimadan nimaga va nega.
  Xodim o‘z tarixini «Mening davomatim» da kunni bosib ko‘radi.
- Belgilash paytidagi surat saqlanadi (odatda 90 kun; muddatni rahbar
  «Sozlamalar → Jurnal muddati → Davomat suratlari» da 7–365 kun
  oralig'ida o'zgartiradi) — uni faqat rahbar va
  menejer ko‘radi, «haqiqatan kim belgiladi?» ni tekshirish uchun.
- Rahbarning o‘zidan davomat so‘ralmaydi. Alohida xodimni ham ozod qilish
  yoki unga shaxsiy jadval (smena) berish mumkin.
- Davomat ishni TO‘SMAYDI: belgilamagan xodim ham ishlay oladi. Kechikish
  uchun jarima avtomatik yozilmaydi — uni rahbar ish haqi oynasidan o‘zi
  qo‘yadi. Ish haqiga ta’siri FAQAT bitta sozlama bilan: «faqat ishlagan
  kuni» maoshli xodimga davomat bilan kelgan kun ham ish kuni sanalsin
  («Sozlamalar → Davomat», default o‘chiq). Tsex va maydon xodimida
  (yuvuvchi, qadoqlovchi, haydovchi, joyida usta) u kunni faqat QO‘SHADI.
  Operator, menejer va kassirda esa yoqilganda ish kuni FAQAT davomatdan:
  tizimda amal qilgani kun bermaydi (amal kelganini isbotlamaydi).
  Belgilamay ishlagan kun yo‘qolmaydi — rahbar «Davomat → Bugun» dagi
  «Belgilamasdan ishlagan» bo‘limidan kelgan vaqtini kiritadi. Davomatdan
  ozod xodimda va davomat o‘chiq korxonada avvalgidek tizimdagi amal.
- Belgilamasdan ish boshlasa (yuvish, qadoqlash, buyurtmani olish, joyida
  ish) — ilova o‘sha zahoti bir marta «Kelganingiz hali belgilanmagan» deb
  so‘raydi: «Ishga keldim» yoki «Keyinroq» (bir soat qayta so‘ramaydi). Ish
  to‘xtamaydi.
- «Davomat → Bugun» da «Belgilamasdan ishlagan» bo‘limi: tizimda o‘sha kuni
  ishlagan (buyurtma tarixida uning amali bor), lekin kelgani belgilanmagan
  xodimlar. Ular «kelmadi» deb sanalmaydi va rahbarga «kelmadi» xabari
  ketmaydi. Qatordagi «Kelgan vaqtini kiritish» bilan vaqt qo‘lda yoziladi
  (birinchi amal vaqti tez tanlov bo‘lib turadi).
- Korxona xohlasa «Kelmasdan ish boshlab bo‘lmaydi» ni yoqadi
  («Sozlamalar → Davomat → Ishni boshlash», default o‘chiq). Unda tanlangan
  lavozim (odatda tsex xodimi — sozlamada bitta «Tsex xodimi» tanlovi)
  kelganini belgilamaguncha
  yuvish, qadoqlash, buyurtmani olish yoki joyida ishni BOSHLAY OLMAYDI.
  To‘silmaydi: boshlangan ishni tugatish, buyurtma ochish, to‘lov, dam olish
  kuni, yuzi kiritilmagan xodim. Belgilay olmagan xodimga rahbar «Davomat»
  da kelgan vaqtini kiritadi — shundan keyin ish ochiladi. Mobil ilovada
  hozircha belgilash yo‘q: qurilmada yoki brauzerda belgilanadi.
`.trim(),
  },
  {
    id: 'loss-cases',
    title: 'Topilmagan buyumlar (/losses)',
    pathPrefixes: ['/losses'],
    keywords: [
      'yo‘qol',
      'yoqol',
      'topilmagan',
      'yo‘qotish',
      'yoqotish',
      'kelmadi',
      'yetib kelmadi',
      'tovon',
      'zarar',
      'zararga yozish',
      'topildi',
      'gilam yo‘qoldi',
      'buyum yo‘qoldi',
    ],
    content: `
«Topilmagan buyumlar» (/losses; ilgari «Yo‘qotishlar» deb atalardi) —
buyum oqimdan chiqib ketganda ochiladigan ISH. Buyum «yo‘qolgan», qabulda «tsexga kelmadi» yoki tsexdan berishda
«topilmadi» deb belgilanishi bilan ish avtomatik ochiladi — qo‘lda
yaratilmaydi.

- Ish holati IKKITA: «Ochiq» → «Yopilgan». Ish alohida xodimga
  BIRIKTIRILMAYDI — qaror shu huquq berilgan har kimda, yopgan odamning
  ismi esa xulosa yonida qoladi.
- Uch xil ochilish: qabulda «kelmadi» (INTAKE_CONFIRM), tsexdan
  berish/omborda «topilmadi» (WAREHOUSE_DISPATCH), yoki tafsilotdan
  «yo‘qolgan» (ORDER_ITEM_REMOVE). Holat DARROV lost — admin
  tasdiqini kutmaydi (ghost inventory bo‘lmasin); tovon/ayb keyin.
- Har ishda «oxirgi marta ko‘rilgan bosqich» va o‘sha bosqichga
  o‘tkazilgan vaqt ko‘rsatiladi, yonida esa yo‘qolgan deb belgilangan
  vaqt: gilam shu ikki vaqt orasida yo‘qolgan. Aniq yo‘qolish payti
  tizimda YO‘Q va taxmin qilinmaydi.
- Buyurtmadagi YAGONA (oxirgi) gilam ham shunday belgilanadi: buyurtma
  bekor bo‘ladi, mijozdan pul olingan bo‘lsa kassir qaytarishi kerakligi
  ko‘rsatiladi. Gilam topilsa buyurtma qayta ochiladi. Faqat qabulda
  oxirgi buyumni «kelmadi» qilib bo‘lmaydi: uni buyurtma sahifasidan
  «Yo‘qolgan deb belgilash» bilan qayd etiladi.
- Natija to‘rt xil: «Topildi», «Tovon to‘lanadi», «Tovon to‘lanmaydi»,
  «Xato yozuv edi». «Topildi» va «Xato yozuv edi» buyumning O‘ZI orqali
  qo‘yiladi (buyum oqimga qaytariladi yoki bekor qilinadi) va ish o‘zi
  yopiladi; qolgan ikkitasi /losses sahifasida qaror bilan yopiladi.
  Qo‘lda yopilgandan keyin topilsa ham natija «Topildi»ga o‘zgaradi.
- Yopishda natija va XULOSA majburiy, pul esa hech qachon: tovon summasi
  mijoz bilan kelishiladi, aybdor darrov ma’lum bo‘lmaydi. Shu sababli
  ish «yopilmagan» bo‘lib turishi normal holat.
- Tovon «Chiqim»da (kategoriya «Mijozga tovon»), xodim jarimasi esa ish
  haqi jarimasi bo‘lib yoziladi. Ikkalasi ISHGA bog‘lanadi, shuning uchun
  «sof zarar = tovon − jarima» hisoblanadi. Tovon va jarimani rahbar yozadi, ishni yurituvchi menejer
  esa faqat ko‘radi.
- Izlash muddati korxona sozlamasidan; muddati o‘tsa ishni yuritish
  huquqi bor xodimlarga eslatma ketadi.
- Yopilgan ish ham yo‘qolmaydi: «Yopilgan» bo‘limida natija va xulosa bilan
  turadi. Davr kesimidagi zarar esa «Hisobotlar → Moliya → Topilmagan buyumlar» da.
- Ishni yuritish huquqi sozlanadigan amal (default faqat rahbar; sozlamadan
  menejerga berish mumkin).
`.trim(),
  },
  {
    id: 'permissions-rules',
    title: 'Ruxsat qoidalari (qisqa)',
    pathPrefixes: [],
    keywords: [
      'ruxsat',
      'huquq',
      'huquqlar',
      'kim',
      'kima',
      'qila oladi',
      'qila olaman',
      'mumkinmi',
      'taqiqlan',
      'ololaman',
      'kirish',
    ],
    content: `
Qisqa ruxsat qoidalari:
- Yangi buyurtma: company_admin, manager, operator
- Buyurtma o‘chirish: company_admin, manager, operator
- Buyurtmani yopish (to‘lov bilan): company_admin, operator, cashier (manager YO‘Q — pul)
- Vazifalar doskasi: driver, washer, packager, on_site_washer, company_admin, manager
- MENEJER HUQUQLARI («Sozlamalar → Ish qoidalari → Menejer huquqlari», sozlaydi faqat rahbar): menejer buyurtmalar, hisobotlar va taxtalarni doim KO'RADI (KORXONA PULI bundan mustasno: tushum, foyda, chiqim, o'rtacha chek va qarz jami «Umumiy ko'rinish» va «Xizmatlar» hisobotida menejerga chiqmaydi, uni rahbar va kassir ko'radi; bitta buyurtmaning summasi ko'rinadi), lekin amal bajarish standartda o'chiq — rahbar o'chirgichlardan kerakligini yoqadi: 1) buyurtmalar bilan ishlash (ochish, tahrirlash, haydovchi tayinlash, shoshilinch); 2) buyurtmani bekor qilish va o'chirish, buyumni chiqarish; 3) tsexga qabul, ombor, tsexdan berish, yangi yorliq; 4) mijozlar va qo'ng'iroqlar; 5) xodimlar maoshini ko'rish (o'chiq bo'lsa hisobotlarda summalar yo'q); 6) davomatni tuzatish; 7) mashinalar va dvigatel; 8) topilmagan buyumlar va tartib-qoidalar; 9) aksiyalar; 10) mijozga sovg'a; 11) SMS xabarnomalar («SMS → Xabarnomalar»: matn yozish, jo'natish, bekor qilish; qoidalarni qabul qilish va balansni to'ldirish baribir faqat rahbarda). Pul amallari (to'lov qabul qilish, kassa, maosh berish) menejerga umuman yopiq. Agar menejer tugmani ko'rmasa — rahbardan shu sozlamani yoqishni so'rashi kerak.
- Menejer tsexda ISHLAMAYDI — faqat nazorat qiladi: bo‘lim sahifalarida (/workshop/line/:lineId) jamoa ishini (kim nima qilyapti) va joylarni ko'radi, lekin o'zi yuvishni/qadoqlashni boshlay olmaydi va jamoaga qo'shilmaydi
- Tsexga qabul / omborga joylashtirish / tsexdan berish: korxona «Ish qoidalari» sozlamasidan (default faqat rahbar; sozlanadi: qadoqlovchi/yuvuvchi; menejerga — «Menejer huquqlari» dan). Tsexdan berish DUAL (tsex beradi + haydovchi qabul qiladi; tartib ixtiyoriy); ikkalasisiz yo‘lga chiqib bo‘lmaydi. Mijoz o‘zi olib kelganda tsex stoli avans olishi, olib ketganda to‘lov + berish qilishi mumkin — naqd /my-cash orqali kassaga.
- Moliya to‘liq: company_admin, cashier (+ ba’zi field chiqim kiritishi). Manager YO‘Q.
- Chiqimni tasdiqlash: korxona «Ish qoidalari» sozlamasidan (default faqat rahbar; kassirga berish mumkin)
- To'lov qabul qilish: company_admin, cashier
- Operatsiya hisobotlari: company_admin, manager. Moliya hisoboti: faqat company_admin
- Tartib-qoidalarni tahrirlash: korxona «Ish qoidalari» sozlamasidan (default faqat rahbar; menejerga berish mumkin). O‘qish — hamma rolda.
- Topilmagan buyum ishini yuritish (natija bilan yopish, «Topildi»): korxona «Ish qoidalari» sozlamasidan (default faqat rahbar; menejerga berish mumkin).
- Xodim/xizmat boshqaruvi: company_admin
- Audit: company_admin
- Super admin faqat platforma darajasi
Agar rol ruxsat bermasa — tegishli menyu/tugma umuman ko‘rinmaydi.
`.trim(),
  },
  {
    id: 'setup-readiness',
    title: 'Ishga tayyorlik — nega ish boshlanmayapti / buyurtma ochilmayapti',
    pathPrefixes: ['/users', '/services', '/settings'],
    keywords: [
      'sozlanmagan',
      'ish haqi sozlanmagan',
      'tarif belgilanmagan',
      'boshlay olmayapman',
      'ochilmayapti',
      'haydovchi yoq',
      'xizmat yoq',
      'tayyorlik',
      'boshlangich sozlash',
    ],
    content: `
Ba’zi sozlamalarsiz tizim ataylab TO‘XTATADI, chunki aks holda ma’lumot noto‘g‘ri
yoziladi va keyin tuzatib bo‘lmaydi (ish tarifi ish TUGAGANDA muzlatiladi —
reja yoki tarif yo‘q bo‘lsa xodim haqi 0 bo‘lib qoladi).

To‘siqlar (xato matni nima yetishmasligini va qayerda tuzatilishini aytadi):
1. Ish haqi rejasi — rahbardan boshqa har xodimda. Rahbar «Xodimlar» → xodim →
   «Ish haqi rejasi» oynasida SAQLAMAGUNCHA xodim ishni boshlay olmaydi (yuvish,
   qadoqlash, joyida yuvish, buyurtma olish), unga ish ham tayinlanmaydi. «0 so‘m»
   saqlansa ham ongli qaror hisoblanadi. Faqat shu xodim to‘xtaydi, butun tsex emas.
2. Xizmatning ish tarifi — xodim ish tarifi bilan ishlasa, xizmatda yuvish/
   qadoqlash/joyida yuvish tarifi (yoki xodimning shaxsiy tarifi) bo‘lishi shart:
   «Sozlamalar» → «Ish haqi tariflari» → «Xizmat stavkalari». «Faqat asosiy maosh»
   xodimga talab qilinmaydi.
3. Narxli faol xizmat — olib ketib/joyida yuvish uchun kamida bitta, aks holda
   o‘sha turdagi buyurtma ochilmaydi («Xizmatlar» sahifasi).
4. Bajaradigan xodim — «haydovchi olib keladi» buyurtmasi faol haydovchisiz,
   joyida yuvish esa faol joyida yuvuvchisiz ochilmaydi. Mijoz o‘zi olib kelsa
   haydovchi kerak emas.

Xodim to‘siqqa duch kelsa — o‘zi tuzata olmaydi, rahbarga aytishi kerak.
Defaulti allaqachon ishlaydigan sozlamalar (joy maydonlari, muddatlar, javon
sxemasi, huquqlar) hech narsani to‘smaydi.
`.trim(),
  },
];

const MAX_SECTIONS = 8;
const MAX_CHARS = 16_000;
/** Bitta bo'limdan promptga ko'pi bilan (`focusContent` savolga mosini oladi). */
const SECTION_FOCUS_CHARS = 3_200;

export function getRoleCapability(role?: string | null): string {
  if (!role) return ROLE_CAPABILITIES.company_admin;
  return (
    ROLE_CAPABILITIES[role] ||
    `Rol: ${role}. Aniq imkoniyatlar ro‘yxati topilmadi — umumiy qoidalarga tayaning.`
  );
}

/** Kirillcha savol ham shu bilimga mos keladi (`foldText` lotinga o'giradi). */
export function normalizeText(raw: string): string {
  return foldText(raw).replace(/"/g, '');
}

const SECTION_FOLDED = KNOWLEDGE_SECTIONS.map((s) => ({
  title: foldForMatch(s.title),
  content: foldForMatch(s.content),
}));

/**
 * Har bo‘limga leksik ball beradi (path + kalit so‘z + so‘z ustma-ustligi).
 * Barcha bo‘limlar qaytadi (0 ball bilan ham) — gibrid retriever normallashtirishi uchun.
 */
export function scoreSections(
  pagePath?: string | null,
  message?: string | null,
): ScoredSection[] {
  const path = (pagePath || '').toLowerCase();
  const text = normalizeText(message || '');
  const isDashboard = path === '/' || path === '' || path === '/dashboard';

  const terms = queryTerms(message);
  const weights = termWeights(
    terms,
    SECTION_FOLDED.map((x) => x.content),
  );

  return KNOWLEDGE_SECTIONS.map((section, i) => {
    let score = 0;

    for (const prefix of section.pathPrefixes) {
      // Bosh sahifada turib berilgan savol — bosh sahifa HAQIDA degani emas.
      if (!prefix || (prefix === '/' && terms.length)) continue;
      if (path === prefix || path.startsWith(`${prefix}/`)) score += 14;
      else if (prefix !== '/' && path.startsWith(prefix)) score += 10;
    }

    if (
      isDashboard &&
      (section.id === 'dashboard' || section.id === 'overview')
    ) {
      score += terms.length ? 2 : 16;
    }

    for (const kw of section.keywords) {
      const k = normalizeText(kw);
      if (k && text.includes(k)) score += 8;
    }

    // Savolning ma'noli so'zlari, noyobligiga qarab. Ilgari «nima», «qanday»
    // ham sanalardi va har savolda `overview` + `dashboard` yutardi.
    score += Math.min(
      24,
      3 * scoreText(SECTION_FOLDED[i].content, terms, weights) +
        3 * scoreText(SECTION_FOLDED[i].title, terms, weights),
    );

    if (section.id === 'overview') score += 2;
    if (section.id === 'permissions-rules') score += 1;
    if (section.id === 'dashboard') score += 1;

    return { section, score };
  });
}

/** Ta’minlanishi kerak bo‘lgan bo‘limlar (kontekstga qarab). */
export function ensureSectionIds(
  pagePath?: string | null,
  message?: string | null,
): string[] {
  const path = (pagePath || '').toLowerCase();
  const text = normalizeText(message || '');
  const isDashboard = path === '/' || path === '' || path === '/dashboard';
  const ids = ['overview', 'permissions-rules'];
  if (isDashboard || /chiqim|tasdiq|kassa|qabul|qarz|kirim|foyda/.test(text)) {
    ids.push('dashboard');
  }
  if (/chiqim|expense|xarajat|sarf|harajat|tasdiq/.test(text)) {
    ids.push('expenses-detail');
  }
  return ids;
}

/** Berilgan tartiblangan bo‘limlardan yakuniy ro‘yxatni yig‘adi (limit + ensure). */
export function assembleSections(
  ordered: KnowledgeSection[],
  pagePath?: string | null,
  message?: string | null,
): KnowledgeSection[] {
  const terms = queryTerms(message);
  const focus = (section: KnowledgeSection): KnowledgeSection => ({
    ...section,
    content: focusContent(
      section.content,
      terms,
      pagePath,
      SECTION_FOCUS_CHARS,
    ),
  });
  const picked: KnowledgeSection[] = [];
  let chars = 0;
  for (const full of ordered) {
    if (picked.length >= MAX_SECTIONS) break;
    const section = focus(full);
    // Sig'magani tashlanadi, undan keyingi kichigi esa qo'shilaveradi.
    if (chars + section.content.length > MAX_CHARS && picked.length > 0) {
      continue;
    }
    picked.push(section);
    chars += section.content.length;
  }

  if (picked.length === 0) {
    return KNOWLEDGE_SECTIONS.filter((s) =>
      ['overview', 'dashboard', 'menus-pages', 'permissions-rules'].includes(
        s.id,
      ),
    ).map(focus);
  }

  for (const id of ensureSectionIds(pagePath, message)) {
    if (!picked.some((p) => p.id === id)) {
      const extra = KNOWLEDGE_SECTIONS.find((s) => s.id === id);
      if (extra) picked.push(focus(extra));
    }
  }

  return picked;
}

/** Leksik (keyword) tanlov — semantik retriever mavjud bo‘lmaganda zaxira. */
export function selectKnowledge(
  pagePath?: string | null,
  message?: string | null,
): KnowledgeSection[] {
  const ordered = scoreSections(pagePath, message)
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.section);

  return assembleSections(ordered, pagePath, message);
}

export function formatKnowledgeContext(
  sections: KnowledgeSection[],
  role?: string | null,
): string {
  const facts = buildSystemFactsBlock();
  const roleBlock = `### Hozirgi foydalanuvchi roli\n${getRoleCapability(role)}`;
  const body = sections.map((s) => `### ${s.title}\n${s.content}`).join('\n\n');
  return `${facts}\n\n${roleBlock}\n\n${body}`;
}
