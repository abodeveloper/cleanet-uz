import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, Inbox, Loader2, RefreshCw } from 'lucide-react';
import {
  PageHeader,
  StatCard,
  PaginatedListView,
  ListToolbar,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  OUTBOX_CONSUMERS,
  OUTBOX_STATUSES,
  type OutboxRow,
  type OutboxStatus,
} from '@/modules/platform-outbox';
import {
  useOutboxHealth,
  useRetryOutbox,
} from '@/modules/platform-outbox/useOutbox';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/** Dizayn tizimining mavjud variantlari — o'z rang xaritasi yaratilmaydi. */
const STATUS_VARIANT: Record<
  OutboxStatus,
  'warning' | 'info' | 'success' | 'danger'
> = {
  pending: 'warning',
  processing: 'info',
  delivered: 'success',
  failed: 'danger',
};

/**
 * Hodisa navbati holati.
 *
 * Navbat bajarilmagan ishni bazada saqlaydi va qayta uradi. Lekin qator
 * `failed` bo'lsa uni HECH KIM ko'rmasa, bu «jimgina yo'qolish»dan uncha
 * farq qilmasdi — shu sahifa aynan shu bo'shliqni yopadi: nima yetkazilmadi,
 * nima uchun, va sababi tuzatilgach qayta urinish.
 */
export function PlatformOutboxPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [selected, setSelected] = useState<string[]>([]);

  const { data: health } = useOutboxHealth();
  const retry = useRetryOutbox();

  const { search, setSearch, filters, setFilter, clearAll, hasActiveFilters, params } =
    useListFilters({ status: '', consumer: '' });

  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  const runRetry = async () => {
    if (!selected.length) return;
    await retry.mutateAsync(selected);
    setSelected([]);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('platformOutbox.title')}
        icon={Inbox}
        description={t('platformOutbox.description')}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={t('platformOutbox.stats.pending')}
          value={health?.pending ?? 0}
          icon={Clock}
        />
        <StatCard
          label={t('platformOutbox.stats.processing')}
          value={health?.processing ?? 0}
          icon={Loader2}
        />
        <StatCard
          label={t('platformOutbox.stats.failed')}
          value={health?.failed ?? 0}
          icon={AlertTriangle}
        />
        <StatCard
          label={t('platformOutbox.stats.oldest')}
          value={
            health?.oldestPendingMinutes == null
              ? '—'
              : t('platformOutbox.stats.minutes', {
                  count: health.oldestPendingMinutes,
                })
          }
          icon={Clock}
        />
      </div>

      <PaginatedListView<OutboxRow>
        toolbar={
          <div className="space-y-3">
            <ListToolbar
              search={search}
              onSearchChange={setSearch}
              searchPlaceholder={t('platformOutbox.searchPlaceholder')}
              filters={[
                {
                  key: 'status',
                  label: t('platformOutbox.colStatus'),
                  value: filters.status,
                  options: OUTBOX_STATUSES.map((status) => ({
                    value: status,
                    label: t(`platformOutbox.status.${status}`),
                  })),
                  onChange: (value) => setFilter('status', value),
                },
                {
                  key: 'consumer',
                  label: t('platformOutbox.colConsumer'),
                  value: filters.consumer,
                  options: OUTBOX_CONSUMERS.map((consumer) => ({
                    value: consumer,
                    label: t(`platformOutbox.consumer.${consumer}`),
                  })),
                  onChange: (value) => setFilter('consumer', value),
                },
              ]}
              onClear={clearAll}
              showClear={hasActiveFilters}
            />

            {selected.length > 0 && (
              <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-3 py-2">
                <span className="text-sm text-muted-foreground">
                  {t('platformOutbox.selected', { count: selected.length })}
                </span>
                <Button size="sm" onClick={runRetry} disabled={retry.isPending}>
                  <RefreshCw
                    className={cn('size-3.5', retry.isPending && 'animate-spin')}
                  />
                  {t('platformOutbox.retry')}
                </Button>
              </div>
            )}
          </div>
        }
        queryKey={['platform', 'outbox', params]}
        url="/platform/outbox"
        params={params}
        emptyTitle={t('platformOutbox.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('platformOutbox.colConsumer')}</TableHead>
                <TableHead>{t('platformOutbox.colStatus')}</TableHead>
                <TableHead>{t('platformOutbox.colAttempts')}</TableHead>
                <TableHead className="min-w-48">
                  {t('platformOutbox.colError')}
                </TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('platformOutbox.colCreated')}
                </TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => (
                <TableRow
                  key={row.id}
                  className="cursor-pointer"
                  onClick={() => toggle(row.id)}
                  data-selected={selected.includes(row.id)}
                >
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell>
                    {t(`platformOutbox.consumer.${row.consumer}`)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[row.status]}>
                      {t(`platformOutbox.status.${row.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="tabular-nums">{row.attempts}</TableCell>
                  <TableCell className="max-w-[24rem]">
                    <span className="line-clamp-2 text-xs text-muted-foreground">
                      {row.lastError ?? '—'}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                    {formatDateTime(row.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    {row.activityLog?.orderId && (
                      <Link
                        to={`/orders/${row.activityLog.orderId}`}
                        className="text-xs text-primary hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {t('platformOutbox.openOrder')}
                      </Link>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>
    </div>
  );
}
