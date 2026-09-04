import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { CustomerSegment } from '@/modules/customers/constants';
import { useTranslation } from '@/i18n';

const SEGMENT_VARIANT: Record<CustomerSegment, BadgeProps['variant']> = {
  narx: 'default',
  sifat: 'default',
  premium: 'success',
};

export function CustomerSegmentBadge({ segment }: { segment: CustomerSegment | string }) {
  const { t } = useTranslation();
  const key = segment as CustomerSegment;

  return (
    <Badge variant={SEGMENT_VARIANT[key] ?? 'outline'} className="w-fit shrink-0 whitespace-nowrap">
      {t(`customerSegment.${key}`)}
    </Badge>
  );
}
