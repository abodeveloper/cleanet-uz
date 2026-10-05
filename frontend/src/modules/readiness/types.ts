/**
 * Ishga tayyorlik — backend `common/settings/company-readiness.ts` aksi.
 * Kalitlar va darajalar o'sha yerda; bu yerda faqat tiplar.
 */
export type ReadinessLevel = 'blocker' | 'review' | 'optional';

export type ReadinessKey =
  | 'services'
  | 'pay_plans'
  | 'service_rates'
  | 'drivers'
  | 'profile'
  | 'opening_balance'
  | 'work_rules'
  | 'payroll_settings'
  | 'click'
  | 'customer_bot';

export interface ReadinessItem {
  key: ReadinessKey;
  level: ReadinessLevel;
  done: boolean;
  /** `done` faqat «ko'rib chiqdim» belgisidan kelgan. */
  reviewed: boolean;
  missing: string[];
  count: number;
}

export interface ReadinessResponse {
  items: ReadinessItem[];
  total: number;
  done: number;
  blockersLeft: number;
}
