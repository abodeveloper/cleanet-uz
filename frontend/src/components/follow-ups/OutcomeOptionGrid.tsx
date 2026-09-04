import type { LucideIcon } from 'lucide-react';
import {
  Frown,
  Meh,
  Smile,
} from 'lucide-react';
import {
  QUALITY_CALL_RESULTS,
  type QualityCallResult,
} from '@/modules/follow-ups';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type Tone = 'primary' | 'amber' | 'red' | 'slate' | 'violet' | 'emerald';

const selectedCard: Record<Tone, string> = {
  primary:
    'border-primary/50 bg-primary/5 ring-1 ring-primary/20 dark:border-primary/40 dark:bg-primary/10',
  amber:
    'border-amber-300 bg-amber-50 ring-1 ring-amber-200 dark:border-amber-700/50 dark:bg-amber-950/20 dark:ring-amber-800/40',
  red: 'border-red-300 bg-red-50 ring-1 ring-red-200 dark:border-red-800/50 dark:bg-red-950/20 dark:ring-red-800/40',
  slate:
    'border-slate-300 bg-slate-50 ring-1 ring-slate-200 dark:border-slate-600/50 dark:bg-slate-950/20 dark:ring-slate-700/40',
  violet:
    'border-violet-300 bg-violet-50 ring-1 ring-violet-200 dark:border-violet-700/50 dark:bg-violet-950/20 dark:ring-violet-800/40',
  emerald:
    'border-emerald-300 bg-emerald-50 ring-1 ring-emerald-200 dark:border-emerald-700/50 dark:bg-emerald-950/20 dark:ring-emerald-800/40',
};

const selectedChip: Record<Tone, string> = {
  primary: 'bg-primary text-primary-foreground',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400',
  slate: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-950/40 dark:text-violet-400',
  emerald:
    'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
};

const selectedText: Record<Tone, string> = {
  primary: 'text-primary',
  amber: 'text-amber-700 dark:text-amber-400',
  red: 'text-red-700 dark:text-red-400',
  slate: 'text-slate-700 dark:text-slate-300',
  violet: 'text-violet-700 dark:text-violet-400',
  emerald: 'text-emerald-700 dark:text-emerald-400',
};

const QUALITY_META: Record<
  (typeof QUALITY_CALL_RESULTS)[number],
  { icon: LucideIcon; tone: Tone }
> = {
  satisfied: { icon: Smile, tone: 'emerald' },
  neutral: { icon: Meh, tone: 'amber' },
  dissatisfied: { icon: Frown, tone: 'red' },
};

type OptionConfig<T extends string> = {
  value: T;
  icon: LucideIcon;
  tone: Tone;
  label: string;
};

export function OutcomeOptionGrid<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
}: {
  value: T;
  onChange: (value: T) => void;
  options: OptionConfig<T>[];
  columns?: 2 | 3;
}) {
  return (
    <div
      className={cn(
        'grid gap-2',
        columns === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2',
      )}
    >
      {options.map((option) => {
        const Icon = option.icon;
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={cn(
              'group flex flex-col items-center gap-2 rounded-xl border p-3 text-center text-sm transition-all',
              selected
                ? selectedCard[option.tone]
                : 'border-border hover:border-muted-foreground/30 hover:bg-muted/40',
            )}
          >
            <span
              className={cn(
                'flex size-10 items-center justify-center rounded-full transition-colors',
                selected
                  ? selectedChip[option.tone]
                  : 'bg-muted text-muted-foreground group-hover:bg-muted/70',
              )}
            >
              <Icon size={18} />
            </span>
            <span
              className={cn(
                'font-medium leading-snug',
                selected ? selectedText[option.tone] : 'text-foreground',
              )}
            >
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function QualityFeedbackOutcomeGrid({
  value,
  onChange,
}: {
  value: QualityCallResult;
  onChange: (value: QualityCallResult) => void;
}) {
  const { t } = useTranslation();
  const options = QUALITY_CALL_RESULTS.map((result) => ({
    value: result,
    ...QUALITY_META[result],
    label: t(`followUps.quality.feedback.results.${result}`),
  }));

  return (
    <OutcomeOptionGrid value={value} onChange={onChange} options={options} columns={3} />
  );
}
