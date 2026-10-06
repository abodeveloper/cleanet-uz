import { useRef, useState } from 'react';
import { Camera, Glasses, Sun, Upload, UserRound } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { FaceCameraView } from './FaceCameraView';
import { FaceScanScreen } from './FaceScanScreen';
import { useFaceCamera } from './useFaceCamera';

const TIPS = [
  { icon: Sun, key: 'faceLogin.enroll.tips.light' },
  { icon: Glasses, key: 'faceLogin.enroll.tips.clear' },
  { icon: UserRound, key: 'faceLogin.enroll.tips.single' },
] as const;

/**
 * Xodimning yuzini kiritish — kirish sinovi bilan BIR XIL to'liq ekran
 * (`FaceScanScreen`): rahbar ham, xodim ham bitta ko'rinishga o'rgansin.
 * Rozilik belgilanmaguncha kadr olinmaydi (server ham rad etadi).
 */
export function FaceEnrollDialog({
  userName,
  replacing,
  isPending,
  error,
  onSubmit,
  onClose,
}: {
  userName: string;
  replacing: boolean;
  isPending: boolean;
  error: unknown;
  onSubmit: (photo: Blob) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const camera = useFaceCamera(true);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [consent, setConsent] = useState(false);
  const errorMessage =
    error && !isPending ? getErrorMessage(error) : undefined;
  const blocked = !consent || isPending;

  return (
    <FaceScanScreen
      title={t(
        replacing ? 'faceLogin.enroll.titleReplace' : 'faceLogin.enroll.title',
      )}
      backLabel={t('common.actions.cancel')}
      backDisabled={isPending}
      onBack={onClose}
      camera={
        <FaceCameraView
          size="screen"
          videoRef={camera.videoRef}
          ready={camera.ready}
          error={camera.error}
          onRetry={camera.retry}
          tone={errorMessage ? 'error' : 'idle'}
          progress={errorMessage ? 1 : 0}
          busy={isPending}
        />
      }
      footer={
        <>
          <label
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 text-sm transition-colors',
              consent ? 'bg-primary/15' : 'bg-white/5 hover:bg-white/10',
            )}
          >
            <Checkbox
              checked={consent}
              onCheckedChange={setConsent}
              className="mt-0.5"
            />
            <span className="text-foreground/90">
              {t('faceLogin.enroll.consent')}
              {!consent && (
                <span className="mt-1 block text-xs text-foreground/55">
                  {t('faceLogin.enroll.consentFirst')}
                </span>
              )}
            </span>
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              size="lg"
              className="h-12 flex-1 rounded-full text-base font-semibold"
              disabled={blocked || !camera.ready}
              onClick={() => void camera.capture().then(onSubmit)}
            >
              <Camera className="size-5" />
              {t(
                isPending
                  ? 'faceLogin.enroll.saving'
                  : 'faceLogin.enroll.capture',
              )}
            </Button>
            <Button
              type="button"
              size="lg"
              variant="secondary"
              className="size-12 shrink-0 rounded-full p-0"
              aria-label={t('faceLogin.enroll.upload')}
              title={t('faceLogin.enroll.upload')}
              disabled={blocked}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="size-5" />
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) onSubmit(file);
            }}
          />
        </>
      }
    >
      <div className="space-y-2.5" aria-live="polite">
        <p className="text-xl font-semibold tracking-tight sm:text-2xl">
          {userName}
        </p>
        {errorMessage ? (
          <p className="text-sm font-medium text-destructive">{errorMessage}</p>
        ) : (
          <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-foreground/60 sm:text-sm">
            {TIPS.map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-center gap-1.5">
                <Icon className="size-3.5 shrink-0 text-primary" />
                {t(key)}
              </li>
            ))}
          </ul>
        )}
      </div>
    </FaceScanScreen>
  );
}
