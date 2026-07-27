import { useMutation } from '@tanstack/react-query';
import { api } from '@/api';
import { appToast } from '@/lib/app-toast';
import type { AuthUser } from '@/stores/auth-store';
import { syncUserAvatarState } from './sync-user-avatar-state';

interface AvatarUploadResponse {
  url: string;
  accessToken: string;
  user: AuthUser;
}

interface AvatarRemoveResponse {
  accessToken: string;
  user: AuthUser;
}

export function useUploadUserAvatar() {
  return useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post<AvatarUploadResponse>(
        '/uploads/avatar',
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      return data;
    },
    onSuccess: (data) => {
      syncUserAvatarState(data.accessToken, data.user);
      appToast.success('toast.auth.avatarUpdated');
    },
    onError: appToast.fromError,
  });
}

export function useRemoveUserAvatar() {
  return useMutation({
    mutationFn: async () => {
      const { data } = await api.delete<AvatarRemoveResponse>('/auth/me/avatar');
      return data;
    },
    onSuccess: (data) => {
      syncUserAvatarState(data.accessToken, data.user);
      appToast.success('toast.auth.avatarRemoved');
    },
    onError: appToast.fromError,
  });
}
