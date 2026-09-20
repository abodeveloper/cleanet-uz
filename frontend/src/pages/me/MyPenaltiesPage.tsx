import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Scale, TriangleAlert } from 'lucide-react';
import {
  EmptyState,
  ListToolbar,
  LoadingState,
  PageHeader,
} from '@/components/common';
import { FinanceSummaryCard } from '@/pages/finance/FinanceSummaryCard';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Pagination, DEFAULT_PAGE_SIZE } from '@/modules/pagination';
import {
  useMyPenalties,
  type MyPenaltyItem,
} from '@/modules/payroll';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

type SourceFilter = '' | 'liability' | 'rewash' | 'manual' | 'discrepancy';
type StatusFilter = '' | 'open' | 'settled' | 'recorded';

function StatusBadge({ item }: { item: MyPenaltyItem }) {
  const { t } = useTranslation();
  if (item.status === 'open') {
    return (
      <Badge variant="warning" className="whitespace-nowrap">
        {t('myPenalties.statusOpen')}
      </Badge>
    );
  }
  if (item.status === 'settled') {
    const label =
      item.settlementMethod === 'cash'
        ? t('myPay.liabilitySettledCash')
        : item.settlementMethod === 'payroll'
          ? t('myPay.liabilitySettledPayroll')
          : t('myPenalties.statusSettled');
    return (
      <Badge variant="success" className="whitespace-nowrap">
        {label}
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className="whitespace-nowrap">
      {t('myPenalties.statusRecorded')}
    </Badge>
  );
}

function SourceBadge({ source }: { source: MyPenaltyItem['source'] }) {
  const { t } = useTranslation();
  // Tur allaqachon «nima» ni aytadi; bu yerda faqat «qanday yozilgan».
  const label =
    source === 'manual'
      ? t('myPenalties.sourceManual')
      : t('myPenalties.sourceSystem');
  return <Badge variant="muted">{label}</Badge>;
}

function noteText(item: MyPenaltyItem): string | null {
  return item.rejectReason || item.note || null;
}

function roleLabel(
  role: string | null | undefined,
  roles: Record<string, string>,
): string | null {
  if (!role) return null;
  return roles[role] ?? role;
}

function RecordedByCell({ item }: { item: MyPenaltyItem }) {
  const labels = useLabels();
  if (!item.recordedByName) {
    return <span className="text-muted-foreground">—</span>;
  }
  const role = roleLabel(item.recordedByRole, labels.roles as Record<string, string>);
  return (
    <div className="space-y-0.5">
      <p className="font-medium">{item.recordedByName}</p>
      {role ? (
        <p className="text-xs text-muted-foreground">{role}</p>
      ) : null}
    </div>
  );
}

/**
 * Barcha jarimalar — kechish majburiyati, qayta yuvish va qo‘lda kiritilgan.
 */
export function MyPenaltiesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data, isLoading } = useMyPenalties();

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search, 250);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = debounced.trim().toLowerCase();
    return (data?.items ?? []).filter((item) => {
      if (sourceFilter && item.source !== sourceFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        item.note ?? '',
        item.rejectReason ?? '',
        item.customerName ?? '',
        item.serviceName ?? '',
        item.orderNumber != null ? String(item.orderNumber) : '',
        item.penaltyType,
        item.recordedByName ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [data?.items, debounced, sourceFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / limit));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * limit, safePage * limit);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={t('nav.myPenalties')}
          description={t('myPenalties.description')}
          icon={Scale}
        />
        <LoadingState />
      </div>
    );
  }

  const summary = data?.summary;
  const openTotal = Number(summary?.openTotal ?? 0);
  const total = Number(summary?.total ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.myPenalties')}
        description={t('myPenalties.description')}
        icon={Scale}
      />

      <div className="flex gap-3 rounded-xl border border-border/60 bg-muted/40 px-3.5 py-3 text-sm">
        <Scale className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium leading-snug">
            {t('myPenalties.pipelineTitle')}
          </p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {t('myPenalties.pipelineBody')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <FinanceSummaryCard
          icon={TriangleAlert}
          label={t('myPenalties.openTotal')}
          value={formatMoney(openTotal)}
          tone={openTotal > 0 ? 'red' : 'default'}
          hint={t('myPenalties.openHint', {
            count: String(summary?.openCount ?? 0),
          })}
        />
        <FinanceSummaryCard
          icon={Scale}
          label={t('myPenalties.allTotal')}
          value={formatMoney(total)}
          tone="amber"
          hint={t('myPenalties.allHint')}
        />
        <FinanceSummaryCard
          icon={Scale}
          label={t('myPenalties.manualTotal')}
          value={formatMoney(Number(summary?.recordedTotal ?? 0))}
          tone="default"
          hint={t('myPenalties.manualHint')}
        />
      </div>

      <ListToolbar
        search={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder={t('myPenalties.searchPlaceholder')}
        filters={[
          {
            key: 'source',
            label: t('myPenalties.filterSource'),
            value: sourceFilter,
            onChange: (v) => {
              setSourceFilter(v as SourceFilter);
              setPage(1);
            },
            options: [
              {
                value: 'liability',
                label: t('myPenalties.sourceLiability'),
              },
              { value: 'rewash', label: t('myPenalties.sourceRewash') },
              {
                value: 'discrepancy',
                label: t('penaltyTypes.payment_discrepancy'),
              },
              { value: 'manual', label: t('myPenalties.sourceManual') },
            ],
          },
          {
            key: 'status',
            label: t('common.fields.status'),
            value: statusFilter,
            onChange: (v) => {
              setStatusFilter(v as StatusFilter);
              setPage(1);
            },
            options: [
              { value: 'open', label: t('myPenalties.statusOpen') },
              { value: 'settled', label: t('myPenalties.statusSettled') },
              { value: 'recorded', label: t('myPenalties.statusRecorded') },
            ],
          },
        ]}
      />

      {filtered.length === 0 ? (
        <EmptyState
          title={t('myPenalties.emptyTitle')}
          description={t('myPenalties.emptyDescription')}
          icon={Scale}
        />
      ) : (
        <Card>
          <CardContent className="space-y-4 p-0 pb-4">
            <div className="space-y-3 p-4 md:hidden">
              {paged.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-lg border border-border p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <PenaltyTypeBadge type={item.penaltyType} />
                      <SourceBadge source={item.source} />
                    </div>
                    <p className="font-semibold tabular-nums text-destructive">
                      −{formatMoney(Number(item.amount))}
                    </p>
                  </div>
                  {item.orderId ? (
                    <Link
                      to={`/orders/${item.orderId}`}
                      className="font-mono text-sm font-medium text-primary hover:underline"
                    >
                      #{item.orderNumber ?? '—'}
                    </Link>
                  ) : null}
                  {noteText(item) ? (
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {t('common.fields.notes')}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {noteText(item)}
                      </p>
                    </div>
                  ) : null}
                  {item.recordedByName ? (
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {t('myPenalties.recordedBy')}
                      </p>
                      <RecordedByCell item={item} />
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge item={item} />
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('penaltyTypes.label')}</TableHead>
                    <TableHead>{t('common.fields.notes')}</TableHead>
                    <TableHead>{t('myPenalties.recordedBy')}</TableHead>
                    <TableHead>{t('myPenalties.colSource')}</TableHead>
                    <TableHead>{t('finance.waivers.order')}</TableHead>
                    <TableHead>{t('finance.waivers.amount')}</TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t('common.fields.status')}
                    </TableHead>
                    <TableHead className="whitespace-nowrap">
                      {t('common.fields.createdAt')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <PenaltyTypeBadge type={item.penaltyType} />
                      </TableCell>
                      <TableCell className="max-w-[18rem]">
                        {noteText(item) ? (
                          <p className="text-sm text-muted-foreground">
                            {noteText(item)}
                          </p>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <RecordedByCell item={item} />
                      </TableCell>
                      <TableCell>
                        <SourceBadge source={item.source} />
                      </TableCell>
                      <TableCell>
                        {item.orderId ? (
                          <Link
                            to={`/orders/${item.orderId}`}
                            className="font-medium tabular-nums text-primary hover:underline"
                          >
                            #{item.orderNumber ?? '—'}
                          </Link>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="font-semibold tabular-nums text-destructive">
                          −{formatMoney(Number(item.amount))}
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <StatusBadge item={item} />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <Pagination
              meta={{
                total: filtered.length,
                page: safePage,
                limit,
                totalPages,
                hasNextPage: safePage < totalPages,
                hasPrevPage: safePage > 1,
              }}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
              className="px-4"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
