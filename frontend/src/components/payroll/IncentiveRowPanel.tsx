import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Ruler, Trophy, Users, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { IncentiveRowDetail } from '@/modules/payroll';

/** Ro'yxatda yopiq holda nechta gilam ko'rinadi — qolgani «Hammasi» ortida. */
const VISIBLE_ITEMS = 5;

/**
 * Hisob tarixidagi «Rag'bat» qatori OCHILGANDA — pul qayerdan kelgani:
 * jamoa natijasi, pog'ona, xodimning hissasi, formula va davrda hisobga
 * kirgan buyumlari. Matn o'lchov (yuvish, qadoq, safar), kimniki va mukofot
 * turiga qarab: ilgari haydovchiga ham «Siz yuvdingiz» deyilardi. Ilgari qatorda faqat bitta izoh satri turardi va xodim
 * «51 200 nimaga?» degan savolga javob topolmasdi.
 *
 * Qiymatlar HISOBLANGAN paytdagi (`incentive_awards`) — keyingi
 * o'zgarishlar o'tgan kunni qayta yozmaydi.
 */
export function IncentiveRowPanel({
  detail,
  links = true,
}: {
  detail: IncentiveRowDetail;
  links?: boolean;
}) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const items = detail.items ?? [];
  const shown = showAll ? items : items.slice(0, VISIBLE_ITEMS);
  const fmt = (n: number | null | undefined) => formatNumber(n ?? 0);
  const itemsMeasure = items.reduce((s, x) => s + x.measure, 0);
  const unit = detail.unit === 'orders' ? t('payroll.statement.incentive.trips') : 'm²';
  const team = detail.scope !== 'individual';
  const fixed = detail.rewardKind === 'fixed';

  return (
    <div className="@container space-y-3">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        {team ? (
          <Fact
            icon={Users}
            label={t('payroll.statement.incentive.team')}
            value={`${fmt(detail.teamTotal)} ${unit}`}
            sub={t('payroll.statement.incentive.teamSub', {
              count: detail.contributors ?? 0,
              tier: fmt(detail.tier),
              unit,
            })}
          />
        ) : null}
        <Fact
          icon={Trophy}
          label={t('payroll.statement.incentive.tier')}
          value={
            fixed
              ? t('payroll.statement.incentive.tierFixed', {
                  amount: fmt(team ? detail.pool : detail.amount),
                })
              : t('payroll.statement.incentive.tierValue', { rate: fmt(detail.rate), unit })
          }
          sub={t('payroll.statement.incentive.tierSub', { tier: fmt(detail.tier), unit })}
        />
        <Fact
          icon={Ruler}
          label={t(`payroll.statement.incentive.selfBy.${detail.metric ?? 'washed_area'}`)}
          value={`${fmt(detail.measure)} ${unit}`}
          sub={
            detail.minimum
              ? t('payroll.statement.incentive.selfSub', { min: fmt(detail.minimum), unit })
              : null
          }
        />
        <Fact
          icon={Coins}
          label={t('payroll.statement.incentive.amount')}
          value={`+${fmt(detail.amount)}`}
          sub={t('payroll.statement.incentive.amountSub')}
          accent
        />
      </div>

      <p className="rounded-lg bg-emerald-500/8 px-3 py-2 text-sm font-medium tabular-nums text-emerald-800 ring-1 ring-emerald-500/20 dark:text-emerald-200">
        {fixed
          ? t(
              team
                ? 'payroll.statement.incentive.formulaPot'
                : 'payroll.statement.incentive.formulaGoal',
              {
                pool: fmt(detail.pool),
                tier: fmt(detail.tier),
                unit,
                amount: fmt(detail.amount),
              },
            )
          : t('payroll.statement.incentive.formula', {
              measure: fmt(detail.measure),
              rate: fmt(detail.rate),
              unit,
              amount: fmt(detail.amount),
            })}
      </p>

      {items.length ? (
        <div className="overflow-hidden rounded-lg bg-background ring-1 ring-border/60 dark:ring-white/10">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-b border-border/50 px-3 py-2 dark:border-white/10">
            <span className="text-xs font-semibold">{t('payroll.statement.incentive.items')}</span>
            <span className="text-xs tabular-nums text-muted-foreground">
              {t('payroll.statement.incentive.itemsCount', {
                count: items.length,
                measure: fmt(Math.round(itemsMeasure * 100) / 100),
              })}
            </span>
          </div>
          <ul className="divide-y divide-border/40 dark:divide-white/10">
            {shown.map((x, i) => (
              <li
                key={`${x.orderId}-${x.itemCode ?? i}`}
                className="flex items-center gap-2 px-3 py-2 text-sm"
              >
                {links ? (
                  <Link
                    to={`/orders/${x.orderId}`}
                    className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-xs font-semibold tabular-nums text-primary hover:bg-primary/20"
                  >
                    № {x.orderNumber}
                  </Link>
                ) : (
                  <span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                    № {x.orderNumber}
                  </span>
                )}
                {x.itemCode ? (
                  <span className="shrink-0 rounded bg-muted px-1.5 py-px font-mono text-[11px] text-muted-foreground">
                    {x.itemCode}
                  </span>
                ) : null}
                <span className="min-w-0 flex-1 break-words text-muted-foreground">{x.service}</span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="font-medium">{fmt(x.measure)} m²</span>
                  {x.share < 1 ? (
                    <span className="ml-1.5 text-xs text-muted-foreground">
                      {t('payroll.statement.incentive.share', {
                        pct: formatNumber(Math.round(x.share * 1000) / 10),
                      })}
                    </span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          {items.length > VISIBLE_ITEMS ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full border-t border-border/50 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/5 dark:border-white/10"
            >
              {showAll
                ? t('payroll.statement.incentive.showLess')
                : t('payroll.statement.incentive.showAll', { count: items.length })}
            </button>
          ) : null}
        </div>
      ) : null}

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        {t('payroll.statement.incentive.note')}
      </p>
    </div>
  );
}

function Fact({
  icon: Icon,
  label,
  value,
  sub,
  accent = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string | null;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-lg px-3 py-2.5 ring-1',
        accent
          ? 'bg-emerald-500/8 ring-emerald-500/25'
          : 'bg-background ring-border/60 dark:ring-white/10',
      )}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </p>
      <p
        className={cn(
          'mt-1 text-base font-bold tabular-nums leading-tight',
          accent && 'text-emerald-700 dark:text-emerald-400',
        )}
      >
        {value}
      </p>
      {sub ? (
        <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{sub}</p>
      ) : null}
    </div>
  );
}
