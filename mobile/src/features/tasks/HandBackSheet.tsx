import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { CalendarClock, Clock, MapPinned, MoreHorizontal, PackageX, Undo2 } from 'lucide-react';
import {
  DRIVER_RETURN_REASONS,
  useReturnRequest,
  type DispatchLeg,
  type DriverReturnReason,
} from '@/modules/dispatch';
import { useDriverReschedule, useReleaseClaim, useReleaseDeliveryClaim } from '@/modules/orders';
import {
  defaultTimeWindowDraft,
  draftAsWire,
  timeWindowDraftError,
  type TimeWindowDraft,
} from '@/modules/orders/utils/time-window';
import { routeDayOf } from '@/modules/orders/utils/route-day';
import { Button, Callout, Sheet, Text, TextField } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { TimeWindowField } from '~/features/orders/TimeWindowField';
import { ReasonTiles } from './DriverTripBar';

const REASON_ICON: Record<DriverReturnReason, typeof Clock> = {
  van_full: PackageX,
  no_time: Clock,
  far: MapPinned,
  customer_time: CalendarClock,
  other: MoreHorizontal,
};

/**
 * Buyurtmani QAYTARISH — web `DriverReturnDialog` bilan bir xil qoida:
 * «Mijoz boshqa vaqt» — yangi vaqt yoziladi, biriktirish saqlanadi;
 * boshqalar: tizim/o‘zi olgani navbatga, dispetcher biriktirganida so‘rov.
 */
export function HandBackSheet({
  visible,
  onClose,
  orderId,
  leg,
  pinned,
}: {
  visible: boolean;
  onClose: () => void;
  orderId: string;
  leg: DispatchLeg;
  pinned: boolean;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState<DriverReturnReason>('no_time');
  const [note, setNote] = useState('');
  const [draft, setDraft] = useState<TimeWindowDraft | null>(null);
  const releasePickup = useReleaseClaim();
  const releaseDelivery = useReleaseDeliveryClaim();
  const request = useReturnRequest();
  const reschedule = useDriverReschedule();
  const release = leg === 'delivery' ? releaseDelivery : releasePickup;
  const busy = release.isPending || request.isPending || reschedule.isPending;
  const noteMissing = reason === 'other' && !note.trim();
  const isTime = reason === 'customer_time';
  const timeErr = isTime && draft ? timeWindowDraftError(draft) : null;
  const wire = isTime && draft && !timeErr ? draftAsWire(draft) : null;
  const leavesToday =
    wire?.at != null &&
    (routeDayOf(wire.at) === 'tomorrow' || routeDayOf(wire.at) === 'later');
  const done = () => {
    setNote('');
    setDraft(null);
    setReason('no_time');
    onClose();
  };

  useEffect(() => {
    if (!visible) return;
    setReason('no_time');
    setNote('');
    setDraft(null);
  }, [visible]);

  useEffect(() => {
    if (isTime && !draft) setDraft(defaultTimeWindowDraft());
  }, [isTime, draft]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(
        isTime
          ? 'dispatch.reschedule.title'
          : pinned
            ? 'dispatch.return.pinnedTitle'
            : 'dispatch.return.title',
      )}
      subtitle={t(
        isTime
          ? 'dispatch.reschedule.hint'
          : pinned
            ? 'dispatch.return.pinnedHint'
            : 'dispatch.return.hint',
      )}
    >
      <View className="gap-4 pb-2">
        <View className="gap-2">
          <Text variant="bodyStrong">{t('dispatch.return.reason')}</Text>
          <ReasonTiles
            options={DRIVER_RETURN_REASONS}
            value={reason}
            onChange={setReason}
            icon={(r) => REASON_ICON[r]}
            label={(r) => t(`dispatch.returnReason.${r}`)}
          />
        </View>
        {isTime ? (
          <View className="gap-3">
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
          </View>
        ) : null}
        <TextField
          label={t('dispatch.return.note')}
          placeholder={t('dispatch.return.notePlaceholder')}
          value={note}
          onChangeText={setNote}
          maxLength={300}
          multiline
          hint={!isTime && noteMissing ? t('dispatch.return.noteRequired') : undefined}
        />
        <Button
          label={t(
            isTime
              ? 'dispatch.reschedule.submit'
              : pinned
                ? 'dispatch.return.submitRequest'
                : 'dispatch.return.submit',
          )}
          icon={isTime ? CalendarClock : Undo2}
          variant={isTime || pinned ? 'primary' : 'destructive'}
          fullWidth
          disabled={isTime ? !wire : noteMissing}
          loading={busy}
          onPress={() => {
            if (isTime) {
              if (!wire?.at) return;
              reschedule.mutate(
                {
                  orderId,
                  leg,
                  scheduledAt: wire.at,
                  windowEnd: wire.end,
                  windowKind: wire.kind,
                  note: note.trim() || undefined,
                },
                { onSuccess: done },
              );
              return;
            }
            const payload = { orderId, reason, note: note.trim() || undefined };
            if (pinned) request.mutate({ ...payload, leg }, { onSuccess: done });
            else release.mutate(payload, { onSuccess: done });
          }}
        />
      </View>
    </Sheet>
  );
}
