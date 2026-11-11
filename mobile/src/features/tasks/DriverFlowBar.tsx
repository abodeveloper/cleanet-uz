import { Navigation } from 'lucide-react-native';
import { View } from 'react-native';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { DRIVER_FLOW_STEPS } from '@/modules/orders/utils/driver-now';
import { Button, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';

/** Web `DriverFlowBar` bilan bir xil: ixcham bosqichlar, to‘xtash izohi. */
export function DriverFlowBar() {
  const { t } = useTranslation();
  const { step, start, starting, canStart, paused } = useDriverFlow();
  if (!step || step === 'off') return null;
  return (
    <View
      className={
        paused
          ? 'gap-1.5 rounded-2xl border border-amber-300/70 bg-amber-50/40 px-3 py-2.5 dark:border-amber-800/50 dark:bg-amber-950/20'
          : 'gap-1.5 rounded-2xl border border-border bg-card px-3 py-2.5'
      }
    >
      <View className="flex-row flex-wrap items-center gap-1">
        {DRIVER_FLOW_STEPS.map((s, i) => (
          <Text
            key={s}
            variant="caption"
            tone={s === step ? undefined : 'muted'}
            className={s === step ? 'font-semibold' : ''}
          >
            {i > 0 ? '›  ' : ''}
            {t(`tasks.driver.nowScreen.flow.${s}`)}
          </Text>
        ))}
      </View>
      <Text variant="caption" tone="muted">
        {t(
          paused
            ? 'tasks.driver.nowScreen.flowHint.paused'
            : `tasks.driver.nowScreen.flowHint.${step}`,
        )}
      </Text>
      {step === 'route' && !paused ? (
        <Button
          label={t('tasks.driver.nowScreen.startTrip')}
          icon={Navigation}
          fullWidth
          loading={starting}
          disabled={!canStart}
          onPress={start}
          className="mt-1"
        />
      ) : null}
    </View>
  );
}
