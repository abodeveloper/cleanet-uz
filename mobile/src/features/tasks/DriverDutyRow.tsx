import { Power, PowerOff } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { formatTimeOf } from '@/modules/attendance';
import { announceWorkStarted } from '@/modules/attendance/work-start-nudge';
import { useDutyAction, useLastOrders, useMyDuty } from '@/modules/dispatch';
import { Button, Callout, ConfirmSheet, Text } from '~/components/ui';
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
  const lastOrders = useLastOrders();
  const [confirming, setConfirming] = useState(false);
  const [askingLast, setAskingLast] = useState(false);
  if (!data) return null;

  const started = !!data.startedAt && !data.endedAt;
  const ended = !!data.endedAt;
  const inLast = started && !!data.lastOrdersAt;
  // Oylikdagi haydovchiga ish tugashidan bir soat oldin ochiladi (server ham tekshiradi).
  const vanNumbers = data.vanOrders.map((o) => `#${o.orderNumber}`).join(', ');
  const overnight = data.vanOrders.some((o) => o.overnight);
  const lastLocked = !!data.lastOrdersFrom && new Date(data.lastOrdersFrom).getTime() > Date.now();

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
            {inLast
              ? data.openOrders > 0
                ? t('dispatch.duty.lastOrdersOn', { count: data.openOrders })
                : t('dispatch.duty.lastOrdersEmpty')
              : started
                ? t('dispatch.duty.working', { time: formatTimeOf(data.startedAt) })
                : ended
                  ? t('dispatch.duty.endedTitle', { time: formatTimeOf(data.endedAt) })
                  : t('dispatch.duty.notStarted')}
          </Text>
          {!started ? (
            <Text variant="caption" tone="muted">
              {data.offHoursWork
                ? t('dispatch.duty.offHoursWork', { n: data.offHoursWork.orderNumber })
                : data.attendance
                ? t('dispatch.duty.hintAttendance')
                : data.dispatchMode === 'manual'
                  ? t('dispatch.duty.hintManual')
                  : t('dispatch.duty.hintAuto')}
            </Text>
          ) : inLast ? (
            <Text variant="caption" tone="muted">
              {t('dispatch.duty.lastOrdersSince', { time: formatTimeOf(data.lastOrdersAt) })}
            </Text>
          ) : data.offersFrom || data.shiftEnd || data.doneToday > 0 ? (
            <Text variant="caption" tone="muted">
              {data.offersFrom
                ? t('dispatch.duty.offersFrom', { time: data.offersFrom })
                : data.shiftEnd
                ? t('dispatch.duty.shiftEnd', { time: formatTimeOf(data.shiftEnd) })
                : t('dispatch.duty.doneToday', { count: data.doneToday })}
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
      {data.vanOrders.length > 0 && (overnight || ended) ? (
        <Callout
          tone="warning"
          title={t(overnight ? 'dispatch.duty.vanOvernight' : 'dispatch.duty.vanLeft', {
            count: data.vanOrders.length,
            orders: vanNumbers,
          })}
        />
      ) : null}
      {started ? (
        <Button
          label={
            inLast
              ? t('dispatch.duty.lastOrdersResume')
              : lastLocked
                ? t('dispatch.duty.lastOrdersUntil', { time: formatTimeOf(data.lastOrdersFrom) })
                : t('dispatch.duty.lastOrders')
          }
          variant="outline"
          fullWidth
          disabled={!inLast && lastLocked}
          loading={lastOrders.isPending}
          onPress={() => (inLast ? lastOrders.mutate(false) : setAskingLast(true))}
        />
      ) : null}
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
        visible={askingLast}
        onClose={() => setAskingLast(false)}
        title={t('dispatch.duty.lastOrdersTitle')}
        description={t('dispatch.duty.lastOrdersText', { count: data.openOrders })}
        confirmLabel={t('dispatch.duty.lastOrdersConfirm')}
        loading={lastOrders.isPending}
        onConfirm={() => lastOrders.mutate(true, { onSuccess: () => setAskingLast(false) })}
      />
      <ConfirmSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title={t('dispatch.duty.endTitle')}
        description={
          data.vanOrders.length > 0
            ? t('dispatch.duty.endVanText', { count: data.vanOrders.length, orders: vanNumbers })
            : t('dispatch.duty.endText')
        }
        confirmLabel={
          data.vanOrders.length > 0
            ? t('dispatch.duty.endVanConfirm')
            : t('dispatch.duty.end')
        }
        loading={action.isPending}
        onConfirm={() => action.mutate('end', { onSuccess: () => setConfirming(false) })}
      />
    </View>
  );
}
