import { useState, type ReactNode } from 'react';
import { Check, ChevronRight, Plus, Printer, Truck } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ItemLabelRowControls } from '@/components/item-labels/ItemLabelChecklist';
import { useLabels as useItemLabels } from '@/components/item-labels/use-item-labels';
import { DefectView } from '@/components/orders/DefectView';
import { TerminalItemBadge, TerminalItemNote } from '@/components/orders/TerminalItemNote';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useRecordPickupItems, type DriverTask, type DriverTaskItem } from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { isTerminalItemStatus, liveItems } from '@/modules/orders/utils/terminal-item';
import { ServiceEntryDialog } from './ServiceEntryDialog';
import { ServiceName } from './ServiceName';
import { buildPickupPayloadKeepingItems, pickupLinesFromItems, type PickupLine } from './pickup-lines';
import { itemLineAddons, itemWorkNames } from './service-entry';
import { formatItemMeasure, readyItemLineTotal, taskItemUnitPriceLine } from './task-card.utils';

/**
 * Haydovchi mijoz oldida: har buyum — karta (turi, o'lchami, ishlari ✓ bilan,
 * summasi). Bosilsa — buyum oynasi, saqlash DARROV (egasi 2026-12-11, mockup
 * `docs/mockups/2026-12-11-buyum-oynasi-va-yorliq.png`). Rad etilgan: jadval va
 * alohida «Buyumlarni o'zgartirish» rejimi — bitta ishni belgilash uchun besh
 * marta bosilardi, ishlar esa narx tarkibida mayda yozuv edi.
 *
 * Yorliq bu yerda O'ZI chiqmaydi: avval `PickupReviewDialog`.
 */
export function PickupItemsPanel({
  task,
  services,
  reviewOpen,
  onReviewOpenChange,
  onReviewConfirm,
  reviewPrints,
  confirming,
  onDefect,
  onNewLabel,
  labelPending,
  footer,
}: {
  task: DriverTask;
  services: OrderFormService[];
  reviewOpen: boolean;
  onReviewOpenChange: (open: boolean) => void;
  /** Haydovchi «To'g'ri» dedi: yorliq chiqarish yoki mashinaga olish. */
  onReviewConfirm: () => void;
  /** Tasdiqdan keyin chiqadigan yorliqlar soni; 0 — yorliqsiz, mashinaga olinadi. */
  reviewPrints: number;
  confirming: boolean;
  onDefect: (item: DriverTaskItem) => void;
  onNewLabel: (itemId: string) => void;
  labelPending: boolean;
  footer: ReactNode;
}) {
  const { t } = useTranslation();
  const record = useRecordPickupItems();
  const labels = useItemLabels(task.id);
  const anyPrinted = !!labels?.items.some((i) => i.printed || i.stale || i.skipped);
  // Qator NUSXA sifatida saqlanadi: nuqson rasmi saqlansa vazifa yangilanadi,
  // oynadagi yozilganlar esa o'chib ketmasin.
  const [editing, setEditing] = useState<PickupLine | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<DriverTaskItem | null>(null);
  // Tekshirish oynasidan kirilgan bo'lsa saqlangach o'sha yerga qaytadi.
  const [fromReview, setFromReview] = useState(false);

  // Server tartibi har saqlashda almashadi — raqami bo'yicha (2-1, 2-2 … 2-10).
  const ordered = [...task.items].sort((a, b) =>
    a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
  );
  const live = liveItems(ordered);
  const serviceOf = (item: DriverTaskItem) => services.find((s) => s.id === item.serviceId);
  const lineOf = (item: DriverTaskItem): PickupLine => {
    const service = serviceOf(item);
    const [line] = pickupLinesFromItems([item]);
    // O'z ishi bor buyum qatori shu ro'yxat bilan; qolgani kelishuvga ergashadi.
    return item.addons != null && service
      ? { ...line!, addons: itemLineAddons(item, service, task.serviceAddons) }
      : line!;
  };
  const editedItem = editing ? live.find((i) => i.id === editing.itemId) : undefined;

  const closeEntry = () => {
    setEditing(null);
    setAdding(false);
    if (fromReview) {
      setFromReview(false);
      onReviewOpenChange(true);
    }
  };
  const save = async (lines: PickupLine[]) => {
    await record.mutateAsync({
      orderId: task.id,
      lines: buildPickupPayloadKeepingItems(lines),
    });
    closeEntry();
  };
  const submitEntry = (next: PickupLine[]) => {
    const all = editing
      ? live.flatMap((item) => (item.id === editing.itemId ? next : [lineOf(item)]))
      : [...live.map(lineOf), ...next];
    void save(all).catch(() => undefined);
  };
  const remove = (item: DriverTaskItem) =>
    void save(live.filter((i) => i.id !== item.id).map(lineOf))
      .then(() => setDeleting(null))
      .catch(() => undefined);

  const price = (item: DriverTaskItem) => {
    const amount = readyItemLineTotal(item, task.servicePriceOverrides);
    return amount == null
      ? taskItemUnitPriceLine(item, task.servicePriceOverrides)
      : formatMoney(amount);
  };
  const summary = (item: DriverTaskItem, emptyWorks: boolean) => {
    const works = itemWorkNames(item, serviceOf(item), task.serviceAddons);
    return (
      <>
        <ServiceName service={serviceOf(item)} fallback={item.serviceName} className="text-sm" />
        <span className="mt-1 block text-xs text-muted-foreground">{formatItemMeasure(item, t)}</span>
        {works.length ? (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-foreground">
            {works.map((w) => (
              <span key={w} className="inline-flex items-center gap-1">
                <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
                {w}
              </span>
            ))}
          </span>
        ) : emptyWorks ? (
          <span className="mt-1 block text-xs text-muted-foreground">{t('tasks.pickup.noExtras')}</span>
        ) : null}
      </>
    );
  };

  const defectText = (item: DriverTaskItem) => {
    const photos = item.defectPhotos?.length ?? 0;
    if (photos) return t('tasks.pickup.defectPhotos', { count: photos });
    return item.defectNote ? t('tasks.pickup.defectNote') : null;
  };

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
        if (isTerminalItemStatus(item.itemStatus)) {
          return (
            <div key={item.id} className="rounded-lg border bg-destructive/5 p-3 text-muted-foreground">
              <span className="text-sm line-through">{item.serviceName}</span>
              <TerminalItemBadge item={item} />
              <TerminalItemNote item={item} />
            </div>
          );
        }
        const label = labels?.items.find((i) => i.id === item.id);
        const hasDefect = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
        const service = serviceOf(item);
        return (
          <div key={item.id} className="rounded-lg border bg-card">
            <button
              type="button"
              disabled={record.isPending}
              onClick={() => setEditing(lineOf(item))}
              className="flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-muted/40"
            >
              <ServiceArt flat name={service?.itemName ?? item.serviceName ?? ''} kind={service?.itemKind} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">{summary(item, true)}</span>
                  <span className="shrink-0 font-mono text-xs font-semibold text-primary">{item.shortId}</span>
                </span>
                <span className="mt-1.5 block text-sm font-semibold tabular-nums">{price(item)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 self-center text-muted-foreground" aria-hidden />
            </button>
            {hasDefect || (label && anyPrinted) ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-3 pl-16">
                {label && anyPrinted ? (
                  <ItemLabelRowControls orderId={task.id} itemId={item.id} stage="pickup" />
                ) : null}
                {label?.stale && !label.skipped ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={labelPending}
                    onClick={() => onNewLabel(item.id)}
                  >
                    <Printer />
                    {t('itemLabels.newLabel')}
                  </Button>
                ) : null}
                {hasDefect ? (
                  <DefectView variant="cell" photos={item.defectPhotos} note={item.defectNote} />
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}

      <Button
        type="button"
        variant="outline"
        className="w-full border-dashed"
        disabled={record.isPending}
        onClick={() => setAdding(true)}
      >
        <Plus />
        {t('tasks.pickup.addService')}
      </Button>

      {live.length ? footer : null}

      <ServiceEntryDialog
        open={adding || !!editing}
        onOpenChange={(open) => !open && closeEntry()}
        services={services}
        agreement={task.serviceAddons}
        servicePriceOverrides={task.servicePriceOverrides}
        initial={editing}
        item={
          editedItem
            ? {
                shortId: editedItem.shortId,
                defect: defectText(editedItem),
                onDefect: () => onDefect(editedItem),
                onDelete: live.length > 1 ? () => setDeleting(editedItem) : undefined,
              }
            : null
        }
        saving={record.isPending}
        onSubmit={submitEntry}
      />

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('tasks.pickup.deleteTitle', { id: deleting?.shortId ?? '' })}
        description={t(
          labels?.items.some((i) => i.id === deleting?.id && (i.printed || i.stale))
            ? 'tasks.pickup.deleteLabelled'
            : 'tasks.pickup.deleteDesc',
        )}
        confirmLabel={t('common.actions.delete')}
        isLoading={record.isPending}
        onConfirm={() => deleting && remove(deleting)}
      />

      <Dialog open={reviewOpen} onOpenChange={onReviewOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.pickup.reviewTitle')}</DialogTitle>
            <DialogDescription>{t('tasks.pickup.reviewDesc')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="divide-y rounded-lg border">
              {live.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="flex w-full items-center gap-2 p-3 text-left transition-colors hover:bg-muted/40"
                  onClick={() => {
                    onReviewOpenChange(false);
                    setFromReview(true);
                    setEditing(lineOf(item));
                  }}
                >
                  <span className="min-w-0 flex-1">{summary(item, true)}</span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{price(item)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              ))}
            </div>
            {footer}
          </DialogBody>
          <DialogFooter>
            <div className="flex w-full gap-2">
              <Button variant="outline" disabled={confirming} onClick={() => onReviewOpenChange(false)}>
                {t('common.actions.back')}
              </Button>
              <Button className="h-auto min-h-10 flex-1 whitespace-normal" disabled={confirming} onClick={onReviewConfirm}>
                {reviewPrints ? <Printer /> : <Truck />}
                {reviewPrints
                  ? t('tasks.pickup.reviewPrint', { count: reviewPrints })
                  : t('tasks.pickup.reviewLoad')}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
