import { useState } from 'react';
import {
  Clock,
  Fuel,
  MoreHorizontal,
  PackageCheck,
  PackageX,
  Coffee,
  PauseCircle,
  PlayCircle,
  Route,
  TimerReset,
  Undo2,
  UtensilsCrossed,
  Warehouse,
  Wrench,
} from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useTasksSummary } from '@/modules/orders';
import {
  useCancelReturnToWorkshop,
  useDriverTrip,
  useExtendDriverTripPause,
  useHandoverAllPickups,
  usePauseDriverTrip,
  useResumeDriverTrip,
  useReturnToWorkshop,
} from '@/modules/orders/hooks/useDriverTrip';
import {
  TRIP_PAUSE_MINUTES,
  TRIP_PAUSE_REASONS,
  TRIP_RETURN_REASONS,
  type TripPauseReason,
  type TripReturnReason,
} from '@/modules/orders/utils/driver-trip';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
import { businessClock } from '@/modules/orders/utils/time-window';
import { appToast } from '@/lib/app-toast';
import { Button, ConfirmSheet, Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Haydovchi SAFARI paneli — web `DriverTripBar` bilan bir xil qoida:
 * safar o'zi boshlanadi (reja holatida panel yo'q), haydovchi TO'XTASH va
 * SEXGA QAYTISH ni aytadi, sexda mashinadagilarni bitta amal bilan topshiradi.
 */
export function DriverTripBar({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const { data } = useDriverTrip();
  const summary = useTasksSummary().data;
  const pause = usePauseDriverTrip();
  const resume = useResumeDriverTrip();
  const extend = useExtendDriverTripPause();
  const goBack = useReturnToWorkshop();
  const cancelBack = useCancelReturnToWorkshop();
  const handover = useHandoverAllPickups();
  const [pauseOpen, setPauseOpen] = useState(false);
  const [extendOpen, setExtendOpen] = useState(false);
  const [extendBy, setExtendBy] = useState<number>(15);
  const [returnOpen, setReturnOpen] = useState(false);
  // Har safar amali tasdiq bilan (web bilan bir xil).
  const [confirm, setConfirm] = useState<null | 'resume' | 'cancelReturn' | 'handover'>(null);
  const [reason, setReason] = useState<TripPauseReason>('fuel');
  const [returnReason, setReturnReason] = useState<TripReturnReason>('full');
  const [minutes, setMinutes] = useState<number>(15);

  const inVan = summary?.driverStages?.pickup?.in_van ?? 0;
  if (!data) return null;
  const pauseDialog = (
    <Sheet
        visible={pauseOpen}
        onClose={() => setPauseOpen(false)}
        title={t(data.trip ? 'tasks.driver.trip.pauseTitle' : 'tasks.driver.trip.planBreak')}
        subtitle={t('tasks.driver.trip.pauseHint')}
      >
        <View className="gap-4 pb-2">
          <View className="gap-2">
            <Text variant="bodyStrong">{t('tasks.driver.trip.pauseReason')}</Text>
            <ReasonTiles
              options={TRIP_PAUSE_REASONS}
              value={reason}
              onChange={setReason}
              icon={(r) => REASON_ICON[r]}
              label={(r) => t(`tasks.driver.trip.reason.${r}`)}
            />
          </View>
          <View className="gap-2">
            <Text variant="bodyStrong">{t('tasks.driver.trip.pauseMinutes')}</Text>
            <View className="flex-row gap-2">
              {TRIP_PAUSE_MINUTES.map((m) => (
                <View key={m} className="flex-1">
                  <Button
                    label={t('tasks.driver.trip.minutes', { count: m })}
                    variant={minutes === m ? 'primary' : 'outline'}
                    size="sm"
                    fullWidth
                    onPress={() => setMinutes(m)}
                  />
                </View>
              ))}
            </View>
          </View>
          <Button
            label={t(data.trip ? 'tasks.driver.trip.pauseSubmit' : 'tasks.driver.trip.planBreakStart')}
            icon={PauseCircle}
            fullWidth
            loading={pause.isPending}
            onPress={() =>
              pause.mutate({ reason, minutes }, { onSuccess: () => setPauseOpen(false) })
            }
          />
        </View>
      </Sheet>
  );
  if (!data.trip) {
    // Reja: panel baribir ko'rinadi (web bilan bir xil).
    return (
      <>
      <View
        className={
          embedded
            ? 'flex-row items-center gap-3'
            : 'flex-row items-center gap-3 rounded-2xl border border-border bg-card p-3'
        }
      >
        <View className="size-9 items-center justify-center rounded-lg bg-muted">
          <Route size={18} color={colors.mutedForeground} />
        </View>
        <View className="flex-1">
          <Text variant="bodyStrong">{t('tasks.driver.trip.notStarted')}</Text>
          <Text variant="caption" tone="muted">
            {t('tasks.driver.trip.notStartedHint')}
          </Text>
        </View>
        <Button
          label={t('tasks.driver.trip.planBreak')}
          icon={Coffee}
          variant="outline"
          size="sm"
          onPress={() => setPauseOpen(true)}
        />
      </View>
      {pauseDialog}
      </>
    );
  }
  const trip = data.trip;
  const p = trip.pause;
  const left = p
    ? Math.round(p.plannedMinutes - (Date.now() - new Date(p.startedAt).getTime()) / 60_000)
    : 0;
  const Icon = p ? PauseCircle : data.mode === 'returning' ? Warehouse : Route;

  const runHandover = (after?: () => void) =>
    handover.mutate(undefined, {
      onSuccess: (res) => {
        after?.();
        const r = res as { done: number[]; failed: { orderNumber: number; reason: string }[] };
        if (r.done.length) appToast.success('tasks.driver.trip.handoverDone', { count: r.done.length });
        for (const f of r.failed) {
          appToast.error(t('tasks.driver.trip.handoverFailed', { number: f.orderNumber, reason: f.reason }));
        }
      },
    });

  return (
    <>
      <View className={embedded ? 'gap-3' : 'gap-3 rounded-2xl border border-border bg-card p-3'}>
        <View className="flex-row items-center gap-3">
          <View
            className={
              p
                ? 'size-9 items-center justify-center rounded-lg bg-warning/10'
                : 'size-9 items-center justify-center rounded-lg bg-primary/10'
            }
          >
            <Icon size={18} color={p ? colors.warning : colors.primary} />
          </View>
          <View className="flex-1">
            <Text variant="bodyStrong">
              {p
                ? t('tasks.driver.trip.paused', { reason: t(`tasks.driver.trip.reason.${p.reason}`) })
                : data.mode === 'returning'
                  ? trip.returnReason
                    ? t('tasks.driver.trip.returningWith', {
                        reason: t(`tasks.driver.trip.returnReasons.${trip.returnReason}`),
                      })
                    : t('tasks.driver.trip.returning')
                  : t('tasks.driver.trip.onTrip', { time: businessClock(new Date(trip.startedAt)) })}
            </Text>
            {p ? (
              <Text variant="caption" tone={left < 0 ? 'warning' : 'muted'}>
                {left >= 0
                  ? t('tasks.driver.trip.pausedLeft', { time: formatRemaining(Math.max(1, left), t) })
                  : t('tasks.driver.trip.pausedOver', { time: formatRemaining(-left, t) })}
              </Text>
            ) : data.mode === 'returning' ? (
              <Text variant="caption" tone="muted">
                {t('tasks.driver.trip.returningHint')}
              </Text>
            ) : null}
          </View>
        </View>
        {/* Sexga qaytishda tugma matni uzun («Mashinadagilarni topshirish
            (2)») — 390pt da yonma-yon kesilardi, shuning uchun ustma-ust. */}
        <View className={data.mode === 'returning' && !p ? 'gap-2' : 'flex-row gap-2'}>
          {p ? (
            <>
              <View className="flex-1">
                <Button
                  label={t('tasks.driver.trip.resume')}
                  icon={PlayCircle}
                  size="sm"
                  fullWidth
                  loading={resume.isPending}
                  onPress={() => setConfirm('resume')}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={t('tasks.driver.trip.extend')}
                  icon={TimerReset}
                  variant="outline"
                  size="sm"
                  fullWidth
                  onPress={() => setExtendOpen(true)}
                />
              </View>
            </>
          ) : data.mode === 'returning' ? (
            <>
              {inVan > 0 ? (
                <View>
                  <Button
                    label={t('tasks.driver.trip.handoverAll', { count: inVan })}
                    icon={PackageCheck}
                    size="sm"
                    fullWidth
                    loading={handover.isPending}
                    onPress={() => setConfirm('handover')}
                  />
                </View>
              ) : null}
              <View>
                <Button
                  label={t('tasks.driver.trip.pause')}
                  icon={PauseCircle}
                  variant="outline"
                  size="sm"
                  fullWidth
                  onPress={() => setPauseOpen(true)}
                />
              </View>
              <View>
                <Button
                  label={t('tasks.driver.trip.cancelReturn')}
                  icon={Undo2}
                  variant="outline"
                  size="sm"
                  fullWidth
                  loading={cancelBack.isPending}
                  onPress={() => setConfirm('cancelReturn')}
                />
              </View>
            </>
          ) : (
            <>
              <View className="flex-1">
                <Button
                  label={t('tasks.driver.trip.pause')}
                  icon={PauseCircle}
                  variant="outline"
                  size="sm"
                  fullWidth
                  onPress={() => setPauseOpen(true)}
                />
              </View>
              <View className="flex-1">
                <Button
                  label={t('tasks.driver.trip.returnBtn')}
                  icon={Warehouse}
                  variant="outline"
                  size="sm"
                  fullWidth
                  onPress={() => setReturnOpen(true)}
                />
              </View>
            </>
          )}
        </View>
      </View>

      {pauseDialog}

      {/* Uzaytirish — web oynasi bilan bir xil: qancha qolgani, qancha
          qo'shiladi va yangi taxminiy yo'lga chiqish vaqti. */}
      <Sheet
        visible={extendOpen}
        onClose={() => setExtendOpen(false)}
        title={t('tasks.driver.trip.extendTitle')}
        subtitle={t('tasks.driver.trip.extendHint')}
      >
        <View className="gap-4 pb-2">
          {p ? (
            <View className="flex-row items-center gap-3 rounded-xl bg-muted p-3">
              <View className="size-9 items-center justify-center rounded-lg bg-warning/10">
                <PauseCircle size={18} color={colors.warning} />
              </View>
              <View className="flex-1">
                <Text variant="bodyStrong">{t(`tasks.driver.trip.reason.${p.reason}`)}</Text>
                <Text variant="caption" tone={left < 0 ? 'warning' : 'muted'}>
                  {left >= 0
                    ? t('tasks.driver.trip.pausedLeft', { time: formatRemaining(Math.max(1, left), t) })
                    : t('tasks.driver.trip.pausedOver', { time: formatRemaining(-left, t) })}
                </Text>
              </View>
            </View>
          ) : null}
          <View className="gap-2">
            <Text variant="bodyStrong">{t('tasks.driver.trip.extendBy')}</Text>
            <View className="flex-row gap-2">
              {TRIP_PAUSE_MINUTES.map((m) => (
                <View key={m} className="flex-1">
                  <Button
                    label={`+${t('tasks.driver.trip.minutes', { count: m })}`}
                    variant={extendBy === m ? 'primary' : 'outline'}
                    size="sm"
                    fullWidth
                    onPress={() => setExtendBy(m)}
                  />
                </View>
              ))}
            </View>
            {p ? (
              <Text variant="caption" tone="muted">
                {t('tasks.driver.trip.extendUntil', {
                  time: businessClock(
                    new Date(
                      Math.max(
                        Date.now(),
                        new Date(p.startedAt).getTime() + (p.plannedMinutes + extendBy) * 60_000,
                      ),
                    ),
                  ),
                })}
              </Text>
            ) : null}
          </View>
          <Button
            label={t('tasks.driver.trip.extendSubmit', { count: extendBy })}
            icon={TimerReset}
            fullWidth
            loading={extend.isPending}
            onPress={() =>
              extend.mutate(extendBy, {
                onSuccess: () => {
                  setExtendOpen(false);
                  appToast.success('tasks.driver.trip.extended', { count: extendBy });
                },
              })
            }
          />
        </View>
      </Sheet>

      <Sheet
        visible={returnOpen}
        onClose={() => setReturnOpen(false)}
        title={t('tasks.driver.trip.returnTitle')}
        subtitle={t('tasks.driver.trip.returnText')}
      >
        <View className="gap-4 pb-2">
          <View className="gap-2">
            <Text variant="bodyStrong">{t('tasks.driver.trip.returnReason')}</Text>
            <ReasonTiles
              options={TRIP_RETURN_REASONS}
              value={returnReason}
              onChange={setReturnReason}
              icon={(r) => RETURN_ICON[r]}
              label={(r) => t(`tasks.driver.trip.returnReasons.${r}`)}
            />
          </View>
          <Button
            label={t('tasks.driver.trip.returnBtn')}
            icon={Warehouse}
            fullWidth
            loading={goBack.isPending}
            onPress={() => goBack.mutate(returnReason, { onSuccess: () => setReturnOpen(false) })}
          />
        </View>
      </Sheet>

      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        title={
          confirm === 'handover'
            ? t('tasks.driver.trip.handoverTitle', { count: inVan })
            : confirm === 'cancelReturn'
              ? t('tasks.driver.trip.cancelReturnTitle')
              : t('tasks.driver.trip.resumeTitle')
        }
        description={
          confirm === 'handover'
            ? t('tasks.driver.trip.handoverText')
            : confirm === 'cancelReturn'
              ? t('tasks.driver.trip.cancelReturnText')
              : t('tasks.driver.trip.resumeText')
        }
        confirmLabel={
          confirm === 'handover'
            ? t('tasks.driver.trip.handoverAll', { count: inVan })
            : confirm === 'cancelReturn'
              ? t('tasks.driver.trip.cancelReturnConfirm')
              : t('tasks.driver.trip.resume')
        }
        loading={handover.isPending || cancelBack.isPending || resume.isPending}
        onConfirm={() => {
          const done = () => setConfirm(null);
          if (confirm === 'handover') runHandover(done);
          else if (confirm === 'cancelReturn') cancelBack.mutate(undefined, { onSuccess: done });
          else resume.mutate(undefined, { onSuccess: done });
        }}
      />
    </>
  );
}

/** Sabab — ikonka bilan (web `DriverTripBar` bilan bir xil). */
const REASON_ICON: Record<TripPauseReason, typeof Fuel> = {
  fuel: Fuel,
  lunch: UtensilsCrossed,
  repair: Wrench,
  other: MoreHorizontal,
};

/** Sexga qaytish sababi — ikonka bilan (web bilan bir xil). */
const RETURN_ICON: Record<TripReturnReason, typeof Fuel> = {
  full: PackageX,
  day_end: Clock,
  other: MoreHorizontal,
};

/** Sabab tanlovi — ikonkali kataklar (to'xtash va sexga qaytish varaqlari). */
export function ReasonTiles<R extends string>({
  options,
  value,
  onChange,
  icon,
  label,
}: {
  options: readonly R[];
  value: R;
  onChange: (r: R) => void;
  icon: (r: R) => typeof Fuel;
  label: (r: R) => string;
}) {
  const colors = useThemeColors();
  // 4 tadan ko'p sabab bitta qatorga sig'maydi (390pt) — uch ustunli to'r.
  const wrap = options.length > 4;
  return (
    <View className={wrap ? 'flex-row flex-wrap gap-2' : 'flex-row gap-2'}>
      {options.map((r) => {
        const RIcon = icon(r);
        const active = value === r;
        return (
          <Pressable
            key={r}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(r)}
            style={wrap ? { width: '31.5%' } : undefined}
            className={
              active
                ? `${wrap ? '' : 'flex-1 '}items-center gap-2 rounded-xl border-2 border-primary bg-primary/5 px-1 py-3`
                : `${wrap ? '' : 'flex-1 '}items-center gap-2 rounded-xl border border-border px-1 py-3`
            }
          >
            <View
              className={
                active
                  ? 'size-9 items-center justify-center rounded-full bg-primary'
                  : 'size-9 items-center justify-center rounded-full bg-muted'
              }
            >
              <RIcon size={16} color={active ? colors.primaryForeground : colors.mutedForeground} />
            </View>
            <Text
              variant="caption"
              tone={active ? undefined : 'muted'}
              className="text-center font-medium"
              numberOfLines={2}
            >
              {label(r)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
