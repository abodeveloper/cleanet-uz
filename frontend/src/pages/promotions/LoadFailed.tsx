import { CloudOff } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

/** So'rov yiqildi — «aksiya yo'q» yoki bo'sh forma o'rniga sababi va qayta urinish. */
export function LoadFailed({
  onRetry,
  busy,
  title,
  text,
}: {
  onRetry: () => void;
  busy: boolean;
  /** Standart — aksiyalar matni; «Bonus dasturi» o'zinikini beradi. */
  title?: string;
  text?: string;
}) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={CloudOff}
      scene={false}
      title={title ?? t('promotions.loadFailed.title')}
      description={text ?? t('promotions.loadFailed.text')}
      action={
        <Button variant="outline" onClick={onRetry} disabled={busy}>
          {t('promotions.loadFailed.retry')}
        </Button>
      }
    />
  );
}
