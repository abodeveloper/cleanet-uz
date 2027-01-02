import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';

export interface CompanyRahmatSettings {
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
  issue: 'reverted' | 'unmatched';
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
  });
}

export function useCheckRahmat() {
  return useMutation({
    mutationFn: () => api.post('/company-rahmat/check').then((r) => r.data),
    onSuccess: () => appToast.success('settings.companyRahmat.checkOk'),
  });
}

export function useRahmatIssues() {
  return useQuery({
    queryKey: ISSUES_KEY,
    queryFn: () => api.get<RahmatIssue[]>('/rahmat/issues').then((r) => r.data),
  });
}

export function useResolveRahmatIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => api.post(`/rahmat/issues/${paymentId}/resolve`).then((r) => r.data),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ISSUES_KEY });
      appToast.success('settings.companyRahmat.resolved');
    },
  });
}
