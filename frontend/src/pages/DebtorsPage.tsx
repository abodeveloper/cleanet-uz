import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Banknote, Phone, Eye, AlertTriangle, Users, Calendar, Coins } from 'lucide-react';
import {
  useDebtorsSummary,
  type Debtor,
} from '@/modules/customers';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  IconActionButton,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { CustomerDebtDialog } from '@/components/customers/CustomerDebtDialog';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn, formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { useTranslation, useFormatDate } from '@/i18n';

function SummaryCard({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: typeof Banknote;
  label: string;
  value: string;
  tone?: 'amber' | 'red' | 'default';
}) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <div
          className={cn(
            'flex size-10 items-center justify-center rounded-md',
            tone === 'red'
              ? 'bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400'
              : tone === 'amber'
                ? 'bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400'
                : 'bg-muted text-muted-foreground',
          )}
        >
          <Icon className="size-5" />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-lg font-bold tabular-nums">{value}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function DebtorsPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const navigate = useNavigate();
  const { data: summary } = useDebtorsSummary();
  const [repayTarget, setRepayTarget] = useState<Debtor | null>(null);

  const { search, setSearch, filters, setFilter, clearAll, hasActiveFilters, params } =
    useListFilters({ overdueOnly: '' }, 300, { defaultSortBy: 'debtBalance', defaultSortOrder: 'desc' });

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('debtors.title')}
        description={t('debtors.description')}
        icon={Coins}
        help={(compact) => <StaffGuideButton now={{ cashier: 'debt' }} money compact={compact} />}
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryCard
          icon={Banknote}
          label={t('debtors.summary.totalDebt')}
          value={formatMoney(summary?.totalDebt ?? 0)}
          tone="amber"
        />
        <SummaryCard
          icon={Users}
          label={t('debtors.summary.debtorCount')}
          value={String(summary?.debtorCount ?? 0)}
        />
        <SummaryCard
          icon={AlertTriangle}
          label={t('debtors.summary.overdue')}
          value={`${formatMoney(summary?.overdueAmount ?? 0)}${summary?.overdueCount ? ` (${summary.overdueCount})` : ""}`}
          tone="red"
        />
      </div>

      <PaginatedListView<Debtor>
        toolbar={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('debtors.searchPlaceholder')}
            filters={[
              {
                key: 'overdueOnly',
                label: t('debtors.filters.overdue'),
                value: filters.overdueOnly,
                options: [{ value: 'true', label: t('debtors.filters.overdueOnly') }],
                onChange: (value) => setFilter('overdueOnly', value),
              },
            ]}
            onClear={clearAll}
            showClear={hasActiveFilters}
          />
        }
        queryKey={['customers', 'debtors', params]}
        url="/customers/debtors"
        params={params}
        emptyTitle={t('debtors.empty')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(debtors, { rowOffset }) => (
          <Table phone="cards">
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <TableHead>{t('common.fields.fullName')}</TableHead>
                <TableHead>{t('common.fields.phone')}</TableHead>
                <TableHead>{t('common.fields.debt')}</TableHead>
                <TableHead>{t('debtors.fields.dueDate')}</TableHead>
                <TableHead>{t('debtors.fields.unpaidOrders')}</TableHead>
                <TableHead className="text-right">{t('common.fields.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {debtors.map((d, index) => (
                <TableRow
                  key={d.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/customers/${d.id}`)}
                >
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="font-medium">{d.fullName}</TableCell>
                  <TableCell className="text-sm">{formatPhoneOrDash(d.phoneNumber)}</TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums text-amber-600">
                      {formatMoney(d.debtBalance)}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm">
                    {d.debtDueAt ? (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1',
                          d.overdue ? 'font-medium text-red-600' : 'text-muted-foreground',
                        )}
                      >
                        <Calendar className="size-3.5" />
                        {formatDate(d.debtDueAt)}
                        {d.overdue && (
                          <span className="rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:bg-red-400/12 dark:text-red-400">
                            {t('debtors.overdue')}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground/50">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{d.unpaidOrders}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRepayTarget(d);
                        }}
                      >
                        {t('customers.debt.repay')}
                      </Button>
                      <IconActionButton
                        label={t('common.actions.call')}
                        onClick={(e) => {
                          e.stopPropagation();
                          window.location.href = `tel:${d.phoneNumber}`;
                        }}
                      >
                        <Phone className="size-4" />
                      </IconActionButton>
                      <IconActionButton
                        label={t('common.actions.details')}
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/customers/${d.id}`);
                        }}
                      >
                        <Eye className="size-4" />
                      </IconActionButton>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      {repayTarget && (
        <CustomerDebtDialog
          open={!!repayTarget}
          onOpenChange={(open) => !open && setRepayTarget(null)}
          customerId={repayTarget.id}
          debt={Number(repayTarget.debtBalance)}
          debtDueAt={repayTarget.debtDueAt}
        />
      )}
    </div>
  );
}
