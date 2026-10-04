import { CalendarClock, CalendarDays, CalendarRange, Check, Zap, type LucideIcon } from 'lucide-react';
import { useEffect } from 'react';
import { InfoCallout } from '@/components/common';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useIncentivePeriodName } from './period-name';
import { incentivePeriodRange, periodStartOptions } from '@/modules/incentives';
import type { RateEffectiveState } from '@/modules/payroll';
import { todayIso } from '@/modules/payroll/open-period';

type Choice = 'current' | 'next' | 'later';

/**
 * Haftalik/oylik qoida — «qachondan?» savoliga ANIQ davr boshlari bilan
 * javob. Kunlik tanlov («Bugundan / Ertadan / Sanadan») bu yerda yolg'on
 * edi: hafta bo'linmaydi va sana baribir keyingi dushanbaga surilardi —
 * odam «ertadan» tanlab, aslida 5 kundan keyin kuchga kirishini
 * bilmasdi. Endi variantlarning o'zi sana: «Keyingi haftadan — 5-oktabr».
 *
 * `kind`: `new` — qoida boshlanishi, `change` — shart / to'xtatish /
 * qayta yoqish (joriy davr HOZIRGI shart bilan oxirigacha hisoblanadi).
 */
export function IncentivePeriodStartPicker({
  period,
  kind,
  value,
  onChange,
  reduction = false,
  correctable = false,
  label,
}: {
  period: 'week' | 'month';
  kind: 'new' | 'change';
  value: RateEffectiveState;
  onChange: (next: RateEffectiveState) => void;
  reduction?: boolean;
  correctable?: boolean;
  label: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const today = todayIso();
  // Davr nomi — sana emas: hafta «12–18 oktabr», oy «Noyabr 2026».
  const name = useIncentivePeriodName();
  const periodName = (start: string) => name(start, period, period === 'month');
  const { current, upcoming } = periodStartOptions(period, today, 6);
  const next = upcoming[0]!;
  // Bugun davr boshi bo'lsa ham kamaytirishni shu davrdan qilib bo'lmaydi
  // (tuzatish bundan mustasno) — xodimlar bugun amaldagi shartni bilib ishlamoqda.
  const currentBlocked = kind === 'change' && reduction && !correctable;

  const chosen: string =
    value.mode === 'now' && current ? current : value.mode === 'date' ? value.date : next;
  const choice: Choice =
    current && chosen === current ? 'current' : chosen === next ? 'next' : 'later';

  // Tanlangan sana variantlarda bo'lmasa (masalan kunlik holatdan qolgan
  // «ertadan») — odatiy «keyingi davr».
  useEffect(() => {
    const valid =
      (current && chosen === current && !currentBlocked) || upcoming.includes(chosen);
    if (!valid) onChange({ mode: 'date', date: next });
  }, [chosen, current, currentBlocked, next, onChange, upcoming]);

  const pick = (c: Choice, date?: string) => {
    if (c === 'current') onChange({ mode: 'now', date: current! });
    else if (c === 'next') onChange({ mode: 'date', date: next });
    else onChange({ mode: 'date', date: date ?? upcoming[1]! });
  };

  const options: { key: Choice; icon: LucideIcon; title: string; sub: string; disabled?: boolean }[] = [
    ...(current
      ? [
          {
            key: 'current' as const,
            icon: Zap,
            title: t(`incentives.periodStart.current.${period}`),
            sub: currentBlocked ? t('incentives.effective.nowBlocked') : periodName(current),
            disabled: currentBlocked,
          },
        ]
      : []),
    {
      key: 'next',
      icon: CalendarRange,
      title: t(`incentives.periodStart.next.${period}`),
      sub: periodName(next),
    },
    {
      key: 'later',
      icon: CalendarDays,
      title: t('incentives.periodStart.later'),
      sub: choice === 'later' ? periodName(chosen) : t(`incentives.periodStart.laterHint.${period}`),
    },
  ];

  const range = incentivePeriodRange(today, period);
  const hint =
    kind === 'new'
      ? t('incentives.periodStart.hintNew', {
          date: formatDateAbsolute(chosen),
          end: formatDateAbsolute(incentivePeriodRange(chosen, period).to),
        })
      : choice === 'current'
        ? t(`incentives.periodStart.hintCurrent.${period}`, {
            range: `${formatDateAbsolute(range.from)} — ${formatDateAbsolute(range.to)}`,
          })
        : t(`incentives.periodStart.hintChange.${period}`, {
            date: formatDateAbsolute(chosen),
            range: `${formatDateAbsolute(range.from)} — ${formatDateAbsolute(range.to)}`,
          });

  return (
    <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/20 dark:border-white/10">
      <div className="flex items-start gap-2.5 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <CalendarClock className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">{label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {t(`incentives.periodStart.subtitle.${period}`)}
          </p>
        </div>
      </div>
      <div className="space-y-3 px-4 py-3.5">
        <div role="radiogroup" className="grid gap-2">
          {options.map((o) => {
            const active = choice === o.key;
            const Icon = o.icon;
            return (
              <button
                key={o.key}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={o.disabled}
                onClick={() => pick(o.key)}
                className={cn(
                  'flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors',
                  'disabled:cursor-not-allowed disabled:opacity-55',
                  active
                    ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/30'
                    : 'border-border/60 bg-card hover:border-border hover:bg-muted/40 dark:border-white/10',
                )}
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                  )}
                >
                  <Icon className="size-4" strokeWidth={1.9} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight">{o.title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{o.sub}</span>
                </span>
                {active ? <Check className="size-4 shrink-0 text-primary" strokeWidth={2.25} /> : null}
              </button>
            );
          })}
        </div>

        {choice === 'later' ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {upcoming.slice(1).map((d, i) => {
              const active = d === chosen;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => pick('later', d)}
                  className={cn(
                    'rounded-xl border px-3 py-2.5 text-left transition-colors',
                    active
                      ? 'border-primary/50 bg-primary/10 ring-1 ring-primary/30'
                      : 'border-border/60 bg-card hover:border-border hover:bg-muted/40 dark:border-white/10',
                  )}
                >
                  <span className={cn('block text-sm font-semibold tabular-nums', active && 'text-primary')}>
                    {periodName(d)}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t(`incentives.periodStart.inPeriods.${period}`, { count: i + 2 })}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}

        <InfoCallout tone="primary">{hint}</InfoCallout>
      </div>
    </div>
  );
}
