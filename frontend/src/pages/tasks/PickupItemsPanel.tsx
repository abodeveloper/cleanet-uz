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
  focusDialogItself,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { useRecordPickupItems, type DriverTask, type DriverTaskItem } from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { formatShortId } from '@/modules/orders/utils/short-id';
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
  const name = (item: DriverTaskItem) => (
    <ServiceName service={serviceOf(item)} fallback={item.serviceName} className="text-sm" />
  );
  const details = (item: DriverTaskItem) => {
    const works = itemWorkNames(item, serviceOf(item), task.serviceAddons);
    return (
      <>
        <span className="block text-xs text-muted-foreground">{formatItemMeasure(item, t)}</span>
        {works.length ? (
          <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-foreground">
            {works.map((w) => (
              <span key={w} className="inline-flex items-center gap-1">
                <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
                {w}
              </span>
            ))}
          </span>
        ) : (
          <span className="mt-1 block text-xs text-muted-foreground">{t('tasks.pickup.noExtras')}</span>
        )}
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
        const service = serviceOf(item);
        const art = (
          <ServiceArt flat name={service?.itemName ?? item.serviceName ?? ''} kind={service?.itemKind} size={40} />
        );
        if (isTerminalItemStatus(item.itemStatus)) {
          // Chiqib ketgan buyum — O'SHA karta, faqat so'ngan: rangini belgisi aytadi.
          return (
            <div key={item.id} className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
              <span className="shrink-0 opacity-50 grayscale">{art}</span>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  {/* Faqat nomi chiziladi — turi belgisi ustidan chiziq o'tmasin. */}
                  <span className="min-w-0 text-muted-foreground [&>span>span:first-child]:line-through">
                    {name(item)}
                  </span>
                  <span className="mr-7 shrink-0 font-mono text-xs font-semibold leading-6 text-muted-foreground">
                    {formatShortId(item.shortId)}
                  </span>
                </div>
                <TerminalItemBadge item={item} />
                <TerminalItemNote item={item} />
              </div>
            </div>
          );
        }
        const label = labels?.items.find((i) => i.id === item.id);
        const hasDefect = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
        const stale = !!label?.stale && !label.skipped;
        return (
          // Butun karta bosiladi: tugma ustiga yoyilgan, ichidagi rasm va yorliq
          // tugmalari undan yuqorida. Rad etilgan: faqat tepa qismi tugma —
          // sichqoncha kelganda kartaning yarmi bo'yalardi (egasi, 2026-12-11).
          <div
            key={item.id}
            className="relative flex items-start gap-3 rounded-lg border bg-card p-3 transition-colors hover:bg-muted/40"
          >
            <button
              type="button"
              disabled={record.isPending}
              onClick={() => setEditing(lineOf(item))}
              aria-label={`${item.serviceName} ${item.shortId}`}
              className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            {art}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-3">
                <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1">
                  {name(item)}
                  <span className="text-right font-mono text-xs font-semibold leading-6 text-primary">
                    {formatShortId(item.shortId)}
                  </span>
                  <div className="col-span-2 sm:col-span-1">{details(item)}</div>
                  <span className="col-span-2 mt-0.5 text-sm font-semibold tabular-nums sm:col-span-1 sm:self-end sm:text-right">
                    {price(item)}
                  </span>
                </div>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              {hasDefect ? (
                <DefectView
                  variant="card"
                  photos={item.defectPhotos}
                  note={item.defectNote}
                  className="mt-2 [&_button]:z-10"
                />
              ) : null}
              {label && anyPrinted ? (
                <div
                  className={cn(
                    'mt-2 flex min-h-8 flex-wrap items-center justify-between gap-2',
                    // Telefonda kartaning chetidan: rasm ostidan boshlansa tugma sig'masdi.
                    stale && 'border-t pt-2.5 max-sm:-ml-[3.25rem]',
                  )}
                >
                  <div className="relative z-10">
                    <ItemLabelRowControls orderId={task.id} itemId={item.id} stage="pickup" />
                  </div>
                  {stale ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="relative z-10 shrink-0"
                      disabled={labelPending}
                      onClick={() => onNewLabel(item.id)}
                    >
                      <Printer />
                      {t('itemLabels.newLabel')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        );
      })}

      {/* Buyum yo'q — keyingi qadam faqat shu, pastda asosiy tugma ham chiqmaydi. */}
      {live.length ? null : (
        <p className="text-sm text-muted-foreground">{t('tasks.pickup.emptyHint')}</p>
      )}
      <Button
        type="button"
        variant={live.length ? 'outline' : 'default'}
        className={cn('h-11 w-full', live.length && 'border-dashed border-foreground/20 shadow-none')}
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
        <DialogContent className="sm:max-w-md" onOpenAutoFocus={focusDialogItself}>
          <DialogHeader className="text-left">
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
                  <span className="min-w-0 flex-1 space-y-1">
                    {name(item)}
                    {details(item)}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{price(item)}</span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              ))}
            </div>
            {footer}
          </DialogBody>
          <DialogFooter>
            <div className="flex w-full gap-2">
              <Button variant="outline" className="h-auto min-h-10" disabled={confirming} onClick={() => onReviewOpenChange(false)}>
                {t('common.actions.back')}
              </Button>
              <Button className="h-auto min-h-10 flex-1 whitespace-normal py-2 leading-tight" disabled={confirming} onClick={onReviewConfirm}>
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
