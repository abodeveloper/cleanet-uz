import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/i18n';

export function CustomerBlacklistBadge() {
  const { t } = useTranslation();

  return (
    <Badge variant="danger" className="w-fit shrink-0 whitespace-nowrap">
      {t('customers.blacklist.label')}
    </Badge>
  );
}
