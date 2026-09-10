import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
  type ItemPhysicalLocationSource,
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

  /*
    JORIY JOY ajratib ko'rsatiladi, o'tgan bosqichlarniki so'nik holda
    qoladi. Ilgari eskilari umuman chizilmasdi va gilam qadoqlangach
    «sexdagi joy» bilan «quritishdagi joy» yo'qolardi — buyum
    qayerlardan o'tgani ko'rinmasdi.
  */
  return (
    <div className={cn(compact ? 'space-y-0.5' : 'space-y-1', className)}>
      {entries.map((entry) => (
        <div
          key={entry.code}
          className={cn(
            'flex items-baseline gap-1.5',
            compact ? 'whitespace-nowrap text-xs' : 'text-sm',
            entry.current ? 'text-foreground' : 'text-muted-foreground/70',
          )}
        >
          {/* Nuqta — «buyum hozir shu yerda». Joy egallab turadi, aks
              holda qatorlar bir-biriga nisbatan siljib ketardi. */}
          <span
            aria-hidden
            className={cn(
              'mt-[0.35em] size-1.5 shrink-0 rounded-full',
              entry.current ? 'bg-primary' : 'bg-transparent',
            )}
          />
          <span>
            <span className={cn(entry.current && 'font-medium')}>
              {t(physicalLocationLabelKey(entry.code))}:
            </span>{' '}
            {entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

/** Buyum joylari — jadval/karta uchun. */
export function ItemPhysicalLocationList({
  item,
  itemStatus,
  warehouseLocation,
  storedAt,
  className,
  compact,
}: {
  item: ItemPhysicalLocationSource;
  itemStatus?: string | null;
  /**
   * Buyurtmaning ombor joyi. Berilsa buyumning o'z joylari JORIY
   * bo'lmaydi — u qadoqlash javonidan olinib omborga ko'chirilgan.
   * Izlar o'chmaydi, so'nik holda qoladi.
   */
  warehouseLocation?: string | null;
  /**
   * Omborga qo'yilgan vaqt — joy maydoni sozlamada o'chirilgan
   * korxonada ombordaligining YAGONA belgisi.
   */
  storedAt?: string | null;
  className?: string;
  compact?: boolean;
}) {
  return (
    <LocationLines
      entries={collectItemPhysicalLocations(item, {
        itemStatus,
        orderWarehouseLocation: warehouseLocation,
        orderStoredAt: storedAt,
      })}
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
        <span
          key={entry.code}
          className={cn(!entry.current && 'text-muted-foreground/70')}
        >
          {index > 0 ? ' · ' : null}
          <span className={cn(entry.current && 'font-medium')}>
            {t(physicalLocationLabelKey(entry.code))}:
          </span>{' '}
          {entry.value}
        </span>
      ))}
    </span>
  );
}
