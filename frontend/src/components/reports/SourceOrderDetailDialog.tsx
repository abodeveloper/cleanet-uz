import { type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { SourceOrder } from '@/modules/reports';
import { formatMoney, formatNumber } from '@/lib/utils';
import { PayAmountWithCalc } from '@/components/reports/PayAmountWithCalc';
import {
  formatPercentCalc,
  formatUnitCalc,
} from '@/components/reports/pay-calc';
import { OrderNumberChip } from '@/components/reports/WorkLineCells';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

function orderCalc(
  o: SourceOrder,
  serviceUnits: Record<string, string>,
): string | null {
  if (o.kind === 'service') {
    if (o.count !== 1 || o.unitRate == null) return null;
    const unit = o.unitType ? serviceUnits[o.unitType] ?? '' : '';
    return formatUnitCalc(o.measure, o.unitRate, unit);
  }
  return formatPercentCalc(o.baseAmount, o.percent, o.perOrder);
}

/** Buyurtma manbasi — batafsil modal (ish statistikasidagi kabi). */
export function SourceOrderDetailDialog({
  order,
  open,
  onOpenChange,
  linkOrders = true,
}: {
  order: SourceOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  linkOrders?: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits } = useLabels();

  if (!order) return null;

  const unit = order.unitType ? serviceUnits[order.unitType] ?? '' : '';
  const workLabel =
    order.kind === 'service'
      ? t('reports.workforce.srcService', { count: order.count })
      : t(`reports.workforce.src_${order.kind}`);
  const calc = orderCalc(order, serviceUnits);

  const rows: { label: string; value: ReactNode }[] = [
    {
      label: t('reports.workforce.order'),
      value: (
        <OrderNumberChip
          orderId={order.orderId}
          orderNumber={order.orderNumber}
          link={linkOrders}
          onNavigate={() => onOpenChange(false)}
        />
      ),
    },
    {
      label: t('reports.workforce.dateEarned'),
      value: (
        <span className="tabular-nums text-muted-foreground">
          {formatDateTime(order.date)}
        </span>
      ),
    },
    {
      label: t('reports.workforce.work'),
      value: <span className="font-medium">{workLabel}</span>,
    },
  ];

  if (order.kind === 'service') {
    if (order.measure != null) {
      rows.push({
        label: t('reports.workforce.yourVolume'),
        value: (
          <span className="tabular-nums">
            <span className="font-medium">{formatNumber(order.measure)}</span>
            {unit ? (
              <span className="ml-1 text-xs text-muted-foreground">{unit}</span>
            ) : null}
          </span>
        ),
      });
    }
    if (order.unitRate != null) {
      rows.push({
        label: t('myPay.detailRate'),
        value: (
          <span className="font-semibold tabular-nums">
            {formatMoney(order.unitRate)}
            {unit ? (
              <span className="ml-0.5 text-xs font-normal text-muted-foreground">
                /{unit}
              </span>
            ) : null}
          </span>
        ),
      });
    }
  } else {
    if (order.baseAmount != null) {
      rows.push({
        label: t('myPay.detailBaseAmount'),
        value: (
          <span className="font-medium tabular-nums">
            {formatMoney(order.baseAmount)}
          </span>
        ),
      });
    }
    if (order.percent != null && order.percent > 0) {
      rows.push({
        label: t('myPay.detailPercent'),
        value: <span className="font-medium tabular-nums">{order.percent}%</span>,
      });
    }
    if (order.perOrder != null && Number(order.perOrder) > 0) {
      rows.push({
        label: t('myPay.detailPerOrder'),
        value: (
          <span className="font-medium tabular-nums">
            {formatMoney(order.perOrder)}
          </span>
        ),
      });
    }
  }

  rows.push({
    label: t('reports.workforce.pay'),
    value: <PayAmountWithCalc earned={order.earned} calc={calc} />,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="space-y-1.5 border-b border-border px-4 py-4 sm:px-6">
          <DialogTitle>
            {t('myPay.sourceDetailTitle', { n: order.orderNumber })}
          </DialogTitle>
          <DialogDescription>{t('myPay.sourceDetailHint')}</DialogDescription>
        </DialogHeader>

        <div className="-mx-0 max-h-[min(70vh,calc(100dvh-12rem))] space-y-0 overflow-y-auto px-4 py-2 sm:px-6">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-4 border-b border-border/50 py-3 last:border-0"
            >
              <span className="text-sm text-muted-foreground">{row.label}</span>
              <div className="min-w-0 text-right text-sm">{row.value}</div>
            </div>
          ))}
        </div>

        {linkOrders ? (
          <div className="border-t border-border px-4 py-3 sm:px-6">
            <Button variant="outline" className="w-full" asChild>
              <Link
                to={`/orders/${order.orderId}`}
                onClick={() => onOpenChange(false)}
              >
                {t('myPay.openOrder')}
                <ExternalLink className="size-4" />
              </Link>
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
