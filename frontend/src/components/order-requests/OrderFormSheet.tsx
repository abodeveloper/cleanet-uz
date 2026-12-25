import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { useTranslation } from '@/i18n';

/**
 * Murojaatdan buyurtma — ish joyining USTIDA (2026-11-20): sahifa almashmaydi,
 * saqlangach keyingi murojaat ochiladi.
 *
 * Mijoz nima xohlashini yozgan bo'lsa (`quick`) — qisqa tasdiq oynasi:
 * kompyuterda o'rtada, telefonda pastdan (egasi tasdiqlagan maket, 2026-12-25).
 * «To'liq forma» shu oynaning O'ZINI yon panelga kengaytiradi: forma qayta
 * ochilmaydi, kiritilgani yo'qolmaydi. Hech narsa ma'lum bo'lmasa (oddiy
 * qo'ng'iroq) to'liq forma darrov ochiladi — u suhbat tartibida.
 */
export function OrderFormSheet(props: {
  /** `buildOrderRequestOrderHref` natijasi; `null` — yopiq. */
  href: string | null;
  title: string;
  /** Qayerdan so'ragani («Mijoz ilovasi (Kabinet)»). */
  source?: string;
  quick?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Sheet open={props.href != null} onOpenChange={(open) => !open && props.onClose()}>
      {props.href ? <Panel key={props.href} {...props} href={props.href} /> : null}
    </Sheet>
  );
}

function Panel({
  href,
  title,
  source,
  quick = false,
  onClose,
  onSaved,
}: {
  href: string;
  title: string;
  source?: string;
  quick?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [full, setFull] = useState(!quick);
  const params = useMemo(() => new URLSearchParams(href.split('?')[1] ?? ''), [href]);
  return (
    <SheetContent
      side="right"
      className={cn(
        'gap-0 overflow-y-auto p-0 text-foreground sm:max-w-none',
        full
          ? 'w-[min(100vw,56rem)] bg-background'
          : [
              'inset-x-0 bottom-0 top-auto h-auto max-h-[92dvh] w-full rounded-t-2xl border-0 bg-card',
              'data-[state=open]:slide-in-from-right-0 data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-right-0 data-[state=closed]:slide-out-to-bottom',
              'sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:max-h-[90dvh] sm:w-[34rem] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl',
            ],
      )}
      // Yarim to'ldirilgan forma tasodifiy bosish yoki Esc bilan yo'qolmasin —
      // faqat ✕ yoki «Bekor qilish». Tashqi bosish taqiqi yana bir sababga:
      // manzil takliflari va xarita oynasi body'ga chiziladi.
      onInteractOutside={(e) => e.preventDefault()}
      onEscapeKeyDown={(e) => e.preventDefault()}
      // Ochilganda ✕ ajralib turmasin: birinchi maydonni operator o'zi tanlaydi.
      onOpenAutoFocus={(e) => e.preventDefault()}
    >
      {/* Sarlavha yopishib turadi (xarita qatlamlari ustida — z-[500]),
          shuning uchun yopish tugmasi uning O'ZIDA: standart ✕ ostida
          qolib bosilmasdi. */}
      <div
        className={cn(
          'sticky top-0 z-[500] flex items-start gap-3 border-b border-border/60 px-4 py-3 backdrop-blur sm:px-5',
          full ? 'bg-background/95' : 'bg-card/95',
        )}
      >
        <div className="min-w-0 flex-1">
          <SheetTitle className="text-base">
            {full ? t('orderRequests.orderSheet.title', { name: title }) : t('createOrder.quick.title')}
          </SheetTitle>
          <SheetDescription className="text-[13px]">
            {full ? t('orderRequests.orderSheet.hint') : [title, source].filter(Boolean).join(', ')}
          </SheetDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          onClick={onClose}
          aria-label={t('common.actions.close')}
        >
          <X className="size-4" />
        </Button>
      </div>
      <div className={cn(full && 'p-4 sm:p-5')}>
        <CreateOrderPage
          embedded={{ params, onSaved, onCancel: onClose, compact: !full, onExpand: () => setFull(true) }}
        />
      </div>
    </SheetContent>
  );
}
