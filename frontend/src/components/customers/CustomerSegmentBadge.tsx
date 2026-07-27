import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { CustomerSegment } from '@/modules/customers/constants';
import { useTranslation } from '@/i18n';

const SEGMENT_VARIANT: Record<CustomerSegment, BadgeProps['variant']> = {
  narx: 'warning',
  sifat: 'default',
  premium: 'success',
  blacklist: 'danger',
};

export function CustomerSegmentBadge({ segment }: { segment: CustomerSegment | string }) {
  const { t } = useTranslation();
  const key = segment as CustomerSegment;

  return (
    <Badge variant={SEGMENT_VARIANT[key] ?? 'outline'}>
      {t(`customerSegment.${key}`)}
    </Badge>
  );
}
