import { useRef, useState } from 'react';
import {
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { useManagerAccess } from '@/lib/use-manager-access';
import {
  DAY_TABS,
  dayVerdict,
  orderSignalRow,
  solveOptions,
  useWorkshopOverview,
  type DayTab,
} from '@/modules/operations';
import { useAuthStore } from '@/stores/auth-store';
import { AttentionList } from './workshop/AttentionList';
import { WeekAnalysis } from './workshop/analysis/WeekAnalysis';
import { ForecastSection } from './workshop/overview/ForecastSection';
import { LinesSection } from './workshop/overview/LinesSection';
import { OrdersSection } from './workshop/overview/OrdersSection';
import { SolveDialog } from './workshop/overview/SolveDialog';

const VIEWS = ['today', 'analysis'] as const;
type View = (typeof VIEWS)[number];
const TODAY_ONLY = ['today'] as const;

/**
 * «TSEX → UMUMIY»: ikki savol — ikki tab. «Bugungi ish» hozir nima qilish kerakligini,
 * «Tahlil» o'tgan hafta qanday o'tgani va nega kechikilganini aytadi. Tahlil
 * operatorga berilmaydi (server ham), unda tab ham chiqmaydi.
 */
export function WorkshopOverviewPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const canAnalyze = role === 'company_admin' || role === 'manager';
  const [view, setView] = useUrlTabs<View>('view', canAnalyze ? VIEWS : TODAY_ONLY, 'today');
  const tabs = canAnalyze ? (
    <Tabs value={view} onValueChange={(v) => setView(v as View)} className="max-sm:w-full">
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          {VIEWS.map((key) => (
            <TabsTrigger key={key} value={key} className={segmentTabsTrigger}>
              {t(`workshopOverview.views.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
    </Tabs>
  ) : null;
  return view === 'analysis' ? (
    <WeekAnalysis tabs={tabs} />
  ) : (
    <div className="space-y-6">
      {tabs}
      <TodayWork />
    </div>
  );
}

/**
 * Maket `2026-12-22-rahbar-kuni`: bo'lim sahifasi buyumlarni ko'rsatadi, bu yerda
 * esa BUYURTMA — gilami bir bo'limda, pardasi boshqasida bo'lsa ham bitta qatorda.
 * Tepadan pastga: bugungi yakun, qaror kerak bo'lganlari, keyingi kunlar yuki,
 * buyurtmalar, bo'limlar. Holatlar serverdan (`getWorkshopOverview`).
 */
function TodayWork() {
  const { t } = useTranslation();
  const { formatDateTimeCompact } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const managerOrders = useManagerAccess().orders;
  const { data, isError, refetch } = useWorkshopOverview();
  const [solving, setSolving] = useState<string | null>(null);
  const [, setDay] = useUrlTabs<DayTab>('tab', DAY_TABS, 'today');
  const ordersRef = useRef<HTMLDivElement>(null);
  if (!data) {
    return (
      <>
        <PageHeader title={t('workshopOverview.title')} description={t('workshopOverview.hint')} />
        {isError ? (
          <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
        ) : (
          <LoadingState />
        )}
      </>
    );
  }
  // Bo'lish va muddat — buyurtma sahifasidagi bilan bir xil huquq; tayinlash rahbarda.
  const who = { office: role !== 'manager' || managerOrders, owner: role === 'company_admin' };
  const verdict = dayVerdict(data.orders, t);
  const rows = data.orders.flatMap(
    (o) => orderSignalRow(o, { canSolve: solveOptions(o, who) !== null, date: formatDateTimeCompact }, t) ?? [],
  );
  const order = data.orders.find((o) => o.orderId === solving);
  const options = order ? solveOptions(order, who) : null;
  return (
    <>
      <PageHeader
        title={verdict.title}
        description={verdict.text || undefined}
        help={(compact) => <StaffGuideButton now={{ manager: 'workshop' }} compact={compact} />}
      />
      <AttentionList
        rows={rows}
        title={t('workshopOverview.solve.heading')}
        none={t('workshopOverview.solve.none')}
        onSolve={setSolving}
      />
      <ForecastSection
        forecast={data.forecast}
        onShow={(tab) => {
          setDay(tab);
          ordersRef.current?.scrollIntoView({ block: 'start' });
        }}
      />
      <div ref={ordersRef} className="scroll-mt-20">
        <OrdersSection data={data} />
      </div>
      <LinesSection lines={data.lines} />
      {order && options ? <SolveDialog key={order.orderId} order={order} options={options} onClose={() => setSolving(null)} /> : null}
    </>
  );
}
