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

const KEY = 'payroll';

export function usePayrollSettings() {
  return useQuery({
    queryKey: [KEY, 'settings'],
    queryFn: payrollApi.getSettings,
  });
}

export function useUpdatePayrollSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdatePayrollSettingsInput) =>
      payrollApi.updateSettings(data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'settings'] });
      appToast.success('toast.payroll.settingsSaved');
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
    mutationFn: (rates: UpdateServiceRatesInput) =>
      payrollApi.updateServiceRates(rates),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'service-rates'] });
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
      qc.invalidateQueries({ queryKey: [KEY, 'plan', workerId] });
      qc.invalidateQueries({ queryKey: [KEY, 'preview'] });
      // Tarif qoldiqqa ta'sir qiladi — hisob va ko'chirma ham yangilansin.
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: queryKeys.users.all });
      appToast.success('toast.payroll.planSaved');
    },
    onError: appToast.fromError,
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

export function useVoidPayroll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      payrollApi.voidPayroll(id, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      appToast.success('toast.payroll.voided');
    },
    onError: appToast.fromError,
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


export function useMyPenalties() {
  return useQuery({
    queryKey: [KEY, 'me-penalties'],
    queryFn: payrollApi.myPenalties,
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
export function usePayday(date?: string) {
  return useQuery({
    queryKey: [KEY, 'payday', date ?? 'today'],
    queryFn: () => payrollApi.payday(date),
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
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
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
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: [KEY, 'accounts'] });
      qc.invalidateQueries({ queryKey: [KEY, 'account'] });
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
      qc.invalidateQueries({ queryKey: ['reports', 'finance', 'cash-close'] });
      qc.invalidateQueries({ queryKey: queryKeys.expenses.all });
      appToast.success('toast.payroll.paymentDeleted');
    },
    onError: appToast.fromError,
  });
}
