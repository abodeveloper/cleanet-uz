/**
 * Qaysi holatda QAYSI rasm chiqadi — bitta sof joyda.
 *
 * Rasm ekrandagi vaziyatni aytadi, shuning uchun u HAQIQATGA mos bo'lishi
 * shart (foydalanuvchi bilan kelishilgan, 2026-11-19): «kun tugadi» rasmi
 * bugun hech narsa qilmagan haydovchiga chiqmaydi, «hammasi yuvildi» rasmi
 * bugun hech narsa yuvilmagan sexga chiqmaydi, oy esa faqat kechqurun.
 * Rasm qo'shadigan yangi joy yozsang, qarorni shu yerga qo'sh.
 */

export const SCENES = [
  'dutyStart',
  'noWork',
  'dayDone',
  'returning',
  'vanLoaded',
  'pauseFuel',
  'pauseLunch',
  'pauseRepair',
  'pauseOther',
  'washDone',
  'washIdle',
  'storageFull',
  'storageEmpty',
  'customerReceived',
  'customerWashing',
  'customerOnWay',
  'customerReady',
  'customerDone',
  'empty',
  'ordersEmpty',
  'requestsEmpty',
  'messagesEmpty',
  'customersEmpty',
  'moneyEmpty',
  'staffEmpty',
  'vehiclesEmpty',
  'lossesEmpty',
  'rewashEmpty',
  'reportsEmpty',
  'companiesEmpty',
  'rewardsEmpty',
  'expensesEmpty',
  'incomeEmpty',
  'cashboxEmpty',
  'payrollEmpty',
  'debtsEmpty',
  'handoverEmpty',
  'callsEmpty',
  'qualityEmpty',
  'complaintsEmpty',
  'pickItem',
  'pickChat',
  'attendanceEmpty',
  'auditEmpty',
  'servicesEmpty',
  'rulesEmpty',
  'heroOwner',
  'heroOperator',
  'heroCashier',
  'heroDriver',
  'heroWasher',
  'heroOnSite',
  'heroPackager',
  'heroPlatform',
  'smsNoText',
  'smsModeration',
  'smsNoConsent',
  'smsNoCampaigns',
  'searchEmpty',
  'notFound',
  'mapEmpty',
] as const;

export type SceneName = (typeof SCENES)[number];

/** Toshkent soati — brauzer mintaqasiga qaramaydi. */
export function tashkentHour(now: Date = new Date()): number {
  const h = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    hourCycle: 'h23',
    timeZone: 'Asia/Tashkent',
  }).format(now);
  return Number(h) % 24;
}

/** Kechqurun / tun — osmonda oy, aks holda quyosh. */
export function isEvening(now: Date = new Date()): boolean {
  const h = tashkentHour(now);
  return h >= 18 || h < 5;
}

/**
 * Haydovchi «Hozir» ekrani bo'sh bo'lganda. Kun TUGADI — faqat ish kuni
 * ochiq, manzil va mashinada yuk qolmagan VA bugun kamida bitta ish
 * bajarilgan bo'lsa. Hali hech narsa qilmagan haydovchiga bu yolg'on bo'lardi.
 */
export function driverIdleScene(opts: {
  dutyActive: boolean;
  /** Ish kuni bugun «Ishni tugatish» bilan yopilgan. */
  dutyEnded: boolean;
  dayDone: boolean;
  doneToday: number;
}): SceneName {
  if (!opts.dutyActive) return opts.dutyEnded && opts.doneToday > 0 ? 'dayDone' : 'dutyStart';
  if (opts.dayDone && opts.doneToday > 0) return 'dayDone';
  return 'noWork';
}

/**
 * Manzil yo'q, lekin mashinada gilam bor (masalan kechadan qolgan yoki sexga
 * topshirilishi kerak) — bo'sh mashina rasmi yolg'on bo'lardi.
 */
export function driverVanScene(vanCount: number): SceneName | null {
  return vanCount > 0 ? 'vanLoaded' : null;
}

const PAUSE_SCENE: Record<string, SceneName> = {
  fuel: 'pauseFuel',
  lunch: 'pauseLunch',
  repair: 'pauseRepair',
  other: 'pauseOther',
};

/** To'xtash sababi rasmni tanlaydi; noma'lum sabab — umumiy (soat). */
export function pauseScene(reason: string | null | undefined): SceneName {
  return PAUSE_SCENE[reason ?? ''] ?? 'pauseOther';
}

/** Yuvish navbati bo'sh: bugun yuvilgan bo'lsa toza gilam, aks holda bo'sh ip. */
export function washQueueScene(doneToday: number | null | undefined): SceneName {
  return (doneToday ?? 0) > 0 ? 'washDone' : 'washIdle';
}

/**
 * Ombor bo'limlari bo'sh bo'lganda. «Omborga qo'yish» navbati bo'sh-u
 * omborda buyum bor — to'la javon; ombor ham bo'sh — bo'sh javon.
 */
export function storageScene(
  section: 'pending_storage' | 'in_storage',
  inStorage: number | null | undefined,
): SceneName {
  if (section === 'pending_storage' && (inStorage ?? 0) > 0) return 'storageFull';
  return 'storageEmpty';
}

/** Mijoz Kabinetidagi bosqichni ko'rsatadigan holatlar — bot bosqichlari bilan bir xil. */
const CUSTOMER_WASHING = ['pending_intake', 'queued', 'washing', 'washed', 'packaging'];
const CUSTOMER_READY = ['packaged', 'pending_storage', 'in_storage', 'ready_for_delivery'];

/**
 * Mijoz buyurtmasining rasmi (Kabinet) — HAR bosqichning o'z sahnasi
 * (2026-11-22, foydalanuvchi bilan kelishilgan). Faqat sex oqimida: joyida
 * yuvishda usta mijoz uyida ishlaydi, mashina va sex rasmi yolg'on bo'lardi
 * (yakunlangani bundan mustasno — «topshirildi» ikkalasida ham rost).
 * Bekor qilingan buyurtmada rasm yo'q.
 */
export function customerScene(order: {
  status: string;
  fulfillmentMode: string;
}): SceneName | null {
  if (order.status === 'cancelled') return null;
  if (order.status === 'completed') return 'customerDone';
  if (order.fulfillmentMode !== 'workshop') return null;
  if (order.status === 'pending') return 'customerReceived';
  // Haydovchi yo'lda (olib ketishga) yoki gilam mashinada — ikkalasida mashina.
  if (order.status === 'in_transit' || order.status === 'out_for_delivery') return 'customerOnWay';
  if (CUSTOMER_WASHING.includes(order.status)) return 'customerWashing';
  if (CUSTOMER_READY.includes(order.status)) return 'customerReady';
  return null;
}

/**
 * Sahifa SOHASI — bo'sh holat rasmi sahifa vazifasidan kelib chiqadi
 * (foydalanuvchi: «hamma joyda bir xil savat — sahifadan, vazifadan kelib
 * chiqib qilish kerak»). Manzildan aniqlanadi, shuning uchun 60+ bo'sh holat
 * birma-bir o'zgartirilmaydi; o'ziga xos holat `scene` bilan beradi.
 */
export const EMPTY_DOMAINS = [
  'orders',
  'requests',
  'calls',
  'quality',
  'complaints',
  'customers',
  'expenses',
  'income',
  'cashbox',
  'payroll',
  'debts',
  'handover',
  'money',
  'staff',
  'attendance',
  'vehicles',
  'losses',
  'rewash',
  'reports',
  'audit',
  'companies',
  'rewards',
  'services',
  'rules',
  'sms',
  'general',
] as const;
export type EmptyDomain = (typeof EMPTY_DOMAINS)[number];

/**
 * Sahifa → soha. Har PUL sahifasi o'z vazifasi bilan (foydalanuvchi: «Chiqim
 * ham, kassa ham, maosh ham bir xil hamyon — sahifadan kelib chiqilmagan»).
 * Uzunroq prefiks avval: `/finance/audit` — jurnal, `/finance` — pul.
 */
const DOMAIN_PREFIXES: [string, EmptyDomain][] = [
  ['/finance/audit', 'audit'],
  ['/finance/expenses', 'expenses'],
  ['/finance/income', 'income'],
  ['/reports/cash-flow', 'income'],
  ['/finance/cashboxes', 'cashbox'],
  ['/finance/cash-close', 'cashbox'],
  ['/finance/closed-days', 'cashbox'],
  ['/reports/cash-closes', 'cashbox'],
  ['/finance/ledger', 'cashbox'],
  ['/finance/owner', 'money'],
  ['/finance/waiver-requests', 'debts'],
  ['/finance/waivers', 'debts'],
  ['/debtors', 'debts'],
  ['/payroll', 'payroll'],
  ['/my-pay', 'payroll'],
  ['/my-account', 'payroll'],
  ['/my-penalties', 'payroll'],
  ['/cash-handover', 'handover'],
  ['/my-cash', 'handover'],
  ['/finance', 'money'],
  ['/order-requests', 'requests'],
  ['/conversations', 'requests'],
  ['/bot-conversations', 'requests'],
  // «Sifat nazorati» — har bo'lim O'Z rasmi (rahbar: «hamma joyda bir xil
  // garnitura — sahifa nimani ko'rsatishidan kelib chiqilmagan»).
  ['/follow-ups/complaints', 'complaints'],
  ['/follow-ups/quality-history', 'reports'],
  ['/follow-ups/quality', 'quality'],
  ['/follow-ups', 'calls'],
  ['/returned-orders', 'orders'],
  ['/ready-orders', 'orders'],
  ['/orders', 'orders'],
  ['/intake', 'orders'],
  ['/dispatch', 'orders'],
  ['/tasks', 'orders'],
  ['/my-work', 'orders'],
  ['/workshop', 'orders'],
  ['/workflow', 'orders'],
  ['/operations', 'orders'],
  ['/failed-visits', 'orders'],
  ['/announcements', 'customers'],
  ['/articles', 'customers'],
  // SMS xabarnoma — o'z rasmlari (rahbar 2026-11-30: «hamma joyda ikki mijoz»).
  ['/promo-sms', 'sms'],
  ['/sms', 'sms'],
  ['/promotions', 'customers'],
  ['/customers', 'customers'],
  ['/users', 'staff'],
  ['/attendance', 'attendance'],
  ['/vehicles', 'vehicles'],
  ['/losses', 'losses'],
  ['/rewash', 'rewash'],
  ['/my-reports', 'reports'],
  ['/my-stats', 'reports'],
  ['/reports', 'reports'],
  ['/insights', 'reports'],
  ['/customer-results', 'reports'],
  ['/audit', 'audit'],
  ['/security', 'audit'],
  ['/platform/audit', 'audit'],
  ['/platform/outbox', 'audit'],
  ['/platform', 'companies'],
  ['/companies', 'companies'],
  ['/incentives', 'rewards'],
  ['/services', 'services'],
  ['/rules', 'rules'],
];

export function emptyDomainFor(pathname: string): EmptyDomain {
  for (const [prefix, domain] of DOMAIN_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) return domain;
  }
  return 'general';
}

const DOMAIN_SCENE: Record<EmptyDomain, SceneName> = {
  orders: 'ordersEmpty',
  requests: 'requestsEmpty',
  calls: 'callsEmpty',
  quality: 'qualityEmpty',
  complaints: 'complaintsEmpty',
  customers: 'customersEmpty',
  expenses: 'expensesEmpty',
  income: 'incomeEmpty',
  cashbox: 'cashboxEmpty',
  payroll: 'payrollEmpty',
  debts: 'debtsEmpty',
  handover: 'handoverEmpty',
  money: 'moneyEmpty',
  staff: 'staffEmpty',
  attendance: 'attendanceEmpty',
  vehicles: 'vehiclesEmpty',
  losses: 'lossesEmpty',
  rewash: 'rewashEmpty',
  reports: 'reportsEmpty',
  audit: 'auditEmpty',
  companies: 'companiesEmpty',
  rewards: 'rewardsEmpty',
  services: 'servicesEmpty',
  rules: 'rulesEmpty',
  sms: 'smsNoText',
  general: 'empty',
};

export function emptySceneForDomain(domain: EmptyDomain): SceneName {
  return DOMAIN_SCENE[domain];
}

/**
 * SMS xabarnoma bo'sh holati — nima YETISHMAYOTGANINI ko'rsatadi, sahifa
 * manzilini emas (rahbar 2026-11-30: «rasmlar voqelikka mos emas, hammasi bir
 * xil»). Tartib — jo'natmagacha yo'l: matn yo'q → matn tekshiruvda → rozi
 * mijoz yo'q → hammasi tayyor, faqat jo'natma yo'q.
 */
export function promoSmsEmptyScene(input: {
  texts: number;
  approved: number;
  consented: number;
}): SceneName {
  if (input.texts === 0) return 'smsNoText';
  if (input.approved === 0) return 'smsModeration';
  if (input.consented === 0) return 'smsNoConsent';
  return 'smsNoCampaigns';
}
