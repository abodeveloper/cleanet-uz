import type { ReadinessKey } from './types';

/**
 * Har band QAYERDA tuzatiladi. Sof fayl (UI import qilmaydi) — mobil ham
 * ishlatadi. Sozlamalar tablari `?tab=` bilan ochiladi (`useUrlTabs`).
 */
export const READINESS_HREF: Record<ReadinessKey, string> = {
  // Kassir — xodim: «Xodimlar»da qo'shiladi yoki mavjud xodimga rol beriladi.
  cashier: '/users',
  services: '/services',
  pay_plans: '/users',
  service_rates: '/settings?tab=payroll',
  drivers: '/users',
  profile: '/settings?tab=company',
  opening_balance: '/finance/cashboxes',
  // «Korxona → Mijozlar uchun aloqa → Xaritadagi joy» (davomatdagi sex joyi bilan bitta).
  workshop_location: '/settings?tab=company',
  click: '/settings?tab=company-click',
  customer_bot: '/settings?tab=customer-bot',
};
