import type { StaticImageData } from 'next/image';
import type { Locale } from './site';

import uz_dashboard from '@/assets/screens/uz/dashboard.webp';
import uz_orders from '@/assets/screens/uz/orders.webp';
import uz_requests from '@/assets/screens/uz/requests.webp';
import uz_logistics from '@/assets/screens/uz/logistics.webp';
import uz_map from '@/assets/screens/uz/map.webp';
import uz_vehicles from '@/assets/screens/uz/vehicles.webp';
import uz_insights from '@/assets/screens/uz/insights.webp';
import uz_cashboxes from '@/assets/screens/uz/cashboxes.webp';
import uz_payday from '@/assets/screens/uz/payday.webp';
import uz_attendance from '@/assets/screens/uz/attendance.webp';
import uz_warehouse from '@/assets/screens/uz/warehouse.webp';
import uz_wash from '@/assets/screens/uz/wash.webp';
import uz_customers from '@/assets/screens/uz/customers.webp';
import uz_reports from '@/assets/screens/uz/reports.webp';
import uz_order from '@/assets/screens/uz/order.webp';
import uz_rules from '@/assets/screens/uz/rules.webp';
import uz_audit from '@/assets/screens/uz/audit.webp';
import uz_staff from '@/assets/screens/uz/staff.webp';
import uz_pack from '@/assets/screens/uz/pack.webp';
import uz_intake from '@/assets/screens/uz/intake.webp';
import uz_finance from '@/assets/screens/uz/finance.webp';
import uz_closeday from '@/assets/screens/uz/closeday.webp';
import uz_bot from '@/assets/screens/uz/bot.webp';
import uz_assistant from '@/assets/screens/uz/assistant.webp';
import ru_dashboard from '@/assets/screens/ru/dashboard.webp';
import ru_orders from '@/assets/screens/ru/orders.webp';
import ru_requests from '@/assets/screens/ru/requests.webp';
import ru_logistics from '@/assets/screens/ru/logistics.webp';
import ru_map from '@/assets/screens/ru/map.webp';
import ru_vehicles from '@/assets/screens/ru/vehicles.webp';
import ru_insights from '@/assets/screens/ru/insights.webp';
import ru_cashboxes from '@/assets/screens/ru/cashboxes.webp';
import ru_payday from '@/assets/screens/ru/payday.webp';
import ru_attendance from '@/assets/screens/ru/attendance.webp';
import ru_warehouse from '@/assets/screens/ru/warehouse.webp';
import ru_wash from '@/assets/screens/ru/wash.webp';
import ru_customers from '@/assets/screens/ru/customers.webp';
import ru_reports from '@/assets/screens/ru/reports.webp';
import ru_order from '@/assets/screens/ru/order.webp';
import ru_rules from '@/assets/screens/ru/rules.webp';
import ru_audit from '@/assets/screens/ru/audit.webp';
import ru_staff from '@/assets/screens/ru/staff.webp';
import ru_pack from '@/assets/screens/ru/pack.webp';
import ru_intake from '@/assets/screens/ru/intake.webp';
import ru_finance from '@/assets/screens/ru/finance.webp';
import ru_closeday from '@/assets/screens/ru/closeday.webp';
import ru_bot from '@/assets/screens/ru/bot.webp';
import ru_assistant from '@/assets/screens/ru/assistant.webp';

/** Ekran qaysi sahifa ekani — manzil qatorida ko'rsatiladi. */
const PATHS = {
  dashboard: '/',
  orders: '/orders',
  requests: '/order-requests',
  logistics: '/operations/logistics',
  map: '/operations/logistics/map',
  vehicles: '/vehicles',
  insights: '/insights',
  cashboxes: '/finance/cashboxes',
  payday: '/payroll/payday',
  attendance: '/attendance',
  warehouse: '/warehouse',
  wash: '/workshop/wash',
  customers: '/customers',
  reports: '/reports/overview',
  order: '/orders/29',
  rules: '/settings',
  audit: '/audit/orders',
  staff: '/users',
  pack: '/workshop/pack',
  intake: '/intake',
  finance: '/reports/finance',
  closeday: '/finance/cash-close',
  bot: '/settings',
  assistant: '/assistant',
} as const;

export type ScreenKey = keyof typeof PATHS;

/**
 * ERP'ning haqiqiy ekranlari (vitrina stendidan, `scripts/capture-screens.mjs`),
 * har til o'z interfeys tilida.
 */
const IMAGES: Record<Locale, Record<ScreenKey, StaticImageData>> = {
  uz: { dashboard: uz_dashboard, orders: uz_orders, requests: uz_requests, logistics: uz_logistics, map: uz_map, vehicles: uz_vehicles, insights: uz_insights, cashboxes: uz_cashboxes, payday: uz_payday, attendance: uz_attendance, warehouse: uz_warehouse, wash: uz_wash, customers: uz_customers, reports: uz_reports, order: uz_order, rules: uz_rules, audit: uz_audit, staff: uz_staff, pack: uz_pack, intake: uz_intake, finance: uz_finance, closeday: uz_closeday, bot: uz_bot, assistant: uz_assistant },
  ru: { dashboard: ru_dashboard, orders: ru_orders, requests: ru_requests, logistics: ru_logistics, map: ru_map, vehicles: ru_vehicles, insights: ru_insights, cashboxes: ru_cashboxes, payday: ru_payday, attendance: ru_attendance, warehouse: ru_warehouse, wash: ru_wash, customers: ru_customers, reports: ru_reports, order: ru_order, rules: ru_rules, audit: ru_audit, staff: ru_staff, pack: ru_pack, intake: ru_intake, finance: ru_finance, closeday: ru_closeday, bot: ru_bot, assistant: ru_assistant },
};

export const screenOf = (locale: Locale, key: ScreenKey) => ({ img: IMAGES[locale][key], path: PATHS[key] });
