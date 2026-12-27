import { UserRole } from '../../../common/enums';
import { sanitizePromptText } from './assistant-message.util';
import type {
  AssistantDataToolName,
  AssistantNavLink,
  AssistantToolResult,
} from './assistant-tool.types';

const ALL_COMPANY: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

const ADMIN_OP_CASH: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
  UserRole.CASHIER,
];

const ADMIN_CASH: UserRole[] = [UserRole.COMPANY_ADMIN, UserRole.CASHIER];
const ADMIN_OP: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
];
const ADMIN_MANAGER: UserRole[] = [UserRole.COMPANY_ADMIN, UserRole.MANAGER];
/** Xodimlar statistikasi — kassirda ham bor (u xodimga pul beradi). */
const ADMIN_MANAGER_CASHIER: UserRole[] = [...ADMIN_MANAGER, UserRole.CASHIER];
const FIELD: UserRole[] = [
  UserRole.DRIVER,
  UserRole.WASHER,
  UserRole.PACKAGER,
  UserRole.ON_SITE_WASHER,
];

type PageDef = { href: string; label: string; roles: UserRole[] };

const PAGES: PageDef[] = [
  {
    href: '/',
    label: 'Bosh sahifa',
    roles: [...ALL_COMPANY, UserRole.SUPER_ADMIN],
  },
  // Biznes tahlili: topilmalar, ko'rsatkichlar (menejerda pulsiz).
  { href: '/insights', label: 'Tahlil', roles: ADMIN_MANAGER },
  { href: '/orders', label: 'Buyurtmalar', roles: ALL_COMPANY },
  // Mijoz botidan kelgan buyurtma so'rovlari (korxona botda buyurtma
  // qabulini o'chirsa menyuda yo'q — server ro'yxati shunga qaraydi).
  // Menyuda «Murojaatlar» guruhi: rahbar va menejerda uch sahifa (2026-12-26),
  // operatorda ikkitasi — «Umumiy holat» nazorat (2026-12-27).
  {
    href: '/order-requests/overview',
    label: 'Umumiy holat',
    roles: ADMIN_MANAGER,
  },
  {
    href: '/order-requests',
    label: 'Suhbatlar',
    roles: [...ADMIN_MANAGER, UserRole.OPERATOR],
  },
  {
    href: '/order-requests/stages',
    label: 'Bosqichlar',
    roles: [...ADMIN_MANAGER, UserRole.OPERATOR],
  },
  { href: '/debtors', label: 'Qarzdorlar', roles: ADMIN_CASH },
  { href: '/tasks', label: 'Hozir', roles: [UserRole.DRIVER] },
  { href: '/tasks/plan', label: 'Reja', roles: [UserRole.DRIVER] },
  {
    href: '/tasks',
    label: 'Mening vazifalarim',
    roles: [UserRole.ON_SITE_WASHER],
  },
  {
    href: '/intake',
    label: 'Tsexga qabul',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.PACKAGER,
      UserRole.WASHER,
    ],
  },
  {
    href: '/returned-orders',
    label: 'Qaytgan buyurtmalar',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.PACKAGER,
      UserRole.WASHER,
    ],
  },
  {
    href: '/ready-orders',
    label: 'Tayyor buyurtmalar',
    roles: ADMIN_OP,
  },
  {
    href: '/dispatch',
    label: 'Tsexdan berish',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.PACKAGER,
      UserRole.WASHER,
    ],
  },
  {
    href: '/warehouse',
    label: 'Ombor',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ],
  },
  {
    href: '/workshop/wash',
    label: 'Yuvish',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.WASHER,
    ],
  },
  {
    href: '/workshop/works',
    label: 'Qo‘shimcha ishlar',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.WASHER,
      UserRole.PACKAGER,
    ],
  },
  {
    href: '/workshop/pack',
    label: 'Qadoqlash',
    roles: [
      UserRole.COMPANY_ADMIN,
      UserRole.MANAGER,
      UserRole.OPERATOR,
      UserRole.PACKAGER,
    ],
  },
  {
    href: '/operations/logistics',
    label: 'Haydovchilar',
    roles: ADMIN_OP,
  },
  { href: '/operations/logistics/map', label: 'Xarita', roles: ADMIN_OP },
  { href: '/vehicles', label: 'Mashinalar', roles: ADMIN_OP },
  { href: '/finance/income', label: 'Kirim', roles: ADMIN_CASH },
  {
    href: '/finance/expenses',
    label: 'Chiqim',
    roles: [UserRole.COMPANY_ADMIN, UserRole.CASHIER, ...FIELD],
  },
  { href: '/cash-handover', label: "To'lov qabul qilish", roles: ADMIN_CASH },
  { href: '/finance/waivers', label: 'Kechishlar', roles: ADMIN_CASH },
  { href: '/finance/cash-close', label: 'Kunlik yopish', roles: ADMIN_CASH },
  { href: '/finance/closed-days', label: 'Yopilgan kunlar', roles: ADMIN_CASH },
  { href: '/finance/cashboxes', label: 'Kassalar', roles: ADMIN_CASH },
  {
    href: '/finance/owner',
    label: 'Rahbar hisobi',
    roles: [UserRole.COMPANY_ADMIN],
  },
  { href: '/payroll/payday', label: 'Maosh berish', roles: ADMIN_CASH },
  { href: '/payroll', label: 'Ish haqi varaqalari', roles: ADMIN_CASH },
  {
    href: '/payroll/accounts',
    label: 'Xodim hisoblari',
    roles: ADMIN_CASH,
  },
  { href: '/incentives', label: 'Rag‘batlar', roles: ADMIN_CASH },
  { href: '/rewash', label: 'Qayta yuvish', roles: ADMIN_CASH },
  {
    href: '/reports/services',
    label: 'Xizmatlar hisoboti',
    roles: ADMIN_MANAGER,
  },
  {
    href: '/reports/workforce',
    label: 'Xodimlar hisoboti',
    roles: ADMIN_MANAGER_CASHIER,
  },
  { href: '/customers', label: 'Mijozlar', roles: ADMIN_OP_CASH },
  { href: '/services', label: 'Xizmatlar', roles: [UserRole.COMPANY_ADMIN] },
  { href: '/workshop/overview', label: 'Umumiy', roles: ADMIN_OP },
  {
    href: '/workshop/items',
    label: 'Buyumlar',
    roles: [...ADMIN_OP, UserRole.WASHER, UserRole.PACKAGER],
  },
  {
    href: '/workshop/places',
    label: 'Joylar',
    roles: [...ADMIN_OP, UserRole.WASHER, UserRole.PACKAGER],
  },
  {
    href: '/workshop/lines',
    label: 'Tsex sozlamalari',
    roles: [UserRole.COMPANY_ADMIN],
  },
  { href: '/users', label: 'Xodimlar', roles: [UserRole.COMPANY_ADMIN] },
  { href: '/audit', label: 'Nazorat jurnali', roles: [UserRole.COMPANY_ADMIN] },
  {
    href: '/follow-ups/quality',
    label: 'Baho va shikoyatlar',
    roles: ADMIN_OP,
  },
  { href: '/follow-ups/telephony', label: 'Telefoniya', roles: ADMIN_OP },
  {
    href: '/reports/overview',
    label: 'Hisobot',
    roles: ADMIN_MANAGER,
  },
  {
    href: '/reports/orders',
    label: 'Buyurtmalar hisoboti',
    roles: ADMIN_MANAGER,
  },
  // «Hisobotlar» ichida (2026-12-23 gacha «Mijozlar bilan ishlash → Natijalar»).
  {
    href: '/customer-results',
    label: 'Murojaatlar bo‘yicha',
    roles: ADMIN_MANAGER,
  },
  { href: '/reports/ratings', label: 'Baholar bo‘yicha', roles: ADMIN_MANAGER },
  { href: '/reports/marketing', label: 'Reklama', roles: ADMIN_MANAGER },
  {
    href: '/announcements',
    label: "E'lonlar",
    roles: [UserRole.COMPANY_ADMIN],
  },
  { href: '/articles', label: 'Maqolalar', roles: [UserRole.COMPANY_ADMIN] },
  // «Marketing → SMS» — ochiladigan menyu, uch sahifa.
  { href: '/sms', label: 'SMS → Hisob', roles: [UserRole.COMPANY_ADMIN] },
  {
    href: '/promo-sms',
    label: 'SMS → Xabarnomalar',
    roles: [UserRole.COMPANY_ADMIN],
  },
  {
    href: '/sms/auto',
    label: 'SMS → Avtomatik xabarlar',
    roles: [UserRole.COMPANY_ADMIN],
  },
  // Sozlanadigan huquq (`promotions_manage`, default faqat rahbar) — rol
  // ro'yxati huquq BERILISHI mumkin bo'lganlar; sahifaning o'zi tekshiradi.
  { href: '/promotions', label: 'Aksiyalar', roles: ADMIN_OP },
  { href: '/promotions/bonus', label: 'Bonus', roles: ADMIN_OP },
  {
    href: '/reports/finance',
    label: 'Foyda va zarar',
    roles: [UserRole.COMPANY_ADMIN],
  },
  {
    href: '/reports/cash-flow',
    label: 'Pul harakati',
    roles: [UserRole.COMPANY_ADMIN],
  },
  // Shaxsiy sahifalar — IKKITA: «Hisobim» (pul: qoldiq, tarix, jarimalar,
  // tarif) va «Natijalarim» (bajarilgan ishlar + statistika). Eski /my-pay,
  // /my-penalties, /my-stats saytda shu ikkisiga yo'naltiriladi.
  {
    href: '/my-work',
    label: 'Natijalarim',
    roles: [...FIELD, UserRole.MANAGER, UserRole.OPERATOR, UserRole.CASHIER],
  },
  {
    href: '/my-cash',
    label: 'Kassaga topshirish',
    roles: [UserRole.DRIVER, UserRole.ON_SITE_WASHER],
  },
  {
    href: '/my-account',
    label: 'Hisobim',
    roles: [...FIELD, UserRole.MANAGER, UserRole.OPERATOR, UserRole.CASHIER],
  },
  // DIQQAT: /my-reports bu yerda YO‘Q — u marshrut sifatida ochiladi, lekin
  // hech kimning menyusida turmaydi. Menyuda yo‘q sahifani AI aytmasligi kerak.
  { href: '/rules', label: 'Tartib-qoidalar', roles: ALL_COMPANY },
  // Davomat — korxona modulni yoqqan bo'lsa hamma rolda (xodim o'zinikini
  // belgilaydi va ko'radi; rahbar va menejer — kun taxtasi va tabel).
  { href: '/attendance', label: 'Davomat', roles: ALL_COMPANY },
  // Yo'qotish ishlari — sozlanadigan amal (`loss_resolve`). Zaxira
  // lug'atda SOZLAMADA TANLASH MUMKIN bo'lgan rollar turadi (default
  // faqat rahbar): server har bir yo'lni baribir qayta tekshiradi.
  {
    href: '/losses',
    label: 'Topilmagan buyumlar',
    roles: [UserRole.COMPANY_ADMIN, UserRole.OPERATOR, UserRole.CASHIER],
  },
  // Faqat rahbar va platforma: xodimning shaxsiy sozlamalari (profil, parol,
  // qurilmalar, Telegram) menyuda emas, o'ng tepadagi ism menyusida.
  {
    href: '/settings',
    label: 'Sozlamalar',
    roles: [UserRole.COMPANY_ADMIN, UserRole.SUPER_ADMIN],
  },
  { href: '/companies', label: 'Korxonalar', roles: [UserRole.SUPER_ADMIN] },
  {
    href: '/platform/billing',
    label: 'Tariflar va obuna',
    roles: [UserRole.SUPER_ADMIN],
  },
  {
    href: '/platform/sms',
    label: 'SMS xizmati',
    roles: [UserRole.SUPER_ADMIN],
  },
  {
    href: '/platform/ai',
    label: 'AI nazorat',
    roles: [UserRole.SUPER_ADMIN],
  },
  {
    href: '/platform/audit',
    label: 'Platforma jurnali',
    roles: [UserRole.SUPER_ADMIN],
  },
  // «Hodisa navbati» (/platform/outbox) menyuda yo'q (2026-12-05) — lug'atda
  // ham yo'q; havolasi pastdagi xaritada qoladi, sahifa jurnaldan ochiladi.
];

const TOOL_PAGES: Partial<Record<AssistantDataToolName, string[]>> = {
  dashboard_summary: ['/'],
  finance_summary: ['/finance/income', '/finance/expenses'],
  overview_stats: ['/reports/overview'],
  orders_report: ['/reports/orders', '/orders'],
  my_work_stats: ['/my-work'],
  tasks_summary: ['/tasks', '/ready-orders'],
  order_lookup: ['/orders'],
  orders_search: ['/orders'],
  order_timeline: ['/orders'],
  customer_history: ['/customers'],
  staff_detail: ['/users'],
  company_settings: ['/settings'],
  audit_search: ['/audit/settings', '/audit/customers'],
  vehicle_day: ['/vehicles'],
  debtors_summary: ['/debtors'],
  debtors_top: ['/debtors'],
  customer_debt_search: ['/debtors', '/customers'],
  customer_lookup: ['/customers'],
  finance_income_period: ['/finance/income'],
  expenses_summary: ['/finance/expenses'],
  expenses_period: ['/finance/expenses'],
  customers_report: ['/customer-results'],
  lead_results: ['/customer-results'],
  pending_orders: ['/orders', '/operations/workshop'],
  business_health: ['/insights'],
  kpi_trend: ['/insights'],
  forecast: ['/insights'],
  anomalies: ['/insights'],
  workshop_analysis: ['/workshop/overview'],
  problem_orders: ['/orders'],
  rewash_breakdown: ['/rewash'],
  staff_performance: ['/reports/workforce'],
  services_report: ['/reports/services'],
  pnl_report: ['/reports/finance'],
  cash_close_history: ['/finance/closed-days'],
  lapsed_customers: ['/customers'],
  vehicle_lookup: ['/vehicles'],
  drivers_live: ['/operations/logistics/map', '/vehicles'],
  warehouse_counts: ['/warehouse'],
  cashboxes_summary: ['/finance/cashboxes'],
  attendance_today: ['/attendance'],
  attendance_period: ['/attendance'],
  trips_summary: ['/operations/logistics/map', '/vehicles'],
  follow_ups_queue: ['/order-requests'],
  losses_open: ['/losses'],
  payroll_balances: ['/payroll/accounts'],
  salary_paid: ['/payroll/accounts'],
  cash_handovers: ['/finance/cashboxes'],
  owner_money_summary: ['/finance/owner'],
  staff_cash_pending: ['/cash-handover'],
  ops_counts: ['/workshop/wash', '/workshop/pack'],
  order_requests_queue: ['/order-requests'],
  nearest_free_drivers: ['/operations/logistics', '/vehicles'],
  packaging_racks: ['/workshop/pack'],
  readiness_status: ['/settings', '/services', '/users'],
  quality_stats: ['/follow-ups/quality'],
  complaints_open: ['/follow-ups/quality'],
  sms_account: ['/sms'],
  promotions_report: ['/promotions'],
  rewash_open: ['/rewash', '/workshop/wash'],
  services_catalog: ['/services'],
  incentives_progress: ['/incentives'],
  my_staff_cash: ['/my-cash'],
  my_tasks: ['/tasks', '/workshop/wash', '/workshop/pack'],
  my_pay: ['/my-account'],
  my_rates: ['/my-account'],
  my_attendance: ['/attendance'],
  my_rewash: ['/my-work'],
  my_expenses: ['/finance/expenses'],
  my_vehicle: ['/tasks'],
  my_leads: ['/my-work'],
  orders_by_month: ['/orders'],
  calls_report: ['/follow-ups/telephony'],
  staff_list: ['/users'],
  day_plan: ['/operations/logistics'],
  cash_day: ['/finance/closed-days', '/finance/cash-close'],
  ads_report: ['/reports/marketing'],
  // Sahifalar natijaning o'zidan: faqat haqiqatan kutayotgani bor joy.
  approvals_pending: [],
  ready_orders: ['/ready-orders'],
  workshop_now: ['/workshop/overview'],
  customer_bonus: ['/customers'],
  sms_campaigns: ['/promo-sms'],
  announcements_report: ['/announcements'],
  staff_penalties: ['/payroll/accounts'],
};

const PREFIX_TO_HREF: Record<string, string> = {
  '/': '/',
  '/orders': '/orders',
  // «Yangi buyurtma» menyuda yo'q (2026-11-21) — «Buyurtmalar» dagi tugma.
  '/orders/new': '/orders',
  '/order-requests': '/order-requests',
  '/bot-conversations': '/order-requests',
  '/conversations': '/order-requests',
  '/insights': '/insights',
  '/vehicles': '/vehicles',
  '/customers': '/customers',
  '/debtors': '/debtors',
  '/tasks/plan': '/tasks/plan',
  '/tasks': '/tasks',
  '/intake': '/intake',
  '/returned-orders': '/returned-orders',
  '/failed-visits': '/operations/logistics',
  '/ready-orders': '/ready-orders',
  '/dispatch': '/dispatch',
  '/warehouse': '/warehouse',
  '/workshop/wash': '/workshop/wash',
  '/workshop/pack': '/workshop/pack',
  '/workshop-locations': '/workshop/wash',
  '/operations/workshop': '/workshop/wash',
  '/operations/logistics': '/operations/logistics',
  '/operations': '/workshop/wash',
  '/finance': '/finance/income',
  '/finance/expenses': '/finance/expenses',
  '/finance/waivers': '/finance/waivers',
  '/finance/waiver-requests': '/finance/waivers',
  '/finance/cash-close': '/finance/cash-close',
  '/finance/cashboxes': '/finance/cashboxes',
  '/finance/owner': '/finance/owner',
  '/reports/cash-flow': '/reports/cash-flow',
  '/reports/customers': '/customer-results',
  '/customer-results': '/customer-results',
  '/announcements': '/announcements',
  '/articles': '/articles',
  '/promo-sms': '/promo-sms',
  '/promotions': '/promotions',
  '/finance/closed-days': '/finance/closed-days',
  '/cash-handover': '/cash-handover',
  '/payroll': '/payroll',
  '/services': '/services',
  '/users': '/users',
  '/audit': '/audit',
  '/reports/ratings': '/reports/ratings',
  '/follow-ups/quality-results': '/reports/ratings',
  '/follow-ups/quality-history': '/follow-ups/quality',
  '/follow-ups/complaints': '/follow-ups/quality',
  '/follow-ups/quality': '/follow-ups/quality',
  '/follow-ups/scheduled': '/order-requests',
  '/follow-ups/logs': '/follow-ups/logs',
  '/follow-ups/telephony': '/follow-ups/telephony',
  '/follow-ups': '/follow-ups/logs',
  '/reports': '/reports/overview',
  '/settings': '/settings',
  '/companies': '/companies',
  '/platform/billing': '/platform/billing',
  // Eski manzil — sayt yangisiga yo'naltiradi (2026-12-05).
  '/platform/payments': '/platform/billing',
  '/platform/sms': '/platform/sms',
  '/platform/ai': '/platform/ai',
  '/platform/audit': '/platform/audit',
  '/platform/outbox': '/platform/outbox',
  // Eski /my-pay, /my-penalties, /my-stats, /my-reports bu yerda YO'Q:
  // ular faqat saytda yo'naltiriladi, AI esa ularni hech qachon aytmasin.
  '/my-work': '/my-work',
  '/my-cash': '/my-cash',
  '/my-account': '/my-account',
  '/losses': '/losses',
  '/attendance': '/attendance',
  '/incentives': '/incentives',
  '/rewash': '/rewash',
};

/**
 * Bitta manzil ikki rolda ikki nomda bo'lishi mumkin (`/tasks`: haydovchida
 * «Hozir», joyida yuvuvchida «Mening vazifalarim») — avval shu rolniki.
 * Ilgari doim birinchisi olinib, joyida yuvuvchi o'z sahifasini ko'rmasdi.
 */
function pageByHref(href: string, role: UserRole): PageDef | undefined {
  const pages = PAGES.filter((p) => p.href === href);
  return pages.find((p) => p.roles.includes(role)) ?? pages[0];
}

export function canOpenAssistantHref(role: UserRole, href: string): boolean {
  const path = href.split('?')[0];
  if (path.startsWith('/orders/') && path !== '/orders/new') {
    return ALL_COMPANY.includes(role);
  }
  if (path === '/customers/new') {
    return ADMIN_OP.includes(role);
  }
  if (path.startsWith('/customers/') && path !== '/customers') {
    return ADMIN_OP_CASH.includes(role);
  }
  if (path.startsWith('/my-cash')) {
    return role === UserRole.DRIVER || role === UserRole.ON_SITE_WASHER;
  }
  const page = pageByHref(path, role);
  if (page) return page.roles.includes(role);
  const prefix = Object.keys(PREFIX_TO_HREF)
    .filter((p) => p !== '/' && path.startsWith(p))
    .sort((a, b) => b.length - a.length)[0];
  if (prefix) {
    const mapped = pageByHref(PREFIX_TO_HREF[prefix], role);
    return mapped ? mapped.roles.includes(role) : false;
  }
  return (
    path === '/' &&
    (ALL_COMPANY.includes(role) || role === UserRole.SUPER_ADMIN)
  );
}

/**
 * Rol ocha oladigan BARCHA sahifalar — AI promptiga yuboriladigan yagona
 * sahifa lug‘ati.
 *
 * Buni «Ochish» tugmalari bilan aralashtirmang: tugmalar faqat haqiqiy
 * ma'lumot manbasidan yig‘iladi, bu ro‘yxat esa modelga «qaysi sahifalar
 * umuman bor» degan asosni beradi. Ro‘yxatsiz model nomlarni taxminan
 * yozadi yoki mavjud bo‘lmagan sahifani o‘ylab topadi.
 */
export function pagesForRole(role: UserRole): AssistantNavLink[] {
  return PAGES.filter((page) => page.roles.includes(role)).map((page) => ({
    href: page.href,
    label: page.label,
    kind: 'page' as const,
  }));
}

/**
 * Mijoz yuboradigan menyu ro‘yxatining yuqori chegarasi (DTO validatsiyasi).
 * Menyu bilan birga o‘sadi: avval 40 edi va rahbar menyusi 45 bandga
 * yetganda HAR savol «pages must contain no more than 40 elements» bilan
 * rad etilgan. Guard: `assistant-pages-sync.spec.ts`.
 */
export const ASSISTANT_PAGES_MAX = 120;

/**
 * Model ishlatishi mumkin bo‘lgan sahifa nomlarini aniqlaydi.
 *
 * Asosiy manba — mijoz yuborgan menyu (sidebar bilan bir joydan hisoblangan:
 * rol, til va platformaga to‘g‘ri keladi). Mijoz ma'lumoti ishonchsiz, shuning
 * uchun har bir yo‘l serverda rol bo‘yicha qayta tekshiriladi, nom tozalanadi,
 * dublikat va tashqi URL tashlanadi. Ro‘yxat kelmasa yoki hammasi rad etilsa —
 * serverdagi zaxira ishlatiladi.
 */
export function resolveAvailablePages(
  role: UserRole,
  incoming?: Array<{ href?: string; label?: string }> | null,
): AssistantNavLink[] {
  const pages: AssistantNavLink[] = [];
  const seen = new Set<string>();

  for (const page of incoming ?? []) {
    const href = page?.href?.trim() ?? '';
    if (!href.startsWith('/') || href.startsWith('//')) continue;
    if (seen.has(href)) continue;
    if (!canOpenAssistantHref(role, href)) continue;

    const label = sanitizePromptText(page?.label, 60);
    if (!label) continue;

    seen.add(href);
    pages.push({ href, label, kind: 'page' });
  }

  return pages.length > 0 ? pages : pagesForRole(role);
}

export function orderNavLink(
  id: string,
  orderNumber: number,
): AssistantNavLink {
  return {
    href: `/orders/${id}`,
    label: `Buyurtma № ${orderNumber}`,
    kind: 'order',
  };
}

export function customerNavLink(id: string, name: string): AssistantNavLink {
  // Ism promptga ham tushadi — struktura belgilari olib tashlanadi.
  const label =
    name
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x1f\x7f`*_#>|\\]/g, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Mijoz';
  return {
    href: `/customers/${id}`,
    label: label.length > 28 ? `${label.slice(0, 26)}…` : label,
    kind: 'customer',
  };
}

function pageLink(href: string, role: UserRole): AssistantNavLink | null {
  const page = pageByHref(href, role);
  if (!page) return null;
  return { href: page.href, label: page.label, kind: 'page' };
}

function dedupe(links: AssistantNavLink[]): AssistantNavLink[] {
  const seen = new Set<string>();
  const out: AssistantNavLink[] = [];
  for (const link of links) {
    if (!link.href.startsWith('/') || seen.has(link.href)) continue;
    seen.add(link.href);
    out.push(link);
  }
  return out;
}

/**
 * Javob ostidagi «Ochish» tugmalari.
 *
 * FAQAT ishlatilgan ma'lumot manbasidan yig‘iladi: topilgan buyurtma/mijoz va
 * shu tool tegishli bo‘lgan sahifa. Ilgari bilim bo‘limlari, joriy sahifa va
 * savoldagi kalit so‘zlardan ham tugma yasalardi — natijada javobda umuman
 * tilga olinmagan («Bosh sahifa») yoki foydalanuvchi ayni turgan sahifa
 * chiqib, chalkashlik tug‘dirardi. Sahifa nomlari endi javob matnining
 * o‘zida bosiladi, shuning uchun bu taxminlar keraksiz.
 */
export function collectAssistantLinks(opts: {
  role: UserRole;
  toolResults: AssistantToolResult[];
}): AssistantNavLink[] {
  const { role, toolResults } = opts;
  const collected: AssistantNavLink[] = [];

  for (const result of toolResults) {
    if (!result.ok) continue;
    if (result.links?.length) collected.push(...result.links);
    for (const href of TOOL_PAGES[result.name] ?? []) {
      const link = pageLink(href, role);
      if (link) collected.push(link);
    }
  }

  // Filtrli havola bor bo'lsa (`/orders?urgent=true`), o'sha sahifaning
  // umumiy havolasi ortiqcha — ikki «Buyurtmalar» yonma-yon turmasin.
  const filteredPaths = new Set(
    collected
      .filter((l) => l.kind === 'page' && l.href.includes('?'))
      .map((l) => l.href.split('?')[0]),
  );
  const filtered = dedupe(collected).filter(
    (l) =>
      canOpenAssistantHref(role, l.href) &&
      !(
        l.kind === 'page' &&
        !l.href.includes('?') &&
        filteredPaths.has(l.href)
      ),
  );

  const entities = filtered.filter((l) => l.kind !== 'page');
  const pages = filtered.filter((l) => l.kind === 'page');
  return [...entities.slice(0, 4), ...pages.slice(0, 3)].slice(0, 6);
}
