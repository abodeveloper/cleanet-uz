import type { LucideIcon } from 'lucide-react';
import type {
  ActionPermissions,
  AllowedActions,
  CompanyActionCode,
} from '@/modules/companies/action-permissions';
import { canDoAction as checkAction } from '@/modules/companies/action-permissions';
import {
  BookOpen,
  ArrowDownUp,
  CalendarX2,
  Droplets,
  Factory,
  Hand,
  HandHeart,
  IdCard,
  LockKeyhole,
  MessagesSquare,
  Send,
  MapPinned,
  Package,
  ReceiptText,
  Tags,
  Target,
  UserRoundSearch,
  CalendarDays,
  Navigation,
  ChartColumn,
  LayoutDashboard,
  ShoppingBag,
  Users,
  UserCog,
  Settings,
  Building2,
  ClipboardList,
  Banknote,
  Coins,
  PackageCheck,
  PackageOpen,
  Archive,
  Inbox,
  PhoneCall,
  CalendarClock,
  Sparkles,
  Wallet,
  TrendingUp,
  TrendingDown,
  HandCoins,
  BadgeCheck,
  BarChart3,
  LineChart,
  PackageSearch,
  PieChart,
  Layers,
  UserRound,
  CalendarCheck2,
  Activity,
  Truck,
  Car,
  ScrollText,
  BookMarked,
  History,
  PackageX,
  Trophy,
  RefreshCw,
  ArrowLeftRight,
  Lightbulb,
  Map as MapIcon,
  Undo2,
  Megaphone,
  MessageSquareText,
  TicketPercent,
  Shirt,
  Gauge,
  Columns3,
  Split,
  Star,
} from 'lucide-react';
import type { UserRole } from '@/stores/auth-store';

/**
 * Menyu badge manbai.
 * - `intake` / `ready` / `dispatch` / `warehouse` — «Ish jarayoni» navbatlari (muddati o'tgani qizil).
 * - `tasks` — maydon xodimining «Mening vazifalarim» ochiq ishlar soni.
 * - `myCash` — haydovchi/joyida yuvuvchining kassaga topshirilmagan to‘lovlari.
 * - `cashHandover` — kassir/admin qabul qilishi kerak bo‘lgan to‘lovlar.
 * - `callsScheduled` — reja qo‘ng‘iroqlari (bugun + kechikkan).
 * - `callsQuality` — baho so‘rash qo‘ng‘iroqlari; rahbar va menejerga ochiq shikoyatlar ham.
 */
export type NavBadgeKey =
  | 'extraTasks'
  | 'itemWorks'
  /** Sexda e'tibor kutayotgan buyurtmalar — «Sex → Umumiy» dagi ro'yxat soni. */
  | 'workshopSignals'
  /** Shoshilinch buyurtmalar — «Buyurtmalar» bandida, qizil. */
  | 'urgent'
  | 'intake'
  /** Yetkazishdan qaytgan, qabul kutayotgan buyurtmalar. */
  | 'returned'
  /** «Haydovchilar» dagi hal qilinishi kerak bo'lgan muammolar. */
  | 'logisticsProblems'
  | 'ready'
  | 'dispatch'
  | 'warehouse'
  | 'tasks'
  | 'myCash'
  | 'cashHandover'
  | 'waiverRequests'
  /** Tasdiq kutayotgan chiqimlar — «Chiqim» bandida, tasdiqlovchiga. */
  | 'expenseApprove'
  /** Menga topshirilgan, qabul kutayotgan pul — «Kassalar» bandida. */
  | 'moneyIncoming'
  /** Yopilmagan yo'qotish ishlari — «Yo'qotishlar» bandida. */
  | 'losses'
  | 'callsScheduled'
  | 'callsQuality'
  /** Botdan kelgan, hali ko'rilmagan buyurtma so'rovlari. */
  | 'orderRequests'
  /**
   * Ishga tayyorlik — sozlanmaguncha ishni to'xtatadigan bandlar soni
   * («Sozlamalar» bandida, faqat rahbarga).
   */
  | 'setup';

/**
 * Menyu BO'LIMLARI (2026-12-04, rahbar bilan kelishilgan chizma): bandlar
 * yopilmaydigan sarlavhalar ostida — «Kundalik ish», «Moliya», «Nazorat»,
 * «Korxona». Bo'limsiz bandlar (Bosh sahifa, shaxsiy sahifalar) eng tepada,
 * sarlavhasiz. Ilgari hamma narsa bitta «Menyu» yozuvi ostida edi — 52 ta
 * havola qayerda nima borligini aytmasdi. Bo'lim faqat ko'rinish: huquq
 * o'zgarmaydi. 2026-12-23 dan ikkita yangi bo'lim: «Marketing» (reklama va
 * mijozga xabarlar kundalik ish emas) va «Shaxsiy» (operator va menejerda
 * o'z hisobi ish sahifalaridan keyin turadi).
 */
export type NavSectionKey =
  | 'daily'
  | 'marketing'
  | 'money'
  | 'control'
  | 'company'
  | 'personal';

export type NavItem = {
  to: string;
  labelKey: string;
  /** Korxona bergan nom («Rotor») — tarjima qilinmaydi; bo'lsa `labelKey` o'rniga. */
  label?: string;
  icon: LucideIcon;
  /** Bu yo'llarda parent menyu active bo'lmasin */
  excludeActivePaths?: string[];
  /**
   * Guruh ichidagi ochiladigan menyu (bir pog'ona, masalan «Tsex → Rotor»). Bor bo'lsa qatorning o'zi havola emas — `to` birinchi
   * sahifa (eski o'quvchilar uchun); faol holat bolalardan.
   */
  children?: NavItem[];
  badgeKey?: NavBadgeKey;
  /** Shu yo'llarda ham band yonadi (sahifaning boshqa manzildagi tablari). */
  alsoActivePaths?: string[];
  /** Tayyor son — `badgeKey` bo'lmagan bandda (bo'limlar soni oldindan noma'lum). */
  count?: number;
  section?: NavSectionKey;
};

/** Ochiladigan (collapsible) menyu guruhi — masalan "Kassa va to'lovlar". */
export type NavGroup = {
  labelKey: string;
  /** Korxona bergan nom («Rotor») — `NavItem.label` kabi. */
  label?: string;
  /** Doim ochiq turadi: xodimning kundalik ishi menyuda yashirinib qolmasin. */
  pinned?: boolean;
  /** Telefonning pastki panelida guruh o'rniga chiqadigan bitta band. */
  mobileItem?: NavItem;
  icon: LucideIcon;
  children: NavItem[];
  section?: NavSectionKey;
};

export type NavEntry = NavItem | NavGroup;

export function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'children' in entry;
}

/** Bandlarni bo'limga qo'yadi (ro'yxat tartibi o'zgarmaydi). */
function inSection(section: NavSectionKey, entries: NavEntry[]): NavEntry[] {
  return entries.map((e) => ({ ...e, section }));
}

export function isNavItemActive(
  to: string,
  pathname: string,
  excludeActivePaths?: string[],
  alsoActivePaths?: string[],
): boolean {
  if (alsoActivePaths?.some((p) => pathname === p || pathname.startsWith(`${p}/`))) return true;
  if (
    excludeActivePaths?.some(
      (p) => pathname === p || pathname.startsWith(`${p}/`),
    )
  ) {
    return false;
  }
  if (to === '/') return pathname === '/';
  if (pathname === to) return true;
  return pathname.startsWith(`${to}/`);
}

const FIELD_ROLES: UserRole[] = ['driver', 'on_site_washer', 'washer', 'packager'];

export function isFieldRole(
  role: UserRole | undefined,
): role is Extract<
  UserRole,
  'driver' | 'on_site_washer' | 'washer' | 'packager'
> {
  return Boolean(role && FIELD_ROLES.includes(role));
}

/** Ofis operatsiya rollari — operator + menejer (pul/sozlamasiz). */
export function isOpsOfficeRole(
  role: UserRole | undefined,
): role is 'operator' | 'manager' {
  return role === 'operator' || role === 'manager';
}

/** Shaxsiy menyular (ish haqi / hisob / statistika) — field + ofis + cashier */
export function canAccessMyReports(role: UserRole | undefined): boolean {
  return (
    isFieldRole(role) ||
    isOpsOfficeRole(role) ||
    role === 'cashier'
  );
}

export function canAccessMyPay(role: UserRole | undefined): boolean {
  return canAccessMyReports(role);
}

export function canAccessMyAccountSelf(role: UserRole | undefined): boolean {
  return canAccessMyReports(role);
}

export function canAccessMyPenalties(role: UserRole | undefined): boolean {
  return canAccessMyReports(role);
}

export function canAccessMyStats(role: UserRole | undefined): boolean {
  return canAccessMyReports(role);
}

/**
 * Menejer — nazorat lavozimi: amal faqat rahbar «Menejer huquqlari» dan
 * yoqqan bo'lsa. Boshqa rollarga bu to'siq taalluqli EMAS. Server ham xuddi
 * shunday (`@ManagerGate`); bu yerda faqat ko'rsatish.
 */
export function managerMay(
  role: UserRole | undefined,
  action: CompanyActionCode,
  allowedActions?: AllowedActions,
): boolean {
  return role !== 'manager' || Boolean(allowedActions?.includes(action));
}

export function canCreateOrder(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
): boolean {
  return (
    (role === 'company_admin' || isOpsOfficeRole(role)) &&
    managerMay(role, 'manager_orders', allowedActions)
  );
}

export function canManageCustomers(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
): boolean {
  return (
    (role === 'company_admin' || isOpsOfficeRole(role)) &&
    managerMay(role, 'manager_customers', allowedActions)
  );
}

/** Mijozni butunlay o'chirish — faqat korxona admini (buyurtma va qarz bo'lmasa). */
export function canDeleteCustomer(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

/** Mijozlarni ko'rish (read): admin, operator + hisobchi (moliyaviy solishtirish uchun). */
export function canViewCustomers(role: UserRole | undefined): boolean {
  return role === 'company_admin' || isOpsOfficeRole(role) || role === 'cashier';
}

/** Ko'rish: menejer navbatni nazorat qiladi, natija yozish — `canManageCustomers`. */
export function canAccessFollowUps(role: UserRole | undefined): boolean {
  return role === 'company_admin' || isOpsOfficeRole(role);
}

export function canManageServices(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

export function canManageUsers(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

/**
 * Xodim kartasi (`/users/:id`) — rahbar (hammasi), kassir (hisob va natija),
 * menejer (natija). Qaysi tab ko'rinishini sahifa o'zi rolga qarab hal qiladi.
 */
export function canOpenWorkerCard(role: UserRole | undefined): boolean {
  return canManageUsers(role) || role === 'cashier' || role === 'manager';
}

export type { ActionPermissions, AllowedActions, CompanyActionCode };

export function canDoAction(
  role: UserRole | undefined,
  action: CompanyActionCode,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return checkAction(action, allowedActions, role, perms);
}

export function canAccessItemWorkflow(role: UserRole | undefined): boolean {
  return (
    role === 'driver' ||
    role === 'on_site_washer' ||
    role === 'washer' ||
    role === 'packager' ||
    role === 'company_admin' ||
    role === 'manager'
  );
}

/** Vazifalar doskasi — faqat field (haydovchi / joyida). Sex → /workshop/*. */
export function canAccessTasks(role: UserRole | undefined): boolean {
  return role === 'driver' || role === 'on_site_washer';
}

/**
 * PULNI FAQAT KASSIR QABUL QILADI (`docs/agents/money/cash-model.md`, 0-qoida):
 * naqd, Click/karta chekini tekshirish, qarz to'lovi, haydovchidan pul,
 * pulni qaytarish. Kassani kim sanasa va kamomad kimga yozilsa — pulni ham
 * o'sha qo'lga oladi. Rahbar sahifalarni KO'RADI, lekin qabul tugmalari
 * unda yo'q (server ham rad etadi: backend `isCashReceiver`).
 */
export function canReceiveCash(role: UserRole | undefined): boolean {
  return role === 'cashier';
}

export function canCloseOrder(role: UserRole | undefined): boolean {
  // Buyurtmani ofisda to'lov qabul qilib yopish — pul QABUL QILISH, ya'ni
  // faqat kassir. Operator, menejer va rahbar pulga tegmaydi.
  return canReceiveCash(role);
}

/**
 * Buyurtma avansi (olib kelish / sex stolida).
 * Menejer ATAYLAB yo‘q — to‘lov/pulga aralashmaydi (canCloseOrder bilan bir xil qoida).
 */
export function canCollectOrderAdvance(role: UserRole | undefined): boolean {
  return (
    role === 'company_admin' ||
    role === 'driver' ||
    role === 'washer' ||
    role === 'packager' ||
    role === 'on_site_washer'
  );
}

export function canAccessReadyOrders(role: UserRole | undefined): boolean {
  // Yetkazishni rejalashtirish — ofis (admin/menejer/operator). Sexdan berish — /dispatch.
  return role === 'company_admin' || isOpsOfficeRole(role);
}

/** Sexdan berish — ombor bilan BITTA huquq (`warehouse_dispatch`). */
export function canAccessDispatch(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'warehouse_dispatch', perms, allowedActions);
}

/** Ombor: ofis (admin/menejer/operator) doim; qolganlari sozlamadan. */
export function canAccessWarehouse(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
  perms?: ActionPermissions,
): boolean {
  if (role === 'company_admin' || isOpsOfficeRole(role)) return true;
  return canDoAction(role, 'warehouse_dispatch', perms, allowedActions);
}

/** Sexga qabul qilish — rollar korxona sozlamasidan. */
export function canAccessIntake(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'intake_confirm', perms, allowedActions);
}

export function canAccessOperationsBoards(role: UserRole | undefined): boolean {
  return role === 'company_admin' || isOpsOfficeRole(role);
}

type WorkshopJobs = readonly ('wash' | 'pack')[] | null | undefined;

/** Sexda ishlaydi — yuvish/qadoqlashi bo‘lmasa ham (faqat dazmollaydigan odam). */
export const isWorkshopWorker = (role: UserRole | undefined): boolean => role === 'washer' || role === 'packager';

/** Rahbar ruxsat bergan ishlar (server: `workshopSidesOf`); hali kelmagan bo‘lsa — lavozimining ishi. */
export function workshopJobsOf(
  role: UserRole | undefined,
  jobs?: WorkshopJobs,
): ('wash' | 'pack')[] {
  if (!isWorkshopWorker(role)) return [];
  return jobs ? [...jobs] : [role === 'washer' ? 'wash' : 'pack'];
}

/**
 * Sex bo‘limi (yuvish yoki qadoqlash).
 * Yuvuvchi faqat yuvishni, qadoqlovchi faqat qadoqlashni ko‘radi;
 * ofis (rahbar/menejer/operator) — ikkalasini.
 */
export function canAccessWorkshopDepartment(
  role: UserRole | undefined,
  department: 'wash' | 'pack',
  jobs?: WorkshopJobs,
): boolean {
  if (!role) return false;
  if (
    role === 'company_admin' ||
    role === 'manager' ||
    role === 'operator'
  ) {
    return true;
  }
  return workshopJobsOf(role, jobs).includes(department);
}

/** @deprecated use canAccessWorkshopDepartment */
/** «Buyumlar» va «Joylar» — ofis va tsex xodimi, butun tsex (egasi, 2026-12-23). */
export function canAccessWorkshopItems(role: UserRole | undefined): boolean {
  return isWorkshopWorker(role) || canAccessOperationsBoards(role);
}

export function canAccessWorkshopLocations(
  role: UserRole | undefined,
): boolean {
  return (
    canAccessWorkshopDepartment(role, 'wash') ||
    canAccessWorkshopDepartment(role, 'pack')
  );
}

/**
 * «To'lov qabul qilish» sahifasini KO'RISH — rahbar ham (kuzatadi). Qabul
 * TUGMALARI esa `canReceiveCash` (faqat kassir).
 */
export function canManageCashHandover(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'cashier';
}

/** Kassaga topshirish (/my-cash): haydovchi, joyida yuvuvchi, sex stoli. */
export function canAccessMyCash(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
  perms?: ActionPermissions,
): boolean {
  if (role === 'driver' || role === 'on_site_washer' || role === 'company_admin') {
    return true;
  }
  // Menejer pulga tegmaydi — qabul huquqi unga kassa bermaydi.
  if (role === 'manager') return false;
  return (
    canDoAction(role, 'intake_confirm', perms, allowedActions) ||
    canDoAction(role, 'warehouse_dispatch', perms, allowedActions)
  );
}

export function canAccessFinance(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'cashier';
}

/** Rag'bat qoidasini yaratish/o'zgartirish/bekor qilish — faqat rahbar (kassir ko'radi). */
export function canManageIncentives(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

/** Qayta yuvish qoidasini o'zgartirish — faqat rahbar (kassir sahifani ko'radi). */
export function canManageRewashRule(role: UserRole | undefined): boolean {
  return role === 'company_admin';
}

/** Qarz to'lovini qabul qilish — pul qabul qilish: faqat kassir. */
export function canRepayDebt(role: UserRole | undefined): boolean {
  return canReceiveCash(role);
}

/** Chiqim: admin, hisobchi va field rollar (o'ziniki). Operator moliyadan chiqarilgan. */
export function canAccessExpenses(role: UserRole | undefined): boolean {
  return (
    role === 'company_admin' || role === 'cashier' || isFieldRole(role)
  );
}

/**
 * «Moliya» — faqat PUL ishi, kundalik tartibda: pulni qabul qilish → kunni
 * yopish → pul qayerda → chiqim → kechish → hisoblar → rahbar.
 *
 * Ilgari bu guruhda 13 band bor edi: kassa ishi, ish haqi va hisobotlar
 * bitta ro'yxatda aralashgan, qaysi ekran nima uchun ekani bilinmasdi.
 * Ish haqi endi alohida guruh (`payrollNavGroup`).
 */
function financeNavGroup(role?: UserRole): NavGroup {
  const children: NavItem[] = [
    { to: '/cash-handover', labelKey: 'nav.cashHandover', icon: Banknote, badgeKey: 'cashHandover' },
    { to: '/finance/cash-close', labelKey: 'nav.cashClose', icon: LockKeyhole },
    // Yopilgan kunlar — kunlik yopishning davomi (farq, kim yopdi, undirish).
    { to: '/finance/closed-days', labelKey: 'nav.closedDays', icon: CalendarX2 },
    // Kassalar — pul JISMONAN qayerda va kassalar orasidagi topshirish.
    { to: '/finance/cashboxes', labelKey: 'nav.cashboxes', icon: ArrowLeftRight, badgeKey: 'moneyIncoming' },
    {
      to: '/finance/expenses',
      labelKey: 'nav.expenses',
      icon: TrendingDown,
      badgeKey: 'expenseApprove',
    },
    {
      to: '/finance/waivers',
      labelKey: 'nav.waivers',
      icon: HandHeart,
      badgeKey: 'waiverRequests',
    },
    { to: '/finance/income', labelKey: 'nav.income', icon: TrendingUp },
    { to: '/debtors', labelKey: 'nav.debtors', icon: Coins },
  ];
  // «Rahbar hisobi» — rahbarning O'Z savoli: qancha pul olsam bo'ladi.
  if (role === 'company_admin') {
    children.push({ to: '/finance/owner', labelKey: 'nav.ownerAccount', icon: UserRound });
  }
  return { labelKey: 'nav.financeGroup', icon: Wallet, children };
}

/** «Ish haqi» — xodimlarga pul hisoblash va berish (kassa ishidan alohida). */
function payrollNavGroup(): NavGroup {
  return {
    labelKey: 'nav.payrollGroup',
    icon: CalendarClock,
    children: [
      // «Maosh berish» — kassirning kundalik ishi, guruhda birinchi.
      { to: '/payroll/payday', labelKey: 'nav.payday', icon: CalendarClock },
      {
        to: '/payroll',
        labelKey: 'nav.payroll',
        icon: ReceiptText,
        excludeActivePaths: ['/payroll/accounts', '/payroll/payday'],
      },
      { to: '/payroll/accounts', labelKey: 'nav.employeeAccounts', icon: HandCoins },
      // Rag'bat va qayta yuvish — ish haqiga qo'shiladigan / ushlanadigan.
      { to: '/incentives', labelKey: 'nav.incentives', icon: Trophy },
      { to: '/rewash', labelKey: 'nav.rewash', icon: RefreshCw },
    ],
  };
}

/**
 * Mijoz bilan KUNDALIK ish: murojaatlar, mijozlar, baho va shikoyatlar.
 *
 * 2026-11-21 dan 2026-12-23 gacha bular reklama, SMS, aksiya va hisobot bilan
 * birga «Mijozlar bilan ishlash» guruhida edi. Rahbar: «hamma narsa uni
 * ichida, operatorlar o'z ishini bilmaydi». Endi guruh yo'q: ish — shu yerda,
 * reklama va xabarlar — `marketingNavItems`, hisobotlar — `reportsNavGroup`.
 * «Telefoniya» — faqat ulanganda.
 */
function customerNavItems(
  role: UserRole | undefined,
  flags?: NavFlags,
): Record<'requests', NavEntry[]> & Record<'customers' | 'quality' | 'telephony', NavItem[]> {
  return {
    requests: withOrderRequests(role, flags),
    customers: [{ to: '/customers', labelKey: 'nav.customers', icon: Users }],
    quality: [
      {
        to: '/follow-ups/quality',
        labelKey: 'nav.callsQuality',
        icon: BadgeCheck,
        badgeKey: 'callsQuality',
        // Uch bo'lim ham shu bandniki (`QualityTabs`).
        alsoActivePaths: ['/follow-ups/complaints', '/follow-ups/quality-history'],
      },
    ],
    telephony:
      flags?.telephony === true
        ? [
            {
              to: '/follow-ups/telephony',
              labelKey: 'nav.callsTelephony',
              icon: PhoneCall,
            },
          ]
        : [],
  };
}

/**
 * «Marketing» — mijoz jalb qilish va ommaviy xabarlar (rahbar, 2026-12-23;
 * «Reklama va xabarlar» nomi rad etilgan). Band faqat huquqi borga: bo'sh
 * bo'lsa bo'lim sarlavhasi ham chizilmaydi.
 */
function marketingNavItems(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): NavEntry[] {
  const items: NavEntry[] = [];
  if (canAccessCustomerResults(role)) {
    items.push({ to: '/reports/marketing', labelKey: 'nav.reportsMarketing', icon: Target });
  }
  // Aksiyalar — sozlanadigan huquq (`promotions_manage`, default rahbar).
  if (canManagePromotions(role, perms, allowedActions)) {
    // Ikki sahifa BIRGA, «SMS» kabi ochiladigan menyu (rahbar 2026-12-24): bonus
    // ilgari «Aksiyalar» ichidagi kichik tugma orqali ochilardi, topilmasdi.
    items.push({
      labelKey: 'nav.promoGroup',
      icon: TicketPercent,
      children: [
        { to: '/promotions', labelKey: 'nav.promotions', icon: TicketPercent, excludeActivePaths: ['/promotions/bonus'] },
        { to: '/promotions/bonus', labelKey: 'nav.bonus', icon: Coins },
      ],
    });
  }
  if (role === 'company_admin') {
    items.push(
      // E'lonlar — korxona nomidan mijozlarga ommaviy xabar, faqat rahbar.
      { to: '/announcements', labelKey: 'nav.announcements', icon: Megaphone },
      // Maqolalar — muddatsiz foydali maslahat; e'londan alohida (owner 2026-12-24).
      { to: '/articles', labelKey: 'nav.articles', icon: BookOpen },
      // «SMS» — ochiladigan menyu, uch sahifa BIRGA (owner 2026-12-06), hammasi
      // bitta SMS hisobidan. Rejected: bitta qator + sahifada tablar
      // (tugmalar qayerda turishi chalkashdi).
      {
        labelKey: 'nav.sms',
        icon: MessageSquareText,
        children: [
          // `/sms/auto` ham `/sms/` bilan boshlanadi — «Hisob» u yerda yonmasin.
          { to: '/sms', labelKey: 'nav.smsAccount', icon: Wallet, excludeActivePaths: ['/sms/auto'] },
          { to: '/promo-sms', labelKey: 'nav.smsPromo', icon: Send },
          { to: '/sms/auto', labelKey: 'nav.smsAuto', icon: MessagesSquare },
        ],
      },
    );
  } else if (role === 'manager' && canSendPromoSms(role, perms, allowedActions)) {
    // Ruxsat berilgan menejer — faqat «Xabarnomalar» (Hisob va Avtomatik
    // xabarlar rahbarniki), shuning uchun ochiladigan menyu emas.
    items.push({ to: '/promo-sms', labelKey: 'nav.smsPromo', icon: Send });
  }
  return items;
}

/**
 * «SMS → Xabarnomalar» — `promo_sms_send` (default faqat rahbar; menejerga
 * «Menejer huquqlari» dan). Server ham tekshiradi.
 */
export function canSendPromoSms(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'promo_sms_send', perms, allowedActions);
}

/**
 * «Aksiyalar» sahifasi — `promotions_manage` (default faqat rahbar). Buyurtmaga
 * kod qo'shish bu huquq EMAS (buyurtmani tahrirlash bilan bir xil).
 */
export function canManagePromotions(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'promotions_manage', perms, allowedActions);
}

/**
 * Mijozga sovg'a berish (keyingi buyurtmaga chegirma yoki bonus) —
 * `customer_gift` (default faqat rahbar; server ham tekshiradi).
 */
export function canGiveCustomerGift(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'customer_gift', undefined, allowedActions);
}

/** «Hisobotlar → Murojaatlar bo'yicha» — rahbar va menejer. */
export function canAccessCustomerResults(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'manager';
}

/**
 * Nazorat jurnali — menyuda BITTA band (2026-12-04): olti jurnal
 * (xavfsizlik, moliya, foydalanuvchilar, buyurtmalar, sozlamalar, mijozlar)
 * `/audit` sahifasining tablari (`AuditLayout`). Ilgari menyuda olti
 * alohida band edi va «Buyurtmalar», «Mijozlar», «Sozlamalar» nomlari
 * asosiy bandlar bilan takrorlanardi. Faqat admin.
 */
function auditNavItem(): NavItem {
  return { to: '/audit', labelKey: 'nav.audit', icon: History };
}

/**
 * «Sex» — gilam SEX ichida, oqim tartibida: qabul → qaytganlar → yuvish
 * bo'limlari → ombor → sexdan berish. Ilgari «Ish jarayoni» (yuvish,
 * qadoqlash, ombor) va «Logistika» (qabul, qaytgan, berish) orasida
 * bo'lingan edi — sexdagi odam o'z ishini ikki menyudan izlardi. Guruh
 * HUQUQ bo'yicha quriladi: bo'sh bo'lsa chizilmaydi.
 */
const ITEM_WORKS_NAV: NavItem = {
  to: '/workshop/works',
  labelKey: 'nav.itemWorks',
  icon: Shirt,
  badgeKey: 'itemWorks',
};

export const canAccessItemWorks = (role: UserRole | undefined): boolean =>
  isWorkshopWorker(role) || canAccessWorkshopDepartment(role, 'wash');

type NavLine = NonNullable<NavFlags['workshopLines']>[number];

const LINE_STEP_ICON = { wash: Droplets, pack: Package, work: Shirt } as const;
const lineStepPath = (lineId: string, key: string) => `/workshop/line/${lineId}/${encodeURIComponent(key)}`;

/**
 * Bo'lim sahifalari: «Asosiy», so'ng «Yuvish», «Qadoqlash». Qo'shimcha
 * ish («Dazmol») ofis menyusida YO'Q — u bitta buyum turining ishi, menyuda
 * tursa bo'limdagi hamma buyumning bosqichidek o'qilardi; unga «Asosiy»dan
 * o'tiladi. Xodimda — ruxsati bori (egasi, 2026-12-15).
 */
function workshopLinePages(line: NavLine, office: boolean): NavItem[] {
  const steps = line.steps.filter((s) => !office || s.kind !== 'work').map((step): NavItem => ({
    to: lineStepPath(line.id, step.key),
    labelKey: step.kind === 'wash' ? 'nav.workshopWash' : step.kind === 'pack' ? 'nav.workshopPack' : 'nav.itemWorks',
    ...(step.name ? { label: step.name } : {}),
    icon: LINE_STEP_ICON[step.kind],
    // Xodimda — faqat kutayotgani: bosh sahifadagi «Sizni 7 ta yuvish kutyapti» bilan
    // bir son (menyuda 12 turardi, 2026-12-27). Ishlayotgani «Qo'limda» bandida.
    count: office ? step.waiting + step.active : step.waiting,
  }));
  // Bir nechta ish qiladigan xodim: qaysi ishdaligidan qat'i nazar qo'lidagisi.
  if (!office && steps.length > 1) {
    steps.unshift({ to: lineStepPath(line.id, 'hand'), labelKey: 'linePage.hand', icon: Hand, count: line.hand });
  }
  return [
    {
      to: `/workshop/line/${line.id}`,
      labelKey: 'nav.workshopOverview',
      icon: LayoutDashboard,
      excludeActivePaths: steps.map((s) => s.to),
    },
    ...steps,
  ];
}

const lineTitle = (line: NavLine) => ({
  labelKey: 'operations.workshop.lineNone',
  ...(line.name ? { label: line.name } : {}),
});

/** «Sex» ichida har bo'lim — ochiladigan band; bo'limsiz korxonada sahifalar to'g'ridan turadi. */
function officeLineItems(lines: NavLine[]): NavItem[] {
  return lines.flatMap((line) =>
    line.id === 'all'
      ? workshopLinePages(line, true)
      : [{ ...lineTitle(line), to: `/workshop/line/${line.id}`, icon: Split, count: line.count, children: workshopLinePages(line, true) }],
  );
}

/**
 * Har bo'lim guruh bo'lib turadi, bitta ishi borida ham: «Asosiy» hammasida bor
 * (egasi, 2026-12-23). Telefonning pastki panelida faqat bo'lim — ishlari sahifa
 * tepasidagi qatorda (maket `2026-12-20-sex-3`).
 */
function workerLineItems(lines: NavLine[]): NavEntry[] {
  const title = (line: NavLine) => (line.id === 'all' ? { labelKey: 'nav.operations' } : lineTitle(line));
  return lines.map((line) => ({
    ...title(line),
    icon: Split,
    pinned: true,
    mobileItem: { ...title(line), to: `/workshop/line/${line.id}`, icon: Split, count: line.steps.reduce((n, s) => n + s.waiting, 0) },
    children: workshopLinePages(line, false),
  }));
}

function workshopNavGroup(
  role: UserRole,
  flags?: NavFlags,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): NavGroup[] {
  const children: NavItem[] = [];
  // Faqat webda (mobil `workshopLines` uzatmaydi): buyurtmalar bo'limlar kesimida.
  if (flags?.workshopLines && canAccessOperationsBoards(role)) {
    children.push({ to: '/workshop/overview', labelKey: 'nav.workshopAll', icon: Gauge, badgeKey: 'workshopSignals' });
  }
  if (flags?.workshopLines && canAccessWorkshopItems(role)) {
    children.push(
      { to: '/workshop/items', labelKey: 'nav.workshopItems', icon: Package },
      { to: '/workshop/places', labelKey: 'nav.workshopPlaces', icon: MapPinned },
    );
  }
  if (canAccessIntake(role, perms, allowedActions)) {
    children.push({ to: '/intake', labelKey: 'nav.intake', icon: Inbox, badgeKey: 'intake' });
    if (flags?.logisticsPages === true) {
      children.push({
        to: '/returned-orders',
        labelKey: 'nav.returnedOrders',
        icon: Undo2,
        badgeKey: 'returned',
      });
    }
  }
  // Yuvish / Qadoqlash — yuvuvchi/qadoqlovchi ularni asosiy band sifatida
  // ko‘radi (yuqorida), shu yerda takrorlanmasin.
  if (role !== 'washer' && role !== 'packager' && flags?.workshopLines && canAccessOperationsBoards(role)) {
    children.push(...officeLineItems(flags.workshopLines));
  } else if (role !== 'washer' && role !== 'packager') {
    if (canAccessWorkshopDepartment(role, 'wash')) {
      children.push({ to: '/workshop/wash', labelKey: 'nav.workshopWash', icon: Droplets });
      if (flags?.itemWorks) children.push(ITEM_WORKS_NAV);
    }
    if (canAccessWorkshopDepartment(role, 'pack')) {
      children.push({ to: '/workshop/pack', labelKey: 'nav.workshopPack', icon: Package });
    }
  }
  if (canAccessWarehouse(role, allowedActions, perms)) {
    children.push({
      to: '/warehouse',
      labelKey: 'nav.warehouse',
      icon: Archive,
      badgeKey: 'warehouse',
    });
  }
  if (canAccessDispatch(role, perms, allowedActions)) {
    children.push({
      to: '/dispatch',
      labelKey: 'nav.dispatch',
      icon: PackageOpen,
      badgeKey: 'dispatch',
    });
  }
  if (children.length === 0) return [];
  // Bo'limsiz korxonada xodimning o'z ishlari ham «Tsex» deb turadi (`workerLineItems`).
  const own = !canAccessOperationsBoards(role) && flags?.workshopLines?.some((l) => l.id === 'all');
  return [{ labelKey: own ? 'nav.workshopWhole' : 'nav.operations', icon: Factory, children }];
}

const READY_ORDERS_NAV: NavItem = {
  to: '/ready-orders',
  labelKey: 'nav.readyOrders',
  icon: PackageCheck,
  badgeKey: 'ready',
};

/**
 * «Logistika» — gilam sex bilan mijoz ORASIDA: tayyor buyurtmalar
 * (yetkazishni rejalashtirish), haydovchilar taxtasi (muammolar, shu jumladan
 * bajarilmagan ishlar ham shu yerda), BITTA xarita va mashinalar.
 */
function logisticsNavGroup(
  role: UserRole,
  flags?: NavFlags,
  /** Operatorda «Tayyor buyurtmalar» kundalik ishlar orasida — takrorlanmaydi. */
  withReady = true,
): NavGroup[] {
  const boards = canAccessOperationsBoards(role);
  const children: NavItem[] = [];
  if (withReady && canAccessReadyOrders(role)) {
    children.push(READY_ORDERS_NAV);
  }
  if (boards) {
    children.push({
      to: '/operations/logistics',
      labelKey: 'nav.logisticsDrivers',
      icon: IdCard,
      excludeActivePaths: ['/operations/logistics/map'],
      ...(flags?.logisticsPages === true ? { badgeKey: 'logisticsProblems' as const } : {}),
    });
    if (flags?.logisticsMap === true) {
      children.push({ to: '/operations/logistics/map', labelKey: 'nav.logisticsMap', icon: MapIcon });
    }
  }
  // Mashinalar va GPS trackerlar — hozircha faqat web'da (mobil bayroq uzatmaydi).
  if (boards && flags?.vehicles === true) {
    children.push({ to: '/vehicles', labelKey: 'nav.vehicles', icon: Car });
  }
  if (children.length === 0) return [];
  return [{ labelKey: 'nav.operationsLogistics', icon: Truck, children }];
}

function reportsNavGroup(includeFinance: boolean): NavGroup {
  const children: NavItem[] = [
    { to: '/reports/overview', labelKey: 'nav.reportsOverview', icon: LineChart },
    { to: '/reports/orders', labelKey: 'nav.reportsOrders', icon: PackageSearch },
    { to: '/customer-results', labelKey: 'nav.customerResults', icon: ChartColumn },
    { to: '/reports/ratings', labelKey: 'nav.reportsRatings', icon: Star },
    { to: '/reports/services', labelKey: 'nav.reportsServices', icon: Layers },
    { to: '/reports/workforce', labelKey: 'nav.reportsWorkforce', icon: UserRoundSearch },
  ];
  if (includeFinance) {
    children.push({
      to: '/reports/finance',
      labelKey: 'nav.reportsFinance',
      icon: PieChart,
    });
    // Pul harakati — «pul qayerga ketdi?», foydadan ALOHIDA savol.
    children.push({ to: '/reports/cash-flow', labelKey: 'nav.reportsCashFlow', icon: ArrowDownUp });
  }
  return {
    labelKey: 'nav.reports',
    icon: BarChart3,
    children,
  };
}

export function canDeleteOrder(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
): boolean {
  return (
    (role === 'company_admin' || isOpsOfficeRole(role)) &&
    managerMay(role, 'manager_order_cancel', allowedActions)
  );
}

/**
 * Buyurtmalar ro‘yxati: maydon roli uchun majburiy bajarish turi.
 * null — filtr yo‘q (admin/menejer/operator/cashier — hammasi).
 */
export function ordersFulfillmentScope(
  role: UserRole | undefined,
): 'on_site' | 'workshop' | null {
  if (role === 'on_site_washer') return 'on_site';
  if (role === 'driver' || role === 'washer' || role === 'packager') {
    return 'workshop';
  }
  return null;
}

/** Admin/menejer/operator/cashier — jadvalda «Bajarish turi» filtrini ko‘rsatish. */
export function canFilterOrdersByFulfillmentMode(
  role: UserRole | undefined,
): boolean {
  return ordersFulfillmentScope(role) === null;
}

export function canEditOrderDetails(
  role: UserRole | undefined,
  allowedActions?: AllowedActions,
): boolean {
  return (
    (role === 'company_admin' || isOpsOfficeRole(role)) &&
    managerMay(role, 'manager_orders', allowedActions)
  );
}

/**
 * Operatsiya hisobotlari (buyurtma/xizmat/workforce/mijoz) — pul hisobotisiz.
 * To‘liq `/reports` (moliya bilan) faqat rahbarda.
 */
export function canAccessOpsReports(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'manager';
}

/**
 * Xodimlar statistikasi (`/reports/workforce`) — qolgan hisobotlardan
 * KENGROQ doira.
 *
 * Kassir xodimga pul beradi va «nima uchun shuncha?» degan savolga javob
 * berishi kerak; javob esa shu hisobotda. Yangi ma'lumot ochilmaydi —
 * summalar allaqachon «Xodim hisoblari»da ko'rinadi, bu yerda ularning
 * ORTIDAGI ish bor. Buyurtma/xizmat/mijoz hisobotlari o'z joyida qoladi.
 */
export function canAccessWorkforceReports(
  role: UserRole | undefined,
): boolean {
  return canAccessOpsReports(role) || role === 'cashier';
}

/**
 * Menyuni o'zgartiradigan korxona sozlamalari (`/companies/branding` dan).
 * Amal huquqlaridan farqli: bu «modul yoqilganmi», «kim qila oladi» emas.
 */
export interface NavFlags {
  /** Xodimga ruxsat berilgan sex ishlari (`AuthUser.workshopJobs`). */
  workshopJobs?: WorkshopJobs;
  /**
   * Yuvish bo'limlari (`/item-works/lines`) — menyuda ish turi emas,
   * bo'lim turadi. Berilmasa (mobil, AI sahifalari, xato) — eski «Yuvish» /
   * «Qadoqlash»; bo'sh ro'yxat — hali yuklanmagan.
   */
  workshopLines?: {
    id: string;
    name: string | null;
    count: number;
    /** Xodimning qo'lidagi buyumlar («Qo'limda»). */
    hand?: number;
    steps: { key: string; kind: 'wash' | 'pack' | 'work'; name: string | null; waiting: number; active: number }[];
  }[];
  /** Sexda qo'shimcha ish bor va odamga tegishli (`/item-works/summary`). */
  itemWorks?: boolean;
  /** Ichki tartib-qoidalar bo'limi yoqilganmi. Berilmasa — yoqilgan. */
  internalRules?: boolean;
  /**
   * Davomat moduli yoqilganmi. Berilmasa — O'CHIQ: modul default o'chiq,
   * va bayroqni uzatmaydigan mijozda (hali ekrani yo'q mobil) band
   * chiqmasligi kerak.
   */
  attendance?: boolean;
  /**
   * Mijoz botidan buyurtma qabul qilinadimi («Murojaatlar» bandi).
   * Berilmasa — O'CHIQ: bayroqni uzatmaydigan mijozda (mobil — ekrani
   * hali yo'q) ochilmaydigan band chiqmasin.
   */
  orderRequests?: boolean;
  /**
   * IP telefoniya ulangan — «Telefoniya» bandi faqat shunda (Kommo naqshi:
   * telefon belgisi faqat integratsiya ulanganda). Berilmasa — O'CHIQ.
   */
  telephony?: boolean;
  /**
   * «Mashinalar» (GPS tracker) bandi. Berilmasa — O'CHIQ: bayroqni
   * uzatmaydigan eski mijozda ochilmaydigan band chiqmasin (web va mobil
   * uzatadi).
   */
  vehicles?: boolean;
  /**
   * «Logistika → Xarita» bandi. Berilmasa — O'CHIQ: mobilda bu sahifaning
   * ekrani yo'q (u yerda xarita «Mashinalar» ichida), web uzatadi.
   */
  logisticsMap?: boolean;
  /** «Qaytgan buyurtmalar», «Bajarilmagan ishlar» — hozircha faqat web. */
  logisticsPages?: boolean;
  /**
   * «Tahlil» sahifasi (`/insights`). Berilmasa — O'CHIQ: mobilda ekrani
   * hali yo'q, ochilmaydigan band chiqmasin (faqat web uzatadi).
   */
  insights?: boolean;
}

/**
 * «Tahlil» — biznes tahlili: topilmalar, ko'rsatkichlar, chegaralar.
 * Rahbar va menejer (menejerda pul sohasi yo'q — serverda ham).
 */
export function canAccessInsights(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'manager';
}

/** Bosh sahifaning yonida: «hozir nima» ↔ «biznes qanday ketyapti». */
function withInsights(
  role: UserRole | undefined,
  flags?: NavFlags,
): NavItem[] {
  if (flags?.insights !== true || !canAccessInsights(role)) return [];
  return [{ to: '/insights', labelKey: 'nav.insights', icon: Lightbulb }];
}

/** Mashinalarni ko'rish — logistika xaritasini ko'radiganlar (serverda ham). */
export function canAccessVehicles(role: UserRole | undefined): boolean {
  return canAccessOperationsBoards(role);
}

/**
 * Mashinalarni boshqarish — sozlanadigan amal (`vehicle_manage`, default
 * rahbar va menejer): qo'shish, tahrir, arxiv, haydovchiga berish.
 */
export function canManageVehicles(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'vehicle_manage', perms, allowedActions);
}

/**
 * Dvigatelni masofadan bloklash / yoqish — ALOHIDA sozlanadigan amal
 * (`vehicle_engine_control`, default faqat rahbar). Holatni ko'rish bu
 * huquq EMAS — mashinani ko'radigan hamma ko'radi.
 */
export function canControlVehicleEngine(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'vehicle_engine_control', perms, allowedActions);
}

/**
 * Qo'ng'iroq qilib buyurtma ochadiganlar — qo'ng'iroqlar bo'limi bilan bir
 * xil rollar (rahbar, menejer, operator).
 */
export function canAccessOrderRequests(role: UserRole | undefined): boolean {
  return canAccessFollowUps(role);
}

/**
 * «Murojaatlar» — «Yangi buyurtma» ning yonida: bu kiruvchi BUYURTMA,
 * qayta qo'ng'iroq emas. Avval so'rovlar «Rejalashtirilgan qo'ng'iroqlar»
 * ichida aralashib turardi va foydalanuvchi buni rad etgan.
 */
function withOrderRequests(
  role: UserRole | undefined,
  flags?: NavFlags,
): NavEntry[] {
  if (!canAccessOrderRequests(role) || flags?.orderRequests !== true) return [];
  const item: NavItem = {
    to: '/order-requests',
    labelKey: 'nav.orderRequests',
    icon: MessagesSquare,
    badgeKey: 'orderRequests',
  };
  // Uch savol — uch sahifa, «Tsex» kabi (egasi, 2026-12-26). Operatorda ikkitasi:
  // suhbatlar va bosqichlar (2026-12-27); «kimda qancha» — nazorat, u rahbar va
  // menejerniki. Son bitta bandda: guruh yopilganda o'ziga ko'chadi.
  const supervisor = canSuperviseLeads(role);
  return [
    {
      labelKey: 'nav.orderRequests',
      icon: MessagesSquare,
      mobileItem: supervisor
        ? { ...item, to: '/order-requests/overview', alsoActivePaths: ['/order-requests'] }
        : item,
      children: [
        ...(supervisor
          ? [{ to: '/order-requests/overview', labelKey: 'nav.leadOverview', icon: Gauge }]
          : []),
        {
          ...item,
          labelKey: 'nav.leadChats',
          icon: MessageSquareText,
          excludeActivePaths: ['/order-requests/overview', '/order-requests/stages'],
        },
        { to: '/order-requests/stages', labelKey: 'nav.leadStages', icon: Columns3 },
      ],
    },
  ];
}

/** Murojaatlar nazorati — kimda qancha: rahbar va menejer (serverda ham). */
export function canSuperviseLeads(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'manager';
}

/** Kun taxtasi, tabel va qo'lda tuzatish — rahbar va menejer (serverda ham). */
export function canManageAttendance(role: UserRole | undefined): boolean {
  return role === 'company_admin' || role === 'manager';
}

/**
 * «Davomat» bandi — korxona modulni yoqqan bo'lsa HAMMA rolda: xodim
 * o'zinikini belgilaydi va ko'radi, rahbar va menejer — taxta va tabel.
 */
function withAttendance(flags?: NavFlags): NavItem[] {
  if (flags?.attendance !== true) return [];
  return [{ to: '/attendance', labelKey: 'nav.attendance', icon: CalendarCheck2 }];
}

/**
 * «Tartib-qoidalar» bandi — korxona uni o'chirmagan bo'lsa HAMMA rolda.
 *
 * Nomi ataylab «Ish qoidalari» EMAS: u nom Sozlamalardagi tab bilan
 * to'qnashardi va bir rolda ikkita bir xil nom bo'lsa AI javobidagi
 * havola qaysi sahifaga ketishi noaniq bo'lib qolardi.
 */
function rulesNavItem(flags?: NavFlags): NavItem | null {
  if (flags?.internalRules === false) return null;
  return { to: '/rules', labelKey: 'nav.rules', icon: BookMarked };
}

/** Ro'yxat ichida ishlatish uchun (`...withRules(flags)`). */
function withRules(flags?: NavFlags): NavItem[] {
  const item = rulesNavItem(flags);
  return item ? [item] : [];
}

/**
 * Yo'qotish ishlari — sozlanadigan amal (`loss_resolve`) ostida.
 *
 * Menyuda ALOHIDA band va bu ataylab: buyum oqimdan chiqib ketgani uchun
 * u hech bir navbatda (`/tasks`, `/operations/*`) ko'rinmaydi, hisobot esa
 * «davr ichida qancha turdi?» degan boshqa savolga javob beradi. Bandi
 * bo'lmasa ochiq ish hech kimning ekranida turmasdi.
 */
export function canAccessLosses(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): boolean {
  return canDoAction(role, 'loss_resolve', perms, allowedActions);
}

function withLosses(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
): NavItem[] {
  if (!canAccessLosses(role, perms, allowedActions)) return [];
  return [
    {
      to: '/losses',
      labelKey: 'nav.losses',
      icon: PackageX,
      badgeKey: 'losses',
    },
  ];
}

export function getNavItems(
  role: UserRole | undefined,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
  flags?: NavFlags,
): NavEntry[] {
  if (role === 'super_admin') {
    return [
      { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      { to: '/companies', labelKey: 'nav.companies', icon: Building2 },
      // Tariflar, obuna to'lovlari va qoidalari — bitta bo'lim (2026-12-05).
      { to: '/platform/billing', labelKey: 'nav.platformBilling', icon: ReceiptText },
      // Korxonalar SMS puli va sarfi — faqat ko'rish (owner 2026-12-06).
      { to: '/platform/sms', labelKey: 'nav.platformSms', icon: MessageSquareText },
      { to: '/platform/ai', labelKey: 'nav.platformAi', icon: Sparkles },
      { to: '/platform/audit', labelKey: 'nav.platformAudit', icon: ScrollText },
      // «Hodisa navbati» menyuda yo'q (rahbar, 2026-12-05): odatda bo'sh texnik
      // sahifa. Bajarilmagan qator chiqsa Bosh sahifadagi «Nazorat» kartasi
      // ko'rsatadi; sahifaga «Platforma jurnali»dan ham o'tiladi.
      { to: '/settings', labelKey: 'nav.settings', icon: Settings },
    ];
  }

  if (isFieldRole(role)) {
    const fieldRole = role;
    const items: NavEntry[] = [
      { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    ];

    // Yuvuvchi / qadoqlovchi — o‘z bo‘limi asosiy kirish (eski /tasks o‘rniga).
    const jobs = workshopJobsOf(fieldRole, flags?.workshopJobs);
    if (isWorkshopWorker(fieldRole) && flags?.workshopLines) {
      items.push(...workerLineItems(flags.workshopLines));
    } else if (isWorkshopWorker(fieldRole)) {
      jobs.forEach((job, index) =>
        items.push({
          to: `/workshop/${job}`,
          labelKey: job === 'wash' ? 'nav.workshopWash' : 'nav.workshopPack',
          icon: job === 'wash' ? Droplets : Package,
          badgeKey: index === 0 ? 'tasks' : 'extraTasks',
        }),
      );
      if (flags?.itemWorks) items.push(ITEM_WORKS_NAV);
    } else if (fieldRole === 'driver') {
      // Bosh sahifadan alohida: «Hozir» — bajariladigan ish, «Reja» — manzara.
      items.push(
        {
          to: '/tasks',
          labelKey: 'nav.driverNow',
          icon: Navigation,
          badgeKey: 'tasks',
          excludeActivePaths: ['/tasks/plan'],
        },
        { to: '/tasks/plan', labelKey: 'nav.driverPlan', icon: CalendarDays },
      );
    } else {
      items.push({
        to: '/tasks',
        labelKey: 'nav.tasks',
        icon: ClipboardList,
        badgeKey: 'tasks',
      });
    }

    if (canAccessMyCash(fieldRole, allowedActions, perms)) {
      items.push({
        to: '/my-cash',
        labelKey: 'nav.myCash',
        icon: Banknote,
        badgeKey: 'myCash',
      });
    }

    // Shaxsiy sahifalar — IKKITA: pul («Hisobim») va ish natijasi
    // («Natijalarim»). Ilgari beshta edi va bir xil pul raqami uch sahifada
    // takrorlanardi; eski manzillar shu ikkisiga yo'naltiriladi.
    items.push(
      { to: '/my-account', labelKey: 'nav.myAccount', icon: HandCoins },
      { to: '/my-work', labelKey: 'nav.myWork', icon: Activity },
    );

    // Pipeline: sozlamada sex/ombor huquqi bor xodim (yuvuvchi/qadoqlovchi
    // bo‘limi yuqorida alohida — bu yerda qabul/ombor/tayyor).
    items.push(
      ...inSection('daily', [
        ...workshopNavGroup(fieldRole, flags, perms, allowedActions),
        ...logisticsNavGroup(fieldRole, flags),
      ]),
    );

    items.push(
      ...inSection('daily', [
        {
          to: '/orders',
          labelKey: 'nav.orders',
          icon: ShoppingBag,
          ...(fieldRole === 'on_site_washer'
            ? {}
            : { badgeKey: 'urgent' as const }),
        },
        { to: '/finance/expenses', labelKey: 'nav.expenses', icon: TrendingDown },
      ]),
    );

    items.push(...inSection('company', [...withAttendance(flags), ...withRules(flags)]));

    // Sozlamalar bandi YO'Q: xodimda faqat shaxsiy sozlamalar bor, ular
    // o'ng tepadagi ism menyusida (2026-12-04, Sozlamalar qayta tuzildi).
    return items;
  }

  const customer = customerNavItems(role, flags);
  const personal = inSection('personal', [
    { to: '/my-account', labelKey: 'nav.myAccount', icon: HandCoins },
    { to: '/my-work', labelKey: 'nav.myWork', icon: Activity },
  ]);
  const orders: NavItem = {
    to: '/orders',
    labelKey: 'nav.orders',
    icon: ShoppingBag,
    badgeKey: 'urgent',
    excludeActivePaths: ['/orders/new'],
  };

  // Operator — ishi GURUHSIZ, ish tartibida: avval kutayotgan mijoz, keyin
  // qo'ng'iroq, keyin buyurtma. O'z hisobi oxirida (rahbar, 2026-12-23).
  if (role === 'operator') {
    return [
      { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      ...inSection('daily', [
        ...customer.requests,
        ...customer.quality,
        orders,
        READY_ORDERS_NAV,
        ...customer.customers,
        ...customer.telephony,
        ...workshopNavGroup(role, flags, perms, allowedActions),
        ...logisticsNavGroup(role, flags, false),
      ]),
      ...inSection('marketing', marketingNavItems(role, perms, allowedActions)),
      ...inSection('control', withLosses(role, perms, allowedActions)),
      ...personal,
      ...inSection('personal', [...withAttendance(flags), ...withRules(flags)]),
    ];
  }

  // Menejer — NAZORAT: ko'radi; yozish amallari «Menejer huquqlari» dan.
  // Pul va sozlamalar (xodim/xizmat/korxona) yo'q. Sexda ishlamaydi.
  if (role === 'manager') {
    return [
      { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      ...withInsights(role, flags),
      ...inSection('daily', [
        orders,
        ...customer.requests,
        ...customer.customers,
        ...customer.quality,
        ...customer.telephony,
        ...workshopNavGroup(role, flags, perms, allowedActions),
        ...logisticsNavGroup(role, flags),
      ]),
      ...inSection('marketing', marketingNavItems(role, perms, allowedActions)),
      ...inSection('control', [
        reportsNavGroup(false),
        ...withLosses(role, perms, allowedActions),
        // Menejer davomatda hammani ko'radi — bu nazorat, shaxsiy sahifa emas.
        ...withAttendance(flags),
      ]),
      ...personal,
      ...inSection('personal', withRules(flags)),
    ];
  }

  // Hisobchi: moliya domeni + buyurtma/mijozlarni faqat ko'rish.
  if (role === 'cashier') {
    return [
      { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
      { to: '/my-account', labelKey: 'nav.myAccount', icon: HandCoins },
      { to: '/my-work', labelKey: 'nav.myWork', icon: Activity },
      ...inSection('daily', [
        { to: '/orders', labelKey: 'nav.orders', icon: ShoppingBag, badgeKey: 'urgent' },
        { to: '/customers', labelKey: 'nav.customers', icon: Users },
      ]),
      ...inSection('money', [financeNavGroup(), payrollNavGroup()]),
      ...inSection('control', [
        // Kimga qancha to'lashni shu yerdan tekshiradi — to'liq hisobot
        // guruhi emas, faqat xodimlar statistikasi.
        { to: '/reports/workforce', labelKey: 'nav.workforceStats', icon: ChartColumn },
        ...withLosses(role, perms, allowedActions),
      ]),
      ...inSection('company', [...withAttendance(flags), ...withRules(flags)]),
    ];
  }

  // company_admin (va noma'lum rol fallback)
  const items: NavEntry[] = [
    { to: '/', labelKey: 'nav.dashboard', icon: LayoutDashboard },
    ...withInsights(role, flags),
    ...inSection('daily', [
      orders,
      ...customer.requests,
      ...customer.customers,
      ...customer.quality,
      ...customer.telephony,
      ...workshopNavGroup('company_admin', flags, perms, allowedActions),
      ...logisticsNavGroup('company_admin', flags),
    ]),
    ...inSection('marketing', marketingNavItems(role, perms, allowedActions)),
  ];

  if (canAccessFinance(role)) {
    items.push(...inSection('money', [financeNavGroup(role), payrollNavGroup()]));
  }

  items.push(
    ...inSection('control', [
      ...(role === 'company_admin' ? [reportsNavGroup(true), auditNavItem()] : []),
      ...withLosses(role, perms, allowedActions),
    ]),
  );

  const companyItems: NavItem[] = [];
  if (canManageUsers(role)) {
    companyItems.push({ to: '/users', labelKey: 'nav.users', icon: UserCog });
  }
  if (canManageServices(role)) {
    companyItems.push({ to: '/services', labelKey: 'nav.services', icon: Tags });
  }
  // Bir marta sozlanadi: faqat «Yuvish» sahifasidagi tugma bilan egasi topa olmadi (2026-12-08).
  if (role === 'company_admin') {
    companyItems.push({ to: '/workshop/lines', labelKey: 'washLines.title', icon: Split });
  }
  items.push(
    ...inSection('company', [
      ...companyItems,
      ...withAttendance(flags),
      ...withRules(flags),
      { to: '/settings', labelKey: 'nav.settings', icon: Settings, badgeKey: 'setup' },
    ]),
  );

  return items;
}

/**
 * Telefon pastki panelidagi bandlar — rolning ENG KO'P ochadigan ishi.
 * Ilgari menyuning birinchi uch guruhsiz bandi olinardi: operatorda «Hisobim»
 * va «Natijalarim» chiqib, «Murojaatlar» menyu ichida qolardi (2026-12-23).
 * Ro'yxatda yo'q rolda (yoki bandi hali yuklanmaganda) — avvalgi tartib.
 */
const MOBILE_TAB_PATHS: Partial<Record<UserRole, string[]>> = {
  operator: ['/', '/order-requests', '/orders'],
  // Rahbar va menejerda «Murojaatlar» — har kuni qaraladigan son shunda; «Tahlil» menyuda
  // (egasi tasdiqlagan maket, 2026-12-26).
  company_admin: ['/', '/order-requests/overview', '/orders'],
  manager: ['/', '/order-requests/overview', '/orders'],
  cashier: ['/', '/cash-handover', '/orders'],
};

export function getMobileTabs(
  entries: NavEntry[],
  role: UserRole | undefined,
  count: number,
): NavItem[] {
  // Guruhning telefon uchun bandi o'z sahifasidan oldin: nomi «Murojaatlar», «Umumiy holat» emas.
  const leaves = entries.flatMap((e) =>
    isNavGroup(e) ? [...(e.mobileItem ? [e.mobileItem] : []), ...e.children] : [e],
  );
  const chosen = ((role && MOBILE_TAB_PATHS[role]) ?? [])
    .map((to) => leaves.find((i) => i.to === to))
    .filter((i): i is NavItem => Boolean(i));
  const rest = entries
    .flatMap((e) => (isNavGroup(e) ? (e.mobileItem ? [e.mobileItem] : []) : [e]))
    .filter((i) => !chosen.some((c) => c.to === i.to));
  return [...chosen, ...rest].slice(0, count);
}

export function canAccessRoute(
  role: UserRole | undefined,
  pathname: string,
  perms?: ActionPermissions,
  allowedActions?: AllowedActions,
  jobs?: WorkshopJobs,
): boolean {
  if (!role) return false;
  if (role === 'super_admin') {
    return ['/', '/companies', '/settings', '/platform'].some(
      (p) => pathname === p || (p !== '/' && pathname.startsWith(p)),
    );
  }

  if (pathname === '/' || pathname === '/settings') {
    return true;
  }

  // Yo'qotish ishlari — sozlanadigan amal. Menyuni yashirish himoya EMAS,
  // shuning uchun marshrut ham shu huquq bilan yopiladi (serverda ham).
  if (pathname.startsWith('/losses')) {
    return canAccessLosses(role, perms, allowedActions);
  }

  // Tartib-qoidalar — hamma rolga ochiq. Korxona modulni o'chirgan bo'lsa
  // menyu bandi yo'qoladi, marshrutni esa sahifaning o'zi yopadi (server
  // `enabled: false` qaytaradi) — bu yerda rol bo'yicha cheklov yo'q.
  if (pathname.startsWith('/rules')) return true;

  if (pathname.startsWith('/insights')) return canAccessInsights(role);

  // AI yordamchi sahifasi — har xodim (yon panel bilan bir xil; super admin
  // yuqorida qaytgan). Menyuda yo'q, paneldagi tugma bilan ochiladi.
  if (pathname === '/assistant') return true;

  // Davomat — hamma rolga ochiq (xodim o'zinikini ko'radi). Modul o'chiq
  // bo'lsa sahifaning o'zi yopadi; taxta va tabelni server rol bilan to'sadi.
  if (pathname.startsWith('/attendance')) return true;

  // Buyum sahifasi (to'liq ma'lumot va tarix) — admin va menejer.
  // Haqiqiy manzil `/orders/<buyurtma>/items/<buyum>`, ya'ni `/orders/items`
  // prefiksi unga MOS KELMAYDI: faqat prefiksga qaralganda buyum sahifasi
  // pastdagi umumiy `/orders` shoxiga tushib, hamma rolga ochiq bo'lib
  // qolardi (AI javobidagi havola ham shu yo'l bilan tekshiriladi).
  // Qisqa shakl marshrut guardlari uchun saqlanadi.
  if (
    pathname.startsWith('/orders/items') ||
    /^\/orders\/[^/]+\/items\//.test(pathname)
  ) {
    return role === 'company_admin' || role === 'manager';
  }

  if (pathname.startsWith('/orders')) {
    if (pathname === '/orders/new') return canCreateOrder(role, allowedActions);
    return true;
  }

  if (pathname.startsWith('/workflow')) {
    return canAccessTasks(role);
  }
  if (pathname.startsWith('/tasks')) {
    // Haqiqiy uy — haydovchi/joyida; qolganlar TasksPage da workshop/ready ga yo‘naltiriladi.
    return (
      canAccessTasks(role) ||
      role === 'washer' ||
      role === 'packager' ||
      role === 'manager' ||
      role === 'company_admin' ||
      role === 'operator'
    );
  }
  if (pathname.startsWith('/ready-orders')) {
    return canAccessReadyOrders(role);
  }
  if (pathname.startsWith('/dispatch')) {
    return canAccessDispatch(role, perms, allowedActions);
  }
  if (pathname.startsWith('/intake') || pathname.startsWith('/returned-orders')) {
    return canAccessIntake(role, perms, allowedActions);
  }
  if (pathname.startsWith('/failed-visits')) return canAccessOperationsBoards(role);
  if (pathname.startsWith('/warehouse')) {
    return canAccessWarehouse(role, allowedActions, perms);
  }
  if (
    pathname.startsWith('/workshop/wash')
  ) {
    return canAccessWorkshopDepartment(role, 'wash', jobs);
  }
  if (pathname.startsWith('/workshop/line/')) {
    return isWorkshopWorker(role) || canAccessOperationsBoards(role);
  }
  if (pathname.startsWith('/workshop/overview')) return canAccessOperationsBoards(role);
  if (pathname.startsWith('/workshop/items') || pathname.startsWith('/workshop/places')) {
    return canAccessWorkshopItems(role);
  }
  if (pathname.startsWith('/workshop/lines')) return role === 'company_admin';
  if (pathname.startsWith('/workshop/works')) return canAccessItemWorks(role);
  if (pathname.startsWith('/workshop/pack')) {
    return canAccessWorkshopDepartment(role, 'pack', jobs);
  }
  if (pathname.startsWith('/workshop-locations')) {
    return canAccessWorkshopLocations(role);
  }
  // Eski aralash «Sex» — bo‘limlarga yo‘naltiriladi; ochish ofisga.
  if (pathname.startsWith('/operations/workshop')) {
    return canAccessOperationsBoards(role);
  }
  if (pathname.startsWith('/my-work')) return isFieldRole(role) || canAccessMyStats(role);
  if (pathname.startsWith('/my-pay')) return canAccessMyPay(role);
  if (pathname.startsWith('/my-account')) return canAccessMyAccountSelf(role);
  if (pathname.startsWith('/my-penalties')) return canAccessMyPenalties(role);
  if (pathname.startsWith('/my-stats')) return canAccessMyStats(role);
  if (pathname.startsWith('/my-reports')) return canAccessMyReports(role);
  if (pathname.startsWith('/my-cash')) {
    return canAccessMyCash(role, allowedActions, perms);
  }
  if (pathname.startsWith('/cash-handover')) return canManageCashHandover(role);
  if (pathname.startsWith('/audit')) return role === 'company_admin';
  if (pathname.startsWith('/finance/audit')) return role === 'company_admin';
  if (pathname.startsWith('/security/audit')) return role === 'company_admin';
  if (pathname.startsWith('/finance/expenses')) return canAccessExpenses(role);
  if (pathname.startsWith('/finance/owner')) return role === 'company_admin';
  if (pathname.startsWith('/finance')) return canAccessFinance(role);
  if (pathname.startsWith('/payroll')) return canAccessFinance(role);
  if (pathname.startsWith('/incentives')) return canAccessFinance(role);
  if (pathname.startsWith('/rewash')) return canAccessFinance(role);
  if (pathname.startsWith('/reports/finance')) {
    return role === 'company_admin';
  }
  if (pathname.startsWith('/reports/cash-flow')) return role === 'company_admin';
  if (pathname.startsWith('/reports/workforce')) {
    return canAccessWorkforceReports(role);
  }
  if (pathname.startsWith('/reports')) return canAccessOpsReports(role);
  if (pathname.startsWith('/operations')) {
    return canAccessOperationsBoards(role);
  }
  if (pathname.startsWith('/vehicles')) return canAccessVehicles(role);
  if (pathname.startsWith('/debtors')) return canAccessFinance(role);
  if (pathname.startsWith('/customers')) {
    if (pathname === '/customers/new') return canManageCustomers(role, allowedActions);
    return canViewCustomers(role);
  }
  if (pathname.startsWith('/follow-ups')) return canAccessFollowUps(role);
  if (pathname.startsWith('/order-requests/overview')) return canSuperviseLeads(role);
  if (pathname.startsWith('/order-requests')) return canAccessOrderRequests(role);
  if (pathname.startsWith('/customer-results')) return canAccessCustomerResults(role);
  if (pathname.startsWith('/announcements')) return role === 'company_admin';
  if (pathname.startsWith('/articles')) return role === 'company_admin';
  if (pathname.startsWith('/promo-sms')) {
    return canSendPromoSms(role, perms, allowedActions);
  }
  if (pathname === '/sms' || pathname.startsWith('/sms/')) return role === 'company_admin';
  if (pathname.startsWith('/promotions')) {
    return canManagePromotions(role, perms, allowedActions);
  }
  if (pathname.startsWith('/services')) return canManageServices(role);
  // Xodim KARTASI (`/users/:id`) — kassir (hisob + natija) va menejer
  // (natija) ham ochadi, tablar rolga qarab. Ro'yxat va yangi xodim — rahbar.
  if (/^\/users\/(?!new(\/|$))[^/]+/.test(pathname)) {
    return canOpenWorkerCard(role);
  }
  if (pathname.startsWith('/users')) return canManageUsers(role);

  return false;
}
