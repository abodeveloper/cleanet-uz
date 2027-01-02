/**
 * «Qanday ishlaydi?» — moliya yo'riqnomasi, endi FAQAT mobil ilova uchun
 * (`MoneyGuideSheet`, muzlatilgan). Veb 2027-01-02 dan lavozim yo'riqnomalarini
 * ko'rsatadi (`modules/guide`). Matnlar `moneyGuide.*` dan.
 *
 * Ilgari tizimda har bir ekran bor edi, lekin «haydovchi pul olib keldi —
 * endi nima qilaman?» degan savolga hech qayerda javob yo'q edi va odam
 * keyingi qadamni bilmasdi (foydalanuvchi aytgani). Yo'riqnoma HOLAT
 * bo'yicha yozilgan, ekran bo'yicha emas: har holatda qadamlar va har
 * qadamda — o'sha ish qilinadigan sahifa.
 *
 * Qadam matnida sozlanadigan amalning ROL NOMI yozilmaydi (docs/agents/money/owner-and-screens.md
 * qoidasi); kassa va to'lov rollari sozlanmaydi.
 */
export type GuideRole =
  | 'company_admin'
  | 'cashier'
  | 'driver'
  | 'on_site_washer';

export interface GuideStep {
  /** `moneyGuide.scenarios.<id>.<key>` */
  key: string;
  /** Shu qadam qilinadigan sahifa (bo'lmasa — havolasiz). */
  href?: string;
}

export interface GuideScenario {
  id: string;
  roles: GuideRole[];
  /** Shu sahifalarda holat BIRINCHI va ochiq ko'rsatiladi. */
  pages: string[];
  steps: GuideStep[];
}

const STAFF: GuideRole[] = ['company_admin', 'cashier'];

export const MONEY_GUIDE: GuideScenario[] = [
  {
    id: 'driverHandover',
    roles: ['driver', 'on_site_washer'],
    pages: ['/my-cash'],
    steps: [
      { key: 'step1' },
      { key: 'step2', href: '/my-cash' },
      { key: 'step3' },
      { key: 'step4' },
    ],
  },
  {
    id: 'receiveFromStaff',
    // Pulni faqat kassir qabul qiladi (kassa-model.md, 0-qoida).
    roles: ['cashier'],
    pages: ['/cash-handover'],
    steps: [
      { key: 'step1', href: '/cash-handover' },
      { key: 'step2' },
      { key: 'step3' },
      { key: 'step4' },
      { key: 'step5', href: '/finance/cashboxes' },
      { key: 'step6', href: '/finance/cash-close' },
    ],
  },
  {
    id: 'spend',
    roles: STAFF,
    pages: ['/finance/expenses'],
    steps: [
      { key: 'step1', href: '/finance/expenses' },
      { key: 'step2' },
      { key: 'step3' },
    ],
  },
  {
    id: 'payroll',
    roles: STAFF,
    pages: ['/payroll/payday'],
    steps: [
      { key: 'step1', href: '/payroll/payday' },
      { key: 'step2' },
      { key: 'step3' },
    ],
  },
  {
    id: 'closeDay',
    // Kunni kassani ushlab turgan kassir yopadi; rahbar — «Kamomad» holati.
    roles: ['cashier'],
    pages: ['/finance/cash-close', '/finance/cashboxes'],
    steps: [
      { key: 'step1', href: '/finance/cash-close' },
      { key: 'step2' },
      { key: 'step3' },
      { key: 'step4' },
      { key: 'step5' },
    ],
  },
  {
    // Bitta qutida navbat bilan ishlaydigan kassirlar (kassa-model.md,
    // 6-qoida). `pages` bo'sh: «Kunlik yopish»da birinchi holat avvalgidek
    // kunni yopish bo'lib qoladi.
    id: 'shiftHandover',
    roles: ['cashier'],
    pages: [],
    steps: [
      { key: 'step1', href: '/finance/cash-close' },
      { key: 'step2' },
      { key: 'step3' },
      { key: 'step4' },
    ],
  },
  {
    // Kamomad chiqqandan keyin NIMA QILINADI — ilgari bu savolga tizimda
    // javob yo'q edi (farq yozilardi-yu, u bilan ishlash joyi bo'lmasdi).
    id: 'shortage',
    roles: ['company_admin'],
    pages: ['/finance/closed-days', '/finance/cash-close'],
    // step4 — «Yopilgan kunni tuzatish» (kassa-model.md, 4-qoida).
    steps: [
      { key: 'step1', href: '/finance/closed-days' },
      { key: 'step2' },
      { key: 'step3' },
      { key: 'step4', href: '/finance/cash-close' },
    ],
  },
  {
    id: 'ownerReceive',
    roles: ['company_admin'],
    pages: ['/finance/cashboxes'],
    steps: [
      { key: 'step1', href: '/finance/cashboxes' },
      { key: 'step2' },
      { key: 'step3' },
    ],
  },
  {
    id: 'ownerTake',
    roles: ['company_admin'],
    pages: ['/finance/owner'],
    steps: [
      { key: 'step1', href: '/finance/owner' },
      { key: 'step2' },
      { key: 'step3' },
    ],
  },
  {
    id: 'click',
    roles: STAFF,
    pages: [],
    steps: [{ key: 'step1' }, { key: 'step2' }, { key: 'step3', href: '/finance/cashboxes' }],
  },
];

/** Rol uchun holatlar; joriy sahifaga tegishlisi BIRINCHI. */
export function guideFor(role: string | undefined, pathname: string): GuideScenario[] {
  const mine = MONEY_GUIDE.filter((s) => s.roles.includes(role as GuideRole));
  const rank = (s: GuideScenario) => (s.pages.some((p) => pathname.startsWith(p)) ? 0 : 1);
  return [...mine].sort((a, b) => rank(a) - rank(b));
}
