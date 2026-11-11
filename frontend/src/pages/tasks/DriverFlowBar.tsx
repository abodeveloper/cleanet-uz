import { Loader2, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { DRIVER_FLOW_STEPS } from '@/modules/orders/utils/driver-now';

/**
 * Haydovchi kuni qaysi bosqichda: Yuklash → Reys → Yo'lda → Sexga.
 * Ixcham qator — katta bo'sh karta emas. To'xtashda izoh o'zgaradi
 * (mijoz bilan ishlash emas — avval davom etish).
 */
export function DriverFlowBar() {
  const { t } = useTranslation();
  const { step, start, starting, canStart, paused, toLoad } = useDriverFlow();
  if (!step || step === 'off') return null;
  const at = DRIVER_FLOW_STEPS.indexOf(step);
  return (
    <div
      className={cn(
        'rounded-xl border px-3 py-2.5',
        paused
          ? 'border-amber-500/35 bg-amber-500/5 dark:border-amber-400/30'
          : 'border-border bg-card',
      )}
    >
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs sm:text-sm">
        {DRIVER_FLOW_STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-1.5">
            {i > 0 ? (
              <span className="text-muted-foreground/70" aria-hidden>
                ›
              </span>
            ) : null}
            <span
              aria-current={s === step ? 'step' : undefined}
              className={cn(
                s === step
                  ? 'font-semibold text-foreground'
                  : i < at
                    ? 'text-foreground/65'
                    : 'text-muted-foreground',
              )}
            >
              {t(`tasks.driver.nowScreen.flow.${s}`)}
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-1 text-xs leading-snug text-muted-foreground">
        {t(
          paused
            ? 'tasks.driver.nowScreen.flowHint.paused'
            : `tasks.driver.nowScreen.flowHint.${step}`,
          { count: toLoad },
        )}
      </p>
      {step === 'route' && !paused ? (
        <Button
          type="button"
          size="sm"
          className="mt-2.5 w-full sm:w-auto"
          disabled={starting || !canStart}
          onClick={start}
        >
          {starting ? <Loader2 className="size-4 animate-spin" /> : <Navigation className="size-4" />}
          {t('tasks.driver.nowScreen.startTrip')}
        </Button>
      ) : null}
    </div>
  );
}
