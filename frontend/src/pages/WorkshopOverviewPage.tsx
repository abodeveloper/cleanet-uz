import { useState } from 'react';
import { ChevronRight, Gauge } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useLabels, useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { useManagerAccess } from '@/lib/use-manager-access';
import { cn } from '@/lib/utils';
import { workshopLinePath } from '@/modules/item-works';
import { cellBadge, orderSignalRow, useWorkshopOverview, type ItemStep, type WorkshopOrderRow, type WorkshopOverview } from '@/modules/operations';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionList } from './workshop/AttentionList';
import { CellValue } from './workshop/line/ItemStatusBoard';

const TABS = ['all', 'partial', 'split', 'due'] as const;
type TabKey = (typeof TABS)[number];
/** Uzun ro'yxat bo'lib-bo'lib chiqadi: yuzta buyurtmada sahifa og'irlashmasin. */
const PAGE = 30;

const IN_TAB: Record<TabKey, (o: WorkshopOrderRow) => boolean> = {
  all: () => true,
  partial: (o) => o.partial,
  split: (o) => o.lineCount > 1,
  due: (o) => o.urgency === 'overdue' || o.urgency === 'today',
};

/**
 * «SEX → UMUMIY» (maket `2026-12-20-sex-2`): bo'lim sahifasi buyumlarni ko'rsatadi,
 * bu yerda esa BUYURTMA — gilami bir bo'limda, pardasi boshqasida bo'lsa ham bitta
 * qatorda. Sonlar va signallar serverdan (`getWorkshopOverview`).
 */
export function WorkshopOverviewPage() {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const managerOrders = useManagerAccess().orders;
  const { data, isError, refetch } = useWorkshopOverview();
  const header = <PageHeader title={t('workshopOverview.title')} description={t('workshopOverview.hint')} icon={Gauge} />;
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        {isError ? (
          <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
        ) : (
          <LoadingState />
        )}
      </div>
    );
  }
  // Bo'lib yetkazish — buyurtma sahifasidagi bilan bir xil huquq.
  const canSplit = role !== 'manager' || managerOrders;
  const rows = data.orders.flatMap((o) => orderSignalRow(o, { canSplit, date: formatDateTimeCompact }, t) ?? []);
  return (
    <div className="space-y-6">
      {header}
      <AttentionList rows={rows} />
      <LinesSection lines={data.lines} />
      <OrdersSection data={data} />
    </div>
  );
}

const lineName = (line: { id: string; name: string | null }, t: (key: string) => string) =>
  line.name ?? t(line.id === 'none' ? 'operations.workshop.lineNone' : 'nav.operations');

const COLUMNS: { key: string; steps: ItemStep[] }[] = [
  { key: 'washQueue', steps: ['wash_queue'] },
  { key: 'washing', steps: ['washing'] },
  { key: 'drying', steps: ['drying'] },
  { key: 'extra', steps: ['before_work', 'after_work'] },
  { key: 'packQueue', steps: ['pack_queue'] },
  { key: 'packaging', steps: ['packaging'] },
];

type Line = WorkshopOverview['lines'][number];

function LinesSection({ lines }: { lines: Line[] }) {
  const { t } = useTranslation();
  const total = lines.reduce((n, l) => n + Object.values(l.steps).reduce((a, b) => a + b, 0), 0);
  const cells = (line: Line) =>
    COLUMNS.map((c) => ({
      key: c.key,
      label: t(`linePage.status.${c.key}`),
      value: c.key === 'extra' && !line.hasWork ? null : c.steps.reduce((n, s) => n + line.steps[s], 0),
    }));
  const state = (line: Line) =>
    line.signals ? (
      <Badge variant="warning" className="whitespace-nowrap">
        {t('workshopOverview.problems', { count: line.signals })}
        <ChevronRight className="ml-1 size-3.5" aria-hidden />
      </Badge>
    ) : (
      <Badge variant="success" className="whitespace-nowrap">
        {t('workshopOverview.noProblems')}
      </Badge>
    );
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">{t('workshopOverview.lines')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('linePage.status.inWorkshop')}{' '}
          <span className="font-semibold text-foreground tabular-nums">{t('workshopOverview.total', { count: total })}</span>
        </p>
      </div>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('workshopOverview.line')}</TableHead>
              {COLUMNS.map((c) => (
                <TableHead key={c.key} className="text-center">
                  {t(`linePage.status.${c.key}`)}
                </TableHead>
              ))}
              <TableHead>{t('workshopOverview.stateCol')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell className="font-semibold">
                  <Link to={workshopLinePath(line.id)} className="hover:underline">
                    {lineName(line, t)}
                  </Link>
                </TableCell>
                {cells(line).map((c) => (
                  <TableCell key={c.key} className="text-center">
                    <CellValue value={c.value} />
                  </TableCell>
                ))}
                <TableCell>
                  <Link to={workshopLinePath(line.id)}>{state(line)}</Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-2 md:hidden">
        {lines.map((line) => (
          <li key={line.id}>
            <Link to={workshopLinePath(line.id)} className="block rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{lineName(line, t)}</span>
                {state(line)}
              </span>
              <span className="mt-3 grid grid-cols-3 gap-x-2 gap-y-3">
                {cells(line).map((c) => (
                  <span key={c.key} className="min-w-0">
                    <CellValue value={c.value} />
                    <span className="block text-xs text-muted-foreground">{c.label}</span>
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OrdersSection({ data }: { data: WorkshopOverview }) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const { orderStatus } = useLabels();
  const many = data.lines.length > 1;
  const tabs = TABS.filter((k) => k !== 'split' || many);
  const [tab, setTab] = useUrlTabs<TabKey>('tab', tabs, 'all');
  const [shown, setShown] = useState(PAGE);
  const rows = data.orders.filter(IN_TAB[tab]);

  const cell = (c: WorkshopOrderRow['cells'][number]) => {
    const { text, tone } = cellBadge(c.state, (s) => orderStatus[s as keyof typeof orderStatus] ?? s, t);
    return <Badge variant={tone}>{text}</Badge>;
  };
  const due = (o: WorkshopOrderRow, plain: boolean) => {
    if (!o.deadlineAt) return <span className="text-muted-foreground">—</span>;
    const text = formatDateTimeCompact(o.deadlineAt);
    const urgent = IN_TAB.due(o);
    return plain && !urgent ? <span>{text}</span> : <Badge variant={urgent ? 'danger' : 'muted'}>{text}</Badge>;
  };
  const number = (o: WorkshopOrderRow) => t('workshopOverview.orderNumber', { number: o.orderNumber });
  const urgentMark = (o: WorkshopOrderRow) => (o.isUrgent ? <Badge variant="danger">{t('itemWorks.urgent')}</Badge> : null);

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('workshopOverview.orders')}</h2>
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v as TabKey);
          setShown(PAGE);
        }}
      >
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {tabs.map((key) => (
              <TabsTrigger key={key} value={key} className={cn(segmentTabsTrigger, 'max-sm:px-2')}>
                <span className={key === 'partial' ? 'max-sm:hidden' : undefined}>{t(`workshopOverview.tabs.${key}`)}</span>
                {key === 'partial' ? <span className="sm:hidden">{t('workshopOverview.partialShort')}</span> : null}
                <span className={segmentTabsCountBadge}>{data.orders.filter(IN_TAB[key]).length}</span>
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>

      {rows.length === 0 ? (
        <EmptyState title={t(tab === 'all' ? 'workshopOverview.empty' : 'workshopOverview.emptyTab')} />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('workshopOverview.order')}</TableHead>
                  {data.lines.map((line) => (
                    <TableHead key={line.id}>{many ? lineName(line, t) : t('workshopOverview.items')}</TableHead>
                  ))}
                  <TableHead>{t('workshopOverview.due')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(0, shown).map((o) => (
                  <TableRow key={o.orderId}>
                    <TableCell>
                      <Link to={`/orders/${o.orderId}`} className="font-semibold hover:underline">
                        {number(o)}
                      </Link>
                      <p className="text-[13px] text-muted-foreground">{o.customerName}</p>
                      {urgentMark(o)}
                    </TableCell>
                    {data.lines.map((line) => {
                      const own = o.cells.filter((c) => c.lineId === line.id);
                      return (
                        <TableCell key={line.id}>
                          {own.length ? (
                            <div className="space-y-3">
                              {own.map((c) => (
                                <div key={c.kindName} className="flex items-center gap-3">
                                  <ServiceArt flat name={c.kindName} kind={c.itemKind} size={36} />
                                  <div className="min-w-0 space-y-1">
                                    <p className="font-medium tabular-nums">
                                      {c.kindName} {c.ready}/{c.total}
                                    </p>
                                    {cell(c)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <CellValue value={null} />
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell>{due(o, true)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-3 md:hidden">
            {rows.slice(0, shown).map((o) => (
              <li key={o.orderId}>
                <Link to={`/orders/${o.orderId}`} className="block space-y-3 rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0 font-semibold">
                      {number(o)} · {o.customerName}
                    </span>
                    <span className="shrink-0">{due(o, false)}</span>
                  </span>
                  {urgentMark(o)}
                  {o.cells.map((c) => (
                    <span key={`${c.lineId}:${c.kindName}`} className="flex items-center gap-3">
                      <ServiceArt flat name={c.kindName} kind={c.itemKind} size={36} />
                      <span className="min-w-0 flex-1 font-medium tabular-nums">
                        {c.kindName} {c.ready}/{c.total}
                      </span>
                      <span className="max-w-[55%] text-right">{cell(c)}</span>
                    </span>
                  ))}
                </Link>
              </li>
            ))}
          </ul>
          {rows.length > shown ? (
            <Button variant="outline" className="max-sm:w-full" onClick={() => setShown((n) => n + PAGE)}>
              {t('linePage.attentionMore', { count: rows.length - shown })}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
