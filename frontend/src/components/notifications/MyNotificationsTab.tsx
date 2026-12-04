import { AlertTriangle, Factory, ListChecks, RotateCcw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import { InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  WATCH_MODES,
  defaultWatchPreferences,
  isWatchLevelCustomized,
  nextWatchPreferences,
  useMyNotificationPreferences,
  useUpdateMyNotificationPreferences,
  watchMode,
  type MyNotificationPreferences,
  type WatchLevelKey,
  type WatchLevelSetting,
  type WatchMode,
} from '@/modules/notifications';

const LEVEL_ICON: Record<WatchLevelKey, LucideIcon> = {
  problem: AlertTriangle,
  workshop: Factory,
  routine: ListChecks,
};

function LevelRow({
  level,
  disabled,
  onChange,
}: {
  level: WatchLevelSetting;
  disabled: boolean;
  onChange: (mode: WatchMode) => void;
}) {
  const { t } = useTranslation();
  const Icon = LEVEL_ICON[level.key];
  const current = watchMode(level);

  return (
    <div className="flex flex-col gap-3 px-4 py-4 xl:flex-row xl:items-center xl:justify-between xl:gap-6">
      <div className="flex min-w-0 flex-1 gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">
            {t(`myNotifications.levels.${level.key}.title`)}
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {t(`myNotifications.levels.${level.key}.examples`)}
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label={t(`myNotifications.levels.${level.key}.title`)}
        className="flex shrink-0 gap-1 rounded-lg bg-muted/60 p-1"
      >
        {WATCH_MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            role="radio"
            aria-checked={current === mode}
            disabled={disabled}
            onClick={() => current !== mode && onChange(mode)}
            className={cn(
              'flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 lg:flex-none',
              current === mode
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
            )}
          >
            {t(`myNotifications.modes.${mode}`)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * «Mening bildirishnomalarim» — KUZATUVCHI xabarlari bo'yicha shaxsiy sozlama.
 * O'z vazifasi va qaror talab qiladigan xabarlar bu yerda yo'q: ular doim keladi.
 */
export function MyNotificationsTab({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { data, isLoading } = useMyNotificationPreferences(active);
  const update = useUpdateMyNotificationPreferences();

  if (isLoading || !data) {
    return <LoadingState bare />;
  }

  const save = async (preferences: MyNotificationPreferences) => {
    await update.mutateAsync(preferences);
    appToast.success('myNotifications.saved');
  };

  const customized = data.levels.some(isWatchLevelCustomized);

  return (
    <div className="space-y-4">
      <InfoCallout tone="primary" title={t('myNotifications.alwaysTitle')}>
        {t('myNotifications.alwaysBody')}
      </InfoCallout>

      <div className="divide-y divide-border/40 overflow-hidden rounded-xl bg-muted/30">
        {data.levels.map((level) => (
          <LevelRow
            key={level.key}
            level={level}
            disabled={update.isPending}
            onChange={(mode) =>
              void save(nextWatchPreferences(data.levels, level.key, mode))
            }
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {t('myNotifications.modesHint')}
        </p>
        {customized && (
          <Button
            variant="outline"
            size="sm"
            disabled={update.isPending}
            onClick={() => void save(defaultWatchPreferences(data.levels))}
          >
            <RotateCcw className="size-4" />
            {t('myNotifications.reset')}
          </Button>
        )}
      </div>
    </div>
  );
}
