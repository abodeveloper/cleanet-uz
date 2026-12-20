import { useMemo, useState, Fragment } from 'react';
import {
  ChevronDown,
  ClipboardList,
  Globe,
  Laptop,
  Smartphone,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  DateRangeFilter, TableIndexHead,
  TableIndexCell,
  AuditDetailLine,
  AuditDetailStack,
  AuditChangeValue,
  AuditCsvExportButton } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useListFilters } from '@/hooks/useListFilters';
import { cn } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { api } from '@/api';
import type { UserItem } from '@/modules/users';
import { roleToneClass } from '@/lib/role-tone';
import { parseDevice } from '@/lib/parse-device';
import type { OrderActivityLog } from '@/modules/orders';
import { formatShortId } from '@/modules/orders/utils/short-id';
import { buildOrderAuditDetailLines } from '@/modules/orders/utils/order-audit-detail';

/** Backend OrderActivityType qiymatlari (filtr). */
const ORDER_ACTIVITY_TYPES = [
  'order_created',
  'order_status_changed',
  'order_updated',
  'priority_changed',
  'order_items_added',
  'order_item_removed',
  'order_item_corrected',
  'item_status_changed',
  'pickup_driver_assigned',
  'delivery_driver_assigned',
  'logistics_mode_changed',
  'customer_dropoff_confirmed',
  'customer_collected',
  'washer_joined',
  'washer_join_requested',
  'washer_removed',
  'packager_joined',
  'packager_join_requested',
  'packager_removed',
  'payment_received',
  'payment_refunded',
  'amount_waived',
  'debt_repaid',
  'payment_collected_by_driver',
  'payment_handover_confirmed',
  'order_closed',
  'order_cancelled',
  'order_split',
  'order_claimed',
  'en_route_confirmed',
  'pickup_items_recorded',
  'delivery_started',
  'delivery_completed',
  'storage_requested',
  'storage_confirmed',
  'storage_updated',
  'retrieved_from_storage',
  'returned_from_delivery',
  'returned_for_rewash',
  'intake_pending',
  'intake_confirmed',
  'dispatch_staff_handed',
  'dispatch_driver_received',
  'dispatch_confirmed',
  'dispatch_undone',
] as const;

export interface OrderActivityAuditRow {
  id: string;
  orderId: string;
  orderNumber: number | null;
  orderItemId: string | null;
  shortId: string | null;
  activityType: string;
  fromStatus: string | null;
  toStatus: string | null;
  performedById: string | null;
  performedByName: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  performedByRole: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

function toActivityLog(row: OrderActivityAuditRow): OrderActivityLog {
  return {
    id: row.id,
    activityType: row.activityType,
    shortId: row.shortId,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    createdAt: row.createdAt,
    performedBy: row.performedByName
      ? { fullName: row.performedByName }
      : null,
    performedByRole: row.performedByRole,
    metadata: row.metadata};
}

/** «Chrome · Windows» ko'rinishidagi qisqa qurilma yorlig'i. */
function deviceLabel(ua: string | null | undefined): string | null {
  const device = parseDevice(ua ?? null);
  const parts = [device.browser, device.os].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

function activityTypeLabel(type: string, t: (key: string) => string): string {
  const key = `auditHub.orders.activity.${type}`;
  const label = t(key);
  return label === key ? type : label;
}

function OrderDetailCell({
  row,
  t,
  orderStatus}: {
  row: OrderActivityAuditRow;
  t: (key: string, params?: Record<string, string | number>) => string;
  orderStatus: Record<string, string>;
}) {
  const { formatDateTime } = useFormatDate();
  const log = toActivityLog(row);
  const lines = buildOrderAuditDetailLines(log, t, orderStatus, formatDateTime);

  return (
    <AuditDetailStack empty={lines.length === 0}>
      {lines.map((line, idx) => (
        <AuditDetailLine
          key={`${line.key}-${idx}`}
          icon={line.icon}
          muted={line.muted}
        >
          {line.change ? (
            <AuditChangeValue from={line.change.from} to={line.change.to} />
          ) : line.key === 'amount' ? (
            <span className="font-medium tabular-nums">{line.text}</span>
          ) : (
            line.text
          )}
        </AuditDetailLine>
      ))}
    </AuditDetailStack>
  );
}

function OrderMetadataPanel({
  metadata}: {
  metadata: Record<string, unknown> | null;
}) {
  const { t } = useTranslation();
  if (!metadata) return null;
  const entries = Object.entries(metadata).filter(
    ([, v]) => v != null && v !== '',
  );

  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {t('finance.audit.detailSnapshot')}
      </p>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">{t('finance.audit.summaryEmpty')}</p>
      ) : (
        <dl className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map(([key, value]) => (
            <div
              key={key}
              className="rounded-md border border-border/60 bg-background px-3 py-2"
            >
              <dt className="text-xs text-muted-foreground">{key}</dt>
              <dd className="mt-0.5 break-words font-medium">
                {typeof value === 'object'
                  ? JSON.stringify(value)
                  : String(value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function OrdersAuditPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles, orderStatus } = useLabels();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const {
    search,
    setSearch,
    filters,
    setFilter,
    setFilters,
    params,
    hasActiveFilters,
    clearAll} = useListFilters({
    activityType: '',
    performedById: '',
    period: '',
    dateFrom: '',
    dateTo: ''});

  const { data: usersPage } = useQuery({
    queryKey: ['audit', 'orders', 'actors'],
    queryFn: () =>
      api
        .get<{ data: UserItem[] }>('/users', {
          params: { limit: 100, page: 1 }})
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000});

  const actorOptions = useMemo(
    () =>
      (usersPage?.data ?? []).map((u) => ({
        value: u.id,
        label: u.fullName})),
    [usersPage],
  );

  const dateRangeValue = {
    period: filters.period,
    dateFrom: filters.dateFrom,
    dateTo: filters.dateTo};

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('auditHub.orders.title')}
        description={t('auditHub.orders.description')}
        icon={ClipboardList}
        inline={
          <AuditCsvExportButton<OrderActivityAuditRow>
            filename="buyurtmalar-audit"
            title={t('auditHub.orders.title')}
            url="/audit/orders"
            params={params}
            from={filters.dateFrom || null}
            to={filters.dateTo || null}
            headers={[
              t('auditHub.orders.colOrder'),
              t('auditHub.orders.colType'),
              t('auditHub.orders.colActor'),
              t('auditHub.orders.colDate'),
            ]}
            mapRow={(row) => ({
              [t('auditHub.orders.colOrder')]:
                row.orderNumber != null
                  ? `№ ${row.orderNumber}`
                  : row.orderId.slice(0, 8),
              [t('auditHub.orders.colType')]: activityTypeLabel(
                row.activityType,
                t,
              ),
              [t('auditHub.orders.colActor')]: row.performedByName ?? '',
              [t('auditHub.orders.colDate')]: formatDateTime(row.createdAt)})}
          />
        }
      />

      <PaginatedListView<OrderActivityAuditRow>
        toolbar={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('auditHub.orders.searchPlaceholder')}
            dateFilter={
              <DateRangeFilter
                value={dateRangeValue}
                onChange={setFilters}
                label={t('common.dateFilter.byCreated')}
              />
            }
            filters={[
              {
                key: 'performedById',
                label: t('auditHub.orders.colActor'),
                value: filters.performedById,
                options: actorOptions,
                onChange: (value) => setFilter('performedById', value)},
              {
                key: 'activityType',
                label: t('auditHub.orders.colType'),
                value: filters.activityType,
                options: ORDER_ACTIVITY_TYPES.map((type) => ({
                  value: type,
                  label: activityTypeLabel(type, t)})),
                onChange: (value) => setFilter('activityType', value)},
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
        queryKey={['audit', 'orders', params]}
        url="/audit/orders"
        params={params}
        emptyTitle={t('auditHub.orders.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(rows, { rowOffset }) => (
          <Table phone="cards">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableIndexHead />
                <TableHead>{t('auditHub.orders.colOrder')}</TableHead>
                <TableHead>{t('auditHub.orders.colType')}</TableHead>
                <TableHead className="min-w-56">
                  {t('auditHub.orders.colDetail')}
                </TableHead>
                <TableHead>{t('auditHub.orders.colActor')}</TableHead>
                <TableHead className="whitespace-nowrap">
                  {t('auditHub.orders.colDate')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row, index) => {
                const expanded = expandedId === row.id;
                const roleLabel = row.performedByRole
                  ? (roles[row.performedByRole] ?? row.performedByRole)
                  : null;
                const hasMeta =
                  Boolean(row.metadata) &&
                  Object.keys(row.metadata ?? {}).length > 0;

                return (
                  <Fragment key={row.id}>
                    <TableRow
                      className={cn(
                        hasMeta && 'cursor-pointer',
                        expanded && 'bg-muted/40',
                      )}
                      onClick={() => {
                        if (!hasMeta) return;
                        setExpandedId(expanded ? null : row.id);
                      }}
                    >
                      <TableCell className="px-2">
                        {hasMeta ? (
                          <ChevronDown
                            className={cn(
                              'size-4 text-muted-foreground transition-transform',
                              expanded && 'rotate-180',
                            )}
                          />
                        ) : null}
                      </TableCell>
                      <TableIndexCell index={index} rowOffset={rowOffset} />
                      <TableCell className="whitespace-nowrap font-medium">
                        <Link
                          to={`/orders/${row.orderId}`}
                          className="text-primary hover:underline"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {row.orderNumber != null
                            ? `№ ${row.orderNumber}`
                            : row.orderId.slice(0, 8)}
                        </Link>
                        {row.shortId ? (
                          <div className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {formatShortId(row.shortId)}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <Badge variant="muted" className="font-normal">
                          {activityTypeLabel(row.activityType, t)}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-48 max-w-sm">
                        <OrderDetailCell
                          row={row}
                          t={t}
                          orderStatus={orderStatus}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <div className="text-sm font-medium">
                            {row.performedByName ??
                              t('orderDetail.activity.system')}
                          </div>
                          {roleLabel ? (
                            <Badge
                              variant="outline"
                              className={cn(
                                'font-normal',
                                roleToneClass(row.performedByRole),
                              )}
                            >
                              {roleLabel}
                            </Badge>
                          ) : null}
                          {/* IP va qurilma — nizoda «kim» degan savolga
                              qo'shimcha dalil. Faqat shu admin sahifasida. */}
                          {row.ipAddress || row.userAgent ? (
                            <div className="space-y-0.5 text-[11px] text-muted-foreground">
                              {row.ipAddress ? (
                                <div className="flex items-center gap-1">
                                  <Globe className="size-3 shrink-0" />
                                  <span className="font-mono tabular-nums">
                                    {row.ipAddress}
                                  </span>
                                </div>
                              ) : null}
                              {deviceLabel(row.userAgent) ? (
                                <div className="flex items-center gap-1">
                                  {parseDevice(row.userAgent ?? null).mobile ? (
                                    <Smartphone className="size-3 shrink-0" />
                                  ) : (
                                    <Laptop className="size-3 shrink-0" />
                                  )}
                                  <span>{deviceLabel(row.userAgent)}</span>
                                </div>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(row.createdAt)}
                      </TableCell>
                    </TableRow>
                    {expanded && hasMeta ? (
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableCell colSpan={7} className="px-6 py-3">
                          <OrderMetadataPanel metadata={row.metadata} />
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>
    </div>
  );
}
