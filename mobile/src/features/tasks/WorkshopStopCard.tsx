import { PackageCheck, PackageX, Warehouse } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { useHandoverAllPickups } from '@/modules/orders/hooks/useDriverTrip';
import type { DriverTask } from '@/modules/orders';
import { type RouteStopEstimate } from '@/modules/orders/utils/driver-route-plan';
import { workshopStopLine } from '@/modules/orders/utils/workshop-stop';
import { Button, ConfirmSheet, Text } from '~/components/ui';
import { appToast } from '@/lib/app-toast';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * Sex to'xtashi — sarlavha (web bilan bir xil). Buyurtmalar pastda oddiy
 * kartalar; bu yerda «Mashina to'ldi» / topshirish.
 */
export function WorkshopStopCard({
  index,
  hideStopNumber = false,
  tasks,
  handover = 0,
  canHandOver = false,
  canMarkFull = false,
  canSkip = false,
  estimate,
}: {
  index: number;
  hideStopNumber?: boolean;
  tasks: DriverTask[];
  handover?: number;
  canHandOver?: boolean;
  canMarkFull?: boolean;
  canSkip?: boolean;
  estimate?: RouteStopEstimate & { from?: string | null };
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const line = workshopStopLine(t, estimate, hideStopNumber ? 0 : index);
  const run = useHandoverAllPickups();
  const setFull = useSetDriverVanFull();
  const [fullOpen, setFullOpen] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);
  const [handoverOpen, setHandoverOpen] = useState(false);

  const title =
    handover > 0 && tasks.length > 0
      ? t('tasks.driver.workshopStop.bothTitle', { give: handover, take: tasks.length })
      : handover > 0
        ? t('tasks.driver.workshopStop.handoverTitle', { count: handover })
        : t('tasks.driver.workshopStop.title', { count: tasks.length });

  const showActions =
    (canHandOver && handover > 0) ||
    (canMarkFull && tasks.length > 0) ||
    (canSkip && tasks.length > 0);

  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-3">
      <View className="flex-row items-start gap-3">
        <View className="size-8 items-center justify-center rounded-full bg-primary/10">
          {hideStopNumber ? (
            <Warehouse size={16} color={colors.primary} />
          ) : (
            <Text className="font-semibold text-primary">{index + 1}</Text>
          )}
        </View>
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row items-center gap-2">
            <Warehouse size={16} color={colors.primary} />
            <Text variant="bodyStrong" className="flex-1">
              {title}
            </Text>
          </View>
          <Text variant="caption" tone="muted">
            {t(
              tasks.length > 0
                ? 'tasks.driver.workshopStop.loadLead'
                : 'tasks.driver.workshopStop.handoverWhy',
            )}
          </Text>
          {line ? (
            <Text variant="caption" tone="muted">
              {line}
            </Text>
          ) : null}
        </View>
      </View>

      {showActions ? (
        <View className="gap-2">
          {canHandOver && handover > 0 ? (
            <Button
              label={t('tasks.driver.trip.handoverAll', { count: handover })}
              icon={PackageCheck}
              fullWidth
              loading={run.isPending}
              onPress={() => setHandoverOpen(true)}
            />
          ) : null}
          {canMarkFull && tasks.length > 0 ? (
            <Button
              label={t('tasks.driver.nowScreen.vanFullBtn')}
              icon={PackageX}
              variant="outline"
              fullWidth
              onPress={() => setFullOpen(true)}
            />
          ) : null}
          {canSkip && tasks.length > 0 ? (
            <Button
              label={t('tasks.driver.nowScreen.skipLoad')}
              variant="outline"
              fullWidth
              onPress={() => setSkipOpen(true)}
            />
          ) : null}
        </View>
      ) : null}

      <ConfirmSheet
        visible={fullOpen}
        onClose={() => setFullOpen(false)}
        title={t('tasks.driver.nowScreen.vanFullTitle')}
        description={t('tasks.driver.nowScreen.vanFullText', { count: tasks.length })}
        confirmLabel={t('tasks.driver.nowScreen.vanFullBtn')}
        loading={setFull.isPending}
        onConfirm={() => setFull.mutate({ full: true }, { onSuccess: () => setFullOpen(false) })}
      />
      <ConfirmSheet
        visible={skipOpen}
        onClose={() => setSkipOpen(false)}
        title={t('tasks.driver.nowScreen.skipLoadTitle')}
        description={t('tasks.driver.nowScreen.skipLoadText', { count: tasks.length })}
        confirmLabel={t('tasks.driver.nowScreen.skipLoad')}
        loading={setFull.isPending}
        onConfirm={() =>
          setFull.mutate({ full: false, skip: true }, { onSuccess: () => setSkipOpen(false) })
        }
      />
      <ConfirmSheet
        visible={handoverOpen}
        onClose={() => setHandoverOpen(false)}
        title={t('tasks.driver.trip.handoverTitle', { count: handover })}
        description={t('tasks.driver.trip.handoverText')}
        confirmLabel={t('tasks.driver.trip.handoverAll', { count: handover })}
        loading={run.isPending}
        onConfirm={() =>
          run.mutate(undefined, {
            onSuccess: (res) => {
              setHandoverOpen(false);
              const r = res as {
                done: number[];
                failed: { orderNumber: number; reason: string }[];
              };
              if (r.done.length) {
                appToast.success('tasks.driver.trip.handoverDone', { count: r.done.length });
              }
              for (const f of r.failed) {
                appToast.error(
                  t('tasks.driver.trip.handoverFailed', {
                    number: f.orderNumber,
                    reason: f.reason,
                  }),
                );
              }
            },
          })
        }
      />
    </View>
  );
}
