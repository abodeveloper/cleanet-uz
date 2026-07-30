import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Building2, Plus, Settings } from 'lucide-react';
import { queryKeys } from '@/api';
import { formatPhoneOrDash } from '@/lib/phone';
import {
  createCompanySchema,
  updateCompanyStatusSchema,
  useCreateCompany,
  useUpdateCompanyStatus,
  type CreateCompanyFormData,
  type Company,
  type UpdateCompanyStatusFormData,
} from '@/modules/companies';
import { FormDialog, FormInput, FormSelect } from '@/components/forms';
import { PageHeader, PaginatedListView, ListToolbar, IconActionButton, SortableTableHead, TableIndexHead, TableIndexCell, DateRangeFilter, DateRangeChips } from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

export function CompaniesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { subscriptionStatus, subscriptionStatusOptions } = useLabels();
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort } =
    useListFilters(
      { subscriptionStatus: '', period: '', dateFrom: '', dateTo: '' },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };
  const [createOpen, setCreateOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [selected, setSelected] = useState<Company | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    companyName: string;
    adminFullName: string;
    phone: string;
    password: string;
  } | null>(null);

  const createCompany = useCreateCompany();
  const updateStatus = useUpdateCompanyStatus();

  const createForm = useForm<CreateCompanyFormData>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: {
      name: '',
      phone: '',
      subscriptionStatus: 'trial',
      adminFullName: '',
      adminPhone: '',
      adminPassword: '',
    },
  });

  const statusForm = useForm<UpdateCompanyStatusFormData>({
    resolver: zodResolver(updateCompanyStatusSchema),
    defaultValues: { subscriptionStatus: 'active' },
  });

  const handleCreate = async (data: CreateCompanyFormData) => {
    const result = await createCompany.mutateAsync(data);
    setCreatedCredentials({
      companyName: result.company.name,
      adminFullName: result.initialAdmin.fullName,
      phone: result.initialAdmin.phone,
      password: result.initialAdmin.temporaryPassword,
    });
    createForm.reset();
    setCreateOpen(false);
    setCredentialsOpen(true);
  };

  const openStatusModal = (company: Company) => {
    setSelected(company);
    statusForm.reset({ subscriptionStatus: company.subscriptionStatus });
    setStatusOpen(true);
  };

  const handleStatusSave = async (data: UpdateCompanyStatusFormData) => {
    if (!selected) return;
    await updateStatus.mutateAsync({ id: selected.id, data });
    setStatusOpen(false);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('companies.title')}
        description={t('companies.description')}
        icon={Building2}
        action={
          <Button onClick={() => setCreateOpen(true)}>
            <Plus size={16} />
            {t('companies.actions.new')}
          </Button>
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('companies.searchPlaceholder')}
        dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
        filters={[
          {
            key: 'subscriptionStatus',
            label: t('companies.filters.subscription'),
            value: filters.subscriptionStatus,
            options: subscriptionStatusOptions,
            onChange: (value) => setFilter('subscriptionStatus', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <DateRangeChips value={dateRangeValue} onChange={setFilters} />

      <PaginatedListView<Company>
        queryKey={queryKeys.companies.all}
        url="/companies"
        params={params}
        emptyTitle={t('companies.empty.title')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
        emptyAction={
          <Button onClick={() => setCreateOpen(true)}>
            {t('companies.actions.new')}
          </Button>
        }
      >
        {(companies, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t('common.fields.company')}
                  column="name"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.phone')}
                  column="phone"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.status')}
                  column="subscriptionStatus"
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
              {companies.map((company, index) => (
                <TableRow key={company.id}>
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="font-semibold">{company.name}</TableCell>
                  <TableCell>{formatPhoneOrDash(company.phone)}</TableCell>
                  <TableCell>
                    <StatusBadge
                      status={company.subscriptionStatus}
                      labels={subscriptionStatus}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(company.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <IconActionButton
                      label={t('companies.actions.changeStatus')}
                      onClick={() => openStatusModal(company)}
                    >
                      <Settings className="size-4" />
                    </IconActionButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={t('companies.actions.new')}
        description={t('companies.createDialog.description')}
        form={createForm}
        onSubmit={handleCreate}
        isSubmitting={createCompany.isPending}
        className="max-w-lg"
        submitLabel={t('common.actions.create')}
      >
        <FormInput<CreateCompanyFormData>
          name="name"
          label={t('common.fields.companyName')}
        />
        <FormInput<CreateCompanyFormData>
          name="phone"
          label={t('common.fields.phone')}
          phone
        />
        <FormSelect<CreateCompanyFormData>
          name="subscriptionStatus"
          label={t('common.fields.subscriptionStatus')}
          options={subscriptionStatusOptions}
        />
        <div className="rounded-md border border-border bg-muted/30 p-4">
          <p className="mb-3 text-sm font-semibold">
            {t('companies.createDialog.adminSection')}
          </p>
          <div className="space-y-3">
            <FormInput<CreateCompanyFormData>
              name="adminFullName"
              label={t('companies.fields.adminName')}
            />
            <FormInput<CreateCompanyFormData>
              name="adminPhone"
              label={t('companies.fields.adminPhone')}
              phone
            />
            <FormInput<CreateCompanyFormData>
              name="adminPassword"
              label={t('companies.fields.adminPasswordHint')}
              type="password"
            />
          </div>
        </div>
      </FormDialog>

      <FormDialog
        open={statusOpen}
        onOpenChange={setStatusOpen}
        title={t('common.fields.subscriptionStatus')}
        description={selected?.name}
        form={statusForm}
        onSubmit={handleStatusSave}
        isSubmitting={updateStatus.isPending}
      >
        <FormSelect<UpdateCompanyStatusFormData>
          name="subscriptionStatus"
          label={t('companies.statusDialog.newStatus')}
          options={subscriptionStatusOptions}
        />
      </FormDialog>

      <Dialog open={credentialsOpen} onOpenChange={setCredentialsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('companies.credentialsDialog.title')}</DialogTitle>
            <DialogDescription>
              {t('companies.credentialsDialog.description')}
            </DialogDescription>
          </DialogHeader>
          {createdCredentials && (
            <DialogBody className="space-y-2 text-sm">
              {[
                [t('common.fields.company'), createdCredentials.companyName],
                [t('companies.credentialsDialog.adminLabel'), createdCredentials.adminFullName],
                [t('common.fields.phone'), formatPhoneOrDash(createdCredentials.phone)],
                [t('common.fields.password'), createdCredentials.password],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between rounded-md bg-emerald-500/10 px-4 py-3"
                >
                  <span className="text-muted-foreground">{label}</span>
                  <strong className="text-primary">{value}</strong>
                </div>
              ))}
            </DialogBody>
          )}
          <DialogFooter>
            <Button onClick={() => setCredentialsOpen(false)}>
              {t('common.actions.understood')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
