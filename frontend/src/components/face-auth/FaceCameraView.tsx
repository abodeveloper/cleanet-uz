import type { RefObject } from 'react';
import { ArrowLeft, ArrowRight, CameraOff, Check, Loader2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { FaceCameraError } from './useFaceCamera';

const RING_R = 47;
const RING_C = 2 * Math.PI * RING_R;

export type FaceScanTone = 'idle' | 'active' | 'error' | 'success';

/**
 * Doira ichidagi kamera — yuz DOIRAGA joylanadi, atrofidagi halqa esa
 * jarayonni ko'rsatadi. To'rtburchak oynada odam yuzini qayerga qo'yishni
 * bilmasdi va telefon ekranida oyna tugmalarni pastga surib yuborardi.
 *
 * Video KO'ZGULANGAN (`-scale-x-100`) — faqat ko'rinish; serverga ketadigan
 * kadr ko'zgulanmagan (`useFaceCamera.capture`).
 */
export function FaceCameraView({
  videoRef,
  ready,
  error,
  onRetry,
  progress = 0,
  tone = 'idle',
  count,
  turn,
  busy,
  size = 'lg',
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  ready: boolean;
  error: FaceCameraError | null;
  onRetry: () => void;
  /** Halqaning to'lishi, 0–1. */
  progress?: number;
  tone?: FaceScanTone;
  /** Kadrgacha qolgan soniya (doira pastida). */
  count?: number;
  /** Bosh buriladigan tomon — ko'zgulangan ko'rinishda EKRAN tomoni. */
  turn?: 'left' | 'right' | null;
  /** Kadr yuborilgan, javob kutilmoqda. */
  busy?: boolean;
  /** `screen` — to'liq ekran qobig'ida: ekranga qarab kattalashadi. */
  size?: 'md' | 'lg' | 'screen';
}) {
  const { t } = useTranslation();

  if (error) {
    return (
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-2xl bg-muted/40 px-5 py-9 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-background text-muted-foreground">
          <CameraOff className="size-6" />
        </span>
        <div className="space-y-1">
          <p className="text-sm font-semibold">
            {t(
              error === 'denied'
                ? 'faceLogin.camera.deniedTitle'
                : 'faceLogin.camera.unavailableTitle',
            )}
          </p>
          <p className="text-sm text-muted-foreground">
            {t(
              error === 'denied'
                ? 'faceLogin.camera.denied'
                : 'faceLogin.camera.unavailable',
            )}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {t('faceLogin.camera.retry')}
        </Button>
      </div>
    );
  }

  const TurnIcon = turn === 'left' ? ArrowLeft : ArrowRight;

  return (
    <div
      className={cn(
        'relative mx-auto aspect-square shrink-0',
        size === 'screen'
          ? 'w-[min(78vw,46vh,26rem)]'
          : size === 'lg'
            ? 'w-full max-w-[17rem] sm:max-w-[19rem]'
            : 'w-full max-w-[13rem] sm:max-w-[15rem]',
      )}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full -rotate-90"
        aria-hidden
      >
        <circle
          cx="50"
          cy="50"
          r={RING_R}
          fill="none"
          strokeWidth="2"
          className="stroke-foreground/10"
        />
        <circle
          cx="50"
          cy="50"
          r={RING_R}
          fill="none"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray={RING_C}
          strokeDashoffset={RING_C * (1 - Math.min(1, Math.max(0, progress)))}
          className={cn(
            'transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none',
            tone === 'error'
              ? 'stroke-destructive'
              : tone === 'success'
                ? 'stroke-emerald-500'
                : 'stroke-primary',
          )}
        />
      </svg>

      <div className="absolute inset-[6%] overflow-hidden rounded-full bg-muted shadow-[0_0_60px_-10px_rgb(20_211_75/0.35)]">
        <video
          ref={videoRef}
          muted
          playsInline
          className={cn(
            'size-full -scale-x-100 object-cover transition-opacity duration-500',
            ready ? 'opacity-100' : 'opacity-0',
          )}
        />

        {!ready && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="size-6 animate-spin" />
            <span className="text-xs">{t('faceLogin.camera.starting')}</span>
          </div>
        )}

        {ready && turn && (
          <span
            className={cn(
              'absolute top-1/2 flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg',
              turn === 'left' ? 'face-nudge-left left-3' : 'face-nudge-right right-3',
            )}
          >
            <TurnIcon className="size-6" />
          </span>
        )}

        {ready && count !== undefined && count > 0 && (
          <span className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3.5 py-0.5 text-xl font-semibold text-white tabular-nums backdrop-blur-sm">
            {count}
          </span>
        )}

        {(busy || tone === 'success') && (
          <div
            className={cn(
              'absolute inset-0 flex items-center justify-center text-white',
              tone === 'success' ? 'bg-emerald-600/70' : 'bg-black/45',
            )}
          >
            {tone === 'success' ? (
              <Check className="size-12" />
            ) : (
              <Loader2 className="size-10 animate-spin" />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
