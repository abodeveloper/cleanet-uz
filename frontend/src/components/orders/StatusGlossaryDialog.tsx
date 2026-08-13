import { useState } from 'react';
import { ArrowRight, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { StatusBadge } from '@/components/ui/badge';
import { IntakeIntentBadge } from '@/components/orders/IntakeIntentBadge';
import { WaiverTypeBadge } from '@/components/finance/WaiverTypeBadge';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { ORDER_STATUS_FLOW, ON_SITE_ORDER_STATUS_FLOW } from '@/lib/order-status-flow';
import { WAIVER_TYPE_IDS, type WaiverTypeId } from '@/lib/waiver-types';

export type StatusGlossaryVariant =
  | 'order'
  | 'orders'
  | 'intake'
  | 'driver'
  | 'on_site'
  | 'washer'
  | 'packager'
  | 'operator'
  | 'payment'
  | 'expense'
  | 'waiver';

type GlossaryEntry = {
  badgeStatus: string;
  label: string;
  description: string;
};

// Sexga qabul (pending_intake) alohida "Qabul qilish" sahifasida tushuntiriladi —
// bu yerda faqat ombor hold holatlari qoladi.
const STORAGE_STATUSES = ['pending_storage', 'in_storage'] as const;

// Sexga qabul niyatlari (nega buyum qaytdi) — glossariyda izohlash uchun.
const INTAKE_INTENTS: {
  key: string;
  reason: 'pickup' | 'rework' | 'not_accepted';
  disposition?: 'storage' | 'rewash' | 'reschedule' | null;
}[] = [
  { key: 'pickup', reason: 'pickup' },
  { key: 'rework', reason: 'rework' },
  { key: 'storage', reason: 'not_accepted', disposition: 'storage' },
  { key: 'reschedule', reason: 'not_accepted', disposition: 'reschedule' },
  { key: 'unknown', reason: 'not_accepted', disposition: null },
];

function buildStorageEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  return STORAGE_STATUSES.map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.order.${status}`),
  }));
}

function buildOrderEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  const flow = ORDER_STATUS_FLOW.map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.order.${status}`),
  }));
  return [...flow, ...buildStorageEntries(t, orderStatus)];
}

function buildDriverEntries(t: (key: string) => string): GlossaryEntry[] {
  const taskLabels = {
    pickupPending: t('tasks.driver.taskStatus.pickupPending'),
    pickupEnRoute: t('tasks.driver.taskStatus.pickupEnRoute'),
    pickupDone: t('tasks.driver.taskStatus.pickupDone'),
    deliveryScheduled: t('tasks.driver.taskStatus.deliveryScheduled'),
    deliveryEnRoute: t('tasks.driver.taskStatus.deliveryEnRoute'),
    deliveryDone: t('tasks.driver.taskStatus.deliveryDone'),
  };

  return [
    {
      badgeStatus: 'driver_pickup_pending',
      label: taskLabels.pickupPending,
      description: t('statusGlossary.driver.pickupPending'),
    },
    {
      badgeStatus: 'driver_pickup_en_route',
      label: taskLabels.pickupEnRoute,
      description: t('statusGlossary.driver.pickupEnRoute'),
    },
    {
      badgeStatus: 'driver_pickup_done',
      label: taskLabels.pickupDone,
      description: t('statusGlossary.driver.pickupDone'),
    },
    {
      badgeStatus: 'driver_delivery_scheduled',
      label: taskLabels.deliveryScheduled,
      description: t('statusGlossary.driver.deliveryScheduled'),
    },
    {
      badgeStatus: 'driver_delivery_en_route',
      label: taskLabels.deliveryEnRoute,
      description: t('statusGlossary.driver.deliveryEnRoute'),
    },
    {
      badgeStatus: 'driver_delivery_done',
      label: taskLabels.deliveryDone,
      description: t('statusGlossary.driver.deliveryDone'),
    },
  ];
}

function buildOnSiteEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'pending',
      label: t('orderStatusOnSite.pending'),
      description: t('statusGlossary.on_site.pending'),
    },
    {
      badgeStatus: 'in_transit',
      label: t('orderStatusOnSite.in_transit'),
      description: t('statusGlossary.on_site.in_transit'),
    },
    {
      badgeStatus: 'washing',
      label: t('orderStatusOnSite.washing'),
      description: t('statusGlossary.on_site.washing'),
    },
    {
      badgeStatus: 'completed',
      label: t('orderStatusOnSite.completed'),
      description: t('statusGlossary.on_site.completed'),
    },
  ];
}

function buildWasherEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'queued',
      label: t('tasks.queue.tabQueued'),
      description: t('statusGlossary.washer.queued'),
    },
    {
      badgeStatus: 'washing',
      label: t('tasks.queue.tabWashing'),
      description: t('statusGlossary.washer.washing'),
    },
    {
      badgeStatus: 'washed',
      label: t('tasks.queue.tabDone'),
      description: t('statusGlossary.washer.done'),
    },
  ];
}

function buildPackagerEntries(t: (key: string) => string): GlossaryEntry[] {
  return [
    {
      badgeStatus: 'washed',
      label: t('tasks.queue.tabPackagingQueue'),
      description: t('statusGlossary.packager.queue'),
    },
    {
      badgeStatus: 'packaging',
      label: t('tasks.queue.tabPackaging'),
      description: t('statusGlossary.packager.packaging'),
    },
    {
      badgeStatus: 'packaged',
      label: t('tasks.queue.tabDone'),
      description: t('statusGlossary.packager.done'),
    },
  ];
}

function buildOperatorEntries(
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  const ready = (['packaged', 'ready_for_delivery'] as const).map((status) => ({
    badgeStatus: status,
    label: orderStatus[status] ?? status,
    description: t(`statusGlossary.operator.${status}`),
  }));
  return [...ready, ...buildStorageEntries(t, orderStatus)];
}

function buildPaymentEntries(t: (key: string) => string): GlossaryEntry[] {
  return (['pending', 'completed', 'failed', 'refunded'] as const).map((status) => ({
    badgeStatus: status,
    label: t(`finance.income.status.${status}`),
    description: t(`statusGlossary.payment.${status}`),
  }));
}

function buildExpenseEntries(t: (key: string) => string): GlossaryEntry[] {
  return (['pending', 'approved', 'rejected'] as const).map((status) => ({
    badgeStatus: status,
    label: t(`expenses.status.${status}`),
    description: t(`statusGlossary.expense.${status}`),
  }));
}

function buildWaiverEntries(t: (key: string) => string): GlossaryEntry[] {
  return WAIVER_TYPE_IDS.map((id: WaiverTypeId) => ({
    badgeStatus: id,
    label: t(`waiver.types.${id}`),
    description: t(`statusGlossary.waiver.${id}`),
  }));
}

function getEntries(
  variant: StatusGlossaryVariant,
  t: (key: string) => string,
  orderStatus: Record<string, string>,
): GlossaryEntry[] {
  switch (variant) {
    case 'intake':
      return []; // Faqat qabul niyatlari ko'rsatiladi (status ro'yxati emas).
    case 'driver':
      return buildDriverEntries(t);
    case 'on_site':
      return buildOnSiteEntries(t);
    case 'orders':
      // Buyurtmalar ro'yxati — sex + joyida alohida bo‘limlarda.
      return [];
    case 'washer':
      return buildWasherEntries(t);
    case 'packager':
      return buildPackagerEntries(t);
    case 'operator':
      return buildOperatorEntries(t, orderStatus);
    case 'payment':
      return buildPaymentEntries(t);
    case 'expense':
      return buildExpenseEntries(t);
    case 'waiver':
      return buildWaiverEntries(t);
    default:
      return buildOrderEntries(t, orderStatus);
  }
}

export function StatusGlossaryDialog({
  variant = 'order',
  className,
}: {
  variant?: StatusGlossaryVariant;
  className?: string;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const [open, setOpen] = useState(false);
  const entries = getEntries(variant, t, orderStatus);
  const titleKey =
    variant === 'orders' ? 'statusGlossary.orders.title' : `statusGlossary.${variant}.title`;
  const introKey =
    variant === 'orders' ? 'statusGlossary.orders.intro' : `statusGlossary.${variant}.intro`;

  const renderEntries = (list: GlossaryEntry[], keyPrefix: string) => (
    <ul className="space-y-4">
      {list.map((entry) => (
        <li
          key={`${keyPrefix}-${entry.badgeStatus}-${entry.label}`}
          className="flex gap-3 rounded-lg border p-3"
        >
          <div className="shrink-0 pt-0.5">
            {keyPrefix === 'waiver' ? (
              <WaiverTypeBadge type={entry.badgeStatus} />
            ) : (
              <StatusBadge
                status={entry.badgeStatus}
                labels={{ [entry.badgeStatus]: entry.label }}
              />
            )}
          </div>
          <p className="text-sm text-muted-foreground">{entry.description}</p>
        </li>
      ))}
    </ul>
  );

  const buttonLabel =
    variant === 'waiver'
      ? t('statusGlossary.waiver.button')
      : t('statusGlossary.button');

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className={className}>
          <CircleHelp className="size-4" />
          {buttonLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(titleKey)}</DialogTitle>
          <DialogDescription>{t(introKey)}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {variant === 'orders' ? (
            <>
              <section className="space-y-3">
                <h3 className="text-sm font-semibold">{t('statusGlossary.order.title')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('statusGlossary.order.intro')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {ORDER_STATUS_FLOW.map((status, index) => (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      {index > 0 && <ArrowRight className="size-3 shrink-0 opacity-50" />}
                      <span className="font-medium text-foreground">
                        {orderStatus[status]}
                      </span>
                    </span>
                  ))}
                </div>
                {renderEntries(buildOrderEntries(t, orderStatus), 'order')}
              </section>
              <section className="space-y-3 border-t pt-4">
                <h3 className="text-sm font-semibold">{t('statusGlossary.on_site.title')}</h3>
                <p className="text-xs text-muted-foreground">
                  {t('statusGlossary.on_site.intro')}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {ON_SITE_ORDER_STATUS_FLOW.map((status, index) => (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      {index > 0 && <ArrowRight className="size-3 shrink-0 opacity-50" />}
                      <span className="font-medium text-foreground">
                        {t(`orderStatusOnSite.${status}`)}
                      </span>
                    </span>
                  ))}
                </div>
                {renderEntries(buildOnSiteEntries(t), 'on_site')}
              </section>
            </>
          ) : (
            <>
              {variant === 'order' && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {ORDER_STATUS_FLOW.map((status, index) => (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      {index > 0 && <ArrowRight className="size-3 shrink-0 opacity-50" />}
                      <span className="font-medium text-foreground">
                        {orderStatus[status]}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {variant === 'intake' && (
                <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <ul className="space-y-2 text-muted-foreground">
                    {INTAKE_INTENTS.map(({ key, reason, disposition }) => (
                      <li key={key} className="flex flex-wrap items-center gap-2">
                        <IntakeIntentBadge reason={reason} disposition={disposition} />
                        <span>{t(`statusGlossary.intake.${key}`)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {variant === 'driver' && (
                <div className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm">
                  <p className="font-medium">{t('statusGlossary.driver.tabsTitle')}</p>
                  <ul className="space-y-2 text-muted-foreground">
                    <li>
                      <span className="font-medium text-foreground">
                        {t('tasks.driver.tabs.pickupPool')}
                      </span>
                      {' — '}
                      {t('statusGlossary.driver.tabPool')}
                    </li>
                    <li>
                      <span className="font-medium text-foreground">
                        {t('tasks.driver.tabs.pickupAssigned')}
                      </span>
                      {' — '}
                      {t('statusGlossary.driver.tabAssigned')}
                    </li>
                    <li>
                      <span className="font-medium text-foreground">
                        {t('tasks.driver.tabs.pickupEnRoute')}
                      </span>
                      {' — '}
                      {t('statusGlossary.driver.tabEnRoute')}
                    </li>
                    <li>
                      <span className="font-medium text-foreground">
                        {t('tasks.driver.tabs.pickupPickedUp')}
                      </span>
                      {' — '}
                      {t('statusGlossary.driver.tabDone')}
                    </li>
                  </ul>
                </div>
              )}

              {variant === 'on_site' && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {ON_SITE_ORDER_STATUS_FLOW.map((status, index) => (
                    <span key={status} className="inline-flex items-center gap-1.5">
                      {index > 0 && <ArrowRight className="size-3 shrink-0 opacity-50" />}
                      <span className="font-medium text-foreground">
                        {t(`orderStatusOnSite.${status}`)}
                      </span>
                    </span>
                  ))}
                </div>
              )}

              {renderEntries(entries, variant)}
            </>
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
