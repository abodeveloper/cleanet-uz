import type { OrderFormService } from '@/modules/orders/types/order.types';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { serviceNameParts } from './service-tiles';

/**
 * Buyum nomi va yonida turi — belgi (egasi 2026-12-11: «oddiy nuqta bilan
 * ajratiladigan emas»). Rad etilgan: «Parda · Qalin» — turi nomga qorishib ketadi.
 */
export function ServiceName({
  service,
  fallback = '—',
  className,
}: {
  service?: OrderFormService;
  /** Turi hali tanlanmagan — faqat buyum nomi. */
  fallback?: string;
  className?: string;
}) {
  const { item, variants } = service
    ? serviceNameParts(service)
    : { item: fallback, variants: [] };
  return (
    <span className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold', className)}>
      <span className="min-w-0 break-words">{item}</span>
      {variants.map((v) => (
        <Badge key={v} variant="outline">
          {v}
        </Badge>
      ))}
    </span>
  );
}
