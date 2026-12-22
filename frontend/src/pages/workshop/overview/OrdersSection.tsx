import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EmptyState,
  FilterCountChips,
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
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import {
  DAY_TABS,
  inDayTab,
  orderPartText,
  orderStateBadge,
  type DayTab,
  type OrderPart,
  type WorkshopOrderRow,
  type WorkshopOverview,
} from '@/modules/operations';
import { lineName } from './line-name';

/** Uzun ro'yxat bo'lib-bo'lib chiqadi: yuzta buyurtmada sahifa og'irlashmasin. */
const PAGE = 30;
const FILTERS = ['', 'partial', 'split'] as const;
type Filter = (typeof FILTERS)[number];
const matches = (o: WorkshopOrderRow, filter: Filter) =>
  filter === 'partial' ? o.partial : filter === 'split' ? o.lineCount > 1 : true;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Eski havolalar: yorliqlar 2026-12-22 da kunlarga o'tdi. */
const OLD_TABS = { due: 'today', partial: 'all', split: 'all' } as const;

export function OrdersSection({ data }: { data: WorkshopOverview }) {
  const { t } = useTranslation();
  const many = data.lines.length > 1;
  const [tab, setTab] = useUrlTabs<DayTab>('tab', DAY_TABS, 'today', OLD_TABS);
  const [filter, setFilter] = useUrlTabs<Filter>('filter', FILTERS, '');
  const [shown, setShown] = useState(PAGE);
  const day = data.orders.filter((o) => inDayTab(o, tab));
  const rows = day.filter((o) => matches(o, filter));

  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('workshopOverview.orders')}</h2>
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as DayTab);
            setShown(PAGE);
          }}
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {DAY_TABS.map((key) => (
                <TabsTrigger key={key} value={key} className={cn(segmentTabsTrigger, 'max-sm:px-2')}>
                  <span className={key === 'today' ? 'max-sm:hidden' : undefined}>{t(`workshopOverview.tabs.${key}`)}</span>
                  {key === 'today' ? <span className="sm:hidden">{t('workshopOverview.tabs.todayShort')}</span> : null}
                  <span className={segmentTabsCountBadge}>{data.orders.filter((o) => inDayTab(o, key)).length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
        {/* Sonlar tanlangan kun ichida: bosilganda aynan shuncha qator qoladi. */}
        <FilterCountChips
          items={FILTERS.filter((f) => f && (f !== 'split' || many)).map((f) => ({
            value: f,
            label: t(`workshopOverview.filters.${f}`),
            count: day.filter((o) => matches(o, f)).length,
          }))}
          activeValue={filter}
          onSelect={(v) => {
            setFilter(v === filter ? '' : (v as Filter));
            setShown(PAGE);
          }}
        />
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title={t(
            filter ? 'workshopOverview.emptyTab' : tab === 'all' ? 'workshopOverview.empty' : `workshopOverview.emptyDay.${tab}`,
          )}
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('workshopOverview.order')}</TableHead>
                  <TableHead>{t('workshopOverview.due')}</TableHead>
                  <TableHead>{t('workshopOverview.whereCol')}</TableHead>
                  <TableHead>{t('workshopOverview.stateCol')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.slice(0, shown).map((o) => (
                  <TableRow key={o.orderId}>
                    <TableCell>
                      <Link to={`/orders/${o.orderId}`} className="font-semibold hover:underline">
                        {t('workshopOverview.orderNumber', { number: o.orderNumber })}
                      </Link>
                      <p className="text-[13px] text-muted-foreground">{o.customerName}</p>
                    </TableCell>
                    <TableCell>
                      <Due order={o} />
                    </TableCell>
                    <TableCell>
                      <Parts order={o} data={data} />
                    </TableCell>
                    <TableCell>
                      <States order={o} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-3 md:hidden">
            {rows.slice(0, shown).map((o) => (
              <li key={o.orderId}>
                <Link to={`/orders/${o.orderId}`} className="block space-y-3 rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-base font-semibold">{t('workshopOverview.orderNumber', { number: o.orderNumber })}</p>
                      <p className="text-muted-foreground">{o.customerName}</p>
                    </div>
                    <span className="max-w-[50%] shrink-0 pt-0.5 text-right font-medium">
                      <Due order={o} />
                    </span>
                  </div>
                  <Parts order={o} data={data} />
                  <States order={o} />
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

function Due({ order }: { order: WorkshopOrderRow }) {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  if (!order.deadlineAt) return <span className="text-muted-foreground">—</span>;
  const when = formatDateTimeCompact(order.deadlineAt);
  return order.due === 'overdue' ? (
    <span className="font-semibold text-red-700 dark:text-red-400">{t('workshopOverview.was', { when })}</span>
  ) : (
    <span>{when}</span>
  );
}

function States({ order }: { order: WorkshopOrderRow }) {
  const { t, locale } = useTranslation();
  const { text, tone } = orderStateBadge(order, (iso) => formatTimeOfDay(iso, locale), t);
  return (
    <div className="flex flex-wrap gap-1.5">
      {order.isUrgent ? <Badge variant="danger">{t('itemWorks.urgent')}</Badge> : null}
      <Badge variant={tone}>{text}</Badge>
    </div>
  );
}

function Parts({ order, data }: { order: WorkshopOrderRow; data: WorkshopOverview }) {
  const { t, locale } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const { orderStatus } = useLabels();
  const format = {
    status: (s: string) => orderStatus[s as keyof typeof orderStatus] ?? s,
    // Bugungisi faqat soat; ertaga quriydigani — «ertaga 09:00».
    when: (iso: string) => {
      const full = formatDateTimeCompact(iso);
      return businessDayKey(iso) === businessDayKey(new Date())
        ? formatTimeOfDay(iso, locale)
        : lower(full);
    },
  };
  const slow = t('workshopOverview.slow');
  const place = (part: OrderPart) => {
    const line = data.lines.length > 1 ? data.lines.find((l) => l.id === part.lineId) : undefined;
    return line ? lineName(line, t) : null;
  };
  return (
    <div className="space-y-2.5">
      {order.parts.map((part, i) => {
        const line = place(part);
        const late = part.state.type === 'step' && part.state.late;
        return (
          <div key={i} className="flex items-center gap-3">
            <ServiceArt flat name={part.kindName} kind={part.itemKind} size={36} />
            <div className="min-w-0">
              <p className="font-medium">{orderPartText(part, format, t)}</p>
              {line || late ? (
                <p className="text-[13px] text-muted-foreground">
                  {line}
                  {line && late ? ', ' : null}
                  {late ? <span className="font-medium text-amber-700 dark:text-amber-400">{line ? lower(slow) : slow}</span> : null}
                </p>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
