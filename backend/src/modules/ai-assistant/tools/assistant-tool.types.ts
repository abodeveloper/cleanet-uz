import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import { UserRole } from '../../../common/enums';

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
  | 'pending_orders';

export type AssistantToolParams = {
  period?: DateRangePeriod;
  /** Buyurtma raqami (#452) yoki UUID. */
  orderRef?: string;
  /** Mijoz ismi yoki telefon (qidiruv). */
  customerSearch?: string;
  /** Faqat muddati o‘tgan qarzdorlar. */
  overdueOnly?: boolean;
  limit?: number;
  /** Chiqim holati: pending | approved | rejected */
  expenseStatus?: 'pending' | 'approved' | 'rejected';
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
};

export const ASSISTANT_DATA_PERIODS = Object.values(DateRangePeriod);
