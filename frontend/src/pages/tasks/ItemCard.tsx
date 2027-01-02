import type { ReactNode } from 'react';
import { Check, ChevronRight } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { DefectView } from '@/components/orders/DefectView';
import {
  TerminalItemBadge,
  TerminalItemLineTotal,
  TerminalItemNote,
} from '@/components/orders/TerminalItemNote';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import type { ServicePriceOverride } from '@/lib/order-pricing';
import { cn, formatMoney } from '@/lib/utils';
import type { OrderFormService, TerminalItemFields } from '@/modules/orders/types/order.types';
import { formatShortId } from '@/modules/orders/utils/short-id';
import { isTerminalItemStatus } from '@/modules/orders/utils/terminal-item';
import type { OrderServiceAddon } from '@/modules/services/utils/service-addons';
import { ServiceName } from './ServiceName';
import { itemWorkNames } from './service-entry';
import {
  formatItemMeasure,
  readyItemLineTotal,
  taskItemUnitPriceLine,
  type TaskCardPricedItem,
} from './task-card.utils';

export type ItemCardItem = TaskCardPricedItem &
  TerminalItemFields & {
    id: string;
    shortId: string;
    serviceName?: string;
    itemStatus: string;
    width?: string | null;
    length?: string | null;
    addons?: OrderServiceAddon[] | null;
    defectPhotos?: string[] | null;
    defectNote?: string | null;
  };

type Pricing = {
  service?: OrderFormService;
  /** Buyurtma kelishuvidagi ishlar — buyumning o'z ro'yxati bo'lmasa. */
  agreement?: OrderServiceAddon[] | null;
  overrides?: ServicePriceOverride[] | null;
};

/** Tayyor summa; o'lchanmagan buyumda birlik narxi («19 000 so'm / kg»). */
export function ItemCardPrice({
  item,
  overrides,
}: {
  item: ItemCardItem;
  overrides?: ServicePriceOverride[] | null;
}) {
  const amount = readyItemLineTotal(item, overrides);
  return <>{amount == null ? taskItemUnitPriceLine(item, overrides) : formatMoney(amount)}</>;
}

/** Raqam nomdan OLDIN (egasi, 2026-12-11): bir xil to'rt yostiq shundan ajraladi. */
export function ItemCardName({
  item,
  service,
  removed = false,
  tag,
}: {
  item: ItemCardItem;
  service?: OrderFormService;
  removed?: boolean;
  /** Nom yonida — masalan «Yangi». */
  tag?: ReactNode;
}) {
  return (
    <span className="flex items-start gap-2">
      <span
        className={cn(
          'shrink-0 font-mono text-xs font-semibold leading-6',
          removed ? 'text-muted-foreground' : 'text-primary',
        )}
      >
        {formatShortId(item.shortId)}
      </span>
      <ServiceName
        service={service}
        fallback={item.serviceName}
        className={cn(
          'min-h-6 min-w-0 text-sm',
          // Faqat nomi chiziladi — turi belgisi ustidan chiziq o'tmasin.
          removed && 'text-muted-foreground [&>span:first-child]:line-through',
        )}
      />
      {tag ? <span className="flex h-6 items-center">{tag}</span> : null}
    </span>
  );
}

/** O'lcham va ✓ ishlar — kartada ham, «Hammasi to'g'rimi?» ro'yxatida ham. */
export function ItemCardDetails({ item, service, agreement }: { item: ItemCardItem } & Pricing) {
  const { t } = useTranslation();
  const works = itemWorkNames(item, service, agreement);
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
}

/**
 * Buyum kartasi — haydovchi eshik oldida ham, sex qabulida ham BIR XIL
 * (egasi, 2026-12-12, mockup `docs/mockups/2026-12-12-sex-qabul-buyum.png`).
 * `onOpen` berilsa butun karta bosiladi: tugma ustiga yoyilgan, ichidagi
 * rasm va tugmalar (`children`) undan yuqorida. Rad etilgan: faqat tepa
 * qismi tugma — sichqoncha kelganda kartaning yarmi bo'yalardi (2026-12-11).
 */
export function ItemCard({
  item,
  service,
  agreement,
  overrides,
  onOpen,
  disabled,
  meta,
  highlight,
  children,
}: {
  item: ItemCardItem;
  onOpen?: () => void;
  disabled?: boolean;
  /** Nom ostidagi qo'shimcha qator (masalan bo'lim). */
  meta?: ReactNode;
  /** Shu yerda yangi qo'shilgan — yashil chegara. */
  highlight?: boolean;
  /** Pastki qism: yorliq, «Kelmadi», qayta yuvish dalili. */
  children?: ReactNode;
} & Pricing) {
  const { t } = useTranslation();
  const art = (
    <ServiceArt flat name={service?.itemName ?? item.serviceName ?? ''} kind={service?.itemKind} size={40} />
  );
  if (isTerminalItemStatus(item.itemStatus)) {
    // Chiqib ketgan buyum — O'SHA karta, faqat so'ngan: rangini belgisi aytadi.
    return (
      <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3">
        <span className="shrink-0 opacity-50 grayscale">{art}</span>
        <div className="min-w-0 flex-1 space-y-1">
          <ItemCardName item={item} service={service} removed />
          <TerminalItemBadge item={item} />
          <TerminalItemNote item={item} />
        </div>
        {/* Summa chizilgan, «hisobga kirmaydi»: tovonda «qancha turardi?» kerak,
            yig'indiga kirmagani esa sir qolmaydi. */}
        <div className="shrink-0 text-right">
          <TerminalItemLineTotal
            amount={readyItemLineTotal(item, overrides)}
            pending={readyItemLineTotal(item, overrides) == null}
            unitType={item.unitType}
            removed
          />
        </div>
      </div>
    );
  }
  const hasDefect = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
  return (
    <div
      className={cn(
        'relative flex items-start gap-3 rounded-lg border bg-card p-3',
        onOpen && 'transition-colors hover:bg-muted/40',
        highlight && 'border-primary/40 bg-primary/[0.03]',
      )}
    >
      {onOpen ? (
        <button
          type="button"
          disabled={disabled}
          onClick={onOpen}
          aria-label={`${item.serviceName ?? ''} ${item.shortId}`}
          className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      ) : null}
      {art}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 space-y-1 sm:flex sm:items-center sm:justify-between sm:gap-3 sm:space-y-0">
            <div className="min-w-0 space-y-1">
              <ItemCardName
                item={item}
                service={service}
                tag={
                  highlight ? (
                    <Badge variant="success" className="shrink-0">
                      {t('tasks.intake.newItemBadge')}
                    </Badge>
                  ) : null
                }
              />
              <ItemCardDetails item={item} service={service} agreement={agreement} />
              {meta ? <span className="block text-xs text-muted-foreground">{meta}</span> : null}
            </div>
            <span className="block shrink-0 text-sm font-semibold tabular-nums">
              <ItemCardPrice item={item} overrides={overrides} />
            </span>
          </div>
          {onOpen ? <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
        </div>
        {hasDefect ? (
          <DefectView
            variant="card"
            photos={item.defectPhotos}
            note={item.defectNote}
            className="mt-2 [&_button]:z-10"
          />
        ) : null}
        {children}
      </div>
    </div>
  );
}
