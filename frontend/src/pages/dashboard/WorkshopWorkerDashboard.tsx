import { Archive, Inbox, PackageOpen } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useActionAccess } from '@/modules/companies';
import { useMyWorkshop } from '@/modules/operations';
import { useIntakeCount, useOperatorReadyCounts, useWarehouseCounts } from '@/modules/orders';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionCard, WorkTodayCard } from './_components';
import { HomeHeading } from './_components/HomeHeading';
import { MyResultCard } from './_components/MyResultCard';
import { MyLineCards, MyOrdersCard, TeamNowCard } from './_components/MyWorkshopCards';

/**
 * Tsex xodimining bosh sahifasi — lavozimdan qat'i nazar bitta (maket
 * `2026-12-22-xodim-A.png`): avval o'z ishi, keyin bo'limi, buyurtmalar, jamoa
 * va o'z natijasi. Ilgari yuvuvchi, qadoqlovchi va dazmolchida uchta alohida
 * sahifa bor edi va hech birida bo'lim ko'rsatkichlari yo'q edi (egasi, 2026-12-22).
 */
export function WorkshopWorkerDashboard({ job }: { job: 'wash' | 'pack' | 'work' }) {
  const name = useAuthStore((s) => s.user?.fullName)?.split(' ')[0] ?? '';
  const { t } = useTranslation();
  const { data, isError, refetch } = useMyWorkshop();
  return (
    <div className="space-y-6">
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <WorkTodayCard name={name} scene={job === 'wash' ? 'heroWasher' : 'heroPackager'} />
        <div className="space-y-6">
          {data ? (
            <MyLineCards lines={data.lines} />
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
        </div>
      </div>
      <WaitingActions />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {data ? <MyOrdersCard orders={data.orders} /> : null}
        <div className="space-y-6">
          {data ? <TeamNowCard team={data.team} showLine={data.lines.length > 1} /> : null}
          <MyResultCard job={job} />
        </div>
      </div>
    </div>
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
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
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
