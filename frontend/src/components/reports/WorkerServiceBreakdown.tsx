import { useState } from 'react';
import { SectionHeading } from '@/pages/dashboard/_components';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { DateRangeParams, WorkerServiceRow } from '@/modules/reports';
import { formatMoney, cn, formatNumber } from '@/lib/utils';
import {
  WorkerWorkLinesDialog,
  type WorkLinesFilter,
} from '@/components/reports/WorkerWorkLinesDialog';
import { TableEmpty } from '@/components/charts';
import { Layers } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

export function WorkerServiceBreakdown({
  rows,
  workerId,
  range,
  linkOrders = true,
  withPay = true,
}: {
  rows: WorkerServiceRow[];
  workerId?: string | 'me';
  range?: DateRangeParams;
  linkOrders?: boolean;
  /** Pul ko'rsatkichlari — xodimning o'z «Natijalarim → Statistika» sahifasida yo'q (pul «Hisobim» da). */
  withPay?: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const [filter, setFilter] = useState<WorkLinesFilter>(null);
  const canDrill = !!workerId && !!range;

  return (
    <div className="space-y-3">
      <SectionHeading>{t('reports.workforce.byService')}</SectionHeading>
      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <TableEmpty label={t('reports.empty')} icon={Layers} />
          ) : (
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-10 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('reports.services.service')}
                </TableHead>
                <TableHead className="h-10 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('reports.services.items')}
                </TableHead>
                <TableHead className="h-10 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('reports.services.volume')}
                </TableHead>
                <TableHead className="h-10 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {t('reports.workforce.rewash')}
                </TableHead>
                {withPay ? (
                  <TableHead className="h-10 text-right text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {t('reports.workforce.pay')}
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((s) => {
                const unit = serviceUnits[s.unitType] ?? '';
                return (
                  <TableRow
                    key={s.serviceId}
                    className={cn(
                      'hover:bg-muted/30',
                      canDrill && 'cursor-pointer',
                    )}
                    onClick={
                      canDrill
                        ? () => setFilter({ serviceId: s.serviceId })
                        : undefined
                    }
                    title={canDrill ? t('reports.workforce.rowHint') : undefined}
                  >
                    <TableCell className="py-2.5 font-medium">
                      {s.serviceName}
                    </TableCell>
                    <TableCell className="py-2.5 text-right font-medium tabular-nums">
                      {s.itemCount}
                    </TableCell>
                    <TableCell className="py-2.5 text-right tabular-nums">
                      <span className="font-medium">
                        {formatNumber(s.measure)}
                      </span>
                      {unit ? (
                        <span className="ml-1 text-xs text-muted-foreground">
                          {unit}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="py-2.5 text-right">
                      {s.rewashCount > 0 ? (
                        <Badge
                          variant="warning"
                          className="rounded-md px-2 py-0.5 font-normal tabular-nums"
                        >
                          {s.rewashCount} · {s.rewashRate}%
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {withPay ? (
                      <TableCell className="py-2.5 text-right">
                        <div className="font-semibold tabular-nums">
                          {formatMoney(s.earned)}
                        </div>
                        {s.rateMixed ? (
                          <div className="mt-0.5 text-[11px] text-muted-foreground">
                            {t('reports.workforce.rateMixed')}
                          </div>
                        ) : null}
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          )}
        </CardContent>
      </Card>

      {canDrill ? (
        <WorkerWorkLinesDialog
          open={!!filter}
          onOpenChange={(open) => {
            if (!open) setFilter(null);
          }}
          workerId={workerId}
          range={range}
          filter={filter}
          linkOrders={linkOrders}
        />
      ) : null}
    </div>
  );
}
