import { translate } from '~/i18n';
import { API_URL } from '~/api/client';
import { queryClient } from '~/lib/query-client';
import { useAuthStore } from '~/stores/auth-store';
import { useSubscriptionBlockStore } from '~/stores/subscription-store';

/** Galereya/kamera aktivining mahalliy URI si. */
export type LocalImageAsset = {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
};

/** Avatar va logo uchun server limiti (uploads.controller.ts). */
export const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024;

const ALLOWED_AVATAR_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

/**
 * React Native FormData qismi. Web `File` emas — `{ uri, name, type }`.
 * Content-Type qo'lda yozilmasin — boundary yo'qoladi.
 */
export function appendLocalImage(
  form: FormData,
  field: string,
  asset: LocalImageAsset,
  fallbackBase: string,
): void {
  const rawMime = asset.mimeType?.toLowerCase() ?? '';
  const mime =
    rawMime === 'image/jpg'
      ? 'image/jpeg'
      : ALLOWED_AVATAR_MIME.has(rawMime)
        ? rawMime
        : 'image/jpeg';

  const ext =
    mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  const name =
    asset.fileName && /\.(jpe?g|png|webp)$/i.test(asset.fileName)
      ? asset.fileName
      : `${fallbackBase}.${ext}`;

  form.append(field, {
    uri: asset.uri,
    name,
    type: mime,
  } as unknown as Blob);
}

export function assertProfileImageSize(asset: LocalImageAsset): void {
  if (asset.fileSize && asset.fileSize > MAX_PROFILE_IMAGE_BYTES) {
    throw new Error('PNG, JPG yoki WEBP. Maksimal 2 MB.');
  }
}

function parseApiError(data: unknown, status: number): Error {
  if (status === 402 && data && typeof data === 'object') {
    const body = data as {
      code?: string;
      message?: string;
      state?: string;
      mode?: string;
      expiresAt?: string | null;
      contacts?: Record<string, string | null>;
    };
    if (body.code === 'SUBSCRIPTION_BLOCKED') {
      useSubscriptionBlockStore.getState().setBlock({
        message: body.message ?? '',
        state: body.state ?? 'expired',
        mode: body.mode ?? 'read_only',
        expiresAt: body.expiresAt ?? null,
        contacts: body.contacts ?? {},
      });
      void queryClient.invalidateQueries({ queryKey: ['subscription', 'status'] });
      return new Error(body.message ?? translate('toast.error.generic'));
    }
  }

  const message =
    data && typeof data === 'object' && 'message' in data
      ? (data as { message?: string | string[] }).message
      : undefined;
  const text = Array.isArray(message) ? message.join(', ') : message;
  return new Error(text || translate('toast.error.generic'));
}

/**
 * RN da multipart yuklash — fetch ishonchliroq (axios boundary buzadi).
 */
export async function postMultipart<T>(
  path: string,
  form: FormData,
  method: 'POST' | 'PATCH' = 'POST',
): Promise<T> {
  const token = useAuthStore.getState().token;
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form,
    });
  } catch {
    throw new Error(translate('toast.error.network'));
  }

  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw parseApiError(data, response.status);
  }
  return data as T;
}

export async function deleteJson<T>(path: string): Promise<T> {
  const token = useAuthStore.getState().token;
  const url = `${API_URL}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new Error(translate('toast.error.network'));
  }

  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw parseApiError(data, response.status);
  }
  return data as T;
}
