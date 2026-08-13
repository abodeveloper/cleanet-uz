import { Minus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { isWaiverTypeId, WAIVER_TYPE_META } from '@/lib/waiver-types';

/**
 * Kechish turi — ikonka + rangli badge (bajarish turi badge uslubida).
 */
export function WaiverTypeBadge({
  type,
  className,
}: {
  type?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();

  if (!isWaiverTypeId(type)) {
    return (
      <Badge variant="muted" className={cn('gap-1 font-normal', className)} title={t('finance.waivers.typeUnset')}>
        <Minus className="size-3 shrink-0" aria-hidden />
        {t('finance.waivers.typeUnset')}
      </Badge>
    );
  }

  const { icon: Icon, variant } = WAIVER_TYPE_META[type];
  const label = t(`waiver.types.${type}` as 'waiver.types.other');

  return (
    <Badge
      variant={variant}
      className={cn('gap-1 whitespace-nowrap font-normal', className)}
      title={t(`waiver.typeHints.${type}` as 'waiver.typeHints.other')}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {label}
    </Badge>
  );
}
