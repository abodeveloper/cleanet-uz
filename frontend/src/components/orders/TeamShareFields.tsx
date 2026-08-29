import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LeadStar } from '@/components/orders/TeamShareList';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  type PercentMap,
  type TeamShareRow,
  parsePercentInput,
  percentSum,
  sharesSumOk,
} from '@/components/orders/team-shares';

type Props = {
  rows: TeamShareRow[];
  percents: PercentMap;
  onPercentsChange: (next: PercentMap) => void;
  onEqualize: () => void;
  /** 'washer' | 'packager' — i18n kalitlari */
  kind?: 'washer' | 'packager';
  className?: string;
};

export function TeamShareFields({
  rows,
  percents,
  onPercentsChange,
  onEqualize,
  kind = 'washer',
  className,
}: Props) {
  const { t } = useTranslation();
  const tkey = kind === 'packager' ? 'tasks.packagers' : 'tasks.washers';
  const ids = rows.map((r) => r.workerId);
  const sum = percentSum(ids, percents);
  const sumOk = sharesSumOk(sum);

  const setPercent = (workerId: string, raw: string) => {
    const n = parsePercentInput(raw);
    if (n == null) return;
    onPercentsChange({ ...percents, [workerId]: n });
  };

  if (rows.length === 0) return null;

  return (
    <div className={cn('space-y-2 rounded-lg border border-border p-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">
          {t(`${tkey}.shareTitle`)}
        </p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7"
          onClick={onEqualize}
        >
          {t(`${tkey}.equalize`)}
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <div
            key={row.workerId}
            className="flex items-center justify-between gap-3"
          >
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span
                className={cn(
                  'truncate text-sm',
                  row.isLead && 'font-medium',
                )}
              >
                {row.fullName}
              </span>
              {row.isLead ? <LeadStar /> : null}
            </span>
            <div className="flex items-center gap-1.5">
              <Input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={percents[row.workerId] ?? 0}
                onChange={(e) => setPercent(row.workerId, e.target.value)}
                className="h-8 w-20 text-right"
              />
              <span className="text-xs text-muted-foreground">%</span>
            </div>
          </div>
        ))}
      </div>
      <p
        className={cn(
          'text-xs font-medium',
          sumOk
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-destructive',
        )}
      >
        {t(`${tkey}.shareSum`, { sum })}
        {!sumOk ? ` — ${t(`${tkey}.shareSumHint`)}` : ''}
      </p>
    </div>
  );
}
