import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, LogIn, LogOut, ScanFace, Search, TabletSmartphone, X } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FaceCameraView } from '@/components/face-auth/FaceCameraView';
import { useFaceCamera } from '@/components/face-auth/useFaceCamera';
import {
  isKioskUnauthorized,
  kioskApi,
  kioskErrorMessage,
  kioskToken,
} from '@/modules/attendance/api/kiosk.api';
import {
  durationText,
  formatMinuteOfDay,
  formatTimeOf,
  minuteOfDayOf,
  type AttendanceDirection,
  type KioskConfirmResult,
  type KioskIdentifyResult,
} from '@/modules/attendance';

type Matched = Extract<KioskIdentifyResult, { status: 'matched' }>;

type View =
  | { name: 'idle'; message?: string }
  | { name: 'busy' }
  | { name: 'confirm'; match: Matched }
  | { name: 'pick' }
  | { name: 'done'; result: KioskConfirmResult };

/** Tasdiqlash ekrani va natija shuncha vaqtdan keyin o'zi yopiladi. */
const CONFIRM_TIMEOUT_MS = 20_000;
const DONE_TIMEOUT_MS = 4_000;

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return formatMinuteOfDay(minuteOfDayOf(now.toISOString()));
}

/**
 * Korxonadagi davomat qurilmasi — sex eshigi oldidagi planshetda doim ochiq
 * turadigan sahifa. Xodim hisobiga kirmaydi: kameraga qaraydi, tizim uni
 * taniydi va «ishga keldingizmi?» deb so'raydi. Tanimasa — ismini o'zi
 * tanlaydi va yuz o'sha odam bilan solishtiriladi.
 *
 * Sahifa doim qorong'i (`dark`): yuz yorug'roq ko'rinadi va ekran kun
 * bo'yi yonib turganda ko'zni charchatmaydi.
 */
export function KioskPage() {
  const { t } = useTranslation();
  const [hasToken, setHasToken] = useState(() => Boolean(kioskToken.get()));
  // Ulash kodi: QR'dan (`?code=`) kelsa — darrov kiritilgan holda.
  const [pairCode, setPairCode] = useState(
    () => new URLSearchParams(window.location.search).get('code')?.toUpperCase() ?? '',
  );
  const [pairing, setPairing] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const pairWith = async (code: string) => {
    setPairing(true);
    setPairError(null);
    try {
      const { token } = await kioskApi.pair(code);
      kioskToken.set(token);
      // Kod manzilda qolmasin.
      window.history.replaceState(null, '', '/kiosk');
      setHasToken(true);
    } catch (err) {
      setPairError(kioskErrorMessage(err) ?? t('attendance.kiosk.failed'));
    } finally {
      setPairing(false);
    }
  };
  const info = useQuery({
    queryKey: ['attendance', 'kiosk', 'info'],
    queryFn: kioskApi.info,
    enabled: hasToken,
    retry: false,
    refetchInterval: 5 * 60_000,
  });
  // Rahbar qurilmani o'chirgan — kalit endi yaroqsiz.
  const revoked = Boolean(info.error) && isKioskUnauthorized(info.error);
  const connected = hasToken && !revoked;
  const active = connected && info.data?.enabled === true && info.data.engineReady;
  const camera = useFaceCamera(active);
  const clock = useClock();
  const [view, setView] = useState<View>({ name: 'idle' });
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const staff = useQuery({
    queryKey: ['attendance', 'kiosk', 'staff'],
    queryFn: kioskApi.staff,
    enabled: active && view.name === 'pick',
  });
  const timer = useRef<number | null>(null);

  const reset = useCallback((message?: string) => {
    setPickFor(null);
    setSearch('');
    setView({ name: 'idle', message });
  }, []);

  useEffect(() => {
    if (revoked) kioskToken.clear();
  }, [revoked]);

  // Tasdiqlash va natija ekranida qolib ketilmasin: keyingi odam kutyapti.
  useEffect(() => {
    if (timer.current) window.clearTimeout(timer.current);
    if (view.name === 'confirm' || view.name === 'pick') {
      timer.current = window.setTimeout(() => reset(), CONFIRM_TIMEOUT_MS);
    } else if (view.name === 'done') {
      timer.current = window.setTimeout(() => reset(), DONE_TIMEOUT_MS);
    }
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, [view, reset]);

  const handle = (error: unknown) => {
    if (isKioskUnauthorized(error)) {
      kioskToken.clear();
      setHasToken(false);
      return;
    }
    reset(kioskErrorMessage(error) ?? t('attendance.kiosk.failed'));
  };

  const onResult = (result: KioskIdentifyResult) => {
    if (result.status === 'matched') setView({ name: 'confirm', match: result });
    else if (result.status === 'retry') reset(result.message);
    else setView({ name: 'pick' });
  };

  const scan = async () => {
    setView({ name: 'busy' });
    try {
      onResult(await kioskApi.identify(await camera.capture()));
    } catch (err) {
      handle(err);
    }
  };

  const verify = async (userId: string) => {
    setPickFor(userId);
    try {
      const result = await kioskApi.verify(userId, await camera.capture());
      if (result.status === 'matched') setView({ name: 'confirm', match: result });
      else reset(result.status === 'retry' ? result.message : t('attendance.kiosk.failed'));
    } catch (err) {
      handle(err);
    }
  };

  const confirm = async (match: Matched, direction: AttendanceDirection) => {
    setView({ name: 'busy' });
    try {
      setView({ name: 'done', result: await kioskApi.confirm(match.ticket, direction) });
    } catch (err) {
      handle(err);
    }
  };

  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (staff.data ?? []).filter((u) => !q || u.fullName.toLowerCase().includes(q));
  }, [staff.data, search]);

  const idleMessage = view.name === 'idle' ? view.message : undefined;
  const cameraVisible = view.name === 'idle' || view.name === 'busy';
  // Kamera elementi BITTA va doim sahnada: ko'rinish almashganda qayta
  // yaratilsa oqim yangi elementga ulanmaydi va doira qorayib qoladi.
  // Yashirilganda ham kadr olinadi (ism tanlanganda).
  const cameraNode = active ? (
    <div
      className={cn(
        !cameraVisible && 'pointer-events-none absolute size-px overflow-hidden opacity-0',
      )}
      aria-hidden={!cameraVisible}
    >
      <FaceCameraView
        size="screen"
        videoRef={camera.videoRef}
        ready={camera.ready}
        error={camera.error}
        onRetry={camera.retry}
        tone={idleMessage ? 'error' : view.name === 'busy' ? 'active' : 'idle'}
        progress={view.name === 'busy' || idleMessage ? 1 : 0}
        busy={view.name === 'busy'}
      />
    </div>
  ) : null;

  const shell = (children: React.ReactNode) => (
    <div className="dark flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-4 px-6 py-4">
        <div className="min-w-0">
          <p className="truncate text-base font-semibold">
            {info.data?.companyName ?? t('attendance.kiosk.title')}
          </p>
          {info.data?.kioskName && (
            <p className="truncate text-xs text-foreground/50">{info.data.kioskName}</p>
          )}
        </div>
        <p className="text-3xl font-bold tracking-tight tabular-nums">{clock}</p>
      </header>
      <main className="relative flex flex-1 flex-col items-center justify-center gap-6 px-6 pb-10 text-center">
        {cameraNode}
        {children}
      </main>
    </div>
  );

  if (!connected) {
    return shell(
      <form
        className="flex w-full max-w-md flex-col items-center gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          void pairWith(pairCode);
        }}
      >
        <span className="flex size-20 items-center justify-center rounded-full bg-white/5 text-foreground/60">
          <TabletSmartphone className="size-10" />
        </span>
        <div className="space-y-2">
          <p className="text-2xl font-semibold">{t('attendance.kiosk.notConnected')}</p>
          <p className="text-sm text-foreground/60">{t('attendance.kiosk.enterCodeHint')}</p>
        </div>
        <Input
          autoFocus
          value={pairCode}
          onChange={(e) => setPairCode(e.target.value.toUpperCase())}
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={12}
          className="h-16 text-center font-mono text-3xl tracking-widest placeholder:text-2xl md:text-3xl"
        />
        {pairError && <p className="text-sm font-medium text-destructive">{pairError}</p>}
        <Button
          type="submit"
          size="lg"
          className="h-14 w-full rounded-2xl text-lg font-semibold"
          disabled={pairing || pairCode.replace(/[^A-Z0-9]/gi, '').length < 8}
        >
          {t('attendance.kiosk.connectWithCode')}
        </Button>
      </form>,
    );
  }

  if (info.isLoading) return shell(<p className="text-foreground/60">…</p>);

  if (!active) {
    return shell(
      <div className="max-w-md space-y-2">
        <p className="text-2xl font-semibold">{t('attendance.kiosk.off')}</p>
        <p className="text-sm text-foreground/60">{t('attendance.kiosk.offHint')}</p>
      </div>,
    );
  }

  if (view.name === 'done') {
    const { result } = view;
    const time = formatTimeOf(
      result.direction === 'in' && !result.resumed
        ? result.record.checkInAt
        : (result.record.checkOutAt ?? result.record.checkInAt),
    );
    return shell(
      <>
        <span className="flex size-28 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
          <Check className="size-14" strokeWidth={2.5} />
        </span>
        <div className="space-y-2">
          <p className="text-3xl font-bold tracking-tight">{result.fullName}</p>
          <p className="text-xl text-foreground/80">
            {result.resumed
              ? t('attendance.check.resumed')
              : t(
                  result.direction === 'in'
                    ? 'attendance.check.doneIn'
                    : 'attendance.check.doneOut',
                  { time },
                )}
          </p>
          {result.direction === 'in' && !result.resumed && result.record.lateMinutes > 0 && (
            <p className="text-base text-amber-400">
              {t('attendance.check.late', {
                duration: t(
                  durationText(result.record.lateMinutes).key,
                  durationText(result.record.lateMinutes).params,
                ),
              })}
            </p>
          )}
          {result.direction === 'out' && result.record.earlyLeaveMinutes > 0 && (
            <p className="text-base text-amber-400">
              {t('attendance.check.early', {
                duration: t(
                  durationText(result.record.earlyLeaveMinutes).key,
                  durationText(result.record.earlyLeaveMinutes).params,
                ),
              })}
            </p>
          )}
        </div>
      </>,
    );
  }

  if (view.name === 'confirm') {
    const { match } = view;
    const other: AttendanceDirection = match.next === 'in' ? 'out' : 'in';
    return shell(
      <>
        <div className="space-y-2">
          <p className="text-4xl font-bold tracking-tight">{match.user.fullName}</p>
          <p className="text-lg text-foreground/60">
            {t(match.next === 'in' ? 'attendance.kiosk.askIn' : 'attendance.kiosk.askOut')}
          </p>
        </div>
        <div className="flex w-full max-w-md flex-col gap-3">
          <Button
            type="button"
            size="lg"
            className="h-16 rounded-2xl text-xl font-semibold"
            onClick={() => void confirm(match, match.next)}
          >
            {match.next === 'in' ? <LogIn className="size-6" /> : <LogOut className="size-6" />}
            {t(match.next === 'in' ? 'attendance.my.checkIn' : 'attendance.my.checkOut')}
          </Button>
          <Button
            type="button"
            size="lg"
            variant="outline"
            className="h-12 rounded-2xl"
            onClick={() => void confirm(match, other)}
          >
            {t(other === 'in' ? 'attendance.my.checkIn' : 'attendance.my.checkOut')}
          </Button>
          <Button type="button" variant="ghost" className="h-12" onClick={() => reset()}>
            <X className="size-4" />
            {t('attendance.kiosk.notMe')}
          </Button>
        </div>
      </>,
    );
  }

  if (view.name === 'pick') {
    return shell(
      <div className="flex w-full max-w-lg flex-col gap-4">
        <div className="space-y-1">
          <p className="text-2xl font-semibold">{t('attendance.kiosk.pickTitle')}</p>
          <p className="text-sm text-foreground/60">{t('attendance.kiosk.pickHint')}</p>
        </div>
        <div className="relative">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-foreground/40" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('attendance.kiosk.search')}
            className="h-12 pl-9 text-base"
          />
        </div>
        <ul className="max-h-[50vh] space-y-1.5 overflow-y-auto text-left">
          {people.map((u) => (
            <li key={u.userId}>
              <button
                type="button"
                disabled={pickFor !== null}
                onClick={() => void verify(u.userId)}
                className={cn(
                  'flex h-14 w-full items-center rounded-xl bg-white/5 px-4 text-lg font-medium transition hover:bg-white/10',
                  pickFor === u.userId && 'bg-primary/20',
                )}
              >
                {u.fullName}
              </button>
            </li>
          ))}
        </ul>
        <Button type="button" variant="ghost" className="h-12" onClick={() => reset()}>
          {t('attendance.kiosk.cancel')}
        </Button>
      </div>,
    );
  }

  return shell(
    <>
      <div className="min-h-14 space-y-1" aria-live="polite">
        {idleMessage ? (
          <p className="text-xl font-semibold text-destructive">{idleMessage}</p>
        ) : (
          <>
            <p className="text-2xl font-semibold">{t('attendance.kiosk.lookTitle')}</p>
            <p className="text-sm text-foreground/60">{t('attendance.kiosk.lookHint')}</p>
            <p className="text-xs text-foreground/45">{t('attendance.check.note')}</p>
          </>
        )}
      </div>
      <div className="flex w-full max-w-md flex-col gap-3">
        <Button
          type="button"
          size="lg"
          className="h-16 rounded-2xl text-xl font-semibold"
          disabled={!camera.ready || view.name === 'busy'}
          onClick={() => void scan()}
        >
          <ScanFace className="size-6" />
          {t('attendance.kiosk.scan')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-12 text-foreground/60"
          disabled={!camera.ready || view.name === 'busy'}
          onClick={() => setView({ name: 'pick' })}
        >
          {t('attendance.kiosk.pickInstead')}
        </Button>
      </div>
    </>,
  );
}
