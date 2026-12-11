import { Badge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/utils';
import {
  hasCustomUnitPrice,
  priceBreakdownText,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
  type PricedItemInput,
  type PricedServiceInput,
  type ServicePriceOverride,
} from '@/lib/order-pricing';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { Handshake } from 'lucide-react';

interface ItemPriceDisplayProps {
  item: PricedItemInput;
  service?: PricedServiceInput | null;
  overrides?: ServicePriceOverride[] | null;
  pending?: boolean;
  className?: string;
  showUnitSuffix?: boolean;
  /**
   * Buyumning pullik qo'shimcha ishlari — narx tarkibi bilan ko'rsatiladi
   * («15 000 yuvish + 1 000 yig'ib olish»). Egasi (2026-12-10): narx nega
   * shunday bo'lgani hech qayerda ko'rinmasdi.
   */
  works?: { name: string; price: number }[] | null;
}

export function ItemPriceDisplay({
  item,
  service,
  overrides,
  pending = false,
  className,
  showUnitSuffix = true,
  works,
}: ItemPriceDisplayProps) {
  const { t } = useTranslation();
  const agreed = !!overrides?.some((o) => o.serviceId === item.serviceId && o.unitPrice);
  const breakdown = (effective: number | null) =>
    works?.length && effective != null ? (
      <p className="text-xs text-muted-foreground tabular-nums">
        {priceBreakdownText(effective, works, agreed, t)}
      </p>
    ) : null;

  if (!service) {
    return <span className={cn('text-muted-foreground', className)}>—</span>;
  }

  if (pending) {
    const effective = resolveEffectiveUnitPrice(item, service, overrides);
    const catalog = resolveCatalogUnitPrice(service);
    const custom = hasCustomUnitPrice(item, service, overrides);
    const suffix = unitSuffix(t, service.unitType, showUnitSuffix);
    const hasAgreedOverride = overrides?.some(
      (o) => o.serviceId === item.serviceId && o.unitPrice,
    );

    if (works?.length && effective != null) {
      return (
        <div className={cn('space-y-0.5', className)}>
          <span className="text-xs text-muted-foreground">
            {pendingText(t, service.unitType)}
          </span>
          <p className="font-semibold tabular-nums text-sm">
            {formatMoney(effective)}
            {suffix}
          </p>
          {breakdown(effective)}
        </div>
      );
    }
    return (
      <div className={cn('space-y-0.5', className)}>
        <span className="text-xs text-muted-foreground">
          {pendingText(t, service.unitType)}
        </span>
        {effective != null && custom ? (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold tabular-nums text-sm">
                {formatMoney(effective)}
                {suffix}
              </span>
              <Badge variant="outline" className="gap-1 text-[10px]">
                <Handshake className="size-3" aria-hidden />
                {hasAgreedOverride
                  ? t('orderDetail.pricing.agreedPrice')
                  : t('orderDetail.pricing.washedPrice')}
              </Badge>
            </div>
            {catalog != null && (
              <p className="text-xs text-muted-foreground line-through tabular-nums">
                {t('orderDetail.pricing.catalogPrice', {
                  price: formatMoney(catalog),
                })}
                {suffix}
              </p>
            )}
          </>
        ) : (
          catalog != null && (
            <p className="text-xs text-muted-foreground">
              {t('orderDetail.pricing.catalogHint', {
                price: formatMoney(catalog),
                unit: suffix,
              })}
            </p>
          )
        )}
      </div>
    );
  }

  const effective = resolveEffectiveUnitPrice(item, service, overrides);
  const catalog = resolveCatalogUnitPrice(service);
  const custom = hasCustomUnitPrice(item, service, overrides);
  const suffix = unitSuffix(t, service.unitType, showUnitSuffix);

  if (effective == null) {
    return <span className={cn('text-muted-foreground', className)}>—</span>;
  }

  // Ishli buyum: «Tizimdagi narx» chizilgan qatori o'rniga tarkib — katalog
  // narxi ish qo'shilgani uchun farq qiladi, chizib qo'yish chalg'itardi.
  if (works?.length) {
    return (
      <div className={cn('space-y-0.5', className)}>
        <span className="font-semibold tabular-nums">
          {formatMoney(effective)}
          {suffix}
        </span>
        {breakdown(effective)}
      </div>
    );
  }

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold tabular-nums">
          {formatMoney(effective)}
          {suffix}
        </span>
        {custom && catalog != null && (
          <Badge variant="outline" className="gap-1 text-[10px]">
            <Handshake className="size-3" aria-hidden />
            {overrides?.some(
              (o) => o.serviceId === item.serviceId && o.unitPrice,
            )
              ? t('orderDetail.pricing.agreedPrice')
              : t('orderDetail.pricing.washedPrice')}
          </Badge>
        )}
      </div>
      {custom && catalog != null && (
        <p className="text-xs text-muted-foreground line-through tabular-nums">
          {t('orderDetail.pricing.catalogPrice', { price: formatMoney(catalog) })}
          {suffix}
        </p>
      )}
    </div>
  );
}

export function ItemLineTotalDisplay({
  amount,
  pending = false,
  unitType,
  className,
}: {
  amount: number | null;
  pending?: boolean;
  /** kg buyum o'lchanmaydi — tortiladi. */
  unitType?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();

  if (pending) {
    return (
      <span className={cn('text-xs text-muted-foreground', className)}>
        {pendingText(t, unitType)}
      </span>
    );
  }

  if (amount == null || amount <= 0) {
    return <span className={cn('text-muted-foreground', className)}>—</span>;
  }

  return (
    <span className={cn('font-semibold tabular-nums text-foreground', className)}>
      {formatMoney(amount)}
    </span>
  );
}

function pendingText(t: (key: string) => string, unitType?: string | null) {
  return t(
    unitType === 'kg'
      ? 'orderDetail.pricing.pendingWeight'
      : 'orderDetail.pricing.pendingMeasure',
  );
}

function unitSuffix(
  t: (key: string) => string,
  unitType: string,
  show: boolean,
): string {
  if (!show) return '';
  if (unitType === 'sq_meter') return ` ${t('orderDetail.pricing.perSqm')}`;
  if (unitType === 'piece') return ` ${t('orderDetail.pricing.perPiece')}`;
  if (unitType === 'kg') return ` ${t('orderDetail.pricing.perKg')}`;
  return '';
}
