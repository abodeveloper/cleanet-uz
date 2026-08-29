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
import { PayAmountWithCalc } from '@/components/reports/PayAmountWithCalc';
import { formatUnitCalc } from '@/components/reports/pay-calc';
import {
  DimensionCell,
  ItemShortIdChip,
  OrderNumberChip,
  RewashReasonBadge,
} from '@/components/reports/WorkLineCells';
import { RewashReturnSourceCell } from '@/components/reports/RewashReturnSourceCell';
import {
  useWorkforceWorkLines,
  type DateRangeParams,
  type WorkerWorkLine,
} from '@/modules/reports';
import { cn, formatMoney, formatMeasureValue, formatNumber, formatSqMeterLabel } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { Badge } from '@/components/ui/badge';
import { TableEmpty } from '@/components/charts';
import { ListChecks } from 'lucide-react';

export type WorkLinesFilter =
  | { day: string; serviceId?: undefined; orderId?: undefined; rewash?: undefined }
  | { serviceId: string; day?: undefined; orderId?: undefined; rewash?: undefined }
  | { orderId: string; day?: undefined; serviceId?: undefined; rewash?: undefined }
  | { rewash: true; serviceId?: string; day?: undefined; orderId?: undefined }
  | null;

interface WorkerWorkLinesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Admin: worker UUID. Self: 'me'. */
  workerId: string | 'me' | undefined;
  range: DateRangeParams;
  filter: WorkLinesFilter;
  /** Self-view: buyurtma linkini o‘chirish. */
  linkOrders?: boolean;
  /** Joyida yuvuvchi — sex/mijoz terminlari o‘rniga */
  rewashVariant?: 'workshop' | 'on_site';
}

function formatLineDimensions(
  line: WorkerWorkLine,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  if (line.unitType === 'piece') {
    return t('tasks.fields.pieceCount', { count: line.quantity ?? 1 });
  }
  if (line.unitType === 'kg') {
    const kg = formatMeasureValue(line.area);
    return kg ? `${kg} ${t('services.units.kg')}` : '—';
  }
  return (
    formatSqMeterLabel({
      width: line.width,
      length: line.length,
      area: line.area,
    }) || '—'
  );
}

export function WorkerWorkLinesDialog({
  open,
  onOpenChange,
  workerId,
  range,
  filter,
  linkOrders = true,
  rewashVariant = 'workshop',
}: WorkerWorkLinesDialogProps) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { serviceUnits, rewashCategories } = useLabels();
  const onSite = rewashVariant === 'on_site';

  const isRewash = !!filter && 'rewash' in filter && filter.rewash === true;

  const { data, isLoading, isError } = useWorkforceWorkLines(
    workerId,
    range,
    open ? filter : null,
  );

  const title = isRewash
    ? filter?.serviceId
      ? t(
          onSite
            ? 'reports.workforce.linesRewashServiceTitleOnSite'
            : 'reports.workforce.linesRewashServiceTitle',
          {
            name: data?.title && data.title !== 'rewash' ? data.title : '…',
          },
        )
      : t(
          onSite
            ? 'reports.workforce.linesRewashTitleOnSite'
            : 'reports.workforce.linesRewashTitle',
        )
    : filter?.day != null
      ? t('reports.workforce.linesDayTitle', {
          date: formatDate(filter.day),
        })
      : filter?.orderId != null
        ? t('reports.workforce.linesOrderTitle', {
            n: data?.title || '…',
          })
        : filter?.serviceId != null
          ? t('reports.workforce.linesServiceTitle', {
              name: data?.title || '…',
            })
          : t('reports.workforce.linesTitle');

  const showService = !filter?.serviceId;
  const showOrder = !filter?.orderId;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0',
          'sm:max-w-[min(96vw,72rem)]',
        )}
      >
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-4 sm:px-6">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {isRewash
              ? t(
                  onSite
                    ? 'reports.workforce.linesRewashHintOnSite'
                    : 'reports.workforce.linesRewashHint',
                )
              : t('reports.workforce.linesHint')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-3 sm:px-6">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : isError ? (
            <p className="py-8 text-center text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : !data?.lines.length ? (
            <TableEmpty label={t('reports.empty')} icon={ListChecks} />
          ) : (
            <div className="overflow-hidden rounded-xl border border-border">
              <Table className="min-w-[44rem]">
                <TableHeader>
                  <TableRow>
                    {showOrder ? (
                      <TableHead className="whitespace-nowrap">
                        {t('reports.workforce.order')}
                      </TableHead>
                    ) : null}
                    <TableHead className="whitespace-nowrap">
                      {t('reports.workforce.item')}
                    </TableHead>
                    {showService ? (
                      <TableHead className="whitespace-nowrap">
                        {t('reports.services.service')}
                      </TableHead>
                    ) : null}
                    {isRewash ? (
                      <TableHead className="whitespace-nowrap">
                        {t('reports.workforce.rewashReason')}
                      </TableHead>
                    ) : null}
                    {isRewash ? (
                      <TableHead className="whitespace-nowrap">
                        {t(
                          onSite
                            ? 'reports.workforce.returnSourceOnSite'
                            : 'reports.workforce.returnSource',
                        )}
                      </TableHead>
                    ) : null}
                    <TableHead className="min-w-[9rem] whitespace-nowrap">
                      {t('reports.workforce.dimensions')}
                    </TableHead>
                    {!isRewash ? (
                      <TableHead className="whitespace-nowrap text-right">
                        {t('reports.workforce.share')}
                      </TableHead>
                    ) : null}
                    {!isRewash ? (
                      <TableHead className="whitespace-nowrap text-right">
                        {t('reports.workforce.yourVolume')}
                      </TableHead>
                    ) : null}
                    <TableHead className="whitespace-nowrap">
                      {t(
                        isRewash
                          ? onSite
                            ? 'reports.workforce.dateRewashOnSite'
                            : 'reports.workforce.dateRewash'
                          : 'reports.workforce.dateCompleted',
                      )}
                    </TableHead>
                    {!isRewash ? (
                      <TableHead className="min-w-[7.5rem] whitespace-nowrap text-right">
                        {t('reports.workforce.pay')}
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.lines.map((line, i) => {
                    const unit = serviceUnits[line.unitType] ?? '';
                    const calc =
                      line.percent != null && line.percent > 0
                        ? `${line.percent}%`
                        : formatUnitCalc(line.measure, line.unitRate, unit);
                    const dims = formatLineDimensions(line, t);
                    const reasonKey = line.rewashCategory ?? '';
                    const reasonLabel = reasonKey
                      ? (rewashCategories[reasonKey] ??
                        t(`rewashCategories.${reasonKey}`))
                      : '—';
                    const reason =
                      reasonLabel.startsWith('rewashCategories.')
                        ? reasonKey || '—'
                        : reasonLabel;
                    return (
                      <TableRow
                        key={`${line.orderItemId}-${line.date}-${i}`}
                        className="hover:bg-muted/30"
                      >
                        {showOrder ? (
                          <TableCell className="py-2.5">
                            <OrderNumberChip
                              orderId={line.orderId}
                              orderNumber={line.orderNumber}
                              link={linkOrders}
                              onNavigate={() => onOpenChange(false)}
                            />
                          </TableCell>
                        ) : null}
                        <TableCell className="py-2.5">
                          <ItemShortIdChip
                            orderId={line.orderId}
                            orderItemId={line.orderItemId}
                            shortId={line.shortId}
                            link={linkOrders}
                            onNavigate={() => onOpenChange(false)}
                          />
                        </TableCell>
                        {showService ? (
                          <TableCell className="min-w-[8rem] py-2.5 text-sm">
                            <span className="font-medium leading-snug break-words">
                              {line.serviceName}
                            </span>
                          </TableCell>
                        ) : null}
                        {isRewash ? (
                          <TableCell className="min-w-[8rem] py-2.5">
                            <RewashReasonBadge label={reason} />
                          </TableCell>
                        ) : null}
                        {isRewash ? (
                          <TableCell className="min-w-[11rem] py-2.5">
                            <RewashReturnSourceCell
                              returnSource={line.returnSource}
                              returnedByRole={line.returnedByRole}
                              returnedByName={line.returnedByName}
                              variant={rewashVariant}
                            />
                          </TableCell>
                        ) : null}
                        <TableCell className="py-2.5 text-sm">
                          <DimensionCell text={dims} />
                        </TableCell>
                        {!isRewash ? (
                          <TableCell className="whitespace-nowrap py-2.5 text-right">
                            <Badge
                              variant="muted"
                              className="rounded-md px-2 py-0.5 font-normal tabular-nums"
                            >
                              {line.sharePercent}%
                            </Badge>
                          </TableCell>
                        ) : null}
                        {!isRewash ? (
                          <TableCell className="whitespace-nowrap py-2.5 text-right tabular-nums">
                            <span className="font-medium">
                              {formatNumber(line.measure)}
                            </span>
                            {unit ? (
                              <span className="ml-1 text-xs text-muted-foreground">
                                {unit}
                              </span>
                            ) : null}
                          </TableCell>
                        ) : null}
                        <TableCell className="whitespace-nowrap py-2.5 text-xs tabular-nums text-muted-foreground">
                          {formatDateTime(line.date)}
                        </TableCell>
                        {!isRewash ? (
                          <TableCell className="whitespace-nowrap py-2.5">
                            <PayAmountWithCalc
                              earned={line.earned}
                              calc={calc}
                            />
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        {data?.lines.length ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:px-6">
            <span className="text-muted-foreground">
              {t('reports.workforce.linesCount', {
                count: data.lines.length,
              })}
            </span>
            {!isRewash ? (
              <span className="font-semibold tabular-nums">
                {formatMoney(data.totalEarned)}
              </span>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
