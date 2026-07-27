import { api } from '@/api';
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

interface CompanyProfile {
  id: string;
  name: string;
  phone: string | null;
  logoUrl: string | null;
  subscriptionStatus: string;
  isActive: boolean;
  createdAt: string;
  waiverMaxAmount: string;
  waiverCommentThreshold: string;
  qualityCallEnabled: boolean;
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

  updateMyCompany: (data: CompanySettingsFormData) =>
    api
      .patch<CompanyProfile>('/companies/me', {
        name: data.name,
        phone: data.phone || null,
        waiverMaxAmount: Number(data.waiverMaxAmount) || 0,
        waiverCommentThreshold: Number(data.waiverCommentThreshold) || 0,
        qualityCallEnabled: data.qualityCallEnabled,
      })
      .then((r) => r.data),
};

export type { CompanyProfile };
