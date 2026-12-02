import { segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import {
  PROMOTION_REPORT_PERIODS,
  type Promotion,
  type PromotionReport,
  type PromotionReportPeriod,
  type PromotionReportRow,
} from '@/modules/promotions';

/**
 * «Aksiyalar nima berdi?» — XULOSA so'z bilan, raqamlar uning ichida.
 * Tushum faqat server yuborsa (rahbar va menejer) — boshqa rolda jumla
 * chegirma bilan tugaydi, «0 so'm» deb yolg'on aytilmaydi.
 */
export function PromotionReportCard({
  report,
  promotions,
  period,
  onPeriod,
}: {
  report: PromotionReport | undefined;
  promotions: Promotion[];
  period: PromotionReportPeriod;
  onPeriod: (p: PromotionReportPeriod) => void;
}) {
  const { t } = useTranslation();
  const k = 'promotions.report';
  const totals = report?.totals;
  const top = report?.rows.reduce<PromotionReportRow | null>(
    (best, r) => (r.orders > (best?.orders ?? 0) ? r : best),
    null,
  );
  const topName = top ? promotions.find((p) => p.id === top.promotionId)?.name : null;

  let verdict: string | null = null;
  if (totals) {
    if (totals.orders === 0) {
      verdict = t(`${k}.verdict.none`, { period: t(`${k}.when.${period}`) });
    } else {
      const head = t(`${k}.verdict.orders`, { period: t(`${k}.when.${period}`), count: totals.orders });
      const fresh = totals.newCustomers
        ? t(`${k}.verdict.newSome`, { count: totals.newCustomers })
        : t(`${k}.verdict.newNone`);
      const money = t(`${k}.verdict.discount`, { amount: formatMoney(totals.discount) });
      const revenue =
        totals.revenue != null ? t(`${k}.verdict.revenue`, { amount: formatMoney(totals.revenue) }) : null;
      verdict = `${head}, ${fresh}. ${money}${revenue ? `, ${revenue}` : ''}.`;
    }
  }

  return (
    <Card className="space-y-2 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{t(`${k}.question`)}</h2>
        <Tabs value={period} onValueChange={(v) => onPeriod(v as PromotionReportPeriod)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {PROMOTION_REPORT_PERIODS.map((p) => (
                <TabsTrigger key={p} value={p} className={segmentTabsTrigger}>
                  {t(`${k}.tab.${p}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      </div>
      {verdict ? <p className="text-[15px] font-medium leading-relaxed">{verdict}</p> : null}
      <p className="text-xs text-muted-foreground">
        {top && topName ? `${t(`${k}.top`, { name: topName, count: top.orders })} ` : ''}
        {t(`${k}.cancelledExcluded`)}
      </p>
    </Card>
  );
}

/** Aksiya qatoridagi davr natijasi (ostida manba belgilari). */
export function PromotionRowResult({
  row,
  period,
}: {
  row: PromotionReportRow | undefined;
  period: PromotionReportPeriod;
}) {
  const { t } = useTranslation();
  const k = 'promotions.report';
  const when = t(`${k}.when.${period}`);
  if (!row || row.orders === 0) {
    return (
      <>
        <p className="mt-1 text-sm text-muted-foreground">{t(`${k}.row.unused`, { period: when })}</p>
        {row?.lost ? <p className="text-xs text-muted-foreground">{t(`${k}.row.lost`, { count: row.lost })}</p> : null}
      </>
    );
  }
  const parts = [
    row.newCustomers ? t(`${k}.row.new`, { count: row.newCustomers }) : null,
    t(`${k}.row.discount`, { amount: formatMoney(row.discount) }),
    row.revenue != null ? t(`${k}.row.revenue`, { amount: formatMoney(row.revenue) }) : null,
  ].filter(Boolean);
  const sources = (['operator', 'bot', 'app', 'sms'] as const).filter((s) => row.sources[s] > 0);
  return (
    <>
      <p className="mt-1 text-sm">
        <span className="font-medium">{t(`${k}.row.orders`, { period: when, count: row.orders })}</span>
        {parts.length ? <span className="text-muted-foreground"> · {parts.join(' · ')}</span> : null}
      </p>
      {sources.length ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {sources.map((s) => (
            <span key={s} className="rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
              {t(`${k}.source.${s}`, { count: row.sources[s] })}
            </span>
          ))}
        </div>
      ) : null}
      {row.lost ? <p className="mt-1 text-xs text-muted-foreground">{t(`${k}.row.lost`, { count: row.lost })}</p> : null}
    </>
  );
}
