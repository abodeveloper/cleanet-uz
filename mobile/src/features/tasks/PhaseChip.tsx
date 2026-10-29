import { View } from 'react-native';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/**
 * Manzil turi — «Bugungi reys» da olib kelish va yetkazish aralash turadi
 * (web logistikadagi `PhaseBadge` ranglari bilan bir xil).
 */
export function PhaseChip({ phase }: { phase: 'pickup' | 'delivery' }) {
  const { t } = useTranslation();
  return (
    <View
      className={
        phase === 'pickup'
          ? 'self-start rounded-full bg-sky-500/10 px-2 py-0.5'
          : 'self-start rounded-full bg-violet-500/10 px-2 py-0.5'
      }
    >
      <Text
        variant="caption"
        className={
          phase === 'pickup'
            ? 'font-medium text-sky-700 dark:text-sky-300'
            : 'font-medium text-violet-700 dark:text-violet-300'
        }
      >
        {phase === 'pickup'
          ? t('operations.logistics.phasePickup')
          : t('operations.logistics.phaseDelivery')}
      </Text>
    </View>
  );
}
