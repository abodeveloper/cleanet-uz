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
import { TableEmpty } from '@/components/charts';
import { RotateCcw } from 'lucide-react';
import {
  useWorkforceWorkLines,
  type DateRangeParams,
  type WorkerWorkLine,
} from '@/modules/reports';
import { formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  DimensionCell,
  ItemShortIdChip,
  OrderNumberChip,
  RewashReasonBadge,
} from '@/components/reports/WorkLineCells';
import { RewashReturnSourceCell } from '@/components/reports/RewashReturnSourceCell';

export const REWASH_LINES_SECTION_ID = 'rewash-lines';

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

/** Davr ichidagi qayta yuvish buyumlari — pastdagi jadval. */
export function WorkerRewashLines({
  workerId,
  range,
  linkOrders = true,
  /** Joyida yuvuvchi — sex/mijoz terminlari o‘rniga ochish matnlari */
  variant = 'workshop',
}: {
  workerId: string | 'me' | undefined;
  range: DateRangeParams;
  linkOrders?: boolean;
  variant?: 'workshop' | 'on_site';
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { rewashCategories } = useLabels();
  const onSite = variant === 'on_site';

  const { data, isLoading, isError } = useWorkforceWorkLines(
    workerId,
    range,
    workerId ? { rewash: true } : null,
  );

  const lines = data?.lines ?? [];

  return (
    <div id={REWASH_LINES_SECTION_ID} className="scroll-mt-6 space-y-3">
      <div>
        <SectionHeading>
          {t(
            onSite
              ? 'reports.workforce.linesRewashTitleOnSite'
              : 'reports.workforce.linesRewashTitle',
          )}
        </SectionHeading>
        <p className="mt-1 text-xs text-muted-foreground">
          {t(
            onSite
              ? 'reports.workforce.linesRewashHintOnSite'
              : 'reports.workforce.linesRewashHint',
          )}
        </p>
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <p className="px-6 py-8 text-center text-sm text-muted-foreground">
              {t('common.loading')}
            </p>
          ) : isError ? (
            <p className="px-6 py-8 text-center text-sm text-destructive">
              {t('common.error.generic')}
            </p>
          ) : lines.length === 0 ? (
            <TableEmpty
              label={t(
                onSite
                  ? 'reports.workforce.noRewashOnSite'
                  : 'reports.workforce.noRewash',
              )}
              icon={RotateCcw}
            />
          ) : (
            <div className="max-h-96 overflow-auto">
              <Table className="min-w-[40rem]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.order')}
                    </TableHead>
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.item')}
                    </TableHead>
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.services.service')}
                    </TableHead>
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.rewashReason')}
                    </TableHead>
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t(
                        onSite
                          ? 'reports.workforce.returnSourceOnSite'
                          : 'reports.workforce.returnSource',
                      )}
                    </TableHead>
                    <TableHead className="h-10 min-w-36 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t('reports.workforce.dimensions')}
                    </TableHead>
                    <TableHead className="h-10 whitespace-nowrap text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {t(
                        onSite
                          ? 'reports.workforce.dateRewashOnSite'
                          : 'reports.workforce.dateRewash',
                      )}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {lines.map((line, i) => {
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
                        <TableCell className="py-2.5">
                          <OrderNumberChip
                            orderId={line.orderId}
                            orderNumber={line.orderNumber}
                            link={linkOrders}
                          />
                        </TableCell>
                        <TableCell className="py-2.5">
                          <ItemShortIdChip
                            orderId={line.orderId}
                            orderItemId={line.orderItemId}
                            shortId={line.shortId}
                            link={linkOrders}
                          />
                        </TableCell>
                        <TableCell className="min-w-[8rem] py-2.5 text-sm">
                          <span className="font-medium leading-snug break-words">
                            {line.serviceName}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-[8rem] py-2.5">
                          <RewashReasonBadge label={reason} />
                        </TableCell>
                        <TableCell className="min-w-[11rem] py-2.5">
                          <RewashReturnSourceCell
                            returnSource={line.returnSource}
                            returnedByRole={line.returnedByRole}
                            returnedByName={line.returnedByName}
                            variant={variant}
                          />
                        </TableCell>
                        <TableCell className="py-2.5 text-sm">
                          <DimensionCell
                            text={formatLineDimensions(line, t)}
                          />
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-2.5 text-xs tabular-nums text-muted-foreground">
                          {formatDateTime(line.date)}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
      {lines.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('reports.workforce.linesCount', { count: lines.length })}
        </p>
      ) : null}
    </div>
  );
}
