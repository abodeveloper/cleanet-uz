import { toast } from 'sonner';
import { translate } from '@/i18n/translate';
import type { TranslationParams } from '@/i18n/types';

export function getErrorMessage(error: unknown): string | undefined {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return undefined;
}

export const appToast = {
  success(key: string, params?: TranslationParams) {
    toast.success(translate(key, params));
  },

  error(message: string) {
    // Bir xil xabar — BITTA toast (`id`): tugma qayta bosilsa xabarlar
    // ustma-ust yig'ilib qolardi.
    toast.error(message, { id: `err:${message}` });
  },

  fromError(error: unknown) {
    const message = getErrorMessage(error) ?? translate('toast.error.generic');
    toast.error(message, { id: `err:${message}` });
  },
};
