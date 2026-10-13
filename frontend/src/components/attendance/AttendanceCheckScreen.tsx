import { useEffect, useRef, useState } from 'react';
import { Check, MapPin, MapPinOff, ScanFace } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  FACE_ACTION_KEY,
  isChallengeUsable,
} from '@/modules/face-auth';
import {
  distanceText,
  durationText,
  workshopPosition,
  formatTimeOf,
  reviewReasonKey,
  useAttendanceChallenge,
  useAttendanceCheck,
  type AttendanceChallenge,
  type AttendanceDirection,
  type AttendanceMarkResult,
} from '@/modules/attendance';
import { FaceCameraView } from '@/components/face-auth/FaceCameraView';
import { FaceScanScreen } from '@/components/face-auth/FaceScanScreen';
import { useFaceCamera } from '@/components/face-auth/useFaceCamera';
import { useGeoFix } from './useGeoFix';

/** Kadr olishdan oldingi sanoq (soniya) — kirish sinovi bilan bir xil. */
const FRONT_COUNTDOWN = 2;
const TURN_COUNTDOWN = 3;

type Phase = 'idle' | 'front' | 'turn' | 'sending';

/**
 * Telefonda «Ishga keldim» / «Ishdan ketdim»: to'g'ri qaragan kadr, buyruq
 * bo'yicha burilgan kadr va joy. Hukm SERVERDA — yuz o'tmasa yozuv yo'q,
 * yuz o'tib joy shubhali bo'lsa yozuv bor-u rahbar ko'rib chiqadi.
 */
export function AttendanceCheckScreen({
  direction,
  locationChecked,
  locationRequired = false,
  workshop = null,
  onClose,
}: {
  direction: AttendanceDirection;
  /** Joy sex doirasi bilan solishtiriladimi — izoh shunga qarab chiqadi. */
  locationChecked: boolean;
  /** Joy mos kelmasa belgilash rad etiladi — joysiz boshlab bo'lmaydi. */
  locationRequired?: boolean;
  /** Sex nuqtasi — belgi «sexdan qancha uzoqda» ni ko'rsatadi. */
  workshop?: { lat: number; lng: number; radius: number } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const camera = useFaceCamera(true);
  const geo = useGeoFix(true);
  const openChallenge = useAttendanceChallenge();
  const check = useAttendanceCheck();

  const [challenge, setChallenge] = useState<AttendanceChallenge | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AttendanceMarkResult | null>(null);
  const frontRef = useRef<Blob | null>(null);

  const fail = (message: string) => {
    const nextFailed = failed + 1;
    // Sinov tugagan bo'lsa keyingi urinishda yangisi so'raladi.
    if (challenge && !isChallengeUsable(challenge, nextFailed)) {
      setChallenge(null);
      setFailed(0);
    } else {
      setFailed(nextFailed);
    }
    setError(message);
    setPhase('idle');
  };

  const start = async () => {
    setError(null);
    frontRef.current = null;
    let current = challenge;
    if (!current || !isChallengeUsable(current, failed)) {
      try {
        // Joy shu yerda yuboriladi: mos kelmasa server darrov sababini aytadi
        // va odam yuz qadamlarini bekorga o'tmaydi.
        current = await openChallenge.mutateAsync(geo.current());
        setChallenge(current);
        setFailed(0);
      } catch (err) {
        setError(getErrorMessage(err) ?? t('attendance.check.failed'));
        return;
      }
    }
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
        if (cancelled || !challenge) return;
        if (phase === 'front') {
          frontRef.current = blob;
          setCount(TURN_COUNTDOWN);
          setPhase('turn');
          return;
        }
        const form = new FormData();
        form.append('challengeId', challenge.id);
        form.append('direction', direction);
        form.append('front', frontRef.current as Blob, 'front.jpg');
        form.append('action', blob, 'action.jpg');
        const fix = geo.current();
        if (fix) {
          form.append('lat', String(fix.lat));
          form.append('lng', String(fix.lng));
          form.append('accuracy', String(Math.round(fix.accuracy)));
        }
        setPhase('sending');
        check.mutate(form, {
          onSuccess: (data) => {
            setResult(data);
            setPhase('idle');
          },
          onError: (err) =>
            fail(getErrorMessage(err) ?? t('attendance.check.failed')),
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

  const lateText = (minutes: number) => {
    const d = durationText(minutes);
    return t(d.key, d.params);
  };
  const title = t(
    direction === 'in' ? 'attendance.check.titleIn' : 'attendance.check.titleOut',
  );

  if (result) {
    const time = formatTimeOf(
      result.direction === 'in' && !result.resumed
        ? result.record.checkInAt
        : (result.record.checkOutAt ?? result.record.checkInAt),
    );
    const headline = result.resumed
      ? t('attendance.check.resumed')
      : t(
          result.direction === 'in'
            ? 'attendance.check.doneIn'
            : 'attendance.check.doneOut',
          { time },
        );
    return (
      <FaceScanScreen
        title={title}
        backLabel={t('attendance.check.close')}
        onBack={onClose}
        camera={
          <span
            className={cn(
              'flex size-28 items-center justify-center rounded-full',
              result.underReview
                ? 'bg-amber-500/15 text-amber-400'
                : 'bg-emerald-500/15 text-emerald-400',
            )}
          >
            <Check className="size-14" strokeWidth={2.5} />
          </span>
        }
        footer={
          <Button
            type="button"
            size="lg"
            className="h-12 w-full rounded-full text-base font-semibold"
            onClick={onClose}
          >
            {t('attendance.check.close')}
          </Button>
        }
      >
        <div className="space-y-2" aria-live="polite">
          <p className="text-xl font-semibold tracking-tight sm:text-2xl">
            {headline}
          </p>
          {result.direction === 'in' && !result.resumed && result.record.lateMinutes > 0 && (
            <p className="text-sm text-amber-400">
              {t('attendance.check.late', { duration: lateText(result.record.lateMinutes) })}
            </p>
          )}
          {result.direction === 'out' && result.record.earlyLeaveMinutes > 0 && (
            <p className="text-sm text-amber-400">
              {t('attendance.check.early', {
                duration: lateText(result.record.earlyLeaveMinutes),
              })}
            </p>
          )}
          {result.underReview && (
            <p className="text-sm text-foreground/70">
              {t('attendance.check.underReview')}{' '}
              {result.reviewReasons
                .map((r) => t(reviewReasonKey(`${result.direction}:${r}`)))
                .join(', ')}
            </p>
          )}
        </div>
      </FaceScanScreen>
    );
  }

  const turnText = challenge ? t(FACE_ACTION_KEY[challenge.action]) : '';
  const progress =
    phase === 'front'
      ? ((FRONT_COUNTDOWN - count) / FRONT_COUNTDOWN) * 0.5
      : phase === 'turn'
        ? 0.5 + ((TURN_COUNTDOWN - count) / TURN_COUNTDOWN) * 0.5
        : phase === 'sending'
          ? 1
          : 0;
  const [headline, hint] =
    phase === 'front'
      ? [t('faceLogin.challenge.step1'), t('faceLogin.challenge.holdStill')]
      : phase === 'turn'
        ? [turnText, t('faceLogin.challenge.turnHint')]
        : phase === 'sending'
          ? [t('faceLogin.challenge.checking'), '']
          : [t('faceLogin.challenge.frameTitle'), t('faceLogin.challenge.frameHint')];
  const idleError = phase === 'idle' ? error : null;
  const busy = phase !== 'idle' || openChallenge.isPending;

  const geoMissing = geo.status === 'denied' || geo.status === 'unavailable';
  // Qat'iy rejimda joysiz boshlab bo'lmaydi (server baribir rad etadi) —
  // odam sababini yuz qadamlaridan OLDIN bilsin. Noaniq nuqtada tugma ochiq:
  // server aniq xabar beradi («±850 m»), GPS esa shu orada aniqlashishi mumkin.
  // Sexga nisbatan holat (aniq nuqta bo'lsa): belgi shuni aytadi.
  const position =
    workshop && geo.fix && !geo.coarse ? workshopPosition(workshop, geo.fix) : null;
  const outside = position !== null && !position.inside;
  const distanceLabel = position ? distanceText(position.distance) : null;
  const geoBlocked =
    locationRequired && (geoMissing || geo.status === 'pending' || outside);
  const geoHint = !locationChecked
    ? null
    : locationRequired
      ? geo.status === 'denied'
        ? t('attendance.check.geoRequiredDenied')
        : geo.status === 'unavailable'
          ? t('attendance.check.geoRequiredUnavailable')
          : geo.status === 'pending'
            ? t('attendance.check.geoRequiredPending')
            : geo.coarse
              ? t('attendance.check.geoCoarseHint')
              : outside
                ? t('attendance.check.geoOutsideHint')
                : null
      : geoMissing
        ? t('attendance.check.geoMissingHint')
        : null;

  // Joy tufayli boshlab bo'lmaydi va bu kutish bilan o'tmaydi (ruxsat yo'q,
  // sexdan uzoqda) — sabab asosiy matn bo'lib chiqadi.
  const geoStop = locationRequired && (geoMissing || outside) && geoHint !== null;

  const geoChip = (
    <span
      className={cn(
        'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
        outside
          ? 'bg-red-500/15 text-red-400'
          : geo.status === 'ok' && !geo.coarse
          ? 'bg-emerald-500/15 text-emerald-400'
          : geo.status === 'pending'
            ? 'bg-white/10 text-foreground/60'
            : 'bg-amber-500/15 text-amber-400',
      )}
    >
      {(geo.status === 'ok' && !geo.coarse && !outside) || geo.status === 'pending' ? (
        <MapPin className="size-3.5" />
      ) : (
        <MapPinOff className="size-3.5" />
      )}
      {geo.status !== 'ok' || !geo.fix
        ? t(`attendance.check.geo.${geo.status}`)
        : geo.coarse
          ? t('attendance.check.geo.coarse', { meters: Math.round(geo.fix.accuracy) })
          : position && distanceLabel
            ? position.inside
              ? t('attendance.check.geo.inside')
              : t('attendance.check.geo.outside', {
                  distance: t(distanceLabel.key, distanceLabel.params),
                })
            : t('attendance.check.geo.ok')}
    </span>
  );

  return (
    <FaceScanScreen
      title={title}
      backLabel={t('attendance.check.back')}
      backDisabled={phase === 'sending'}
      onBack={onClose}
      headerEnd={geoChip}
      camera={
        <FaceCameraView
          size="screen"
          videoRef={camera.videoRef}
          ready={camera.ready}
          error={camera.error}
          onRetry={camera.retry}
          progress={idleError ? 1 : progress}
          tone={idleError ? 'error' : phase === 'idle' ? 'idle' : 'active'}
          count={phase === 'front' || phase === 'turn' ? count : undefined}
          turn={
            phase === 'turn' && challenge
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
          disabled={!camera.ready || busy || geoBlocked}
          onClick={() => void start()}
        >
          <ScanFace className="size-5" />
          {t(error ? 'faceLogin.challenge.retry' : 'faceLogin.challenge.start')}
        </Button>
      }
    >
      {!camera.error && (
        <div className="space-y-1.5" aria-live="polite">
          {idleError ? (
            <p className="text-lg font-semibold text-destructive sm:text-xl">
              {idleError}
            </p>
          ) : phase === 'idle' && geoStop ? (
            // Boshlab bo'lmaydi — «Boshlash ni bosing» o'rniga SABABI turadi.
            <p className="text-lg font-semibold text-destructive sm:text-xl">
              {geoHint}
            </p>
          ) : (
            <>
              <p className="text-xl font-semibold tracking-tight sm:text-2xl">
                {headline}
              </p>
              {hint && <p className="text-sm text-foreground/60">{hint}</p>}
            </>
          )}
          {phase === 'idle' && geoHint && !geoStop && !idleError && (
            <p className={cn('text-sm', locationRequired ? 'text-destructive' : 'text-xs text-amber-400')}>
              {geoHint}
            </p>
          )}
        </div>
      )}
    </FaceScanScreen>
  );
}
