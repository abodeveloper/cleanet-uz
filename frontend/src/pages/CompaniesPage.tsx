import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Building2, Plus } from 'lucide-react';
import { queryKeys } from '@/api';
import { formatPhoneOrDash } from '@/lib/phone';
import {
  createCompanySchema,
  useCreateCompany,
  type CreateCompanyFormData,
  type Company } from '@/modules/companies';
import { SubscriptionExpiryCell } from '@/components/subscription/SubscriptionExpiryCell';
import { TRIAL_DAY_OPTIONS } from '@/modules/subscription';
import { FormDialog, FormInput, FormSelect } from '@/components/forms';
import { CompanyLogo, PageHeader, PaginatedListView, ListToolbar, listSort, SortableTableHead, TableIndexHead, TableIndexCell, DateRangeFilter,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/utils';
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
import { usePlans } from '@/modules/entitlements';

export function CompaniesPage() {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { subscriptionState, subscriptionStatusOptions } = useLabels();
  const { data: plans } = usePlans();
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort, setSort } =
    useListFilters(
      {
        subscriptionStatus: '',
        plan: '',
        expiry: '',
        admin: '',
        archived: 'all',
        period: '',
        dateFrom: '',
        dateTo: '',
      },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  const archivedView = filters.archived || 'all';
  const listParams = { ...params, archived: archivedView };
  const hasActiveListFilters =
    hasActiveFilters &&
    !(
      archivedView === 'all' &&
      !search.trim() &&
      !filters.subscriptionStatus &&
      !filters.plan &&
      !filters.expiry &&
      !filters.admin &&
      !filters.period &&
      !filters.dateFrom &&
      !filters.dateTo
    );

  const sort = listSort({ sortBy, sortOrder, setSort }, [
    { value: 'createdAt:desc', label: t('common.sort.newest') },
    { value: 'createdAt:asc', label: t('common.sort.oldest') },
    { value: 'name:asc', label: t('common.sort.name') },
    { value: 'subscriptionStatus:asc', label: t('common.sort.status') },
    { value: 'subscriptionExpiresAt:asc', label: t('common.sort.expiresSoon') },
  ]);

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };
  const [createOpen, setCreateOpen] = useState(false);
  const [credentialsOpen, setCredentialsOpen] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    companyName: string;
    adminFullName: string;
    phone: string;
    password: string;
  } | null>(null);

  const navigate = useNavigate();
  const createCompany = useCreateCompany();

  const createForm = useForm<CreateCompanyFormData>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: {
      name: '',
      phone: '',
      trialDays: '14',
      isDemo: false,
      adminFullName: '',
      adminPhone: '',
      adminPassword: ''}});

  const handleCreate = async (data: CreateCompanyFormData) => {
    const result = await createCompany.mutateAsync(data);
    setCreatedCredentials({
      companyName: result.company.name,
      adminFullName: result.initialAdmin.fullName,
      phone: result.initialAdmin.phone,
      password: result.initialAdmin.temporaryPassword});
    createForm.reset();
    setCreateOpen(false);
    setCredentialsOpen(true);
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

      <PaginatedListView<Company>
        above={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('companies.searchPlaceholder')}
            // Qidiruv alohida qatorda: olti boshqaruv bir qatorda turganda qidiruv
            // maydoni torayib, yozuvi kesilardi (2026-12-05).
            filterLayout="stacked"
            dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
            filters={[
              {
                key: 'subscriptionStatus',
                label: t('companies.filters.subscription'),
                value: filters.subscriptionStatus,
                options: subscriptionStatusOptions,
                onChange: (value) => setFilter('subscriptionStatus', value)},
              // Tarif — «Tariflar va obuna» kartasidagi «N ta korxona» shu filtr bilan ochadi.
              {
                key: 'plan',
                label: t('companies.filters.plan'),
                value: filters.plan,
                options: (plans ?? []).map((p) => ({ value: p.code, label: p.name })),
                onChange: (value) => setFilter('plan', value)},
              {
                key: 'expiry',
                label: t('companies.filters.expiry'),
                value: filters.expiry,
                options: [
                  { value: 'expiring', label: t('companies.filters.expiringSoon') },
                  { value: 'grace', label: t('companies.filters.grace') },
                  { value: 'expired', label: t('companies.filters.expired') },
                  { value: 'unlimited', label: t('subscription.unlimited') },
                ],
                onChange: (value) => setFilter('expiry', value)},
              {
                key: 'admin',
                label: t('companies.filters.admin'),
                value: filters.admin,
                options: [{ value: 'none', label: t('companies.filters.noAdmin') }],
                onChange: (value) => setFilter('admin', value)},
              {
                key: 'archived',
                label: t('companies.view.label'),
                value: archivedView,
                options: [
                  { value: 'hide', label: t('companies.view.active') },
                  { value: 'only', label: t('companies.view.archived') },
                  { value: 'cleanup', label: t('companies.view.cleanup') },
                  { value: 'all', label: t('companies.view.all') },
                ],
                onChange: (value) => setFilter('archived', value)},
            ]}
            sort={sort}
            onClear={clearAll}
            showClear={hasActiveListFilters}
          />
        }
        queryKey={queryKeys.companies.all}
        url="/companies"
        params={listParams}
        emptyTitle={t('companies.empty.title')}
        hasActiveFilters={hasActiveListFilters}
        onClearFilters={clearAll}
        emptyAction={
          <Button onClick={() => setCreateOpen(true)}>
            {t('companies.actions.new')}
          </Button>
        }
      >
        {(companies, { rowOffset }) => (
          <Table phone="cards">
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
                <TableHead>{t('companies.filters.admin')}</TableHead>
                <TableHead className="whitespace-nowrap text-right">
                  {t('nav.orders')}
                </TableHead>
                <TableHead className="whitespace-nowrap text-right">
                  {t('nav.users')}
                </TableHead>
                <TableHead className="whitespace-nowrap text-right">
                  {t('subscription.fields.monthlyFee')}
                </TableHead>
                <SortableTableHead
                  label={t('common.fields.status')}
                  column="subscriptionStatus"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('subscription.fields.expiresAt')}
                  column="subscriptionExpiresAt"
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
              </TableRow>
            </TableHeader>
            <TableBody>
              {companies.map((company, index) => (
                // Butun qator bosiladi (mijozlar ro'yxatidagidek) — ilgari faqat
                // kichik tishli ikonka korxonani ochardi.
                <TableRow
                  key={company.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/companies/${company.id}`)}
                >
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="max-w-[12.5rem]">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="size-8 shrink-0 overflow-hidden rounded-lg bg-muted">
                        <CompanyLogo
                          logoUrl={company.logoUrl}
                          name={company.name}
                          alt={company.name}
                          className="size-full rounded-none"
                          fallbackClassName="text-xs"
                        />
                      </span>
                      {/* Telefon nom ostida — alohida ustun jadvalni ekrandan
                          chiqarib yuborardi; qidiruv telefon bo'yicha ham ishlaydi. */}
                      <span className="min-w-0">
                        <span className="block truncate font-semibold" title={company.name}>
                          {company.name}
                        </span>
                        <span className="block whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {formatPhoneOrDash(company.phone)}
                        </span>
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="max-w-[9rem]">
                    {company.primaryAdmin ? (
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                          {company.primaryAdmin.fullName.trim().charAt(0).toUpperCase()}
                        </span>
                        <span
                          className="truncate text-sm font-medium"
                          title={company.primaryAdmin.fullName}
                        >
                          {company.primaryAdmin.fullName}
                        </span>
                      </span>
                    ) : (
                      // «—» muammoni yashiradi: rahbarsiz korxonaga hech kim
                      // kira olmaydi, buni ro'yxatdan ko'rinib turishi kerak.
                      <Badge variant="danger" className="font-normal">
                        {t('companies.filters.noAdmin')}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">
                    {company.usagePreview?.orders ?? 0}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">
                    {company.usagePreview?.users ?? 0}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">
                    {company.monthlyFee ? formatMoney(company.monthlyFee) : '—'}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={company.state}
                      labels={subscriptionState}
                    />
                  </TableCell>
                  <TableCell>
                    <SubscriptionExpiryCell
                      expiresAt={company.subscriptionExpiresAt}
                      isUnlimited={company.isUnlimited}
                      // Arxivda muddat kuchda emas — «31 kun qoldi» deb
                      // ko'rsatish yolg'on bo'lardi.
                      archived={!company.isActive}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDate(company.createdAt)}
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
          name="trialDays"
          label={t('companies.fields.trialPeriod')}
          options={TRIAL_DAY_OPTIONS.map((days) => ({
            value: String(days),
            label: t('subscription.renew.plus_day', { count: days }).replace('+', ''),
          }))}
        />
        <p className="rounded-md bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
          {t('companies.createDialog.trialHint')}
        </p>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm select-none">
          <Checkbox
            className="mt-0.5"
            checked={createForm.watch('isDemo')}
            onChange={(e) => createForm.setValue('isDemo', e.target.checked)}
          />
          <span>
            {t('companies.createDialog.demoLabel')}
            <span className="block text-xs text-muted-foreground">
              {t('companies.createDialog.demoHint')}
            </span>
          </span>
        </label>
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
