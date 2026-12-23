import { useEffect, useState } from 'react';
import { Check, ChevronDown, Loader2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import type { AssistantStageKey } from '@/modules/ai-assistant/ask-stages';
import { cn } from '@/lib/utils';

type Props = {
  /** Javob tayyorlanyapti: bosqichlar va boshlangan payti. */
  live?: { stages: AssistantStageKey[]; startedAt: number };
  /** Matn chiqa boshladi — o'tgan bosqichlar yig'iladi. */
  writing: boolean;
  /** Tayyor javob: o'tilgan bosqichlar va vaqt. */
  meta?: { stages: AssistantStageKey[]; ms: number };
  stopped?: boolean;
};

const ROW = 'flex h-6 items-center gap-2 text-[13px]';

/** Kutish soniyalari — uzoq cho'zilsa «qotmagani» bilinsin. */
function Elapsed({ startedAt }: { startedAt: number }) {
  const { t } = useTranslation();
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(
      () => setSeconds(Math.floor((Date.now() - startedAt) / 1000)),
      1000,
    );
    return () => window.clearInterval(timer);
  }, [startedAt]);
  if (seconds < 8) return null;
  return (
    <span className="ml-auto shrink-0 tabular-nums text-[12px] text-muted-foreground">
      {t('assistant.elapsed', { n: seconds })}
    </span>
  );
}

/**
 * Javob ustidagi HOLAT qatori: tayyorlanayotganda hozirgi bosqich, tugagach
 * «8 soniyada tayyorlandi, 3 ta qadam» (ChatGPT'dagi «Thought for 8s» naqshi;
 * bosilsa o'tilgan bosqichlar ochiladi). Qator boshidan oxirigacha bitta joyda
 * va bir balandlikda: ilgari u javob tugagach qo'shilib, matnni pastga surardi.
 */
export function AssistantRunLine({ live, writing, meta, stopped }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const label = (key: AssistantStageKey) =>
    t(`assistant.stages.${key}` as 'assistant.stages.writing');

  if (live) {
    const passed = live.stages.slice(0, -1);
    const current = live.stages[live.stages.length - 1];
    return (
      <div className="mb-2" aria-live="polite">
        <div
          className={cn(
            'grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
            writing ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]',
          )}
        >
          <ol className="min-h-0 overflow-hidden">
            {passed.map((key, i) => (
              <li key={`${key}-${i}`} className={cn(ROW, 'text-muted-foreground')}>
                <Check className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                {label(key)}
              </li>
            ))}
          </ol>
        </div>
        <p className={ROW}>
          <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" />
          <span className="assistant-shimmer">
            {current ? label(current) : t('assistant.thinking')}
          </span>
          <Elapsed startedAt={live.startedAt} />
        </p>
      </div>
    );
  }

  if (stopped) {
    return (
      <p className={cn(ROW, 'mb-2 text-muted-foreground')}>{t('assistant.stopped')}</p>
    );
  }
  if (!meta) return null;

  const steps = meta.stages.length;
  return (
    <div className="mb-2">
      <button
        type="button"
        onClick={() => steps > 0 && setOpen((v) => !v)}
        aria-expanded={steps > 0 ? open : undefined}
        className={cn(
          '-ml-1 inline-flex h-6 items-center gap-1 rounded-md px-1 align-top text-[13px] text-muted-foreground',
          steps > 0 && 'transition-colors hover:bg-muted hover:text-foreground',
        )}
      >
        {t('assistant.run.readyIn', { n: Math.max(1, Math.round(meta.ms / 1000)) })}
        {steps > 0 && ', '}
        {steps > 0 && (
          <>
            {t('assistant.run.steps', { count: steps })}
            <ChevronDown
              className={cn('size-3.5 transition-transform', open && 'rotate-180')}
            />
          </>
        )}
      </button>
      {open && (
        <ol className="mt-1 space-y-1 border-l border-border pl-3">
          {meta.stages.map((key, i) => (
            <li
              key={`${key}-${i}`}
              className="flex items-center gap-2 text-[12px] text-muted-foreground"
            >
              <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
              {label(key)}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
