import { useEffect, useRef, useState } from 'react';
import { Check, ScanFace } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useFaceLogin } from '@/modules/auth';
import {
  FACE_ACTION_KEY,
  FACE_CHALLENGE_MAX_ATTEMPTS,
  faceAttemptsLeft,
  isChallengeUsable,
  type FaceChallenge,
} from '@/modules/face-auth';
import { FaceCameraView } from './FaceCameraView';
import { FaceScanScreen } from './FaceScanScreen';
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

  const turnText = t(FACE_ACTION_KEY[challenge.action]);
  // Halqa ikki kadrni bitta yo'l qilib ko'rsatadi: yarmi — to'g'ri qarash.
  const progress =
    phase === 'front'
      ? ((FRONT_COUNTDOWN - count) / FRONT_COUNTDOWN) * 0.5
      : phase === 'turn'
        ? 0.5 + ((TURN_COUNTDOWN - count) / TURN_COUNTDOWN) * 0.5
        : phase === 'sending' || faceLogin.isSuccess
          ? 1
          : 0;

  const [title, hint] =
    phase === 'front'
      ? [t('faceLogin.challenge.step1'), t('faceLogin.challenge.holdStill')]
      : phase === 'turn'
        ? [turnText, t('faceLogin.challenge.turnHint')]
        : phase === 'sending'
          ? [t('faceLogin.challenge.checking'), '']
          : [t('faceLogin.challenge.frameTitle'), t('faceLogin.challenge.frameHint')];

  const steps = [
    {
      label: t('faceLogin.challenge.step1'),
      done: phase === 'turn' || phase === 'sending',
      active: phase === 'front',
    },
    { label: turnText, done: phase === 'sending', active: phase === 'turn' },
  ];
  const idleError = phase === 'idle' ? error : null;

  const attempts = (
    <span
      className="flex items-center gap-1.5"
      title={t('faceLogin.challenge.attemptsLeft', {
        count: faceAttemptsLeft(failed),
      })}
    >
      {Array.from({ length: FACE_CHALLENGE_MAX_ATTEMPTS }, (_, i) => (
        <span
          key={i}
          className={cn(
            'size-2 rounded-full transition-colors',
            i < faceAttemptsLeft(failed) ? 'bg-primary' : 'bg-white/15',
          )}
        />
      ))}
    </span>
  );

  return (
    <FaceScanScreen
      title={t('faceLogin.challenge.title')}
      backLabel={t('faceLogin.challenge.backShort')}
      backDisabled={phase === 'sending'}
      onBack={() => onBack()}
      headerEnd={attempts}
      // Kirish kadrlari saqlanmaydi (kiritishdagi rasm esa saqlanadi —
      // shuning uchun bu izoh faqat shu yerda).
      note={t('faceLogin.challenge.secureNote')}
      top={
        <ol className="flex items-center gap-2">
          {steps.map((s, i) => (
            <li
              key={s.label}
              className={cn(
                'flex items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5 text-xs font-medium transition-colors sm:text-sm',
                s.active
                  ? 'bg-primary/15 text-foreground'
                  : s.done
                    ? 'bg-white/5 text-foreground/70'
                    : 'bg-white/5 text-foreground/45',
              )}
            >
              <span
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold sm:size-6',
                  s.done || s.active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-white/10',
                )}
              >
                {s.done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
              </span>
              {s.label}
            </li>
          ))}
        </ol>
      }
      camera={
        <FaceCameraView
          size="screen"
          videoRef={camera.videoRef}
          ready={camera.ready}
          error={camera.error}
          onRetry={camera.retry}
          progress={idleError ? 1 : progress}
          tone={
            idleError
              ? 'error'
              : faceLogin.isSuccess
                ? 'success'
                : phase === 'idle'
                  ? 'idle'
                  : 'active'
          }
          count={phase === 'front' || phase === 'turn' ? count : undefined}
          // Ko'zgulangan ko'rinishda odamning O'Z chapi ekranning ham chap tomoni.
          turn={
            phase === 'turn'
              ? challenge.action === 'turn_left'
                ? 'left'
                : 'right'
              : null
          }
          busy={phase === 'sending'}
        />
      }
      footer={
        <Button
          type="button"
          size="lg"
          className="h-12 w-full rounded-full text-base font-semibold"
          disabled={!camera.ready || phase !== 'idle'}
          onClick={start}
        >
          <ScanFace className="size-5" />
          {t(
            failed > 0 ? 'faceLogin.challenge.retry' : 'faceLogin.challenge.start',
          )}
        </Button>
      }
    >
      {!camera.error && (
        <div className="space-y-1.5" aria-live="polite">
          {idleError ? (
            <>
              <p className="text-lg font-semibold text-destructive sm:text-xl">
                {idleError}
              </p>
              <p className="text-sm text-foreground/60">
                {t('faceLogin.challenge.attemptsLeft', {
                  count: faceAttemptsLeft(failed),
                })}
              </p>
            </>
          ) : (
            <>
              <p className="text-xl font-semibold tracking-tight sm:text-2xl">
                {title}
              </p>
              {hint && <p className="text-sm text-foreground/60">{hint}</p>}
            </>
          )}
        </div>
      )}
    </FaceScanScreen>
  );
}
