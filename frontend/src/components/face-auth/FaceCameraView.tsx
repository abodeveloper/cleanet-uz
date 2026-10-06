import type { RefObject } from 'react';
import { CameraOff, Loader2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { FaceCameraError } from './useFaceCamera';

/**
 * Kamera oynasi. Video KO'ZGULANGAN (`-scale-x-100`) — faqat ko'rinish;
 * serverga ketadigan kadr ko'zgulanmagan (`useFaceCamera.capture`).
 */
export function FaceCameraView({
  videoRef,
  ready,
  error,
  onRetry,
  overlay,
  className,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  ready: boolean;
  error: FaceCameraError | null;
  onRetry: () => void;
  /** Kamera ustidagi belgi (sanoq, yo'nalish). */
  overlay?: React.ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'relative mx-auto aspect-[4/3] w-full overflow-hidden rounded-xl border bg-muted',
        className,
      )}
    >
      <video
        ref={videoRef}
        muted
        playsInline
        className={cn(
          'size-full -scale-x-100 object-cover',
          (!ready || error) && 'invisible',
        )}
      />
      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
          <CameraOff className="size-7 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {t(
              error === 'denied'
                ? 'faceLogin.camera.denied'
                : 'faceLogin.camera.unavailable',
            )}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t('faceLogin.camera.retry')}
          </Button>
        </div>
      ) : !ready ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        overlay
      )}
    </div>
  );
}
