import { CalendarCheck, CalendarCheck2 } from 'lucide-react';
import { useTranslation } from '@/i18n';
import {
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AttendanceMyCard } from '@/components/attendance/AttendanceMyCard';
import { AttendanceMyMonth } from '@/components/attendance/AttendanceMyMonth';
import { AttendanceTimesheet } from '@/components/attendance/AttendanceTimesheet';
import { AttendanceTodayBoard } from '@/components/attendance/AttendanceTodayBoard';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { canManageAttendance } from '@/lib/role-access';
import { useAttendanceMe } from '@/modules/attendance';
import { useAuthStore } from '@/stores/auth-store';

type Tab = 'my' | 'today' | 'timesheet';

/**
 * «Davomat». Xodim — o'zinikini belgilaydi va oyini ko'radi; rahbar va
 * menejer — «Bugun» taxtasi va tabel. Rahbarning o'zidan davomat
 * so'ralmaydi, shuning uchun unda «Mening davomatim» bo'limi yo'q.
 */
export function AttendancePage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const manages = canManageAttendance(role);
  const { data: me, isLoading } = useAttendanceMe();

  const tracked = me?.tracked === true;
  const tabs: Tab[] = [
    ...(manages ? (['today', 'timesheet'] as const) : []),
    ...(tracked ? (['my'] as const) : []),
  ];
  const [tab, setTab] = useUrlTabs<Tab>('view', tabs, tabs[0] ?? 'my');

  const header = (
    <PageHeader
      title={t('attendance.title')}
      description={t('attendance.subtitle')}
      icon={CalendarCheck2}
      help={(compact) => <StaffGuideButton now={{ manager: 'attendance' }} compact={compact} />}
    />
  );

  if (isLoading || !me) {
    return (
      <div className="space-y-4">
        {header}
        <LoadingState kind="data" />
      </div>
    );
  }

  // Marshrutni sahifaning o'zi yopadi — modul o'chirilgan bo'lsa menyu
  // bandi ham yo'q, lekin eski havola bilan kelish mumkin.
  if (!me.enabled || tabs.length === 0) {
    return (
      <div className="space-y-4">
        {header}
        <EmptyState
          title={t(me.enabled ? 'attendance.notTracked.title' : 'attendance.disabled.title')}
          description={t(me.enabled ? 'attendance.notTracked.hint' : 'attendance.disabled.hint')}
          icon={CalendarCheck}
        />
      </div>
    );
  }

  const my = me.tracked ? (
    <div className="space-y-4">
      <AttendanceMyCard me={me} />
      <AttendanceMyMonth />
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      {header}
      {tabs.length === 1 ? (
        tab === 'my' ? (
          my
        ) : (
          <AttendanceTodayBoard />
        )
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {tabs.map((x) => (
                <TabsTrigger key={x} value={x} className={segmentTabsTrigger}>
                  {t(`attendance.tabs.${x}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
          <TabsContent value="today" className="mt-4">
            <AttendanceTodayBoard />
          </TabsContent>
          <TabsContent value="timesheet" className="mt-4">
            <AttendanceTimesheet />
          </TabsContent>
          <TabsContent value="my" className="mt-4">
            {my}
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
