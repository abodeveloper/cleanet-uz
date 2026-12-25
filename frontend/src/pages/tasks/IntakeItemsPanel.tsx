import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { DefectView } from '@/components/orders/DefectView';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { IntakeOrder, OrderFormService } from '@/modules/orders/types/order.types';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { expectedMissing } from '@/modules/orders/utils/expected-items';
import { liveItems } from '@/modules/orders/utils/terminal-item';
import { ItemCard } from './ItemCard';
import { ServiceEntryDialog } from './ServiceEntryDialog';
import { ExpectedMissingNote } from './taskCardParts';
import { pickupLinesFromItems, type PickupLine } from './pickup-lines';
import { agreementOf, withoutHomeWorks, itemLineAddons } from './service-entry';

type IntakeItem = NonNullable<IntakeOrder['items']>[number];

/**
 * Sex qabulidagi buyumlar — haydovchidagi kartalar (egasi, 2026-12-12, mockup
 * `docs/mockups/2026-12-12-sex-qabul-buyum.png`). Mijoz o'zi olib kelganda
 * (`editable`) karta bosiladi va o'sha buyum oynasi ochiladi, saqlash darrov.
 * Rad etilgan: qidiruvli ro'yxat va «Buyumlarni kiritish» oynasi — uzun
 * «Adyol yuvish (2 kishilik, qalin) (dona)» qatorlari, narx va ish yo'q edi.
 */
export function IntakeItemsPanel({
  order,
  services,
  rewashCategories,
  editable,
  saving,
  onSave,
  onDefect,
  renderActions,
  footer,
}: {
  order: IntakeOrder;
  services: OrderFormService[];
  rewashCategories: Record<string, string>;
  /** Qabul qiluvchi buyumlarni o'zi yozadi (mijoz olib kelgan). */
  editable: boolean;
  saving: boolean;
  /** Ekrandagi HAMMA qator; yorliq bekor bo'lishini chaqiruvchi so'raydi. */
  onSave: (lines: PickupLine[]) => Promise<unknown>;
  onDefect: (item: IntakeItem) => void;
  /** Karta pastidagi tugmalar: yorliq, «Kelmadi». */
  renderActions?: (item: IntakeItem) => ReactNode;
  footer: ReactNode;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<PickupLine | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<IntakeItem | null>(null);
  // «Yangi» belgisi — shu ekranda qo'shilgani (sahifa yangilansa ketadi).
  // Ro'yxat saqlangandan KEYIN keladi, shuning uchun eski raqamlar eslab qolinadi.
  const [addedIds, setAddedIds] = useState<Set<string>>(() => new Set());
  const beforeAdd = useRef<Set<string> | null>(null);
  useEffect(() => {
    const before = beforeAdd.current;
    const fresh = (order.items ?? []).filter((i) => before && !before.has(i.id));
    if (!fresh.length) return;
    beforeAdd.current = null;
    setAddedIds((prev) => new Set([...prev, ...fresh.map((i) => i.id)]));
  }, [order.items]);

  const ordered = [...(order.items ?? [])].sort((a, b) =>
    a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
  );
  const live = liveItems(ordered);
  const serviceOf = (item: IntakeItem) => services.find((s) => s.id === item.serviceId);
  const lineOf = (item: IntakeItem): PickupLine => {
    const service = serviceOf(item);
    const [line] = pickupLinesFromItems([item]);
    return item.addons != null && service
      ? { ...line!, addons: itemLineAddons(item, service, order.serviceAddons) }
      : line!;
  };
  const editedItem = editing ? live.find((i) => i.id === editing.itemId) : undefined;

  const close = () => {
    setEditing(null);
    setAdding(false);
  };
  const save = (lines: PickupLine[]) => {
    if (adding) beforeAdd.current = new Set((order.items ?? []).map((i) => i.id));
    void onSave(lines)
      .then(() => {
        close();
        setDeleting(null);
      })
      .catch(() => undefined);
  };
  const submit = (next: PickupLine[]) =>
    save(
      editing
        ? live.flatMap((item) => (item.id === editing.itemId ? next : [lineOf(item)]))
        : [...live.map(lineOf), ...next],
    );

  const rewashOf = (item: IntakeItem) =>
    item.isRewash && (item.rewashPhotos?.length || item.rewashCategory || item.rewashReason) ? (
      <DefectView
        variant="card"
        photos={item.rewashPhotos}
        note={`${t('tasks.queue.rewashReasonTitle')}: ${formatRewashDisplay(rewashCategories, {
          category: item.rewashCategory,
          extraCategories: item.rewashExtraCategories,
          note: item.rewashReason,
        })}`}
        className="mt-2 [&_button]:z-10"
      />
    ) : null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold">{t('tasks.fields.items')}</p>
        {live.length ? (
          <span className="text-xs text-muted-foreground">
            {t('tasks.pickup.itemsCount', { count: live.length })}
          </span>
        ) : null}
      </div>

      {ordered.map((item) => {
        const actions = renderActions?.(item);
        return (
          <ItemCard
            key={item.id}
            item={item}
            service={serviceOf(item)}
            agreement={agreementOf(order)}
            overrides={order.servicePriceOverrides}
            onOpen={editable ? () => setEditing(lineOf(item)) : undefined}
            disabled={saving}
            highlight={addedIds.has(item.id)}
            meta={
              item.washLineName ? t('tasks.fields.washLine', { name: item.washLineName }) : null
            }
          >
            {rewashOf(item)}
            {actions ? (
              <div className="relative z-10 mt-2 flex flex-wrap items-center gap-2">{actions}</div>
            ) : null}
          </ItemCard>
        );
      })}

      {editable ? (
        <>
          {live.length ? null : (
            <p className="text-sm text-muted-foreground">{t('tasks.pickup.emptyHint')}</p>
          )}
          <Button
            type="button"
            variant={live.length ? 'outline' : 'default'}
            className={cn('h-11 w-full', live.length && 'border-dashed border-foreground/20 shadow-none')}
            disabled={saving}
            onClick={() => setAdding(true)}
          >
            <Plus />
            {t('tasks.pickup.addService')}
          </Button>
        </>
      ) : null}

      {editable && live.length && order.pickupMode === 'customer' ? (
        <ExpectedMissingNote names={expectedMissing(order.expectedItems, live, services)} />
      ) : null}
      {live.length ? footer : null}

      <ServiceEntryDialog
        open={adding || !!editing}
        onOpenChange={(open) => !open && close()}
        services={withoutHomeWorks(services, order)}
        agreement={agreementOf(order)}
        servicePriceOverrides={order.servicePriceOverrides}
        initial={editing}
        item={
          editedItem
            ? {
                shortId: editedItem.shortId,
                defect: editedItem.defectPhotos?.length
                  ? t('tasks.pickup.defectPhotos', { count: editedItem.defectPhotos.length })
                  : editedItem.defectNote
                    ? t('tasks.pickup.defectNote')
                    : null,
                onDefect: () => onDefect(editedItem),
                onDelete: live.length > 1 ? () => setDeleting(editedItem) : undefined,
              }
            : null
        }
        saving={saving}
        onSubmit={submit}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('tasks.pickup.deleteTitle', { id: deleting?.shortId ?? '' })}
        description={t('tasks.pickup.deleteDesc')}
        confirmLabel={t('common.actions.delete')}
        isLoading={saving}
        onConfirm={() => deleting && save(live.filter((i) => i.id !== deleting.id).map(lineOf))}
      />
    </div>
  );
}
