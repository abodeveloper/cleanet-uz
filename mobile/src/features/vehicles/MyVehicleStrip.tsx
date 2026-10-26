import { Car, KeyRound, MoonStar } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  minutesLeft,
  tashkentHm,
  useCancelVehicleRequest,
  useMyVehicle,
  useReleaseMyVehicle,
} from '@/modules/driver-tracking';
import { Button, Card, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { IncomingRequestCard } from './IncomingRequestCard';
import { getDriverLocation } from './driver-location';
import { PlateNumber } from './PlateNumber';
import { VehiclePickSheet } from './VehiclePickSheet';

/**
 * «Mashinam» — vazifalar ekrani tepasida (web `MyVehicleStrip` bilan bir xil):
 * bugungi mashina, qachondan beri, «Almashtirish» / «Topshirish»; yuborgan
 * so'rovim (bekor qilish) va menga kelgan so'rovlar («Berdim» / «Rad etish»).
 * Korxonada mashina bo'lmasa chizilmaydi.
 */
export function MyVehicleStrip() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useMyVehicle(true);
  const release = useReleaseMyVehicle();
  const cancel = useCancelVehicleRequest();
  const [picking, setPicking] = useState(false);
  const [locating, setLocating] = useState(false);
  // Topshirish joyi izda qolsin — trackersiz mashinada telefon joyi olinadi.
  const releaseHere = async () => {
    setLocating(true);
    try {
      release.mutate(await getDriverLocation(8_000));
    } finally {
      setLocating(false);
    }
  };
  if (!data || data.vehicles.length === 0) return null;
  const current = data.current;
  const outgoing = data.outgoing ?? null;
  const incoming = data.incoming ?? [];

  return (
    <>
      <Card padded={false} elevated={false} className="gap-3 px-3 py-3">
        <View className="flex-row items-center gap-3">
          <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
            <Car size={17} color={colors.primary} />
          </View>
          <View className="min-w-0 flex-1">
            {current ? (
              <>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {t('vehicles.mine.current', { name: current.name })}
                </Text>
                <PlateNumber value={current.plateNumber} />
                <Text variant="caption" tone="muted">
                  {t('vehicles.driverSince', { time: tashkentHm(current.since) })}
                </Text>
                {current.keepsOvernight ? (
                  <View className="mt-1 flex-row items-center gap-1 self-start rounded-md bg-primary/10 px-1.5 py-0.5">
                    <MoonStar size={12} color={colors.primary} />
                    <Text variant="caption" tone="primary">
                      {t('vehicles.mine.overnight')}
                    </Text>
                  </View>
                ) : null}
              </>
            ) : (
              <Text variant="body" tone="muted">
                {t('vehicles.mine.none')}
              </Text>
            )}
          </View>
        </View>
        <View className="flex-row gap-2">
          <Button
            size="sm"
            variant="outline"
            className="flex-1"
            onPress={() => setPicking(true)}
            label={current ? t('vehicles.changeDriver') : t('vehicles.mine.pick')}
          />
          {current ? (
            <Button
              size="sm"
              variant="outline"
              className="flex-1"
              onPress={() => void releaseHere()}
              loading={release.isPending || locating}
              label={t('vehicles.mine.release')}
            />
          ) : null}
        </View>
        {outgoing ? (
          <View className="flex-row items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 px-3 py-3">
            <KeyRound size={17} color={colors.warning} />
            <View className="min-w-0 flex-1">
              <Text variant="bodyStrong" numberOfLines={1}>
                {t('vehicles.handover.outgoing', { vehicle: outgoing.vehicleName })}
              </Text>
              <Text variant="caption" tone="muted">
                {t('vehicles.handover.waiting', { minutes: minutesLeft(outgoing.expiresAt, Date.now()) })}
              </Text>
            </View>
            <Button
              size="sm"
              variant="ghost"
              loading={cancel.isPending}
              onPress={() => cancel.mutate(outgoing.id)}
              label={t('vehicles.handover.cancel')}
            />
          </View>
        ) : null}
        {incoming.map((r) => (
          <IncomingRequestCard key={r.id} request={r} />
        ))}
      </Card>
      <VehiclePickSheet
        visible={picking}
        onClose={() => setPicking(false)}
        state={data}
        dismissLabel={t('common.actions.cancel')}
      />
    </>
  );
}
