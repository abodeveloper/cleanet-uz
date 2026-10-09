import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '~/api';
import { authApi } from '@/modules/auth/api/auth.api';
import type { PasswordChangeFormData, ProfileFormData } from '@/modules/auth/schemas/auth.schema';
import { appToast } from '~/components/ui';
import {
  appendLocalImage,
  assertProfileImageSize,
  deleteJson,
  postMultipart,
  type LocalImageAsset,
} from '~/lib/upload-form-data';
import { useAuthStore, type AuthUser } from '~/stores/auth-store';

type AvatarAuthResponse = {
  url: string;
  accessToken: string;
  user: AuthUser;
};

type AvatarRemoveResponse = {
  accessToken: string;
  user: AuthUser;
};

/** Mobil profil/parol/rasm — web `useAuthMutations` o'rniga (router yo'q). */
export function useUpdateProfile() {
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: (data: ProfileFormData) => authApi.updateProfile(data),
    onSuccess: async (data) => {
      await setAuth(data.accessToken, data.user);
      appToast.success('toast.auth.profileUpdated');
    },
    onError: appToast.fromError,
  });
}

/**
 * Parol o'zgarganda server boshqa qurilmalarni chiqaradi. Eski tokenda u
 * shu telefonga yangi token beradi — saqlanmasa odam o'zi ham chiqib ketadi.
 */
export function useChangePassword() {
  const setAuth = useAuthStore((s) => s.setAuth);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: PasswordChangeFormData) => authApi.changePassword(data),
    onSuccess: async (data) => {
      const user = useAuthStore.getState().user;
      if (data.accessToken && user) await setAuth(data.accessToken, user);
      void queryClient.invalidateQueries({ queryKey: queryKeys.sessions.all });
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

export function useUploadUserAvatar() {
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: async (asset: LocalImageAsset) => {
      assertProfileImageSize(asset);
      const form = new FormData();
      appendLocalImage(form, 'file', asset, `avatar-${Date.now()}`);
      return postMultipart<AvatarAuthResponse>('/uploads/avatar', form);
    },
    onSuccess: async (data) => {
      await setAuth(data.accessToken, data.user);
      appToast.success('toast.auth.avatarUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useRemoveUserAvatar() {
  const setAuth = useAuthStore((s) => s.setAuth);

  return useMutation({
    mutationFn: () => deleteJson<AvatarRemoveResponse>('/auth/me/avatar'),
    onSuccess: async (data) => {
      await setAuth(data.accessToken, data.user);
      appToast.success('toast.auth.avatarRemoved');
    },
    onError: appToast.fromError,
  });
}
