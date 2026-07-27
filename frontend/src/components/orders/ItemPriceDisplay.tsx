import { Badge } from '@/components/ui/badge';
import { formatMoney } from '@/lib/utils';
import {
  hasCustomUnitPrice,
  resolveCatalogUnitPrice,
  resolveEffectiveUnitPrice,
  type PricedItemInput,
  type PricedServiceInput,
  type ServicePriceOverride,
} from '@/lib/order-pricing';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

interface ItemPriceDisplayProps {
  item: PricedItemInput;
  service?: PricedServiceInput | null;
  overrides?: ServicePriceOverride[] | null;
  pending?: boolean;
  className?: string;
  showUnitSuffix?: boolean;
}

export function ItemPriceDisplay({
  item,
  service,
  overrides,
  pending = false,
  className,
  showUnitSuffix = true,
}: ItemPriceDisplayProps) {
  const { t } = useTranslation();

  if (!service) {
    return <span className={cn('text-muted-foreground', className)}>—</span>;
  }

  if (pending) {
    const catalog = resolveCatalogUnitPrice(service, overrides, item.serviceId);
    return (
      <div className={cn('space-y-0.5', className)}>
        <span className="text-xs text-muted-foreground">
          {t('orderDetail.pricing.pendingMeasure')}
        </span>
        {catalog != null && (
          <p className="text-xs text-muted-foreground">
            {t('orderDetail.pricing.catalogHint', {
              price: formatMoney(catalog),
              unit: unitSuffix(t, service.unitType, showUnitSuffix),
            })}
          </p>
        )}
      </div>
    );
  }

  const effective = resolveEffectiveUnitPrice(item, service, overrides);
  const catalog = resolveCatalogUnitPrice(service, overrides, item.serviceId);
  const custom = hasCustomUnitPrice(item, service, overrides);
  const suffix = unitSuffix(t, service.unitType, showUnitSuffix);

  if (effective == null) {
    return <span className={cn('text-muted-foreground', className)}>—</span>;
  }

  return (
    <div className={cn('space-y-1', className)}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-semibold tabular-nums">
          {formatMoney(effective)}
          {suffix}
        </span>
        {custom && catalog != null && (
          <Badge variant="outline" className="text-[10px]">
            {item.unitPrice
              ? t('orderDetail.pricing.washedPrice')
              : t('orderDetail.pricing.agreedPrice')}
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
  className,
}: {
  amount: number | null;
  pending?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();

  if (pending) {
    return (
      <span className={cn('text-xs text-muted-foreground', className)}>
        {t('orderDetail.pricing.pendingMeasure')}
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
