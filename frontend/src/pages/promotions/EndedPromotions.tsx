import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { Promotion } from '@/modules/promotions';
import { STATUS_PILL } from './promotion-look';
import { PromoCode } from './PromoCode';
import { usePromotionText } from './promotion-text';

const K = 'promotions.card';
/** Ustunlar KARTA eniga qarab (container query) — «Xabarnomalar» jadvali kabi. */
const COLS =
  '@4xl:grid @4xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_10rem_9rem_9rem_1rem] @4xl:items-center @4xl:gap-6';

/**
 * Tugagan, to'xtatilgan va limiti tugagan aksiyalar JAMI natijasi bilan. Doim
 * ochiq: yopiq guruhda limiti tugab to'xtagan (eng yaxshi ishlagan) aksiya
 * ko'zdan yo'qolardi.
 */
export function EndedPromotions({ promotions }: { promotions: Promotion[] }) {
  const { t } = useTranslation();
  return (
    <Card className="@container gap-0 overflow-hidden py-0">
      <div aria-hidden className={cn('hidden border-b bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground', COLS)}>
        <span>{t(`${K}.cols.name`)}</span>
        <span>{t(`${K}.cols.reward`)}</span>
        <span>{t(`${K}.state`)}</span>
        <span className="text-right">{t(`${K}.cols.orders`)}</span>
        <span className="text-right">{t(`${K}.cols.discount`)}</span>
      </div>
      <ul className="divide-y divide-border/70">
        {promotions.map((p) => (
          <EndedRow key={p.id} promotion={p} />
        ))}
      </ul>
    </Card>
  );
}

function EndedRow({ promotion: p }: { promotion: Promotion }) {
  const { t } = useTranslation();
  const text = usePromotionText();
  return (
    <li>
      <Link
        to={`/promotions/${p.id}`}
        className={cn(
          'group flex flex-col gap-2 px-5 py-4 text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          COLS,
        )}
      >
        <span className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 @4xl:justify-start">
          <span className="min-w-0 break-words font-medium">{p.name}</span>
          {p.code ? <PromoCode code={p.code} muted /> : null}
        </span>
        <span className="leading-snug">
          <span className="block font-medium">{t('promotions.reward.amount', { amount: text.rewardValue(p) })}</span>
          <span className="block text-muted-foreground">{text.conditions(p)}</span>
        </span>
        <span className="flex items-center justify-between gap-2 @4xl:block @4xl:space-y-1">
          <span className={cn('inline-flex rounded-full px-2 py-0.5 text-xs font-medium', STATUS_PILL[p.status])}>
            {t(`promotions.status.${p.status}`)}
          </span>
          {p.status === 'ended' && p.endsAt ? <span className="block text-muted-foreground">{text.day(p.endsAt)}</span> : null}
        </span>
        {p.stats.orders ? (
          <span className="flex justify-between gap-3 @4xl:contents">
            <span className="tabular-nums @4xl:text-right">{t('promotions.list.orders', { count: formatNumber(p.stats.orders) })}</span>
            <span className="font-medium tabular-nums @4xl:text-right">{formatMoney(p.stats.discountGiven)}</span>
          </span>
        ) : (
          <span className="text-muted-foreground @4xl:col-span-2 @4xl:text-right">{t(`${K}.neverUsed`)}</span>
        )}
        <ChevronRight
          className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 @4xl:block"
          aria-hidden
        />
      </Link>
    </li>
  );
}
