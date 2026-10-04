import { useState } from 'react';
import { ArrowLeftRight, CalendarClock, ChevronDown } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  appliedWorkerRateChanges,
  describeRateDiffParts,
  visibleRateDiffs,
  upcomingWorkerRateChanges,
  useMyRateChanges,
  useWorkerRateChanges,
  type WorkerRateChangeRow,
  type WorkRateDiff,
} from '@/modules/payroll';
import { RateChangeLine } from '@/components/payroll/RateChangeLine';
import { InfoCallout } from '@/components/common';

/**
 * ISH TARIFI o'zgarishlari — tarif kartasida, asosiy maosh tarixi
 * (`BaseRateHistoryBlock`) yonida va u bilan bir xil ko'rinishda.
 *
 * Ikki qism:
 * - **Kelgusi o'zgarish** — ochiq banner: «24-sentabrdan: Gilam yuvish
 *   1 500 → 1 700». Karta hozir amaldagi tarifni ko'rsatadi, rejalashtirilgan
 *   yangisi esa yashirin qolsa xodim bugun ko'proq oladi deb o'ylardi.
 * - **O'tgan o'zgarishlar** — yig'iladi (sahifaning o'zida, oyna emas).
 *
 * O'zi yuklaydi: xodimning o'z kartasida `me`, rahbarda xodim endpointi.
 */
export function WorkRateHistoryBlock({
  workerId,
  hideUpcoming = false,
  className,
}: {
  workerId: string | undefined;
  /** Kelgusi o'zgarish boshqa joyda (`UpcomingPlanChange`) chiziladi. */
  hideUpcoming?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const selfId = useAuthStore((s) => s.user?.id);
  const isSelf = !!workerId && workerId === selfId;
  const mine = useMyRateChanges(isSelf);
  const theirs = useWorkerRateChanges(workerId, !isSelf);
  const rows = (isSelf ? mine.data : theirs.data) ?? [];
  const [open, setOpen] = useState(false);

  const upcoming = hideUpcoming ? [] : upcomingWorkerRateChanges(rows);
  const applied = appliedWorkerRateChanges(rows);
  if (!upcoming.length && !applied.length) return null;

  const fmt = (n: number) => formatNumber(n);

  return (
    <div className={cn('space-y-3', className)}>
      {upcoming.length ? (
        <InfoCallout tone="warning" icon={CalendarClock}>
          <div className="space-y-2.5">
            {upcoming.map((row, index) => (
              <div
                key={row.id}
                className={cn(
                  'space-y-0.5',
                  index > 0 && 'border-t border-amber-500/20 pt-2.5',
                )}
              >
                <p className="font-semibold">
                  {index === 0
                    ? t('rateChange.history.upcoming', {
                        date: formatDateAbsolute(row.effectiveAt),
                      })
                    : t('rateChange.history.upcomingLater', {
                        date: formatDateAbsolute(row.effectiveAt),
                      })}
                </p>
                {visibleRateDiffs(row.changes).map((diff) => (
                  <DiffLine key={diff.key} diff={diff} fmt={fmt} />
                ))}
              </div>
            ))}
          </div>
        </InfoCallout>
      ) : null}

      {applied.length ? (
        <div className="rounded-2xl bg-muted/25 ring-1 ring-border/40">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="flex w-full items-center gap-2.5 px-3.5 py-3 text-left"
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <ArrowLeftRight className="size-3.5" strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t('rateChange.history.title')}
              </span>
              <span className="mt-0.5 block wrap-break-word text-xs leading-snug text-foreground">
                {t('rateChange.history.latest', {
                  date: formatDateAbsolute(applied[0]!.effectiveAt),
                })}
              </span>
            </span>
            <span className="shrink-0 rounded-md bg-background/70 px-1.5 py-0.5 text-[11px] tabular-nums text-muted-foreground ring-1 ring-border/50">
              {applied.length}
            </span>
            <ChevronDown
              className={cn(
                'size-4 shrink-0 text-muted-foreground transition-transform',
                open && 'rotate-180',
              )}
            />
          </button>
          {open ? (
            <ul className="divide-y divide-border/40 border-t border-border/40 px-3.5">
              {applied.map((row) => (
                <ChangeRow key={row.id} row={row} fmt={fmt} />
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Bitta farq — `RateChangeLine` ga: nima, eski → yangi, farq belgisi. */
function DiffLine({
  diff,
  fmt,
  date,
}: {
  diff: WorkRateDiff;
  fmt: (n: number) => string;
  date?: string;
}) {
  const { t } = useTranslation();
  const parts = describeRateDiffParts(diff, t, fmt);
  const delta =
    typeof diff.from === 'number' && typeof diff.to === 'number' && diff.from !== diff.to
      ? {
          up: diff.to > diff.from,
          text: `${fmt(Math.abs(diff.to - diff.from))}${diff.field === 'percent' ? '%' : ''}`,
        }
      : null;
  return (
    <RateChangeLine
      label={parts.label}
      sub={parts.sub}
      from={parts.from}
      to={parts.to}
      delta={delta}
      date={date}
    />
  );
}

function ChangeRow({
  row,
  fmt,
}: {
  row: WorkerRateChangeRow;
  fmt: (n: number) => string;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const since = t('rateChange.history.since', { date: formatDateAbsolute(row.effectiveAt) });
  return (
    <li className="space-y-3 py-3">
      {/* QAYSI KUNDAN — oxirgi farq ostida bir marta (bir lahzadagi
          o'zgarishlar bitta sanaga tegishli). */}
      {visibleRateDiffs(row.changes).map((diff, i) => (
        <DiffLine
          key={diff.key}
          diff={diff}
          fmt={fmt}
          date={i === visibleRateDiffs(row.changes).length - 1 ? since : undefined}
        />
      ))}
    </li>
  );
}
