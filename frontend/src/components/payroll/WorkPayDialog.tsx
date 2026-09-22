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
import { PayAmountWithCalc } from '@/components/reports/PayAmountWithCalc';
import { formatPercentCalc, formatUnitCalc } from '@/components/reports/pay-calc';
import {
  DimensionCell,
  ItemShortIdChip,
  OrderNumberChip,
} from '@/components/reports/WorkLineCells';
import { cn, formatMeasureValue, formatMoney, formatNumber, formatSqMeterLabel } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  type WorkDetail,
  type WorkOrderRef,
} from '@/modules/payroll';

const money = (v: number) => formatMoney(Math.round(v));

export interface WorkPayDialogData {
  title: string;
  hint: string;
  orders: WorkOrderRef[];
  /** Kunlik tarif bo'yicha shu kungi haq. */
  dailyBase?: number;
}

/**
 * «Qanday hisoblandi» — xodim statistikasidagi buyumlar oynasi bilan BIR
 * XIL jadval (`WorkerWorkLinesDialog`, o'sha kataklar): buyurtma, buyum,
 * xizmat va ish turi, o'lcham («3 m × 4 m = 12 m²»), ulush, sizning
 * hajmingiz, bajarilgan sana va ish haqi formulasi bilan. Foydalanuvchi
 * statistikadagi ulush va o'lcham bu yerda yo'qligini ko'rsatgan.
 * Haydovchi/operator qatorida buyum yo'q — o'lcham o'rnida buyurtma summasi.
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
  const { formatDateTime } = useFormatDate();
  const { serviceUnits } = useLabels();
  const unitLabel = (u: string | null) =>
    u ? ((serviceUnits as Record<string, string>)[u] ?? u) : '';
  const rows = (data?.orders ?? []).flatMap((o) =>
    (o.details ?? []).map((d, i) => ({ order: o, d, first: i === 0 })),
  );
  // Rolga qarab uch xil jadval — statistikadagi oynalar kabi: sex ishi
  // (buyum, o'lcham, ulush), haydovchi (safar, turi, mijoz), operator
  // (buyurtma, mijoz, holat, summa). Bittasiga tiqilganda operatorda
  // buyum/ulush/hajm ustunlari «—» bo'lib turardi.
  const shopRows = rows.filter((r) => !!r.d.service);
  const tripRows = rows.filter((r) => r.d.role === 'pickup' || r.d.role === 'delivery');
  const operatorRows = rows.filter((r) => r.d.role === 'operator');
  const groupCount = [shopRows, tripRows, operatorRows].filter((g) => g.length > 0).length;
  // Bitta buyurtma oynasida buyurtma ustuni ortiqcha (statistika kabi).
  const showOrder = (data?.orders.length ?? 0) > 1;
  const total =
    (data?.dailyBase ?? 0) + (data?.orders.reduce((s, o) => s + o.amount, 0) ?? 0);

  const dims = (d: WorkDetail): string => {
    if (d.unit === 'piece') return t('tasks.fields.pieceCount', { count: d.quantity ?? d.measure });
    if (d.unit === 'kg') {
      const kg = formatMeasureValue(d.area ?? d.measure);
      return kg ? `${kg} ${t('services.units.kg')}` : '—';
    }
    return (
      formatSqMeterLabel({
        width: d.width ?? null,
        length: d.length ?? null,
        area: d.area ?? d.measure,
      }) || '—'
    );
  };

  return (
    <Dialog open={data !== null} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'flex max-h-[calc(100%-2rem)] flex-col gap-0 overflow-hidden p-0',
          'sm:max-w-[min(96vw,72rem)]',
        )}
      >
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-4 sm:px-6">
          <DialogTitle>{data?.title}</DialogTitle>
          <DialogDescription>
            {data?.hint}
            {/* Ulush faqat sex ishida bor — haydovchi/operatorga bu jumla tegishli emas. */}
            {shopRows.length > 0 ? ` ${t('payroll.statement.workDialog.shareHint')}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-auto px-4 py-3 sm:px-6">
          {(data?.dailyBase ?? 0) > 0 ? (
            <div className="mb-3 flex items-baseline justify-between gap-3 rounded-lg bg-sky-50/70 px-3 py-2 text-sm dark:bg-sky-950/20">
              <span>{t('payroll.statement.rows.daily')}</span>
              <span className="font-semibold tabular-nums">{money(data!.dailyBase!)}</span>
            </div>
          ) : null}
          {shopRows.length > 0 ? (
            <Section title={groupCount > 1 ? t('payroll.statement.workDialog.groupShop') : null}>
              <Table className="min-w-[48rem]">
                <TableHeader>
                  <TableRow>
                    {showOrder ? (
                      <TableHead className="whitespace-nowrap">{t('reports.workforce.order')}</TableHead>
                    ) : null}
                    <TableHead className="whitespace-nowrap">{t('reports.workforce.item')}</TableHead>
                    <TableHead className="whitespace-nowrap">{t('reports.services.service')}</TableHead>
                    <TableHead className="min-w-[9rem] whitespace-nowrap">
                      {t('reports.workforce.dimensions')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-right">
                      {t('reports.workforce.share')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap text-right">
                      {t('reports.workforce.yourVolume')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t('reports.workforce.dateCompleted')}
                    </TableHead>
                    <TableHead className="min-w-[7.5rem] whitespace-nowrap text-right">
                      {t('reports.workforce.pay')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shopRows.map(({ order: o, d, first }, i) => {
                    const unit = unitLabel(d.unit);
                    const pct = Math.round(d.share * 1000) / 10;
                    return (
                      <TableRow key={`${o.id}-${d.itemCode ?? d.role}-${i}`} className="hover:bg-muted/30">
                        {showOrder ? (
                          <TableCell className="py-2.5">
                            {first ? (
                              <OrderNumberChip
                                orderId={o.id}
                                orderNumber={o.number}
                                link={links}
                                onNavigate={() => onOpenChange(false)}
                              />
                            ) : null}
                          </TableCell>
                        ) : null}
                        <TableCell className="py-2.5">
                          {d.itemCode ? (
                            <ItemShortIdChip
                              orderId={o.id}
                              orderItemId={d.itemId ?? null}
                              shortId={d.itemCode}
                              link={links}
                              onNavigate={() => onOpenChange(false)}
                            />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="min-w-[8rem] py-2.5 text-sm">
                          <span className="block font-medium leading-snug">{d.service}</span>
                          {/* Menejer ham yuvadi, ham qadoqlaydi — ish turi kerak. */}
                          <span className="text-xs text-muted-foreground">
                            {t(`payroll.statement.work.roles.${d.role}`)}
                          </span>
                        </TableCell>
                        <TableCell className="py-2.5 text-sm">
                          <DimensionCell text={dims(d)} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-2.5 text-right">
                          <Badge variant="muted" className="rounded-md px-2 py-0.5 font-normal tabular-nums">
                            {formatNumber(pct)}%
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-2.5 text-right tabular-nums">
                          <span className="font-medium">{formatNumber(d.measure * d.share)}</span>
                          {unit ? <span className="ml-1 text-xs text-muted-foreground">{unit}</span> : null}
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-2.5 text-xs tabular-nums text-muted-foreground">
                          {d.completedAt ? formatDateTime(d.completedAt) : '—'}
                        </TableCell>
                        <TableCell className="whitespace-nowrap py-2.5">
                          <PayAmountWithCalc
                            earned={Math.round(d.amount)}
                            calc={
                              d.percent != null && d.percent > 0
                                ? formatPercentCalc(d.base, d.percent, null)
                                : formatUnitCalc(d.measure * d.share, d.unitRate, unit)
                            }
                          />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Section>
          ) : null}

          {tripRows.length > 0 ? (
            // Haydovchi — statistikadagi «safarlar» jadvali bilan bir xil.
            <Section title={groupCount > 1 ? t('payroll.statement.workDialog.groupTrips') : null}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('reports.workforce.order')}</TableHead>
                    <TableHead>{t('reports.workforce.dateTrip')}</TableHead>
                    <TableHead>{t('myReports.driverTripKind')}</TableHead>
                    <TableHead>{t('common.fields.customer')}</TableHead>
                    <TableHead className="text-right">{t('myReports.earned')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tripRows.map(({ order: o, d }, i) => (
                    <TableRow key={`${o.id}-${d.role}-${i}`}>
                      <TableCell>
                        <OrderNumberChip
                          orderId={o.id}
                          orderNumber={o.number}
                          link={links}
                          onNavigate={() => onOpenChange(false)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {d.eventAt ? formatDateTime(d.eventAt) : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="muted"
                          className={cn(
                            'font-normal',
                            d.role === 'pickup'
                              ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/40 dark:text-sky-400'
                              : 'bg-primary/10 text-primary',
                          )}
                        >
                          {t(`reports.workforce.src_${d.role}`)}
                        </Badge>
                      </TableCell>
                      <CustomerCell name={o.customerName} phone={o.customerPhone} />
                      <TableCell className="text-right">
                        <PayAmountWithCalc
                          earned={Math.round(d.amount)}
                          calc={formatPercentCalc(d.base, d.percent, null)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          ) : null}

          {operatorRows.length > 0 ? (
            // Operator — statistikadagi «buyurtmalar» jadvali bilan bir xil.
            <Section title={groupCount > 1 ? t('payroll.statement.workDialog.groupOrders') : null}>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('reports.workforce.order')}</TableHead>
                    <TableHead>{t('reports.workforce.dateCreated')}</TableHead>
                    <TableHead>{t('common.fields.customer')}</TableHead>
                    <TableHead>{t('common.fields.status')}</TableHead>
                    <TableHead className="text-right">{t('myReports.operatorColRevenue')}</TableHead>
                    <TableHead className="text-right">{t('myReports.earned')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {operatorRows.map(({ order: o, d }, i) => (
                    <TableRow key={`${o.id}-op-${i}`}>
                      <TableCell>
                        <OrderNumberChip
                          orderId={o.id}
                          orderNumber={o.number}
                          link={links}
                          onNavigate={() => onOpenChange(false)}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                        {d.eventAt ? formatDateTime(d.eventAt) : '—'}
                      </TableCell>
                      <CustomerCell name={o.customerName} phone={o.customerPhone} />
                      <TableCell>
                        {o.status ? (
                          <Badge variant="muted" className="font-normal">
                            {t(`orderStatus.${o.status}`)}
                          </Badge>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatMoney(d.base ?? o.orderTotal ?? 0)}
                      </TableCell>
                      <TableCell className="text-right">
                        <PayAmountWithCalc
                          earned={Math.round(d.amount)}
                          calc={formatPercentCalc(d.base, d.percent, d.perOrder)}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Section>
          ) : null}
        </div>

        <div className="flex shrink-0 items-baseline justify-between gap-3 border-t border-border px-4 py-3 text-sm sm:px-6">
          <span className="text-muted-foreground">
            {t('reports.workforce.linesCount', { count: rows.length })}
          </span>
          <span className="font-semibold tabular-nums">{money(total)}</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string | null; children: React.ReactNode }) {
  return (
    <div className="mb-3 last:mb-0">
      {title ? (
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-xl border border-border">{children}</div>
    </div>
  );
}

function CustomerCell({ name, phone }: { name?: string | null; phone?: string | null }) {
  return (
    <TableCell className="max-w-40">
      <div className="truncate font-medium">{name || '—'}</div>
      {phone ? <div className="truncate text-xs text-muted-foreground">{phone}</div> : null}
    </TableCell>
  );
}
