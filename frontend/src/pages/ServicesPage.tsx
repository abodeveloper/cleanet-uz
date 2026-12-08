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
        <div className="-mb-4 gap-4 sm:columns-2 2xl:columns-3">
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

/** Balandligi ichidagisicha: bitta narxli kartada bo'sh joy qolmasin. */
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
    <Card className="mb-4 flex break-inside-avoid flex-col" data-category={c.key}>
      <div className="flex items-center gap-3 p-4">
        <ServiceArt flat name={c.name} kind={c.kind} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold leading-tight">{c.name}</h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('servicesPage.category.typeCount', { count: total })}</p>
        </div>
        {canEdit ? (
          <IconActionButton label={t('servicesPage.category.editTitle')} className="-mr-2 text-muted-foreground" onClick={onEdit}>
            <Pencil className="size-4" />
          </IconActionButton>
        ) : null}
      </div>
      <ul className="border-t border-border/70 py-1">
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
        <dl className="mx-4 space-y-1 border-t border-dashed border-border py-3 text-sm text-muted-foreground">
          {c.addons.map((a) => (
            <div key={a.id} className="flex justify-between gap-3">
              <dt>{a.name}</dt>
              <dd className="tabular-nums">+{formatNumber(a.price)}</dd>
            </div>
          ))}
          {c.addonsMixed ? <p className="text-xs">{t('servicesPage.category.addonsDiffer')}</p> : null}
        </dl>
      ) : null}
      {canEdit ? (
        <button
          type="button"
          onClick={onAdd}
          className="flex h-10 items-center gap-2 rounded-b-lg border-t border-border/70 px-4 text-sm text-muted-foreground transition-colors hover:text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
        >
          <Plus className="size-4" />
          {t('servicesPage.type.add')}
        </button>
      ) : null}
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
          'flex min-w-0 flex-1 items-center gap-4 px-4 py-2.5 text-left transition-colors enabled:hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40',
          !s.isActive && 'text-muted-foreground',
        )}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm">{name}</span>
          {s.isActive ? null : <span className="mt-0.5 block text-xs text-muted-foreground">{t('servicesPage.type.off')}</span>}
          {s.isActive && details.length ? <span className="mt-0.5 block text-xs text-muted-foreground">{details.join(' · ')}</span> : null}
          {s.isActive && missingWorkerRate(s) ? (
            <span className="mt-0.5 block text-xs text-amber-700 dark:text-amber-400">{t('servicesPage.type.noRate')}</span>
          ) : null}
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
