import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { authApi, type CompanyProfile } from '@/modules/auth/api/auth.api';
import type { CompanySettingsFormData } from '@/modules/auth/schemas/auth.schema';
import { readContactLinksForm } from '@/modules/auth/schemas/contact-links-form';
import { readCustomerBotForm } from '@/modules/auth/schemas/customer-bot-form';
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

export type CompanySettingsPatch = Partial<
  Parameters<typeof authApi.updateMyCompany>[0]
>;

const TIMING_DEFAULTS: Record<string, number> = {
  drying_hours: 0,
  reminder_first_minutes: 60,
  reminder_last_minutes: 15,
  day_reminder_hour: 9,
  storage_notice_days: 1,
  debt_notice_days: 1,
  promise_notice_days: 1,
  quality_call_hour: 10,
  loss_investigation_days: 3,
  logistics_in_van_minutes: 120,
  logistics_en_route_minutes: 120,
  logistics_handover_minutes: 30,
  logistics_signal_minutes: 15,
  express_wait_minutes: 20,
  express_stage_minutes: 45,
  urgent_wait_minutes: 10,
  urgent_stage_minutes: 25,
  standard_lead_days: 3,
  express_lead_days: 1,
  promise_hour: 18,
};

function readTimingRules(
  stored?: Record<string, number>,
): CompanySettingsFormData['timingRules'] {
  return Object.fromEntries(
    Object.entries(TIMING_DEFAULTS).map(([code, fallback]) => {
      const raw = Number(stored?.[code]);
      return [code, String(Number.isFinite(raw) ? raw : fallback)];
    }),
  ) as CompanySettingsFormData['timingRules'];
}

function toFormValues(company: CompanyProfile): CompanySettingsFormData {
  const stored = company.actionPermissions as StoredActionPermissions | undefined;

  return {
    name: company.name,
    phone: company.phone ?? '',
    customerPhone: company.customerPhone ?? '',
    address: company.address ?? '',
    // Mobilda tahrirlanmaydi (web «Korxona»), lekin saqlashda yo'qolmasin.
    contactLinks: readContactLinksForm(company.contactLinks),
    waiverMaxAmount: String(company.waiverMaxAmount ?? '0'),
    waiverCommentThreshold: String(company.waiverCommentThreshold ?? '0'),
    qualityCallEnabled: Boolean(company.qualityCallEnabled),
    autoPromiseEnabled: company.autoPromiseEnabled ?? true,
    internalRulesEnabled: company.internalRulesEnabled ?? true,
    intakePermissions: emptyActionForm(stored, 'intake_confirm'),
    warehouseDispatchPermissions: emptyActionForm(
      stored,
      'warehouse_dispatch',
    ),
    urgentPermissions: emptyActionForm(stored, 'order_mark_urgent'),
    expenseApprovePermissions: emptyActionForm(stored, 'expense_approve'),
    // Mobil sozlamalarida bu huquq tahrirlanmaydi (web'dagi «Ish
    // qoidalari»da), lekin saqlashda yo'qolib ketmasligi kerak.
    lossResolvePermissions: emptyActionForm(stored, 'loss_resolve'),
    itemRemovePermissions: emptyActionForm(stored, 'order_item_remove'),
    rulesEditPermissions: emptyActionForm(stored, 'rules_edit'),
    vehicleManagePermissions: emptyActionForm(stored, 'vehicle_manage'),
    vehicleEnginePermissions: emptyActionForm(stored, 'vehicle_engine_control'),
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
    timingRules: readTimingRules(company.timingRules),
    // Mobilda tahrirlanmaydi (web «Mijoz boti»), lekin saqlashda yo'qolmasin.
    customerBot: readCustomerBotForm(company.customerBotSettings),
    // Javon va quritish sxemasi mobil sozlamalarida tahrirlanmaydi
    // (web'dagi «Ish qoidalari»da), lekin saqlashda yo'qolmasligi kerak.
    dryingLocations: {
      enabled: (company.dryingLocations?.rows ?? 0) > 0,
      rows: String(company.dryingLocations?.rows || 5),
      express: company.dryingLocations?.express ?? [],
    },
    intakeLocations: {
      enabled: (company.intakeLocations?.rows ?? 0) > 0,
      rows: String(company.intakeLocations?.rows || 4),
      express: company.intakeLocations?.express ?? [],
    },
    warehouseLocations: {
      enabled: (company.warehouseLocations?.rows ?? 0) > 0,
      rows: String(company.warehouseLocations?.rows || 8),
      express: [],
    },
    packagingRacks: {
      mode: company.packagingRacks?.mode === 'linear' ? 'linear' : 'grid',
      enabled:
        (company.packagingRacks?.rows ?? 0) > 0 &&
        (company.packagingRacks?.columns ?? 0) > 0,
      rows: String(company.packagingRacks?.rows || 3),
      columns: String(company.packagingRacks?.columns || 4),
    },
    orderHistoryRetentionDays: String(company.orderHistoryRetentionDays ?? 0),
    auditRetentionDays: String(company.auditRetentionDays ?? 365),
    // Mobilda tahrirlanmaydi (web «Jurnal muddati»), lekin saqlashda
    // jimgina 90 ga qaytib qolmasligi kerak.
    attendancePhotoRetentionDays: String(company.attendancePhotoRetentionDays ?? 90),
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
    mutationFn: (data: Parameters<typeof authApi.updateMyCompany>[0]) =>
      authApi.updateMyCompany(data),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.company, data);
      void queryClient.invalidateQueries({ queryKey: ['company-branding'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.readiness });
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
