import { useCallback, useEffect, useRef, useState } from 'react';

export type FaceCameraError = 'denied' | 'unavailable';

/**
 * Old kamera oqimi va kadr olish.
 *
 * Ko'rinish KO'ZGULANGAN chiziladi (odam o'zini oynadagidek ko'radi —
 * `FaceCameraView`), lekin `capture()` kadrni KO'ZGULAMASDAN oladi: server
 * bosh burilishi yo'nalishini ko'zgulanmagan kadrdan o'qiydi
 * (backend `face-rules.ts` → `expectedYawSign`). Canvas'ga `scaleX(-1)`
 * qo'shilsa «chapga buring» buyrug'i har doim rad etilardi.
 */
export function useFaceCamera(enabled: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<FaceCameraError | null>(null);
  const [attempt, setAttempt] = useState(0);
  // HTTP (xavfsiz bo'lmagan) manzilda brauzer kamerani umuman bermaydi.
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!enabled) return;
    if (!supported) return;
    let cancelled = false;

    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      })
      .then(async (stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        if (!cancelled) setReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        setError(
          name === 'NotAllowedError' || name === 'SecurityError'
            ? 'denied'
            : 'unavailable',
        );
      });

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [enabled, supported, attempt]);

  const capture = useCallback((): Promise<Blob> => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) {
      return Promise.reject(new Error('camera_not_ready'));
    }
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    // Ko'zgulanmagan kadr — yuqoridagi izohga qarang.
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('capture_failed'))),
        'image/jpeg',
        0.9,
      );
    });
  }, []);

  const retry = useCallback(() => {
    setReady(false);
    setError(null);
    setAttempt((n) => n + 1);
  }, []);

  return {
    videoRef,
    ready,
    error: supported ? error : ('unavailable' as const),
    capture,
    retry,
  };
}
