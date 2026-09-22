import { Link } from 'react-router-dom';
import { Clock3, Ruler, Users } from 'lucide-react';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { workDetailCalc, workDetailDims } from '@/components/payroll/work-detail-format';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import type { WorkOrderRef } from '@/modules/payroll';

const money = (v: number) => formatMoney(Math.round(v));

/**
 * «Ish haqi» qatori OCHILGANDA — har buyurtma alohida kartochka, ichida
 * har ish o'z qatorida: ish turi, xizmat, buyum, o'lcham, ulush, vaqt va
 * formula. Ilgari bu yerda qisqa jadval turardi va hisobni ko'rish uchun
 * yana «Qanday hisoblandi» oynasini ochish kerak edi — foydalanuvchi
 * «ochilganda tafsilot shu yerda chiqsin» degan.
 */
export function WorkOrderCards({
  orders,
  links,
}: {
  orders: WorkOrderRef[];
  links: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits } = useLabels();
  const unitLabel = (u: string | null) =>
    u ? ((serviceUnits as Record<string, string>)[u] ?? u) : '';

  return (
    <div className="space-y-2">
      {orders.map((o) => (
        <div
          key={o.id}
          className="overflow-hidden rounded-xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/50 bg-muted/30 px-3.5 py-2">
            {links ? (
              <Link
                to={`/orders/${o.id}`}
                className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-primary hover:bg-primary/15"
              >
                {t('payroll.statement.work.orderLabel', { n: o.number })}
              </Link>
            ) : (
              <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums">
                {t('payroll.statement.work.orderLabel', { n: o.number })}
              </span>
            )}
            <span className="text-sm font-semibold tabular-nums">{money(o.amount)}</span>
          </div>

          <ul className="divide-y divide-border/40">
            {(o.details ?? []).map((d, i) => {
              const unit = unitLabel(d.unit);
              const calc = workDetailCalc(d, unit);
              const dims = d.service ? workDetailDims(d, t) : '';
              const sharePct = Math.round(d.share * 1000) / 10;
              return (
                <li
                  key={`${d.itemCode ?? d.role}-${i}`}
                  className="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                        {t(`payroll.statement.work.roles.${d.role}`)}
                      </span>
                      {d.service ? (
                        <span className="text-sm font-medium">{d.service}</span>
                      ) : null}
                      {d.itemCode ? (
                        <span className="rounded bg-muted px-1.5 py-px font-mono text-[11px] text-muted-foreground">
                          {d.itemCode}
                        </span>
                      ) : null}
                    </div>
                    {d.service ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        {dims ? (
                          <span className="inline-flex items-center gap-1">
                            <Ruler className="size-3" aria-hidden />
                            {dims}
                          </span>
                        ) : null}
                        {/* Ulush faqat jamoada ishlanganda — yolg'iz 100% shovqin. */}
                        {sharePct < 100 ? (
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" aria-hidden />
                            {t('payroll.statement.workDialog.share', { pct: formatNumber(sharePct) })}
                          </span>
                        ) : null}
                        {d.completedAt ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock3 className="size-3" aria-hidden />
                            {formatDateTime(d.completedAt)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-baseline justify-between gap-3 sm:flex-col sm:items-end sm:gap-0.5">
                    {calc ? (
                      <span className={cn('text-xs tabular-nums text-muted-foreground')}>{calc}</span>
                    ) : (
                      <span />
                    )}
                    <span className="text-sm font-semibold tabular-nums">{money(d.amount)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
