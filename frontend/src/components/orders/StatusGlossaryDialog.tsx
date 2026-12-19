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
import { HintTooltip } from '@/components/common/HintTooltip';
import { cn } from '@/lib/utils';
import {
  ORDER_STATUS_FLOW,
  ON_SITE_ORDER_STATUS_FLOW,
  INTAKE_INTENTS,
  buildOrderEntries,
  buildOnSiteEntries,
  getEntries,
  type GlossaryEntry,
  type StatusGlossaryVariant,
} from '@/modules/orders/status-glossary';

export type { StatusGlossaryVariant };

export function StatusGlossaryDialog({
  variant = 'order',
  className,
  open: openProp,
  onOpenChange,
  hideTrigger = false,
  compact = false,
}: {
  variant?: StatusGlossaryVariant;
  className?: string;
  /** Tashqaridan ochish (masalan, overflow menyudan). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Trigger tugmasiz — faqat dialog (controlled `open` bilan). */
  hideTrigger?: boolean;
  /** Faqat «?» — holat filtri yonida, asosiy tugma bilan bellashmasin. */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = onOpenChange ?? setUncontrolledOpen;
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
          // Telefonda belgi tepada, izoh ostida to'liq kenglikda: yonma-yon
          // qo'yilganda izoh tor ustunda uch qatorga o'ralardi.
          className="flex gap-3 rounded-lg border p-3 max-sm:flex-col max-sm:gap-1.5"
        >
          <div className="shrink-0 pt-0.5">
            {keyPrefix === 'waiver' ? (
              <WaiverTypeBadge type={entry.badgeStatus} />
            ) : entry.shortLabel ? (
              <>
                <span className="sm:hidden">
                  <StatusBadge
                    status={entry.badgeStatus}
                    labels={{ [entry.badgeStatus]: entry.shortLabel }}
                  />
                </span>
                <span className="max-sm:hidden">
                  <StatusBadge
                    status={entry.badgeStatus}
                    labels={{ [entry.badgeStatus]: entry.label }}
                  />
                </span>
              </>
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
      {compact ? (
        <HintTooltip label={buttonLabel}>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={buttonLabel}
            className="size-9 shrink-0 text-muted-foreground"
            onClick={() => setOpen(true)}
          >
            <CircleHelp className="size-4" />
          </Button>
        </HintTooltip>
      ) : !hideTrigger ? (
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            className={cn('justify-center gap-2 max-sm:gap-1.5 max-sm:px-2.5', className)}
          >
            <CircleHelp className="size-4 shrink-0" />
            {buttonLabel}
          </Button>
        </DialogTrigger>
      ) : null}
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
                        {t('tasks.driver.tabs.pickupInVan')}
                      </span>
                      {' — '}
                      {t('statusGlossary.driver.tabInVan')}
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
