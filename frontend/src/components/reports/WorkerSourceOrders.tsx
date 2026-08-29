import { useState } from 'react';
import { SectionHeading } from '@/pages/dashboard/_components';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { DateRangeParams, SourceOrder } from '@/modules/reports';
import { cn, formatMoney } from '@/lib/utils';
import { PayAmountWithCalc } from '@/components/reports/PayAmountWithCalc';
import {
  formatPercentCalc,
  formatUnitCalc,
} from '@/components/reports/pay-calc';
import { OrderNumberChip } from '@/components/reports/WorkLineCells';
import { SourceOrderDetailDialog } from '@/components/reports/SourceOrderDetailDialog';
import {
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports/WorkerWorkLinesDialog';
import { TableEmpty } from '@/components/charts';
import { ShoppingBag } from 'lucide-react';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

interface WorkerSourceOrdersProps {
  totalEarned: string;
  orders: SourceOrder[];
  linkOrders?: boolean;
  /** Drill-down (buyumlar/ulush). Admin UUID yoki 'me'. */
  workerId?: string | 'me';
  range?: DateRangeParams;
}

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

export function WorkerSourceOrders({
  totalEarned,
  orders,
  linkOrders = true,
  workerId,
  range,
}: WorkerSourceOrdersProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits } = useLabels();
  const [summaryOrder, setSummaryOrder] = useState<SourceOrder | null>(null);
  const [linesFilter, setLinesFilter] = useState<WorkLinesFilter>(null);
  const canDrillItems = !!workerId && !!range;

  const openOrder = (o: SourceOrder) => {
    if (o.kind === 'service' && canDrillItems) {
      setLinesFilter({ orderId: o.orderId });
      return;
    }
    setSummaryOrder(o);
  };

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-center justify-between gap-3">
          <SectionHeading>{t('reports.workforce.sourceTitle')}</SectionHeading>
          {orders.length > 0 ? (
            <span className="text-sm font-semibold tabular-nums">
              {formatMoney(totalEarned)}
            </span>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('myPay.sourceHint')}
        </p>
      </div>
      <Card>
        <CardContent className="p-0">
          {orders.length === 0 ? (
            <TableEmpty label={t('reports.empty')} icon={ShoppingBag} />
          ) : (
            <div className="max-h-96 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.order')}
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.dateEarned')}
                    </TableHead>
                    <TableHead className="h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.work')}
                    </TableHead>
                    <TableHead className="h-10 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.pay')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((o) => (
                    <TableRow
                      key={`${o.orderId}-${o.kind}`}
                      className={cn(
                        'cursor-pointer transition-colors hover:bg-muted/40',
                      )}
                      onClick={() => openOrder(o)}
                      title={t('reports.workforce.rowHint')}
                    >
                      <TableCell
                        className="py-2.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <OrderNumberChip
                          orderId={o.orderId}
                          orderNumber={o.orderNumber}
                          link={linkOrders}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap py-2.5 text-xs tabular-nums text-muted-foreground">
                        {formatDateTime(o.date)}
                      </TableCell>
                      <TableCell className="py-2.5 text-sm font-medium">
                        {o.kind === 'service'
                          ? t('reports.workforce.srcService', {
                              count: o.count,
                            })
                          : t(`reports.workforce.src_${o.kind}`)}
                      </TableCell>
                      <TableCell className="py-2.5">
                        <PayAmountWithCalc
                          earned={o.earned}
                          calc={orderCalc(o, serviceUnits)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <SourceOrderDetailDialog
        order={summaryOrder}
        open={!!summaryOrder}
        onOpenChange={(open) => {
          if (!open) setSummaryOrder(null);
        }}
        linkOrders={linkOrders}
      />

      {canDrillItems ? (
        <WorkerWorkLinesDialog
          open={!!linesFilter}
          onOpenChange={(open) => {
            if (!open) setLinesFilter(null);
          }}
          workerId={workerId}
          range={range!}
          filter={linesFilter}
          linkOrders={linkOrders}
        />
      ) : null}
    </div>
  );
}
