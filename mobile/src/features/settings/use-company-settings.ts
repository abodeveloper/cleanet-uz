import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { authApi, type CompanyProfile } from '@/modules/auth/api/auth.api';
import type { CompanySettingsFormData } from '@/modules/auth/schemas/auth.schema';
import {
  emptyActionForm,
  type ActionPermissionFormValue,
  type StoredActionPermissions,
} from '@/modules/companies/action-permissions';
import { queryKeys } from '~/api';
import { appToast } from '~/components/ui';
import { useAuthStore } from '~/stores/auth-store';

/**
 * Korxona sozlamalari — mobil ko'rinishi.
 */
export function useMyCompany() {
  const role = useAuthStore((s) => s.user?.role);

  return useQuery({
    queryKey: queryKeys.auth.company,
    queryFn: authApi.getMyCompany,
    enabled: role === 'company_admin',
  });
}

export type CompanySettingsPatch = Partial<CompanySettingsFormData>;

function toFormValues(company: CompanyProfile): CompanySettingsFormData {
  const stored = company.actionPermissions as StoredActionPermissions | undefined;

  return {
    name: company.name,
    phone: company.phone ?? '',
    customerPhone: company.customerPhone ?? '',
    address: company.address ?? '',
    waiverMaxAmount: String(company.waiverMaxAmount ?? '0'),
    waiverCommentThreshold: String(company.waiverCommentThreshold ?? '0'),
    qualityCallEnabled: Boolean(company.qualityCallEnabled),
    intakePermissions: emptyActionForm(stored, 'intake_confirm'),
    warehousePermissions: emptyActionForm(stored, 'warehouse_place'),
    fieldRules: {
      intake_location: (company.fieldRules?.intake_location ??
        'required') as 'off' | 'optional' | 'required',
      drying_location: (company.fieldRules?.drying_location ??
        'required') as 'off' | 'optional' | 'required',
      packaging_rack: (company.fieldRules?.packaging_rack ??
        'required') as 'off' | 'optional' | 'required',
      warehouse_location: (company.fieldRules?.warehouse_location ??
        'required') as 'off' | 'optional' | 'required',
    },
    orderHistoryRetentionDays: String(company.orderHistoryRetentionDays ?? 0),
    auditRetentionDays: String(company.auditRetentionDays ?? 365),
    telegramBotUsername: company.telegramBotUsername ?? '',
    telegramBotDescription: company.telegramBotDescription ?? '',
    telegramBotToken: '',
    telegramWebhookSecret: '',
  };
}

export function useCompanySettings() {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const user = useAuthStore((s) => s.user);
  const query = useMyCompany();

  const mutation = useMutation({
    mutationFn: (data: CompanySettingsFormData) =>
      authApi.updateMyCompany(data),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.company, data);
      void queryClient.invalidateQueries({ queryKey: ['company-branding'] });
      if (user) {
        void updateUser({
          ...user,
          companyName: data.name,
          companyLogoUrl: data.logoUrl ?? null,
        });
      }
      const syncMsg = data.telegramBotSync?.message;
      if (syncMsg) {
        if (data.telegramBotSync?.webhookOk === false) {
          appToast.error(syncMsg);
        } else {
          appToast.success(syncMsg);
        }
      } else {
        appToast.success('toast.auth.companyUpdated');
      }
    },
    onError: appToast.fromError,
  });

  const values = useMemo(
    () => (query.data ? toFormValues(query.data) : null),
    [query.data],
  );

  const save = useCallback(
    (patch: CompanySettingsPatch, options?: { onSuccess?: () => void }) => {
      if (!values) return;
      mutation.mutate({ ...values, ...patch }, options);
    },
    [values, mutation],
  );

  return {
    company: query.data,
    values,
    isLoading: query.isLoading,
    isSaving: mutation.isPending,
    refetch: query.refetch,
    isRefetching: query.isRefetching,
    save,
  };
}

export type { ActionPermissionFormValue };
