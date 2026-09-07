import { useCallback, Children, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useForm, FormProvider } from 'react-hook-form';
import {
  RefreshCw,
  CheckCircle2,
  Zap,
  Clock,
  TriangleAlert,
  Camera,
  User,
  Phone,
  Users,
  UserCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { type DriverTask, type DriverTaskItem, formatShortId } from '@/modules/orders';
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
} from '@/modules/orders/utils/physical-locations';
import { Button } from '@/components/ui/button';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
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
import { DefectView } from '@/components/orders/DefectView';
import {
  ItemLineTotalDisplay,
  ItemPriceDisplay,
} from '@/components/orders/ItemPriceDisplay';
import { formatRewashDisplay } from '@/modules/orders/format-rewash';
import { CustomerLocationPicker } from '@/components/customers/CustomerLocationPicker';
import { useUpdateCustomerLocation } from '@/modules/customers';
import { cn, formatMoney } from '@/lib/utils';
import { surfaceInsetPanel, surfaceOrange, surfaceWarning } from '@/lib/semantic-surfaces';
import { formatPhoneOrDash, normalizePhone } from '@/lib/phone';
import {
  REWASHED_STATUSES,
  formatItemMeasure,
  pickupItemMeasure,
  readyItemLineTotal,
  taskItemPricedService,
  type TaskCardPricedItem,
} from './task-card.utils';
import {
  isPricePending,
  type ServicePriceOverride,
} from '@/lib/order-pricing';
import {
  computeOrderDiscountBreakdown,
  resolveOrderDiscountInputs,
} from '@/lib/order-discount';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useNow } from '@/hooks/useNow';
import { formatElapsedSince } from '@/lib/stage-duration';
import {
  elapsedStuckLevel,
  elapsedTitleKey,
  resolveElapsedMinutes,
  type ElapsedContext,
} from '@/components/common/ElapsedTimeBadge';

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
      className={`inline-flex items-center gap-1 rounded-full border border-orange-200/90 bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-800 dark:border-orange-400/40 dark:bg-black/35 dark:text-orange-200 ${className ?? ''}`}
    >
      <RefreshCw className="size-3" />
      {rewashed ? t('tasks.fields.rewashed') : t('tasks.fields.rewash')}
    </span>
  );
}

/**
 * "Bajarilgan" tarixidagi yozuv belgisi:
 * - counted — ish hisoblandi (ulushga kirdi).
 * - returned — ish hisoblanmadi — qayta yuvishga tushdi.
 */
export function WorkLogBadge({ status }: { status: 'counted' | 'returned' }) {
  const { t } = useTranslation();
  if (status === 'returned') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/90 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-400/40 dark:bg-black/35 dark:text-amber-200">
        <RefreshCw className="size-3" />
        {t('tasks.workLog.returned')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/90 bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-400/40 dark:bg-black/35 dark:text-emerald-200">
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
    <div className={surfaceOrange('flex items-start gap-2 px-3 py-2 text-sm')}>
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
    <div className={surfaceWarning('flex items-start gap-2 px-3 py-2 text-sm')}>
      <RefreshCw className="mt-0.5 size-4 shrink-0" />
      <p className="font-medium">
        {washCount > 1
          ? t('tasks.queue.rewashedNote', { count: washCount })
          : t('tasks.queue.rewashedNoteSimple')}
      </p>
    </div>
  );
}

/**
 * Buyurtma belgilari: ⚠️ Shoshilinch va ⚡ Tezkor.
 *
 * Ikkalasi MUSTAQIL — standart buyurtma ham shoshilinch bo'lishi mumkin,
 * tezkor buyurtma ham. Shuning uchun ikkita alohida badge chiqadi, biri
 * ikkinchisini yashirmaydi.
 *
 * Vazifa kartalarida `OrderHighlightStrip` shoshilinchni ko'rsatadi —
 * u yerda `hideUrgent` bering, faqat Tezkor badge qolsin.
 */
export function OrderBadges({
  orderType,
  isUrgent,
  reason,
  status,
  hideUrgent = false,
}: {
  orderType?: string | null;
  isUrgent?: boolean | null;
  reason?: string | null;
  status?: string | null;
  /** Strip allaqachon shoshilinchni aytganda badge'ni takrorlamaslik. */
  hideUrgent?: boolean;
}) {
  const { t } = useTranslation();
  const isExpress = orderType === 'express';
  const showUrgent = Boolean(isUrgent) && !hideUrgent;
  if (!showUrgent && !isExpress) return null;
  const isCancelled = status === 'cancelled';
  const muted = isCancelled ? 'text-muted-foreground' : undefined;

  return (
    <>
      {showUrgent ? (
        <Badge
          variant={isCancelled ? 'outline' : 'danger'}
          className={cn('min-w-0 max-w-full gap-1', isCancelled && 'text-muted-foreground')}
          title={reason?.trim() || undefined}
        >
          <TriangleAlert className={cn('size-3 shrink-0', muted)} />
          <span className="truncate">
            {t('orderUrgent.badge')}
            {reason?.trim() ? ` — ${reason.trim()}` : ''}
          </span>
        </Badge>
      ) : null}
      {isExpress ? (
        <Badge
          variant={isCancelled ? 'outline' : 'warning'}
          className={cn('min-w-0 max-w-full gap-1', isCancelled && 'text-muted-foreground')}
        >
          <Zap className={cn('size-3 shrink-0', muted)} />
          <span className="truncate">{t('orderType.express')}</span>
        </Badge>
      ) : null}
    </>
  );
}

export type InfoIconTone =
  | 'neutral'
  | 'blue'
  | 'amber'
  | 'green'
  | 'purple'
  | 'orange'
  | 'rose';

const INFO_ICON_TONES: Record<InfoIconTone, string> = {
  neutral:
    'bg-muted text-muted-foreground dark:border dark:border-white/10 dark:bg-black/30',
  blue: 'bg-sky-100 text-sky-700 dark:border dark:border-sky-400/35 dark:bg-black/35 dark:text-sky-300',
  amber:
    'bg-amber-100 text-amber-700 dark:border dark:border-amber-400/35 dark:bg-black/35 dark:text-amber-300',
  green:
    'bg-emerald-100 text-emerald-700 dark:border dark:border-emerald-400/35 dark:bg-black/35 dark:text-emerald-300',
  purple:
    'bg-violet-100 text-violet-700 dark:border dark:border-violet-400/35 dark:bg-black/35 dark:text-violet-300',
  orange:
    'bg-orange-100 text-orange-700 dark:border dark:border-orange-400/35 dark:bg-black/35 dark:text-orange-300',
  rose: 'bg-rose-100 text-rose-700 dark:border dark:border-rose-400/35 dark:bg-black/35 dark:text-rose-300',
};

/** Vazifa kartasidagi bitta ma'lumot qatori — ikonka rangli o'ramda, yorliq va qiymat ustma-ust. */
export function InfoRow({
  label,
  value,
  hint,
  icon: Icon,
  iconTone = 'neutral',
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: LucideIcon;
  iconTone?: InfoIconTone;
}) {
  if (!value || value === '—') return null;
  return (
    <div className="flex items-start gap-3 px-3 py-2.5">
      {Icon ? (
        <div
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg',
            INFO_ICON_TONES[iconTone],
          )}
        >
          <Icon className="size-4" />
        </div>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-xs leading-snug text-muted-foreground">{label}</p>
        <div className="mt-0.5 text-sm font-medium leading-snug">{value}</div>
        {hint ? (
          <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Sexdan berish duali — ikki tomon holati.
 * Bir tomon bosilganda ikkinchi tomonga aniq ishora.
 */
export function WorkshopDispatchProgress({
  staffDone,
  driverDone,
  hint,
  className,
}: {
  staffDone: boolean;
  driverDone: boolean;
  hint?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const waitingOnStaff = driverDone && !staffDone;
  const waitingOnDriver = staffDone && !driverDone;
  return (
    <div
      className={cn(
        'rounded-xl border px-3 py-2.5',
        waitingOnStaff
          ? 'border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-50'
          : waitingOnDriver
            ? 'border-sky-300/80 bg-sky-50 text-sky-950 dark:border-sky-700/50 dark:bg-sky-950/40 dark:text-sky-50'
            : 'border-border/70 bg-muted/40',
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <DispatchStep
          done={staffDone}
          label={t('tasks.dispatch.staffStep')}
        />
        <div className="h-px flex-1 bg-border/80" aria-hidden />
        <DispatchStep
          done={driverDone}
          label={t('tasks.dispatch.driverStep')}
        />
      </div>
      {hint ? (
        <p
          className={cn(
            'mt-2 text-xs leading-snug',
            waitingOnStaff || waitingOnDriver
              ? 'font-medium'
              : 'text-muted-foreground',
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function DispatchStep({ done, label }: { done: boolean; label: string }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full',
          done
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            : 'bg-muted text-muted-foreground',
        )}
      >
        {done ? (
          <CheckCircle2 className="size-3.5" />
        ) : (
          <Clock className="size-3.5" />
        )}
      </span>
      <span
        className={cn(
          'truncate text-xs font-medium',
          done ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
    </div>
  );
}

/** Bir nechta InfoRow ni bitta ko'rinishli blokda guruhlaydi. */
export function InfoPanel({ children }: { children: React.ReactNode }) {
  const items = Children.toArray(children).filter(Boolean);
  if (items.length === 0) return null;
  return (
    <div className={surfaceInsetPanel('divide-y divide-border/50 overflow-hidden')}>
      {items}
    </div>
  );
}

/** Faol bosqichdagi o'tgan vaqt — InfoPanel ichida (sarlavhadagi badge o'rniga). */
export function TaskCardElapsedRow({
  startedAt,
  elapsedMinutes,
  context = 'generic',
}: {
  startedAt?: string | null;
  elapsedMinutes?: number | null;
  context?: ElapsedContext;
}) {
  const { t } = useTranslation();
  const now = useNow(Boolean(startedAt));
  const minutes = useMemo(
    () =>
      resolveElapsedMinutes({
        startedAt,
        elapsedMinutes,
        mode: 'elapsed',
        nowMs: now,
      }),
    [startedAt, elapsedMinutes, now],
  );

  if (minutes == null) return null;

  const level = elapsedStuckLevel(minutes);
  const iconTone: InfoIconTone =
    level === 'stuck' ? 'rose' : level === 'warn' ? 'amber' : 'neutral';

  return (
    <InfoRow
      icon={Clock}
      iconTone={iconTone}
      label={t(elapsedTitleKey(context))}
      value={formatElapsedSince(minutes, t)}
    />
  );
}

/** Xizmat nomi va o'lchov birligi (masalan «Gilam yuvish» + «m²»). */
export function TaskCardSubject({
  serviceName,
  unitLabel,
  className,
}: {
  serviceName: string;
  unitLabel?: string | null;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <p className="text-base font-semibold leading-snug tracking-tight text-foreground">
        {serviceName}
      </p>
      {unitLabel ? (
        <span className="inline-flex shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
          {unitLabel}
        </span>
      ) : null}
    </div>
  );
}

/** Buyurtma raqami va mijoz (masalan «#18 · Sardor Rahimov»). */
export function TaskCardOrderRef({
  orderNumber,
  customerName,
  orderHref,
  className,
}: {
  orderNumber: string | number;
  customerName: string;
  orderHref?: string;
  className?: string;
}) {
  const orderBadge = (
    <span className="inline-flex shrink-0 rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
      #{orderNumber}
    </span>
  );

  return (
    <div className={cn('flex flex-wrap items-center gap-2.5', className)}>
      {orderHref ? (
        <Link
          to={orderHref}
          className="rounded-sm hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {orderBadge}
        </Link>
      ) : (
        orderBadge
      )}
      <span
        className="hidden h-3.5 w-px shrink-0 bg-border/70 sm:block"
        aria-hidden
      />
      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm">
        <User className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium text-foreground">{customerName}</span>
      </span>
    </div>
  );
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
    <div className="overflow-hidden rounded-xl border bg-muted/20">
      <div className="border-b border-border/50 px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t('tasks.fields.items')} ({items.length})
        </p>
      </div>
      <ul className="divide-y divide-border/50">
        {items.map((item) => (
          <li key={item.id} className="flex items-start gap-3 px-3 py-2.5">
            <span className="inline-flex shrink-0 rounded-md border border-border/70 bg-muted/60 px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
              {formatShortId(item.shortId)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium leading-snug">
                {item.serviceName ?? '—'}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {formatItemMeasure(item, t)}
              </p>
            </div>
            {showStatus ? (
              <StatusBadge status={item.itemStatus} labels={orderStatus} />
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Tayyor buyurtma / ombor kartalaridagi qadoqlangan buyumlar jadvali. */
export function ReadyOrderItemsSummary({
  items,
  title,
  servicePriceOverrides,
  renderRowActions,
  footer,
  showLocations = true,
}: {
  items: (TaskCardPricedItem & {
    id: string;
    shortId: string;
    itemStatus: string;
    serviceName: string;
    width?: string | null;
    length?: string | null;
    rackNumber?: string | null;
    dryingLocation?: string | null;
    intakeLocation?: string | null;
    defectPhotos?: string[] | null;
    defectNote?: string | null;
  })[];
  title: string;
  servicePriceOverrides?: ServicePriceOverride[] | null;
  renderRowActions?: (itemId: string) => ReactNode;
  footer?: ReactNode;
  /** Sex javoni/joyi — joyida yuvishda ko‘rsatilmaydi. */
  showLocations?: boolean;
}) {
  const { t } = useTranslation();

  if (!items.length) return null;

  const hasLocation =
    showLocations &&
    items.some(
      (item) =>
        collectItemPhysicalLocations(item, { itemStatus: item.itemStatus })
          .length > 0,
    );
  const hasActions = Boolean(renderRowActions);
  const showEvidenceCol = items.some(
    (item) => (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote,
  );

  return (
    <div className="overflow-hidden rounded-xl border bg-muted/20">
      <div className="border-b border-border/50 px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title} ({items.length})
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b border-border/50 bg-muted/30 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">{t('common.fields.id')}</th>
              <th className="px-3 py-2 font-medium">{t('common.fields.service')}</th>
              <th className="px-3 py-2 font-medium">
                {t('createOrder.fields.measure')}
              </th>
              <th className="px-3 py-2 font-medium">
                {t('orderDetail.fields.unitPrice')}
              </th>
              <th className="px-3 py-2 text-right font-medium">
                {t('orderDetail.fields.lineTotal')}
              </th>
              {hasLocation ? (
                <th className="px-3 py-2 font-medium">
                  {t('orderDetail.fields.physicalLocations')}
                </th>
              ) : null}
              {hasActions ? <th className="px-3 py-2 font-medium" /> : null}
              {showEvidenceCol ? (
                <th className="px-3 py-2 text-right font-medium">
                  {t('orderDetail.defect.title')}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const locations = collectItemPhysicalLocations(item, {
                itemStatus: item.itemStatus,
              });
              const measure = formatItemMeasure(item, t);
              const service = taskItemPricedService(item);
              const pending = service
                ? isPricePending(
                    { area: item.area, quantity: item.quantity },
                    service,
                  )
                : false;
              const lineTotal = readyItemLineTotal(item, servicePriceOverrides);
              const locationText = locations
                .map(
                  (entry) =>
                    `${t(physicalLocationLabelKey(entry.code))}: ${entry.value}`,
                )
                .join(' · ');

              return (
                <tr
                  key={item.id}
                  className="border-b border-border/50 last:border-0"
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-foreground">
                    {formatShortId(item.shortId)}
                  </td>
                  <td className="px-3 py-2.5 font-medium">{item.serviceName}</td>
                  <td className="px-3 py-2.5 text-muted-foreground">{measure}</td>
                  <td className="px-3 py-2.5">
                    <ItemPriceDisplay
                      item={{
                        serviceId: item.serviceId,
                        unitPrice: item.unitPrice,
                        area: item.area,
                        quantity: item.quantity,
                      }}
                      service={service}
                      overrides={servicePriceOverrides}
                      pending={pending}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <ItemLineTotalDisplay amount={lineTotal} pending={pending} />
                  </td>
                  {hasLocation ? (
                    <td className="max-w-[12rem] px-3 py-2.5 text-xs text-muted-foreground">
                      {locationText || '—'}
                    </td>
                  ) : null}
                  {hasActions ? (
                    <td className="px-3 py-2.5 text-right">
                      {renderRowActions?.(item.id)}
                    </td>
                  ) : null}
                  {showEvidenceCol ? (
                    <td className="px-3 py-2.5 text-right">
                      {(item.defectPhotos?.length ?? 0) > 0 ||
                      item.defectNote ? (
                        <DefectView
                          variant="link"
                          photos={item.defectPhotos}
                          note={item.defectNote}
                        />
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

/** Buyumlar jami + chegirma + avans / to‘lanishi kerak. */
export function TaskCardPricingFooter({
  items,
  servicePriceOverrides,
  discountType,
  discountPercent,
  discountValue,
  totalAmount,
  paidAmount,
  waivedAmount,
  advanceTotal,
}: {
  items: TaskCardPricedItem[];
  servicePriceOverrides?: ServicePriceOverride[] | null;
  discountType?: string;
  discountPercent?: string | null;
  discountValue?: string | null;
  totalAmount?: string | number | null;
  paidAmount?: string | number | null;
  waivedAmount?: string | number | null;
  /** Oldindan olingan avans (to‘lov turi ADVANCE). */
  advanceTotal?: string | number | null;
}) {
  const { t } = useTranslation();
  const subtotal = items.reduce(
    (sum, item) => sum + (readyItemLineTotal(item, servicePriceOverrides) ?? 0),
    0,
  );
  const { percent, amount } = resolveOrderDiscountInputs({
    discountType,
    discountPercent,
    discountValue,
  });
  const { percentDeduction, amountDeduction, total } =
    computeOrderDiscountBreakdown(subtotal, percent, amount);
  const displayTotal =
    totalAmount != null && totalAmount !== ''
      ? Number(totalAmount)
      : total;
  const paid = Number(paidAmount ?? 0);
  const waived = Number(waivedAmount ?? 0);
  const advance = Number(advanceTotal ?? 0);
  const remaining = Number.isFinite(displayTotal)
    ? Math.max(0, displayTotal - paid - waived)
    : null;
  const showBreakdown = percent > 0 || amount > 0;
  const showAdvance = advance > 0.009;
  const otherPaid = Math.max(0, paid - advance);
  const showOtherPaid = otherPaid > 0.009;
  const showDue =
    remaining != null &&
    (showAdvance || showOtherPaid || waived > 0.009 || remaining > 0.009);

  return (
    <div className="space-y-1 border-t border-border/50 bg-muted/10 px-3 py-2.5 text-sm">
      {showBreakdown ? (
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span>{t('orderDetail.fields.subtotal')}</span>
          <span className="tabular-nums">{formatMoney(subtotal)}</span>
        </div>
      ) : null}
      {percent > 0 ? (
        <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
          <span>
            {t('orderDetail.discount.percent', { value: String(percent) })}
          </span>
          <span className="tabular-nums">
            {percentDeduction > 0.009 ? `−${formatMoney(percentDeduction)}` : '—'}
          </span>
        </div>
      ) : null}
      {amount > 0 ? (
        <div className="flex items-center justify-between gap-2 text-emerald-700 dark:text-emerald-400">
          <span>
            {t('orderDetail.discount.amount', { amount: formatMoney(amount) })}
          </span>
          <span className="tabular-nums">
            −{formatMoney(amountDeduction > 0.009 ? amountDeduction : amount)}
          </span>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-2 font-semibold">
        <span>{t('orderDetail.fields.totalAmount')}</span>
        <span className="tabular-nums">
          {Number.isFinite(displayTotal) ? formatMoney(displayTotal) : '—'}
        </span>
      </div>
      {showAdvance ? (
        <div className="flex items-center justify-between gap-2 text-sky-700 dark:text-sky-400">
          <span>{t('tasks.driver.advancePaidLabel')}</span>
          <span className="tabular-nums">−{formatMoney(advance)}</span>
        </div>
      ) : null}
      {showOtherPaid ? (
        <div className="flex items-center justify-between gap-2 text-sky-700 dark:text-sky-400">
          <span>{t('tasks.driver.alreadyPaidLabel')}</span>
          <span className="tabular-nums">−{formatMoney(otherPaid)}</span>
        </div>
      ) : null}
      {waived > 0.009 ? (
        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span>{t('common.fields.waived')}</span>
          <span className="tabular-nums">−{formatMoney(waived)}</span>
        </div>
      ) : null}
      {showDue && remaining != null ? (
        <div className="flex items-center justify-between gap-2 font-semibold text-amber-800 dark:text-amber-300">
          <span>{t('tasks.driver.amountDue')}</span>
          <span className="tabular-nums">{formatMoney(remaining)}</span>
        </div>
      ) : null}
    </div>
  );
}

/** Sexga qabul kartasidagi buyumlar jadvali (nuqson/qayta yuvish dalili bilan). */
export function IntakeItemsSummary({
  items,
  title,
  rewashCategories,
  servicePriceOverrides,
  renderRowActions,
  footer,
}: {
  items: (TaskCardPricedItem & {
    id: string;
    shortId: string;
    itemStatus: string;
    serviceName: string;
    width?: string | null;
    length?: string | null;
    isRewash?: boolean;
    defectNote?: string | null;
    defectPhotos?: string[];
    rewashReason?: string | null;
    rewashCategory?: string | null;
    rewashExtraCategories?: string[];
    rewashPhotos?: string[];
  })[];
  title: string;
  rewashCategories: Record<string, string>;
  servicePriceOverrides?: ServicePriceOverride[] | null;
  /** Mijoz olib kelganda nuqson tugmasi — haydovchi kartasidagidek. */
  renderRowActions?: (itemId: string) => ReactNode;
  footer?: ReactNode;
}) {
  const { t } = useTranslation();

  if (!items.length) return null;

  const hasActions = Boolean(renderRowActions);
  const showEvidenceCol = items.some((item) => {
    const hasDefect =
      (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
    const hasRewash =
      !!item.isRewash &&
      ((item.rewashPhotos?.length ?? 0) > 0 ||
        !!item.rewashCategory ||
        !!item.rewashReason);
    return hasDefect || hasRewash;
  });

  return (
    <div className="overflow-hidden rounded-xl border bg-muted/20">
      <div className="border-b border-border/50 px-3 py-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {title} ({items.length})
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] text-sm">
          <thead>
            <tr className="border-b border-border/50 bg-muted/30 text-left text-xs text-muted-foreground">
              <th className="px-3 py-2 font-medium">{t('common.fields.id')}</th>
              <th className="px-3 py-2 font-medium">{t('common.fields.service')}</th>
              <th className="px-3 py-2 font-medium">
                {t('createOrder.fields.measure')}
              </th>
              <th className="px-3 py-2 font-medium">
                {t('orderDetail.fields.unitPrice')}
              </th>
              <th className="px-3 py-2 text-right font-medium">
                {t('orderDetail.fields.lineTotal')}
              </th>
              {hasActions ? <th className="px-3 py-2 font-medium" /> : null}
              {showEvidenceCol ? (
                <th className="px-3 py-2 font-medium">
                  {t('orderDetail.fields.evidence')}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const measure = formatItemMeasure(item, t);
              const service = taskItemPricedService(item);
              const pending = service
                ? isPricePending(
                    { area: item.area, quantity: item.quantity },
                    service,
                  )
                : false;
              const lineTotal = readyItemLineTotal(item, servicePriceOverrides);
              const hasDefect =
                (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
              const hasRewash =
                !!item.isRewash &&
                ((item.rewashPhotos?.length ?? 0) > 0 ||
                  !!item.rewashCategory ||
                  !!item.rewashReason);

              // Buyurtmadan chiqib ketgan buyum (kelmadi / bekor qilindi) —
              // qatordan YO'QOLMAYDI, aks holda belgilagan odam «hech narsa
              // bo'lmadi» deb o'ylardi. Aksincha: ko'zga tashlanib turadi.
              const removed =
                item.itemStatus === "lost" || item.itemStatus === "cancelled";

              return (
                <tr
                  key={item.id}
                  className={cn(
                    "border-b border-border/50 last:border-0",
                    removed && "bg-destructive/5 text-muted-foreground",
                  )}
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs font-semibold text-foreground">
                    {formatShortId(item.shortId)}
                  </td>
                  <td className="px-3 py-2.5 font-medium">
                    <span className={cn(removed && "line-through")}>
                      {item.serviceName}
                    </span>
                    {removed ? (
                      <Badge variant="danger" className="ml-2 align-middle">
                        {t(
                          item.itemStatus === "lost"
                            ? "tasks.intake.notArrivedBadge"
                            : "orderDetail.itemRemoval.cancelledBadge",
                        )}
                      </Badge>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{measure}</td>
                  <td className="px-3 py-2.5">
                    <ItemPriceDisplay
                      item={{
                        serviceId: item.serviceId,
                        unitPrice: item.unitPrice,
                        area: item.area,
                        quantity: item.quantity,
                      }}
                      service={service}
                      overrides={servicePriceOverrides}
                      pending={pending}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <ItemLineTotalDisplay amount={lineTotal} pending={pending} />
                  </td>
                  {hasActions ? (
                    <td className="px-3 py-2.5">{renderRowActions?.(item.id)}</td>
                  ) : null}
                  {showEvidenceCol ? (
                    <td className="px-3 py-2.5 align-top">
                      {hasDefect || hasRewash ? (
                        <div className="space-y-2">
                          {hasDefect ? (
                            <DefectView
                              variant="cell"
                              photos={item.defectPhotos}
                              note={item.defectNote}
                            />
                          ) : null}
                          {hasRewash ? (
                            <DefectView
                              variant="cell"
                              photos={item.rewashPhotos}
                              note={formatRewashDisplay(rewashCategories, {
                                category: item.rewashCategory,
                                extraCategories: item.rewashExtraCategories,
                                note: item.rewashReason,
                              })}
                              title={t('tasks.queue.rewashReasonTitle')}
                            />
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-muted-foreground/50">—</span>
                      )}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {footer}
    </div>
  );
}

export function TaskCardPhoneRow({
  phone,
  className,
}: {
  phone?: string | null;
  className?: string;
}) {
  const { t } = useTranslation();
  const formatted = formatPhoneOrDash(phone);
  if (formatted === '—') return null;
  const tel = normalizePhone(phone ?? '');

  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-xl border border-border/60 bg-muted/20 px-3 py-2.5',
        className,
      )}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
        <Phone className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{t('common.fields.phone')}</p>
        {tel ? (
          <a
            href={`tel:${tel}`}
            className="text-sm font-semibold text-primary hover:underline"
          >
            {formatted}
          </a>
        ) : (
          <p className="text-sm font-semibold">{formatted}</p>
        )}
      </div>
    </div>
  );
}

export function DriverAssignmentHint({
  task,
  phase,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
}) {
  const { t } = useTranslation();

  type HintKind = 'pool' | 'mine' | 'other';
  let kind: HintKind | null = null;

  if (phase === 'pickup' && task.status === 'pending') {
    kind = task.isAssignedToMe ? 'mine' : task.driverId ? 'other' : 'pool';
  } else if (phase === 'delivery' && task.status === 'ready_for_delivery') {
    kind = task.isAssignedToMe
      ? 'mine'
      : task.deliveryDriverId
        ? 'other'
        : 'pool';
  }

  if (!kind) return null;

  const config: Record<
    HintKind,
    { Icon: LucideIcon; box: string; icon: string; text: string }
  > = {
    pool: {
      Icon: Users,
      box: 'border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/40 dark:text-sky-100',
      icon: 'text-sky-600 dark:text-sky-300',
      text: t('tasks.driver.openPool'),
    },
    mine: {
      Icon: UserCheck,
      box: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-100',
      icon: 'text-emerald-600 dark:text-emerald-300',
      text: t('tasks.driver.assignedToMe'),
    },
    other: {
      Icon: UserRound,
      box: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-100',
      icon: 'text-amber-600 dark:text-amber-300',
      text: t('tasks.driver.assignedOther'),
    },
  };

  const { Icon, box, icon, text } = config[kind];

  return (
    <div className={cn('flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-sm', box)}>
      <Icon className={cn('mt-0.5 size-4 shrink-0', icon)} />
      <p className="font-medium leading-snug">{text}</p>
    </div>
  );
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

/** Saqlangan olib-kelish buyumi qatori — nuqson o‘ngda, bosilsa galereya. */
export function PickupItemRow({
  item,
  onEvidence,
}: {
  item: DriverTaskItem;
  onEvidence?: () => void;
}) {
  const { t } = useTranslation();
  const hasEvidence = (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
  const measure = pickupItemMeasure(item);
  return (
    <div className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3">
      <span className="shrink-0 whitespace-nowrap rounded-md border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
        {formatShortId(item.shortId)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{item.serviceName || '—'}</p>
        {measure && <p className="text-xs text-muted-foreground">{measure}</p>}
      </div>
      {hasEvidence ? (
        <DefectView
          variant="link"
          className="sm:ml-auto"
          photos={item.defectPhotos}
          note={item.defectNote}
        />
      ) : null}
      {onEvidence ? (
        <Button
          size="sm"
          variant={hasEvidence ? 'secondary' : 'outline'}
          className="w-full shrink-0 sm:w-auto"
          onClick={onEvidence}
        >
          {hasEvidence ? (
            <TriangleAlert className="size-3.5 text-amber-600" />
          ) : (
            <Camera className="size-3.5" />
          )}
          {hasEvidence
            ? t('orderDetail.correction.editDefect')
            : t('tasks.driver.addDefect')}
        </Button>
      ) : null}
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

/** Vazifa kartasidagi forma/amal bloki — sarlavha va tartibli maydonlar. */
export function TaskCardActionPanel({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  const hasBody = Children.toArray(children).some(Boolean);

  return (
    <div className="overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm">
      <div
        className={cn(
          'bg-muted/20 px-4 py-3',
          hasBody && 'border-b border-border/50',
        )}
      >
        <p className="text-sm font-semibold leading-snug text-foreground">{title}</p>
        {description ? (
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {hasBody ? <div className="space-y-4 p-4">{children}</div> : null}
    </div>
  );
}

/** Forma maydoni — yorliq va kiritish maydoni. */
export function TaskCardFormField({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label className="block text-xs font-medium text-muted-foreground">{label}</label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** Eni × bo'yi — yuvish/qabul kartalarida o'lcham kiritish. */
export function TaskCardDimensionRow({
  widthLabel,
  lengthLabel,
  width,
  length,
  onWidthChange,
  onLengthChange,
  preview,
}: {
  widthLabel: string;
  lengthLabel: string;
  width: string;
  length: string;
  onWidthChange: (value: string) => void;
  onLengthChange: (value: string) => void;
  preview?: React.ReactNode;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-end gap-2">
        <TaskCardFormField label={widthLabel} className="min-w-0 flex-1">
          <MoneyInput
            value={width}
            onChange={onWidthChange}
            className="h-10 w-full"
          />
        </TaskCardFormField>
        <span
          className="flex h-10 shrink-0 items-center text-base font-medium text-muted-foreground"
          aria-hidden
        >
          ×
        </span>
        <TaskCardFormField label={lengthLabel} className="min-w-0 flex-1">
          <MoneyInput
            value={length}
            onChange={onLengthChange}
            className="h-10 w-full"
          />
        </TaskCardFormField>
      </div>
      {preview ? (
        <p className="rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">{preview}</p>
      ) : null}
    </div>
  );
}

/** Ichki ogohlantirish — kutilayotgan so'rovlar va hokazo. */
export function TaskCardNotice({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/50 dark:bg-amber-950/20">
      {title ? (
        <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{title}</p>
      ) : null}
      {children}
    </div>
  );
}
