import { TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { taskSubTabsCountBadge, taskSubTabsTrigger } from './TaskTabStyles';

function StableTabLabel({ label }: { label: string }) {
  return (
    <span className="inline-grid text-center">
      <span className="invisible col-start-1 row-start-1 font-semibold" aria-hidden>
        {label}
      </span>
      <span className="col-start-1 row-start-1 font-medium group-data-[state=active]:font-semibold">
        {label}
      </span>
    </span>
  );
}

export function TaskSubTabTrigger({
  value,
  label,
  count,
}: {
  value: string;
  label: string;
  count?: number;
}) {
  return (
    <TabsTrigger
      value={value}
      className={cn(
        taskSubTabsTrigger,
        'min-h-0 !py-0 data-[state=active]:!shadow-[inset_0_-2px_0_0_var(--color-primary)]',
      )}
    >
      <StableTabLabel label={label} />
      {count !== undefined ? (
        <span className={taskSubTabsCountBadge}>{count}</span>
      ) : null}
    </TabsTrigger>
  );
}
