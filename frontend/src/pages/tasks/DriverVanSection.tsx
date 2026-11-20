import { useState } from 'react';
import { SceneIllustration } from '@/components/illustrations';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { useTranslation } from '@/i18n';
import { useTasksSummary, type DriverTask } from '@/modules/orders';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { driverVanCounts } from '@/modules/orders/utils/driver-now';
import { DriverTaskCard } from './TaskCards';

type Phase = 'pickup' | 'delivery';
type VanRow = { task: DriverTask; stage: string };

function useStage(phase: Phase, stage: string) {
  const params = { phase, stage, limit: 100 };
  return useQuery({
    queryKey: queryKeys.orders.myTasks(params),
    queryFn: () => ordersApi.getMyDriverTasks(params),
  }).data?.data ?? [];
}

/**
 * «Mashinamda» — mashinada NIMA BOR (inventar), reys tartibi EMAS.
 * Savol: nechtasi mijozga, nechtasi sexga topshirish. Ko'tarish/tushirish
 * («Hozirgi ish» / reja) bu yerda emas — shuning uchun routeIndex yo'q.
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
      <section className="space-y-2">
        <p className="text-sm font-semibold">
          {title} · {rows.length}
        </p>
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
      </section>
    ) : null;

  if (counts.total === 0) {
    return (
      <div className="flex flex-col items-center rounded-xl bg-card px-4 pb-5 pt-3 text-center shadow-[var(--shadow-card)]">
        <SceneIllustration scene="empty" className="max-w-[200px]" />
        <p className="font-semibold">{t('tasks.driver.nowScreen.vanEmpty')}</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      {group(t('tasks.driver.nowScreen.vanDelivery'), 'delivery', [
        ...deliveryRoad.map((task) => ({ task, stage: 'en_route' })),
        ...deliveryVan.map((task) => ({ task, stage: 'in_van' })),
      ])}
      {group(
        t('tasks.driver.nowScreen.vanPickup'),
        'pickup',
        pickupVan.map((task) => ({ task, stage: 'in_van' })),
      )}
    </div>
  );
}
