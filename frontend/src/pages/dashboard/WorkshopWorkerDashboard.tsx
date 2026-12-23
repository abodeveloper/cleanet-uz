import { Archive, ChevronRight, Inbox, PackageOpen, Split } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useActionAccess } from '@/modules/companies';
import { workshopLinePath } from '@/modules/item-works';
import { useMyWorkshop, type MyWorkshopLine } from '@/modules/operations';
import { useIntakeCount, useOperatorReadyCounts, useWarehouseCounts } from '@/modules/orders';
import { lineTodo } from '@/pages/workshop/line/worker-line';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionCard, WorkTodayCard } from './_components';
import { HomeHeading } from './_components/HomeHeading';
import { MyResultCard } from './_components/MyResultCard';

/**
 * Tsex xodimining bosh sahifasi — lavozimdan qat'i nazar bitta va faqat O'ZI
 * haqida: nimani boshlash, qo'lidagi, bo'limlarida uni nima kutyapti, natijasi.
 * Bo'lim holati, buyurtmalar va kim nima qilyapti bu yerda edi va «juda
 * tartibsiz» deb rad etildi (egasi, 2026-12-23) — ular har bo'limning
 * «Asosiy»sida (`WorkerOverview`). Maket `2026-12-23-xodim-bosh-sahifa.png`.
 */
export function WorkshopWorkerDashboard({ job }: { job: 'wash' | 'pack' | 'work' }) {
  const name = useAuthStore((s) => s.user?.fullName)?.split(' ')[0] ?? '';
  const { t } = useTranslation();
  const { data, isError, refetch } = useMyWorkshop();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <WorkTodayCard name={name} scene={job === 'wash' ? 'heroWasher' : 'heroPackager'} />
      <div className="space-y-6">
        {data ? (
          <MyLines lines={data.lines} />
        ) : isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4 shadow-[var(--shadow-card)]">
            <p className="text-sm">{t('workerHome.loadError')}</p>
            <Button variant="outline" onClick={() => void refetch()}>
              {t('readiness.retry')}
            </Button>
          </div>
        ) : (
          <LoadingState kind="data" />
        )}
        <WaitingActions />
        <MyResultCard job={job} />
      </div>
    </div>
  );
}

/** Har bo'lim bitta qator: uni shu yerda nima kutyapti. Bosilsa bo'limning «Asosiy»si. */
function MyLines({ lines }: { lines: MyWorkshopLine[] }) {
  const { t } = useTranslation();
  if (!lines.length) return null;
  return (
    <section className="space-y-2.5">
      <HomeHeading>{t(lines.length > 1 ? 'workerHome.lines' : 'workerHome.line')}</HomeHeading>
      <ul className="divide-y divide-divider overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        {lines.map((line) => (
          <li key={line.id}>
            <Link to={workshopLinePath(line.id)} className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/40">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Split className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words font-semibold leading-snug">
                  {line.name ?? t(line.id === 'none' ? 'operations.workshop.lineNone' : 'nav.workshopWhole')}
                </span>
                <span className="mt-0.5 block text-sm">{lineTodo(line.todo, t)}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Qabul, ombor va tsexdan berish — ruxsati bor xodimda, qo'l tegishi kutilayotgan ish. */
function WaitingActions() {
  const { t } = useTranslation();
  const { canIntake, canAccessWarehouse, canDispatch } = useActionAccess();
  const intake = useIntakeCount(canIntake).data?.count ?? 0;
  const storage = useWarehouseCounts({ status: 'pending_storage' }, canAccessWarehouse).data?.total ?? 0;
  const dispatch = useOperatorReadyCounts(canDispatch).data?.dispatch ?? 0;
  if (!canIntake && !canAccessWarehouse && !canDispatch) return null;
  return (
    <section className="space-y-2.5">
      <HomeHeading>{t('dashboard.section.attention')}</HomeHeading>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-1 xl:grid-cols-2">
        {canIntake ? (
          <AttentionCard
            icon={Inbox}
            label={t('dashboard.attention.pendingIntake')}
            count={intake}
            hint={t('dashboard.attentionHints.pendingIntake')}
            to="/intake"
            emptyLabel={t('dashboard.attention.noIntake')}
          />
        ) : null}
        {canAccessWarehouse ? (
          <AttentionCard
            icon={Archive}
            label={t('dashboard.attention.pendingStorage')}
            count={storage}
            hint={t('dashboard.attentionHints.pendingStorage')}
            to="/warehouse"
            emptyLabel={t('dashboard.attention.noPendingStorage')}
          />
        ) : null}
        {canDispatch ? (
          <AttentionCard
            icon={PackageOpen}
            label={t('nav.dispatch')}
            count={dispatch}
            hint={t('tasks.dispatchPage.description')}
            to="/dispatch"
            emptyLabel={t('dashboard.attention.noDispatch')}
          />
        ) : null}
      </div>
    </section>
  );
}
