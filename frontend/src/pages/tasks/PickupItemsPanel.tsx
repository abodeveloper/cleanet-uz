import { useState, type ReactNode } from 'react';
import { ChevronRight, Plus, Printer, Truck } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { ItemLabelRowControls } from '@/components/item-labels/ItemLabelChecklist';
import { useLabels as useItemLabels } from '@/components/item-labels/use-item-labels';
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
import { cn } from '@/lib/utils';
import { useRecordPickupItems, type DriverTask, type DriverTaskItem } from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { expectedMissing } from '@/modules/orders/utils/expected-items';
import { liveItems } from '@/modules/orders/utils/terminal-item';
import { ItemCard, ItemCardDetails, ItemCardName, ItemCardPrice } from './ItemCard';
import { ServiceEntryDialog } from './ServiceEntryDialog';
import { ExpectedMissingNote } from './taskCardParts';
import { buildPickupPayloadKeepingItems, pickupLinesFromItems, type PickupLine } from './pickup-lines';
import { agreementOf, itemLineAddons } from './service-entry';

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

  const pricing = (item: DriverTaskItem) => ({
    service: serviceOf(item),
    agreement: agreementOf(task),
    overrides: task.servicePriceOverrides,
  });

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
        const label = labels?.items.find((i) => i.id === item.id);
        const stale = !!label?.stale && !label.skipped;
        return (
          <ItemCard
            key={item.id}
            item={item}
            {...pricing(item)}
            disabled={record.isPending}
            onOpen={() => setEditing(lineOf(item))}
          >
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
          </ItemCard>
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

      {live.length ? (
        <ExpectedMissingNote names={expectedMissing(task.expectedItems, live, services)} />
      ) : null}
      {live.length ? footer : null}

      <ServiceEntryDialog
        open={adding || !!editing}
        onOpenChange={(open) => !open && closeEntry()}
        services={services}
        agreement={agreementOf(task)}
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
                    <ItemCardName item={item} service={serviceOf(item)} />
                    <ItemCardDetails item={item} {...pricing(item)} />
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">
                    <ItemCardPrice item={item} overrides={task.servicePriceOverrides} />
                  </span>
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
