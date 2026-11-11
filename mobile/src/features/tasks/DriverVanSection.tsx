import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { queryKeys } from '@/api';
import { useTasksSummary, type DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { driverVanCounts } from '@/modules/orders/utils/driver-now';
import { Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { DriverTaskCard } from './DriverTaskCard';

type Phase = 'pickup' | 'delivery';
type VanRow = { task: DriverTask; stage: string };

function useStage(phase: Phase, stage: string) {
  const params = { phase, stage, limit: 100 };
  return (
    useQuery({
      queryKey: queryKeys.orders.myTasks(params),
      queryFn: () => ordersApi.getMyDriverTasks(params),
    }).data?.data ?? []
  );
}

/**
 * «Mashinamda» — mashinada nima bor (inventar), reys tartibi emas.
 * Sexga topshirish / mijozga yetkazish soni; ↑↓ bu yerda yo'q.
 */
export function DriverVanSection() {
  const { t } = useTranslation();
  const summary = useTasksSummary().data;
  const counts = driverVanCounts(summary?.driverStages);
  const deliveryVan = useStage('delivery', 'in_van');
  const deliveryRoad = useStage('delivery', 'en_route');
  const pickupVan = useStage('pickup', 'in_van');
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const group = (title: string, phase: Phase, rows: VanRow[]) =>
    rows.length ? (
      <View className="gap-2">
        <Text variant="bodyStrong">
          {title} · {rows.length}
        </Text>
        {rows.map(({ task, stage }) => (
          <DriverTaskCard
            key={task.id}
            task={task}
            phase={phase}
            stage={stage}
            expanded={opened.has(task.id)}
            onToggleExpand={() => toggle(task.id)}
          />
        ))}
      </View>
    ) : null;

  if (counts.total === 0) {
    return (
      <View className="items-center rounded-2xl border border-dashed border-border px-4 py-8">
        <Text variant="caption" tone="muted">
          {t('tasks.driver.nowScreen.vanEmpty')}
        </Text>
      </View>
    );
  }
  return (
    <View className="gap-4">
      {group(t('tasks.driver.nowScreen.vanDelivery'), 'delivery', [
        ...deliveryRoad.map((task) => ({ task, stage: 'en_route' })),
        ...deliveryVan.map((task) => ({ task, stage: 'in_van' })),
      ])}
      {group(
        t('tasks.driver.nowScreen.vanPickup'),
        'pickup',
        pickupVan.map((task) => ({ task, stage: 'in_van' })),
      )}
    </View>
  );
}
