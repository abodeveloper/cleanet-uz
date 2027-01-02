import type { RewashRuleInput } from './rewash';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import {
  payrollApi,
  type UpdateCompensationPlanInput,
  type UpdatePayrollSettingsInput,
  type UpdateServiceRatesInput,
} from './api';
import type { PayGroup } from './types';
import { payPeriodToDate } from './period-range';
import type { RateChangeSource } from './rate-changes';

const KEY = 'payroll';
const SELF_PAYOUTS = [KEY, 'self-payouts'];

export function usePayrollSettings() {
  return useQuery({
    queryKey: [KEY, 'settings'],
    queryFn: payrollApi.getSettings,
  });
}

/** «Qayta yuvish» sahifasi — oy bo'yicha qaytarishlar va ushlanmalar. */
export function useRewashOverview(month: string) {
  return useQuery({
    queryKey: [KEY, 'rewash', month],
    queryFn: () => payrollApi.getRewashOverview(month),
    placeholderData: (prev) => prev,
  });
}

/** Xodimning o'z qayta yuvish holati (faqat jarima tushishi mumkin bo'lgan rollarda). */
export function useMyRewash(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'rewash-me'],
    queryFn: payrollApi.getMyRewash,
    enabled,
  });
}

export function useRewashRule() {
  return useQuery({
    queryKey: [KEY, 'rewash-rule'],
    queryFn: payrollApi.getRewashRule,
  });
}

/** Qoida saqlanadi — natija toasti ekranda (darhol / keyingi oydan). */
export function useSaveRewashRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RewashRuleInput) => payrollApi.saveRewashRule(input),
    onSuccess: (state) => {
      qc.setQueryData([KEY, 'rewash-rule'], state);
      qc.invalidateQueries({ queryKey: [KEY, 'rewash'] });
      qc.invalidateQueries({ queryKey: [KEY, 'settings'] });
    },
  });
}

export function useCancelPendingRewashRule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: payrollApi.cancelPendingRewashRule,
    onSuccess: (state) => {
      qc.setQueryData([KEY, 'rewash-rule'], state);
      qc.invalidateQueries({ queryKey: [KEY, 'rewash'] });
    },
  });
}

export function useUpdatePayrollSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePayrollSettingsInput) =>
      payrollApi.updateSettings(data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: [KEY, 'settings'] });
      qc.invalidateQueries({ queryKey: [KEY, 'rate-changes'] });
      qc.invalidateQueries({ queryKey: [KEY, 'rewash'] });
      // Tarif o'zgargan bo'lsa ekran o'zi aytadi (`useRateChangeToast`).
      if (!res.rateChange || res.rateChange.status === 'none') {
        appToast.success('toast.payroll.settingsSaved');
      }
    },
    onError: appToast.fromError,
  });
}

/** Xizmat bo'yicha ishchi tariflari (admin ko'rinishi). */
export function useServiceRates() {
  return useQuery({
    queryKey: [KEY, 'service-rates'],
    queryFn: payrollApi.getServiceRates,
  });
}

/**
 * Tariflarni birdan saqlash. Toast chiqarmaydi — sozlamalar sahifasida
 * bitta «Saqlash» ikkala so'rovni yuboradi va bitta xabar ko'rsatiladi.
 */
export function useUpdateServiceRates() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      rates,
      rateEffectiveFrom,
    }: {
      rates: UpdateServiceRatesInput;
      /** Ish tarifi qachondan (`rate-changes.ts` → `rateEffectiveValue`). */
      rateEffectiveFrom?: string;
    }) => payrollApi.updateServiceRates(rates, rateEffectiveFrom),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'service-rates'] });
      qc.invalidateQueries({ queryKey: [KEY, 'rate-changes'] });
      qc.invalidateQueries({ queryKey: [KEY, 'preview'] });
      qc.invalidateQueries({ queryKey: queryKeys.services.all });
    },
    onError: appToast.fromError,
  });
}

export function useCompensationPlan(workerId: string | undefined) {
  return useQuery({
    queryKey: [KEY, 'plan', workerId],
    queryFn: () => payrollApi.getPlan(workerId!),
    enabled: !!workerId,
  });
}

export function useUpdateCompensationPlan(workerId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCompensationPlanInput) =>
      payrollApi.updatePlan(workerId, data),
    onSuccess: () => {
      // HAMMA ish haqi ma'lumoti: reja, tarif TARIXI (kelgusi asosiy maosh
      // shu yerdan chiziladi), rejalashtirilgan o'zgarishlar, hisob. Ilgari
      // ro'yxat qo'lda sanalgan va `base-rates` unutilgan edi — saqlangach
      // «kelgusi o'zgarish» bloki sahifa yangilanmaguncha chiqmasdi.
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: queryKeys.users.all });
      // Saqlangan reja xodimni «Ishga tayyorlik» ro'yxatidan chiqaradi.
      qc.invalidateQueries({ queryKey: queryKeys.readiness });
      // Xabarni oyna o'zi chiqaradi — u shart QACHONDAN boshlanishini biladi.
    },
    onError: appToast.fromError,
  });
}

/** Hali kuchga kirmagan ish tarifi o'zgarishlari (rahbar). */
export function useRateChanges(workerId?: string, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'rate-changes', 'pending', workerId ?? null],
    queryFn: () => payrollApi.rateChanges(workerId),
    enabled,
  });
}

/**
 * Kuchga kirmagan o'zgarishni bekor qilish. Xabar olgan xodimlarga
 * «bekor qilindi» ham boradi (backend).
 */
export function useCancelRateChange() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payrollApi.cancelRateChange(id),
    onSuccess: () => {
      // Shaxsiy reja bekor qilinsa asosiy maosh qismi ham qaytadi (reja,
      // tarif tarixi, hisob) — hammasi yangilansin.
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success('rateChange.toast.cancelled');
    },
    onError: appToast.fromError,
  });
}

/**
 * Xodimning kelajakdagi SHARTINI bekor qilish — asosiy maosh ham, o'sha
 * kundagi ish tarifi rejasi ham (bittasini qoldirish yarim shart yasardi).
 */
export function useCancelWorkerUpcoming() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { workerId: string; day: string }) =>
      payrollApi.cancelWorkerUpcoming(v.workerId, v.day),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      appToast.success('rateChange.toast.cancelled');
    },
    onError: appToast.fromError,
  });
}

/**
 * «Hozirdan» pasaytirish mumkinmi (bugun kiritilgan tarifni tuzatish).
 * Faqat pasaytirish bo'lganda so'raladi — boshqa paytda javob kerak emas.
 */
export function useRateCorrectable(
  source: RateChangeSource,
  opts: { workerId?: string; enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: [KEY, 'rate-changes', 'correctable', source, opts.workerId ?? null],
    queryFn: () => payrollApi.rateCorrectable(source, opts.workerId),
    enabled: opts.enabled ?? true,
    staleTime: 30_000,
  });
}

export function useWorkerRateChanges(
  workerId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: [KEY, 'rate-changes', 'worker', workerId],
    queryFn: () => payrollApi.workerRateChanges(workerId!),
    enabled: enabled && !!workerId,
  });
}

/** Xodimning O'Z ish tarifi o'zgarishlari (`/payroll/me/rate-changes`). */
export function useMyRateChanges(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'rate-changes', 'me'],
    queryFn: () => payrollApi.myRateChanges(),
    enabled,
  });
}

/** Xodimning O'Z tarif tarixi (`/payroll/me/base-rates`). */
export function useMyBaseRateHistory(enabled = true) {
  return useQuery({
    queryKey: [KEY, 'me', 'base-rates'],
    queryFn: () => payrollApi.myBaseRates(),
    enabled,
  });
}

export function useBaseRateHistory(workerId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'base-rates', workerId],
    queryFn: () => payrollApi.baseRates(workerId!),
    enabled: enabled && !!workerId,
  });
}

export function usePayrollPreview(
  from: string,
  to: string,
  enabled: boolean,
  workerId?: string,
  payGroup?: PayGroup,
) {
  return useQuery({
    queryKey: [KEY, 'preview', from, to, workerId ?? null, payGroup ?? null],
    queryFn: () => payrollApi.preview(from, to, workerId, payGroup),
    enabled: enabled && !!from && !!to,
  });
}

export function useWorkerPayBreakdown(
  workerId: string | undefined,
  from: string,
  to: string,
  enabled = true,
  /** false — yopish preview bilan bir xil (faqat hali hisobga olinmagan). */
  includePaid = true,
) {
  return useQuery({
    queryKey: [KEY, 'breakdown', workerId, from, to, includePaid],
    queryFn: () =>
      payrollApi.workerBreakdown(workerId!, from, to, includePaid),
    enabled: enabled && !!workerId && !!from && !!to,
  });
}

export function useWorkerActivityDays(
  workerId: string | undefined,
  from: string,
  to: string,
  enabled = true,
) {
  return useQuery({
    queryKey: [KEY, 'activity-days', workerId, from, to],
    queryFn: () => payrollApi.workerActivityDays(workerId!, from, to),
    enabled: enabled && !!workerId && !!from && !!to,
    placeholderData: (prev) => prev,
  });
}

export function usePayrollList() {
  return useQuery({ queryKey: [KEY, 'list'], queryFn: payrollApi.list });
}

export function usePayroll(id: string | undefined) {
  return useQuery({
    queryKey: [KEY, 'detail', id],
    queryFn: () => payrollApi.getOne(id!),
    enabled: !!id,
  });
}

export function useMyCompensationPlan() {
  return useQuery({
    queryKey: [KEY, 'me-plan'],
    queryFn: payrollApi.myPlan,
  });
}

/**
 * Xodimning joriy to'lov davri va shu davr uchun statistika oralig'i.
 * `range` yuklanguncha `null` — statistika so'rovlari kutib turadi (aks holda
 * avval kalendar oy chiqib, keyin raqam sakrab almashardi).
 */
export function useMyPayPeriod() {
  const query = useQuery({
    queryKey: [KEY, 'me-pay-period'],
    queryFn: payrollApi.myPayPeriod,
    staleTime: 10 * 60 * 1000,
  });
  return {
    period: query.data ?? null,
    range: query.data ? payPeriodToDate(query.data) : null,
  };
}

export function useMyPayrollSummary(from: string, to: string) {
  return useQuery({
    queryKey: [KEY, 'me', from, to],
    queryFn: () => payrollApi.mySummary(from, to),
    enabled: !!from && !!to,
  });
}

export function useMyPayBreakdown(from: string, to: string, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'me-breakdown', from, to],
    queryFn: () => payrollApi.myBreakdown(from, to, true),
    enabled: enabled && !!from && !!to,
  });
}


export function useEmployeeAccounts(month?: string) {
  return useQuery({
    queryKey: [KEY, 'accounts', month ?? 'current'],
    queryFn: () => payrollApi.accounts(month),
    placeholderData: keepPreviousData,
  });
}

/**
 * «Bugun kimga to'lash kerak». Sana berilmasa serverning biznes kuni —
 * brauzer mintaqasi ro'yxatni siljitmasin.
 */
export function usePayday(date?: string, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'payday', date ?? 'today'],
    queryFn: () => payrollApi.payday(date),
    enabled,
  });
}


/**
 * Oylik ko'chirma. Kalit `[payroll, 'account', workerId, …]` ostida —
 * to'lov/mukofot/jarima mutatsiyalari uni o'zi yangilaydi.
 */
export function useAccountStatement(
  workerId: string | undefined,
  month: string | undefined,
) {
  return useQuery({
    queryKey: [KEY, 'account', workerId, 'statement', month ?? 'current'],
    queryFn: () => payrollApi.statement(workerId!, month),
    enabled: !!workerId,
    placeholderData: keepPreviousData,
  });
}

/** Xodimning o'z ko'chirmasi (realtime `me-account` ni yangilaganda bu ham). */
export function useMyStatement(month: string | undefined) {
  return useQuery({
    queryKey: [KEY, 'me-account', 'statement', month ?? 'current'],
    queryFn: () => payrollApi.myStatement(month),
    placeholderData: keepPreviousData,
  });
}


export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof payrollApi.recordPayment>[0]) =>
      payrollApi.recordPayment(data),
    onSuccess: (res: {
      split?: { salary: number; advance: number } | null;
      pendingApproval?: boolean;
    }) => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: ['ledger'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      if (res?.pendingApproval) {
        void qc.invalidateQueries({ queryKey: SELF_PAYOUTS });
        appToast.success('toast.payroll.selfPayoutSent');
        return;
      }
      // Oylikdan ortig'i avans bo'lib yozilgan — kassir buni bilsin.
      if (res?.split) {
        const n = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
        appToast.success('toast.payroll.paymentSplit', {
          salary: n(res.split.salary),
          advance: n(res.split.advance),
        });
        return;
      }
      appToast.success('toast.payroll.paymentSaved');
    },
    onError: appToast.fromError,
  });
}

export function useRecordAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Parameters<typeof payrollApi.recordAdjustment>[0]) =>
      payrollApi.recordAdjustment(data),
    onSuccess: (data: { pendingApproval?: boolean }, vars) => {
      if (data?.pendingApproval) {
        void qc.invalidateQueries({ queryKey: SELF_PAYOUTS });
        appToast.success('toast.payroll.selfPayoutSent');
        return;
      }
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account-penalties'] });
      qc.invalidateQueries({ queryKey: [KEY, 'me-penalties'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success(
        vars.type === 'bonus'
          ? 'toast.payroll.bonusSaved'
          : 'toast.payroll.penaltySaved',
      );
    },
    onError: appToast.fromError,
  });
}

export function useDeleteAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id }: { id: string; kind: 'bonus' | 'penalty' }) =>
      payrollApi.deleteAdjustment(id),
    onSuccess: (_data, { kind }) => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account-penalties'] });
      qc.invalidateQueries({ queryKey: [KEY, 'me-penalties'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success(
        kind === 'bonus'
          ? 'toast.payroll.bonusDeleted'
          : 'toast.payroll.penaltyDeleted',
      );
    },
    onError: appToast.fromError,
  });
}

export function useCancelAdjustment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      payrollApi.cancelAdjustment(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account-penalties'] });
      qc.invalidateQueries({ queryKey: [KEY, 'me-penalties'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success('toast.payroll.adjustmentCancelled');
    },
    onError: appToast.fromError,
  });
}

export function useUpdatePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...data
    }: { id: string } & Parameters<typeof payrollApi.updatePayment>[1]) =>
      payrollApi.updatePayment(id, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success('toast.payroll.paymentUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useDeletePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => payrollApi.deletePayment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'payday'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success('toast.payroll.paymentDeleted');
    },
    onError: appToast.fromError,
  });
}

/** Kutayotgan «o'ziga pul» so'rovlari: rahbarga hammasi, kassirga o'ziniki. */
export function useSelfPayouts(enabled = true) {
  return useQuery({
    queryKey: SELF_PAYOUTS,
    queryFn: payrollApi.selfPayouts,
    enabled,
  });
}

/** Qaror qoldiq, kassa, chiqim va kun yopishni birdan o'zgartiradi. */
function useSelfPayoutDecision<V>(run: (v: V) => Promise<unknown>, done: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      for (const queryKey of [
        [KEY],
        ['money'],
        ['ledger'],
        ['reports', 'finance', 'cash-close'],
        queryKeys.expenses.all,
      ]) {
        void qc.invalidateQueries({ queryKey });
      }
      appToast.success(done);
    },
    onError: appToast.fromError,
  });
}

export const useApproveSelfPayout = () =>
  useSelfPayoutDecision(payrollApi.approveSelfPayout, 'toast.payroll.selfPayoutApproved');

export const useRejectSelfPayout = () =>
  useSelfPayoutDecision(
    ({ id, reason }: { id: string; reason: string }) => payrollApi.rejectSelfPayout(id, reason),
    'toast.payroll.selfPayoutRejected',
  );

export const useCancelSelfPayout = () =>
  useSelfPayoutDecision(payrollApi.cancelSelfPayout, 'toast.payroll.selfPayoutCancelled');

/** Xodim: tasdiqlashi kerak bo'lgan pullar. */
export const useMyPayReceipts = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'receipts', 'mine'], queryFn: payrollApi.myReceipts, enabled });

/** Rahbar va kassir: xodim olmaganini aytgan pullar. */
export const useDisputedPayReceipts = (enabled = true) =>
  useQuery({ queryKey: [KEY, 'receipts', 'disputed'], queryFn: payrollApi.disputedReceipts, enabled });

/** Pul qimirlamaydi: faqat ish haqi so'rovlari yangilanadi (xatoda ham — savol yopilgan bo'lishi mumkin). */
function useReceiptMutation<V>(run: (v: V) => Promise<unknown>, done: (v: V) => string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (_, v) => appToast.success(done(v)),
    onError: appToast.fromError,
    onSettled: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useAnswerPayReceipt = () =>
  useReceiptMutation(payrollApi.answerReceipt, (v) =>
    v.answer === 'received' ? 'toast.payroll.receiptReceived' : 'toast.payroll.receiptNotReceived',
  );

export const useDecidePayReceipt = () =>
  useReceiptMutation(payrollApi.decideReceipt, () => 'toast.payroll.receiptDecided');
