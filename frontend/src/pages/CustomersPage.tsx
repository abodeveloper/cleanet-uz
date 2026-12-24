import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Users, Eye, Trash2, Ban, CircleCheck, List, Map as MapIcon } from 'lucide-react';
import { queryKeys } from '@/api';
import {
  useDeleteCustomer,
  useToggleCustomerActive,
  buildCustomerSegmentOptions,
  CUSTOMER_SOURCES,
  CUSTOMER_STAGES,
  useCustomerStageCounts,
  type Customer,
  type CustomerStage,
} from '@/modules/customers';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { CustomerBlacklistBadge } from '@/components/customers/CustomerBlacklistBadge';
import { CustomersMap } from '@/components/customers/CustomersMap';
import { WinbackPanel } from '@/components/customers/WinbackPanel';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  listSort,
  ConfirmDialog,
  IconActionButton,
  SortableTableHead,
  TableIndexHead,
  TableIndexCell,
  DateRangeFilter,
  FilterCountChips,
  TelegramLinkCell,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { formatCustomerSource } from '@/lib/customer-display';
import { useAuthStore } from '@/stores/auth-store';
import { canDeleteCustomer, canManageCustomers } from '@/lib/role-access';
import { useTranslation, useFormatDate } from '@/i18n';

export function CustomersPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.user?.role);
  const allowedActions = useCompanyAllowedActions();
  const canManage = canManageCustomers(role, allowedActions);
  const canDelete = canDeleteCustomer(role);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const [blockTarget, setBlockTarget] = useState<Customer | null>(null);
  const statusFilterOptions = [
    { value: 'false', label: t('common.status.inactive') },
    {
      value: 'all',
      label: t('common.filters.all', { label: t('customers.filters.status') }),
    },
  ];
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort, setSort } =
    useListFilters(
      { stage: '', hasDebt: '', hasOpenOrder: '', hasLocation: '', promoSms: '', segment: '', source: '', isActive: '', period: '', dateFrom: '', dateTo: '' },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  // Ko'rinish — URL'da (`view=map`), filtrlar ikkala ko'rinishga umumiy.
  const [searchParams, setSearchParams] = useSearchParams();
  const view = searchParams.get('view') === 'map' ? 'map' : 'list';
  const setView = (next: string) =>
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next === 'map') params.set('view', 'map');
        else params.delete('view');
        return params;
      },
      { replace: true },
    );

  const { data: stageCounts } = useCustomerStageCounts(params);
  const lapsedList = filters.stage === 'lapsed' && view === 'list';

  const sort = listSort({ sortBy, sortOrder, setSort }, [
    { value: 'createdAt:desc', label: t('common.sort.newest') },
    { value: 'createdAt:asc', label: t('common.sort.oldest') },
    { value: 'fullName:asc', label: t('common.sort.name') },
    { value: 'debtBalance:desc', label: t('common.sort.debtHigh') },
    { value: 'phoneNumber:asc', label: t('common.sort.phone') },
    { value: 'segment:asc', label: t('common.sort.segment') },
    { value: 'source:asc', label: t('common.sort.source') },
  ]);

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  const deleteCustomer = useDeleteCustomer();
  const toggleActive = useToggleCustomerActive();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteCustomer.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const handleToggleActive = async () => {
    if (!blockTarget) return;
    await toggleActive.mutateAsync({
      id: blockTarget.id,
      isActive: !blockTarget.isActive,
    });
    setBlockTarget(null);
  };

  // Xarita ham, ro'yxat ham shu filtr bilan.
  const toolbar = (
    <ListToolbar
      search={search}
      onSearchChange={setSearch}
      searchPlaceholder={t('customers.searchPlaceholder')}
      dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
      filters={[
        {
          key: 'isActive',
          label: t('customers.filters.status'),
          emptyLabel: t('customers.filters.statusActiveOnly'),
          value: filters.isActive,
          options: statusFilterOptions,
          onChange: (value) => setFilter('isActive', value),
        },
        {
          key: 'hasDebt',
          label: t('customers.filters.debt'),
          value: filters.hasDebt,
          options: [{ value: 'true', label: t('customers.filters.withDebt') }],
          onChange: (value) => setFilter('hasDebt', value),
        },
        {
          key: 'hasOpenOrder',
          label: t('customers.filters.openOrder'),
          value: filters.hasOpenOrder,
          options: [{ value: 'true', label: t('customers.filters.withOpenOrder') }],
          onChange: (value) => setFilter('hasOpenOrder', value),
        },
        {
          key: 'hasLocation',
          label: t('customers.filters.location'),
          value: filters.hasLocation,
          options: [
            { value: 'true', label: t('customers.filters.withLocation') },
            { value: 'false', label: t('customers.filters.withoutLocation') },
          ],
          onChange: (value) => setFilter('hasLocation', value),
        },
        {
          key: 'promoSms',
          label: t('customers.filters.promoSms'),
          value: filters.promoSms,
          options: [
            { value: 'yes', label: t('customers.filters.promoSmsYes') },
            { value: 'no', label: t('customers.filters.promoSmsNo') },
          ],
          onChange: (value) => setFilter('promoSms', value),
        },
        {
          key: 'segment',
          label: t('customers.filters.segment'),
          value: filters.segment,
          options: buildCustomerSegmentOptions(t, { withDescription: false }),
          onChange: (value) => setFilter('segment', value),
        },
        {
          key: 'source',
          label: t('customers.filters.source'),
          value: filters.source,
          options: CUSTOMER_SOURCES.map((value) => ({
            value,
            label: t(`customerSource.${value}`),
          })),
          onChange: (value) => setFilter('source', value),
        },
      ]}
      sort={sort}
      onClear={clearAll}
      showClear={hasActiveFilters}
    />
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('customers.title')}
        description={t('customers.description')}
        icon={Users}
        primary={canManage ? { label: t('customers.actions.new'), shortLabel: t('common.actions.new'), icon: Plus, to: '/customers/new' } : null}
      />

      <Tabs value={view} onValueChange={setView}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="list" className={segmentTabsTrigger}>
              <List className="size-3.5 shrink-0 opacity-70" />
              {t('customers.views.list')}
            </TabsTrigger>
            <TabsTrigger value="map" className={segmentTabsTrigger}>
              <MapIcon className="size-3.5 shrink-0 opacity-70" />
              {t('customers.views.map')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      <FilterCountChips
        activeValue={filters.stage}
        onSelect={(value) => setFilter('stage', value)}
        items={[
          { value: '', label: t('customers.stageFilter.all'), count: stageCounts?.all },
          ...CUSTOMER_STAGES.map((stage) => ({
            value: stage,
            label: t(`customers.stageFilter.${stage}`),
            count: stageCounts?.[stage],
          })),
        ]}
      />

      {/* «Yo'qotilgan» — o'z ro'yxati: qaytarish ishi shu yerda. */}
      {lapsedList ? <WinbackPanel /> : null}

      {lapsedList ? null : view === 'map' ? (
        <>
          {toolbar}
          <CustomersMap
            params={params}
            onShowMissing={() =>
              setSearchParams(
                (prev) => {
                  const next = new URLSearchParams(prev);
                  next.delete('view');
                  next.set('hasLocation', 'false');
                  return next;
                },
                { replace: true },
              )
            }
          />
        </>
      ) : (
        <PaginatedListView<Customer>
          toolbar={toolbar}
          queryKey={queryKeys.customers.all}
          url="/customers"
          params={params}
          emptyTitle={t('customers.empty.title')}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearAll}
          emptyAction={
            canManage ? (
              <Button asChild>
                <Link to="/customers/new">{t('customers.actions.new')}</Link>
              </Button>
            ) : undefined
          }
        >
          {(customers, { rowOffset }) => (
            <Table phone="cards">
              <TableHeader>
                <TableRow>
                  <TableIndexHead />
                  <SortableTableHead
                    label={t('common.fields.fullName')}
                    column="fullName"
                    pinned
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                  />
                  <SortableTableHead
                    label={t('customers.fields.segment')}
                    column="segment"
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                  />
                  <SortableTableHead
                    label={t('common.fields.phone')}
                    column="phoneNumber"
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                    className="whitespace-nowrap"
                  />
                  <SortableTableHead
                    label={t('customers.fields.source')}
                    column="source"
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                  />
                  <TableHead>{t('common.fields.telegram')}</TableHead>
                  <SortableTableHead
                    label={t('common.fields.debt')}
                    column="debtBalance"
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                  />
                  <SortableTableHead
                    label={t('common.fields.createdAt')}
                    column="createdAt"
                    sortBy={sortBy!}
                    sortOrder={sortOrder!}
                    onSort={toggleSort!}
                  />
                  <TableHead className="whitespace-nowrap">{t('customers.filters.status')}</TableHead>
                  <TableHead className="text-right">{t('common.fields.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c, index) => (
                  <TableRow
                    key={c.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/customers/${c.id}`)}
                  >
                    <TableIndexCell index={index} rowOffset={rowOffset} />
                    <TableCell pinned>
                      <div className="flex flex-wrap items-center gap-2">
                        {c.nameUnknown ? (
                          <span className="text-muted-foreground italic">
                            {t('customers.unknownName')}
                          </span>
                        ) : (
                          <span className="font-medium">{c.fullName}</span>
                        )}
                        {c.stage ? <CustomerStageBadge stage={c.stage} /> : null}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {c.segment ? (
                        <CustomerSegmentBadge segment={c.segment} />
                      ) : (
                        <span className="text-sm text-muted-foreground">{t('customerSegment.none')}</span>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="text-sm">
                        <p>{formatPhoneOrDash(c.phoneNumber)}</p>
                        {c.phoneNumber2 && (
                          <p className="text-muted-foreground">{formatPhoneOrDash(c.phoneNumber2)}</p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="max-w-[220px] whitespace-normal text-sm text-muted-foreground">
                      {formatCustomerSource(c, t)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <TelegramLinkCell
                        linked={Boolean(c.telegramChatId)}
                        username={c.telegramUsername}
                        linkedPhone={c.telegramLinkedPhone}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span
                        className={
                          Number(c.debtBalance) > 0
                            ? 'font-semibold text-amber-600'
                            : 'text-emerald-600'
                        }
                      >
                        {formatMoney(c.debtBalance)}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                      {formatDateTime(c.createdAt)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={c.isActive ? 'success' : 'danger'}>
                          {c.isActive ? t('common.status.active') : t('common.status.inactive')}
                        </Badge>
                        {c.isBlacklisted ? <CustomerBlacklistBadge /> : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <IconActionButton
                          label={t('common.actions.details')}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/customers/${c.id}`);
                          }}
                        >
                          <Eye className="size-4" />
                        </IconActionButton>
                        {canManage && (
                          <IconActionButton
                            label={
                              c.isActive
                                ? t('customers.block.deactivate')
                                : t('customers.block.activate')
                            }
                            className={
                              c.isActive
                                ? 'text-amber-600 hover:bg-amber-500/10 hover:text-amber-600'
                                : 'text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-600'
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setBlockTarget(c);
                            }}
                          >
                            {c.isActive ? (
                              <Ban className="size-4" />
                            ) : (
                              <CircleCheck className="size-4" />
                            )}
                          </IconActionButton>
                        )}
                        {canDelete && (
                          <IconActionButton
                            label={t('common.actions.delete')}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(c);
                            }}
                          >
                            <Trash2 className="size-4" />
                          </IconActionButton>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </PaginatedListView>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('customers.delete.title')}
        description={t('customers.delete.description', {
          name: deleteTarget?.fullName ?? '',
        })}
        onConfirm={handleDelete}
        isLoading={deleteCustomer.isPending}
      />

      <ConfirmDialog
        open={!!blockTarget}
        onOpenChange={(open) => !open && setBlockTarget(null)}
        title={
          blockTarget?.isActive
            ? t('customers.block.deactivateTitle')
            : t('customers.block.activateTitle')
        }
        description={
          blockTarget?.isActive
            ? t('customers.block.deactivateDescription', { name: blockTarget?.fullName ?? '' })
            : t('customers.block.activateDescription', { name: blockTarget?.fullName ?? '' })
        }
        confirmLabel={
          blockTarget?.isActive
            ? t('customers.block.deactivate')
            : t('customers.block.activate')
        }
        confirmVariant={blockTarget?.isActive ? 'destructive' : 'default'}
        onConfirm={handleToggleActive}
        isLoading={toggleActive.isPending}
      />
    </div>
  );
}

const STAGE_BADGE: Record<CustomerStage, 'muted' | 'info' | 'warning'> = {
  lead: 'info',
  customer: 'muted',
  regular: 'muted',
  lapsed: 'warning',
};

/** Odam bosqichi — server buyurtmalardan hisoblaydi (ustunda saqlanmaydi). */
function CustomerStageBadge({ stage }: { stage: CustomerStage }) {
  const { t } = useTranslation();
  // Oddiy mijoz — odatiy holat, belgisiz (har qatorda bir xil yozuv shovqin).
  if (stage === 'customer') return null;
  return (
    <Badge variant={STAGE_BADGE[stage]} className="whitespace-nowrap">
      {t(`customers.stageBadge.${stage}`)}
    </Badge>
  );
}
