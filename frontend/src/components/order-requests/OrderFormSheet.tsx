import { useMemo } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { useTranslation } from '@/i18n';

/**
 * Murojaatdagi «Kelishildi» — buyurtma formasi ish joyining USTIDA, o'ng
 * panelda (2026-11-20). Ilgari forma boshqa sahifaga olib chiqar, natija
 * tanlovini qayta ko'rsatar va saqlangach buyurtma sahifasiga o'tardi —
 * operator «Murojaatlar» ga o'zi qaytib keyingisini izlardi.
 */
export function OrderFormSheet({
  href,
  title,
  onClose,
  onSaved,
}: {
  /** `buildOrderRequestOrderHref` natijasi; `null` — yopiq. */
  href: string | null;
  title: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const params = useMemo(
    () => new URLSearchParams(href?.split('?')[1] ?? ''),
    [href],
  );
  return (
    <Sheet open={href != null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        className="w-[min(100vw,56rem)] gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-none"
      >
        <div className="sticky top-0 z-10 border-b border-border/60 bg-background/95 px-5 py-3 pr-12 backdrop-blur">
          <SheetTitle className="text-base">
            {t('orderRequests.orderSheet.title', { name: title })}
          </SheetTitle>
          <SheetDescription className="text-xs">
            {t('orderRequests.orderSheet.hint')}
          </SheetDescription>
        </div>
        <div className="p-4 sm:p-5">
          {href ? (
            <CreateOrderPage
              key={href}
              embedded={{ params, onSaved, onCancel: onClose }}
            />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}
