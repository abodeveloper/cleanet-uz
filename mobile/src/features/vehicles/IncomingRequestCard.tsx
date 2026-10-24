import { KeyRound } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  requestReasonText,
  useDecideVehicleRequest,
  type VehicleHandoverRequest,
} from '@/modules/driver-tracking';
import { Button, ConfirmSheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Kelgan mashina so'rovi (web `IncomingRequest` bilan bir xil): kim, qaysi
 * mashina, nega o'zi ololmadi, izohi; «Rad etish» va «Berdim» (rahbarda —
 * «Tasdiqlash»). Tasdiq varag'i bilan — mashina darrov o'tadi; yo'lda
 * buyurtma bo'lsa ogohlantirish va alohida rozilik.
 */
export function IncomingRequestCard({
  request: r,
  asManager = false,
}: {
  request: VehicleHandoverRequest;
  asManager?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const decide = useDecideVehicleRequest();
  const [confirming, setConfirming] = useState(false);
  const reason = requestReasonText(t, r);
  const road = r.holderRoadOrders;
  const giveLabel = asManager ? t('vehicles.handover.approve') : t('vehicles.handover.give');

  return (
    <View className="gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-3 py-3">
      <View className="flex-row items-start gap-3">
        <KeyRound size={17} color={colors.primary} />
        <View className="min-w-0 flex-1 gap-0.5">
          <Text variant="bodyStrong">
            {t('vehicles.handover.incomingTitle', { name: r.requester.name, vehicle: r.vehicleName })}
          </Text>
          {reason || r.note ? (
            <Text variant="caption" tone="muted">
              {[reason, r.note].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row gap-2">
        <Button
          size="sm"
          variant="outline"
          className="flex-1"
          disabled={decide.isPending}
          onPress={() => decide.mutate({ id: r.id, approve: false })}
          label={t('vehicles.handover.reject')}
        />
        <Button size="sm" className="flex-1" disabled={decide.isPending} onPress={() => setConfirming(true)} label={giveLabel} />
      </View>
      <ConfirmSheet
        visible={confirming}
        onClose={() => setConfirming(false)}
        title={t('vehicles.handover.giveTitle')}
        description={[
          t('vehicles.handover.giveText', { vehicle: r.vehicleName, name: r.requester.name }),
          road > 0
            ? t(asManager ? 'vehicles.handover.roadWarnManager' : 'vehicles.handover.roadWarn', { count: road })
            : null,
        ]
          .filter(Boolean)
          .join(' ')}
        confirmLabel={road > 0 ? t('vehicles.handover.confirmRoad') : giveLabel}
        destructive={road > 0}
        loading={decide.isPending}
        onConfirm={() =>
          decide.mutate(
            { id: r.id, approve: true, confirmRoadOrders: road > 0 },
            {
              onSuccess: () => {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                setConfirming(false);
              },
            },
          )
        }
      />
    </View>
  );
}
