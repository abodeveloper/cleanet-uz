import { useMemo } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
        // Yarim to'ldirilgan forma tasodifiy bosish yoki Esc bilan yo'qolmasin —
        // faqat ✕ yoki «Bekor qilish». Tashqi bosish taqiqi yana bir sababga:
        // manzil takliflari va xarita oynasi body'ga chiziladi.
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Sarlavha yopishib turadi (xarita qatlamlari ustida — z-[500]),
            shuning uchun yopish tugmasi uning O'ZIDA: standart ✕ ostida
            qolib bosilmasdi. */}
        <div className="sticky top-0 z-[500] flex items-start gap-3 border-b border-border/60 bg-background/95 px-5 py-3 backdrop-blur">
          <div className="min-w-0 flex-1">
            <SheetTitle className="text-base">
              {t('orderRequests.orderSheet.title', { name: title })}
            </SheetTitle>
            <SheetDescription className="text-xs">
              {t('orderRequests.orderSheet.hint')}
            </SheetDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={onClose}
            aria-label={t('common.actions.close')}
          >
            <X className="size-4" />
          </Button>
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
