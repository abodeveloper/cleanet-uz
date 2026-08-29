import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { OrderNumberChip } from '@/components/reports/WorkLineCells';
import { PayAmountWithCalc } from '@/components/reports/PayAmountWithCalc';
import { formatPercentCalc } from '@/components/reports/pay-calc';
import {
  useOperatorDayOrders,
  type DateRangeParams,
  type OperatorDayOrder,
} from '@/modules/reports';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { TableEmpty } from '@/components/charts';
import { ShoppingBag } from 'lucide-react';

interface OperatorDayOrdersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string | 'me' | undefined;
  range: DateRangeParams;
  day: string | null;
  linkOrders?: boolean;
}

function OrdersTable({
  orders,
  linkOrders,
  onNavigate,
  showEarned,
  dateLabelKey,
}: {
  orders: OperatorDayOrder[];
  linkOrders: boolean;
  onNavigate: () => void;
  showEarned: boolean;
  dateLabelKey: string;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t('reports.workforce.order')}</TableHead>
          <TableHead>{t(dateLabelKey)}</TableHead>
          <TableHead>{t('common.fields.customer')}</TableHead>
          <TableHead>{t('common.fields.status')}</TableHead>
          <TableHead className="text-right">
            {t('myReports.operatorColRevenue')}
          </TableHead>
          {showEarned ? (
            <TableHead className="text-right">{t('myReports.earned')}</TableHead>
          ) : null}
        </TableRow>
      </TableHeader>
      <TableBody>
        {orders.map((o) => {
          const earned = Number(o.earned ?? 0);
          const calc = formatPercentCalc(o.totalAmount, o.percent, o.perOrder);
          return (
            <TableRow key={o.orderId}>
              <TableCell>
                <OrderNumberChip
                  orderId={o.orderId}
                  orderNumber={o.orderNumber}
                  link={linkOrders}
                  onNavigate={onNavigate}
                />
              </TableCell>
              <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                {formatDateTime(o.date)}
              </TableCell>
              <TableCell className="max-w-40">
                <div className="truncate font-medium">
                  {o.customerName || '—'}
                </div>
                {o.customerPhone ? (
                  <div className="truncate text-xs text-muted-foreground">
                    {o.customerPhone}
                  </div>
                ) : null}
              </TableCell>
              <TableCell>
                <Badge
                  variant="muted"
                  className={cn(
                    'font-normal',
                    o.status === 'cancelled' &&
                      'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400',
                  )}
                >
                  {t(`orderStatus.${o.status}`)}
                </Badge>
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatMoney(o.totalAmount)}
              </TableCell>
              {showEarned ? (
                <TableCell className="text-right">
                  {earned > 0 ? (
                    <PayAmountWithCalc earned={o.earned ?? '0'} calc={calc} />
                  ) : (
                    <span className="tabular-nums text-muted-foreground">—</span>
                  )}
                </TableCell>
              ) : null}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

export function OperatorDayOrdersDialog({
  open,
  onOpenChange,
  workerId,
  range,
  day,
  linkOrders = true,
}: OperatorDayOrdersDialogProps) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();

  const { data, isLoading, isError } = useOperatorDayOrders(
    workerId,
    range,
    open ? day : null,
  );

  const delivered = data?.delivered ?? [];
  const opened = data?.opened ?? [];
  const hasDelivered = delivered.length > 0;
  const hasOpened = opened.length > 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>
            {day
              ? t('reports.workforce.linesDayTitle', {
                  date: formatDate(day),
                })
              : t('myReports.operatorDayOrdersTitle')}
          </DialogTitle>
          <DialogDescription>
            {data
              ? t('myReports.operatorDayOrdersSub', {
                  count: data.deliveredCount ?? data.count,
                  total: formatMoney(data.totalAmount),
                  earned: formatMoney(data.totalEarned ?? 0),
                })
              : t('myReports.operatorDayOrdersHint')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-0 py-4">
          {isLoading ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : isError ? (
            <p className="px-6 py-10 text-center text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : !hasDelivered && !hasOpened ? (
            <TableEmpty label={t('reports.empty')} icon={ShoppingBag} />
          ) : (
            <>
              {hasDelivered ? (
                <section className="space-y-2">
                  <div className="px-6">
                    <p className="text-sm font-medium">
                      {t('myReports.operatorDayDeliveredTitle')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('myReports.operatorDayDeliveredHint')}
                    </p>
                  </div>
                  <OrdersTable
                    orders={delivered}
                    linkOrders={linkOrders}
                    onNavigate={() => onOpenChange(false)}
                    showEarned
                    dateLabelKey="reports.workforce.dateCompleted"
                  />
                </section>
              ) : null}

              {hasOpened ? (
                <section className="space-y-2">
                  <div className="px-6">
                    <p className="text-sm font-medium">
                      {t('myReports.operatorDayOpenedTitle')}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('myReports.operatorDayOpenedHint')}
                    </p>
                  </div>
                  <OrdersTable
                    orders={opened}
                    linkOrders={linkOrders}
                    onNavigate={() => onOpenChange(false)}
                    showEarned={false}
                    dateLabelKey="reports.workforce.dateCreated"
                  />
                </section>
              ) : null}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
