import { useState } from 'react';
import { Loader2, PackageCheck, PackageX, Warehouse } from 'lucide-react';
import { useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { appToast } from '@/lib/app-toast';
import { useHandoverAllPickups } from '@/modules/orders/hooks/useDriverTrip';
import type { DriverTask } from '@/modules/orders';
import type { RouteStopEstimate } from '@/modules/orders/utils/driver-route-plan';
import { workshopStopLine } from '@/modules/orders/utils/workshop-stop';
import { useTranslation } from '@/i18n';

/**
 * Sex to'xtashi — SARLAVHA. Olinadigan buyurtmalar pastda oddiy kartalar
 * («Qabul qildim», joy, mijoz). Bu yerda faqat nima ish va «Mashina to'ldi».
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
  /** Yuklash bosqichida «1» emas — sex belgisi (reys tartibi emas). */
  hideStopNumber?: boolean;
  tasks: DriverTask[];
  handover?: number;
  canHandOver?: boolean;
  canMarkFull?: boolean;
  canSkip?: boolean;
  estimate?: RouteStopEstimate & { from?: string | null };
}) {
  const { t } = useTranslation();
  const line = workshopStopLine(t, estimate, hideStopNumber ? 0 : index);
  const run = useHandoverAllPickups();
  const [confirm, setConfirm] = useState(false);
  const setFull = useSetDriverVanFull();
  const [fullOpen, setFullOpen] = useState(false);
  const [skipOpen, setSkipOpen] = useState(false);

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
    <div className="rounded-xl border border-border bg-card p-4 dark:border-white/15">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
          {hideStopNumber ? (
            <Warehouse className="size-4" aria-hidden />
          ) : (
            index + 1
          )}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <Warehouse className="size-4 shrink-0 text-primary" />
              <span className="min-w-0">{title}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t(
                tasks.length > 0
                  ? 'tasks.driver.workshopStop.loadLead'
                  : 'tasks.driver.workshopStop.handoverWhy',
              )}
            </p>
            {line ? (
              <p className="mt-1 text-xs text-muted-foreground">{line}</p>
            ) : null}
          </div>

          {showActions ? (
            <div className="flex flex-wrap gap-2">
              {canHandOver && handover > 0 ? (
                <Button type="button" onClick={() => setConfirm(true)} disabled={run.isPending}>
                  {run.isPending ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <PackageCheck className="size-4" />
                  )}
                  {t('tasks.driver.trip.handoverAll', { count: handover })}
                </Button>
              ) : null}
              {canMarkFull && tasks.length > 0 ? (
                <Button type="button" variant="outline" onClick={() => setFullOpen(true)}>
                  <PackageX className="size-4" />
                  {t('tasks.driver.nowScreen.vanFullBtn')}
                </Button>
              ) : null}
              {canSkip && tasks.length > 0 ? (
                <Button type="button" variant="outline" onClick={() => setSkipOpen(true)}>
                  {t('tasks.driver.nowScreen.skipLoad')}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={fullOpen}
        onOpenChange={setFullOpen}
        title={t('tasks.driver.nowScreen.vanFullTitle')}
        description={t('tasks.driver.nowScreen.vanFullText', { count: tasks.length })}
        confirmVariant="default"
        confirmLabel={t('tasks.driver.nowScreen.vanFullBtn')}
        isLoading={setFull.isPending}
        onConfirm={() => setFull.mutate({ full: true }, { onSuccess: () => setFullOpen(false) })}
      />
      <ConfirmDialog
        open={skipOpen}
        onOpenChange={setSkipOpen}
        title={t('tasks.driver.nowScreen.skipLoadTitle')}
        description={t('tasks.driver.nowScreen.skipLoadText', { count: tasks.length })}
        confirmVariant="default"
        confirmLabel={t('tasks.driver.nowScreen.skipLoad')}
        isLoading={setFull.isPending}
        onConfirm={() =>
          setFull.mutate({ full: false, skip: true }, { onSuccess: () => setSkipOpen(false) })
        }
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('tasks.driver.trip.handoverTitle', { count: handover })}
        description={t('tasks.driver.trip.handoverText')}
        confirmVariant="default"
        confirmLabel={t('tasks.driver.trip.handoverAll', { count: handover })}
        isLoading={run.isPending}
        onConfirm={() =>
          run.mutate(undefined, {
            onSuccess: (res) => {
              setConfirm(false);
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
    </div>
  );
}
