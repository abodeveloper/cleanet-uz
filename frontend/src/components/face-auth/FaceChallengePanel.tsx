import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Loader2, ScanFace } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useFaceLogin } from '@/modules/auth';
import {
  FACE_ACTION_KEY,
  faceAttemptsLeft,
  isChallengeUsable,
  type FaceChallenge,
} from '@/modules/face-auth';
import { FaceCameraView } from './FaceCameraView';
import { useFaceCamera } from './useFaceCamera';

/** Kadr olishdan oldingi sanoq (soniya): to'g'ri qarash va burilish. */
const FRONT_COUNTDOWN = 2;
const TURN_COUNTDOWN = 3;

type Phase = 'idle' | 'front' | 'turn' | 'sending';

/**
 * Kirishning 2-qadami: to'g'ri qaragan kadr, so'ng buyruq bo'yicha burilgan
 * kadr. Hukm SERVERDA — bu yerda yuz aniqlanmaydi, shuning uchun kadr sanoq
 * bilan olinadi (burilgan holda tugma bosish noqulay).
 */
export function FaceChallengePanel({
  challenge,
  onBack,
}: {
  challenge: FaceChallenge;
  /** Parol qadamiga qaytish; `message` — sababi (muddat/urinish tugadi). */
  onBack: (message?: string) => void;
}) {
  const { t } = useTranslation();
  const camera = useFaceCamera(true);
  const faceLogin = useFaceLogin();
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const frontRef = useRef<Blob | null>(null);

  const fail = (message: string) => {
    const nextFailed = failed + 1;
    // Server urinishni o'zi sanaydi; tugagan sinov bilan qayta suratga
    // tushirish behuda — parol qadamiga qaytaramiz.
    if (!isChallengeUsable(challenge, nextFailed)) {
      onBack(message);
      return;
    }
    setFailed(nextFailed);
    setError(message);
    setPhase('idle');
  };

  const start = () => {
    if (!isChallengeUsable(challenge, failed)) {
      onBack(t('faceLogin.challenge.expired'));
      return;
    }
    setError(null);
    frontRef.current = null;
    setCount(FRONT_COUNTDOWN);
    setPhase('front');
  };

  useEffect(() => {
    if (phase !== 'front' && phase !== 'turn') return;
    if (count > 0) {
      const id = window.setTimeout(() => setCount((n) => n - 1), 1000);
      return () => window.clearTimeout(id);
    }

    let cancelled = false;
    void camera
      .capture()
      .then((blob) => {
        if (cancelled) return;
        if (phase === 'front') {
          frontRef.current = blob;
          setCount(TURN_COUNTDOWN);
          setPhase('turn');
          return;
        }
        const form = new FormData();
        form.append('challengeId', challenge.id);
        form.append('front', frontRef.current as Blob, 'front.jpg');
        form.append('action', blob, 'action.jpg');
        setPhase('sending');
        faceLogin.mutate(form, {
          onError: (err) =>
            fail(getErrorMessage(err) ?? t('faceLogin.challenge.failed')),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setError(t('faceLogin.camera.unavailable'));
          setPhase('idle');
        }
      });
    return () => {
      cancelled = true;
    };
    // Faqat sanoq va bosqich o'zgarganda — `fail`/`camera` har renderda yangi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, count]);

  // Ko'zgulangan ko'rinishda odamning O'Z chapi ekranning ham chap tomoni.
  const TurnIcon = challenge.action === 'turn_left' ? ArrowLeft : ArrowRight;
  const instruction =
    phase === 'turn'
      ? t(FACE_ACTION_KEY[challenge.action])
      : phase === 'sending'
        ? t('faceLogin.challenge.checking')
        : t('faceLogin.challenge.lookStraight');

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            {error}{' '}
            {t('faceLogin.challenge.attemptsLeft', {
              count: faceAttemptsLeft(failed),
            })}
          </AlertDescription>
        </Alert>
      )}

      <FaceCameraView
        videoRef={camera.videoRef}
        ready={camera.ready}
        error={camera.error}
        onRetry={camera.retry}
        overlay={
          phase === 'idle' ? null : (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
              {phase === 'sending' ? (
                <Loader2 className="size-10 animate-spin text-white" />
              ) : (
                <span className="flex items-center gap-3 text-5xl font-semibold text-white tabular-nums drop-shadow">
                  {phase === 'turn' && <TurnIcon className="size-12" />}
                  {count > 0 ? count : null}
                </span>
              )}
            </div>
          )
        }
      />

      <p
        className="min-h-10 text-center text-sm font-medium text-card-foreground"
        aria-live="polite"
      >
        {instruction}
      </p>

      <Button
        type="button"
        size="lg"
        className="h-11 w-full text-[15px] font-semibold"
        disabled={!camera.ready || phase !== 'idle'}
        onClick={start}
      >
        <ScanFace className="size-4" />
        {t(failed > 0 ? 'faceLogin.challenge.retry' : 'faceLogin.challenge.start')}
      </Button>

      <button
        type="button"
        className="mx-auto block text-sm font-medium text-muted-foreground hover:text-foreground"
        disabled={phase === 'sending'}
        onClick={() => onBack()}
      >
        {t('faceLogin.challenge.back')}
      </button>
    </div>
  );
}
