import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CalendarClock } from 'lucide-react-native';
import type { DispatchLeg } from '@/modules/dispatch';
import { useDriverReschedule } from '@/modules/orders';
import {
  defaultTimeWindowDraft,
  draftAsWire,
  timeWindowDraftError,
  timeWindowDraftOf,
  type TimeWindowDraft,
  type TimeWindowWire,
} from '@/modules/orders/utils/time-window';
import { routeDayOf } from '@/modules/orders/utils/route-day';
import { Button, Callout, Sheet } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { TimeWindowField } from '~/features/orders/TimeWindowField';

/**
 * Haydovchi mijoz bilan YANGI vaqt kelishadi — web `DriverRescheduleDialog`
 * bilan bir xil: biriktirish saqlanadi, ertaga surilsa bugungi reysdan chiqadi.
 */
export function DriverRescheduleSheet({
  visible,
  onClose,
  orderId,
  leg,
  current,
}: {
  visible: boolean;
  onClose: () => void;
  orderId: string;
  leg: DispatchLeg;
  current?: TimeWindowWire | null;
}) {
  const { t } = useTranslation();
  const reschedule = useDriverReschedule();
  const [draft, setDraft] = useState<TimeWindowDraft | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDraft(
      timeWindowDraftOf(current ?? { at: null, end: null, kind: null }) ??
        defaultTimeWindowDraft(),
    );
  }, [visible, current]);

  const err = draft ? timeWindowDraftError(draft) : 'timeWindow.errors.time';
  const wire = draft && !err ? draftAsWire(draft) : null;
  const day = wire?.at ? routeDayOf(wire.at) : 'unscheduled';
  const leavesToday = day === 'tomorrow' || day === 'later';

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('dispatch.reschedule.title')}
      subtitle={t('dispatch.reschedule.hint')}
    >
      <View className="gap-4 pb-2">
        <TimeWindowField
          value={draft}
          onChange={setDraft}
          label={t(
            leg === 'pickup'
              ? 'dispatch.reschedule.pickupLabel'
              : 'dispatch.reschedule.deliveryLabel',
          )}
          optional={false}
        />
        {leavesToday ? (
          <Callout
            tone="info"
            title={t('dispatch.reschedule.leavesTodayTitle')}
            description={t('dispatch.reschedule.leavesTodayHint')}
          />
        ) : null}
        <Button
          label={t('dispatch.reschedule.submit')}
          icon={CalendarClock}
          variant="primary"
          fullWidth
          disabled={!wire}
          loading={reschedule.isPending}
          onPress={() => {
            if (!wire?.at) return;
            reschedule.mutate(
              {
                orderId,
                leg,
                scheduledAt: wire.at,
                windowEnd: wire.end,
                windowKind: wire.kind,
              },
              { onSuccess: onClose },
            );
          }}
        />
      </View>
    </Sheet>
  );
}
