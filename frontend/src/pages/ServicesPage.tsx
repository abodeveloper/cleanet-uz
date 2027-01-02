import { joinLabels } from '@/modules/text/join-text';
import { useEffect, useMemo, useState } from 'react';
import { Archive, Banknote, LayoutGrid, Pencil, Plus, Tags } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { ConfirmDialog, EmptyState, ListToolbar, LoadingState, PageHeader } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ServiceArchiveDialog } from '@/components/services/ServiceArchiveDialog';
import { ServiceCategoryDialog } from '@/components/services/ServiceCategoryDialog';
import { ServicePricesDialog } from '@/components/services/ServicePricesDialog';
import { ServiceTemplatesDialog } from '@/components/services/ServiceTemplatesDialog';
import { ServiceTypeDialog } from '@/components/services/ServiceTypeDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  expressUnitPrice,
  filterServiceCategories,
  groupServiceCategories,
  missingWorkerRate,
  useDeleteService,
  useDeleteServiceCategory,
  useServiceArchive,
  useServiceCatalog,
  useSetServiceActive,
  type CatalogService,
  type ServiceCategory,
} from '@/modules/services';
import { useAuthStore } from '@/stores/auth-store';

type TypeDialog = { category: ServiceCategory | null; service: CatalogService | null };

/**
 * Xizmatlar — kategoriya kartalari, mijoz ilovasidagi tartibda: ichida turlari
 * va narxi. Rad etilgan (egasi, 2026-12-08): yassi jadval ham, kategoriya bo'yicha
 * bo'limlangan jadval ham.
 *
 * `?edit=<categoryKey>` — chuqur havola (pasportda yo'l endi joyida ochiladi,
 * 2026-12-17); kategoriya oynasini ochadi, so'rov parametrini olib tashlaydi.
 */
export function ServicesPage() {
  const { t } = useTranslation();
  const { activeFilterOptions } = useLabels();
  const isAdmin = useAuthStore((s) => s.user?.role === 'company_admin');
  const { data, isLoading, isError, refetch } = useServiceCatalog();
  const deleteService = useDeleteService();
  const deleteCategory = useDeleteServiceCategory();
  const archived = useServiceArchive(isAdmin).data ?? [];
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [typeDialog, setTypeDialog] = useState<TypeDialog | null>(null);
  const [categoryDialog, setCategoryDialog] = useState<ServiceCategory | null>(null);
  const [pricesDialog, setPricesDialog] = useState<ServiceCategory | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CatalogService | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<ServiceCategory | null>(null);
  const [archiveOpen, setArchiveOpen] = useState(false);

  const categories = useMemo(() => groupServiceCategories(data ?? []), [data]);
  const shown = useMemo(() => filterServiceCategories(categories, search, active), [categories, search, active]);
  const filtered = Boolean(search.trim() || active);
  /** Filtr turlarni yashirishi mumkin — oynaga kategoriyaning TO'LIG'I beriladi. */
  const full = (c: ServiceCategory) => categories.find((x) => x.key === c.key) ?? c;
  const newCategory = () => setTypeDialog({ category: null, service: null });

  // Bo'lim pasportidan «yo'lni tahrirlash» — kategoriya oynasi.
  useEffect(() => {
    if (!isAdmin || !data) return;
    const key = searchParams.get('edit');
    if (!key) return;
    const cat = categories.find((c) => c.key === key);
    if (cat) setCategoryDialog(cat);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  }, [isAdmin, data, categories, searchParams, setSearchParams]);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('servicesPage.title')}
        description={t('servicesPage.description')}
        icon={Tags}
        help={(compact) => <StaffGuideButton now={{ owner: 'price' }} compact={compact} />}
        primary={
          isAdmin
            ? {
                label: t('servicesPage.category.add'),
                shortLabel: t('common.actions.add'),
                icon: Plus,
                onClick: newCategory,
              }
            : null
        }
        menu={
          isAdmin
            ? [{ label: t('servicesPage.templates.open'), icon: LayoutGrid, onClick: () => setTemplatesOpen(true) }]
            : []
        }
      />

      <ListToolbar
        total={shown.length}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('servicesPage.searchPlaceholder')}
        filters={[
          {
            key: 'isActive',
            label: t('servicesPage.filters.status'),
            value: active,
            options: activeFilterOptions,
            onChange: setActive,
          },
        ]}
        onClear={() => {
          setSearch('');
          setActive('');
        }}
        showClear={filtered}
      />

      {isLoading ? (
        <LoadingState />
      ) : isError && !data ? (
        <EmptyState
          title={t('servicesPage.loadError')}
          action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          title={t(filtered ? 'common.search.noResults' : 'servicesPage.empty.title')}
          action={
            isAdmin && !filtered ? (
              <Button onClick={newCategory}>
                <Plus size={16} />
                {t('servicesPage.category.add')}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {shown.map((c) => (
            <CategoryCard
              key={c.key}
              category={c}
              total={full(c).types.length}
              canEdit={isAdmin}
              onEdit={() => setCategoryDialog(full(c))}
              onPrices={() => setPricesDialog(full(c))}
              onAdd={() => setTypeDialog({ category: full(c), service: null })}
              onEditType={(service) => setTypeDialog({ category: full(c), service })}
            />
          ))}
        </div>
      )}

      {archived.length ? (
        <Button variant="ghost" className="text-muted-foreground" onClick={() => setArchiveOpen(true)}>
          <Archive size={16} />
          {t('servicesPage.archive.open', { count: archived.length })}
        </Button>
      ) : null}

      {/* Oxirgisi qaytarilsa oyna o'zi yopiladi. */}
      {archiveOpen && archived.length ? <ServiceArchiveDialog services={archived} onClose={() => setArchiveOpen(false)} /> : null}
      {typeDialog ? (
        <ServiceTypeDialog
          categories={categories}
          category={typeDialog.category}
          service={typeDialog.service}
          onClose={() => setTypeDialog(null)}
          onDelete={() => {
            setDeleteTarget(typeDialog.service);
            setTypeDialog(null);
          }}
        />
      ) : null}
      {pricesDialog ? <ServicePricesDialog category={pricesDialog} onClose={() => setPricesDialog(null)} /> : null}
      {categoryDialog ? (
        <ServiceCategoryDialog
          category={categoryDialog}
          onClose={() => setCategoryDialog(null)}
          onDelete={() => {
            setCategoryToDelete(categoryDialog);
            setCategoryDialog(null);
          }}
        />
      ) : null}
      <ServiceTemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} existing={categories} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('servicesPage.delete.title')}
        description={t('servicesPage.delete.description', { name: deleteTarget?.name ?? '' })}
        onConfirm={() => deleteTarget && deleteService.mutate(deleteTarget.id, { onSuccess: () => setDeleteTarget(null) })}
        isLoading={deleteService.isPending}
      />
      <ConfirmDialog
        open={!!categoryToDelete}
        onOpenChange={(open) => !open && setCategoryToDelete(null)}
        title={t('servicesPage.category.deleteTitle')}
        description={t('servicesPage.category.deleteText', {
          name: categoryToDelete?.name ?? '',
          count: categoryToDelete?.types.length ?? 0,
        })}
        onConfirm={() =>
          categoryToDelete && deleteCategory.mutate(categoryToDelete.key, { onSuccess: () => setCategoryToDelete(null) })
        }
        isLoading={deleteCategory.isPending}
      />
    </div>
  );
}

/**
 * Sarlavha, turlar va qo'shimcha ishlar BITTA ustunlarda: nom kategoriya nomi
 * ostida, qalamchalar bir chiziqda. Ustun eni qat'iy — har qator alohida grid,
 * `auto` bo'lsa narx uzunligiga qarab siljirdi.
 */
const ROW =
  'grid grid-cols-[minmax(0,1fr)_2.75rem_2.25rem] items-center gap-x-3 px-4 sm:grid-cols-[minmax(0,1fr)_10rem_2.75rem_2.25rem] sm:pl-19 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_10rem_2.75rem_2.25rem] lg:gap-x-4';

/**
 * Bir qatorda BITTA karta: sarlavha tepada, turlari ostida to'liq enida. Rad
 * etilgan (egasi, 2026-12-08): kategoriya chapda, turlari o'ngga qisilgan;
 * tahriri faqat qatorni bosib ochiladigan (belgisiz) tur.
 */
function CategoryCard({
  category: c,
  total,
  canEdit,
  onEdit,
  onPrices,
  onAdd,
  onEditType,
}: {
  category: ServiceCategory;
  /** Filtrsiz turlar soni. */
  total: number;
  canEdit: boolean;
  onEdit: () => void;
  onPrices: () => void;
  onAdd: () => void;
  onEditType: (s: CatalogService) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  return (
    <Card className="overflow-hidden" data-category={c.key}>
      <div className="flex items-center gap-3 p-4">
        <ServiceArt flat name={c.name} kind={c.kind} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-base font-semibold leading-tight">{c.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('servicesPage.category.typeCount', { count: total })}</p>
        </div>
        {canEdit ? (
          <>
            <Button type="button" variant="outline" size="sm" onClick={onPrices} aria-label={t('servicesPage.grid.title', { name: c.name })}>
              <Banknote className="size-4" />
              <span className="max-sm:hidden">{t('servicesPage.grid.prices')}</span>
            </Button>
            <Button type="button" variant="outline" size="sm" className="lg:mr-1" onClick={onAdd} aria-label={t('servicesPage.type.add')}>
              <Plus className="size-4" />
              <span className="max-sm:hidden">{t('servicesPage.type.add')}</span>
            </Button>
            <button type="button" onClick={onEdit} aria-label={t('servicesPage.category.editTitle')} title={t('servicesPage.category.editTitle')} className={EDIT}>
              <Pencil className="size-4" />
            </button>
          </>
        ) : null}
      </div>
      <ul className="divide-y divide-border/70 border-t border-border/70">
        {c.types.map((s) => (
          <TypeRow key={s.id} service={s} single={total === 1} canEdit={canEdit} onEdit={() => onEditType(s)} />
        ))}
      </ul>
      {c.addons.length ? (
        <div className={cn(ROW, 'items-baseline border-t border-border/70 py-3 text-sm')}>
          <p className="text-muted-foreground max-lg:col-span-full max-lg:mb-1">{t('serviceAddons.works')}</p>
          <div className="col-span-full lg:col-span-4 lg:col-start-2">
            <dl className="flex flex-wrap gap-x-6 gap-y-1">
              {c.addons.map((a) => (
                <div key={a.id} className="flex gap-2">
                  <dt>{a.name}</dt>
                  <dd className="whitespace-nowrap tabular-nums text-muted-foreground">
                    {a.always ? t('serviceAddons.always') : `+${formatNumber(a.price)}${a.per ? `/${serviceUnits[a.per]}` : ''}${a.usual ? `, ${t('serviceAddons.usualShort')}` : ''}`}
                  </dd>
                </div>
              ))}
            </dl>
            {c.addonsMixed ? <p className="mt-1 text-xs text-muted-foreground">{t('servicesPage.category.addonsDiffer')}</p> : null}
          </div>
        </div>
      ) : null}
    </Card>
  );
}

const EDIT =
  'flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40';

/** Nom, xodim haqi, narx, yoqish va tahrir. Qatorning o'zi ham tahrirni ochadi. */
function TypeRow({
  service: s,
  single,
  canEdit,
  onEdit,
}: {
  service: CatalogService;
  single: boolean;
  canEdit: boolean;
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const setActive = useSetServiceActive();
  const scope = t(`servicesPage.scopes.${s.fulfillmentScope}`);
  const name = s.variantName || (single ? scope : s.name);
  const details = [
    s.isActive ? null : t('servicesPage.type.off'),
    // Turi yo'q yolg'iz xizmatda joyi nom o'rnida turadi — ikki marta yozilmasin.
    s.fulfillmentScope !== 'workshop' && (s.variantName || !single) ? scope : null,
    s.fulfillmentScope === 'both' && s.onSitePricePerUnit != null
      ? t('servicesPage.fields.onSitePriceShort', { price: formatNumber(s.onSitePricePerUnit) })
      : null,
  ].filter(Boolean);
  const pay = (
    [
      ['payrollSettings.washer', s.washerRate, s.fulfillmentScope !== 'on_site'],
      ['payrollSettings.packager', s.packagerRate, s.fulfillmentScope !== 'on_site'],
      ['roles.on_site_washer', s.onSiteWasherRate, s.fulfillmentScope !== 'workshop'],
    ] as const
  )
    .filter(([, rate, used]) => used && Number(rate) > 0)
    // Bo'linmas bo'shliq: telefonda «3 500» ikki qatorga bo'linmasin.
    .map(([label, rate]) => `${t(label)} ${formatNumber(rate)}`.replace(/ (?=\d)/g, '\u00a0'));
  const rates = canEdit ? (
    <>
      {pay.length ? <p className="text-muted-foreground">{joinLabels(pay)}</p> : null}
      {s.isActive && missingWorkerRate(s) ? (
        <p className="text-amber-700 dark:text-amber-400">{t('servicesPage.type.noRate')}</p>
      ) : null}
    </>
  ) : null;
  const price = (
    <span className={cn('whitespace-nowrap tabular-nums', !s.isActive && 'text-muted-foreground')}>
      <span className="font-semibold">{formatNumber(s.pricePerUnit)}</span>
      <span className="text-muted-foreground"> so‘m/{serviceUnits[s.unitType] ?? s.unitType}</span>
    </span>
  );
  const express = expressUnitPrice(s);
  // Kiritilmagani ham aytiladi: aks holda tezkor buyurtma indamay standart narxda ketardi.
  const expressLine =
    s.fulfillmentScope === 'on_site' ? null : express != null ? (
      <span className={cn('block text-xs tabular-nums', !s.isActive && 'text-muted-foreground')}>
        {t('servicesPage.fields.expressPriceShort', { price: formatNumber(express) })}
      </span>
    ) : canEdit && s.isActive ? (
      <span className="block text-xs text-muted-foreground">{t('servicesPage.type.noExpress')}</span>
    ) : null;
  const editLabel = t('servicesPage.type.editLabel', { name: s.name });
  return (
    <li className={cn(ROW, 'relative min-h-14 py-2.5 transition-colors', canEdit && 'hover:bg-muted/40')}>
      <div className={cn('flex min-w-0 flex-col gap-0.5', !s.isActive && 'text-muted-foreground')}>
        <p className="break-words text-sm font-medium">{name}</p>
        {/* O'z ustuni sig'magan ekranda narx va haq nom ostida. */}
        <p className="text-sm sm:hidden">
          {price}
          {expressLine}
        </p>
        {details.length ? <p className="text-xs text-muted-foreground">{joinLabels(details)}</p> : null}
        <div className="text-xs lg:hidden">{rates}</div>
      </div>
      <div className="min-w-0 text-sm max-lg:hidden">{rates}</div>
      <p className="text-right text-sm max-sm:hidden">
        {price}
        {expressLine}
      </p>
      {canEdit ? (
        <>
          <Switch
            checked={s.isActive}
            disabled={setActive.isPending}
            onCheckedChange={(isActive) => setActive.mutate({ id: s.id, isActive })}
            aria-label={t('servicesPage.type.activeLabel', { name: s.name })}
            // Barmoq uchun maydon kattaroq, ko'rinishi o'sha. `z-10` — qatorni qoplagan tahrir ustida.
            className="z-10 justify-self-end after:absolute after:-inset-x-2 after:-inset-y-3"
          />
          <button type="button" onClick={onEdit} aria-label={editLabel} className={cn(EDIT, 'after:absolute after:inset-0')}>
            <Pencil className="size-4" />
          </button>
        </>
      ) : null}
    </li>
  );
}
