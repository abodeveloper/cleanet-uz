import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus, Users, Eye, Trash2 } from 'lucide-react';
import { queryKeys } from '@/api';
import {
  createCustomerSchema,
  useCreateCustomer,
  useDeleteCustomer,
  DEFAULT_CUSTOMER_FORM_VALUES,
  CUSTOMER_SEGMENTS,
  CUSTOMER_SOURCES,
  type CreateCustomerFormData,
  type Customer,
} from '@/modules/customers';
import { FormDialog } from '@/components/forms';
import { CustomerFormFields } from '@/components/customers/CustomerFormFields';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { PageHeader, PaginatedListView, ListToolbar, ConfirmDialog, IconActionButton, SortableTableHead, TableIndexHead, TableIndexCell, DateRangeFilter, DateRangeChips, TelegramLinkCell } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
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
import { useTranslation, useFormatDate } from '@/i18n';

export function CustomersPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const canManage = ['company_admin', 'operator'].includes(currentUser?.role ?? '');
  const canDelete = canManage;
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null);
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort } =
    useListFilters(
      { hasDebt: '', segment: '', source: '', period: '', dateFrom: '', dateTo: '' },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  const createCustomer = useCreateCustomer();
  const deleteCustomer = useDeleteCustomer();
  const form = useForm<CreateCustomerFormData>({
    resolver: zodResolver(createCustomerSchema),
    defaultValues: DEFAULT_CUSTOMER_FORM_VALUES,
  });

  const openCreate = () => {
    form.reset(DEFAULT_CUSTOMER_FORM_VALUES);
    setModalOpen(true);
  };

  const handleCreate = async (data: CreateCustomerFormData) => {
    const customer = await createCustomer.mutateAsync(data);
    setModalOpen(false);
    navigate(`/customers/${customer.id}`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteCustomer.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('customers.title')}
        description={t('customers.description')}
        icon={Users}
        action={
          canManage ? (
            <Button onClick={openCreate}>
              <Plus size={16} />
              {t('customers.actions.new')}
            </Button>
          ) : undefined
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('customers.searchPlaceholder')}
        dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
        filters={[
          {
            key: 'hasDebt',
            label: t('customers.filters.debt'),
            value: filters.hasDebt,
            options: [{ value: 'true', label: t('customers.filters.withDebt') }],
            onChange: (value) => setFilter('hasDebt', value),
          },
          {
            key: 'segment',
            label: t('customers.filters.segment'),
            value: filters.segment,
            options: CUSTOMER_SEGMENTS.map((value) => ({
              value,
              label: t(`customerSegment.${value}`),
            })),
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
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<Customer>
        queryKey={queryKeys.customers.all}
        url="/customers"
        params={params}
        emptyTitle={t('customers.empty.title')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
        emptyAction={
          canManage ? (
            <Button onClick={openCreate}>{t('customers.actions.new')}</Button>
          ) : undefined
        }
      >
        {(customers, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t('common.fields.fullName')}
                  column="fullName"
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
                  <TableCell className="font-medium">{c.fullName}</TableCell>
                  <TableCell>
                    <CustomerSegmentBadge segment={c.segment} />
                  </TableCell>
                  <TableCell>
                    <div className="text-sm">
                      <p>{formatPhoneOrDash(c.phoneNumber)}</p>
                      {c.phoneNumber2 && (
                        <p className="text-muted-foreground">{formatPhoneOrDash(c.phoneNumber2)}</p>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[180px] truncate text-sm text-muted-foreground">
                    {formatCustomerSource(c, t)}
                  </TableCell>
                  <TableCell>
                    <TelegramLinkCell
                      linked={Boolean(c.telegramChatId)}
                      username={c.telegramUsername}
                      linkedPhone={c.telegramLinkedPhone}
                    />
                  </TableCell>
                  <TableCell>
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

      <FormDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={t('customers.actions.new')}
        description={t('customers.createDialog.description')}
        form={form}
        onSubmit={handleCreate}
        isSubmitting={createCustomer.isPending}
        submitLabel={t('common.actions.create')}
        className="sm:max-w-lg"
      >
        <CustomerFormFields />
      </FormDialog>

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
    </div>
  );
}
