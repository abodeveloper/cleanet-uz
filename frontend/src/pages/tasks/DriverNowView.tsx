import { useState } from 'react';
import { ChevronDown, Navigation, Truck } from 'lucide-react';
import { InfoCallout, PageHeader } from '@/components/common';
import { DriverGuideButton } from '@/components/guide/DriverGuideButton';
import { SceneIllustration, pauseScene, type SceneName } from '@/components/illustrations';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useMyBreakdown } from '@/modules/dispatch';
import { useTasksSummary } from '@/modules/orders';
import { useDriverRoute, useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { driverVanCounts } from '@/modules/orders/utils/driver-now';
import { DriverRouteView } from './DriverRouteView';
import { DriverVanSection } from './DriverVanSection';
import { DriverWorkBar } from './DriverWorkBar';
import { TransferRequestsCard } from './TransferRequestsCard';
import { BrokenVehicleView } from './breakdown/BrokenVehicleView';
import { RescueCard } from './breakdown/RescueCard';
import { ReturningUnsafe } from './breakdown/ReturningUnsafe';

/**
 * «Hozir» — haydovchining ish ekrani, BITTA savol: hozir nima qilaman?
 * Tepada ixcham ish qatori (amallar «⋯» ortida), keyin hozirgi ish va uning
 * asosiy tugmasi — birinchi ekranda; ostida bugungi reysning qolgani va
 * «Bugun olib kelinadi». Ilgari to'rt raqam, besh bosqichli chiziq va uch
 * tab asosiy tugmani ekrandan pastga surardi (foydalanuvchi: «haydovchilar
 * chalkashib ketadi»). Kun manzarasi «Reja» da, kun xulosasi Bosh sahifada.
 */
export function DriverNowView() {
  const { t } = useTranslation();
  const summary = useTasksSummary().data;
  const route = useDriverRoute().data;
  const setFull = useSetDriverVanFull();
  const van = driverVanCounts(summary?.driverStages);
  const [vanOpen, setVanOpen] = useState(false);
  const trip = useDriverTrip().data;
  const breakdown = useMyBreakdown().data;
  const fault = breakdown?.fault ?? null;
  // To'xtash va sexga qaytish — holatning o'z rasmi (sabab bo'yicha). Matn va
  // tugmalar yuqoridagi ish qatorida; rasm faqat vaziyatni ko'rsatadi.
  const tripScene: SceneName | null = trip?.trip?.pause
    ? pauseScene(trip.trip.pause.reason)
    : trip?.mode === 'returning'
      ? 'returning'
      : null;

  const header = (
    <PageHeader
      title={t('tasks.driver.nowScreen.title')}
      description={t('tasks.driver.nowScreen.description')}
      icon={Navigation}
      help={(compact) => <DriverGuideButton compact={compact} />}
    />
  );
  // Yo'lda qolgan haydovchiga reys va tugmalar kerak emas: kim kelyapti va
  // nima uning hisobida. «Tsexga qayting» deyilgan bo'lsa u hali yuradi.
  if (fault && fault.decision !== 'return') {
    return (
      <div className="space-y-4">
        {header}
        <BrokenVehicleView fault={fault} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {header}
      <DriverWorkBar />
      {fault ? <ReturningUnsafe fault={fault} /> : null}
      {(breakdown?.incoming ?? []).map((c) => (
        <RescueCard key={c.faultId} cargo={c} />
      ))}
      {tripScene ? (
        <div className="flex justify-center rounded-xl bg-card px-4 py-2 shadow-[var(--shadow-card)]">
          <SceneIllustration key={tripScene} scene={tripScene} className="max-w-[220px]" />
        </div>
      ) : null}
      <TransferRequestsCard />
      {route?.vanFull || route?.skippedLoad ? (
        <InfoCallout tone="warning">
          <span className="flex flex-wrap items-center justify-between gap-2">
            {t(route.vanFull ? 'tasks.driver.nowScreen.vanFullBanner' : 'tasks.driver.nowScreen.skipLoadBanner', {
              count: route.leftAtWorkshop ?? 0,
            })}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={setFull.isPending}
              onClick={() => setFull.mutate({ full: false })}
            >
              {t('tasks.driver.nowScreen.vanFullUndo')}
            </Button>
          </span>
        </InfoCallout>
      ) : null}
      <DriverRouteView view="work" />
      {/* Mashinadagi inventar — alohida tab emas: kerak bo'lganda ochiladi
          (sexga topshirilgan, qabul kutayotganini bekor qilish ham shu yerda). */}
      {van.total > 0 ? (
        <div className="space-y-3">
          <button
            type="button"
            aria-expanded={vanOpen}
            onClick={() => setVanOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-left text-sm font-medium dark:border-white/15"
          >
            <Truck className="size-4 shrink-0 text-primary" />
            <span className="min-w-0 flex-1">{t('tasks.driver.nowScreen.vanLink', { count: van.total })}</span>
            <ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform', vanOpen && 'rotate-180')} />
          </button>
          {vanOpen ? <DriverVanSection /> : null}
        </div>
      ) : null}
    </div>
  );
}
