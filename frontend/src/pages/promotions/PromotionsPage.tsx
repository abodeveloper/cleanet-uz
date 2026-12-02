import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, MessageCircle, Plus, TicketPercent, UsersRound } from 'lucide-react';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  promotionRewardText,
  usePromotionReport,
  usePromotions,
  type Promotion,
  type PromotionReportPeriod,
  type PromotionReportRow,
  type PromotionStatus,
} from '@/modules/promotions';
import { PromotionReportCard, PromotionRowResult } from './PromotionReport';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';
import { channelKey } from './promotion-templates';

/** Holat — so'z bilan, bitta rang (qatorda yagona urg'u). */
const STATUS_TONE: Record<PromotionStatus, string> = {
  active: 'text-emerald-700 dark:text-emerald-400',
  scheduled: 'text-sky-700 dark:text-sky-400',
  paused: 'text-muted-foreground',
  ended: 'text-muted-foreground',
  limit_reached: 'text-muted-foreground',
};

/**
 * «Aksiyalar» — har qator aksiyani SO'Z bilan aytadi («20% chegirma, ko'pi
 * bilan 100 000 so'm · 31-maygacha») va natijasini (nechta buyurtma, qancha
 * chegirma berildi). Raqamlar jadvali emas — rahbar bir qarashda tushunsin.
 */
export function PromotionsPage() {
  const { t } = useTranslation();
  const list = usePromotions();
  const rows = list.data ?? [];
  const [period, setPeriod] = useState<PromotionReportPeriod>('thisMonth');
  const report = usePromotionReport(period);
  const resultOf = new Map((report.data?.rows ?? []).map((r) => [r.promotionId, r]));

  const newButton = (
    <Button asChild>
      <Link to="/promotions/new">
        <Plus className="size-4" />
        {t('promotions.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        icon={TicketPercent}
        title={t('promotions.title')}
        description={t('promotions.description')}
        action={rows.length ? newButton : undefined}
      />
      {list.isLoading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        // Bo'sh ro'yxat — bitta tugma emas, darhol tayyor aksiyalar.
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">{t('promotions.empty.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('promotions.templates.hint')}</p>
          </div>
          <PromotionTemplatePicker promotions={rows} />
        </div>
      ) : (
        <>
          <PromotionReportCard report={report.data} promotions={rows} period={period} onPeriod={setPeriod} />
          <Card className="divide-y divide-border overflow-hidden p-0">
            {rows.map((p) => (
              <PromotionRow key={p.id} promotion={p} result={resultOf.get(p.id)} period={period} />
            ))}
          </Card>
        </>
      )}
    </div>
  );
}

function PromotionRow({
  promotion: p,
  result,
  period,
}: {
  promotion: Promotion;
  result: PromotionReportRow | undefined;
  period: PromotionReportPeriod;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute: formatDate } = useFormatDate();
  const dimmed = p.status === 'ended' || p.status === 'paused' || p.status === 'limit_reached';
  const Icon = p.kind === 'channel' ? MessageCircle : p.kind === 'referral' ? UsersRound : TicketPercent;

  const parts = [promotionRewardText(p, t, formatMoney)];
  if (p.kind === 'channel') parts.push(t(`promotions.row.${channelKey('channelFirst', p.channels)}`));
  if (p.kind === 'referral') {
    parts.push(t('promotions.row.referral', { amount: formatMoney(Number(p.referrerRewardAmount) || 0) }));
  }
  if (p.minOrderAmount) {
    parts.push(t('promotions.row.minOrder', { amount: formatMoney(Number(p.minOrderAmount)) }));
  }
  if (p.status === 'ended' && p.endsAt) {
    parts.push(t('promotions.row.endedAt', { date: formatDate(p.endsAt) }));
  } else if (p.endsAt) {
    parts.push(t('promotions.row.until', { date: formatDate(p.endsAt) }));
  } else {
    parts.push(t('promotions.row.noEnd'));
  }

  return (
    <Link
      to={`/promotions/${p.id}`}
      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
    >
      <Icon className={cn('size-5 shrink-0', dimmed ? 'text-muted-foreground/60' : 'text-muted-foreground')} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-medium', dimmed && 'text-muted-foreground')}>
          {p.name}
          {p.code ? (
            <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{p.code}</span>
          ) : null}
        </p>
        <p className="truncate text-sm text-muted-foreground">{parts.join(' · ')}</p>
        <PromotionRowResult row={result} period={period} />
      </div>
      <div className="shrink-0 text-right">
        <p className={cn('text-sm', STATUS_TONE[p.status])}>{t(`promotions.status.${p.status}`)}</p>
        {/* Ishlatilmagani chapda davr bilan aytiladi — bu yerda takrorlanmaydi. */}
        {p.stats.orders ? (
          <p className="text-xs text-muted-foreground">
            {t('promotions.row.stats', { count: p.stats.orders, amount: formatMoney(p.stats.discountGiven) })}
          </p>
        ) : null}
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
    </Link>
  );
}
