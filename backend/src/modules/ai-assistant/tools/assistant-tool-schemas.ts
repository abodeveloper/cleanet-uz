/**
 * Modelga beriladigan tool SXEMALARI (`ASSISTANT_TOOL_DEFINITIONS` dan).
 * Har tool faqat executor HAQIQATAN o'qiydigan parametrlarni oladi
 * (`assistant-data-tools.service.ts` → `executeOne`): ortiqcha maydon model
 * uchun «bu ham ishlaydi» degan yolg'on va'da bo'lardi. Davr — `defaultPeriod`
 * bor tool'larda (`resolvePeriod` ni chaqiradiganlar aynan shular).
 *
 * Model qiymatlari baribir ISHONCHSIZ — `sanitizeToolCall` tekshiradi.
 */
import { DateRangePeriod } from '../../../common/dto/date-range-query.dto';
import {
  OrderLifecycleStatus,
  OrderType,
  PaymentMethod,
  UserRole,
} from '../../../common/enums';
import { ExpenseStatus } from '../../../common/enums';
import type { LlmToolSpec } from '../llm/llm-tools.types';
import { toolsForRole } from './assistant-tool.definitions';
import {
  ASSISTANT_DATA_PERIODS,
  type AssistantDataToolName,
  type AssistantToolParams,
} from './assistant-tool.types';

type ParamKey = keyof AssistantToolParams;

const PARAM_SCHEMAS: Record<ParamKey, Record<string, unknown>> = {
  period: {
    type: 'string',
    enum: ASSISTANT_DATA_PERIODS.filter((p) => p !== DateRangePeriod.CUSTOM),
    description:
      'Davr: today, yesterday, last7, last30, thisWeek, lastWeek, thisMonth, lastMonth, thisYear.',
  },
  dateFrom: {
    type: 'string',
    description:
      'Ixtiyoriy oraliq boshi YYYY-MM-DD (masalan sentabr: 2026-09-01). Berilsa period o‘rniga ishlaydi.',
  },
  dateTo: {
    type: 'string',
    description: 'Oraliq oxiri YYYY-MM-DD (bo‘sh — bugun).',
  },
  orderStage: {
    type: 'string',
    enum: ['open', 'closed', 'all'],
    description:
      'open — jarayondagi, closed — yopilgan (yakunlangan/bekor), all — hammasi.',
  },
  orderStatus: {
    type: 'string',
    enum: Object.values(OrderLifecycleStatus),
    description: 'Aniq holat (masalan washing, packaged, in_storage).',
  },
  orderType: {
    type: 'string',
    enum: Object.values(OrderType),
    description: 'standard yoki express (tezkor).',
  },
  urgentOnly: {
    type: 'boolean',
    description: 'Faqat shoshilinch buyurtmalar.',
  },
  deadline: {
    type: 'string',
    enum: ['overdue', 'today'],
    description: 'overdue — muddati o‘tgan, today — muddati bugun.',
  },
  auditArea: {
    type: 'string',
    enum: [
      'all',
      'settings',
      'services',
      'payroll',
      'customers',
      'rules',
      'company',
    ],
    description:
      'services — xizmat/narx, settings — sozlamalar, payroll — ish haqi rejalari, customers — mijozlar, rules — ichki qoidalar.',
  },
  paymentMethod: {
    type: 'string',
    enum: Object.values(PaymentMethod),
    description: 'To‘lov usuli: cash (naqd), click, card va h.k.',
  },
  staffSearch: {
    type: 'string',
    description: 'Xodim ismi yoki familiyasi (kamida 2 belgi).',
  },
  orderRef: {
    type: 'string',
    description: 'Buyurtma raqami, masalan "452" yoki "#452".',
  },
  customerSearch: {
    type: 'string',
    description: 'Mijoz ismi yoki telefoni (kamida 2 belgi).',
  },
  plateSearch: {
    type: 'string',
    description: 'Mashina davlat raqami yoki nomi, masalan "85A650AA".',
  },
  onRoadOnly: {
    type: 'boolean',
    description: 'Faqat hozir yo‘ldagi haydovchilar.',
  },
  overdueOnly: {
    type: 'boolean',
    description: 'Faqat to‘lov muddati o‘tganlar.',
  },
  limit: {
    type: 'integer',
    description: 'Nechta qator (1–10).',
  },
  expenseStatus: {
    type: 'string',
    enum: Object.values(ExpenseStatus),
    description: 'Chiqim holati.',
  },
  followUpFilter: {
    type: 'string',
    enum: ['all', 'today', 'overdue', 'upcoming'],
    description: 'Qo‘ng‘iroqlar: bugun, muddati o‘tgan, kelgusi yoki hammasi.',
  },
  followUpKind: {
    type: 'string',
    enum: ['sales', 'quality'],
    description: 'Qo‘ng‘iroq turi: sotuv yoki sifat.',
  },
  workDate: {
    type: 'string',
    description: 'Sana YYYY-MM-DD (bo‘sh — bugun).',
  },
};

/** Davrdan tashqari parametrlar — executor o'qiydiganlari. */
const TOOL_PARAMS: Partial<Record<AssistantDataToolName, ParamKey[]>> = {
  order_lookup: ['orderRef'],
  nearest_free_drivers: ['orderRef'],
  debtors_top: ['limit', 'overdueOnly'],
  customer_debt_search: ['customerSearch'],
  customer_lookup: ['customerSearch'],
  expenses_period: ['expenseStatus'],
  finance_income_period: ['paymentMethod'],
  vehicle_lookup: ['plateSearch'],
  vehicle_day: ['plateSearch', 'workDate'],
  drivers_live: ['onRoadOnly'],
  attendance_today: ['workDate'],
  attendance_period: ['period', 'dateFrom', 'dateTo'],
  trips_summary: ['workDate'],
  follow_ups_queue: ['followUpFilter', 'followUpKind'],
  orders_search: [
    'orderStage',
    'orderStatus',
    'orderType',
    'urgentOnly',
    'deadline',
    'customerSearch',
    'period',
    'dateFrom',
    'dateTo',
    'limit',
  ],
  customer_history: ['customerSearch'],
  order_timeline: ['orderRef'],
  staff_detail: ['staffSearch', 'period', 'dateFrom', 'dateTo'],
  complaints_open: ['period', 'dateFrom', 'dateTo'],
  promotions_report: ['period'],
  order_items: ['orderRef'],
  staff_list: ['staffSearch'],
  day_plan: ['workDate'],
  cash_day: ['workDate'],
  customer_bonus: ['customerSearch'],
  staff_penalties: ['staffSearch', 'period', 'dateFrom', 'dateTo'],
  audit_search: ['auditArea', 'staffSearch', 'period', 'dateFrom', 'dateTo'],
};

/** Bularsiz tool ishlamaydi. */
const REQUIRED: Partial<Record<AssistantDataToolName, ParamKey[]>> = {
  order_lookup: ['orderRef'],
  nearest_free_drivers: ['orderRef'],
  customer_debt_search: ['customerSearch'],
  customer_lookup: ['customerSearch'],
  customer_history: ['customerSearch'],
  order_timeline: ['orderRef'],
  staff_detail: ['staffSearch'],
  customer_bonus: ['customerSearch'],
  order_items: ['orderRef'],
  vehicle_day: ['plateSearch'],
};

export function toolParamKeys(
  name: AssistantDataToolName,
  hasPeriod: boolean,
): ParamKey[] {
  return [
    ...(hasPeriod ? (['period', 'dateFrom', 'dateTo'] as ParamKey[]) : []),
    ...(TOOL_PARAMS[name] ?? []),
  ];
}

/** Rolga ochiq tool'lar — deterministik tartibda (provayder keshi uchun). */
export function toolSpecsForRole(role: UserRole): LlmToolSpec[] {
  return toolsForRole(role).map((def) => {
    const keys = toolParamKeys(def.name, !!def.defaultPeriod);
    const properties: Record<string, Record<string, unknown>> = {};
    for (const key of keys) properties[key] = PARAM_SCHEMAS[key];
    const required = (REQUIRED[def.name] ?? []).filter((k) => keys.includes(k));
    return {
      name: def.name,
      description: def.defaultPeriod
        ? `${def.description} (davr berilmasa: ${def.defaultPeriod})`
        : def.description,
      parameters: {
        type: 'object',
        properties,
        ...(required.length ? { required } : {}),
      },
    };
  });
}
