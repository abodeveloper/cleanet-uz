import { Shirt } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useMyWorkshopLines } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { DashboardHero, MyEarningsCards, MyStatsHeading, MyTodayCard, WorkTodayCard } from './_components';

/**
 * Faqat qo'shimcha ish («Dazmol») qiladigan xodim: yuvish/qadoqlash
 * ko'rsatkichlari uniki emas — o'z ishining navbati turadi.
 */
export function WorksDashboard() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { data } = useMyWorkshopLines();
  const names = (data ?? []).flatMap((line) => line.steps.map((step) => step.name));
  return (
    <div className="space-y-6">
      <DashboardHero
        scene="heroPackager"
        title={t('dashboard.welcome.title', { name: user?.fullName?.split(' ')[0] ?? '' })}
        subtitle={[...new Set(names)].join(', ')}
        icon={Shirt}
      />
      <WorkTodayCard />
      <MyTodayCard />
      <div className="space-y-3">
        <MyStatsHeading />
        <MyEarningsCards />
      </div>
    </div>
  );
}
