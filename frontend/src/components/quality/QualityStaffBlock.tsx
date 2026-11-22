import { useState } from 'react';
import { EyeOff } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { HintTooltip } from '@/components/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ComplaintStats, StaffGroup } from '@/modules/quality-complaints';
import { formatMeasureValue } from '@/lib/number-format';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const K = 'qualityComplaints.results';
const GROUPS: StaffGroup[] = ['wash', 'pack', 'driver'];

/**
 * «Kimning ishiga shikoyat?» — buyum va ULUSH bo'yicha (backend
 * `attributeComplaints`). Bo'limlar: yuvish, qadoqlash, haydovchi; haydovchida
 * «Hammasi joyida» deb topshirib, keyin shikoyat chiqqani alohida ustun.
 * Bu jazo emas — signal.
 */
export function QualityStaffBlock({ data }: { data: ComplaintStats | undefined }) {
  const { t } = useTranslation();
  const rows = data?.staff ?? [];
  const firstWithComplaint =
    GROUPS.find((g) => rows.some((r) => r.group === g && r.complaints > 0)) ?? 'wash';
  const [picked, setPicked] = useState<StaffGroup | null>(null);
  const group = picked ?? firstWithComplaint;
  const list = rows.filter((r) => r.group === group);
  const team = data?.staffTeam?.[group] ?? null;
  const top = list.find((r) => r.complaints > 0);
  const showHidden = list.some((r) => r.hidden > 0) || group === 'driver';

  const verdict = !top
    ? t(`${K}.staffNoneGroup`)
    : top.rate != null && team != null
      ? t(`${K}.staffVerdictRate`, { name: top.name, rate: top.rate, team })
      : t(`${K}.staffVerdictCount`, {
          name: top.name,
          complaints: formatMeasureValue(top.complaints),
          worked: top.worked,
        });

  return (
    <Card className="min-w-0">
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold">{t(`${K}.staffTitle`)}</h3>
            <p className="mt-1 text-sm text-foreground/80">{verdict}</p>
          </div>
          <div className="flex shrink-0 gap-1 rounded-lg bg-muted/60 p-1">
            {GROUPS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPicked(g)}
                className={cn(
                  'rounded-md px-3 py-1 text-sm transition-colors',
                  g === group
                    ? 'bg-card font-medium text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t(`${K}.group.${g}`)}
              </button>
            ))}
          </div>
        </div>

        {list.length ? (
          <div className="-mx-1 overflow-x-auto">
            <Table className="!min-w-0 text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead>{t(`${K}.staffPerson`)}</TableHead>
                  <TableHead className="w-0 whitespace-nowrap text-right">
                    {t(group === 'driver' ? `${K}.staffWorkedOrders` : `${K}.staffWorkedItems`)}
                  </TableHead>
                  <TableHead className="w-0 whitespace-nowrap text-right">
                    {t(`${K}.staffComplaints`)}
                  </TableHead>
                  <TableHead className="w-0 whitespace-nowrap text-right">
                    {t(`${K}.staffShare`)}
                  </TableHead>
                  <TableHead className="whitespace-nowrap">{t(`${K}.staffTopReason`)}</TableHead>
                  {showHidden ? (
                    <TableHead className="w-0 whitespace-nowrap text-right">
                      <HintTooltip label={t(`${K}.staffHiddenHint`)}>
                        <span className="inline-flex items-center gap-1">
                          <EyeOff className="size-3.5" aria-hidden />
                          {t(`${K}.staffHidden`)}
                        </span>
                      </HintTooltip>
                    </TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((p) => {
                  const high = p.rate != null && team != null && p.rate >= Math.max(team * 2, 5);
                  return (
                    <TableRow key={`${p.id}-${p.group}`}>
                      <TableCell className="font-medium">{p.name}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.worked}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMeasureValue(p.complaints) || '0'}
                      </TableCell>
                      <TableCell
                        className={cn(
                          'text-right tabular-nums',
                          high && 'font-semibold text-red-600 dark:text-red-400',
                          p.rate == null && 'text-muted-foreground',
                        )}
                      >
                        {p.rate != null
                          ? `${p.rate}%`
                          : `${formatMeasureValue(p.complaints) || '0'}/${p.worked}`}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {p.topReason
                          ? `${t(`ratingReasons.${p.topReason}`)} · ${p.topReasonCount}`
                          : '—'}
                      </TableCell>
                      {showHidden ? (
                        <TableCell
                          className={cn(
                            'text-right tabular-nums',
                            p.hidden > 0
                              ? 'font-semibold text-amber-700 dark:text-amber-400'
                              : 'text-muted-foreground',
                          )}
                        >
                          {p.hidden || '—'}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">{t(`${K}.staffNote`)}</p>
      </CardContent>
    </Card>
  );
}
