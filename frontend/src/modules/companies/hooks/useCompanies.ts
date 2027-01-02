import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { companiesApi, type SmsBilling } from '../api/companies.api';
import type {
  CompanyAdminFormData,
  CreateCompanyFormData,
  EditCompanyFormData,
} from '../schemas/company.schema';

export function useCreateCompany() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateCompanyFormData) => companiesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      queryClient.invalidateQueries({ queryKey: ['platform', 'dashboard'] });
      appToast.success('toast.companies.created');
    },
    onError: appToast.fromError,
  });
}

export function useCompanyOverview(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.companies.overview(id ?? ''),
    queryFn: () => companiesApi.getOverview(id as string),
    enabled: Boolean(id),
  });
}

/** Korxona ustidagi amallar — ro'yxat, statistika va kartani birga yangilaydi. */
function useCompanyMutation<TVars, TData = unknown>(
  companyId: string,
  fn: (vars: TVars) => Promise<TData>,
  successKey: string,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.companies.all });
      queryClient.invalidateQueries({
        queryKey: queryKeys.subscription.company(companyId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.companies.overview(companyId),
      });
      queryClient.invalidateQueries({
        queryKey: ['platform', 'dashboard'],
      });
      appToast.success(successKey);
    },
    onError: appToast.fromError,
  });
}

export function useUpdateCompany(id: string) {
  return useCompanyMutation(
    id,
    (data: EditCompanyFormData) => companiesApi.update(id, data),
    'toast.companies.updated',
  );
}

/**
 * Rahbar tayinlash / parolini tiklash — natijada vaqtinchalik parol keladi va
 * u faqat bir marta ko'rsatiladi, shuning uchun chaqiruvchi uni saqlab qoladi.
 */
export function useCreateCompanyAdmin(id: string) {
  return useCompanyMutation(
    id,
    (data: CompanyAdminFormData) => companiesApi.createAdmin(id, data),
    'toast.companies.adminCreated',
  );
}

export function useDisableCompanyFaceLogin(id: string) {
  return useCompanyMutation(
    id,
    () => companiesApi.disableFaceLogin(id),
    'toast.companies.faceLoginDisabled',
  );
}

export function useSetCompanyAiControl(id: string) {
  return useCompanyMutation(
    id,
    (data: {
      aiEnabled?: boolean;
      aiMonthlyUsd?: number | null;
      aiDailyUserLimit?: number | null;
      aiTalkMinutes?: number;
    }) =>
      companiesApi.setAiControl(id, data),
    'toast.companies.aiUpdated',
  );
}

const companySmsKey = (id: string) => ['platform', 'company-sms', id] as const;

/** Korxona sahifasidagi «SMS» kartasi uchun holat (super admin). */
export function useCompanySms(id: string) {
  return useQuery({
    queryKey: companySmsKey(id),
    queryFn: () => companiesApi.getSms(id),
  });
}

/** Kod shablonlarini Eskiz'ga hozir yuborish — javob yangi holat. */
export function useSetCompanySmsName(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (smsName: string) => companiesApi.setSmsName(id, smsName),
    onSuccess: (data) => queryClient.setQueryData(companySmsKey(id), data),
  });
}

export function useSetCompanySmsControl(id: string) {
  const queryClient = useQueryClient();
  const base = useCompanyMutation(
    id,
    (data: { smsAllowed?: boolean; smsMonthlyLimit?: number | null; smsBilling?: SmsBilling; smsMarkupPct?: number | null; smsPromoMonthlyMax?: number | null }) =>
      companiesApi.setSmsControl(id, data),
    'toast.companies.smsUpdated',
  );
  return {
    ...base,
    mutate: (
      data: { smsAllowed?: boolean; smsMonthlyLimit?: number | null; smsBilling?: SmsBilling; smsMarkupPct?: number | null; smsPromoMonthlyMax?: number | null },
      opts?: { onSuccess?: () => void },
    ) =>
      base.mutate(data, {
        onSuccess: () => {
          void queryClient.invalidateQueries({ queryKey: companySmsKey(id) });
          // Rejim o'zgarsa balans kartasidagi tarix/ustama ham yangilansin.
          void queryClient.invalidateQueries({ queryKey: ['sms-balance', id] });
          opts?.onSuccess?.();
        },
      }),
  };
}

/** Rahmat onlayn to'lovini korxonaga ochish yoki yopish (super admin). */
export function useSetCompanyRahmat(id: string) {
  return useCompanyMutation(
    id,
    (allowed: boolean) => companiesApi.setRahmatAllowed(id, allowed),
    'toast.companies.rahmatUpdated',
  );
}

export function useSetCompanyDemo(id: string) {
  return useCompanyMutation(
    id,
    (isDemo: boolean) => companiesApi.setDemo(id, isDemo),
    'toast.companies.demoUpdated',
  );
}

export function useResetCompanyAdminPassword(id: string) {
  return useCompanyMutation(
    id,
    (password?: string) => companiesApi.resetAdminPassword(id, password),
    'toast.companies.adminPasswordReset',
  );
}

export function useArchiveCompany(id: string) {
  return useCompanyMutation(id, () => companiesApi.archive(id), 'toast.companies.archived');
}

export function useRestoreCompany(id: string) {
  return useCompanyMutation(id, () => companiesApi.restore(id), 'toast.companies.restored');
}

export function useDeleteCompany(id: string) {
  return useCompanyMutation(
    id,
    // Ma'lumotli korxonani o'chirishda server nomni tasdiqlashni talab qiladi.
    (confirmName?: string) => companiesApi.remove(id, confirmName),
    'toast.companies.deleted',
  );
}
