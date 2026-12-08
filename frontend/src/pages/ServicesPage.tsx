import { useMemo, useState } from 'react';
import { LayoutGrid, Pencil, Plus, Tags } from 'lucide-react';
import { ConfirmDialog, EmptyState, IconActionButton, ListToolbar, LoadingState, PageHeader } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ServiceCategoryDialog } from '@/components/services/ServiceCategoryDialog';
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
  filterServiceCategories,
  groupServiceCategories,
  missingWorkerRate,
  useDeleteService,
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
 */
export function ServicesPage() {
  const { t } = useTranslation();
  const { activeFilterOptions } = useLabels();
  const isAdmin = useAuthStore((s) => s.user?.role === 'company_admin');
  const { data, isLoading, isError, refetch } = useServiceCatalog();
  const deleteService = useDeleteService();
  const [search, setSearch] = useState('');
  const [active, setActive] = useState('');
  const [typeDialog, setTypeDialog] = useState<TypeDialog | null>(null);
  const [categoryDialog, setCategoryDialog] = useState<ServiceCategory | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CatalogService | null>(null);

  const categories = useMemo(() => groupServiceCategories(data ?? []), [data]);
  const shown = useMemo(() => filterServiceCategories(categories, search, active), [categories, search, active]);
  const filtered = Boolean(search.trim() || active);
  /** Filtr turlarni yashirishi mumkin — oynaga kategoriyaning TO'LIG'I beriladi. */
  const full = (c: ServiceCategory) => categories.find((x) => x.key === c.key) ?? c;
  const newCategory = () => setTypeDialog({ category: null, service: null });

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
              <Button onClick={newCategory}>
                <Plus size={16} />
                {t('servicesPage.category.add')}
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
              onAdd={() => setTypeDialog({ category: full(c), service: null })}
              onEditType={(service) => setTypeDialog({ category: full(c), service })}
            />
          ))}
        </div>
      )}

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
      {categoryDialog ? <ServiceCategoryDialog category={categoryDialog} onClose={() => setCategoryDialog(null)} /> : null}
      <ServiceTemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} existing={categories} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('servicesPage.delete.title')}
        description={t('servicesPage.delete.description', { name: deleteTarget?.name ?? '' })}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteService.mutateAsync(deleteTarget.id);
          setDeleteTarget(null);
        }}
        isLoading={deleteService.isPending}
      />
    </div>
  );
}

/**
 * Bir qatorda BITTA karta (egasi, 2026-12-08). Keng ekranda kategoriya chapda,
 * turlari o'ngda: sarlavha tepada qolsa, to'liq enli kartaning yarmi bo'sh turardi.
 */
function CategoryCard({
  category: c,
  total,
  canEdit,
  onEdit,
  onAdd,
  onEditType,
}: {
  category: ServiceCategory;
  /** Filtrsiz turlar soni. */
  total: number;
  canEdit: boolean;
  onEdit: () => void;
  onAdd: () => void;
  onEditType: (s: CatalogService) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="overflow-hidden lg:flex" data-category={c.key}>
      <div className="flex items-center gap-3 border-b border-border/70 p-4 lg:w-60 lg:shrink-0 xl:w-72 lg:items-start lg:border-b-0 lg:border-r">
        <ServiceArt flat name={c.name} kind={c.kind} size={56} />
        <div className="min-w-0 flex-1 lg:pt-1.5">
          <h2 className="truncate text-base font-semibold leading-tight">{c.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('servicesPage.category.typeCount', { count: total })}</p>
        </div>
        {canEdit ? (
          <IconActionButton label={t('servicesPage.category.editTitle')} className="-mr-2 text-muted-foreground" onClick={onEdit}>
            <Pencil className="size-4" />
          </IconActionButton>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <ul className="divide-y divide-border/70">
          {c.types.map((s) => (
            <TypeRow
              key={s.id}
              service={s}
              single={total === 1}
              canEdit={canEdit}
              onEdit={() => onEditType(s)}
            />
          ))}
        </ul>
        {c.addons.length ? (
          <div className="border-t border-border/70 px-4 py-3 text-sm text-muted-foreground xl:flex xl:items-baseline xl:gap-4">
            <p className="mb-1 xl:mb-0 xl:w-64 xl:shrink-0">{t('serviceAddons.title')}</p>
            <div className="min-w-0">
              <dl className="flex flex-wrap gap-x-6 gap-y-1">
                {c.addons.map((a) => (
                  <div key={a.id} className="flex gap-2">
                    <dt>{a.name}</dt>
                    <dd className="whitespace-nowrap tabular-nums text-foreground">+{formatNumber(a.price)}</dd>
                  </div>
                ))}
              </dl>
              {c.addonsMixed ? <p className="mt-1 text-xs">{t('servicesPage.category.addonsDiffer')}</p> : null}
            </div>
          </div>
        ) : null}
        {canEdit ? (
          <button
            type="button"
            onClick={onAdd}
            className="flex h-10 items-center gap-2 border-t border-border/70 px-4 text-sm text-muted-foreground transition-colors hover:bg-primary/5 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
          >
            <Plus className="size-4" />
            {t('servicesPage.type.add')}
          </button>
        ) : null}
      </div>
    </Card>
  );
}

/** Nom, narx va yoqib-o'chirish. Qator bosilsa tahrir; butunlay o'chirish — o'sha oynada. */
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
    // Turi yo'q yolg'iz xizmatda joyi nom o'rnida turadi — ikki marta yozilmasin.
    s.fulfillmentScope !== 'workshop' && (s.variantName || !single) ? scope : null,
    s.fulfillmentScope !== 'on_site' && s.expressPricePerUnit != null
      ? t('servicesPage.fields.expressPriceShort', { price: formatNumber(s.expressPricePerUnit) })
      : null,
    s.fulfillmentScope === 'both' && s.onSitePricePerUnit != null
      ? t('servicesPage.fields.onSitePriceShort', { price: formatNumber(s.onSitePricePerUnit) })
      : null,
  ].filter(Boolean);
  return (
    <li className="flex items-center">
      <button
        type="button"
        disabled={!canEdit}
        onClick={onEdit}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-4 px-4 py-3 text-left transition-colors enabled:hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40',
          !s.isActive && 'text-muted-foreground',
        )}
      >
        {/* Keng ekranda izoh nom yonida — nom bilan narx orasi bo'sh qolmasin. */}
        <span className="min-w-0 flex-1 xl:flex xl:items-baseline xl:gap-4">
          <span className="block truncate text-sm font-medium xl:w-64 xl:shrink-0">{name}</span>
          <span className="block min-w-0 text-xs text-muted-foreground">
            {s.isActive ? null : <span className="mt-0.5 block xl:mt-0">{t('servicesPage.type.off')}</span>}
            {s.isActive && details.length ? <span className="mt-0.5 block xl:mt-0">{details.join(' · ')}</span> : null}
            {s.isActive && missingWorkerRate(s) ? (
              <span className="mt-0.5 block text-amber-700 xl:mt-0 dark:text-amber-400">{t('servicesPage.type.noRate')}</span>
            ) : null}
          </span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-sm tabular-nums">
          <span className="font-semibold">{formatNumber(s.pricePerUnit)}</span>
          <span className="text-muted-foreground"> so‘m/{serviceUnits[s.unitType] ?? s.unitType}</span>
        </span>
      </button>
      {canEdit ? (
        <Switch
          checked={s.isActive}
          disabled={setActive.isPending}
          onCheckedChange={(isActive) => setActive.mutate({ id: s.id, isActive })}
          aria-label={t('servicesPage.type.activeLabel', { name: s.name })}
          // Barmoq uchun maydon kattaroq, ko'rinishi o'sha.
          className="mr-4 after:absolute after:-inset-x-2 after:-inset-y-3"
        />
      ) : null}
    </li>
  );
}
