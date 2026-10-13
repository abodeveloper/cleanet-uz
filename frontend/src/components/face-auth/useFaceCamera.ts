import { useCallback, useEffect, useRef, useState } from 'react';

/** `timeout` — brauzer kamera so'roviga javob bermadi (ruxsat oynasi kutyapti yoki kamera band). */
export type FaceCameraError = 'denied' | 'unavailable' | 'timeout';

/**
 * Shuncha kutilgach «kamera javob bermayapti» deyiladi. Brauzer ruxsat
 * oynasiga javob kutayotganda yoki kamera boshqa joyda band bo'lganda
 * `getUserMedia` na natija, na xato qaytaradi — ilgari ekran hech narsa
 * demasdan «Kamera yoqilmoqda…» bilan cheksiz aylanardi.
 */
const CAMERA_START_TIMEOUT_MS = 10_000;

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
  // Oqim kelgan sayin o'sadi — videoga ulash effekti shunga qaraydi.
  const [streamTick, setStreamTick] = useState(0);
  // HTTP (xavfsiz bo'lmagan) manzilda brauzer kamerani umuman bermaydi.
  const supported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  useEffect(() => {
    if (!enabled) return;
    if (!supported) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled && !streamRef.current) setError('timeout');
    }, CAMERA_START_TIMEOUT_MS);

    navigator.mediaDevices
      .getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
      })
      .then((stream) => {
        window.clearTimeout(timer);
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        // Kutish xabari chiqib bo'lgan bo'lsa ham (odam ruxsatni kechroq
        // berdi) — xabar yopiladi va kamera ochiladi.
        setError(null);
        setStreamTick((n) => n + 1);
      })
      .catch((err: unknown) => {
        window.clearTimeout(timer);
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
      window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [enabled, supported, attempt]);

  // Oqimni videoga ulash ALOHIDA: xato ko'rinishida <video> sahnada
  // bo'lmaydi, oqim kelganda element hali yo'q bo'lishi mumkin. Tayyorlik —
  // birinchi kadr kelganda (`loadeddata`), `play()` va'dasiga qaramaydi:
  // u ba'zi brauzerlarda (orqa fondagi tab) hech qachon yakunlanmaydi.
  useEffect(() => {
    const stream = streamRef.current;
    const video = videoRef.current;
    if (!stream || !video || error) return;
    const onData = () => setReady(true);
    if (video.srcObject !== stream) video.srcObject = stream;
    video.addEventListener('loadeddata', onData);
    void video.play().catch(() => undefined);
    // Kadr allaqachon bor bo'lsa hodisa qayta kelmaydi.
    const raf = video.readyState >= 2 ? window.requestAnimationFrame(onData) : 0;
    return () => {
      video.removeEventListener('loadeddata', onData);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [streamTick, error]);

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
