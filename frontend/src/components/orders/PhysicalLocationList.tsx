import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  collectItemPhysicalLocations,
  collectOrderPhysicalLocations,
  physicalLocationLabelKey,
  type ItemPhysicalLocationSource,
  type OrderPhysicalLocationSource,
  type PhysicalLocationEntry,
} from '@/modules/orders/utils/physical-locations';

function LocationLines({
  entries,
  className,
  compact,
}: {
  entries: PhysicalLocationEntry[];
  className?: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();

  if (entries.length === 0) {
    return <span className="text-muted-foreground/50">—</span>;
  }

  return (
    <div className={cn(compact ? 'space-y-0.5' : 'space-y-1', className)}>
      {entries.map((entry) => (
        <div
          key={entry.code}
          className={cn(
            compact
              ? 'whitespace-nowrap text-xs text-muted-foreground'
              : 'text-sm text-muted-foreground',
          )}
        >
          <span className="font-medium text-foreground">
            {t(physicalLocationLabelKey(entry.code))}:
          </span>{' '}
          {entry.value}
        </div>
      ))}
    </div>
  );
}

/** Buyum joylari — jadval/karta uchun. */
export function ItemPhysicalLocationList({
  item,
  itemStatus,
  className,
  compact,
}: {
  item: ItemPhysicalLocationSource;
  itemStatus?: string | null;
  className?: string;
  compact?: boolean;
}) {
  return (
    <LocationLines
      entries={collectItemPhysicalLocations(item, { itemStatus })}
      className={className}
      compact={compact}
    />
  );
}

/** Buyurtma ombor joyi. */
export function OrderPhysicalLocationList({
  order,
  className,
  compact,
}: {
  order: OrderPhysicalLocationSource;
  className?: string;
  compact?: boolean;
}) {
  return (
    <LocationLines
      entries={collectOrderPhysicalLocations(order)}
      className={className}
      compact={compact}
    />
  );
}

/** Inline (operatsiya doskasi) — vergul bilan. */
export function ItemPhysicalLocationInline({
  item,
  itemStatus,
  className,
}: {
  item: ItemPhysicalLocationSource;
  itemStatus?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const entries = collectItemPhysicalLocations(item, { itemStatus });

  if (entries.length === 0) return null;

  return (
    <span className={className}>
      {entries.map((entry, index) => (
        <span key={entry.code}>
          {index > 0 ? ' · ' : null}
          <span className="font-medium">
            {t(physicalLocationLabelKey(entry.code))}:
          </span>{' '}
          {entry.value}
        </span>
      ))}
    </span>
  );
}
