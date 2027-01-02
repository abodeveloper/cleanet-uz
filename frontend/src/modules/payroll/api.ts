import type { MyRewash, RewashOverview, RewashRuleInput, RewashRuleState } from './rewash';
import type { AccountStatement } from './account-statement';
import type { PayPeriod } from './period-range';
import { api } from '@/api';
import type {
  RateChangeOutcome,
  RateChangeRow,
  RateChangeSource,
  WorkerRateChangeRow,
} from './rate-changes';
import type {
  CompensationPlan,
  PayrollDetail,
  PayrollListItem,
  PayrollPreview,
  PayrollSettings,
  WorkerSelfSummary,
  EmployeeAccounts,
  PaydayResult,
  PayoutRhythm,
  PaymentType,
  AdjustmentType,
  WageType,
  RewashPenaltyMode,
  WorkerPayBreakdownApi,
  WorkerActivityDaysResult,
  ServiceRatesResult,
  PayGroup,
  BaseRateHistory,
  SelfPayoutRequest,
  PayReceipt,
} from './types';

export interface RecordPaymentInput {
  workerId: string;
  amount: number;
  type: PaymentType;
  note?: string;
  paidAt?: string;
  /** Pul qayerdan berildi (kassa, karta, bank). Bo'sh — o'z kassasidan naqd. */
  sourcePlaceId?: string;
  /** «Yopilgan kunni tuzatish»: o'sha kunda berilib, yozilmay qolgan pul. */
  cashCloseId?: string;
}

export interface UpdatePaymentInput {
  amount?: number;
  type?: PaymentType;
  note?: string;
  paidAt?: string;
}

export interface UpdatePayrollSettingsInput {
  /** Haftalik ritm kuni: 1 = dushanba … 7 = yakshanba. */
  payoutWeekday?: number;
  /** Oylik ritm kuni (qisqa oyda oxirgi kunga qisiladi). */
  payoutDay?: number;
  workPayoutRhythm?: PayoutRhythm;
  driverPickupPercent?: number;
  driverDeliveryPercent?: number;
  driverPickupFee?: number;
  driverDeliveryFee?: number;
  operatorCommissionPercent?: number;
  operatorPerOrder?: number;
  operatorMinOrderAmount?: number;
  rewashPenaltyMode?: RewashPenaltyMode;
  rewashPenaltyEnabled?: boolean;
  rewashPenaltyFixed?: number;
  rewashFreeQuota?: number;
  rewashRateThresholdPercent?: number;
  rewashSplitInternalWasherPercent?: number;
  rewashSplitClientWasherPercent?: number;
  /** Ish tarifi qachondan: `now` | `tomorrow` | `YYYY-MM-DD` (`rate-changes.ts`). */
  rateEffectiveFrom?: string;
}

export type UpdateServiceRatesInput = {
  serviceId: string;
  washerRate: number;
  packagerRate: number;
  onSiteWasherRate?: number;
}[];

export interface UpdateCompensationPlanInput {
  wageType?: WageType;
  baseMonthly?: number;
  dailyRate?: number;
  inheritRates?: boolean;
  workRatesEnabled?: boolean;
  serviceRateOverrides?: {
    serviceId: string;
    rate: number;
    side?: 'wash' | 'pack' | 'on_site';
  }[];
  driverPickupPercent?: number;
  driverDeliveryPercent?: number;
  driverPickupFee?: number;
  driverDeliveryFee?: number;
  operatorCommissionPercent?: number;
  operatorPerOrder?: number;
  operatorMinOrderAmount?: number;
  /**
   * Asosiy haq (oklad/kunlik) qaysi kundan amal qiladi — `YYYY-MM-DD`.
   * Oylikda server oy boshiga keltiradi (oklad oy birligida o'lchanadi).
   */
  baseEffectiveFrom?: string;
  baseRateNote?: string;
  /** Ish tarifi qachondan: `now` | `tomorrow` | `YYYY-MM-DD`. */
  rateEffectiveFrom?: string;
}

export interface RecordAdjustmentInput {
  workerId: string;
  type: AdjustmentType;
  amount: number;
  note: string;
  penaltyType?: string;
  recordedAt?: string;
  paidInCash?: boolean;
  /** Jarima qaysi buyumga tegishli (yo'qolgan gilam) — hisobot uchun. */
  orderItemId?: string;
  /** Jarima qaysi kun yopishdagi kamomad uchun. */
  cashCloseId?: string;
}

export const payrollApi = {
  getSettings: () =>
    api.get<PayrollSettings>('/payroll/settings').then((r) => r.data),

  /** Xodimning o'z holati: shu oy, limit, qoida va kelgusi o'zgarish. */
  getMyRewash: () => api.get<MyRewash>('/payroll/rewash/me').then((r) => r.data),

  /** Qayta yuvish qoidasi: amaldagi, kutilayotgan o'zgarish va tarix. */
  getRewashRule: () =>
    api.get<RewashRuleState>('/payroll/rewash/rule').then((r) => r.data),

  saveRewashRule: (input: RewashRuleInput) =>
    api
      .put<RewashRuleState & { status: 'applied' | 'scheduled' | 'unchanged' }>(
        '/payroll/rewash/rule',
        input,
      )
      .then((r) => r.data),

  cancelPendingRewashRule: () =>
    api.delete<RewashRuleState>('/payroll/rewash/rule/pending').then((r) => r.data),

  /** «Qayta yuvish» sahifasi — kalendar oyi (`YYYY-MM`). */
  getRewashOverview: (month: string) =>
    api
      .get<RewashOverview>('/payroll/rewash', { params: { month } })
      .then((r) => r.data),

  updateSettings: (data: UpdatePayrollSettingsInput) =>
    api
      .put<PayrollSettings & { rateChange?: RateChangeOutcome }>(
        '/payroll/settings',
        data,
      )
      .then((r) => r.data),

  getServiceRates: () =>
    api
      .get<ServiceRatesResult>('/payroll/service-rates')
      .then((r) => r.data),
  updateServiceRates: (
    rates: UpdateServiceRatesInput,
    rateEffectiveFrom?: string,
  ) =>
    api
      .put<ServiceRatesResult & { rateChange?: RateChangeOutcome }>(
        '/payroll/service-rates',
        { rates, ...(rateEffectiveFrom ? { rateEffectiveFrom } : {}) },
      )
      .then((r) => r.data),

  /** Hali kuchga kirmagan tarif o'zgarishlari (rahbar). */
  rateChanges: (workerId?: string) =>
    api
      .get<RateChangeRow[]>('/payroll/rate-changes', {
        params: workerId ? { workerId } : {},
      })
      .then((r) => r.data),

  /**
   * Pasaytirishni «Hozirdan» qilish mumkinmi — faqat bugun kiritilgan
   * tarifni tuzatishda (server qoidasi, oyna oldindan bilishi uchun).
   */
  rateCorrectable: (source: RateChangeSource, workerId?: string) =>
    api
      .get<{ correctable: boolean }>('/payroll/rate-changes/correctable', {
        params: { source, ...(workerId ? { workerId } : {}) },
      })
      .then((r) => r.data.correctable),

  cancelRateChange: (id: string) =>
    api.delete(`/payroll/rate-changes/${id}`).then((r) => r.data),

  /** Xodimning kelajakdagi SHARTI (asosiy maosh + ish tarifi) — `day` dan. */
  cancelWorkerUpcoming: (workerId: string, day: string) =>
    api
      .delete(`/payroll/plans/${workerId}/upcoming/${day}`)
      .then((r) => r.data),

  workerRateChanges: (workerId: string) =>
    api
      .get<WorkerRateChangeRow[]>(`/payroll/plans/${workerId}/rate-changes`)
      .then((r) => r.data),

  myRateChanges: () =>
    api
      .get<WorkerRateChangeRow[]>('/payroll/me/rate-changes')
      .then((r) => r.data),
  getPlan: (workerId: string) =>
    api
      .get<CompensationPlan>(`/payroll/plans/${workerId}`)
      .then((r) => r.data),

  updatePlan: (workerId: string, data: UpdateCompensationPlanInput) =>
    api
      .put<CompensationPlan & { rateChange?: RateChangeOutcome }>(
        `/payroll/plans/${workerId}`,
        data,
      )
      .then((r) => r.data),

  /** Xodimning O'Z tarif tarixi — maoshi o'zgarganini o'zi ham bilsin. */
  myBaseRates: () =>
    api
      .get<BaseRateHistory>('/payroll/me/base-rates')
      .then((r) => r.data),

  baseRates: (workerId: string) =>
    api
      .get<BaseRateHistory>(`/payroll/plans/${workerId}/base-rates`)
      .then((r) => r.data),

  preview: (
    from: string,
    to: string,
    workerId?: string,
    payGroup?: PayGroup,
  ) =>
    api
      .get<PayrollPreview>('/payroll/preview', {
        params: {
          from,
          to,
          ...(workerId ? { workerId } : {}),
          ...(payGroup ? { payGroup } : {}),
        },
      })
      .then((r) => r.data),

  workerBreakdown: (
    workerId: string,
    from: string,
    to: string,
    includePaid = true,
  ) =>
    api
      .get<WorkerPayBreakdownApi>(`/payroll/workers/${workerId}/breakdown`, {
        params: { from, to, includePaid },
      })
      .then((r) => r.data),

  workerActivityDays: (workerId: string, from: string, to: string) =>
    api
      .get<WorkerActivityDaysResult>(
        `/payroll/workers/${workerId}/activity-days`,
        { params: { from, to } },
      )
      .then((r) => r.data),

  list: () => api.get<PayrollListItem[]>('/payroll').then((r) => r.data),

  getOne: (id: string) =>
    api.get<PayrollDetail>(`/payroll/${id}`).then((r) => r.data),

  myPlan: () =>
    api.get<CompensationPlan>('/payroll/me/plan').then((r) => r.data),

  myPayPeriod: () =>
    api.get<PayPeriod>('/payroll/me/pay-period').then((r) => r.data),

  mySummary: (from: string, to: string) =>
    api
      .get<WorkerSelfSummary>('/payroll/me/summary', { params: { from, to } })
      .then((r) => r.data),

  myBreakdown: (from: string, to: string, includePaid = true) =>
    api
      .get<WorkerPayBreakdownApi>('/payroll/me/breakdown', {
        params: { from, to, includePaid },
      })
      .then((r) => r.data),

  /** `month` — `YYYY-MM` yoki `all`; berilmasa joriy oy. */
  accounts: (month?: string) =>
    api
      .get<EmployeeAccounts>('/payroll/accounts', { params: month ? { month } : {} })
      .then((r) => r.data),

  /** «Maosh berish» — sanasiz chaqirilsa server bugungi biznes kunini oladi. */
  payday: (date?: string) =>
    api
      .get<PaydayResult>('/payroll/payday', { params: date ? { date } : {} })
      .then((r) => r.data),

  /** Oylik ko'chirma — `month` berilmasa joriy oy. */
  statement: (workerId: string, month?: string) =>
    api
      .get<AccountStatement>(`/payroll/accounts/${workerId}/statement`, {
        params: month ? { month } : {},
      })
      .then((r) => r.data),

  myStatement: (month?: string) =>
    api
      .get<AccountStatement>('/payroll/me/statement', {
        params: month ? { month } : {},
      })
      .then((r) => r.data),

  recordPayment: (data: RecordPaymentInput) =>
    api.post('/payroll/payments', data).then((r) => r.data),

  recordAdjustment: (data: RecordAdjustmentInput) =>
    api.post('/payroll/adjustments', data).then((r) => r.data),

  myReceipts: () => api.get<PayReceipt[]>('/payroll/me/receipts').then((r) => r.data),

  answerReceipt: ({ id, ...data }: { id: string; answer: 'received' | 'not_received'; note?: string }) =>
    api.post(`/payroll/me/receipts/${id}/answer`, data).then((r) => r.data),

  disputedReceipts: () =>
    api.get<PayReceipt[]>('/payroll/receipts/disputed').then((r) => r.data),

  decideReceipt: ({ id, ...data }: { id: string; decision: 'given' | 'not_given'; note?: string }) =>
    api.post(`/payroll/receipts/${id}/decide`, data).then((r) => r.data),

  /** Kassir o'ziga yozgan, rahbar tasdig'ini kutayotgan pul. */
  selfPayouts: () =>
    api.get<SelfPayoutRequest[]>('/payroll/self-payouts').then((r) => r.data),

  approveSelfPayout: (id: string) =>
    api.post(`/payroll/self-payouts/${id}/approve`).then((r) => r.data),

  rejectSelfPayout: (id: string, reason: string) =>
    api.post(`/payroll/self-payouts/${id}/reject`, { reason }).then((r) => r.data),

  cancelSelfPayout: (id: string) =>
    api.post(`/payroll/self-payouts/${id}/cancel`).then((r) => r.data),

  deleteAdjustment: (id: string) =>
    api.delete(`/payroll/adjustments/${id}`).then((r) => r.data),

  /** Muhrlangan oy / tizim yozgan yozuv — o'chirilmaydi, bekor qilinadi. */
  cancelAdjustment: (id: string, reason: string) =>
    api
      .post(`/payroll/adjustments/${id}/cancel`, { reason })
      .then((r) => r.data),

  updatePayment: (id: string, data: UpdatePaymentInput) =>
    api.patch(`/payroll/payments/${id}`, data).then((r) => r.data),

  deletePayment: (id: string) =>
    api.delete(`/payroll/payments/${id}`).then((r) => r.data),
};
