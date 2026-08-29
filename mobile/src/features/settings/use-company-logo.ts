import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '~/api';
import { appToast } from '~/components/ui';
import {
  appendLocalImage,
  assertProfileImageSize,
  deleteJson,
  postMultipart,
  type LocalImageAsset,
} from '~/lib/upload-form-data';
import { useAuthStore } from '~/stores/auth-store';

type LogoCompany = {
  id: string;
  name: string;
  logoUrl: string | null;
};

type LogoUploadResponse = {
  url: string;
  company: LogoCompany;
};

function useSyncCompanyLogo() {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);

  return async (next: LogoCompany) => {
    queryClient.setQueryData(queryKeys.auth.company, (prev: unknown) =>
      prev && typeof prev === 'object'
        ? { ...prev, name: next.name, logoUrl: next.logoUrl }
        : prev,
    );
    void queryClient.invalidateQueries({ queryKey: ['company-branding'] });
    const user = useAuthStore.getState().user;
    if (user) {
      await updateUser({
        ...user,
        companyName: next.name,
        companyLogoUrl: next.logoUrl,
      });
    }
  };
}

export function useUploadCompanyLogo(onDone?: () => void) {
  const sync = useSyncCompanyLogo();

  return useMutation({
    mutationFn: async (asset: LocalImageAsset) => {
      assertProfileImageSize(asset);
      const form = new FormData();
      appendLocalImage(form, 'file', asset, `logo-${Date.now()}`);
      return postMultipart<LogoUploadResponse>('/uploads/logo', form);
    },
    onSuccess: async (data) => {
      await sync(data.company);
      appToast.success('toast.company.logoUpdated');
      onDone?.();
    },
    onError: appToast.fromError,
  });
}

export function useRemoveCompanyLogo(onDone?: () => void) {
  const sync = useSyncCompanyLogo();

  return useMutation({
    mutationFn: () => deleteJson<LogoCompany>('/companies/me/logo'),
    onSuccess: async (data) => {
      await sync(data);
      appToast.success('toast.company.logoRemoved');
      onDone?.();
    },
    onError: appToast.fromError,
  });
}
