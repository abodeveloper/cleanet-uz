import type { ReadinessKey } from './types';

/**
 * Har band QAYERDA tuzatiladi. Sof fayl (UI import qilmaydi) — mobil ham
 * ishlatadi. Sozlamalar tablari `?tab=` bilan ochiladi (`useUrlTabs`).
 */
export const READINESS_HREF: Record<ReadinessKey, string> = {
  services: '/services',
  pay_plans: '/users',
  service_rates: '/settings?tab=payroll',
  drivers: '/users',
  profile: '/settings?tab=company',
  opening_balance: '/finance/cashboxes',
  work_rules: '/settings?tab=work-rules',
  payroll_settings: '/settings?tab=payroll',
  click: '/settings?tab=company-click',
  customer_bot: '/settings?tab=customer-bot',
};

/** «Ko'rib chiqdim» bilan yopiladigan bandlar (backend `READINESS_REVIEWABLE`). */
export const READINESS_REVIEWABLE: readonly ReadinessKey[] = [
  'drivers',
  'profile',
  'opening_balance',
  'work_rules',
  'payroll_settings',
];
