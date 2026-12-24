import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import type { AssistantChart } from './assistant-charts';
import {
  OrderLifecycleStatus,
  OrderType,
  PaymentMethod,
  UserRole,
} from '../../../common/enums';

/** AI yordamchi ma'lumot tool nomlari. */
export type AssistantDataToolName =
  | 'dashboard_summary'
  | 'finance_summary'
  | 'overview_stats'
  | 'orders_report'
  | 'my_work_stats'
  | 'tasks_summary'
  | 'order_lookup'
  | 'debtors_summary'
  | 'debtors_top'
  | 'customer_debt_search'
  | 'customer_lookup'
  | 'finance_income_period'
  | 'expenses_summary'
  | 'expenses_period'
  | 'customers_report'
  | 'lead_results'
  | 'pending_orders'
  | 'business_health'
  | 'kpi_trend'
  | 'forecast'
  | 'anomalies'
  | 'workshop_analysis'
  | 'problem_orders'
  | 'rewash_breakdown'
  | 'staff_performance'
  | 'services_report'
  | 'pnl_report'
  | 'cash_close_history'
  | 'lapsed_customers'
  | 'vehicle_lookup'
  | 'drivers_live'
  | 'warehouse_counts'
  | 'cashboxes_summary'
  | 'attendance_today'
  | 'attendance_period'
  | 'trips_summary'
  | 'follow_ups_queue'
  | 'losses_open'
  | 'payroll_balances'
  | 'salary_paid'
  | 'cash_handovers'
  | 'owner_money_summary'
  | 'staff_cash_pending'
  | 'ops_counts'
  | 'order_requests_queue'
  | 'nearest_free_drivers'
  | 'packaging_racks'
  | 'readiness_status'
  | 'quality_stats'
  | 'rewash_open'
  | 'subscription_status'
  | 'services_catalog'
  | 'incentives_progress'
  | 'my_staff_cash'
  | 'orders_search'
  | 'customer_history'
  | 'order_timeline'
  | 'company_settings'
  | 'staff_detail'
  | 'audit_search'
  | 'vehicle_day'
  | 'my_alerts'
  | 'sms_account'
  | 'promotions_report'
  | 'complaints_open'
  | 'my_tasks'
  | 'my_pay'
  | 'my_rates'
  | 'my_attendance'
  | 'my_rewash'
  | 'my_expenses'
  | 'my_vehicle'
  | 'order_items'
  | 'calls_report'
  | 'staff_list'
  | 'day_plan'
  | 'cash_day'
  | 'ads_report'
  | 'approvals_pending'
  | 'ready_orders'
  | 'my_recent_actions'
  | 'orders_by_month'
  | 'workshop_now'
  | 'customer_bonus'
  | 'staff_penalties'
  | 'my_leads'
  | 'sms_campaigns'
  | 'announcements_report';

export type AssistantToolParams = {
  period?: DateRangePeriod;
  /** Ixtiyoriy oraliq boshi `YYYY-MM-DD` (Toshkent kuni) — `period` dan ustun. */
  dateFrom?: string;
  /** Oraliq oxiri `YYYY-MM-DD`; bo'sh — bugun. */
  dateTo?: string;
  /** Buyurtma raqami (#452) yoki UUID. */
  orderRef?: string;
  /** Mijoz ismi yoki telefon (qidiruv). */
  customerSearch?: string;
  /** Mashina davlat raqami yoki nomi (qidiruv). */
  plateSearch?: string;
  /** Faqat yo‘ldagi haydovchilar. */
  onRoadOnly?: boolean;
  /** Faqat muddati o‘tgan qarzdorlar. */
  overdueOnly?: boolean;
  limit?: number;
  /** Chiqim holati: pending | approved | rejected */
  expenseStatus?: 'pending' | 'approved' | 'rejected';
  /** Qo‘ng‘iroq navbati filtri. */
  followUpFilter?: 'all' | 'today' | 'overdue' | 'upcoming';
  /** Qo‘ng‘iroq turi. */
  followUpKind?: 'sales' | 'quality';
  /** Davomat sanasi YYYY-MM-DD (bo‘sh = bugun). */
  workDate?: string;
  /** Buyurtma qidiruvi: jarayondagi / yopilgan / hammasi. */
  orderStage?: 'open' | 'closed' | 'all';
  /** Buyurtma holati (aniq bosqich). */
  orderStatus?: OrderLifecycleStatus;
  orderType?: OrderType;
  /** Faqat shoshilinch. */
  urgentOnly?: boolean;
  /** Nazorat jurnali sohasi. */
  auditArea?:
    | 'all'
    | 'settings'
    | 'services'
    | 'payroll'
    | 'customers'
    | 'rules'
    | 'company';
  /** To'lov usuli (kirim filtri). */
  paymentMethod?: PaymentMethod;
  /** Xodim ismi (qidiruv). */
  staffSearch?: string;
  /** Muddat: o'tgan yoki bugun. */
  deadline?: 'overdue' | 'today';
};

export type AssistantToolCall = {
  name: AssistantDataToolName;
  params?: AssistantToolParams;
};

export type AssistantToolPlan = {
  needsData: boolean;
  tools: AssistantToolCall[];
  /**
   * Reja modeli javob bermadi (kvota/timeout). «Ma'lumot kerak emas» dan
   * farqi bor: bunda javob nuqsonli, shuning uchun keshlanmaydi va
   * kalit so‘z bo‘yicha zaxira tanlov ishlaydi.
   */
  failed?: boolean;
};

export type AssistantToolDefinition = {
  name: AssistantDataToolName;
  description: string;
  allowedRoles: UserRole[];
  defaultPeriod?: DateRangePeriod;
};

export type AssistantNavLinkKind = 'order' | 'customer' | 'page';

export type AssistantNavLink = {
  href: string;
  label: string;
  kind: AssistantNavLinkKind;
};

export type AssistantToolResult = {
  name: AssistantDataToolName;
  ok: boolean;
  summary: string;
  error?: string;
  links?: AssistantNavLink[];
  /**
   * Natija topgan muammoning sababini ochadigan keyingi tool'lar
   * (chuqurlashtirish tsikli — model ishlamasa ham shu bilan davom etadi).
   */
  suggest?: AssistantDataToolName[];
  /** Javob ostidagi grafik — tool ma'lumotidan (`assistant-charts.ts`). */
  chart?: AssistantChart;
  /**
   * Amal kandidatlari (masalan eng yaqin haydovchilar). UI tugmalariga
   * chiqmaydi — faqat `assign_driver` taklifi uchun.
   */
  drivers?: Array<{ id: string; name: string }>;
};

export const ASSISTANT_DATA_PERIODS = Object.values(DateRangePeriod);
