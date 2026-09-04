import { Minus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { isPenaltyTypeId, PENALTY_TYPE_META } from '@/lib/penalty-types';

/**
 * Xodim jarimasi turi — ikonka + rangli badge.
 */
export function PenaltyTypeBadge({
  type,
  className,
}: {
  type?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();

  if (!isPenaltyTypeId(type)) {
    return (
      <Badge
        variant="muted"
        className={cn('gap-1 font-normal', className)}
        title={t('penaltyTypes.unset')}
      >
        <Minus className="size-3 shrink-0" aria-hidden />
        {t('penaltyTypes.unset')}
      </Badge>
    );
  }

  const { icon: Icon, variant } = PENALTY_TYPE_META[type];
  const label = t(`penaltyTypes.${type}` as 'penaltyTypes.other');

  return (
    <Badge
      variant={variant}
      className={cn('gap-1 whitespace-nowrap font-normal', className)}
      title={t(`penaltyTypes.hints.${type}` as 'penaltyTypes.hints.other')}
    >
      <Icon className="size-3 shrink-0" aria-hidden />
      {label}
    </Badge>
  );
}
