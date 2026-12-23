import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { useAuthStore } from '@/stores/auth-store';
import { queryClient } from '@/lib/query-client';
import { faceAuthApi } from '@/modules/face-auth/face-auth.api';
import {
  isFaceRequired,
  type LoginTokenResponse,
} from '@/modules/face-auth/face-login';
import { authApi, type CompanyProfile } from '../api/auth.api';
import type {
  LoginFormData,
  PasswordChangeFormData,
  ProfileFormData,
} from '../schemas/auth.schema';

/** Token olingandan keyingi hamma narsa — parol va yuz yo'li uchun bitta. */
function useFinishLogin() {
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  return (data: LoginTokenResponse) => {
    void queryClient.cancelQueries();
    queryClient.clear();
    setAuth(data.accessToken, data.user);
    navigate('/');
  };
}

/** Xato matnini kirish formasi o'zi ko'rsatadi — toast qo'shilsa ikki marta chiqardi. */
export function useLogin() {
  const finish = useFinishLogin();

  return useMutation({
    mutationFn: (data: LoginFormData) => authApi.login(data),
    onSuccess: (data) => {
      // Yuz majburiy korxonada token hali yo'q — sinovni sahifa ko'rsatadi.
      if (isFaceRequired(data)) return;
      finish(data);
    },
  });
}

/** Kirishning 2-qadami. Xato matnini sinov oynasining o'zi ko'rsatadi. */
export function useFaceLogin() {
  const finish = useFinishLogin();

  return useMutation({
    mutationFn: (form: FormData) => faceAuthApi.login(form),
    onSuccess: finish,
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

/**
 * Parol o'zgarganda server boshqa qurilmalarni chiqaradi. Eski tokenda u
 * shu qurilmaga yangi token beradi — saqlanmasa odam o'zi ham chiqib ketadi.
 */
export function useChangePassword() {
  const setToken = useAuthStore((s) => s.setToken);
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (data: PasswordChangeFormData) => authApi.changePassword(data),
    onSuccess: (data) => {
      if (data.accessToken) setToken(data.accessToken);
      void qc.invalidateQueries({ queryKey: queryKeys.sessions.all });
      if (data.revokedSessions > 0) {
        appToast.success('toast.auth.passwordUpdatedOthers', {
          count: data.revokedSessions,
        });
      } else {
        appToast.success('toast.auth.passwordUpdated');
      }
    },
    onError: appToast.fromError,
  });
}

/**
 * Ombor joylarini saqlash («Tsex sozlamalari → Joylar → Ombor»). Joy
 * rejimi xodim ekranlariga brending keshidan boradi — u ham yangilanadi.
 */
export function useSaveWarehouse() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.saveWarehouse,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.company, data);
      queryClient.invalidateQueries({ queryKey: ['company-branding'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.warehouseLocations });
      appToast.success('toast.washLines.saved');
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

/** Korxona profilini qaytaradigan amallar — kesh yangilanishi bitta joyda. */
function useCompanyMutation<T>(mutationFn: (data: T) => Promise<CompanyProfile>) {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const user = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn,
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.company, data);
      // Amal huquqlari menyu va sahifa ruxsatlarini boshqaradi — branding
      // keshi yangilanmasa, rahbar o'z o'zgarishini ko'rmaydi.
      queryClient.invalidateQueries({ queryKey: ['company-branding'] });
      // Telefon/manzil kiritilgan bo'lsa ishga tayyorlik bandi yopiladi.
      queryClient.invalidateQueries({ queryKey: queryKeys.readiness });
      // Korxona nuqtasi davomatdagi sex joyi bilan bitta — ikkalasi ham yangilansin.
      queryClient.invalidateQueries({ queryKey: ['attendance'] });
      queryClient.invalidateQueries({ queryKey: ['customers', 'map'] });
      // Sex ish kalendari — qabul formasidagi «N ish kuni» shundan.
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.formData });
      if (user) {
        updateUser({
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
}

export function useUpdateMyCompany() {
  return useCompanyMutation(authApi.updateMyCompany);
}

export function useDisconnectCustomerBot() {
  return useCompanyMutation<void>(authApi.disconnectCustomerBot);
}

export function useReconnectCustomerBot() {
  return useCompanyMutation<void>(authApi.reconnectCustomerBot);
}

export function useTelegramLinkStatus() {
  return useQuery({
    queryKey: queryKeys.auth.telegramLink,
    queryFn: authApi.getTelegramLinkStatus,
  });
}

export function useCreateTelegramLink() {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const user = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn: () => authApi.createTelegramLink(),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.telegramLink, {
        telegramLinked: data.telegramLinked,
        telegramChatId: data.telegramChatId,
        telegramUsername: data.telegramUsername,
        botUsername: data.botUsername,
        deepLink: data.deepLink,
      });
      if (user) {
        updateUser({
          ...user,
          telegramLinked: data.telegramLinked,
          telegramUsername: data.telegramUsername,
        });
      }
    },
    onError: appToast.fromError,
  });
}

export function useUnlinkTelegram() {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const user = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn: () => authApi.unlinkTelegram(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.telegramLink });
      if (user) {
        updateUser({ ...user, telegramLinked: false, telegramUsername: null });
      }
      appToast.success('settings.telegram.unlinked');
    },
    onError: appToast.fromError,
  });
}
