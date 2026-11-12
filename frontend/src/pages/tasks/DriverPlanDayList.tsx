import { useState } from 'react';
import { InfoCallout, LoadingState } from '@/components/common';
import { useTranslation } from '@/i18n';
import type { RouteDay } from '@/modules/orders/utils/route-day';
import type { PlanRow } from '@/modules/orders/hooks/useDriverPlanRows';
import { DriverTaskCard } from './TaskCards';

/** Ertangi, keyingi va vaqtsiz ishlar: oldindan biriktirilganlar shu yerda. */
export function DriverPlanDayList({ rows, day, loading }: { rows: PlanRow[]; day: RouteDay; loading: boolean }) {
  const { t } = useTranslation();
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setOpened((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  if (loading) return <LoadingState kind="data" />;
  return (
    <div className="space-y-3">
      <InfoCallout tone="info">{t(`tasks.driver.routeDayHint.${day}`)}</InfoCallout>
      {rows.map(({ task, phase, stage }) => (
        <DriverTaskCard
          key={task.id}
          task={task}
          phase={phase}
          stage={stage}
          expanded={opened.has(task.id)}
          onToggleExpand={() => toggle(task.id)}
          outsideRoute
          showPhase
        />
      ))}
    </div>
  );
}
