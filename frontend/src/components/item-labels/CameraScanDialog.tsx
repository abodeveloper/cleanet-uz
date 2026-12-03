import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import { Check, Flashlight, Keyboard, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { scanSound } from '@/lib/scan-sound';
import { isLabelCode, type LabelScanMethod } from '@/modules/item-labels';
import { LabelCodeInput } from './LabelCodeInput';

const SCAN_INTERVAL_MS = 180;
/** Kamera bir yorliqni qayta-qayta ko'radi: o'sha kod shuncha vaqt e'tiborsiz. */
const SAME_CODE_PAUSE_MS = 4000;
/** Kichik kadr tezroq o'qiladi; yorliq ramkada yirik turadi. */
const FRAME_WIDTH = 720;
/**
 * Har ikkinchi kadrda faqat O'RTA qism (ramka turgan joy) o'z o'lchamida
 * o'qiladi: butun kadr 720 px ga kichraytirilganda zich yoki uzoqroqdagi QR
 * piksellarga erib ketardi.
 */
const CENTER_CROP = 0.6;

/** Brauzerning o'z QR o'quvchisi (Android Chrome) — jsQR'dan tez va ishonchli. */
type NativeDetector = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
};
function nativeQrDetector(): NativeDetector | null {
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (o: { formats: string[] }) => NativeDetector;
    }
  ).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

type Feedback = { ok: boolean; text: string } | null;

/**
 * To'liq ekranli skaner: kamera, ramka, natija va hisob. Ochiq qoladi —
 * gilamlar birin-ketin skanerlanadi. QR shikastlansa kod shu yerda yoziladi,
 * kompyuterda (kamera yo'q yoki USB skaner) maydon o'zi ochiq turadi. Kamera
 * faqat HTTPS'da ochiladi.
 */
export function CameraScanDialog({
  open,
  title,
  progress,
  progressKey = 'itemLabels.cameraProgress',
  allDoneKey = 'itemLabels.cameraAllDone',
  closeAsCancel,
  single = false,
  paused = false,
  panel,
  list,
  accept = isLabelCode,
  notOursKey = 'itemLabels.notOurLabel',
  codePlaceholderKey = 'itemLabels.codePlaceholder',
  onClose,
  onSubmit,
}: {
  open: boolean;
  title: string;
  progress?: { done: number; total: number };
  /** Hisob qatori matni: qabulda «qabul qilindi», boshqa joyda «skanerlandi». */
  progressKey?: string;
  allDoneKey?: string;
  /** Bosqich oldidagi skaner: yopish amalni bekor qiladi, «Tayyor» yolg'on bo'lardi. */
  closeAsCancel?: boolean;
  /**
   * Bitta kodni o'qish (sarlavhadagi «Buyumni tekshirish»): kod o'qilishi
   * bilan oyna o'zi yopiladi, shuning uchun pastdagi «Tayyor» tugmasi YO'Q —
   * yakunlaydigan seriya yo'q, yopish uchun tepada ✕ bor.
   */
  single?: boolean;
  /**
   * Odam qaror beryapti (qabuldagi buyum kartasi): kamera kod o'qimaydi, aks
   * holda ramkada turgan o'sha yorliq kartani qayta-qayta almashtirardi.
   */
  paused?: boolean;
  /** Pastki panel o'rnida — buyum kartasi va uning tugmalari. */
  panel?: ReactNode;
  /** Qaror kutilmaganda panelda: qaysi buyumlar qolgani. */
  list?: ReactNode;
  /**
   * Qaysi QR biznikiga o'xshaydi (default — gilam yorlig'i). Mijozning
   * Kabinet QR'ini o'qiydigan skaner o'z tekshiruvini beradi.
   */
  accept?: (raw: string) => boolean;
  /** Begona QR ko'rilganda chiqadigan matn kaliti. */
  notOursKey?: string;
  codePlaceholderKey?: string;
  onClose: () => void;
  /**
   * Javobdagi `shortId` natijada ko'rsatiladi. Hech narsa qaytmasa natija
   * qatori chiqmaydi — javobni chaqiruvchi o'zi ko'rsatadi (`panel`).
   */
  onSubmit: (code: string, method: LabelScanMethod) => Promise<{ shortId: string } | void>;
}) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const seen = useRef({ code: '', at: 0 });
  const handler = useRef(onSubmit);
  handler.current = onSubmit;
  const [failed, setFailed] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [typing, setTyping] = useState(false);
  const [checking, setChecking] = useState(false);

  const submit = async (code: string, method: LabelScanMethod) => {
    setChecking(true);
    setFeedback(null);
    try {
      const found = await handler.current(code, method);
      if (found) {
        navigator.vibrate?.(80);
        setFeedback({
          ok: true,
          text: t('itemLabels.cameraLast', { code: found.shortId }),
        });
      }
    } catch (error) {
      navigator.vibrate?.([60, 60, 60]);
      setFeedback({
        ok: false,
        text: getErrorMessage(error) ?? t('itemLabels.cameraBad'),
      });
    } finally {
      setChecking(false);
    }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;
  const pausedRef = useRef(paused);
  const notOurLabel = useRef('');
  useEffect(() => {
    notOurLabel.current = t(notOursKey);
  }, [t, notOursKey]);
  const acceptRef = useRef(accept);
  useEffect(() => {
    acceptRef.current = accept;
  }, [accept]);
  // Qaror berilgach ramkadagi o'sha yorliq darrov qayta o'qilmasin: kutish
  // shu paytdan boshlanadi.
  useEffect(() => {
    pausedRef.current = paused;
    if (!paused) seen.current.at = Date.now();
  }, [paused]);

  useEffect(() => {
    if (!open) return;
    setFailed(false);
    setFeedback(null);
    setTorch(null);
    setTyping(window.matchMedia('(pointer: fine)').matches);
    seen.current = { code: '', at: 0 };
    let stream: MediaStream | null = null;
    let timer = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const detector = nativeQrDetector();
    let tick = 0;
    const jsqrRead = (v: HTMLVideoElement) => {
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      const crop = tick % 2 === 1;
      const side = Math.min(v.videoWidth, v.videoHeight) * CENTER_CROP;
      const sx = crop ? (v.videoWidth - side) / 2 : 0;
      const sy = crop ? (v.videoHeight - side) / 2 : 0;
      const sw = crop ? side : v.videoWidth;
      const sh = crop ? side : v.videoHeight;
      const scale = Math.min(1, FRAME_WIDTH / sw);
      canvas.width = sw * scale;
      canvas.height = sh * scale;
      ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
      // Telefon ekranidagi (qorong'i mavzu) teskari QR ham — faqat o'rta qismda,
      // har kadrda ikki marta o'qish sekin telefonni qiynardi.
      return (
        jsQR(image.data, image.width, image.height, {
          inversionAttempts: crop ? 'attemptBoth' : 'dontInvert',
        })?.data ?? null
      );
    };
    const handle = (raw: string | null) => {
      const now = Date.now();
      if (
        pausedRef.current ||
        !raw ||
        (raw === seen.current.code && now - seen.current.at <= SAME_CODE_PAUSE_MS)
      ) {
        return;
      }
      seen.current = { code: raw, at: now };
      if (!acceptRef.current(raw)) {
        // Begona QR — serverga yuborilmaydi va xato urinishga sanalmaydi.
        scanSound('warn');
        setFeedback({ ok: false, text: notOurLabel.current });
        return;
      }
      void submitRef.current(raw, 'scan');
    };
    const read = async () => {
      const v = video.current;
      if (stopped || !v) return;
      if (v.videoWidth > 0) {
        tick += 1;
        let raw: string | null;
        try {
          raw = detector ? ((await detector.detect(v))[0]?.rawValue ?? null) : jsqrRead(v);
        } catch {
          raw = jsqrRead(v);
        }
        if (stopped) return;
        handle(raw);
      }
      timer = window.setTimeout(() => void read(), SCAN_INTERVAL_MS);
    };
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 } },
          audio: false,
        });
        if (stopped || !video.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        // Chiroq faqat qo'llaydigan telefonda (iPhone brauzerida yo'q).
        const caps = track.getCapabilities?.() as { torch?: boolean } | undefined;
        if (caps?.torch) setTorch(false);
        video.current.srcObject = stream;
        await video.current.play();
        void read();
      } catch {
        setFailed(true);
        setTyping(true);
      }
    })();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      trackRef.current = null;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!feedback?.ok) return;
    const id = window.setTimeout(() => setFeedback(null), 2500);
    return () => window.clearTimeout(id);
  }, [feedback]);

  if (!open) return null;

  const toggleTorch = async () => {
    const next = !torch;
    await trackRef.current?.applyConstraints({
      advanced: [{ torch: next } as MediaTrackConstraintSet],
    });
    setTorch(next);
  };
  const allDone = !!progress && progress.total > 0 && progress.done >= progress.total;
  const iconButton =
    'grid size-11 place-items-center rounded-full bg-white/15 text-white backdrop-blur transition-colors hover:bg-white/25';

  return createPortal(
    <div className="dark pointer-events-auto fixed inset-0 z-[100] flex flex-col overflow-hidden bg-black text-white">
      <video ref={video} muted playsInline className="absolute inset-0 size-full object-cover" />

      {failed ? <div className="absolute inset-0 bg-neutral-900" /> : null}
      {/* Ramka panel TEPASIDAGI bo'sh joyning o'rtasida va o'sha joyga sig'adi:
          panel o'sganda (karta, ro'yxat) ramka yopilmaydi, kichrayadi. */}
      <div className="relative grid min-h-0 flex-1 place-items-center px-6 pb-4 pt-[calc(4.5rem+env(safe-area-inset-top))] [container-type:size]">
        {!failed ? (
          <div
            className={cn(
              'relative size-[min(72vw,20rem,100cqh)] rounded-3xl shadow-[0_0_0_100vmax_rgba(0,0,0,0.55)] transition-colors',
              feedback?.ok && 'bg-emerald-400/20',
              feedback && !feedback.ok && 'bg-red-500/20',
            )}
          >
            {[
              'left-0 top-0 rounded-tl-3xl border-l-4 border-t-4',
              'right-0 top-0 rounded-tr-3xl border-r-4 border-t-4',
              'bottom-0 left-0 rounded-bl-3xl border-b-4 border-l-4',
              'bottom-0 right-0 rounded-br-3xl border-b-4 border-r-4',
            ].map((corner) => (
              <span
                key={corner}
                className={cn(
                  'absolute size-12 transition-colors',
                  corner,
                  feedback?.ok
                    ? 'border-emerald-400'
                    : feedback
                      ? 'border-red-400'
                      : 'border-white',
                )}
              />
            ))}
            {!feedback && !paused ? (
              <span className="scan-line absolute inset-x-5 h-0.5 rounded-full bg-primary shadow-[0_0_14px_2px] shadow-primary" />
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="absolute inset-x-0 top-0 flex items-center gap-3 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <button
          type="button"
          className={iconButton}
          aria-label={t('itemLabels.cameraDone')}
          onClick={onClose}
        >
          <X className="size-5" />
        </button>
        <p className="min-w-0 flex-1 truncate text-center text-base font-semibold">{title}</p>
        {torch !== null ? (
          <button
            type="button"
            className={cn(iconButton, torch && 'bg-white text-black hover:bg-white')}
            aria-label={t('itemLabels.cameraTorch')}
            onClick={() => void toggleTorch()}
          >
            <Flashlight className="size-5" />
          </button>
        ) : (
          <span className="size-11" />
        )}
      </div>

      <div className="relative max-h-[72dvh] shrink-0 space-y-3 overflow-y-auto rounded-t-3xl bg-neutral-900/95 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
        {panel ?? (
          <>
            <div className="min-h-6 text-center text-sm font-medium" aria-live="polite">
              {checking ? (
                <span className="inline-flex items-center gap-1.5 text-white/70">
                  <Loader2 className="size-4 animate-spin" />
                  {t('itemLabels.checking')}
                </span>
              ) : feedback ? (
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5',
                    feedback.ok ? 'text-emerald-400' : 'text-red-400',
                  )}
                >
                  {feedback.ok ? <Check className="size-4" /> : null}
                  {feedback.text}
                </span>
              ) : failed ? (
                <span className="text-amber-300">{t('itemLabels.cameraError')}</span>
              ) : allDone ? (
                <span className="text-emerald-400">{t(allDoneKey)}</span>
              ) : (
                <span className="text-white/70">{t('itemLabels.cameraHint')}</span>
              )}
            </div>

            {progress ? (
              <div className="space-y-1.5">
                <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full bg-primary transition-[width] duration-300"
                    style={{
                      width: `${(progress.done / (progress.total || 1)) * 100}%`,
                    }}
                  />
                </div>
                <p className="text-center text-xs text-white/70">{t(progressKey, progress)}</p>
              </div>
            ) : null}

            {list}

            {typing ? (
              <LabelCodeInput
                autoFocus
                placeholder={t(codePlaceholderKey)}
                onSubmit={submit}
              />
            ) : null}

            <div className="flex gap-2">
              {!typing ? (
                <Button
                  variant="outline"
                  className="flex-1 border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                  onClick={() => setTyping(true)}
                >
                  <Keyboard />
                  {t('itemLabels.cameraManual')}
                </Button>
              ) : null}
              {!single ? (
                <Button
                  className={cn(
                    'flex-1',
                    closeAsCancel &&
                      'border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white',
                  )}
                  variant={closeAsCancel ? 'outline' : 'default'}
                  onClick={onClose}
                >
                  {closeAsCancel ? t('common.actions.cancel') : t('itemLabels.cameraDone')}
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
