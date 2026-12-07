import { useEffect, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm, useFormContext, useWatch } from 'react-hook-form';
import { CopyPlus, LayoutGrid, Pencil, Plus, TriangleAlert, Trash2, Tags } from 'lucide-react';
import { ServiceTemplatesDialog } from '@/components/services/ServiceTemplatesDialog';
import { ServiceAddonsFields } from '@/components/services/ServiceAddonsFields';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import {
  createServiceSchema,
  updateServiceSchema,
  FULFILLMENT_SCOPE_OPTIONS,
  ITEM_KIND_OPTIONS,
  useCreateService,
  useUpdateService,
  useDeleteService,
  type CreateServiceFormData,
  type UpdateServiceFormData,
  type Service,
} from '@/modules/services';
import { FormDialog, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { PageHeader, PaginatedListView, ListToolbar, ConfirmDialog, IconActionButton, SortableTableHead, TableIndexHead, TableIndexCell } from '@/components/common';
import { itemNameFromService } from '@/modules/item-labels/item-name';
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
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toNumberValue } from '@/lib/number-format';
import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  type RateEffectiveState,
  useRateCorrectable,
} from '@/modules/payroll';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { useRateChangeToast } from '@/components/payroll/PendingRateChanges';

/** 0 tarif «belgilanmagan» degani — formada bo'sh ko'rsatiladi. */
function rateFieldValue(rate: string) {
  return Number(rate) > 0 ? String(rate) : '';
}

function FormSection({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border/70 bg-muted/30 p-3.5 dark:bg-black/20">
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold tracking-tight text-foreground">
          {title}
        </h3>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/**
 * Xizmat ≠ buyum: «Gilam yuvish» — xizmat (narx, hisobot, ish haqi),
 * «Gilam» — buyum (mijoz ko'radi: Kabinet, chek, yorliq). Tur — rasm.
 */
function ItemFields() {
  const { t } = useTranslation();
  return (
    <>
      <FormInput<CreateServiceFormData>
        name="itemName"
        label={t('servicesPage.fields.itemName')}
        hint={t('servicesPage.fields.itemNameHint')}
        placeholder={t('servicesPage.fields.itemNamePlaceholder')}
      />
      <FormInput<CreateServiceFormData>
        name="variantName"
        label={t('servicesPage.fields.variantName')}
        hint={t('servicesPage.fields.variantNameHint')}
        placeholder={t('servicesPage.fields.variantNamePlaceholder')}
      />
      <ItemKindPicker />
    </>
  );
}

/** Buyum turi — rasmli tugmalar (Kabinetdagi rasm aynan shu). */
function ItemKindPicker() {
  const { t } = useTranslation();
  const { control } = useFormContext<CreateServiceFormData>();
  return (
    <Controller
      control={control}
      name="itemKind"
      render={({ field }) => (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">{t('servicesPage.fields.itemKind')}</p>
          <div className="flex flex-wrap gap-2">
            {ITEM_KIND_OPTIONS.map((k) => {
              const on = field.value === k;
              return (
                <button
                  key={k}
                  type="button"
                  aria-pressed={on}
                  onClick={() => field.onChange(k)}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border py-1.5 pl-1.5 pr-3 text-sm transition-colors',
                    on ? 'border-primary bg-primary/5 font-semibold ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <ServiceArt name="" kind={k} size={30} />
                  {t(`servicesPage.itemKinds.${k}`)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    />
  );
}

/** Ruscha va inglizcha matn — bo'sh bo'lsa o'zbekchasi; kirill o'zi o'giriladi. */
function TranslationFields() {
  const { t } = useTranslation();
  return (
    <details className="group rounded-xl border border-border/70 bg-muted/30 p-3.5 dark:bg-black/20">
      <summary className="cursor-pointer list-none text-sm font-semibold tracking-tight text-foreground">
        {t('servicesPage.translations.title')}
        <span className="ml-1 font-normal text-muted-foreground">— {t('servicesPage.translations.optional')}</span>
      </summary>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t('servicesPage.translations.hint')}</p>
      <div className="mt-3 space-y-4">
        {(['Ru', 'En'] as const).map((L) => (
          <div key={L} className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t(`servicesPage.translations.lang${L}`)}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormInput<CreateServiceFormData> name={`name${L}`} label={t('servicesPage.fields.name')} />
              <FormInput<CreateServiceFormData> name={`itemName${L}`} label={t('servicesPage.fields.itemName')} />
              <FormInput<CreateServiceFormData> name={`variantName${L}`} label={t('servicesPage.fields.variantName')} />
            </div>
            <FormTextarea<CreateServiceFormData> name={`description${L}`} label={t('servicesPage.fields.description')} />
          </div>
        ))}
      </div>
    </details>
  );
}

/**
 * Narx — bajarish doirasidan KEYIN so'raladi: «ikkalasi» bo'lsa sexda va
 * joyida narxi alohida (joyida yuvishga yo'l va vaqt qo'shiladi). Bo'sh
 * joyida narxi = sex narxi. Yaratish va tahrir oynasi ulashadi (maydon
 * nomlari ikkala formada bir xil).
 */
function PriceSection({
  scope,
  unit,
}: {
  scope: CreateServiceFormData['fulfillmentScope'];
  unit: string;
}) {
  const { t } = useTranslation();
  const both = scope === 'both';
  // Tezkor — sexning tushunchasi: joyida yuvishda standart/tezkor tur yo'q.
  const workshop = scope !== 'on_site';
  return (
    <FormSection
      title={t('servicesPage.sections.price')}
      hint={both ? t('servicesPage.fields.priceBothHint') : undefined}
    >
      <FormInput<CreateServiceFormData>
        name="pricePerUnit"
        label={t(
          both ? 'servicesPage.fields.workshopPrice' : 'servicesPage.fields.price',
        )}
        hint={`so'm/${unit}`}
        money
      />
      {workshop ? (
        <FormInput<CreateServiceFormData>
          name="expressPricePerUnit"
          label={t('servicesPage.fields.expressPrice')}
          hint={t('servicesPage.fields.expressPriceHint')}
          money
        />
      ) : null}
      {both ? (
        <FormInput<CreateServiceFormData>
          name="onSitePricePerUnit"
          label={t('servicesPage.fields.onSitePrice')}
          hint={t('servicesPage.fields.onSitePriceHint')}
          money
        />
      ) : null}
    </FormSection>
  );
}

/** Tarif belgilanmagan bo'lsa xodimga haq hisoblanmaydi — ogohlantirib turadi. */
function WorkerRate({ label, rate }: { label: string; rate: string }) {
  const { t } = useTranslation();
  const value = Number(rate) || 0;
  return (
    <div className="flex items-baseline gap-1 whitespace-nowrap">
      <span className="text-muted-foreground">{label}:</span>
      {value > 0 ? (
        <span className="font-semibold tabular-nums">{formatMoney(value)}</span>
      ) : (
        <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
          <TriangleAlert className="size-3" />
          {t('payrollSettings.rateNotSet')}
        </span>
      )}
    </div>
  );
}

export function ServicesPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { serviceUnits, serviceUnitOptions, activeFilterOptions } = useLabels();
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'company_admin';
  const { search, setSearch, filters, setFilter, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort } =
    useListFilters({ isActive: '', fulfillmentScope: '' }, 300, {
      defaultSortBy: 'name',
      defaultSortOrder: 'asc',
    });
  const [createOpen, setCreateOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Service | null>(null);
  // Xodim tarifi o'zgarsa — QACHONDAN amal qiladi (`RateEffectivePicker`).
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  const rateToast = useRateChangeToast();

  const createService = useCreateService();
  const updateService = useUpdateService(editingId);
  const deleteService = useDeleteService();

  const createForm = useForm<CreateServiceFormData>({
    resolver: zodResolver(createServiceSchema),
    defaultValues: {
      name: '',
      pricePerUnit: '',
      onSitePricePerUnit: '',
      expressPricePerUnit: '',
      unitType: 'sq_meter',
      fulfillmentScope: 'both',
      washerRate: '',
      packagerRate: '',
      onSiteWasherRate: '',
      description: '',
    },
  });

  const editForm = useForm<UpdateServiceFormData>({
    resolver: zodResolver(updateServiceSchema),
    defaultValues: {
      name: '',
      pricePerUnit: '',
      onSitePricePerUnit: '',
      expressPricePerUnit: '',
      unitType: 'sq_meter',
      fulfillmentScope: 'both',
      washerRate: '',
      packagerRate: '',
      onSiteWasherRate: '',
      description: '',
      isActive: 'true',
    },
  });

  // «Yana tur qo'shish»: xizmat nomi korxonada takrorlanmaydi, shuning uchun u
  // turi bilan o'zi yoziladi («Ko'rpa yuvish (qalin)») — qo'lda tuzatilguncha.
  const [variantOf, setVariantOf] = useState<string | null>(null);
  const createVariant = useWatch({ control: createForm.control, name: 'variantName' });
  useEffect(() => {
    if (!variantOf || createForm.getFieldState('name').isDirty) return;
    const variant = createVariant?.trim();
    createForm.setValue('name', variant ? `${variantOf} (${variant})` : '');
  }, [variantOf, createVariant, createForm]);

  const createUnit = useWatch({ control: createForm.control, name: 'unitType' });
  const editUnit = useWatch({ control: editForm.control, name: 'unitType' });
  const createScope = useWatch({
    control: createForm.control,
    name: 'fulfillmentScope',
  });
  const editScope = useWatch({
    control: editForm.control,
    name: 'fulfillmentScope',
  });
  const editRates = useWatch({
    control: editForm.control,
    name: ['washerRate', 'packagerRate', 'onSiteWasherRate'],
  });
  const savedRates = editingService
    ? [
        editingService.washerRate,
        editingService.packagerRate,
        editingService.onSiteWasherRate,
      ].map((v) => Number(v) || 0)
    : [0, 0, 0];
  const nextRates = editRates.map((v) => toNumberValue(v ?? '') ?? 0);
  const editRateChanged =
    !!editingService && nextRates.some((v, i) => v !== savedRates[i]);
  const editRateReduced =
    !!editingService &&
    nextRates.some((v, i) => isNumberReduced(savedRates[i], v));
  const editRateCorrectable =
    useRateCorrectable('service_rates', { enabled: editRateReduced }).data ??
    false;

  const statusOptions = [
    { value: 'true', label: t('common.status.active') },
    { value: 'false', label: t('common.status.inactive') },
  ];

  const scopeOptions = FULFILLMENT_SCOPE_OPTIONS.map((o) => ({
    value: o.value,
    label: t(o.labelKey),
    description: t(`servicesPage.scopeHints.${o.value}`),
  }));

  const openCreate = () => {
    setVariantOf(null);
    createForm.reset({
      name: '',
      addons: [],
      pricePerUnit: '',
      onSitePricePerUnit: '',
      expressPricePerUnit: '',
      unitType: 'sq_meter',
      fulfillmentScope: 'both',
      washerRate: '',
      packagerRate: '',
      onSiteWasherRate: '',
      description: '',
    });
    setCreateOpen(true);
  };

  /** Shu buyumning boshqa turi — turi va narxidan boshqasi tayyor. */
  const openVariant = (service: Service) => {
    const own = service.variantName?.trim();
    const suffix = own ? ` (${own})` : '';
    setVariantOf(suffix && service.name.endsWith(suffix) ? service.name.slice(0, -suffix.length) : service.name);
    createForm.reset({
      name: '',
      pricePerUnit: '',
      onSitePricePerUnit: '',
      expressPricePerUnit: '',
      unitType: service.unitType,
      fulfillmentScope: service.fulfillmentScope ?? 'both',
      washerRate: rateFieldValue(service.washerRate),
      packagerRate: rateFieldValue(service.packagerRate),
      onSiteWasherRate: rateFieldValue(service.onSiteWasherRate),
      description: service.description ?? '',
      // Eski xizmatda maydon bo'sh bo'lishi mumkin — nomdan («Gilam yuvish» → «Gilam»).
      itemName: itemNameFromService(service.name, service.itemName) ?? '',
      variantName: '',
      // Har xizmatning qo'shimchasi o'ziniki — id ko'chmaydi.
      addons: (service.addons ?? []).map((x) => ({ name: x.name, price: String(x.price), leg: x.leg })),
      itemKind: (ITEM_KIND_OPTIONS as readonly string[]).includes(service.itemKind ?? '')
        ? (service.itemKind as CreateServiceFormData['itemKind'])
        : undefined,
      itemNameRu: service.translations?.ru?.itemName ?? '',
      descriptionRu: service.translations?.ru?.description ?? '',
      itemNameEn: service.translations?.en?.itemName ?? '',
      descriptionEn: service.translations?.en?.description ?? '',
    });
    setCreateOpen(true);
  };

  const openEdit = (service: Service) => {
    setEditingId(service.id);
    setEditingService(service);
    setEffective(DEFAULT_RATE_EFFECTIVE);
    editForm.reset({
      name: service.name,
      pricePerUnit: String(service.pricePerUnit),
      onSitePricePerUnit:
        service.onSitePricePerUnit != null
          ? String(service.onSitePricePerUnit)
          : '',
      expressPricePerUnit:
        service.expressPricePerUnit != null
          ? String(service.expressPricePerUnit)
          : '',
      unitType: service.unitType,
      fulfillmentScope: service.fulfillmentScope ?? 'both',
      washerRate: rateFieldValue(service.washerRate),
      packagerRate: rateFieldValue(service.packagerRate),
      onSiteWasherRate: rateFieldValue(service.onSiteWasherRate),
      description: service.description ?? '',
      itemName: service.itemName ?? '',
      variantName: service.variantName ?? '',
      addons: (service.addons ?? []).map((x) => ({ ...x, price: String(x.price) })),
      itemKind: (ITEM_KIND_OPTIONS as readonly string[]).includes(service.itemKind ?? '')
        ? (service.itemKind as CreateServiceFormData['itemKind'])
        : undefined,
      nameRu: service.translations?.ru?.name ?? '',
      itemNameRu: service.translations?.ru?.itemName ?? '',
      variantNameRu: service.translations?.ru?.variantName ?? '',
      descriptionRu: service.translations?.ru?.description ?? '',
      nameEn: service.translations?.en?.name ?? '',
      itemNameEn: service.translations?.en?.itemName ?? '',
      variantNameEn: service.translations?.en?.variantName ?? '',
      descriptionEn: service.translations?.en?.description ?? '',
      isActive: service.isActive ? 'true' : 'false',
    });
    setEditOpen(true);
  };

  const handleCreate = async (data: CreateServiceFormData) => {
    await createService.mutateAsync(data);
    setCreateOpen(false);
    createForm.reset();
  };

  const handleEdit = async (data: UpdateServiceFormData) => {
    const res = await updateService.mutateAsync({
      ...data,
      rateEffectiveFrom: rateEffectiveValue(effective),
    });
    rateToast(res.rateChange);
    setEditOpen(false);
    setEditingId('');
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteService.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('servicesPage.title')}
        description={t('servicesPage.description')}
        icon={Tags}
        action={
          isAdmin ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setTemplatesOpen(true)}>
                <LayoutGrid size={16} />
                {t('servicesPage.templates.open')}
              </Button>
              <Button onClick={openCreate}>
                <Plus size={16} />
                {t('servicesPage.actions.new')}
              </Button>
            </div>
          ) : undefined
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('servicesPage.searchPlaceholder')}
        filters={[
          {
            key: 'isActive',
            label: t('servicesPage.filters.status'),
            value: filters.isActive,
            options: activeFilterOptions,
            onChange: (value) => setFilter('isActive', value),
          },
          {
            key: 'fulfillmentScope',
            label: t('servicesPage.filters.fulfillmentScope'),
            value: filters.fulfillmentScope,
            options: scopeOptions,
            onChange: (value) => setFilter('fulfillmentScope', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <PaginatedListView<Service>
        queryKey={queryKeys.services.all}
        url="/services"
        params={params}
        emptyTitle={t('servicesPage.empty.title')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
      >
        {(services, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t('common.fields.name')}
                  column="name"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.price')}
                  column="pricePerUnit"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.unit')}
                  column="unitType"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('servicesPage.fields.fulfillmentScope')}
                  column="fulfillmentScope"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead>{t('servicesPage.fields.workerRates')}</TableHead>
                <SortableTableHead
                  label={t('common.fields.status')}
                  column="isActive"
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
                {isAdmin && (
                  <TableHead className="text-right">
                    {t('common.fields.actions')}
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {services.map((s, index) => (
                <TableRow
                  key={s.id}
                  className={isAdmin ? 'cursor-pointer' : undefined}
                  onClick={isAdmin ? () => openEdit(s) : undefined}
                >
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell className="whitespace-nowrap font-medium">
                    {s.name}
                    {s.variantName ? (
                      <div className="text-xs font-normal text-muted-foreground">
                        {s.itemName} · {s.variantName}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="font-semibold text-primary">
                      {formatMoney(s.pricePerUnit)}
                    </div>
                    {s.fulfillmentScope !== 'on_site' &&
                    s.expressPricePerUnit != null ? (
                      <div className="text-xs text-muted-foreground">
                        {t('servicesPage.fields.expressPriceShort', {
                          price: formatMoney(s.expressPricePerUnit),
                        })}
                      </div>
                    ) : null}
                    {(s.addons ?? []).map((x) => (
                      <div key={x.id} className="text-xs text-muted-foreground">
                        {x.name}: +{formatMoney(x.price)}
                      </div>
                    ))}
                    {s.fulfillmentScope === 'both' &&
                    s.onSitePricePerUnit != null ? (
                      <div className="text-xs text-muted-foreground">
                        {t('servicesPage.fields.onSitePriceShort', {
                          price: formatMoney(s.onSitePricePerUnit),
                        })}
                      </div>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {serviceUnits[s.unitType] ?? s.unitType}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant="outline" className="whitespace-nowrap">
                      {t(
                        `servicesPage.scopes.${s.fulfillmentScope ?? 'both'}`,
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="space-y-0.5 text-xs">
                      {(s.fulfillmentScope ?? 'both') !== 'on_site' ? (
                        <>
                          <WorkerRate
                            label={t('payrollSettings.washer')}
                            rate={s.washerRate}
                          />
                          <WorkerRate
                            label={t('payrollSettings.packager')}
                            rate={s.packagerRate}
                          />
                        </>
                      ) : null}
                      {(s.fulfillmentScope ?? 'both') !== 'workshop' ? (
                        <WorkerRate
                          label={t('roles.on_site_washer')}
                          rate={s.onSiteWasherRate}
                        />
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={s.isActive ? 'success' : 'muted'}>
                      {s.isActive
                        ? t('common.status.active')
                        : t('common.status.inactive')}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(s.createdAt)}
                  </TableCell>
                  {isAdmin && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <IconActionButton
                          label={t('servicesPage.actions.addVariant')}
                          onClick={(e) => {
                            e.stopPropagation();
                            openVariant(s);
                          }}
                        >
                          <CopyPlus className="size-4" />
                        </IconActionButton>
                        <IconActionButton
                          label={t('common.actions.edit')}
                          onClick={(e) => {
                            e.stopPropagation();
                            openEdit(s);
                          }}
                        >
                          <Pencil className="size-4" />
                        </IconActionButton>
                        <IconActionButton
                          label={t('common.actions.delete')}
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(s);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </IconActionButton>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <FormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title={t(variantOf ? 'servicesPage.actions.addVariant' : 'servicesPage.actions.new')}
        description={t('servicesPage.createDialog.description')}
        form={createForm}
        onSubmit={handleCreate}
        isSubmitting={createService.isPending}
        submitLabel={t('common.actions.save')}
        loadingLabel={t('common.actions.saving')}
        className="sm:max-w-lg"
      >
        <FormSection title={t('servicesPage.sections.basics')}>
          <FormInput<CreateServiceFormData>
            name="name"
            label={t('servicesPage.fields.name')}
          />
          <ItemFields />
          <FormSelect<CreateServiceFormData>
            name="unitType"
            label={t('servicesPage.fields.unitType')}
            options={serviceUnitOptions}
          />
          <FormTextarea<CreateServiceFormData>
            name="description"
            label={t('servicesPage.fields.description')}
            hint={t('servicesPage.fields.descriptionHint')}
            placeholder={t('servicesPage.fields.descriptionPlaceholder')}
          />
        </FormSection>

        <TranslationFields />

        <FormSection
          title={t('servicesPage.fields.fulfillmentScope')}
          hint={t('servicesPage.fields.fulfillmentScopeHint')}
        >
          <FormSelect<CreateServiceFormData>
            name="fulfillmentScope"
            label={t('servicesPage.fields.fulfillmentScope')}
            options={scopeOptions}
            className="[&>label]:sr-only"
          />
        </FormSection>

        <PriceSection
          scope={createScope}
          unit={serviceUnits[createUnit] ?? createUnit}
        />

        {createScope !== 'on_site' ? (
          <FormSection title={t('serviceAddons.title')} hint={t('serviceAddons.hint')}>
            <ServiceAddonsFields unit={serviceUnits[createUnit] ?? createUnit} />
          </FormSection>
        ) : null}

        <FormSection
          title={t('servicesPage.fields.workerRates')}
          hint={t('servicesPage.fields.workerRatesHint', {
            unit: serviceUnits[createUnit] ?? createUnit,
          })}
        >
          {createScope !== 'on_site' ? (
            <>
              <FormInput<CreateServiceFormData>
                name="washerRate"
                label={t('payrollSettings.washer')}
                hint={`so'm/${serviceUnits[createUnit] ?? createUnit}`}
                money
              />
              <FormInput<CreateServiceFormData>
                name="packagerRate"
                label={t('payrollSettings.packager')}
                hint={`so'm/${serviceUnits[createUnit] ?? createUnit}`}
                money
              />
            </>
          ) : null}
          {createScope !== 'workshop' ? (
            <FormInput<CreateServiceFormData>
              name="onSiteWasherRate"
              label={t('roles.on_site_washer')}
              hint={`so'm/${serviceUnits[createUnit] ?? createUnit}`}
              money
            />
          ) : null}
        </FormSection>
      </FormDialog>

      <FormDialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open);
          if (!open) setEditingId('');
        }}
        title={t('servicesPage.edit.title')}
        description={t('servicesPage.edit.description')}
        form={editForm}
        onSubmit={handleEdit}
        isSubmitting={updateService.isPending}
        submitLabel={t('common.actions.save')}
        loadingLabel={t('common.actions.saving')}
        className="sm:max-w-lg"
      >
        <FormSection title={t('servicesPage.sections.basics')}>
          <FormInput<UpdateServiceFormData>
            name="name"
            label={t('servicesPage.fields.name')}
          />
          <ItemFields />
          <FormSelect<UpdateServiceFormData>
            name="unitType"
            label={t('servicesPage.fields.unitType')}
            options={serviceUnitOptions}
          />
          <FormTextarea<UpdateServiceFormData>
            name="description"
            label={t('servicesPage.fields.description')}
            hint={t('servicesPage.fields.descriptionHint')}
            placeholder={t('servicesPage.fields.descriptionPlaceholder')}
          />
          <FormSelect<UpdateServiceFormData>
            name="isActive"
            label={t('common.fields.status')}
            options={statusOptions}
          />
        </FormSection>

        <TranslationFields />

        <FormSection
          title={t('servicesPage.fields.fulfillmentScope')}
          hint={t('servicesPage.fields.fulfillmentScopeHint')}
        >
          <FormSelect<UpdateServiceFormData>
            name="fulfillmentScope"
            label={t('servicesPage.fields.fulfillmentScope')}
            options={scopeOptions}
            className="[&>label]:sr-only"
          />
        </FormSection>

        <PriceSection
          scope={editScope}
          unit={serviceUnits[editUnit] ?? editUnit}
        />

        {editScope !== 'on_site' ? (
          <FormSection title={t('serviceAddons.title')} hint={t('serviceAddons.hint')}>
            <ServiceAddonsFields unit={serviceUnits[editUnit] ?? editUnit} />
          </FormSection>
        ) : null}

        <FormSection
          title={t('servicesPage.fields.workerRates')}
          hint={t('servicesPage.fields.workerRatesHint', {
            unit: serviceUnits[editUnit] ?? editUnit,
          })}
        >
          {editScope !== 'on_site' ? (
            <>
              <FormInput<UpdateServiceFormData>
                name="washerRate"
                label={t('payrollSettings.washer')}
                hint={`so'm/${serviceUnits[editUnit] ?? editUnit}`}
                money
              />
              <FormInput<UpdateServiceFormData>
                name="packagerRate"
                label={t('payrollSettings.packager')}
                hint={`so'm/${serviceUnits[editUnit] ?? editUnit}`}
                money
              />
            </>
          ) : null}
          {editScope !== 'workshop' ? (
            <FormInput<UpdateServiceFormData>
              name="onSiteWasherRate"
              label={t('roles.on_site_washer')}
              hint={`so'm/${serviceUnits[editUnit] ?? editUnit}`}
              money
            />
          ) : null}
          {editRateChanged ? (
            <RateEffectivePicker
              value={effective}
              onChange={setEffective}
              reduction={editRateReduced}
              correctable={editRateCorrectable}
            />
          ) : null}
        </FormSection>
      </FormDialog>

      <ServiceTemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('servicesPage.delete.title')}
        description={t('servicesPage.delete.description', {
          name: deleteTarget?.name ?? '',
        })}
        onConfirm={handleDelete}
        isLoading={deleteService.isPending}
      />
    </div>
  );
}
