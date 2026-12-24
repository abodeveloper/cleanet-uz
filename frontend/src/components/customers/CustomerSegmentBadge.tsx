import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { CustomerSegment } from '@/modules/customers/constants';
import { useTranslation } from '@/i18n';

const SEGMENT_VARIANT: Record<CustomerSegment, BadgeProps['variant']> = {
  narx: 'default',
  sifat: 'default',
  premium: 'success',
};

/** Profil tanlanmagan bo'lsa belgi YO'Q — taxmin ko'rsatilmaydi. */
export function CustomerSegmentBadge({ segment }: { segment: CustomerSegment | string | null }) {
  const { t } = useTranslation();
  if (!segment) return null;
  const key = segment as CustomerSegment;

  return (
    <Badge variant={SEGMENT_VARIANT[key] ?? 'outline'} className="w-fit shrink-0 whitespace-nowrap">
      {t(`customerSegment.${key}`)}
    </Badge>
  );
}
