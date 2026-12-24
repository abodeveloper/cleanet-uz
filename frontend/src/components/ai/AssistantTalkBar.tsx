import { useEffect, useRef, useState } from 'react';
import { Maximize2, Mic, MicOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { SoundBlocked } from './TalkSoundBlocked';
import { useTalkLabel } from './use-talk-label';
import { talkLevels, useAssistantTalkStore } from '@/stores/assistant-talk-store';

const BARS = 14;
/** Oxirgi daqiqada o'tgan vaqt o'rniga qoldiq aytiladi. */
const WARN_MS = 60_000;

/**
 * Haqiqiy ovoz balandligi: odam «meni eshityaptimi?» deb shundan biladi.
 * Kadrlar React'siz chiziladi — chat har kadrda qayta hisoblanmasin.
 */
export function TalkWave({
  bars = BARS,
  className,
}: {
  bars?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const status = useAssistantTalkStore((s) => s.status);
  const speaking = useAssistantTalkStore((s) => s.phase === 'speaking');
  useEffect(() => {
    if (status !== 'on') return;
    const items = Array.from(ref.current?.children ?? []) as HTMLElement[];
    const history = new Array<number>(items.length).fill(0);
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < 60) return;
      last = now;
      const { mic, voice } = talkLevels();
      history.push(speaking ? voice : mic);
      history.shift();
      items.forEach((el, i) => {
        el.style.transform = `scaleY(${Math.max(0.16, history[i])})`;
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [status, speaking]);
  return (
    <div
      ref={ref}
      aria-hidden
      className={cn('flex h-7 shrink-0 items-center gap-[3px]', className)}
    >
      {Array.from({ length: bars }, (_, i) => (
        <span
          key={i}
          className={cn(
            'h-full w-[3px] rounded-full transition-transform duration-75',
            speaking ? 'bg-primary' : 'bg-current',
          )}
          style={{ transform: 'scaleY(0.16)' }}
        />
      ))}
    </div>
  );
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function TalkClock() {
  const { t } = useTranslation();
  const status = useAssistantTalkStore((s) => s.status);
  const startedAt = useAssistantTalkStore((s) => s.startedAt);
  const endsAt = useAssistantTalkStore((s) => s.endsAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (status !== 'on') return null;
  const left = endsAt - now;
  if (left < WARN_MS) {
    return (
      <span className="shrink-0 text-[13px] font-medium tabular-nums text-amber-700 dark:text-amber-400">
        {t('assistant.talk.lastMinute', { time: clock(left) })}
      </span>
    );
  }
  return (
    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
      {clock(now - startedAt)}
    </span>
  );
}

/** Suhbat paytida yozish maydoni O'RNIDA turadigan panel (chat ichida). */
export function AssistantTalkBar() {
  const { t } = useTranslation();
  const label = useTalkLabel();
  const muted = useAssistantTalkStore((s) => s.muted);
  const toggleMute = useAssistantTalkStore((s) => s.toggleMute);
  const stop = useAssistantTalkStore((s) => s.stop);
  const setView = useAssistantTalkStore((s) => s.setView);
  return (
    <div
      role="region"
      aria-label={t('assistant.talk.title')}
      className="border-t border-border bg-card px-4 pb-4 pt-3.5"
    >
      <SoundBlocked className="w-full justify-center" />
      <div className="mb-3 flex items-center gap-3">
        <TalkWave />
        <p
          role="status"
          className="min-w-0 flex-1 truncate text-[15px] font-semibold"
        >
          {label}
        </p>
        <TalkClock />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          aria-label={t('assistant.talk.openStage')}
          title={t('assistant.talk.openStage')}
          onClick={() => setView('stage')}
        >
          <Maximize2 />
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <Button
          type="button"
          variant="outline"
          className="h-12 text-sm"
          aria-pressed={muted}
          onClick={toggleMute}
        >
          {muted ? <MicOff /> : <Mic />}
          {t(muted ? 'assistant.talk.micOn' : 'assistant.talk.mic')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="h-12 bg-destructive/10 text-sm text-red-700 hover:bg-destructive/15 hover:text-red-700 dark:text-red-300 dark:hover:text-red-300"
          onClick={() => stop()}
        >
          <X />
          {t('assistant.talk.stop')}
        </Button>
      </div>
    </div>
  );
}
