import { CloudOff } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

/** So'rov yiqildi — «aksiya yo'q» yoki bo'sh forma o'rniga sababi va qayta urinish. */
export function LoadFailed({ onRetry, busy }: { onRetry: () => void; busy: boolean }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={CloudOff}
      scene={false}
      title={t('promotions.loadFailed.title')}
      description={t('promotions.loadFailed.text')}
      action={
        <Button variant="outline" onClick={onRetry} disabled={busy}>
          {t('promotions.loadFailed.retry')}
        </Button>
      }
    />
  );
}
