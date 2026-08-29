import { Lock } from 'lucide-react';
import { EmptyState } from '@/components/common';
import { useSubscriptionStatus } from '@/modules/subscription';
import { useTranslation } from '@/i18n';

/**
 * Obuna tugagani uchun ochilmaydigan sahifa o'rniga ko'rsatiladi.
 *
 * Bo'sh forma ochib, oxirida 402 xato berishdan ko'ra, sababni boshida
 * aytish to'g'ri: foydalanuvchi vaqtini behuda sarflamaydi.
 */
export function SubscriptionLockedNotice() {
  const { t } = useTranslation();
  const { data } = useSubscriptionStatus();

  return (
    <EmptyState
      icon={Lock}
      title={t('subscription.locked.title')}
      description={data?.message ?? t('subscription.blocked.hint')}
    />
  );
}
