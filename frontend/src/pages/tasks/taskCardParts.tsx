import { useCallback } from 'react';
import { useForm, FormProvider } from 'react-hook-form';
import {
  RefreshCw,
  CheckCircle2,
  Zap,
  Clock,
  TriangleAlert,
  Camera,
  type LucideIcon,
} from 'lucide-react';
import {
  type DriverTask,
  type DriverTaskItem,
  type QueueItem,
} from '@/modules/orders';
import { Button } from '@/components/ui/button';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { ElapsedTimeText } from '@/components/common';
import { resolveItemProcessMinutes } from '@/lib/stage-duration';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PendingPaymentBannerLines } from '@/components/orders/PendingPaymentBreakdown';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import { useUpdateCustomerLocation } from '@/modules/customers';
import { formatMoney, formatMeasureValue, formatSqMeterLabel } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

/** Buyum yuvish bosqichidan o'tgan (qayta yuvib bo'lingan) holatlar. */
export const REWASHED_STATUSES = [
  'washed',
  'packaging',
  'packaged',
  'pending_storage',
  'in_storage',
  'ready_for_delivery',
  'out_for_delivery',
  'completed',
];

export function RewashBadge({
  className,
  itemStatus,
}: {
  className?: string;
  itemStatus?: string;
}) {
  const { t } = useTranslation();
  // Allaqachon qayta yuvilgan bo'lsa "Qayta yuvilgan", hali navbatda/yuvilayotgan
  // bo'lsa "Qayta yuvish".
  const rewashed = !!itemStatus && REWASHED_STATUSES.includes(itemStatus);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800 dark:bg-orange-900/40 dark:text-orange-200 ${className ?? ''}`}
    >
      <RefreshCw className="size-3" />
      {rewashed ? t('tasks.fields.rewashed') : t('tasks.fields.rewash')}
    </span>
  );
}

/**
 * "Bajarilgan" tarixidagi yozuv belgisi:
 * - counted — ish KPI'ga hisoblandi.
 * - returned — buyum qayta yuvishga qaytgan; ish ko'rinadi, lekin KPI'ga hisoblanmadi.
 */
export function WorkLogBadge({ status }: { status: 'counted' | 'returned' }) {
  const { t } = useTranslation();
  if (status === 'returned') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
        <RefreshCw className="size-3" />
        {t('tasks.workLog.returned')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">
      <CheckCircle2 className="size-3" />
      {t('tasks.workLog.counted')}
    </span>
  );
}

/**
 * Yuvuvchi uchun: buyum qayta yuvishga TUSHDI (yana yuvish kerak).
 * `attempt` — necha-marta qaytgani (rewashCount); 1 dan katta bo'lsa ko'rsatiladi.
 */
export function RewashBanner({
  requestedByName,
  requestedByRole,
  attempt,
}: {
  requestedByName?: string | null;
  requestedByRole?: string | null;
  attempt?: number;
}) {
  const { t } = useTranslation();
  const name = requestedByName?.trim();
  let who: string;
  if (requestedByRole === 'driver') {
    who = name
      ? t('tasks.queue.rewashBannerByDriver', { name })
      : t('tasks.queue.rewashBannerFallback');
  } else if (requestedByRole === 'packager') {
    who = name
      ? t('tasks.queue.rewashBannerByPackager', { name })
      : t('tasks.queue.rewashBannerFallback');
  } else {
    who = name
      ? t('tasks.queue.rewashBannerByPerson', { name })
      : t('tasks.queue.rewashBannerFallback');
  }
  return (
    <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-900 dark:border-orange-800/50 dark:bg-orange-950/40 dark:text-orange-100">
      <RefreshCw className="mt-0.5 size-4 shrink-0" />
      <div className="space-y-0.5">
        <p className="font-semibold">
          {attempt && attempt > 1
            ? t('tasks.queue.toRewashTitleN', { count: attempt })
            : t('tasks.queue.toRewashTitle')}
        </p>
        <p className="text-xs opacity-90">{who}</p>
      </div>
    </div>
  );
}

/**
 * Qadoqlovchi uchun: buyum allaqachon QAYTA YUVILGAN (diqqat bilan tekshir).
 * `washCount` — jami necha marta yuvilgani.
 */
export function RewashedBanner({ washCount }: { washCount: number }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100">
      <RefreshCw className="mt-0.5 size-4 shrink-0" />
      <p className="font-medium">
        {washCount > 1
          ? t('tasks.queue.rewashedNote', { count: washCount })
          : t('tasks.queue.rewashedNoteSimple')}
      </p>
    </div>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const { t } = useTranslation();
  if (priority !== 'express') return null;
  return (
    <Badge variant="warning" className="gap-1">
      <Zap className="size-3" />
      {t('orderPriority.express')}
    </Badge>
  );
}

export function InfoRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: LucideIcon;
}) {
  if (!value || value === '—') return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm">
      <span className="inline-flex items-center gap-1.5 text-muted-foreground">
        {Icon && <Icon className="size-3.5 shrink-0" />}
        {label}:
      </span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

export function formatItemMeasure(
  item: DriverTaskItem | QueueItem,
  t: (key: string, params?: Record<string, string | number>) => string,
) {
  if (item.unitType === 'piece') {
    return t('tasks.fields.pieceCount', { count: item.quantity ?? 1 });
  }
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : t('tasks.fields.measurePending');
  }
  const label = formatSqMeterLabel({
    width: item.width,
    length: item.length,
    area: item.area,
  });
  return label || t('tasks.fields.measurePending');
}

export function ItemsSummary({
  items,
  showStatus = false,
}: {
  items: DriverTaskItem[];
  showStatus?: boolean;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();

  if (!items.length) return null;

  return (
    <div className="rounded-lg border bg-muted/30 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('tasks.fields.items')} ({items.length})
      </p>
      <ul className="space-y-2">
        {items.map((item) => {
          const process = resolveItemProcessMinutes(item);
          return (
          <li
            key={item.id}
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            <span>
              <span className="font-mono text-xs text-muted-foreground">{item.shortId}</span>
              {' · '}
              {item.serviceName}
              {' · '}
              <span className="text-muted-foreground">{formatItemMeasure(item, t)}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {showStatus && process.minutes != null && process.kind ? (
                <ElapsedTimeText
                  completedMinutes={process.minutes}
                  context={process.kind}
                />
              ) : null}
              {showStatus && (
                <StatusBadge status={item.itemStatus} labels={orderStatus} />
              )}
            </div>
          </li>
        );
        })}
      </ul>
    </div>
  );
}

export function isDeliveryCompleted(task: DriverTask) {
  return (
    task.items.length > 0 &&
    task.items.every((item) => item.itemStatus === 'completed')
  );
}

export function getDriverTaskStatusKey(
  task: DriverTask,
  phase: 'pickup' | 'delivery',
  stage?: string,
): string {
  if (phase === 'pickup') {
    if (stage === 'picked_up') return 'driver_pickup_done';
    if (task.status === 'in_transit') return 'driver_pickup_en_route';
    return 'driver_pickup_pending';
  }
  if (task.status === 'ready_for_delivery') return 'driver_delivery_scheduled';
  if (isDeliveryCompleted(task) || stage === 'delivered') return 'driver_delivery_done';
  if (task.status === 'out_for_delivery') return 'driver_delivery_en_route';
  return task.status;
}

export function DriverAssignmentHint({
  task,
  phase,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();

  if (phase === 'pickup' && task.status === 'pending') {
    return (
      <p className="text-sm text-muted-foreground">
        {task.isAssignedToMe
          ? t('tasks.driver.assignedToMe')
          : task.driverId
            ? t('tasks.driver.assignedOther')
            : t('tasks.driver.openPool')}
      </p>
    );
  }

  if (phase === 'delivery' && task.status === 'ready_for_delivery') {
    return (
      <p className="text-sm text-muted-foreground">
        {task.isAssignedToMe
          ? t('tasks.driver.assignedToMe')
          : task.deliveryDriverId
            ? t('tasks.driver.assignedOther')
            : t('tasks.driver.openPool')}
      </p>
    );
  }

  return null;
}

export function DeliveredBanner({
  pendingCashAmount = 0,
  pendingClickAmount = 0,
  pendingTerminalAmount = 0,
  debtRemaining = 0,
}: {
  pendingCashAmount?: number;
  pendingClickAmount?: number;
  pendingTerminalAmount?: number;
  /** Mijozning qolgan qarzi (haydovchiga aloqasi yo'q — faqat ma'lumot uchun). */
  debtRemaining?: number;
}) {
  const { t } = useTranslation();
  const hasPending =
    pendingCashAmount > 0 || pendingClickAmount > 0 || pendingTerminalAmount > 0;

  // 1) Kassada tasdiq kutayotgan to'lovlar (naqd, click, terminal — alohida).
  // Bu haydovchi majburiyati; pastda haqiqiy mijoz qarzi bo'lsa — alohida ko'rsatiladi.
  if (hasPending) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100">
        <Clock className="mt-0.5 size-4 shrink-0" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-medium">{t('tasks.driver.deliveredPendingTitle')}</p>
          <PendingPaymentBannerLines
            amounts={{
              cash: pendingCashAmount,
              click: pendingClickAmount,
              terminal: pendingTerminalAmount,
            }}
          />
          <p className="text-xs text-amber-600/90 dark:text-amber-300/80">
            {t('tasks.driver.deliveredPendingHint')}
          </p>
          {debtRemaining > 0 && (
            <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
              {t('tasks.driver.deliveredDebtDesc', {
                amount: formatMoney(String(debtRemaining)),
              })}
            </p>
          )}
        </div>
      </div>
    );
  }

  // 2) Haydovchi vazifasi tugadi, lekin mijoz qarzi qolgan.
  if (debtRemaining > 0) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-foreground">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div>
          <p className="font-medium">{t('tasks.driver.deliveredDebtTitle')}</p>
          <p className="text-muted-foreground">
            {t('tasks.driver.deliveredDebtDesc', {
              amount: formatMoney(String(debtRemaining)),
            })}
          </p>
        </div>
      </div>
    );
  }

  // 3) Hammasi tasdiqlangan va qarz yo'q.
  return (
    <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-100">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
      <div>
        <p className="font-medium">{t('tasks.driver.deliveredPaidTitle')}</p>
        <p className="text-emerald-700 dark:text-emerald-300">{t('tasks.driver.deliveredPaidDesc')}</p>
      </div>
    </div>
  );
}

export function pickupItemMeasure(item: DriverTaskItem): string | null {
  if (item.unitType === 'kg') {
    const kg = formatMeasureValue(item.area);
    return kg ? `${kg} kg` : null;
  }
  const label = formatSqMeterLabel({
    width: item.width,
    length: item.length,
    area: item.area,
  });
  if (label) return label;
  const areaOnly = formatMeasureValue(item.area);
  return areaOnly ? `${areaOnly} m²` : null;
}

/** Saqlangan olib-kelish buyumi qatori — nuqson isbotini biriktirish tugmasi bilan. */
export function PickupItemRow({
  item,
  onEvidence,
}: {
  item: DriverTaskItem;
  onEvidence: () => void;
}) {
  const { t } = useTranslation();
  const hasEvidence = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
  const measure = pickupItemMeasure(item);
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <span className="shrink-0 rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
        {item.shortId}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.serviceName}</p>
        {measure && <p className="text-xs text-muted-foreground">{measure}</p>}
      </div>
      <Button
        size="sm"
        variant={hasEvidence ? 'secondary' : 'outline'}
        className="shrink-0"
        onClick={onEvidence}
      >
        {hasEvidence ? (
          <TriangleAlert className="size-3.5 text-amber-600" />
        ) : (
          <Camera className="size-3.5" />
        )}
        {hasEvidence ? t('tasks.driver.defectAttached') : t('tasks.driver.addDefect')}
      </Button>
    </div>
  );
}

type LocationFormValues = {
  address: string;
  locationLat: number | undefined;
  locationLng: number | undefined;
};

export function DriverLocationDialog({
  open,
  onOpenChange,
  customerId,
  defaultAddress,
  defaultLat,
  defaultLng,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  defaultAddress: string;
  defaultLat?: number;
  defaultLng?: number;
}) {
  const { t } = useTranslation();
  const updateLocation = useUpdateCustomerLocation(customerId);

  const locationForm = useForm<LocationFormValues>({
    defaultValues: { address: defaultAddress, locationLat: defaultLat, locationLng: defaultLng },
  });

  const handleOpen = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) {
        locationForm.reset({ address: defaultAddress, locationLat: defaultLat, locationLng: defaultLng });
      }
      onOpenChange(nextOpen);
    },
    [locationForm, onOpenChange, defaultAddress, defaultLat, defaultLng],
  );

  const onSubmit = (data: LocationFormValues) => {
    updateLocation.mutate(
      {
        address: data.address?.trim() || undefined,
        locationLat: data.locationLat,
        locationLng: data.locationLng,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={handleOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('tasks.driver.updateLocationTitle')}</DialogTitle>
          <DialogDescription>{t('tasks.driver.updateLocationDesc')}</DialogDescription>
        </DialogHeader>
        <FormProvider {...locationForm}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void locationForm.handleSubmit(onSubmit)();
            }}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            <DialogBody className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-muted-foreground">
                  {t('common.fields.address')}
                </label>
                <Input
                  {...locationForm.register('address')}
                  placeholder={t('common.fields.address')}
                />
              </div>
              <CustomerLocationPicker<LocationFormValues>
                latName="locationLat"
                lngName="locationLng"
                addressName="address"
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.actions.cancel')}
              </Button>
              <Button type="submit" disabled={updateLocation.isPending}>
                {t('common.actions.save')}
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </Dialog>
  );
}
