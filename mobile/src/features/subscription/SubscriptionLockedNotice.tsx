import { Lock } from 'lucide-react-native';
import { useSubscriptionStatus } from '@/modules/subscription';
import { EmptyState, Screen, ScreenHeader } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Obuna tugaganda yozuv amallari ochilmaydi — web `SubscriptionLockedNotice` bilan bir xil.
 */
export function SubscriptionLockedNotice({ title }: { title?: string }) {
  const { t } = useTranslation();
  const { data } = useSubscriptionStatus();

  return (
    <>
      {title ? <ScreenHeader title={title} showBack /> : null}
      <Screen>
        <EmptyState
          icon={Lock}
          title={t('subscription.locked.title')}
          description={data?.message ?? t('subscription.blocked.hint')}
        />
      </Screen>
    </>
  );
}
