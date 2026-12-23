import { useState } from 'react';
import { ChevronDown, ChevronRight, MessageSquare, ShoppingBag, Truck, Users, Wallet, Factory, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { HintedLabel } from '@/components/common/HintedLabel';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  sparkSeries,
  type AreaCard as Area,
  type AreaMetric,
  type AreaState,
  type InsightAreaKey,
  type InsightDay,
  type InsightFinding,
} from '@/modules/insights';
import { AREA_STATE, areaAnchor, areaSentenceText, areaValueText } from './area-format';
import { ChangePill } from './ChangePill';
import { useFindingPageLabel } from './insight-findings';
import { ProblemRow } from './ProblemRow';
import { Sparkline } from './Sparkline';

const K = 'insights.areas';
/** Kartada darhol ko'rinadigan muammolar; qolgani shu yerda ochiladi. */
const SHOWN = 3;
const ICON: Record<InsightAreaKey, LucideIcon> = {
  sales: ShoppingBag,
  leads: MessageSquare,
  workshop: Factory,
  delivery: Truck,
  money: Wallet,
  staff: Users,
};
const HINT: Record<string, string> = {
  onTime: 'insights.metrics.onTimeHint',
  visitsOnTime: `${K}.hint.visitsOnTime`,
  profit: `${K}.hint.profit`,
  firstReply: `${K}.hint.firstReply`,
};

export function AreaStateText({ state, className }: { state: AreaState; className?: string }) {
  const { t } = useTranslation();
  const tone = AREA_STATE[state];
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-[13px] font-medium', tone.text, className)}>
      <span className={cn('size-2 shrink-0 rounded-full', tone.dot)} aria-hidden />
      {t(`${K}.state.${state}`)}
    </span>
  );
}

/**
 * Bitta yo'nalish: holati, bir jumla, uchta raqam va SHU yo'nalishning
 * muammolari (ularning yagona uyi). Muammo — hozirgi holat, raqam — davrniki.
 */
export function AreaCard({
  area,
  days,
  today,
  acknowledgingId,
  onAcknowledge,
  onAsk,
}: {
  area: Area;
  days: InsightDay[];
  today: string;
  acknowledgingId: string | null;
  onAcknowledge: (id: string) => void;
  onAsk?: (finding: InsightFinding) => void;
}) {
  const { t } = useTranslation();
  const pageLabel = useFindingPageLabel();
  const Icon = ICON[area.key];
  const [all, setAll] = useState(false);
  // Telefonda uchta summa yonma-yon sig'maydi: son o'rtasidan bo'linardi.
  const wide = area.key === 'money';
  const rows = wide ? [...area.metrics, ...area.more] : area.more;
  // Hech bir qatorda belgi bo'lmasa joyi ham ajratilmaydi: son chetdan surilib qolardi.
  const pills = rows.some((m) => m.change?.value.pct != null);
  const shown = all ? area.findings : area.findings.slice(0, SHOWN);
  return (
    <section
      id={areaAnchor(area.key)}
      className="flex min-w-0 scroll-mt-20 flex-col overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center gap-3 px-4 pt-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <h3 className="min-w-0 flex-1 text-base font-semibold">{t(`${K}.name.${area.key}`)}</h3>
        <AreaStateText state={area.state} />
      </div>
      <p className="px-4 pb-3.5 pt-2.5 text-sm">{area.sentences.map((s) => areaSentenceText(t, s)).join(' ')}</p>
      <dl
        className={cn(
          'grid divide-x divide-divider border-t border-divider',
          area.metrics.length === 1 ? 'grid-cols-1' : 'grid-cols-3',
          wide && 'max-sm:hidden',
        )}
      >
        {area.metrics.map((m) => (
          <div key={m.key} className="flex min-w-0 flex-col px-2.5 py-3 first:pl-4 sm:px-4">
            <dt className="text-[13px] leading-snug text-muted-foreground">
              <HintedLabel label={t(`${K}.metric.${m.key}`)} hint={HINT[m.key] ? t(HINT[m.key]!) : undefined} />
            </dt>
            <dd className="mt-0.5 text-[17px] font-bold leading-snug tracking-tight tabular-nums sm:text-lg">
              {areaValueText(t, m.value)}
            </dd>
            <dd className="mt-1">
              <Change metric={m} />
            </dd>
            {m.spark ? (
              <dd className="mt-auto pt-2">
                <Sparkline values={sparkSeries(days, m.spark, today)} />
              </dd>
            ) : null}
          </div>
        ))}
      </dl>
      {area.more.length || wide ? (
        <dl className="divide-y divide-divider border-t border-divider text-sm">
          {rows.map((m) => (
            <div
              key={m.key}
              className={cn(
                'flex flex-wrap items-center justify-end gap-x-2 gap-y-1 px-4 py-2 sm:gap-x-3',
                area.metrics.includes(m) && 'sm:hidden',
              )}
            >
              {/* min-w-min: uzun so'z (ru «Поступления») summaning ustiga chiqmaydi. */}
              <dt className="min-w-min flex-1 text-muted-foreground">
                <HintedLabel label={t(`${K}.metric.${m.key}`)} hint={HINT[m.key] ? t(HINT[m.key]!) : undefined} />
              </dt>
              <dd className={cn('whitespace-nowrap font-semibold tabular-nums', area.metrics.includes(m) && 'text-[15px]')}>
                {areaValueText(t, m.value)}
              </dd>
              {m.change && pills ? (
                <dd className="min-w-16 whitespace-nowrap text-right">
                  <Change metric={m} />
                </dd>
              ) : null}
            </div>
          ))}
        </dl>
      ) : null}
      {area.findings.length ? (
        <ul className="divide-y divide-divider border-t border-divider">
          {shown.map((f) => (
            <ProblemRow
              key={f.id}
              finding={f}
              inArea
              pageLabel={f.href ? pageLabel(f.href) : null}
              acknowledging={acknowledgingId === f.id}
              onAcknowledge={() => onAcknowledge(f.id)}
              onAsk={onAsk ? () => onAsk(f) : undefined}
            />
          ))}
          {area.findings.length > SHOWN ? (
            <li className="px-4 py-1.5">
              <Button type="button" variant="ghost" size="sm" className="-ml-3 text-muted-foreground" onClick={() => setAll((v) => !v)}>
                {all ? t('insights.problems.hide') : t(`${K}.moreProblems`, { count: area.findings.length - SHOWN })}
                <ChevronDown className={cn('transition-transform', all && 'rotate-180')} aria-hidden />
              </Button>
            </li>
          ) : null}
        </ul>
      ) : null}
      <div className="mt-auto flex justify-end border-t border-divider px-4 py-2.5">
        <Link
          to={area.href}
          className="tap inline-flex items-center gap-1 text-sm font-semibold text-emerald-900 hover:underline dark:text-emerald-400"
        >
          {t(`${K}.open`)}
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

/** Solishtiradigan oldingi davr bo'lmasa jim: har katakda «ma'lumot kam» takrorlanmaydi. */
function Change({ metric }: { metric: AreaMetric }) {
  const { t } = useTranslation();
  if (metric.change?.value.pct == null) return null;
  if (metric.change.value.pct === 0) {
    return <span className="text-xs text-muted-foreground">{t('insights.metrics.noChange')}</span>;
  }
  return <ChangePill change={metric.change.value} kind={metric.change.kind} />;
}
