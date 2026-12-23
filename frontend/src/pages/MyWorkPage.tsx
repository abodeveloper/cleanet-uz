import { useMemo, useState } from 'react';
import { Activity, CheckCircle2, RotateCcw, Trophy, Truck } from 'lucide-react';
import { IncentiveProgressCard } from '@/components/incentives/IncentiveProgressCard';
import { MyRewashCard } from '@/components/payroll/MyRewashCard';
import { useIncentiveProgress } from '@/modules/incentives';
import { hasRewashExposure } from '@/modules/payroll';
import {
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { cn } from '@/lib/utils';
import { MyWorkStatsPanel } from './me/MyWorkStatsPanel';
import { OperatorResults } from './me/OperatorResults';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs, DRIVER_MY_WORK_TABS } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useAuthStore } from '@/stores/auth-store';
import { isFieldRole, isWorkshopWorker, workshopJobsOf } from '@/lib/role-access';
import {
  taskMainTabsList,
  taskMainTabsShell,
  taskMainTabsTrigger,
} from './tasks/TaskTabStyles';
import { DriverTasksList } from './tasks/DriverTasksList';
import { WorkQueueStagePanel } from './tasks/WorkQueueStagePanel';
import { OnSiteTasksList } from './tasks/OnSiteTasksList';

function DriverMyWorkView() {
  const { t } = useTranslation();
  const [tab, setTab] = useUrlTabs('tab', DRIVER_MY_WORK_TABS, 'picked-up');

  const tabs = [
    {
      value: 'picked-up' as const,
      icon: CheckCircle2,
      label: t('tasks.driver.pickedUpSection'),
      empty: t('tasks.driver.pickedUpEmpty'),
    },
    {
      value: 'delivered' as const,
      icon: Truck,
      label: t('tasks.driver.tabs.deliveryDone'),
      empty: t('tasks.driver.deliveryDoneEmpty'),
    },
  ];

  return (
    <div className="space-y-6">
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={taskMainTabsShell}>
          <TabsList className={taskMainTabsList}>
            {tabs.map(({ value, icon: Icon, label }) => (
              <TabsTrigger key={value} value={value} className={taskMainTabsTrigger}>
                <Icon className="size-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        <TabsContent value="picked-up" className="mt-5">
          <DriverTasksList phase="pickup" stage="picked_up" empty={tabs[0].empty} />
        </TabsContent>
        <TabsContent value="delivered" className="mt-5">
          <DriverTasksList
            phase="delivery"
            stage="delivered"
            empty={tabs[1].empty}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Bajarilgan sex ishi. Ikkala ishni qiladigan xodimda — yuvish va qadoqlash alohida. */
function WorkshopMyWorkView() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const jobs = workshopJobsOf(user?.role, user?.workshopJobs);
  const [job, setJob] = useUrlTabs<'wash' | 'pack'>('job', jobs, jobs[0] ?? 'wash');

  return (
    <div className="space-y-6">
      {jobs.length > 1 ? (
        <Tabs value={job} onValueChange={(v) => setJob(v as typeof job)}>
          <div className={taskMainTabsShell}>
            <TabsList className={taskMainTabsList}>
              {jobs.map((j) => (
                <TabsTrigger key={j} value={j} className={taskMainTabsTrigger}>
                  {t(j === 'wash' ? 'nav.workshopWash' : 'nav.workshopPack')}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      ) : null}
      <WorkQueueStagePanel key={job} stage="done" department={job} empty={t('tasks.queue.emptyDone')} />
    </div>
  );
}

function OnSiteMyWorkView() {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <OnSiteTasksList stage="done" empty={t('tasks.onSite.empty.done')} />
    </div>
  );
}

/**
 * «Natijalarim» bo'limlari, ahamiyat tartibida: bajarilgan ishlar (faqat
 * maydon xodimi), rag'bat (faol reja bo'lsa), qayta yuvish (jarima tushishi
 * mumkin bo'lgan rolda) va statistika. Rag'bat va qayta yuvish ilgari bosh
 * sahifada to'liq kartalar bo'lib turardi va uni to'ldirib yuborardi — endi
 * bosh sahifada bir qatorli «Bugun» xulosasi, batafsili shu yerda.
 */
const MY_WORK_VIEWS = ['done', 'incentives', 'rewash', 'stats'] as const;
type MyWorkView = (typeof MY_WORK_VIEWS)[number];
const VIEW_ICON = {
  done: CheckCircle2,
  incentives: Trophy,
  rewash: RotateCcw,
  stats: Activity,
} as const;

/**
 * Natijalarim — xodimning ISH NATIJASI: bajarilgan ishlar va statistika (sifat,
 * xizmatlar, buyurtmalar). Pul bu yerda YO'Q — u «Hisobim» da. Ilgari
 * «Bajarilgan ishlarim» va «Ish statistikasi» alohida sahifalar edi,
 * statistikada esa pul bloki uchinchi marta takrorlanardi. Ofis xodimida
 * (operator, menejer, kassir) faqat statistika.
 */
export function MyWorkPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const jobs = useAuthStore((s) => s.user?.workshopJobs);
  // Faqat dazmollaydigan xodimda yuvish/qadoqlash tarixi ham, qayta yuvish jarimasi ham yo'q.
  const onlyWorks = isWorkshopWorker(role) && !workshopJobsOf(role, jobs).length;
  const field = isFieldRole(role) && !onlyWorks;
  // Murojaat bilan ishlaydiganlar: natijasi — javob tezligi va buyurtma.
  const leads = role === 'operator' || role === 'manager';
  const [leadRange, setLeadRange] = useState<DateRangeValue>({ period: 'thisMonth', dateFrom: '', dateTo: '' });
  const { data: incentives } = useIncentiveProgress();
  const views = useMemo(
    () =>
      MY_WORK_VIEWS.filter((v) =>
        v === 'done'
          ? field
          : v === 'incentives'
            ? (incentives ?? []).length > 0
            : v === 'rewash'
              ? hasRewashExposure(role) && !onlyWorks
              : true,
      ),
    [field, incentives, onlyWorks, role],
  );
  const [view, setView] = useUrlTabs<MyWorkView>('view', views, field ? 'done' : 'stats');

  const doneDescription =
    role === 'driver'
      ? t('myWork.descriptionDriver')
      : role === 'on_site_washer'
        ? t('tasks.onSite.description')
        : role === 'washer'
          ? t('myWork.descriptionWasher')
          : t('myWork.descriptionPackager');

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('nav.myWork')}
        description={
          view === 'stats'
            ? t(leads ? 'myLeads.description' : 'myStats.description')
            : view === 'incentives'
              ? t('myWork.descriptionIncentives')
              : view === 'rewash'
                ? t('myWork.descriptionRewash')
                : doneDescription
        }
        icon={Activity}
        action={
          leads && view === 'stats' ? (
            <DateRangeFilter value={leadRange} onChange={setLeadRange} variant="solid" />
          ) : undefined
        }
      />
      {views.length > 1 ? (
        <Tabs value={view} onValueChange={(v) => setView(v as MyWorkView)}>
          <div className={segmentTabsShell}>
            <TabsList className={cn(segmentTabsList, 'flex-row overflow-x-auto')}>
              {views.map((v) => {
                const Icon = VIEW_ICON[v];
                return (
                  <TabsTrigger key={v} value={v} className={segmentTabsTrigger}>
                    <Icon className="size-4 shrink-0 opacity-70" />
                    {t(`myWork.views.${v}`)}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>
        </Tabs>
      ) : null}
      {view === 'stats' && leads ? (
        <OperatorResults range={leadRange} />
      ) : view === 'stats' ? (
        <MyWorkStatsPanel />
      ) : view === 'incentives' ? (
        <IncentiveProgressCard />
      ) : view === 'rewash' ? (
        <MyRewashCard />
      ) : role === 'driver' ? (
        <DriverMyWorkView />
      ) : role === 'on_site_washer' ? (
        <OnSiteMyWorkView />
      ) : (
        <WorkshopMyWorkView />
      )}
    </div>
  );
}
