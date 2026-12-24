/**
 * AI javob tayyorlayotgan BOSQICH → ekrandagi yozuv. Server faqat
 * haqiqatan bajarayotgan qadamni yuboradi (`assistant-progress.ts`), bu
 * fayl esa uni xodim tushunadigan jumlaga aylantiradi: «Buyurtmalarni
 * ko'ryapman», «Biznes ko'rsatkichlarini tahlil qilyapman». Sof — UI yo'q.
 */
export type AssistantStage =
  | { stage: 'understanding' }
  | { stage: 'data'; tools: string[] }
  | { stage: 'drilldown'; tools: string[] }
  | { stage: 'action' }
  | { stage: 'writing'; analysis: boolean };

/** `assistant.stages.<key>` tarjima kaliti. */
export type AssistantStageKey =
  | 'understanding'
  | 'data'
  | 'analysis'
  | 'orders'
  | 'customers'
  | 'money'
  | 'staff'
  | 'logistics'
  | 'drilldown'
  | 'action'
  | 'writing'
  | 'writingAnalysis';

type DataArea = Exclude<
  AssistantStageKey,
  'understanding' | 'data' | 'drilldown' | 'action' | 'writing' | 'writingAnalysis'
>;

const TOOL_AREA: Record<string, DataArea> = {
  business_health: 'analysis',
  kpi_trend: 'analysis',
  forecast: 'analysis',
  anomalies: 'analysis',
  overview_stats: 'analysis',

  order_lookup: 'orders',
  orders_search: 'orders',
  order_timeline: 'orders',
  pending_orders: 'orders',
  problem_orders: 'orders',
  orders_report: 'orders',
  rewash_open: 'orders',
  rewash_breakdown: 'orders',
  tasks_summary: 'orders',
  warehouse_counts: 'orders',
  packaging_racks: 'orders',
  ops_counts: 'orders',
  my_tasks: 'orders',
  my_rewash: 'orders',
  order_items: 'orders',

  customer_lookup: 'customers',
  customer_history: 'customers',
  customer_debt_search: 'customers',
  customers_report: 'customers',
  lapsed_customers: 'customers',
  debtors_summary: 'customers',
  debtors_top: 'customers',
  follow_ups_queue: 'customers',
  order_requests_queue: 'customers',
  quality_stats: 'customers',
  complaints_open: 'customers',
  promotions_report: 'customers',
  calls_report: 'customers',
  ads_report: 'customers',
  customer_bonus: 'customers',
  my_leads: 'customers',
  my_recent_actions: 'orders',
  orders_by_month: 'orders',
  sms_campaigns: 'customers',
  announcements_report: 'customers',
  sms_account: 'customers',

  finance_summary: 'money',
  finance_income_period: 'money',
  expenses_summary: 'money',
  expenses_period: 'money',
  cashboxes_summary: 'money',
  cash_close_history: 'money',
  pnl_report: 'money',
  owner_money_summary: 'money',
  my_staff_cash: 'money',
  staff_cash_pending: 'money',
  my_pay: 'money',
  my_rates: 'money',
  my_expenses: 'money',
  cash_day: 'money',
  payroll_balances: 'money',

  staff_performance: 'staff',
  staff_detail: 'staff',
  attendance_today: 'staff',
  my_work_stats: 'staff',
  incentives_progress: 'staff',
  my_attendance: 'staff',
  staff_list: 'staff',

  drivers_live: 'logistics',
  nearest_free_drivers: 'logistics',
  vehicle_lookup: 'logistics',
  vehicle_day: 'logistics',
  my_vehicle: 'logistics',
  day_plan: 'logistics',
};

/**
 * Ma'lumot bosqichining nomi: tahlil bo'lsa — tahlil (u eng og'iri va
 * boshqa tool'lar uning yonida keladi); hamma tool bitta sohadan bo'lsa —
 * o'sha soha; aralash yoki noma'lum — umumiy «ma'lumotlarni olyapman».
 */
export function dataStageKey(tools: string[]): AssistantStageKey {
  const areas = tools.map((t) => TOOL_AREA[t]);
  if (areas.includes('analysis')) return 'analysis';
  const known = new Set(areas);
  if (known.size === 1 && !known.has(undefined as never)) {
    return areas[0] as DataArea;
  }
  return 'data';
}

export function stageKey(s: AssistantStage): AssistantStageKey {
  switch (s.stage) {
    case 'understanding':
      return 'understanding';
    case 'data':
      return dataStageKey(s.tools);
    case 'drilldown':
      return 'drilldown';
    case 'action':
      return 'action';
    case 'writing':
      return s.analysis ? 'writingAnalysis' : 'writing';
  }
}

/**
 * Bosqichlar ro'yxatiga yangisini qo'shadi. Ketma-ket bir xil yozuv
 * takrorlanmaydi (chuqurlashtirish ikki marta bo'lsa ham bitta qator).
 * Model tool natijasini olib yana tool chaqirishi mumkin, shuning uchun
 * «yozyapman» oxirgi bo'lmasa o'rnini bo'shatadi.
 */
export function pushStage(
  list: AssistantStageKey[],
  next: AssistantStage,
): AssistantStageKey[] {
  const key = stageKey(next);
  const last = list[list.length - 1];
  if (last === key) return list;
  // «Javobni yozyapman» dan keyin model yana ma'lumot olsa — yozish hali
  // boshlanmagan edi: o'sha qator yangi bosqich bilan almashadi.
  if (last === 'writing' || last === 'writingAnalysis') {
    return [...list.slice(0, -1), key];
  }
  return [...list, key];
}
