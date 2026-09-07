import { api } from '@/api';
import type { StoredActionPermissions } from '@/modules/companies/action-permissions';
import { serializeActionForm } from '@/modules/companies/action-permissions';
import type { AuthUser } from '@/stores/auth-store';
import type {
  CompanySettingsFormData,
  LoginFormData,
  PasswordChangeFormData,
  ProfileFormData,
} from '../schemas/auth.schema';

interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

interface AuthTokenResponse {
  accessToken: string;
  user: AuthUser;
}

interface CompanyTelegramBotHealth {
  status:
    | 'disabled'
    | 'ok'
    | 'mismatch'
    | 'missing_url'
    | 'no_public_url'
    | 'error';
  detail: string | null;
  telegramUrl: string | null;
  lastErrorMessage: string | null;
}

interface CompanyTelegramBotSync {
  webhookOk: boolean | null;
  commandsOk: boolean | null;
  descriptionOk: boolean | null;
  message: string | null;
}

interface CompanyProfile {
  id: string;
  name: string;
  phone: string | null;
  customerPhone?: string | null;
  address?: string | null;
  logoUrl: string | null;
  subscriptionStatus: string;
  isActive: boolean;
  createdAt: string;
  waiverMaxAmount: string;
  waiverCommentThreshold: string;
  qualityCallEnabled: boolean;
  /** Va'da muddati avtomatik hisoblansinmi. */
  autoPromiseEnabled?: boolean;
  auditRetentionDays: number;
  orderHistoryRetentionDays?: number;
  telegramCustomerBotEnabled?: boolean;
  telegramBotUsername?: string | null;
  telegramBotDescription?: string | null;
  telegramBotTokenConfigured?: boolean;
  telegramBotTokenHint?: string | null;
  telegramWebhookSecretConfigured?: boolean;
  telegramWebhookSecretHint?: string | null;
  telegramWebhookPath?: string | null;
  telegramWebhookUrl?: string | null;
  telegramBotDeepLink?: string | null;
  telegramBotHealth?: CompanyTelegramBotHealth | null;
  telegramBotSync?: CompanyTelegramBotSync | null;
  /** Saqlangan amal huquqlari (xom holda — rahbarsiz). */
  actionPermissions?: StoredActionPermissions;
  /** Saqlangan maydon rejimlari (xom holda). */
  fieldRules?: Record<string, string>;
  /** Vaqt qoidalari — hisoblangan holda (backend defaultlari qo'llangan). */
  timingRules?: Record<string, number>;
}


export const authApi = {
  login: (data: LoginFormData) =>
    api.post<LoginResponse>('/auth/login', data).then((r) => r.data),

  updateProfile: (data: ProfileFormData) =>
    api.patch<AuthTokenResponse>('/auth/profile', data).then((r) => r.data),

  changePassword: (data: PasswordChangeFormData) =>
    api.patch('/auth/password', data).then((r) => r.data),

  updatePreferences: (data: { preferredLocale?: string; themeMode?: string }) =>
    api.patch<AuthUser>('/auth/preferences', data).then((r) => r.data),

  getMyCompany: () =>
    api.get<CompanyProfile>('/companies/me').then((r) => r.data),

  updateMyCompany: (data: CompanySettingsFormData) => {
    const body: Record<string, unknown> = {
      name: data.name,
      phone: data.phone || null,
      customerPhone: data.customerPhone || null,
      address: data.address?.trim() || null,
      waiverMaxAmount: Number(data.waiverMaxAmount) || 0,
      waiverCommentThreshold: Number(data.waiverCommentThreshold) || 0,
      qualityCallEnabled: data.qualityCallEnabled,
      autoPromiseEnabled: data.autoPromiseEnabled,
      actionPermissions: {
        intake_confirm: serializeActionForm(data.intakePermissions),
        warehouse_place: serializeActionForm(data.warehousePermissions),
        dispatch_confirm: serializeActionForm(data.dispatchPermissions),
        order_mark_urgent: serializeActionForm(data.urgentPermissions),
        expense_approve: serializeActionForm(data.expenseApprovePermissions),
      },
      fieldRules: data.fieldRules,
      // Formadagi matnlar songa aylantiriladi; chegaralarni backend qisadi.
      timingRules: Object.fromEntries(
        Object.entries(data.timingRules).map(([code, value]) => [
          code,
          Number(value) || 0,
        ]),
      ),
      auditRetentionDays: Number(data.auditRetentionDays) || 365,
      orderHistoryRetentionDays: Number(data.orderHistoryRetentionDays) || 0,
      telegramBotUsername: data.telegramBotUsername ?? '',
      telegramBotDescription: data.telegramBotDescription ?? '',
    };
    if (data.telegramBotToken?.trim()) {
      body.telegramBotToken = data.telegramBotToken.trim();
    }
    if (data.telegramWebhookSecret?.trim()) {
      body.telegramWebhookSecret = data.telegramWebhookSecret.trim();
    }
    // Username bo‘sh = mijoz botini o‘chirish
    if (!(data.telegramBotUsername ?? '').trim()) {
      body.telegramBotToken = '';
      body.telegramWebhookSecret = '';
      body.telegramBotDescription = '';
    }
    return api.patch<CompanyProfile>('/companies/me', body).then((r) => r.data);
  },

  getTelegramLinkStatus: () =>
    api
      .get<{
        telegramLinked: boolean;
        telegramChatId: string | null;
        telegramUsername: string | null;
        botUsername: string | null;
        deepLink: string | null;
      }>('/telegram/link-status')
      .then((r) => r.data),

  createTelegramLink: () =>
    api
      .post<{
        token: string;
        deepLink: string | null;
        expiresAt: string;
        telegramLinked: boolean;
        telegramChatId: string | null;
        telegramUsername: string | null;
        botUsername: string | null;
      }>('/telegram/link')
      .then((r) => r.data),

  unlinkTelegram: () =>
    api.delete<{ success: boolean }>('/telegram/link').then((r) => r.data),

  requestPasswordReset: (phone: string) =>
    api
      .post<{
        sent: boolean;
        channel: string | null;
        message: string;
        expiresInSeconds: number;
        resendInSeconds: number;
      }>('/auth/password-reset/request', { phone })
      .then((r) => r.data),

  verifyPasswordReset: (data: { phone: string; code: string }) =>
    api
      .post<{
        verified: boolean;
        expiresInSeconds: number;
        message: string;
      }>('/auth/password-reset/verify', data)
      .then((r) => r.data),

  confirmPasswordReset: (data: {
    phone: string;
    code: string;
    newPassword: string;
  }) =>
    api
      .post<{ success: boolean; message: string }>(
        '/auth/password-reset/confirm',
        data,
      )
      .then((r) => r.data),
};

export type { CompanyProfile };
