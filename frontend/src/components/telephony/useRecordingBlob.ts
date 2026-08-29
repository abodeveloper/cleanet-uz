import { useEffect, useState } from 'react';
import { getErrorMessage } from '@/lib/app-toast';
import { telephonyApi } from '@/modules/telephony';

type BlobState = {
  objectUrl: string | null;
  progress: number;
  error: string | null;
};

/**
 * Yozuvni serverimizdan yuklab, brauzer xotirasidagi manzilga aylantiradi.
 *
 * Nega blob: so'rov autentifikatsiya sarlavhasini talab qiladi, `<audio src>`
 * esa sarlavha yubora olmaydi. Yon foyda — fayl xotirada bo'lgach to'lqinning
 * istalgan joyiga bosish bir zumda ishlaydi.
 *
 * Qo'ng'iroq yozuvlari kichik (daqiqasi ~250 KB), shuning uchun to'liq
 * yuklab olish arzon.
 */
export function useRecordingBlob(callId: string): BlobState {
  const [state, setState] = useState<BlobState>({
    objectUrl: null,
    progress: 0,
    error: null,
  });

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    const load = async () => {
      try {
        const url = await telephonyApi.fetchRecording(callId, (progress) => {
          if (!cancelled) setState((s) => ({ ...s, progress }));
        });
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        createdUrl = url;
        setState({ objectUrl: url, progress: 100, error: null });
      } catch (error) {
        if (cancelled) return;
        setState({
          objectUrl: null,
          progress: 0,
          error: getErrorMessage(error) ?? 'error',
        });
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [callId]);

  return state;
}
