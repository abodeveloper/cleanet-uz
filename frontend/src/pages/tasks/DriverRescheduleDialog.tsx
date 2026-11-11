import { useEffect, useState } from 'react';
import { ConfirmDialog, InfoCallout } from '@/components/common';
import { TimeWindowField } from '@/components/orders/TimeWindowField';
import { useTranslation } from '@/i18n';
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
import type { DispatchLeg } from '@/modules/dispatch';

/**
 * Haydovchi mijoz bilan YANGI vaqt kelishadi. Biriktirish saqlanadi —
 * ertaga surilsa bugungi reysdan o‘zi chiqadi.
 */
export function DriverRescheduleDialog({
  open,
  onOpenChange,
  orderId,
  leg,
  current,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orderId: string;
  leg: DispatchLeg;
  current?: TimeWindowWire | null;
}) {
  const { t } = useTranslation();
  const reschedule = useDriverReschedule();
  const [draft, setDraft] = useState<TimeWindowDraft | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(timeWindowDraftOf(current ?? { at: null, end: null, kind: null }) ?? defaultTimeWindowDraft());
  }, [open, current]);

  const err = draft ? timeWindowDraftError(draft) : 'timeWindow.errors.time';
  const wire = draft && !err ? draftAsWire(draft) : null;
  const day = wire?.at ? routeDayOf(wire.at) : 'unscheduled';
  const leavesToday = day === 'tomorrow' || day === 'later';

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('dispatch.reschedule.title')}
      description={t('dispatch.reschedule.hint')}
      confirmLabel={t('dispatch.reschedule.submit')}
      isLoading={reschedule.isPending}
      confirmDisabled={!wire}
      onConfirm={() => {
        if (!wire?.at) return;
        reschedule.mutate(
          {
            orderId,
            leg,
            scheduledAt: wire.at,
            windowEnd: wire.end,
            windowKind: wire.kind,
          },
          { onSuccess: () => onOpenChange(false) },
        );
      }}
    >
      <TimeWindowField
        value={draft}
        onChange={setDraft}
        label={t(leg === 'pickup' ? 'dispatch.reschedule.pickupLabel' : 'dispatch.reschedule.deliveryLabel')}
        optional={false}
      />
      {leavesToday ? (
        <InfoCallout tone="info" title={t('dispatch.reschedule.leavesTodayTitle')}>
          {t('dispatch.reschedule.leavesTodayHint')}
        </InfoCallout>
      ) : null}
    </ConfirmDialog>
  );
}
