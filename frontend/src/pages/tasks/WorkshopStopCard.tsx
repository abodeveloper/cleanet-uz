import { Clock, Warehouse } from 'lucide-react';
import type { DriverTask } from '@/modules/orders';
import type { RouteStopEstimate } from '@/modules/orders/utils/driver-route-plan';
import {
  workshopPickupPlaceLabels,
  workshopStopLine,
} from '@/modules/orders/utils/workshop-stop';
import { useTranslation } from '@/i18n';

/**
 * «Bugungi reys» dagi SEX to'xtashi — shu haydovchidagi, gilami hali sexda
 * turgan bugungi yetkazishlar («Menda»). Kartada: nechta BUYURTMA (gilam
 * emas — bitta buyurtmada bir nechta buyum bor), NEGA shu yerda, har
 * buyurtma qayerda turgani («Javon D2» / «Ombor A») va «Qabul qildim»
 * qayerda bosilishi. Hisob sexdan boshlansa — «Reys sexdan boshlanadi».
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
  const line = workshopStopLine(t, estimate, index);
  return (
    <div className="rounded-xl border border-border bg-card p-4 dark:border-white/15">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <p className="flex items-center gap-2 font-semibold">
              <Warehouse className="size-4 text-primary" />
              {t('tasks.driver.workshopStop.title', { count: tasks.length })}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {t('tasks.driver.workshopStop.why')}
            </p>
          </div>
          {line ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Clock className="size-3.5" />
              {line}
            </p>
          ) : null}
          <ul className="divide-y divide-border rounded-lg border border-border dark:divide-white/10 dark:border-white/10">
            {tasks.map((task) => {
              const places = workshopPickupPlaceLabels(t, task);
              return (
                <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                  <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums dark:bg-white/10">
                    #{task.orderNumber}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{task.customer?.fullName ?? '—'}</span>
                  {places.length ? (
                    <span className="flex flex-wrap gap-1">
                      {places.map((p) => (
                        <span
                          key={p}
                          className="rounded-md border border-border px-1.5 py-0.5 text-xs font-medium dark:border-white/15"
                        >
                          {p}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {t('tasks.driver.workshopStop.noPlace')}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">{t('tasks.driver.workshopStop.hint')}</p>
        </div>
      </div>
    </div>
  );
}
