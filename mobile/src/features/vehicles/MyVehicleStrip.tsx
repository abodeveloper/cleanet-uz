import { Car } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  tashkentHm,
  useMyVehicle,
  useReleaseMyVehicle,
} from '@/modules/driver-tracking';
import { Button, Card, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { VehiclePickSheet } from './VehiclePickSheet';

/**
 * «Mashinam» — vazifalar ekrani tepasida (web `MyVehicleStrip` bilan bir xil):
 * bugungi mashina, qachondan beri, «Almashtirish» / «Topshirish».
 * Korxonada mashina bo'lmasa chizilmaydi.
 */
export function MyVehicleStrip() {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useMyVehicle(true);
  const release = useReleaseMyVehicle();
  const [picking, setPicking] = useState(false);
  if (!data || data.vehicles.length === 0) return null;
  const current = data.current;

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
                  {current.plateNumber ? ` · ${current.plateNumber}` : ''}
                </Text>
                <Text variant="caption" tone="muted">
                  {t('vehicles.driverSince', { time: tashkentHm(current.since) })}
                </Text>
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
              onPress={() => release.mutate()}
              loading={release.isPending}
              label={t('vehicles.mine.release')}
            />
          ) : null}
        </View>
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
