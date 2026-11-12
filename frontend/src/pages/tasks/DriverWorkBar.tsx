import { useState } from 'react';
import { ChevronUp, MoreHorizontal, Power } from 'lucide-react';
import { HintTooltip } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MyVehicleStrip } from '@/components/vehicles/MyVehicleStrip';
import { PlateNumber } from '@/components/vehicles/PlateNumber';
import { useTranslation } from '@/i18n';
import { formatTimeOf } from '@/modules/attendance';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { useMyVehicle } from '@/modules/driver-tracking';
import { useDriverTrip } from '@/modules/orders/hooks/useDriverTrip';
import { shouldShowDriverTripBar } from '@/modules/orders/utils/driver-trip';
import { businessClock } from '@/modules/orders/utils/time-window';
import { DriverDutyRow } from './DriverDutyRow';
import { DriverTripBar } from './DriverTripBar';

/**
 * «Hozir» tepasidagi BITTA qator: ish kuni, mashina va yo'l holati. Oddiy
 * ish paytida ixcham — haydovchining asosiy ishi (mijoz kartasi) birinchi
 * ekranga sig'sin; «Oxirgi buyurtmalar», «To'xtash», «Sexga qaytaman»,
 * mashina va «Ishni tugatish» — «⋯» ortida. Ilgari ular sakkizta tugma
 * bo'lib mijoz kartasini ekrandan pastga surardi.
 *
 * Qachon to'liq ochiq turadi (amal kutilyapti): ish boshlanmagan, to'xtashda,
 * sexga qaytyapti, mashina so'rovi bor yoki kechadan mashinada gilam qolgan.
 */
export function DriverWorkBar() {
  const { t } = useTranslation();
  const duty = useMyDuty().data;
  const trip = useDriverTrip().data;
  const vehicle = useMyVehicle(true).data;
  const [open, setOpen] = useState(false);
  const dutyActive = isDutyActive(duty);
  const showTripBar = !!trip && shouldShowDriverTripBar({ dutyActive, hasTrip: !!trip.trip });

  const full = (
    <MyVehicleStrip header={<DriverDutyRow />}>
      {showTripBar ? <DriverTripBar embedded /> : null}
    </MyVehicleStrip>
  );
  if (!duty) return null;

  const needsAction =
    !dutyActive ||
    !duty.startedAt ||
    trip?.mode === 'paused' ||
    trip?.mode === 'returning' ||
    !!vehicle?.outgoing ||
    (vehicle?.incoming?.length ?? 0) > 0 ||
    duty.vanOrders.some((o) => o.overnight);
  if (needsAction) return full;

  const inLast = !!duty.lastOrdersAt;
  const car = vehicle?.current ?? null;
  const onRoad = !!trip?.trip;
  const title = inLast
    ? duty.openOrders > 0
      ? t('dispatch.duty.lastOrdersOn', { count: duty.openOrders })
      : t('dispatch.duty.lastOrdersEmpty')
    : t('dispatch.duty.working', { time: formatTimeOf(duty.startedAt) });
  const road = onRoad
    ? t('tasks.driver.trip.onTrip', { time: businessClock(new Date(trip!.trip!.startedAt)) })
    : t('tasks.driver.trip.notStarted');

  // Ochiq — to'liq panel (ish kuni, mashina, yo'l amallari) va «Yig'ish»;
  // ixcham qator takrorlanmaydi.
  if (open) {
    return (
      <div className="space-y-1">
        {full}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-full text-muted-foreground"
          aria-expanded
          onClick={() => setOpen(false)}
        >
          <ChevronUp className="size-4" />
          {t('tasks.driver.nowScreen.hideActions')}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Card className="flex items-center gap-3 px-4 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <Power className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{title}</span>
          <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="truncate">{road}</span>
            {car ? (
              <span className="inline-flex items-center gap-1.5">
                · {car.name}
                <PlateNumber value={car.plateNumber} />
              </span>
            ) : null}
          </span>
        </span>
        <HintTooltip label={t('tasks.driver.nowScreen.moreActions')}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            aria-expanded={false}
            aria-label={t('tasks.driver.nowScreen.moreActions')}
            onClick={() => setOpen(true)}
          >
            <MoreHorizontal className="size-4" />
          </Button>
        </HintTooltip>
      </Card>
    </div>
  );
}
