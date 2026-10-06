import { useRef, useState } from 'react';
import { Camera, Upload } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { InfoCallout } from '@/components/common';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FaceCameraView } from './FaceCameraView';
import { useFaceCamera } from './useFaceCamera';

/**
 * Xodimning yuzini kiritish. Rasm serverda SAQLANMAYDI — faqat yuz izi;
 * shuning uchun bu yerda ham oldindan ko'rish/qayta ishlatish yo'q.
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
  const errorMessage = error ? getErrorMessage(error) : undefined;
  const blocked = !consent || isPending;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(replacing ? 'faceLogin.enroll.titleReplace' : 'faceLogin.enroll.title')}
          </DialogTitle>
          <DialogDescription>{userName}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {errorMessage && (
            <Alert variant="destructive">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}
          <FaceCameraView
            videoRef={camera.videoRef}
            ready={camera.ready}
            error={camera.error}
            onRetry={camera.retry}
          />
          <InfoCallout>{t('faceLogin.enroll.hint')}</InfoCallout>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <Checkbox
              checked={consent}
              onCheckedChange={setConsent}
              className="mt-0.5"
            />
            <span>{t('faceLogin.enroll.consent')}</span>
          </label>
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
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={blocked}
            onClick={() => fileRef.current?.click()}
          >
            <Upload className="size-4" />
            {t('faceLogin.enroll.upload')}
          </Button>
          <Button
            type="button"
            disabled={blocked || !camera.ready}
            onClick={() => void camera.capture().then(onSubmit)}
          >
            <Camera className="size-4" />
            {t(isPending ? 'faceLogin.enroll.saving' : 'faceLogin.enroll.capture')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
