import { ArrowLeftRight, Car, ChevronRight, KeyRound, LogOut, MoonStar } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import {
  minutesLeft,
  tashkentHm,
  useCancelVehicleRequest,
  useMyVehicle,
  useReleaseMyVehicle,
} from '@/modules/driver-tracking';
import { Button, Callout, Card, ConfirmSheet, Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { IncomingRequestCard } from './IncomingRequestCard';
import { getDriverLocation } from './driver-location';
import { PlateNumber } from './PlateNumber';
import { VehiclePickSheet } from './VehiclePickSheet';

/**
 * «Bugungi ishim» — vazifalar ekrani tepasida (web `MyVehicleStrip` bilan
 * bir xil): mashina va safar BITTA kartada. Mashina qatori ixcham, bosilsa
 * varaq ochiladi («Boshqa mashinaga o'tish», «Topshirish»); safar
 * (`children` — `DriverTripBar embedded`) ostida; so'rovlar eng pastda va
 * doim ochiq (javob kutadi). Korxonada mashina bo'lmasa faqat safar qoladi.
 */
export function MyVehicleStrip({
  children,
  header,
}: {
  children?: ReactNode;
  /** Eng tepadagi qator — haydovchining ish kuni (`DriverDutyRow`). */
  header?: ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useMyVehicle(true);
  const release = useReleaseMyVehicle();
  const cancel = useCancelVehicleRequest();
  const [picking, setPicking] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [locating, setLocating] = useState(false);
  // Topshirish joyi izda qolsin — trackersiz mashinada telefon joyi olinadi.
  const releaseHere = async () => {
    setLocating(true);
    try {
      release.mutate(await getDriverLocation(8_000), { onSuccess: () => setConfirming(false) });
    } finally {
      setLocating(false);
    }
  };
  const hasVehicles = Boolean(data && data.vehicles.length > 0);
  const current = data?.current ?? null;
  const outgoing = data?.outgoing ?? null;
  const incoming = data?.incoming ?? [];
  // Ko'rsatadigan hech narsa yo'q — bo'sh chegarali karta chizilmasin.
  if (!header && !hasVehicles && !children && !outgoing && incoming.length === 0) return null;

  return (
    <>
      <Card padded={false} elevated={false} className="overflow-hidden">
        {header}
        {hasVehicles ? (
          current ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('vehicles.mine.open')}
              onPress={() => setSheetOpen(true)}
              className="flex-row items-center gap-3 px-3 py-3 active:bg-muted"
            >
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                <Car size={17} color={colors.primary} />
              </View>
              <View className="min-w-0 flex-1 gap-1">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {current.name}
                  </Text>
                  <PlateNumber value={current.plateNumber} />
                </View>
                <View className="flex-row flex-wrap items-center gap-x-2">
                  <Text variant="caption" tone="muted">
                    {t('vehicles.driverSince', { time: tashkentHm(current.since) })}
                  </Text>
                  {current.keepsOvernight ? (
                    <View className="flex-row items-center gap-1">
                      <MoonStar size={12} color={colors.primary} />
                      <Text variant="caption" tone="primary">
                        {t('vehicles.mine.overnight')}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>
              <ChevronRight size={18} color={colors.mutedForeground} />
            </Pressable>
          ) : (
            <View className="flex-row items-center gap-3 px-3 py-3">
              <View className="h-9 w-9 items-center justify-center rounded-lg bg-muted">
                <Car size={17} color={colors.mutedForeground} />
              </View>
              <Text variant="body" tone="muted" className="flex-1">
                {t('vehicles.mine.none')}
              </Text>
              <Button
                size="sm"
                variant="outline"
                onPress={() => setPicking(true)}
                label={t('vehicles.mine.pick')}
              />
            </View>
          )
        ) : null}
        {children ? (
          <View className={hasVehicles ? 'border-t border-border px-3 py-3' : 'px-3 py-3'}>
            {children}
          </View>
        ) : null}
        {outgoing ? (
          <View className="flex-row items-center gap-3 border-t border-border bg-warning/10 px-3 py-3">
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
        {incoming.length ? (
          <View className="gap-3 border-t border-border px-3 py-3">
            {incoming.map((r) => (
              <IncomingRequestCard key={r.id} request={r} />
            ))}
          </View>
        ) : null}
      </Card>

      {current ? (
        <Sheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title={current.name}
          subtitle={t('vehicles.driverSince', { time: tashkentHm(current.since) })}
        >
          <View className="gap-3 pb-2">
            <PlateNumber value={current.plateNumber} />
            {current.keepsOvernight ? (
              <Callout tone="info" icon={MoonStar} title={t('vehicles.mine.overnightHint')} />
            ) : null}
            <Button
              label={t('vehicles.mine.switch')}
              icon={ArrowLeftRight}
              variant="outline"
              fullWidth
              onPress={() => {
                setSheetOpen(false);
                setPicking(true);
              }}
            />
            <Button
              label={t('vehicles.mine.releaseFull')}
              icon={LogOut}
              variant="outline"
              fullWidth
              onPress={() => {
                // Ikki modal ustma-ust ochilmasin (iOS) — avval varaq yopiladi.
                setSheetOpen(false);
                setConfirming(true);
              }}
            />
            <Text variant="caption" tone="muted">
              {t('vehicles.mine.releaseHint')}
            </Text>
          </View>
        </Sheet>
      ) : null}
      {current ? (
        <ConfirmSheet
          visible={confirming}
          onClose={() => setConfirming(false)}
          title={t('vehicles.mine.releaseTitle', { name: current.name })}
          description={t('vehicles.mine.releaseText')}
          confirmLabel={t('vehicles.mine.release')}
          loading={release.isPending || locating}
          onConfirm={() => void releaseHere()}
        />
      ) : null}
      {data ? (
        <VehiclePickSheet
          visible={picking}
          onClose={() => setPicking(false)}
          state={data}
          dismissLabel={t('common.actions.cancel')}
        />
      ) : null}
    </>
  );
}
