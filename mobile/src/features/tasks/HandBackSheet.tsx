import { useState } from 'react';
import { View } from 'react-native';
import { CalendarClock, Clock, MapPinned, MoreHorizontal, PackageX, Undo2 } from 'lucide-react';
import {
  DRIVER_RETURN_REASONS,
  useReturnRequest,
  type DispatchLeg,
  type DriverReturnReason,
} from '@/modules/dispatch';
import { useReleaseClaim, useReleaseDeliveryClaim } from '@/modules/orders';
import { Button, Sheet, Text, TextField } from '~/components/ui';
import { useTranslation } from '~/i18n';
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
 * tizim bergan / o'zi olgani navbatga qaytadi, dispetcher biriktirganida
 * esa dispetcherga SO'ROV ketadi. «Boshqa» — izoh majburiy.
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
  const releasePickup = useReleaseClaim();
  const releaseDelivery = useReleaseDeliveryClaim();
  const request = useReturnRequest();
  const release = leg === 'delivery' ? releaseDelivery : releasePickup;
  const noteMissing = reason === 'other' && !note.trim();
  const done = () => {
    setNote('');
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(pinned ? 'dispatch.return.pinnedTitle' : 'dispatch.return.title')}
      subtitle={t(pinned ? 'dispatch.return.pinnedHint' : 'dispatch.return.hint')}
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
        <TextField
          label={t('dispatch.return.note')}
          placeholder={t('dispatch.return.notePlaceholder')}
          value={note}
          onChangeText={setNote}
          maxLength={300}
          multiline
          hint={noteMissing ? t('dispatch.return.noteRequired') : undefined}
        />
        <Button
          label={t(pinned ? 'dispatch.return.submitRequest' : 'dispatch.return.submit')}
          icon={Undo2}
          variant={pinned ? 'primary' : 'destructive'}
          fullWidth
          disabled={noteMissing}
          loading={release.isPending || request.isPending}
          onPress={() => {
            const payload = { orderId, reason, note: note.trim() || undefined };
            if (pinned) request.mutate({ ...payload, leg }, { onSuccess: done });
            else release.mutate(payload, { onSuccess: done });
          }}
        />
      </View>
    </Sheet>
  );
}
