import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, Coins, Plus, ShoppingBag, TicketPercent } from 'lucide-react';
import { FactColumn, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useBonusProgram, useBonusSummary } from '@/modules/bonus';
import { usePromotionReport, usePromotions, type PromotionReport } from '@/modules/promotions';
import { EndedPromotions } from './EndedPromotions';
import { LoadFailed } from './LoadFailed';
import { sortLivePromotions } from './promotion-attention';
import { LIVE_STATUSES } from './promotion-look';
import { PromotionCard } from './PromotionCard';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';

/**
 * «Aksiyalar» (rahbar A variantni tanladi, 2026-12-24): tepada bitta karta — bu
 * oy buyurtma, berilgan chegirma, bonus dasturi; keyin ishlayotgan va rejadagi
 * aksiyalar kupon kartalarda; tugaganlari jami natijasi bilan jadvalda.
 * Kartada BITTA davr: ishlayotganida bu oy, tugaganida jami (2026-12-03 qarori:
 * ikkalasi yonma-yon bir-biriga zid ko'rinardi).
 */
export function PromotionsPage() {
  const { t } = useTranslation();
  const list = usePromotions();
  const report = usePromotionReport('thisMonth');
  const rows = list.data ?? [];
  const now = new Date();

  const resultOf = new Map((report.data?.rows ?? []).map((r) => [r.promotionId, r]));
  const live = sortLivePromotions(rows.filter((p) => LIVE_STATUSES.has(p.status)), now);
  const ended = rows.filter((p) => !LIVE_STATUSES.has(p.status));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={TicketPercent}
        title={t('promotions.title')}
        description={t('promotions.description')}
        primary={rows.length ? { label: t('promotions.new'), shortLabel: t('common.actions.new'), icon: Plus, to: '/promotions/new' } : null}
      />
      {list.isLoading ? (
        <LoadingState />
      ) : !list.data ? (
        // So'rov yiqildi: «birinchi aksiyani oching» deyish aksiyalar o'chib
        // ketgandek ko'rsatardi.
        <LoadFailed onRetry={() => void list.refetch()} busy={list.isFetching} />
      ) : rows.length === 0 ? (
        // Bo'sh ro'yxat — bitta tugma emas, darhol tayyor aksiyalar.
        <>
          <div className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">{t('promotions.empty.title')}</h2>
              <p className="text-sm text-muted-foreground">{t('promotions.templates.hint')}</p>
            </div>
            <PromotionTemplatePicker promotions={rows} />
          </div>
          <Overview report={undefined} />
        </>
      ) : (
        <>
          <Overview report={report.data} />
          <Section id="promotions-live" title={t('promotions.list.liveTitle')}>
            {live.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {live.map((p) => (
                  <PromotionCard key={p.id} promotion={p} month={resultOf.get(p.id)} monthKnown={!!report.data} now={now} />
                ))}
              </div>
            ) : (
              <Card className="p-5 text-sm text-muted-foreground">{t('promotions.list.noneLive')}</Card>
            )}
          </Section>
          {ended.length ? (
            <Section id="promotions-ended" title={t('promotions.list.endedTitle')}>
              <EndedPromotions promotions={ended} />
            </Section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="space-y-3" aria-labelledby={id}>
      <h2 id={id} className="px-1 text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Tepa karta: bu oygi natija va bonus dasturi. Tushum faqat server yuborsa
 * (rahbar va menejer) — boshqa rolda «0» deb yolg'on aytilmaydi. Bonus o'chiq
 * bo'lsa nima berishi bir gapda.
 */
function Overview({ report }: { report: PromotionReport | undefined }) {
  const { t } = useTranslation();
  const program = useBonusProgram();
  const on = !!program.data?.enabled;
  const summary = useBonusSummary(on);
  const k = 'promotions.overview';
  const m = report?.totals;
  if (!m && !program.data) return null;
  const columns = (m ? 2 : 0) + (program.data ? 1 : 0);
  return (
    <Card className="@container overflow-hidden py-0">
      <div
        className={cn(
          'divide-y divide-border/60 @4xl:grid @4xl:divide-x @4xl:divide-y-0',
          columns === 3 ? '@4xl:grid-cols-3' : columns === 2 ? '@4xl:grid-cols-2' : null,
        )}
      >
        {m ? (
          <>
            <FactColumn
              icon={ShoppingBag}
              label={t(`${k}.orders`)}
              value={t('promotions.list.orders', { count: formatNumber(m.orders) })}
              hint={
                !m.orders
                  ? null
                  : m.newCustomers
                    ? t(`${k}.newSome`, { count: formatNumber(m.newCustomers) })
                    : t(`${k}.newNone`)
              }
            />
            <FactColumn
              icon={Banknote}
              label={t(`${k}.discount`)}
              value={formatMoney(m.discount)}
              hint={m.orders && m.revenue != null ? t(`${k}.revenue`, { amount: formatMoney(m.revenue) }) : null}
            />
          </>
        ) : null}
        {program.data ? (
          <FactColumn
            icon={Coins}
            label={on ? t(`${k}.bonusOn`) : t('bonus.program.title')}
            value={on ? (summary.data ? formatMoney(summary.data.outstanding) : '…') : t('bonus.program.stateOff')}
            hint={
              on
                ? summary.data
                  ? t(`${k}.bonusHint`, { count: formatNumber(summary.data.customers) })
                  : null
                : t(`${k}.bonusOff`)
            }
            action={
              <Button asChild variant="outline" size="sm">
                <Link to="/promotions/bonus">{t('promotions.attention.open')}</Link>
              </Button>
            }
          />
        ) : null}
      </div>
    </Card>
  );
}
