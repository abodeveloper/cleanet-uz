import { useMutation } from '@tanstack/react-query';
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

export function useChangePassword() {
  return useMutation({
    mutationFn: (data: PasswordChangeFormData) => authApi.changePassword(data),
    onSuccess: () => {
      appToast.success('toast.auth.passwordUpdated');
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
