import { Clock, Warehouse } from 'lucide-react-native';
import { View } from 'react-native';
import type { DriverTask } from '@/modules/orders';
import { type RouteStopEstimate } from '@/modules/orders/utils/driver-route-plan';
import {
  workshopPickupPlaceLabels,
  workshopStopLine,
} from '@/modules/orders/utils/workshop-stop';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * «Bugungi reys» dagi SEX to'xtashi (web `WorkshopStopCard` bilan bir xil):
 * bugun yetkaziladigan, gilami hali sexda turgan buyurtmalar va ularning
 * joyi; keyingi yetkazishlar shu paytdan hisoblanadi.
 */
export function WorkshopStopCard({
  index,
  tasks,
  estimate,
}: {
  index: number;
  tasks: DriverTask[];
  estimate?: RouteStopEstimate & { from?: string | null };
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const line = workshopStopLine(t, estimate, index);
  return (
    <View className="gap-3 rounded-2xl border border-border bg-card p-3">
      <View className="flex-row items-center gap-2">
        <View className="size-8 items-center justify-center rounded-full bg-muted">
          <Text className="font-semibold">{index + 1}</Text>
        </View>
        <Warehouse size={17} color={colors.primary} />
        <Text variant="bodyStrong" className="flex-1">
          {t('tasks.driver.workshopStop.title', { count: tasks.length })}
        </Text>
      </View>
      <Text variant="caption" tone="muted">
        {t('tasks.driver.workshopStop.why')}
      </Text>
      {line ? (
        <View className="flex-row items-center gap-1.5">
          <Clock size={14} color={colors.mutedForeground} />
          <Text variant="caption" tone="muted" className="flex-1">
            {line}
          </Text>
        </View>
      ) : null}
      <View className="overflow-hidden rounded-xl border border-border">
        {tasks.map((task, i) => {
          const places = workshopPickupPlaceLabels(t, task);
          return (
            <View
              key={task.id}
              className={
                i === 0
                  ? 'flex-row items-center gap-2 px-3 py-2.5'
                  : 'flex-row items-center gap-2 border-t border-border px-3 py-2.5'
              }
            >
              <Text variant="caption" className="font-semibold">
                #{task.orderNumber}
              </Text>
              <Text variant="body" numberOfLines={1} className="flex-1">
                {task.customer?.fullName ?? '—'}
              </Text>
              <Text variant="caption" tone={places.length ? undefined : 'muted'}>
                {places.length ? places.join(', ') : t('tasks.driver.workshopStop.noPlace')}
              </Text>
            </View>
          );
        })}
      </View>
      <Text variant="caption" tone="muted">
        {t('tasks.driver.workshopStop.hint')}
      </Text>
    </View>
  );
}
