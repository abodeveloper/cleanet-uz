import { useMemo, useState } from 'react';
import { LayoutGrid, Pencil, Plus, Tags, Trash2, TriangleAlert } from 'lucide-react';
import { ConfirmDialog, EmptyState, IconActionButton, ListToolbar, LoadingState, PageHeader } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ServiceCategoryDialog } from '@/components/services/ServiceCategoryDialog';
import { ServiceTemplatesDialog } from '@/components/services/ServiceTemplatesDialog';
import { ServiceTypeDialog } from '@/components/services/ServiceTypeDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney } from '@/lib/utils';
import {
  filterServiceCategories,
  groupServiceCategories,
  missingWorkerRate,
  useDeleteService,
  useServiceCatalog,
  type CatalogService,
  type ServiceCategory,
} from '@/modules/services';
import { useAuthStore } from '@/stores/auth-store';

type TypeDialog = { category: ServiceCategory | null; service: CatalogService | null };

/**
 * Xizmatlar — KATEGORIYA bo'yicha, mijoz ilovasidagi tartibda: kategoriya
 * ichida turlari va narxi. Ilgari yassi jadval edi: turlar sochilib, kategoriya
 * ko'rinmasdi (egasi, 2026-12-08).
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
        <div className="gap-4 xl:columns-2">
          {shown.map((c) => (
            <CategoryCard
              key={c.key}
              category={c}
              single={full(c).types.length === 1}
              canEdit={isAdmin}
              onEdit={() => setCategoryDialog(full(c))}
              onAdd={() => setTypeDialog({ category: full(c), service: null })}
              onEditType={(service) => setTypeDialog({ category: full(c), service })}
              onDeleteType={setDeleteTarget}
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
        />
      ) : null}
      {categoryDialog ? <ServiceCategoryDialog category={categoryDialog} onClose={() => setCategoryDialog(null)} /> : null}
      <ServiceTemplatesDialog open={templatesOpen} onOpenChange={setTemplatesOpen} />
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

function CategoryCard({
  category,
  single,
  canEdit,
  onEdit,
  onAdd,
  onEditType,
  onDeleteType,
}: {
  category: ServiceCategory;
  single: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onAdd: () => void;
  onEditType: (s: CatalogService) => void;
  onDeleteType: (s: CatalogService) => void;
}) {
  const { t } = useTranslation();
  return (
    <Card className="mb-4 break-inside-avoid gap-0 overflow-hidden rounded-2xl p-0" data-category={category.key}>
      <div className="flex items-center gap-3 p-4">
        <ServiceArt name={category.name} kind={category.kind} size={56} />
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{category.name}</h2>
        {canEdit ? (
          <>
            <IconActionButton label={t('servicesPage.category.editTitle')} onClick={onEdit}>
              <Pencil className="size-4" />
            </IconActionButton>
            <Button size="sm" variant="outline" onClick={onAdd}>
              <Plus className="size-4" />
              {t('servicesPage.type.add')}
            </Button>
          </>
        ) : null}
      </div>
      {/* To'liq enda: telefonda nom yonida uch-to'rt qatorga siqilardi. */}
      {category.addons.length ? (
        <div className="-mt-1 px-4 pb-3 text-xs text-muted-foreground">
          {category.addons.map((a) => `${a.name} +${formatMoney(a.price)}`).join(' · ')}
          {category.addonsMixed ? <Warn text={t('servicesPage.category.addonsDiffer')} /> : null}
        </div>
      ) : null}
      <ul>
        {category.types.map((s) => (
          <TypeRow
            key={s.id}
            service={s}
            single={single}
            canEdit={canEdit}
            onEdit={() => onEditType(s)}
            onDelete={() => onDeleteType(s)}
          />
        ))}
      </ul>
    </Card>
  );
}

function TypeRow({
  service: s,
  single,
  canEdit,
  onEdit,
  onDelete,
}: {
  service: CatalogService;
  single: boolean;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const details = [
    s.fulfillmentScope !== 'workshop' ? t(`servicesPage.scopes.${s.fulfillmentScope}`) : null,
    s.fulfillmentScope !== 'on_site' && s.expressPricePerUnit != null
      ? t('servicesPage.fields.expressPriceShort', { price: formatMoney(s.expressPricePerUnit) })
      : null,
    s.fulfillmentScope === 'both' && s.onSitePricePerUnit != null
      ? t('servicesPage.fields.onSitePriceShort', { price: formatMoney(s.onSitePricePerUnit) })
      : null,
  ].filter(Boolean);
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className={cn('block text-sm font-medium', !s.isActive && 'text-muted-foreground')}>
          {s.variantName || (single ? t('servicesPage.type.onePrice') : s.name)}
        </span>
        {details.length ? <span className="block text-xs text-muted-foreground">{details.join(' · ')}</span> : null}
        {/* Turi yozilmagan — mijoz xizmat nomini ko'radi; farqi tushunarsiz. */}
        {!single && !s.variantName ? <Warn text={t('servicesPage.type.noVariant')} /> : null}
        {missingWorkerRate(s) ? <Warn text={t('servicesPage.type.noRate')} /> : null}
      </span>
      {s.isActive ? null : <Badge variant="muted">{t('common.status.inactive')}</Badge>}
      <span className="shrink-0 text-right text-sm">
        <span className="font-semibold tabular-nums">{formatMoney(s.pricePerUnit)}</span>
        <span className="text-muted-foreground">/{serviceUnits[s.unitType] ?? s.unitType}</span>
      </span>
    </>
  );
  const cls = 'flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left';
  return (
    <li className="flex items-center border-t border-border/70">
      {canEdit ? (
        <button type="button" onClick={onEdit} className={cn(cls, 'transition-colors hover:bg-muted/40')}>
          {body}
        </button>
      ) : (
        <div className={cls}>{body}</div>
      )}
      {canEdit ? (
        <span className="pr-3">
          <IconActionButton
            label={t('common.actions.delete')}
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="size-4" />
          </IconActionButton>
        </span>
      ) : null}
    </li>
  );
}

function Warn({ text }: { text: string }) {
  return (
    <span className="flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
      <TriangleAlert className="size-3" />
      {text}
    </span>
  );
}
