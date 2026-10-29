import { Power, PowerOff } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { formatTimeOf } from '@/modules/attendance';
import { announceWorkStarted } from '@/modules/attendance/work-start-nudge';
import { useDutyAction, useMyDuty } from '@/modules/dispatch';
import { Button, ConfirmSheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * «Bugungi ishim» kartasining birinchi qatori — haydovchining ISH KUNI (web
 * `DriverDutyRow` bilan bir xil). Tizim buyurtmani faqat ish kunini
 * boshlagan haydovchiga beradi. Mobilda davomat belgilash ekrani hali yo'q,
 * shuning uchun bu yerda doim oddiy tugma.
 */
export function DriverDutyRow() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useMyDuty();
  const action = useDutyAction();
  const [confirming, setConfirming] = useState(false);
  if (!data) return null;

  const started = !!data.startedAt && !data.endedAt;
  const ended = !!data.endedAt;

  return (
    <View className={cn('gap-2.5 px-3 py-3', !started && !ended && 'bg-primary/5')}>
      <View className="flex-row items-center gap-3">
        <View
          className={cn(
            'h-9 w-9 items-center justify-center rounded-lg',
            started ? 'bg-success/10' : 'bg-muted',
          )}
        >
          {started ? (
            <Power size={17} color={colors.success} />
          ) : (
            <PowerOff size={17} color={colors.mutedForeground} />
          )}
        </View>
        <View className="min-w-0 flex-1">
          <Text className="font-semibold">
            {started
              ? t('dispatch.duty.working', { time: formatTimeOf(data.startedAt) })
              : ended
                ? t('dispatch.duty.endedTitle', { time: formatTimeOf(data.endedAt) })
                : t('dispatch.duty.notStarted')}
          </Text>
          {!started ? (
            <Text variant="caption" tone="muted">
              {data.dispatchMode === 'manual'
                ? t('dispatch.duty.hintManual')
                : t('dispatch.duty.hintAuto')}
            </Text>
          ) : null}
        </View>
        {started ? (
          <Button
            label={t('dispatch.duty.end')}
            variant="ghost"
            size="sm"
            onPress={() => setConfirming(true)}
          />
        ) : null}
      </View>
      {!started ? (
        <Button
          label={ended ? t('dispatch.duty.restart') : t('dispatch.duty.start')}
          icon={Power}
          fullWidth
          haptic="success"
          loading={action.isPending}
          onPress={() =>
            action.mutate('start', {
              // «Bugun qaysi mashinadasiz?» savoli shu signaldan chiqadi.
              onSuccess: () => announceWorkStarted(),
            })
          }
        />
      ) : null}
      <ConfirmSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title={t('dispatch.duty.endTitle')}
        description={t('dispatch.duty.endText')}
        confirmLabel={t('dispatch.duty.end')}
        loading={action.isPending}
        onConfirm={() => action.mutate('end', { onSuccess: () => setConfirming(false) })}
      />
    </View>
  );
}
