import { Inbox } from 'lucide-react';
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
import { SectionHeading } from '@/pages/dashboard/_components';
import { useTranslation } from '@/i18n';
import type { DateRangeParams } from '@/modules/reports/api/analytics.api';
import { useLeadFunnelReport } from '@/modules/reports';

type T = ReturnType<typeof useTranslation>['t'];

/** Daqiqani odam o'qiydigan ko'rinishda: «12 daq», «1 soat 5 daq». */
function minutesText(min: number | null, t: T): string {
  if (min == null) return '—';
  const m = Math.round(min);
  if (m < 60) return t('reports.leadFunnel.minutes', { count: m });
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest
    ? t('reports.leadFunnel.hoursMinutes', { hours: h, minutes: rest })
    : t('reports.leadFunnel.hours', { count: h });
}

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : null;

/**
 * Murojaatlar voronkasi — avval XULOSA so'z bilan, keyin isboti: manba
 * bo'yicha jadval, yangi va qaytgan odam ALOHIDA (doimiy mijoz konversiyani
 * yolg'on oshirardi), yo'qotish sabablari va operatorlar.
 */
export function LeadFunnelSection({ range }: { range: DateRangeParams }) {
  const { t } = useTranslation();
  const { data } = useLeadFunnelReport(range);
  if (!data) return null;

  // Reja (`outreach`) — biz o'zimiz qo'ng'iroq qilganmiz, «keldi» emas.
  const inbound = data.sources.filter((r) => r.source !== 'outreach');
  const total = inbound.reduce((s, r) => s + r.total, 0);
  const converted = inbound.reduce((s, r) => s + r.converted, 0);
  const topReason = data.declineReasons[0];
  const rate = pct(converted, total);

  return (
    <div className="space-y-3">
      <SectionHeading>{t('reports.leadFunnel.title')}</SectionHeading>
      <Card>
        <CardContent className="space-y-4 p-4">
          {total === 0 ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Inbox className="size-4" />
              {t('reports.leadFunnel.empty')}
            </p>
          ) : (
            <>
              <div>
                <p className="text-base font-semibold">
                  {t('reports.leadFunnel.verdict', {
                    total,
                    converted,
                    rate: rate ?? 0,
                  })}
                </p>
                {topReason ? (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {t('reports.leadFunnel.topReason', {
                      reason: t(`orderRequests.declineReasons.${topReason.reason}`),
                      count: topReason.count,
                    })}
                  </p>
                ) : null}
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {t('reports.leadFunnel.newVsReturning', {
                    newTotal: data.newPeople.total,
                    newRate: pct(data.newPeople.converted, data.newPeople.total) ?? 0,
                    retTotal: data.returningPeople.total,
                    retRate:
                      pct(data.returningPeople.converted, data.returningPeople.total) ?? 0,
                  })}
                </p>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('reports.leadFunnel.cols.source')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.total')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.contacted')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.converted')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.lost')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.notOrder')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.open')}</TableHead>
                    <TableHead className="text-right">{t('reports.leadFunnel.cols.speed')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.sources.map((r) => (
                    <TableRow key={r.source}>
                      <TableCell className="font-medium">
                        {t(`orderRequests.sources.${r.source}`)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.total}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.contacted}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {r.converted}
                        {pct(r.converted, r.total) != null ? (
                          <span className="ml-1 text-xs text-muted-foreground">
                            ({pct(r.converted, r.total)}%)
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{r.lost}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.notOrder}</TableCell>
                      <TableCell className="text-right tabular-nums">{r.open}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {minutesText(r.medianFirstContactMin, t)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-xs text-muted-foreground">{t('reports.leadFunnel.speedHint')}</p>

              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-sm font-medium">{t('reports.leadFunnel.reasonsTitle')}</p>
                  {data.declineReasons.length ? (
                    <ul className="space-y-1 text-sm">
                      {data.declineReasons.map((r) => (
                        <li key={r.reason} className="flex justify-between gap-3">
                          <span>{t(`orderRequests.declineReasons.${r.reason}`)}</span>
                          <span className="tabular-nums text-muted-foreground">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">{t('reports.leadFunnel.noReasons')}</p>
                  )}
                </div>
                <div>
                  <p className="mb-2 text-sm font-medium">{t('reports.leadFunnel.operatorsTitle')}</p>
                  {data.operators.length ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t('reports.leadFunnel.cols.operator')}</TableHead>
                          <TableHead className="text-right">{t('reports.leadFunnel.cols.contacted')}</TableHead>
                          <TableHead className="text-right">{t('reports.leadFunnel.cols.converted')}</TableHead>
                          <TableHead className="text-right">{t('reports.leadFunnel.cols.speed')}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {data.operators.map((o) => (
                          <TableRow key={o.id}>
                            <TableCell>{o.name}</TableCell>
                            <TableCell className="text-right tabular-nums">{o.contacted}</TableCell>
                            <TableCell className="text-right tabular-nums">{o.converted}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {minutesText(o.medianFirstContactMin, t)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <TableEmpty label={t('reports.empty')} />
                  )}
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
