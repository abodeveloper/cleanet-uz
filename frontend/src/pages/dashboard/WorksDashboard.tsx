import { ClipboardList, Shirt } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useMyWorkshopLines, workshopLinePath } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero, MetricCard, MyEarningsCards, MyStatsHeading, MyTodayCard } from './_components';

/**
 * Faqat qo'shimcha ish («Dazmol») qiladigan xodim: yuvish/qadoqlash
 * ko'rsatkichlari uniki emas — o'z ishining navbati turadi.
 */
export function WorksDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { data } = useMyWorkshopLines();
  const steps = (data ?? []).flatMap((line) => line.steps.map((step) => ({ line, step })));
  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroPackager"
        title={t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' })}
        subtitle={[...new Set(steps.map(({ step }) => step.name))].join(', ')}
        icon={Shirt}
        cta={{ to: '/workshop/works', label: t('dashboard.action.workQueue'), icon: ClipboardList }}
      />
      <MyTodayCard />
      <div className="grid grid-cols-2 gap-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {steps.flatMap(({ line, step }) => {
          const to = workshopLinePath(line.id, step.key);
          const sub = line.name ?? undefined;
          return [
            <MetricCard key={`${line.id}:${step.key}:w`} label={t('itemWorks.need', { name: step.name ?? '' })} value={step.waiting} sub={sub} icon={ClipboardList} tone="blue" to={to} />,
            <MetricCard key={`${line.id}:${step.key}:a`} label={`${step.name}: ${t('itemWorks.active').toLowerCase()}`} value={step.active} sub={sub} icon={Shirt} tone="teal" to={`${to}?tab=active`} />,
          ];
        })}
      </div>
      <div className="space-y-3">
        <MyStatsHeading />
        <MyEarningsCards />
      </div>
    </div>
  );
}
