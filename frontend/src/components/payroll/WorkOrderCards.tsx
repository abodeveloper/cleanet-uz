import { Link } from 'react-router-dom';
import { Clock3, Ruler, Users } from 'lucide-react';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { workDetailCalc, workDetailDims } from '@/components/payroll/work-detail-format';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import type { WorkOrderRef } from '@/modules/payroll';

const money = (v: number) => formatMoney(Math.round(v));

/**
 * «Ish haqi» qatori OCHILGANDA — shu yerning o'zida tafsilot jadvali:
 * buyurtma, ish (tur, xizmat, buyum, vaqt, ulush), o'lcham, hisob va
 * summa; pastida jami. Alohida oyna kerak emas. Qator hover'i ichki
 * jadvalga o'tmaydi — jadvalning o'z foni va chegarasi bor.
 */
export function WorkOrderCards({
  orders,
  links,
  statusLabel,
  footerLabel,
}: {
  orders: WorkOrderRef[];
  links: boolean;
  /** «Kutilmoqda»: buyurtma raqami ostida holati (nega hali yopilmagan). */
  statusLabel?: (status: string) => string;
  /** Jami qatori matni; berilmasa «N ta buyurtma yopildi». */
  footerLabel?: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits } = useLabels();
  const unitLabel = (u: string | null) =>
    u ? ((serviceUnits as Record<string, string>)[u] ?? u) : '';
  const hasShop = orders.some((o) => (o.details ?? []).some((d) => !!d.service));
  const total = orders.reduce((sum, o) => sum + o.amount, 0);
  const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground';

  return (
    <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[34rem] text-sm">
          <thead className="bg-muted/50">
            <tr className="border-b border-border/60">
              <th className={th}>{t('reports.workforce.order')}</th>
              <th className={th}>{t('payroll.statement.workDialog.work')}</th>
              {hasShop ? <th className={th}>{t('reports.workforce.dimensions')}</th> : null}
              <th className={cn(th, 'text-right')}>{t('payroll.statement.work.calc')}</th>
              <th className={cn(th, 'text-right')}>{t('reports.workforce.pay')}</th>
            </tr>
          </thead>
          {orders.map((o, oi) => {
            const details = o.details ?? [];
            return (
              <tbody
                key={o.id}
                className={cn(oi > 0 && 'border-t-2 border-border/60')}
              >
                {details.map((d, i) => {
                  const unit = unitLabel(d.unit);
                  const calc = workDetailCalc(d, unit);
                  const dims = d.service ? workDetailDims(d, t) : '';
                  const sharePct = Math.round(d.share * 1000) / 10;
                  return (
                    <tr
                      key={`${d.itemCode ?? d.role}-${i}`}
                      className={cn(i > 0 && 'border-t border-border/40')}
                    >
                      <td className="w-[1%] whitespace-nowrap px-3 py-2.5 align-top">
                        {i === 0 ? (
                          links ? (
                            <Link
                              to={`/orders/${o.id}`}
                              className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary hover:bg-primary/20"
                            >
                              #{o.number}
                            </Link>
                          ) : (
                            <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">
                              #{o.number}
                            </span>
                          )
                        ) : null}
                        {i === 0 && statusLabel && o.status ? (
                          <span className="mt-1 block text-[11px] text-muted-foreground">
                            {statusLabel(o.status)}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            {t(`payroll.statement.work.roles.${d.role}`)}
                          </span>
                          {d.service ? <span className="font-medium">{d.service}</span> : null}
                          {d.itemCode ? (
                            <span className="rounded bg-muted px-1.5 py-px font-mono text-[11px] text-muted-foreground">
                              {d.itemCode}
                            </span>
                          ) : null}
                        </div>
                        {d.completedAt || sharePct < 100 ? (
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                            {d.completedAt ? (
                              <span className="inline-flex items-center gap-1">
                                <Clock3 className="size-3" aria-hidden />
                                {formatDateTime(d.completedAt)}
                              </span>
                            ) : null}
                            {/* Ulush faqat jamoada ishlanganda — yolg'iz 100% shovqin. */}
                            {sharePct < 100 ? (
                              <span className="inline-flex items-center gap-1">
                                <Users className="size-3" aria-hidden />
                                {t('payroll.statement.workDialog.share', { pct: formatNumber(sharePct) })}
                              </span>
                            ) : null}
                          </div>
                        ) : null}
                      </td>
                      {hasShop ? (
                        <td className="whitespace-nowrap px-3 py-2.5 align-top text-muted-foreground">
                          {dims ? (
                            <span className="inline-flex items-center gap-1">
                              <Ruler className="size-3" aria-hidden />
                              {dims}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top text-xs tabular-nums text-muted-foreground">
                        {calc ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right align-top font-semibold tabular-nums">
                        {money(d.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            );
          })}
          <tfoot>
            <tr className="border-t border-border/70 bg-muted/40">
              <td colSpan={hasShop ? 4 : 3} className="px-3 py-2 text-xs font-medium text-muted-foreground">
                {footerLabel ?? t('payroll.statement.work.closedOrders', { count: orders.length })}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                {money(total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
