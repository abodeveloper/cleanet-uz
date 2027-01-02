import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

export interface CompanyRahmatSettings {
  /** Cleanet bu bo'limni ochganmi; yo'q bo'lsa hech narsa chizilmaydi. */
  available: boolean;
  enabled: boolean;
  applicationId: string | null;
  storeId: string | null;
  /** Kalitning o'zi serverdan hech qachon qaytmaydi. */
  hasSecretKey: boolean;
  mxik: string | null;
  packageCode: string | null;
  vatPercent: number;
  configured: boolean;
  ready: boolean;
  replacesClick: boolean;
}

export type UpdateCompanyRahmatPayload = {
  enabled?: boolean;
  applicationId?: string;
  storeId?: string;
  secretKey?: string;
  mxik?: string;
  packageCode?: string;
  vatPercent?: number;
};

export interface RahmatIssue {
  paymentId: string;
  orderId: string;
  orderNumber: number | null;
  amount: string;
  issue: 'unconfirmed' | 'reverted' | 'unmatched';
}

const SETTINGS_KEY = ['company-rahmat', 'settings'] as const;
const ISSUES_KEY = ['company-rahmat', 'issues'] as const;

export function useCompanyRahmatSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => api.get<CompanyRahmatSettings>('/company-rahmat/settings').then((r) => r.data),
  });
}

export function useUpdateCompanyRahmatSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: UpdateCompanyRahmatPayload) =>
      api.patch<CompanyRahmatSettings>('/company-rahmat/settings', data).then((r) => r.data),
    onSuccess: (data) => {
      qc.setQueryData(SETTINGS_KEY, data);
      // Buyurtma kartalaridagi tugma va tizim nomi shu ma'lumotdan olinadi.
      void qc.invalidateQueries({ queryKey: ['company-branding'] });
      appToast.success('settings.companyRahmat.saved');
    },
    // Yoqishda kalitni Rahmat tekshiradi — rad etsa sababi ko'rinsin.
    onError: appToast.fromError,
  });
}

export function useCheckRahmat() {
  return useMutation({
    mutationFn: () => api.post('/company-rahmat/check').then((r) => r.data),
    onSuccess: () => appToast.success('settings.companyRahmat.checkOk'),
    onError: appToast.fromError,
  });
}

export function useRahmatIssues() {
  return useQuery({
    queryKey: ISSUES_KEY,
    queryFn: () => api.get<RahmatIssue[]>('/rahmat/issues').then((r) => r.data),
  });
}

/** `confirm` — pul tushgan, buyurtmaga yoziladi; `resolve` — ro'yxatdan chiqadi. */
export function useRahmatIssueAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { paymentId: string; action: 'confirm' | 'resolve' }) =>
      api.post(`/rahmat/issues/${v.paymentId}/${v.action}`).then((r) => r.data),
    onSuccess: (_data, v) => {
      appToast.success(`settings.companyRahmat.${v.action === 'confirm' ? 'confirmed' : 'resolved'}`);
    },
    onError: appToast.fromError,
    // Rad etilganda ham holat o'zgargan bo'lishi mumkin — ro'yxat yangilanadi.
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ISSUES_KEY });
      void qc.invalidateQueries({ queryKey: ['orders'] });
    },
  });
}
