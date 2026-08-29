import { useEffect, useMemo, useRef, useState } from 'react';
import { useWavesurfer } from '@wavesurfer/react';
import Hover from 'wavesurfer.js/dist/plugins/hover.esm.js';
import Timeline from 'wavesurfer.js/dist/plugins/timeline.esm.js';
import {
  Download,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useRecordingBlob } from './useRecordingBlob';

/** Suhbatni tez tinglash uchun — 2x dan tezi nutqda tushunarsiz bo'ladi. */
const SPEEDS = [1, 1.25, 1.5, 2] as const;

/** Qo'ng'iroqda 10 soniya — taxminan bir jumla. */
const SKIP_SECONDS = 10;

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  const m = Math.floor(safe / 60);
  const s = Math.floor(safe % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Canvas CSS o'zgaruvchini tushunmaydi — joriy mavzudagi qiymatni o'qiymiz. */
function themeColor(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return value || fallback;
}

export function RecordingPlayer({
  callId,
  fileName,
}: {
  callId: string;
  fileName?: string;
}) {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [speed, setSpeed] = useState<number>(1);
  const [duration, setDuration] = useState(0);
  const [ready, setReady] = useState(false);

  // Blob qilib yuklamasak, to'lqinga bosib istalgan soniyaga o'tib bo'lmaydi.
  const { objectUrl, progress, error } = useRecordingBlob(callId);

  const colors = useMemo(
    () => ({
      wave: themeColor('--color-muted-foreground', '#4a6569'),
      progress: themeColor('--color-primary', '#14d34b'),
      border: themeColor('--color-muted-foreground', '#4a6569'),
    }),
    [],
  );

  const plugins = useMemo(
    () => [
      // Kursor ostida vaqt ko'rsatkichi — «qaysi soniyaga bosyapman» aniq bo'ladi.
      Hover.create({
        lineColor: colors.progress,
        lineWidth: 1,
        labelBackground: '#002a30',
        labelColor: '#ffffff',
        labelSize: '11px',
        formatTimeCallback: formatTime,
      }),
      Timeline.create({
        height: 14,
        primaryLabelInterval: 10,
        style: { fontSize: '10px', color: colors.border },
      }),
    ],
    [colors],
  );

  const { wavesurfer, isPlaying, currentTime } = useWavesurfer({
    container: containerRef,
    url: objectUrl ?? undefined,
    height: 64,
    waveColor: colors.wave,
    progressColor: colors.progress,
    cursorColor: colors.progress,
    cursorWidth: 2,
    barWidth: 2,
    barGap: 2,
    barRadius: 3,
    normalize: true,
    plugins,
  });

  useEffect(() => {
    if (!wavesurfer) return;
    const onReady = () => {
      setReady(true);
      setDuration(wavesurfer.getDuration());
    };
    wavesurfer.on('ready', onReady);
    return () => {
      wavesurfer.un('ready', onReady);
    };
  }, [wavesurfer]);

  // `preservePitch` — tezlashtirilganda ovoz ingichkalashmasligi uchun.
  // Nutqni tinglashda bu shart, aks holda gap tushunarsiz bo'ladi.
  useEffect(() => {
    wavesurfer?.setPlaybackRate(speed, true);
  }, [wavesurfer, speed]);

  // Klaviatura: probel — ijro/pauza, o'q tugmalari — sakrash.
  useEffect(() => {
    if (!wavesurfer || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void wavesurfer.playPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        wavesurfer.skip(-SKIP_SECONDS);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        wavesurfer.skip(SKIP_SECONDS);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [wavesurfer, ready]);

  if (error) {
    return (
      <p className="py-8 text-center text-sm text-destructive">
        {t('telephonyCalls.recording.loadFailed')}
      </p>
    );
  }

  const loading = !objectUrl || !ready;

  return (
    <div className="space-y-4">
      <div className="relative rounded-lg border bg-muted/30 px-3 pt-2 pb-1">
        <div ref={containerRef} className="cursor-pointer" />

        {loading ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg bg-card/80 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>
              {objectUrl
                ? t('telephonyCalls.recording.preparing')
                : t('telephonyCalls.recording.downloading', { n: progress })}
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="icon"
          disabled={loading}
          onClick={() => void wavesurfer?.playPause()}
          aria-label={
            isPlaying
              ? t('telephonyCalls.recording.pause')
              : t('telephonyCalls.recording.play')
          }
        >
          {isPlaying ? (
            <Pause className="size-4" />
          ) : (
            <Play className="size-4" />
          )}
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={loading}
          onClick={() => wavesurfer?.skip(-SKIP_SECONDS)}
          aria-label={t('telephonyCalls.recording.back', { n: SKIP_SECONDS })}
        >
          <RotateCcw className="size-4" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={loading}
          onClick={() => wavesurfer?.skip(SKIP_SECONDS)}
          aria-label={t('telephonyCalls.recording.forward', { n: SKIP_SECONDS })}
        >
          <RotateCw className="size-4" />
        </Button>

        <span className="ml-1 font-mono text-sm tabular-nums text-muted-foreground">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>

        <div className="ml-auto flex items-center gap-1">
          <span className="mr-1 text-xs text-muted-foreground">
            {t('telephonyCalls.recording.speed')}
          </span>
          {SPEEDS.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={speed === value ? 'default' : 'outline'}
              className="px-2 font-mono text-xs"
              onClick={() => setSpeed(value)}
            >
              {value}×
            </Button>
          ))}

          <Button asChild variant="outline" size="icon" className="ml-1">
            <a
              href={objectUrl ?? undefined}
              download={fileName ?? 'call.mp3'}
              aria-label={t('telephonyCalls.recording.download')}
            >
              <Download className="size-4" />
            </a>
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        {t('telephonyCalls.recording.hint')}
      </p>
    </div>
  );
}
