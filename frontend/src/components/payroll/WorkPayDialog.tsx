import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatMoney, formatNumber } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { workDetailFormula, type WorkOrderRef } from '@/modules/payroll';

const money = (v: number) => formatMoney(Math.round(v));

export interface WorkPayDialogData {
  title: string;
  hint: string;
  orders: WorkOrderRef[];
  /** Kunlik tarif bo'yicha shu kungi haq. */
  dailyBase?: number;
}

/**
 * «Qanday hisoblandi» — ish haqi qatorining tafsiloti. Har buyum bo'yicha
 * nima qilingani va formula: «6 m² × 2 500 so'm = 15 000», jamoada
 * «× 50% ulush», foizda «280 000 so'm × 5%». Foydalanuvchi statistikadagi
 * kabi «qanchadan hisoblangan»ni so'ragan — qatorning o'zi faqat natijani
 * aytardi.
 */
export function WorkPayDialog({
  data,
  onOpenChange,
  links,
}: {
  data: WorkPayDialogData | null;
  onOpenChange: (open: boolean) => void;
  links: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const fmt = {
    money,
    number: (v: number) => formatNumber(v),
    unitLabel: (u: string) => (serviceUnits as Record<string, string>)[u] ?? u,
    share: (pct: number) => t('payroll.statement.workDialog.share', { pct: formatNumber(pct) }),
  };
  const total =
    (data?.dailyBase ?? 0) + (data?.orders.reduce((s, o) => s + o.amount, 0) ?? 0);

  return (
    <Dialog open={data !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{data?.title}</DialogTitle>
          <DialogDescription>{data?.hint}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {(data?.dailyBase ?? 0) > 0 ? (
            <div className="flex items-baseline justify-between gap-3 rounded-lg bg-muted/40 px-3 py-2 text-sm">
              <span>{t('payroll.statement.work.dailyBase')}</span>
              <span className="font-medium tabular-nums">{money(data!.dailyBase!)}</span>
            </div>
          ) : null}
          {data?.orders.map((o) => (
            <section key={o.id} className="overflow-hidden rounded-lg border border-border/60">
              <div className="flex items-baseline justify-between gap-3 bg-muted/30 px-3 py-2 text-sm">
                {links ? (
                  <Link to={`/orders/${o.id}`} className="font-semibold hover:underline">
                    #{o.number}
                  </Link>
                ) : (
                  <span className="font-semibold">#{o.number}</span>
                )}
                <span className="font-semibold tabular-nums">{money(o.amount)}</span>
              </div>
              <ul className="divide-y divide-border/40">
                {(o.details ?? []).map((d, i) => (
                  <li
                    key={`${d.itemCode ?? d.role}-${i}`}
                    className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 px-3 py-2 text-xs sm:grid-cols-[1fr_auto_auto]"
                  >
                    <span className="min-w-0 text-foreground/85">
                      <span className="font-medium">
                        {t(`payroll.statement.work.roles.${d.role}`)}
                      </span>
                      {d.service ? ` · ${d.service}` : ''}
                      {d.itemCode ? (
                        <span className="text-muted-foreground"> · {d.itemCode}</span>
                      ) : null}
                      {!d.service && d.base != null ? (
                        <span className="text-muted-foreground">
                          {' · '}
                          {t('payroll.statement.workDialog.orderTotal')}
                        </span>
                      ) : null}
                    </span>
                    <span className="order-3 col-span-2 tabular-nums text-muted-foreground sm:order-none sm:col-span-1 sm:text-right">
                      {workDetailFormula(d, fmt)}
                    </span>
                    <span className="text-right font-medium tabular-nums">{money(d.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-border pt-3 text-sm font-semibold">
            <span>{t('payroll.statement.workDialog.total')}</span>
            <span className="tabular-nums">{money(total)}</span>
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
