/**
 * SmartWash ERP — AI bilim bazasi (o‘zbekcha, lotin).
 * Maqsad: Gemini faqat shu matnga tayanib tushuntirsin (umumiy ChatGPT emas).
 * Mijoz/telefon/buyurtma ID kabi PII yo‘q.
 *
 * Qidiruv ikki bosqichli:
 *  1) scoreSections() — path + kalit so‘z + so‘z ustma-ustligi (leksik).
 *  2) knowledge-retriever.service — embedding (semantik) bilan gibrid.
 */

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
Korxona administratori (rahbar):
- To‘liq menyu: buyurtmalar, mijozlar, operatsiya, moliya, hisobotlar, xodimlar, xizmatlar, audit.
- Buyurtma yaratish/tahrirlash, yopish, o‘chirish (policy bo‘yicha).
- Xodimlarni boshqarish, ish haqi rejalari, ombor/qabul/logistika.
- Chiqimlarni TASDIQLASH/RAD ETISH, kassa topshiriqni qabul qilish.
- Hisobotlar (buyurtma, xizmat, workforce, mijoz, moliya) va audit jurnallari.
`.trim(),

  operator: `
Operator:
- Yangi buyurtma ochish, mijozlar, follow-up qo‘ng‘iroqlar.
- Operatsiya doskalari (sex, logistika), tayyor buyurtmalar, ombor (ko‘rish/boshqarish).
- Buyurtmalarni tahrirlash/bekor qilish, to‘lov bilan yopish.
- Moliya to‘liq menyusi YO‘Q; ish haqi/hisob/statistika (shaxsiy) bor.
- Sex yuvish/qadoqlash vazifalar doskasiga odatda kirmaydi.
`.trim(),

  cashier: `
Kassir (hisobchi):
- Moliya: kassa topshiriq (handover) qabul qilish, kunlik kassa yopish, kirim, chiqim, kechilgan, qarzdorlar.
- To‘lov qabul qilish, qarz yopish (repay debt), buyurtmani ofisda yopish huquqi.
- Mijozlarni ko‘rish (read).
- Buyurtma yaratish odatda YO‘Q; asosiy ish — pul, kassa va qarz.
- Shaxsiy: ish haqi, hisob, statistika.
`.trim(),

  driver: `
Haydovchi:
- Asosiy: Vazifalar (olib kelish / yetkazib berish).
- Mening naqd (my-cash), bajarilgan ishlar, ish haqi, hisob, statistika.
- Buyurtmalar ro‘yxatini sex rejimida ko‘rish mumkin (o‘qish/cheklangan).
- Chiqim kiritish (o‘ziniki, tasdiqqa boradi). Ombor/qabul/admin moliyasi yo‘q.
Oqim: vazifani ko‘rish → yo‘lda → joyida → buyum/olish yoki topshirish → yakun → yig‘ilgan naqdni kassaga topshirish.
`.trim(),

  washer: `
Yuvuvchi:
- Vazifalar → yuvish navbati: boshlash/yakunlash, yordamchilar ulushi.
- Mening ishlarim, ish haqi, hisob, statistika.
- Qayta yuvish (rewash) holatlarida ishtirok.
- Buyurtma yaratish, kassa, admin sozlamalari yo‘q.
`.trim(),

  packager: `
Qadoqlovchi:
- Vazifalar → qadoqlash navbati.
- Operatsiya: sexga qabul (intake), tayyor buyurtmalar, ombor.
- Mening ishlarim, ish haqi, hisob, statistika.
- Admin moliya/hisobotlar yo‘q.
`.trim(),

  on_site_washer: `
Joyida yuvuvchi:
- Vazifalar: ochiq navbatdan vazifa olish, yo‘lda, joyida yuvish, yakunlash.
- Mening naqd (pul yig‘ish bo‘lsa), ish haqi, hisob, statistika.
- Sex yuvish/qadoqlash oqimi emas — on_site rejim.
`.trim(),
};

export const KNOWLEDGE_SECTIONS: KnowledgeSection[] = [
  {
    id: 'overview',
    title: 'SmartWash ERP — umumiy',
    pathPrefixes: ['/'],
    keywords: [
      'erp',
      'smartwash',
      'tizim',
      'nima',
      'saas',
      'platforma',
      'dastur',
      'servis',
      'umumiy',
      'qanaqa',
    ],
    content: `
SmartWash ERP — gilam/soft yuvish korxonalari uchun multi-tenant SaaS.
- Har korxona (company) ma’lumotlari company_id bilan ajratiladi.
- Kirish: telefon + parol (rolga bog‘liq menyu). Parolni unutsa — OTP orqali tiklash.
- Ikki bajarish turi (fulfillmentMode):
  1) workshop (sex) — olib kelish → sex yuvish/qadoq → yetkazish
  2) on_site (joyida) — yuvish mijoz manzilida
- Express (tezkor) — ustuvor buyurtma belgisi. Navbatlarda birinchi turadi
  (sex, logistika, tayyor buyurtmalar). Operator/admin istalgan ochiq
  buyurtmada oddiy ↔ tezkor qilib qo‘yishi mumkin; ixtiyoriy sabab
  (mijoz telefon qildi, bugun kerak…) xodimlarga ko‘rinadi.
- Va’da muddati (promisedAt) — mijoz qachongacha kutayotgani. Yetkazish
  rejasidan oldin ham «Bugun / Kechikkan» shundan chiqadi. Tartib:
  kechikkan → bugun → tezkor → qolganlar. UI da ⚡ Tezkor va Bugun/Kechikkan
  alohida badge.
- Tezkorga o‘tkazilganda joriy bosqich xodimlariga bildirishnoma ketadi;
  bosqichda uzoq tursa eslatma bor. Og‘zaki «tezroq qiling» o‘rniga tizim
  o‘zi tartiblaydi.
- Logistics: driver (haydovchi) yoki customer (mijoz o‘zi olib keladi/oladi).
AI yordamchi FAQAT tushuntiradi; buyurtma ochmaydi, pul o‘tkazmaydi, amal bajarmaydi.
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
- /orders — Buyurtmalar; /orders/new — yangi buyurtma; /orders/items — buyum tafsiloti (admin)
- /customers — Mijozlar; /follow-ups — qayta qo‘ng‘iroqlar (sifat nazorati)
- /tasks — Field vazifalar (haydovchi/yuvuvchi/qadoqlovchi/joyida)
- /intake — Sexga qabul; /operations/workshop — sex doskasi
- /ready-orders — Tayyor; /warehouse — Ombor; /operations/logistics — logistika
- /services — Xizmatlar katalogi; /users — Xodimlar
- /cash-handover — Kassa topshirish; /finance/* — Moliya (income, cash-close, expenses, waivers, ledger)
- /finance/ledger — Buxgalteriya defteri; /debtors — Qarzdorlar; /payroll — Ish haqi
- /reports/* — Hisobotlar (overview, orders, services, workforce, customers, finance)
- /audit/* — Audit jurnallari (faqat admin)
- /companies — Korxonalar (super admin)
- /my-pay, /my-account, /my-stats, /my-work, /my-reports, /my-cash — shaxsiy sahifalar
- /settings — Profil, parol, Telegram, korxona/platforma sozlamalari
Agar menyuda biror bo‘lim ko‘rinmasa — rolga ruxsat berilmagan.
`.trim(),
  },
  {
    id: 'order-flow-workshop',
    title: 'Sex (workshop) buyurtma oqimi',
    pathPrefixes: [
      '/orders',
      '/tasks',
      '/intake',
      '/operations',
      '/ready-orders',
      '/warehouse',
    ],
    keywords: [
      'buyurtma',
      'buyurtmani',
      'zakaz',
      'oqim',
      'sex',
      'workshop',
      'status',
      'jarayon',
      'jarayonda',
      'pipeline',
      'bosqich',
      'ketma-ket',
      'qanday',
      'qanaqa',
    ],
    content: `
Odatdagi sex (workshop) oqimi bosqichma-bosqich:
1) Operator/admin buyurtma yaratadi (mijoz, xizmat, muddat, logistika).
2) Olib kelish: haydovchi tayinlanadi (vazifa /tasks da chiqadi) yoki mijoz o‘zi olib keladi.
3) pending_intake — sexga keldi; qabul (intake) admin/qadoqlovchi tomonidan /intake da «qabul qildim» bilan.
4) Buyumlar/o‘lchov qayd etiladi → queued → washing → washed → packaging → packaged (vazifa doskasida bosqichma-bosqich).
5) Ixtiyoriy: pending_storage / in_storage (ombor /warehouse).
6) ready_for_delivery → out_for_delivery → completed (yetkazish yoki mijoz olib ketishi).
7) To‘lov: naqd/karta/qarz; buyurtmani yopish admin/operator/kassir.
Bekor qilish: cancelled (+ sabab kategoriya va majburiy izoh).
Har buyum uchun ish jurnali (work log) yuritiladi — kim, qachon, qaysi bosqichni bajardi.
`.trim(),
  },
  {
    id: 'order-create-howto',
    title: 'Yangi buyurtma qanday ochiladi (/orders/new)',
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
    ],
    content: `
Yangi buyurtma ochish (/orders/new — company_admin va operator):
1) Mijozni tanlang yoki yangi mijoz qo‘shing (ism, telefon, manzil).
2) Bajarish turini tanlang: sex (workshop) yoki joyida (on_site). Kerak bo‘lsa Express belgisi.
3) Xizmat/buyumlarni qo‘shing — katalogdan (/services) tanlanadi. Birlik:
   - m² (kvadrat metr) yoki kg — narx = o‘lchov × birlik narxi
   - dona — narx = soni × birlik narxi
4) Logistikani belgilang: haydovchi olib keladi/oladi yoki mijoz o‘zi.
5) Muddat (deadline) va izoh qo‘shing.
6) Saqlang — buyurtma pending holatida ochiladi va oqimga tushadi.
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
      'nuqson',
      'muddat',
      'va’da',
      'vada',
      'izoh',
      'prioritet',
      'tezkor / oddiy',
      'tezkor',
      'o‘lcham',
      'olcham',
      'narx',
      'javon',
      'buyum tahrirlash',
    ],
    content: `
Buyurtma tafsilotida tahrirlash JOYI ma’lumotning o‘zida — hammasi bitta «tahrirlash» formasiga aralashmaydi. Yopilgan buyurtmani tahrirlab bo‘lmaydi (company_admin / operator).

Buyurtma darajasi:
- Muddat va tezkor / oddiy — «Buyurtma ma’lumotlari» kartasidagi tugma (va’da muddati, tezkor belgi).
- Izohlar — «Mijoz» kartasidagi tugma (ichki izoh, haydovchi/joyida izoh, yetkazish eslatmasi).
- Chegirma — «Narx tafsilotlari» kartasidagi tugma (foiz, summa yoki kelishilgan xizmat narxi).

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
- in_transit — olib kelish yo‘lda
- pending_intake — sexga keldi, qabul kutilmoqda
- queued — yuvish navbati
- washing / washed — yuvilyapti / yuvildi
- packaging / packaged — qadoqlanmoqda / qadoqlandi
- pending_storage / in_storage — omborga joylash / omborda
- ready_for_delivery / out_for_delivery — yetkazishga tayyor / yetkazilmoqda
- completed — yakunlangan
- cancelled — bekor qilingan

Joyida (on_site) qisqaroq: pending → in_transit → washing → completed.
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
    ],
    content: `
/tasks — field rollarning asosiy ish paneli.
Haydovchi:
- pickup (olib kelish) / delivery (yetkazish) ro‘yxatlari; yo‘lda → joyida → yakun.
- Yig‘ilgan naqdni oxirida kassaga topshirish (handover).
- Xato egallash: «Egallashni bekor qilish»; xato «yo‘lda»: buyum yozilmaguncha «Yo‘lda»ni bekor qilish.
Yuvuvchi/qadoqlovchi:
- navbatdan vazifa olish, «Boshlash» → «Yakunlash», yordamchilar ulushini belgilash.
- Xato bosilgan amal: «Yuvishni / Qadoqlashni bekor qilish», «Yuvildi / Qadoqlandi»ni bekor qilish (keyingi bosqich boshlanmaguncha), qo‘shilishni bekor qilish. Bu qayta yuvish EMAS.
Joyida yuvuvchi:
- ochiq vazifani olish → yo‘lda → yuvish → yakun (+ to‘lov imkoniyati).
Qisqa ID (masalan 1055-1): buyum yorlig‘idagi kod — ro‘yxat va buyum
tafsilotida ko‘rinadi, qidiruvda buyumni tez topish uchun ishlatiladi.
/my-work — o‘z bajarilgan ishlari tarixi va KPI.
`.trim(),
  },
  {
    id: 'operations',
    title: 'Operatsiya panellari',
    pathPrefixes: ['/intake', '/operations', '/ready-orders', '/warehouse'],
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
- /intake — sexga jismonan qabul (sozlanadigan rollar): tablar — Barchasi | Yangi olib kelindi | Qayta yuvish | Yetkazishdan qaytdi; «qabul qildim» bosiladi. Har rol uchun barcha xodimlar yoki faqat tanlanganlar (intake_confirm).
- /operations/workshop — sex holati doskasi (admin, operator): qaysi buyum qaysi bosqichda.
- /ready-orders — yetkazishga tayyor buyurtmalar (admin, operator, qadoqlovchi).
- /warehouse — omborga joylash/saqlash (mijoz olib ketmagan buyumlar). Jismonan joylashtirish huquqi korxona sozlamasidan (warehouse_place): qadoqlovchi/yuvuvchi, barchasi yoki faqat tanlangan xodimlar. Operator omborni boshqaradi.
- /operations/logistics — haydovchi logistikasini kuzatish.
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
      'nima',
      'nimaydi',
      'bu',
    ],
    content: `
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
1) «Sexga qabul qilish» (pendingIntake)
   - Haydovchi buyumni sexga olib kelgan; pending_intake holati.
   - Rahbar yoki qadoqlovchi /intake da «qabul qildim» deb olishi kerak.
2) «Kutilayotgan Kassa» (pendingHandover)
   - Haydovchi/maydon naqdi korxona kassasiga topshirish kutilmoqda.
   - Sahifa: /cash-handover. Kassir/admin tasdiqlaydi.
3) «Tasdiq kutayotgan chiqim» (pendingExpenses) — MUHIM:
   - Xodim yoki kassir kiritgan, lekin hali korxona rahbari (company_admin) TASDIQLAMAGAN chiqimlar.
   - Status = pending. Ular moliyaviy hisobga (sof foyda, defter) HALI tushmagan.
   - Admin yaratgan chiqim darhol approved bo‘ladi.
   - Boshqa rollar yaratganda pending → admin /finance/expenses da «Tasdiqlash» yoki «Rad etish».
   - Xodim cho‘ntagidan to‘lagan (employee) chiqim tasdiqlansa, keyin xodim hisobiga qaytarib beriladi (reimbursement / Xodim hisoblari).
   - Korxona kassasidan (company_cash) to‘langan tasdiqlangan chiqim kassadan chiqadi.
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
Kim tasdiqlaydi: asosan company_admin (korxona rahbari). Admin o‘zi yozsa — avtomatik approved.

To‘lov usuli (paidBy):
- company_cash — kassadan (tasdiqlansa kassadan chiqadi)
- employee — xodim shaxsiy puli; tasdiqdan keyin qaytarib berish (Xodim hisoblari / reimbursement)

Kategoriyalar: suv, elektr, gaz, ijara, kimyo, yoqilg‘i, transport, uskuna, soliq, ovqat, boshqa…
(Oylik ish haqi «salary» sifatida qo‘lda yozilmaydi — payroll moduli orqali.)

Bosqichma-bosqich:
1) Chiqim qo‘shiladi (/finance/expenses da «Qo‘shish»): summa, kategoriya, to‘lov usuli, izoh.
2) pending bo‘lsa rahbar «Tasdiqlash» yoki «Rad etish» bosadi.
3) approved → hisobot/defterda va sof foydada ko‘rinadi.
4) rejected → moliyaga tushmaydi; yaratuvchi tahrirlab qayta yuborishi mumkin.
`.trim(),
  },
  {
    id: 'cash-handover-detail',
    title: 'Kassa topshirish (/cash-handover)',
    pathPrefixes: ['/cash-handover'],
    keywords: [
      'kassa',
      'kassaga',
      'handover',
      'topshir',
      'topshirish',
      'inkassatsiya',
      'naqd',
      'pul topshirish',
      'kutayotgan kassa',
      'kutilayotgan',
      'my-cash',
      'mening naqd',
    ],
    content: `
«Kutilayotgan Kassa» — maydon (haydovchi, joyida yuvuvchi va h.k.) yig‘gan naqdning ofisga topshirilishi/tasdiqlanishi.
Sahifa: /cash-handover. Kassir yoki admin qabul qiladi.
Oqim:
1) Xodim mijozdan naqd oladi → uning «Mening naqd» (/my-cash) qoldig‘i oshadi.
2) Xodim naqdni ofisga topshiradi → topshiriq «Kutilayotgan Kassa» ro‘yxatiga tushadi.
3) Kassir/admin /cash-handover da tasdiqlaydi → pul korxona kassasiga o‘tadi.
Bu «Tasdiq kutayotgan chiqim»dan farq qiladi: handover = mijozdan olingan pulni kassaga berish; chiqim = xarajat yozuvi.
Click/terminal to‘lovlari ba’zan alohida «kassa tasdig‘i» kutishi mumkin (buyurtma ro‘yxatidagi belgi).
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
Mijozlar (/customers): ism, telefon, manzil, segment, qarz holati.
Operator/admin yaratadi/tahrirlaydi; kassir ko‘radi.
Follow-up (/follow-ups): rejalashtirilgan qayta qo‘ng‘iroqlar, sifat bahosi (quality call).
Sifat shikoyati → qayta yuvish/yordam zanjiri ochilishi mumkin.
Mijoz manzili xaritada; joylashuv tarixi mavjud.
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
      'karta',
      'terminal',
      'click',
      'tasdiq',
    ],
    content: `
To‘lov turlari: naqd, karta/terminal, click.
- Buyurtma bo‘yicha to‘liq yoki qisman to‘lov; to‘lanmagan qism qarzga o‘tadi → /debtors.
- Qarz yopish (repay debt): kassir mijoz to‘lovini qabul qiladi, qarz kamayadi.
- Naqd bo‘lmagan to‘lovlar (click/terminal) ham Kassa tasdig‘ini talab qilishi mumkin.
Moliya menyusi (admin/kassir): kassa topshiriq, kun yopish, kirim, chiqim, kechish (write-off), qarzdorlar, ish haqi, defter (ledger).
- Kechirilgan (write-off): undirib bo‘lmaydigan qarzni hisobdan chiqarish.
- Kassadan naqddan ko‘p pul chiqarib bo‘lmaydi (qoldiq nazorati bor).
Faqat approved chiqimlar sof foyda/hisobotga kiritiladi.
`.trim(),
  },
  {
    id: 'payroll',
    title: 'Ish haqi (payroll)',
    pathPrefixes: ['/payroll', '/my-pay', '/my-account'],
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
Ish haqi roli/rejasiga bog‘liq:
- Yuvuvchi/qadoqlovchi/joyida: bajarilgan ish bo‘yicha (m² yoki dona, reja narxi × hajm)
- Haydovchi: logistika foizi/stavka
- Operator/kassir/admin: oylik yoki boshqa reja
Turlari: avans, hisob-kitob, reimbursement (chiqim qoplash).
Qayta yuvish (rewash) jarimasi reja yoqilgan bo‘lsa ajratilishi mumkin.

Davr (period) modeli MUHIM:
- Ish haqi davr bo‘yicha hisoblanadi. Davrni YOPISH — hisoblashning majburiy qadami (ixtiyoriy emas).
- Admin davrni yopadi → o‘sha davr summalari qotib qoladi (freeze) va to‘lovga tayyor bo‘ladi.
- Yopilgan davrni qayta ochish cheklangan.
Shaxsiy: /my-pay (davr hisoblari), /my-account (qoldiq/jurnal).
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
      'xodim',
      'xodimlar',
      'user',
      'ishchi',
      'rol',
      'login',
      'parol',
    ],
    content: `
Xizmatlar (/services): nom, birlik (m² / dona / kg), narx, faol/nofaol.
- Buyurtma bandlari shu katalogdan tanlanadi.
- kg va m² da narx = o‘lchov × birlik narxi; dona da narx = soni × narx.
Xodimlar (/users): telefon (login), rol, faollik; admin boshqaradi.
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
- Filtrlar: sana oralig‘i, sex/joyida rejim.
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
- Qisqa oqim: ochiq vazifani olish → yo‘lda → joyida yuvish → yakun (+ naqd to‘lov imkoniyati).
- Sex yuvish/qadoqlash pipeline odatda ishlatilmaydi.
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
Qayta yuvish (rewash): sifat sababi (dog‘, hid, rang, qadoq, o‘lchov…) bilan buyumni jarayonga qaytarish.
- Har urinish work log ga yoziladi; qaytarilgan (returned) ish KPI da hisoblanmasligi mumkin.
Haydovchi yetkazishda mijoz qabul qilmasa qisman qaytarishi mumkin.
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
    ],
    content: `
Sozlamalar (/settings): profil, parol o'zgartirish, shaxsiy Telegram bog'lash, tashqi ko'rinish (mavzu).
Korxona admin tablar: Korxona profili, Ish qoidalari (?tab=work-rules), Jurnallar va tarix muddati (?tab=retention), Ish haqi stavkalari, Bildirishnomalar, Obuna, Mijoz boti, Telefoniya.
«Ish qoidalari» — sexga qabul kim qiladi, omborga kim qo'yadi (har rol uchun barcha xodimlar yoki faqat tanlanganlar), jismoniy joy maydonlari rejimi, sifat baholash qo'ng'irog'i yoqilganmi, kechish (write-off) limiti va chegarasi.
«Jurnallar va tarix muddati» — nazorat jurnali va buyurtma tarixi qancha saqlanadi (kun). Bu ish jarayoniga emas, ma'lumot saqlashga tegishli — alohida tabda.
Super admin platforma: platforma Telegram bot + Gemini API kaliti/modeli + AI so'rovlar jurnali.
AI yordamchi: tizim qanday ishlashini tushuntiradi; hech qanday o‘zgartirish/amal bajarmaydi.
Jonli ma'lumot (rolga qarab): bosh sahifa KPI, moliya jamlanmasi, biznes/hisobot statistikasi, o‘z ish statistikasi, vazifalar soni — savol raqam/statistika bo‘lsa ERP dan o‘qiydi.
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
- Barcha (ruxsatli rollar): «#452 buyurtma qayerda?», «452-raqamli buyurtma holati»
- Operator/kassir: «Aliyevning qarzi qancha?» (ism) yoki «90 123 45 67 mijoz kim?» (telefon, javobda maska)
- Admin/kassir: «Tasdiq kutayotgan chiqimlar», «Bu oy chiqimlar»
- Admin/operator: «Ochiq buyurtmalar qancha?», «Kechikkan yetkazishlar»
- Admin: «Mijozlar statistikasi», «Yangi mijozlar», «Sifat qo‘ng‘iroqlari»
- Haydovchi/yuvuvchi/qadoqlovchi: «Mening vazifalarim», «Bugun nechta ish qildim?»
- Buyurtma kechikishi: «#452 nima uchun kechikmoqda?» — holat + tahlil izohi

Cheklovlar:
- AI buyurtma/mijozni o‘zgartirmaydi — faqat o‘qiydi va tushuntiradi.
- Super admin korxona kontekstisiz faqat qo‘llanma beradi.
- Raqamlar ERP hisobot API dan keladi; AI o‘zi raqam uydirmaydi.
- Telefon bo‘yicha qidiruv: faqat admin/kassir/operator; javobda to‘liq raqam chiqmaydi (***4567).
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
- Yangi buyurtma: company_admin, operator
- Buyurtma o‘chirish: company_admin, operator
- Buyurtmani yopish (to‘lov bilan): company_admin, operator, cashier
- Vazifalar doskasi: driver, washer, packager, on_site_washer, company_admin
- Sexga qabul / omborga joylashtirish: korxona «Ish qoidalari» sozlamasidan (rollar + ixtiyoriy tanlangan xodimlar)
- Moliya to‘liq: company_admin, cashier (+ ba’zi field chiqim kiritishi)
- Chiqimni tasdiqlash: company_admin
- Kassa topshiriqni qabul qilish: company_admin, cashier
- Xodim/xizmat boshqaruvi: company_admin
- Audit/hisobotlar: company_admin
- Super admin faqat platforma darajasi
Agar rol ruxsat bermasa — tegishli menyu/tugma umuman ko‘rinmaydi.
`.trim(),
  },
];

const MAX_SECTIONS = 8;
const MAX_CHARS = 16_000;

export function getRoleCapability(role?: string | null): string {
  if (!role) return ROLE_CAPABILITIES.company_admin;
  return (
    ROLE_CAPABILITIES[role] ||
    `Rol: ${role}. Aniq imkoniyatlar ro‘yxati topilmadi — umumiy qoidalarga tayaning.`
  );
}

export function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[‘’ʻ`´]/g, "'")
    .replace(/g['ʻʽ]/g, 'g')
    .replace(/o['ʻʽ']/g, 'o')
    .replace(/[ʼ'"]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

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

  return KNOWLEDGE_SECTIONS.map((section) => {
    let score = 0;
    const titleN = normalizeText(section.title);
    const contentN = normalizeText(section.content);

    for (const prefix of section.pathPrefixes) {
      if (!prefix) continue;
      if (path === prefix || path.startsWith(`${prefix}/`)) score += 14;
      else if (prefix !== '/' && path.startsWith(prefix)) score += 10;
    }

    if (
      isDashboard &&
      (section.id === 'dashboard' || section.id === 'overview')
    ) {
      score += 16;
    }
    if (isDashboard && section.id === 'expenses-detail') score += 6;

    for (const kw of section.keywords) {
      const k = normalizeText(kw);
      if (k && text.includes(k)) score += 8;
    }

    // Sarlavha yoki kontentdagi aniq iboralar (masalan «tasdiq kutayotgan chiqim»)
    if (text.length >= 4) {
      const words = text.split(' ').filter((w) => w.length >= 4);
      let hit = 0;
      for (const w of words) {
        if (titleN.includes(w) || contentN.includes(w)) hit += 1;
      }
      score += Math.min(hit * 3, 18);
    }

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
  const picked: KnowledgeSection[] = [];
  let chars = 0;
  for (const section of ordered) {
    if (picked.length >= MAX_SECTIONS) break;
    if (chars + section.content.length > MAX_CHARS && picked.length > 0) break;
    picked.push(section);
    chars += section.content.length;
  }

  if (picked.length === 0) {
    return KNOWLEDGE_SECTIONS.filter((s) =>
      ['overview', 'dashboard', 'menus-pages', 'permissions-rules'].includes(
        s.id,
      ),
    );
  }

  for (const id of ensureSectionIds(pagePath, message)) {
    if (!picked.some((p) => p.id === id)) {
      const extra = KNOWLEDGE_SECTIONS.find((s) => s.id === id);
      if (extra) picked.push(extra);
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
