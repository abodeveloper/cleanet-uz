import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { useAuthStore } from '@/stores/auth-store';
import { queryClient } from '@/providers/QueryProvider';
import { authApi } from '../api/auth.api';
import type {
  CompanySettingsFormData,
  LoginFormData,
  PasswordChangeFormData,
  ProfileFormData,
} from '../schemas/auth.schema';

export function useLogin() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: (data: LoginFormData) => authApi.login(data),
    onSuccess: (data) => {
      void queryClient.cancelQueries();
      queryClient.clear();
      setAuth(data.accessToken, data.user);
      navigate('/');
    },
    onError: appToast.fromError,
  });
}

export function useUpdateProfile() {
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: (data: ProfileFormData) => authApi.updateProfile(data),
    onSuccess: (data) => {
      setAuth(data.accessToken, data.user);
      appToast.success('toast.auth.profileUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (data: PasswordChangeFormData) => authApi.changePassword(data),
    onSuccess: () => {
      appToast.success('toast.auth.passwordUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useMyCompany(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.auth.company,
    queryFn: authApi.getMyCompany,
    enabled,
  });
}

export function useUpdateMyCompany() {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const user = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn: (data: CompanySettingsFormData) => authApi.updateMyCompany(data),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.company, data);
      if (user) {
        updateUser({
          ...user,
          companyName: data.name,
          companyLogoUrl: data.logoUrl ?? null,
        });
      }
      appToast.success('toast.auth.companyUpdated');
    },
    onError: appToast.fromError,
  });
}
