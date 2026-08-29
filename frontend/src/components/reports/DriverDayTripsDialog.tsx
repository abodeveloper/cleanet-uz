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
  useDriverDayTrips,
  type DateRangeParams,
} from '@/modules/reports';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { TableEmpty } from '@/components/charts';
import { Truck } from 'lucide-react';

interface DriverDayTripsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string | 'me' | undefined;
  range: DateRangeParams;
  day: string | null;
  linkOrders?: boolean;
}

export function DriverDayTripsDialog({
  open,
  onOpenChange,
  workerId,
  range,
  day,
  linkOrders = true,
}: DriverDayTripsDialogProps) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();

  const { data, isLoading, isError } = useDriverDayTrips(
    workerId,
    range,
    open ? day : null,
  );

  const trips = data?.trips ?? [];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="shrink-0 border-b px-6 py-4">
          <DialogTitle>
            {day
              ? t('reports.workforce.linesDayTitle', {
                  date: formatDate(day),
                })
              : t('myReports.driverDayTripsTitle')}
          </DialogTitle>
          <DialogDescription>
            {data
              ? t('myReports.driverDayTripsSub', {
                  count: data.count,
                  pickups: data.pickups,
                  deliveries: data.deliveries,
                  earned: formatMoney(data.totalEarned),
                })
              : t('reports.workforce.rowHint')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {isLoading ? (
            <p className="px-6 py-10 text-center text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : isError ? (
            <p className="px-6 py-10 text-center text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : trips.length === 0 ? (
            <TableEmpty label={t('reports.empty')} icon={Truck} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('reports.workforce.order')}</TableHead>
                  <TableHead>{t('reports.workforce.dateTrip')}</TableHead>
                  <TableHead>{t('myReports.driverTripKind')}</TableHead>
                  <TableHead>{t('common.fields.customer')}</TableHead>
                  <TableHead className="text-right">
                    {t('myReports.earned')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {trips.map((trip) => {
                  const earned = Number(trip.earned ?? 0);
                  const calc = formatPercentCalc(
                    trip.totalAmount,
                    trip.percent,
                    null,
                  );
                  return (
                    <TableRow key={`${trip.kind}-${trip.orderId}`}>
                      <TableCell>
                        <OrderNumberChip
                          orderId={trip.orderId}
                          orderNumber={trip.orderNumber}
                          link={linkOrders}
                          onNavigate={() => onOpenChange(false)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {formatDateTime(trip.date)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="muted"
                          className={cn(
                            'font-normal',
                            trip.kind === 'pickup'
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400'
                              : 'bg-primary/10 text-primary',
                          )}
                        >
                          {t(`reports.workforce.src_${trip.kind}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-40">
                        <div className="truncate font-medium">
                          {trip.customerName || '—'}
                        </div>
                        {trip.customerPhone ? (
                          <div className="truncate text-xs text-muted-foreground">
                            {trip.customerPhone}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        {earned > 0 ? (
                          <PayAmountWithCalc
                            earned={trip.earned ?? '0'}
                            calc={calc}
                          />
                        ) : (
                          <span className="tabular-nums text-muted-foreground">
                            —
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
