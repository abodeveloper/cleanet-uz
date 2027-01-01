import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';
import type { AssistantToolDefinition } from './assistant-tool.types';

const FIELD_ROLES: UserRole[] = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];
/** Maoshi hisoblanadigan har xodim — `payroll/me/*` bilan bir ro'yxat (rahbar yo'q). */
const PAID_STAFF: UserRole[] = [
  ...FIELD_ROLES,
  UserRole.OPERATOR,
  UserRole.MANAGER,
  UserRole.CASHIER,
];

/** Rol bo‘yicha ruxsat etilgan ma'lumot tool'lari. */
export const ASSISTANT_TOOL_DEFINITIONS: AssistantToolDefinition[] = [
  {
    name: 'dashboard_summary',
    description:
      'Bosh sahifa KPI: jami/ochiq buyurtmalar, bugungi ko‘rsatkichlar, mijozlar, daromad, qarz, kechilgan.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'finance_summary',
    description:
      'Moliya jamlanmasi: kirim, chiqim, sof foyda, qarz, kechilgan, to‘lov usullari bo‘yicha.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'overview_stats',
    description:
      'Biznes sharhi KPI: davr bo‘yicha daromad, foyda, buyurtmalar, o‘rtacha chek, WIP, top xodimlar.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'orders_report',
    description:
      'Buyurtmalar tahlili: holat taqsimoti, bekor, rewash, yetkazish va bosqich vaqtlari.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'my_work_stats',
    description:
      'Joriy xodimning o‘z ish/KPI hisoboti: bajarilgan ish, haq, rewash, rolga xos ko‘rsatkichlar.',
    allowedRoles: [
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
      UserRole.DRIVER,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'tasks_summary',
    description:
      'Vazifalar doskasi xulosasi: navbat, haydovchi/tsex/joyida vazifalar soni (rolga qarab).',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'order_lookup',
    description:
      'Bitta aniq buyurtma: raqam (#452) yoki UUID bo‘yicha status, summa, to‘lov, mijoz, vaqtlar. ' +
      'Savolda buyurtma raqami bo‘lsa («#123», «123-buyurtma kechikmoqda») ishlating; params.orderRef — raqam. ' +
      'Ko‘p buyurtma bo‘yicha son/holat kerak bo‘lsa — pending_orders.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'debtors_summary',
    description:
      'Qarzdorlar jamlanmasi: jami qarz, qarzdorlar soni, muddati o‘tganlar. «Qancha qarz bor», «qarzdorlar» savoliga. ' +
      'Aniq kimlar ekanini so‘rasa — debtors_top; bitta mijoz qarzi — customer_debt_search.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'debtors_top',
    description:
      'Eng katta qarzdorlar ro‘yxati (top N). params: limit, overdueOnly. «Kimning qarzi ko‘p» savoliga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'customer_debt_search',
    description:
      'Mijoz ismi yoki telefon bo‘yicha qarz qidiruv. params: customerSearch. ' +
      'Faqat shu mijozning qarzi so‘ralsa; mijoz haqida umumiy ma’lumot kerak bo‘lsa — customer_lookup.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER, UserRole.OPERATOR],
  },
  {
    name: 'customer_lookup',
    description:
      'Mijoz kartasi: ism yoki telefon bo‘yicha. Javobda telefon maskalanadi (…4567). params: customerSearch. ' +
      'Savolda mijoz ismi/telefoni bo‘lsa ishlating; faqat qarzi kerak bo‘lsa — customer_debt_search.',
    // Menejer «Mijozlar» sahifasini ko'radi (`canViewCustomers`).
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.CASHIER,
      UserRole.OPERATOR,
    ],
  },
  {
    name: 'finance_income_period',
    description:
      'Davr bo‘yicha kirim (to‘lovlar): JAMI tasdiqlangan summa va soni, to‘lov usuli bo‘yicha, tasdiq kutayotgani ' +
      'va oxirgi to‘lovlar. params: period yoki dateFrom/dateTo, paymentMethod (faqat naqd/click …). ' +
      '«Bugun qancha pul tushdi», «sentabrda naqd qancha olindi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.TODAY,
  },
  {
    name: 'expenses_summary',
    description:
      'Chiqimlar jamlanmasi: tasdiqlangan, tasdiq kutayotgan, kategoriya bo‘yicha, qaytarilmagan xodim xarajatlari. ' +
      '«Chiqimlar», «xarajatlar» savoliga; alohida chiqimlar ro‘yxati kerak bo‘lsa — expenses_period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'expenses_period',
    description:
      'Davr bo‘yicha chiqimlar ro‘yxati. params: period, expenseStatus (pending | approved | rejected). ' +
      '«Tasdiq kutayotgan chiqim» — expenseStatus: pending. Faqat jami/kategoriya kerak bo‘lsa — expenses_summary.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'customers_report',
    description:
      'Mijozlar hisoboti: yangi mijozlar, takroriy buyurtma, top mijozlar, qarz aging, sifat qo‘ng‘iroqlari. ' +
      '«Mijozlar statistikasi», «yangi mijozlar», «sifat qo‘ng‘iroqlari» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'lead_results',
    description:
      'Mijozlar bilan ishlash natijalari («Hisobotlar → Murojaatlar bo‘yicha» sahifasi bilan bir hisob): nechta murojaat keldi, nechtasi buyurtma bo‘ldi (foiz, o‘tgan teng davr bilan), ' +
      'birinchi javob tezligi, kanallar (Instagram, Telegram, qo‘ng‘iroq …) bo‘yicha murojaat va buyurtma, voz kechish sabablari, javob tezligining natijaga ta’siri, ' +
      'operatorlar (olgan, gaplashgan, buyurtma, o‘tkazib yuborilgan qayta qo‘ng‘iroq), qaytmagan doimiy mijozlar, botdagi baholar. ' +
      '«Murojaatlar nechtasi buyurtma bo‘ldi», «konversiya», «qaysi kanal yaxshi», «nega mijoz yo‘qotyapmiz», «operatorlar qanday ishlayapti», «javob tezligi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'pending_orders',
    description:
      'Ochiq buyurtmalar: holat bo‘yicha soni, kechikkan yetkazishlar, 7+ kun ochiq, express navbat. ' +
      '«Ochiq buyurtmalar», «kechikkan yetkazish», «navbatda nechta» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'business_health',
    description:
      'Biznes salomatligi TEKSHIRUVI: tsexdagi tiqilish, kechikkan va’dalar, qayta yuvish (xodim kesimida), ' +
      'past baho, bekor qilish, savdo/tushum trendi, kassa kamomadi, xodim qo‘lidagi pul, qarz, javobsiz ' +
      'so‘rovlar, topilmagan buyumlar — oldingi 30 kun bilan solishtirilgan; rahbarga yana pul MAOSH RITMIDA ' +
      '(haftalik korxonada 4 hafta, oylikda oy): to‘lov kunida berilmagan maosh, ish haqining tushumdagi ' +
      'ulushi, chiqim o‘sishi, sof natija (tushum − hisoblangan ish haqi − chiqim); xodimlar: davomat, ' +
      'hamkasblaridan kam ishlayotgan xodim, kelishilgan vaqtga kechikadigan haydovchi, mashina qoidabuzarligi; ' +
      'mijozlar: o‘z ritmidan kechikkan doimiy mijozlar, keskin kamaygan xizmat (mavsum bilan). ' +
      '«Qayerda kamchilik/muammo», ' +
      '«biznes qanday ketyapti», «tahlil qil», «nima yomon», «nimani yaxshilash kerak» savollariga — DOIM shu.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'kpi_trend',
    description:
      'Asosiy KO‘RSATKICHLAR davr bo‘yicha va oldingi teng davr bilan solishtirilgan: tushum, chiqim, ' +
      'yangi/yopilgan buyurtmalar, o‘rtacha chek, muddatida tayyorlangan %, bajarilish vaqti, qayta yuvish %, ' +
      'bekor qilish %, qaytgan mijozlar, m². «Bu oy qanday», «o‘tgan oyga nisbatan», «o‘sdikmi», ' +
      '«o‘rtacha chek», «trend» savollariga. params: period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'forecast',
    description:
      'PROGNOZ: keyingi 7 va 30 kunda yangi buyurtmalar va tushum (oraliq bilan). «Keyingi oy qancha», ' +
      '«prognoz», «kutilayotgan tushum», «reja qilish uchun» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'anomalies',
    description:
      'G‘AYRIODDIY KUNLAR oxirgi 7 kunda: buyurtma/tushum/yuvish keskin kam yoki bekor qilish/qayta yuvish ' +
      'keskin ko‘p bo‘lgan kunlar (haftaning o‘sha kuni bilan solishtirilgan). «Qaysi kun yomon o‘tdi», ' +
      '«nega kecha kam», «g‘alati kun» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'workshop_analysis',
    description:
      'TSEX TAHLILI, har yuvish bo‘limi bo‘yicha oxirgi 30 kun: buyum turi tsexda o‘rtacha qancha turadi, ' +
      'yuvish/dazmol/qadoqlash navbatida va ishning o‘zida qancha vaqt o‘tadi, eng ko‘p kutiladigan ish, ' +
      'xodim ishda bo‘lmagan kunlar ta’siri va kimga ruxsat berish yordam beradi. «Nega sekin», ' +
      '«qaysi ishda kutib qolyapti», «bo‘lim nega tiqiladi», «tsexni qanday tezlashtiraman» savollariga. ' +
      'HOZIRGI navbat soni kerak bo‘lsa — ops_counts.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  // ─── Chuqurlashtirish: muammoning SABABI (kim, qaysi buyurtma, qaysi kun) ───
  {
    name: 'problem_orders',
    description:
      'Muddati o‘tgan ochiq buyurtmalar RO‘YXATI: raqam, bosqich, necha soat kechikkan, mijoz, xodim, ' +
      'oxirgi o‘zgarish. «Qaysi buyurtmalar kechikyapti», «qayerda qotgan» savollariga yoki kechikish topilganda.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'rewash_breakdown',
    description:
      'Qayta yuvish SABABLARI: sabab (dog‘, hid, chang…), xizmat va yuvuvchi kesimida, oxirgi 30 kun. ' +
      'Qayta yuvish yoki sifat muammosi topilganda.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'staff_performance',
    description:
      'Xodimlar samaradorligi: har xodim ishi, qayta yuvish %, o‘z vaqtida yetkazish %, buyurtma/bekor, ' +
      'yig‘gan pul. «Kim yaxshi/yomon ishlayapti», «xodimlarni solishtir» savollariga. params: period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'services_report',
    description:
      'Xizmatlar kesimi: har xizmat tushumi, ulushi, o‘rtacha narxi, qayta yuvish %. ' +
      '«Qaysi xizmat ko‘p pul keltiradi», «narxlar» savollariga. params: period.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'pnl_report',
    description:
      'Foyda va zarar: tushum, chiqim toifalari, foyda, marja, chegirma, kechish, bekor qilish zarari, ' +
      'kassa kamomadi. «Foyda qayerga ketyapti», «xarajat ko‘p» savollariga. params: period.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'cash_close_history',
    description:
      'Kassa farq bilan yopilgan kunlar: sana, kassa, summa, kim yopdi, sabab (30 kun). ' +
      'Kassa kamomadi topilganda yoki «kassadan pul yo‘qolyapti» savoliga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'lapsed_customers',
    description:
      'O‘z ritmidan kechikkan doimiy mijozlar (3+ buyurtma; odatdagi oralig‘idan 1,5 baravar ko‘p kelmagan) va ular keltirgan pul. ' +
      'Savdo kamayganda yoki «mijozlar ketyapti» savoliga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'vehicle_lookup',
    description:
      'Mashina jonli holati: davlat raqami yoki nom bo‘yicha (yoki butun avtopark). ' +
      'Yuryapti/to‘xtagan/signal yo‘q, tezlik, haydovchi, OXIRGI JOY (mahalla/ko‘cha yoki koordinata). ' +
      '«Mashina qayerda», «qayerda to‘xtagan», «85 A 650 AA», «Labo holati» savollariga. params.plateSearch.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'drivers_live',
    description:
      'Haydovchilar jonli holati: kim yo‘lda, nechta buyurtma, mashinasi; navbatdagi pool. ' +
      '«Kim yo‘lda», «haydovchilar qayerda», «logistika xarita» savollariga. params.onRoadOnly.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'warehouse_counts',
    description:
      'Ombor sonlari: qo‘yish navbati, javondagi zaxira, kechikkan/bugungi olib berish. ' +
      '«Omborda nechta», «omborga qo‘yish», «ombor kechikkan» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ],
  },
  {
    name: 'cashboxes_summary',
    description:
      'Kassalar qoldig‘i: har kassa/bank/karta balansi, kutilayotgan o‘tkazma, jami (ko‘rinadigan). ' +
      '«Kassada qancha», «kassalar balansi», «pul qayerda» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'attendance_today',
    description:
      'Bugungi davomat: kelgan, kechikkan, yo‘q, hali kelmagan; kechikkanlar ismi. ' +
      '«Kim kechikdi», «kim kelmadi», «davomat» savollariga. params.workDate (YYYY-MM-DD).',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'attendance_period',
    description:
      'Davomat TARIXI davr bo‘yicha (har xodim): ish kunlari, kechikishlar soni va daqiqasi, ' +
      'kelmagan kunlar, erta ketishlar. Bugungi holat emas — TABEL («Davomat» sahifasi bilan bir manba). ' +
      'params: period yoki dateFrom/dateTo (eng ko‘pi 62 kun, odatiy — oxirgi 30 kun). ' +
      '«Oyda kim necha marta kechikdi», «davomat tarixi», «kim ko‘p kelmadi» savollariga. ' +
      'Bitta kunlik holat — attendance_today.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'trips_summary',
    description:
      'Reyslar (safarlar) xulosasi BITTA KUN uchun: haydovchi bo‘yicha nechta safar, jami vaqti, ' +
      'ochiq safarlar soni (haydovchi ilovasidagi safar yozuvlaridan). ' +
      'params.workDate (YYYY-MM-DD, bo‘sh — bugun). «Bugun kim qancha safar qildi», «reyslar statistikasi» savollariga. ' +
      'Bitta mashinaning kuni (km, tezlik, to‘xtashlar) — vehicle_day.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'follow_ups_queue',
    description:
      'Qo‘ng‘iroqlar navbati: bugun/kechikkan/kelgusi soni va bir necha mijoz. ' +
      '«Qo‘ng‘iroqlar», «bugun kimga qo‘ng‘iroq», «sifat navbati» savollariga. ' +
      'params.followUpFilter (today|overdue|upcoming|all), followUpKind (sales|quality).',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'losses_open',
    description:
      'Topilmagan buyum ishlari: ochiq, muddati o‘tgan, yopilgan soni. ' +
      '«Topilmagan buyum», «yo‘qolgan gilam», «yo‘qotishlar» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'payroll_balances',
    description:
      'Xodim hisoblari: jami to‘lanishi kerak va eng katta qoldiqlar (top). ' +
      '«Kimga maosh», «xodimlar qarzi», «ish haqi qoldig‘i» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'salary_paid',
    description:
      'Davrda xodimlarga BERILGAN maosh (avans, hisob-kitob, xarajat qoplash): kimga qancha, necha marta. ' +
      '«Bu oy kimga qancha maosh berildi», «avans berildimi» savollariga. Qoldiq (to‘lanishi kerak) — payroll_balances.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'cash_handovers',
    description:
      'Davrdagi pul TOPSHIRISHLARI: xodim (haydovchi) yig‘ib kassada qabul qilingan to‘lovlar va kassalar orasidagi ' +
      'o‘tkazmalar (kim, qayerdan qayerga, qabul qilindimi). «Kassaga kim qancha topshirdi», «rahbarga pul berildimi» savollariga. ' +
      'Hali topshirilmagan pul — staff_cash_pending.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.TODAY,
  },
  {
    name: 'owner_money_summary',
    description:
      'Rahbar hisobi: qo‘ldagi pul, xodimlarga to‘lanishi kerak, zaxira, olish mumkin summa. ' +
      '«Olish mumkin», «bo‘sh pul», «rahbar hisobi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'staff_cash_pending',
    description:
      'Xodim (haydovchi) qo‘lidagi hali kassaga topshirilmagan pul: kimda qancha, nechta to‘lov. ' +
      '«Haydovchida qancha pul», «kim topshirmagan», «kutilayotgan topshirish» savollariga. ' +
      'Kassalar balansiga KIRMAYDI — alohida.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'ops_counts',
    description:
      'Tsex/ish doskasi: yuvish/qadoqlash navbati, ishlayotganlar, qayta yuvish/qotgan, ' +
      'shoshilinch/ochiq/tezkor, qabul/ombor sonlari. «Tsexda nechta», «qayer tiqilgan», ' +
      '«yuvish navbati» savollariga. Admin uchun tasks_summary o‘rniga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ],
  },
  {
    name: 'order_requests_queue',
    description:
      'Murojaatlar navbati — hamma kanal: Telegram bot, Instagram, JAVOBSIZ QO‘NG‘IROQ, operator yozgan. Ochiq va hozir ' +
      'qilinadigan soni, eng eskilari. «Murojaatlar», «javobsiz so‘rov», «javobsiz qo‘ng‘iroqlar», «telegram buyurtma» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'nearest_free_drivers',
    description:
      'Buyurtmaga eng yaqin BO‘SH haydovchilar (ETA/km). params.orderRef majburiy (#452). ' +
      '«Eng yaqin haydovchi», «kimni yuboray», «#452 ga haydovchi» savollariga. ' +
      'Biriktirish uchun assign_driver amali (tasdiq kartasi).',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'packaging_racks',
    description:
      'Qadoqlash javoni bandligi: har joyda nechta buyum (A1, A2…). ' +
      '«Javonda qayer to‘la», «A1 da nechta» savollariga. Ombor emas — tsexdagi javon.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ],
  },
  {
    name: 'readiness_status',
    description:
      'Ishga tayyorlik: to‘siqlar (kassir, xizmat, ish haqi rejasi, tarif), ko‘rib chiqish bandlari. ' +
      '«Nima sozlanmagan», «ishga tayyorlik», «kimning ish haqi yo‘q» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'quality_stats',
    description:
      'Sifat qo‘ng‘iroqlari NATIJASI: mamnun/neytral/norozi ulushi, navbat soni. ' +
      '«Nechta norozi», «sifat bahosi», «mijozlar mamnunmi» savollariga. ' +
      'Navbatning o‘zi — follow_ups_queue.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'rewash_open',
    description:
      'HOZIR ochiq qayta yuvish navbati: nechta buyum, qaysi buyurtmalar. ' +
      '«Hozir qayta yuvishda nechta» savoliga. Sabablar (30 kun) — rewash_breakdown.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.WASHER,
      UserRole.PACKAGER,
    ],
  },
  {
    name: 'subscription_status',
    description:
      'Korxona obunasi: holat, tugash sanasi, qolgan kun, ogohlantirish. ' +
      '«Obuna qachon tugaydi», «bloklanamizmi», «trial» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'services_catalog',
    description:
      'NARXLAR ro‘yxati: hamma faol xizmat, buyum turi bo‘yicha — oddiy, tezkor va joyida yuvish narxi, qo‘shimcha ishlar narxi. ' +
      '«Gilam yuvish narxi», «to‘shak qancha turadi», «3×4 gilam qancha bo‘ladi», «qaysi xizmatlar bor» savollariga. ' +
      'Tushum/ulush hisoboti — services_report; xodimning o‘z haqi — my_rates.',
    // Dala va tsex xodimi ham: buyurtma oynasida shu narxlarni ko'radi
    // (`GET /orders/form-data`), haydovchidan mijoz eshikda so'raydi.
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      ...FIELD_ROLES,
    ],
  },
  {
    name: 'incentives_progress',
    description:
      'Rag‘bat progressi: joriy davr o‘lchovi, keyingi pog‘ona, taxminiy mukofot. ' +
      '«Rag‘bat», «kim maqsadga yaqin», «bugungi bonus» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'my_staff_cash',
    description:
      'Xodimning O‘Z qo‘lidagi hali topshirilmagan pul va ochiq jarima/javobgarlik. ' +
      '«Menda qancha naqd», «mening pulim», «ochiq jarimam» savollariga.',
    allowedRoles: [
      UserRole.DRIVER,
      UserRole.ON_SITE_WASHER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.COMPANY_ADMIN,
    ],
  },
  {
    name: 'orders_search',
    description:
      'Buyurtmalarni FILTR bilan qidirish — «Buyurtmalar» ro‘yxatining o‘zi: jami soni va ro‘yxat (raqam, mijoz, holat, summa, ' +
      'qoldiq, muddat). params: orderStage (open | closed | all), orderStatus, orderType, urgentOnly, deadline (overdue | today), ' +
      'customerSearch (mijoz ismi/telefoni yoki buyurtma raqami), period yoki dateFrom/dateTo (YARATILGAN sana), limit. ' +
      'Kim nechta ochgani ham shu yerda: «bugun men nechta buyurtma ochdim», «kim ochgan» (period: today, orderStage: all, limit katta). ' +
      '«Bugun ochilgan buyurtmalar», «Sardorning ochiq buyurtmalari», «yuvishdagi buyurtmalar», «kecha yopilganlar» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      ...FIELD_ROLES,
    ],
  },
  {
    name: 'customer_history',
    description:
      'Bitta mijozning TARIXI: karta, qarzi va muddati, botdagi bahosi, buyurtmalari soni va oxirgi 10 tasi. ' +
      'params.customerSearch — ism yoki telefon. «Sardor qachon buyurtma bergan», «bu mijoz qancha buyurtma qilgan» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'order_timeline',
    description:
      'Bitta buyurtmaning TARIXI jurnaldan: kim, qachon, nima qildi (holat o‘tishlari, to‘lov, bekor qilish, sabablari). ' +
      'params.orderRef — raqam. «#12 ni kim yuvgan», «qachon qabul qilingan», «nega kechikdi», «kim bekor qildi» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'company_settings',
    description:
      'KORXONANING O‘Z sozlamalari: kim qaysi amalni qila oladi (tsexga qabul, ombor, shoshilinch, chiqim tasdiqlash …), ' +
      'tayyor bo‘lish muddatlari (standart/tezkor necha kun), quritish soati, joy maydonlari (majburiy/ixtiyoriy), ' +
      'tsexning ish kunlari va bayramlar, haydovchilarga taqsimlash usuli, yoqilgan modullar (davomat, QR yorliq, shartnoma). ' +
      '«Bizda …mi?», «kim qila oladi», «necha kunda tayyor bo‘ladi» savollariga — umumiy qo‘llanmadan ustun.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'staff_detail',
    description:
      'BITTA xodim: bajargan ishi, faol kunlari, qayta yuvish foizi, reyslar, o‘z vaqtida yetkazish; rahbarga — ish haqi ' +
      'va qoldig‘i. params.staffSearch — ism; period yoki dateFrom/dateTo (odatiy — shu oy). ' +
      '«Umid bu oy qancha ishladi», «Bekzodning natijasi», «Umidga qancha qarzmiz» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'audit_search',
    description:
      'NAZORAT JURNALI: kim, qachon, nimani nimadan nimaga o‘zgartirdi — xizmat narxlari, korxona sozlamalari, ' +
      'xodim ish haqi rejasi, mijoz kartasi, ichki qoidalar. params: auditArea (services | settings | payroll | ' +
      'customers | rules | company | all), staffSearch (kim qilgani — ism), period yoki dateFrom/dateTo (odatiy 30 kun). ' +
      '«Narxni kim o‘zgartirdi», «sozlamani kim almashtirdi», «Umidning stavkasi qachon o‘zgardi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'vehicle_day',
    description:
      'BITTA mashinaning bir KUNI: qancha km yurdi, nechta safar, kim haydadi (km bilan), dvigatel yoniq turgan vaqt, ' +
      'eng yuqori tezlik, 20 daqiqadan uzoq to‘xtashlar va buzilishlar (tezlik, ish vaqtidan tashqari, tracker uzilishi). ' +
      'params.plateSearch — raqam yoki nomi (majburiy), workDate YYYY-MM-DD (bo‘sh — bugun). ' +
      '«Labo kecha qancha yurdi», «Damas qayerda uzoq turdi», «kim haydadi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'sms_account',
    description:
      'SMS HISOBI: SMS balansi (so‘m), tarifdagi tekin SMS’dan qancha qolgani, shu oy ketmagan SMS’lar va bitta SMS narxi, ' +
      'reklama SMS’iga rozi mijozlar soni. «SMS balansim qancha», «nechta SMS qoldi», «nega SMS ketmayapti» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'promotions_report',
    description:
      'AKSIYALAR va BONUS natijasi: har aksiya (promokod, kanal bonusi, do‘st tavsiyasi) nechta buyurtma va yangi mijoz ' +
      'olib keldi, qancha chegirma berildi; bonus dasturi va mijozlarda turgan bonus. params.period (odatiy — shu oy). ' +
      '«Aksiya foyda beryaptimi», «promokodni necha kishi ishlatdi», «qancha bonus berdik» savollariga.',
    // Sozlanadigan huquq (`promotions_manage`) executor'da tekshiriladi.
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'sms_campaigns',
    description:
      'REKLAMA SMS jo‘natmalari natijasi: har jo‘natma nechta mijozga ketgan, yetib borgani, narxi va matndagi promokod ' +
      'bilan nechta buyurtma kelgani. «Oxirgi SMS reklamam natija berdimi», «SMS nechta odamga bordi» savollariga. ' +
      'SMS balansi va tekin SMS — sms_account; Instagram kabi reklama — ads_report.',
    // Sozlanadigan huquq (`promo_sms_send`) executor'da tekshiriladi.
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'announcements_report',
    description:
      'E‘LONLAR natijasi: Kabinet va botdagi har e‘lonni nechta mijoz ko‘rgan, tugmasini bosgan, murojaat va buyurtma ' +
      'qilgan, botda nechtasiga yetgan. «E‘lonimni nechta kishi ko‘rdi», «qaysi e‘lon buyurtma olib keldi» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN],
  },
  {
    name: 'complaints_open',
    description:
      'SHIKOYATLAR: hal qilinmaganlari (buyurtma, mijoz, sabab, mas’ul, qachondan beri) va davr sabablari. ' +
      'params: period yoki dateFrom/dateTo (odatiy 30 kun). «Ochiq shikoyatlar», «kim norozi», ' +
      '«nimadan shikoyat qilishyapti» savollariga. Baholar ulushi — quality_stats.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'my_tasks',
    description:
      'Xodimning O‘Z ISHLARI RO‘YXATI: haydovchi va joyida yuvuvchiga — qaysi buyurtma, qaysi hudud, soat nechada; ' +
      'yuvuvchi va qadoqlovchiga — qo‘lidagi va navbatda uni kutayotgan buyumlar. «Hozir nima qilay», «keyingi qayerga ' +
      'boraman», «bugungi ishlarim», «navbatimda nima bor» savollariga. Faqat SONI kerak bo‘lsa — tasks_summary.',
    allowedRoles: FIELD_ROLES,
  },
  {
    name: 'my_pay',
    description:
      'Xodimning O‘Z HISOBI: hozirgi qoldiq, davrda ishlab topgani, mukofot va jarima, qo‘lga berilgan pul (avans, oylik), ' +
      'hali yopilmagan ish puli, keyingi to‘lov kuni. «Qancha oyligim bor», «avans oldimmi», «maoshim qachon beriladi», ' +
      '«nega jarima yozildi» savollariga. params.period: thisMonth yoki lastMonth. Ish soni — my_work_stats; tarif — my_rates.',
    allowedRoles: PAID_STAFF,
  },
  {
    name: 'my_rates',
    description:
      'Xodimning O‘Z TARIFI: oylik yoki kunlik maoshi, har xizmat uchun m²/dona haqi, haydovchi va operator foizi. ' +
      '«1 m² gilam uchun qancha olaman», «necha foiz olaman», «maosh shartim qanday» savollariga.',
    allowedRoles: PAID_STAFF,
  },
  {
    name: 'my_attendance',
    description:
      'Xodimning O‘Z DAVOMATI: ish vaqti, bugun kelgani belgilanganmi, kechikish va kelmagan kunlari. ' +
      '«Bu oy necha marta kechikdim», «ishim soat nechada», «nechi kun ishladim» savollariga. Hamma xodim — attendance_period.',
    allowedRoles: PAID_STAFF,
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'my_rewash',
    description:
      'Xodimga QAYTGAN ishlar: qaysi buyum, sababi, jarima va bepul limit. «Nega ishim qaytdi», «qayta yuvish jarimam ' +
      'qancha» savollariga. params.period: thisMonth yoki lastMonth. Tsexdagi umumiy navbat — rewash_open.',
    allowedRoles: [UserRole.WASHER, UserRole.PACKAGER, UserRole.ON_SITE_WASHER],
  },
  {
    name: 'my_expenses',
    description:
      'Xodim O‘ZI yozgan chiqimlar: summa, holati (tasdiq kutmoqda, rad etilgan), o‘z pulidan to‘lagani qaytarilganmi. ' +
      '«Benzin pulim qaytdimi», «chiqimim tasdiqlandimi» savollariga.',
    allowedRoles: FIELD_ROLES,
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'my_vehicle',
    description:
      'Haydovchining O‘ZI: hozir qaysi mashina unga biriktirilgan va safari qaysi holatda (yo‘lda, to‘xtagan, qaytyapti). ' +
      '«Qaysi mashinadaman», «safarim boshlanganmi» savollariga.',
    allowedRoles: [UserRole.DRIVER],
  },
  {
    name: 'my_leads',
    description:
      'Operator yoki menejerning O‘Z MUROJAATLARI natijasi: nechtasini olgan, nechta odam bilan gaplashgan, nechtasi buyurtma ' +
      'bo‘lgan, javob tezligi, o‘tkazib yuborgan qayta qo‘ng‘iroqlari, jamoa o‘rtachasi. «Nechta murojaatim buyurtma bo‘ldi», ' +
      '«natijam qanday» savollariga. Hamma operatorlar — lead_results.',
    allowedRoles: [UserRole.OPERATOR, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'order_items',
    description:
      'Buyurtma ICHIDAGI BUYUMLAR: nechta, turi, o‘lchami, har birining holati, joyi (qabul, quritish, javon), kim yuvgan va ' +
      'qadoqlagan, buyurtma izohi. params.orderRef majburiy. «№ 12 da nechta gilam», «o‘lchami qancha», «gilam qaysi javonda» ' +
      'savollariga. Summa, to‘lov va umumiy holat — order_lookup.',
    allowedRoles: [...PAID_STAFF, UserRole.COMPANY_ADMIN],
  },
  {
    name: 'calls_report',
    description:
      'TELEFON QO‘NG‘IROQLARI soni: kelgan, javob berilgan, javobsiz, biz qilgan; oxirgi javobsizlar. ' +
      '«Bugun nechta qo‘ng‘iroq bo‘ldi», «nechtasiga javob berilmadi» savollariga (odatiy — bugun). ' +
      'Hali hal qilinmagan javobsizlar — order_requests_queue; rejalashtirilgan qo‘ng‘iroqlar — follow_ups_queue.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
    defaultPeriod: DateRangePeriod.TODAY,
  },
  {
    name: 'staff_list',
    description:
      'XODIMLAR RO‘YXATI: kim qaysi lavozimda ishlaydi, nechta. «Nechta yuvuvchimiz bor», «haydovchilar kimlar» ' +
      'savollariga. params.staffSearch ixtiyoriy. Bitta xodim natijasi — staff_detail; bugun kim keldi — attendance_today.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'day_plan',
    description:
      'BIR KUNNING REJASI: shu kunga kelishilgan olib kelish, yetkazish va joyiga borishlar — nechta, qaysi buyurtma, soati, ' +
      'haydovchisi, qaysi biri hali hech kimga berilmagan. params.workDate YYYY-MM-DD (bo‘sh — bugun; ERTANGI kun ham bo‘ladi). ' +
      '«Ertaga nechta yetkazish bor», «bugun kimga borish kerak», «dushanbaga nima reja» savollariga.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      // Faqat O'ZINING rejasi (`dayPlan`).
      UserRole.DRIVER,
      UserRole.ON_SITE_WASHER,
    ],
  },
  {
    name: 'cash_day',
    description:
      'KASSA YOPILISHI bir kun bo‘yicha: qaysi kassa yopilgan, kim yopgan, sanalgan pul, farq va sababi; oxirgi 7 kunda ' +
      'yopilmay qolganlari. params.workDate (bo‘sh — bugun). «Bugun kassa yopildimi», «kecha kassada farq chiqdimi» savollariga. ' +
      'Bir oylik farqlar — cash_close_history; hozirgi qoldiq — cashboxes_summary.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
  },
  {
    name: 'ads_report',
    description:
      'REKLAMALAR natijasi: har reklama (Instagram, Telegram …) nechta murojaat va yangi mijoz olib keldi, ularning buyurtmalari summasi, sarflangan pul, ' +
      'bitta yangi mijoz narxi; reklamasiz kelganlar bilan solishtirish. «Qaysi reklama foyda beryapti», «reklamaga qancha ketdi» ' +
      'savollariga. Promokod va bonus — promotions_report; kanallar bo‘yicha murojaat — lead_results.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
    defaultPeriod: DateRangePeriod.LAST30,
  },
  {
    name: 'approvals_pending',
    description:
      'MENDAN QAROR KUTAYOTGAN ISHLAR, hammasi bitta javobda: chiqim tasdig‘i, kechish so‘rovlari, kassaga qabul qilinmagan ' +
      'to‘lovlar, kassalararo o‘tkazma, shubhali davomat, mashina so‘rovi, haydovchi qaytarmoqchi bo‘lgan buyurtma. ' +
      '«Mendan nima kutilyapti», «nimani tasdiqlashim kerak», «kutayotgan so‘rovlar bormi» savollariga. ' +
      'Faqat so‘ragan xodim huquqi yetadiganlari chiqadi.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'ready_orders',
    description:
      'TAYYOR BUYURTMALAR: qadoqlangan, lekin mijoz bilan yetkazish vaqti hali kelishilmaganlar (kimga qo‘ng‘iroq qilish kerak, ' +
      'necha kundan beri tayyor, olinadigan pul), vaqti kelishilganlar soni. «Nima tayyor», «kimga tayyor deb aytish kerak», ' +
      '«yetkazib bersak bo‘ladigan buyurtmalar» savollariga. Ma’lum kun rejasi — day_plan.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'workshop_now',
    description:
      'TSEXDA HOZIR KIM NIMA QILYAPTI: har xodim qo‘lidagi buyum va qachondan beri, navbat, quriyotgan va tayyor buyumlar soni. ' +
      '«Kim nima yuvyapti», «Umid hozir nima qilyapti», «hozir kim band» savollariga. Nega sekinligi — workshop_analysis; ' +
      'faqat sonlar — ops_counts.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER, UserRole.OPERATOR],
  },
  {
    name: 'customer_bonus',
    description:
      'BITTA MIJOZNING BONUSI: hozirgi qoldiq, qachon yonadi, qaysi buyurtmada ishlatgan, sovg‘alari. params.customerSearch ' +
      'majburiy (ism yoki telefon). «Karimovaning bonusi qancha», «mijoz bonusdan foydalana oladimi» savollariga. ' +
      'Hamma mijozlardagi bonus jami — promotions_report.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'staff_penalties',
    description:
      'XODIMLARGA YOZILGAN JARIMALAR: kimga, qancha, nega, qaysi buyurtma uchun; xodim bo‘yicha jami. params: period yoki ' +
      'dateFrom/dateTo (odatiy — shu oy), staffSearch ixtiyoriy. «Kimga jarima yozildi», «Umid nega jarima oldi» savollariga. ' +
      'Xodimning O‘Z jarimasi — my_pay.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER],
    defaultPeriod: DateRangePeriod.THIS_MONTH,
  },
  {
    name: 'orders_by_month',
    description:
      'OYLAR BO‘YICHA buyurtmalar (oxirgi 12 oy): har oyda nechta ochilgan, shundan yopilgan va bekor bo‘lgan, yangi mijozlar. ' +
      '«Oylar bo‘yicha ko‘rsat», «qaysi oyda eng ko‘p buyurtma», «bu yil har oy nechta bo‘ldi», «mavsum qachon» savollariga.',
    allowedRoles: [UserRole.COMPANY_ADMIN, UserRole.MANAGER],
  },
  {
    name: 'my_recent_actions',
    description:
      'Savol bergan xodim AI kartasi orqali oxirgi 24 soatda TASDIQLAB BAJARGAN amallar (buyurtma ochish, bekor qilish, chiqim, ' +
      'to‘lov, murojaat natijasi) va korxonada eng OXIRGI OCHILGAN buyurtmalar: raqami, mijoz, holati, qachon. «Buyurtma ' +
      'yaratildimi», «hozir ochgan buyurtmam qani», «saqlandimi», «oxirgi buyurtma raqami» savollariga. ' +
      'NECHTA buyurtma ochgani uchun EMAS (ekranda ochilganlari kirmaydi) — orders_search.',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
    ],
  },
  {
    name: 'my_alerts',
    description:
      'Xodimning O‘ZI AI orqali qo‘ygan, hali ochiq ESLATMALAR va KUZATUVLAR (buyurtma kuzatuvi, ' +
      'ko‘rsatkich kuzatuvi): nima, qachon. «Qanday eslatmalarim bor», «nimani kuzatyapman», ' +
      '«kuzatuvlarim» savollariga. Shu ro‘yxat AI oynasida ham bor: tepadagi soat belgisi → «Eslatmalar».',
    allowedRoles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.CASHIER,
      UserRole.DRIVER,
      UserRole.WASHER,
      UserRole.PACKAGER,
      UserRole.ON_SITE_WASHER,
    ],
  },
];

export function toolsForRole(role: UserRole): AssistantToolDefinition[] {
  return ASSISTANT_TOOL_DEFINITIONS.filter((t) =>
    t.allowedRoles.includes(role),
  );
}
