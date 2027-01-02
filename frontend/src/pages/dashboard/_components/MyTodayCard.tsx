import { Link } from 'react-router-dom';
import { ChevronRight, RotateCcw, Target, Trophy, type LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { goalSummary, useIncentiveProgress, type IncentiveProgress } from '@/modules/incentives';
import {
  hasRewashExposure,
  rewashLimitView,
  useMyRewash,
  type MyRewash,
} from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Bosh sahifadagi «Bugun» kartasi — rag'bat va qayta yuvishning BIR
 * QATORLI xulosasi. Batafsil — «Natijalarim» bo'limlarida.
 *
 * Ilgari bosh sahifada ikkita to'liq rag'bat kartasi, «Mening
 * statistikam» to'rt kartasi va qayta yuvish kartasi ketma-ket turardi:
 * telefonda bir necha ekranlik aylantirish, asosiy narsa — navbatdagi
 * ish — esa ko'milib ketardi. Bosh sahifa «hozir nima qilish kerak»
 * savoliga javob beradi; har qator bosilganda batafsil bo'limga o'tadi.
 *
 * Qayta yuvish qatori faqat DIQQAT kerak bo'lganda: shu oy qaytish bo'lgan
 * yoki kelgusi oydan yangi qoida bor. Aytadigan gap bo'lmasa karta umuman
 * chizilmaydi.
 */
export function MyTodayCard({ bare }: { /** Boshqa karta ichida: o'z ramkasi va sarlavhasisiz. */ bare?: boolean } = {}) {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const { data: incentives } = useIncentiveProgress();
  const { data: rewash } = useMyRewash(hasRewashExposure(role));

  const goal = pickGoal(incentives ?? []);
  const rewashLine = rewash && needsAttention(rewash) ? rewash : null;
  if (!goal && !rewashLine) return null;

  const lines = (
    <div className="divide-y divide-divider">
      {goal ? <IncentiveLine progress={goal} /> : null}
      {rewashLine ? <RewashLine data={rewashLine} /> : null}
    </div>
  );
  if (bare) return <div className="border-t border-divider">{lines}</div>;
  return (
    <Card>
      <CardContent className="p-0">
        <p className="px-4 pb-1 pt-3.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('myToday.title')}
        </p>
        {lines}
      </CardContent>
    </Card>
  );
}

/** Eng «bugungi» maqsad: kunlik reja, bo'lmasa xodim qatnashadigan birinchisi. */
function pickGoal(rows: IncentiveProgress[]): IncentiveProgress | null {
  const mine = rows.filter((r) => r.eligible);
  return mine.find((r) => r.period === 'day') ?? mine[0] ?? null;
}

function needsAttention(d: MyRewash): boolean {
  return d.me.returns > 0 || !!d.pending;
}

function Line({
  to,
  icon: Icon,
  tone,
  title,
  sub,
  right,
}: {
  to: string;
  icon: LucideIcon;
  tone: 'green' | 'primary' | 'amber' | 'red';
  title: string;
  sub?: string | null;
  right?: string | null;
}) {
  const toneCls = {
    green: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    primary: 'bg-primary/10 text-primary',
    amber: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    red: 'bg-red-500/10 text-red-600 dark:text-red-400',
  }[tone];
  return (
    <Link to={to} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-row-hover">
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', toneCls)}>
        <Icon className="size-4" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {sub ? <span className="mt-0.5 block text-[13px] leading-snug text-muted-foreground">{sub}</span> : null}
      </span>
      {right ? (
        <span className="shrink-0 text-sm font-semibold tabular-nums">{right}</span>
      ) : null}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function IncentiveLine({ progress: p }: { progress: IncentiveProgress }) {
  const { t } = useTranslation();
  const unit = p.unit === 'sqm' ? 'm²' : t('myToday.orders');
  const g = goalSummary(p);
  const sub =
    g.next != null
      ? t(g.team ? 'myToday.goalTeam' : 'myToday.goalSelf', {
          done: formatNumber(g.done),
          goal: formatNumber(g.next),
          unit,
          left: formatNumber(g.left),
        })
      : t('myToday.goalTop');
  return (
    <Line
      to="/my-work?view=incentives"
      icon={p.reached ? Trophy : Target}
      tone={p.reached ? 'green' : 'primary'}
      title={p.name}
      sub={sub}
      right={p.selfEstimate > 0 ? formatMoney(p.selfEstimate) : null}
    />
  );
}

function RewashLine({ data: d }: { data: MyRewash }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const limit = rewashLimitView(d.me.limit);
  const pending = d.me.returns === 0 && d.pending;
  const sub = pending
    ? t('myToday.rewashPending', { date: formatDateAbsolute(d.pending!.effectiveFrom!) })
    : [t('myToday.rewashReturns', { count: d.me.returns }), limit ? t(limit.key, limit.params) : null]
        .filter(Boolean)
        .join('. ');
  return (
    <Line
      to="/my-work?view=rewash"
      icon={RotateCcw}
      tone={limit?.tone === 'danger' ? 'red' : 'amber'}
      title={t('myToday.rewashTitle')}
      sub={sub}
      right={d.me.total > 0 ? formatMoney(d.me.total) : null}
    />
  );
}
