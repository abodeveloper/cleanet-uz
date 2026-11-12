import { useState } from 'react';
import { ChevronDown, Navigation, Truck } from 'lucide-react';
import { InfoCallout, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useTasksSummary } from '@/modules/orders';
import { useDriverRoute, useSetDriverVanFull } from '@/modules/orders/hooks/useDriverRoute';
import { driverVanCounts } from '@/modules/orders/utils/driver-now';
import { DriverRouteView } from './DriverRouteView';
import { DriverVanSection } from './DriverVanSection';
import { DriverWorkBar } from './DriverWorkBar';
import { TransferRequestsCard } from './TransferRequestsCard';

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

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('tasks.driver.nowScreen.title')}
        description={t('tasks.driver.nowScreen.description')}
        icon={Navigation}
      />
      <DriverWorkBar />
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
