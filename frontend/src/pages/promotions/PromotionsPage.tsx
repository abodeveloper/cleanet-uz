import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight, MessageCircle, Plus, TicketPercent, UsersRound } from 'lucide-react';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  promotionRewardText,
  usePromotionReport,
  usePromotions,
  type Promotion,
  type PromotionReport,
  type PromotionReportRow,
} from '@/modules/promotions';
import { promotionAttention, type PromotionAttention } from './promotion-attention';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';
import { channelKey } from './promotion-templates';

/** Ishlayotganlar tepada; qolgani pastda yopiq turadi. */
const LIVE = new Set<Promotion['status']>(['active', 'scheduled']);

/**
 * «Aksiyalar» (rahbar 2026-12-03 chizmani ma'qulladi): tepada bu oyning bitta
 * qatori, keyin «E'tibor bering» — har band o'z tugmasi bilan, keyin
 * ishlayotgan aksiyalar, tugagan va to'xtatilganlari pastda yopiq.
 * Qatorda BITTA natija: ishlayotganida bu oy, tugaganida jami. Rejected:
 * ikkala raqam bir qatorda (chapda «bu oy», o'ngda «jami») — bir-biriga zid
 * ko'rinardi. Davr tanlash va manbalar aksiyaning o'z sahifasida bo'ladi.
 */
export function PromotionsPage() {
  const { t } = useTranslation();
  const list = usePromotions();
  const report = usePromotionReport('thisMonth');
  const rows = list.data ?? [];
  const [showEnded, setShowEnded] = useState(false);

  const resultOf = new Map((report.data?.rows ?? []).map((r) => [r.promotionId, r]));
  const live = rows.filter((p) => LIVE.has(p.status));
  const ended = rows.filter((p) => !LIVE.has(p.status));
  const attention = promotionAttention(rows, new Date());

  return (
    <div className="space-y-5">
      <PageHeader
        icon={TicketPercent}
        title={t('promotions.title')}
        description={t('promotions.description')}
        meta={rows.length ? <MonthLine report={report.data} /> : undefined}
        action={
          rows.length ? (
            <Button asChild>
              <Link to="/promotions/new">
                <Plus className="size-4" />
                {t('promotions.new')}
              </Link>
            </Button>
          ) : undefined
        }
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
          {attention.length ? <AttentionCard items={attention} /> : null}

          <section className="space-y-2">
            <h2 className="text-sm text-muted-foreground">{t('promotions.list.live', { count: live.length })}</h2>
            {live.length ? (
              <Card className="divide-y divide-border overflow-hidden p-0">
                {live.map((p) => (
                  <PromotionRow key={p.id} promotion={p} month={resultOf.get(p.id)} />
                ))}
              </Card>
            ) : (
              <Card className="p-4 text-sm text-muted-foreground">{t('promotions.list.noneLive')}</Card>
            )}
          </section>

          {ended.length ? (
            <section className="space-y-2">
              <button
                type="button"
                onClick={() => setShowEnded((v) => !v)}
                aria-expanded={showEnded}
                className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
              >
                <ChevronDown className={cn('size-4 transition-transform', !showEnded && '-rotate-90')} />
                {t('promotions.list.ended', { count: ended.length })}
              </button>
              {showEnded ? (
                <Card className="divide-y divide-border overflow-hidden p-0">
                  {ended.map((p) => (
                    <PromotionRow key={p.id} promotion={p} month={undefined} />
                  ))}
                </Card>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Sarlavha ostidagi bitta qator: bu oy aksiyalar nima berdi. */
function MonthLine({ report }: { report: PromotionReport | undefined }) {
  const { t } = useTranslation();
  const totals = report?.totals;
  if (!totals) return null;
  // Sarlavhadagi xulosa — mayda meta emas, o'qiladigan matn.
  const cls = 'text-sm text-foreground';
  if (totals.orders === 0) return <span className={cls}>{t('promotions.list.monthNone')}</span>;
  const parts = [t('promotions.list.monthOrders', { count: totals.orders })];
  if (totals.newCustomers) parts.push(t('promotions.list.monthNew', { count: totals.newCustomers }));
  parts.push(t('promotions.list.monthDiscount', { amount: formatMoney(totals.discount) }));
  // Tushum faqat server yuborsa (rahbar va menejer) — boshqa rolda «0» deb yolg'on aytilmaydi.
  if (totals.revenue != null) parts.push(t('promotions.list.monthRevenue', { amount: formatMoney(totals.revenue) }));
  return <span className={cls}>{parts.join(' · ')}</span>;
}

/**
 * «E'tibor bering»: har band — jumla va bitta tugma. SMS va e'lon bo'limlari
 * faqat rahbarga ochiq (`role-access.ts`); boshqa rolda tugma aksiyani ochadi.
 */
function AttentionCard({ items }: { items: PromotionAttention[] }) {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const k = 'promotions.attention';

  const line = (a: PromotionAttention) => {
    const p = a.promotion;
    const name = p.code ?? p.name;
    if (a.kind === 'ending') {
      const when = a.daysLeft === 0 ? t(`${k}.today`) : a.daysLeft === 1 ? t(`${k}.tomorrow`) : t(`${k}.inDays`, { count: a.daysLeft });
      return { text: t(`${k}.ending`, { name: p.name, when }), action: t(`${k}.extend`), to: `/promotions/${p.id}` };
    }
    if (a.kind === 'limitNear') {
      return { text: t(`${k}.limitNear`, { name: p.name, count: a.left }), action: t(`${k}.raiseLimit`), to: `/promotions/${p.id}` };
    }
    const text = `${t(a.never ? `${k}.neverUsed` : `${k}.notUsedSince`, { name, count: a.weeks })} ${t(`${k}.unknownCode`)}`;
    return isOwner
      ? { text, action: t(`${k}.sendSms`), to: '/promo-sms?tab=texts' }
      : { text, action: t(`${k}.open`), to: `/promotions/${p.id}` };
  };

  return (
    <Card className="p-0">
      <h2 className="px-4 pb-2 pt-3.5 text-base font-semibold sm:px-5">{t(`${k}.title`)}</h2>
      <ul className="divide-y divide-border border-t border-border">
        {items.map((a) => {
          const { text, action, to } = line(a);
          return (
            <li key={`${a.kind}-${a.promotion.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
              <p className="min-w-0 flex-1 text-sm">{text}</p>
              <Button asChild variant="outline" size="sm" className="shrink-0">
                <Link to={to}>{action}</Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function PromotionRow({ promotion: p, month }: { promotion: Promotion; month: PromotionReportRow | undefined }) {
  const { t } = useTranslation();
  const { formatDateAbsolute: formatDate } = useFormatDate();
  const live = LIVE.has(p.status);
  const Icon = p.kind === 'channel' ? MessageCircle : p.kind === 'referral' ? UsersRound : TicketPercent;

  // Mijoz nima oladi — so'z bilan, keyin muddat.
  const parts = [promotionRewardText(p, t, formatMoney)];
  if (p.kind === 'channel') parts.push(t(`promotions.row.${channelKey('channelFirst', p.channels)}`));
  if (p.kind === 'referral') {
    parts.push(t('promotions.row.referral', { amount: formatMoney(Number(p.referrerRewardAmount) || 0) }));
  }
  if (p.minOrderAmount) parts.push(t('promotions.row.minOrder', { amount: formatMoney(Number(p.minOrderAmount)) }));
  if (p.status === 'scheduled' && p.startsAt) parts.push(t('promotions.row.from', { date: formatDate(p.startsAt) }));
  if (p.status === 'ended' && p.endsAt) parts.push(t('promotions.row.endedAt', { date: formatDate(p.endsAt) }));
  else if (p.endsAt) parts.push(t('promotions.row.until', { date: formatDate(p.endsAt) }));
  else parts.push(t('promotions.row.noEnd'));

  return (
    <Link to={`/promotions/${p.id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5">
      <Icon className={cn('size-5 shrink-0', live ? 'text-muted-foreground' : 'text-muted-foreground/60')} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-sm font-medium', !live && 'text-muted-foreground')}>
          {p.name}
          {p.code ? <span className="ml-2 font-mono text-xs font-normal text-muted-foreground">{p.code}</span> : null}
        </p>
        <p className="text-sm text-muted-foreground sm:truncate">{parts.join(' · ')}</p>
        {/* Telefonda natija matn ostida — o'ng ustun nomni siqib qo'yardi. */}
        <div className="mt-1 sm:hidden">
          <RowResult promotion={p} month={month} inline />
        </div>
      </div>
      <div className="hidden shrink-0 text-right sm:block">
        <RowResult promotion={p} month={month} />
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
    </Link>
  );
}

/**
 * Qatordagi yagona natija. Ishlayotganida — bu oy; boshlanmagani va
 * tugaganida — holat so'zi va jami (o'tgan aksiyaning «bu oy»i doim 0).
 */
function RowResult({
  promotion: p,
  month,
  inline = false,
}: {
  promotion: Promotion;
  month: PromotionReportRow | undefined;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const k = 'promotions.list';
  // Telefonda ikki qator bitta qatorga: «5 ta buyurtma · bu oy».
  const wrap = inline ? 'flex flex-wrap items-baseline gap-x-1.5' : undefined;
  if (p.status === 'active') {
    if (!month?.orders) return <p className="text-sm text-muted-foreground">{t(`${k}.monthUnused`)}</p>;
    return (
      <div className={wrap}>
        <p className="text-sm font-medium">{t(`${k}.orders`, { count: month.orders })}</p>
        <p className="text-xs text-muted-foreground">
          {month.newCustomers ? t(`${k}.thisMonthNew`, { count: month.newCustomers }) : t(`${k}.thisMonth`)}
        </p>
      </div>
    );
  }
  return (
    <div className={wrap}>
      <p className={cn('text-sm', p.status === 'scheduled' ? 'text-sky-700 dark:text-sky-400' : 'text-muted-foreground')}>
        {t(`promotions.status.${p.status}`)}
      </p>
      {p.stats.orders ? (
        <p className="text-xs text-muted-foreground">{t(`${k}.total`, { count: p.stats.orders })}</p>
      ) : null}
    </div>
  );
}
