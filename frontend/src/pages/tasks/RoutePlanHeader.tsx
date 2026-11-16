import { useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Clock,
  ListOrdered,
  Loader2,
  MapPin,
  Moon,
  PauseCircle,
  Phone,
  Route,
  Timer,
  X,
} from 'lucide-react';
import { HintTooltip, InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  routeHowItems,
  type RouteFact,
  type RouteEstimate,
  type RouteLateItem,
} from '@/modules/orders/utils/driver-route-plan';
import { useTranslation } from '@/i18n';
import { normalizePhone } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { DriverRescheduleDialog } from './DriverRescheduleDialog';
import type { DispatchLeg } from '@/modules/dispatch';

/**
 * Reys sarlavhasi — tur tablari («Menga biriktirilgan», «Mashinada») va
 * «Bugungi reys» BITTA komponentdan: avval haydovchi savoliga oddiy gap
 * (nechta mijoz, qachon tugataman), ostida hisob qoidalari, «Optimal
 * tartib» natijasi va ulgurmaydiganlar ro'yxati.
 */
export function RoutePlanHeader({
  headline,
  facts,
  plan,
  lateItems,
  busy,
  optimizing,
  canOptimize,
  onOptimize,
  optimizedResult,
  onCloseOptimized,
  extra,
  mixed = false,
  hideOptimize = false,
  onSwitchMode,
  allowCalls = true,
}: {
  headline: { title: string; finish: string | null };
  facts: RouteFact[];
  plan: RouteEstimate | undefined;
  lateItems: RouteLateItem[];
  busy: boolean;
  optimizing: boolean;
  canOptimize: boolean;
  onOptimize: () => void;
  optimizedResult: string | null;
  onCloseOptimized: () => void;
  /** Sarlavha ostidagi qo'shimcha boshqaruv («Bugungi reys» — tartib tanlovi). */
  extra?: React.ReactNode;
  /** «Bugungi reys» — izoh ikkala tur uchun (`routeHowItems`). */
  mixed?: boolean;
  /**
   * «Optimal tartib» tugmasi ko'rsatilmaydi — reysni tizim o'zi tartiblaydi,
   * haydovchi tavsiyadan chetga chiqqanda «Tavsiyani qo'llash» qoladi.
   */
  hideOptimize?: boolean;
  /** Boshqa reys tartibi kamroq kechiktirsa — o'sha tartibga o'tish. */
  onSwitchMode?: (mode: 'delivery_first' | 'mixed' | 'pickup_first') => void;
  /** Ish kuni ochilmaganda kechikkanlar ro'yxatida telefon yo'q. */
  allowCalls?: boolean;
}) {
  const { t } = useTranslation();
  const [howOpen, setHowOpen] = useState(false);
  const [reschedule, setReschedule] = useState<{
    id: string;
    leg: DispatchLeg;
  } | null>(null);
  const runOptimize = onOptimize;
  const setOptimized = (_: null) => onCloseOptimized();
  return (
    <div className="space-y-2">
      {/* Reys sarlavhasi: avval haydovchi savoliga oddiy gap bilan
          (nechta mijoz, qachon tugataman), ostida hisob qoidalari — har
          biri alohida qator, eng pastda batafsil izoh (ochiladi). */}
      <div className="rounded-xl border border-border bg-card dark:border-white/15">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 flex-1 basis-72 items-start gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Route className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{headline.title}</p>
              {headline.finish ? (
                <p className="text-sm text-muted-foreground">{headline.finish}</p>
              ) : null}
            </div>
          </div>
          {hideOptimize ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            // Bitta manzilda tartiblaydigan narsa yo'q (server ham rad etadi).
            disabled={busy || !canOptimize}
            onClick={runOptimize}
          >
            {optimizing ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Route className="size-4" />
            )}
            {optimizing
              ? t('tasks.driver.routeOptimizing')
              : t('tasks.driver.routeOptimize')}
          </Button>
          )}
        </div>
        {extra ? (
          <div className="border-t border-border px-4 py-3 dark:border-white/10">{extra}</div>
        ) : null}
        <div className="space-y-1.5 border-t border-border px-4 py-3 dark:border-white/10">
          {facts.map((f) => {
            const Icon =
              f.tone === 'best'
                ? CheckCircle2
                : f.tone === 'worse'
                  ? AlertTriangle
                  : f.kind === 'afterHours'
                    ? Moon
                    : f.kind === 'pause'
                      ? PauseCircle
                      : f.kind === 'plan'
                        ? CalendarClock
                    : f.kind === 'from'
                    ? MapPin
                    : f.kind === 'stop'
                      ? Timer
                      : ListOrdered;
            return (
              <div
                key={f.kind}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground"
              >
                {/* Navbat qatori — haydovchi tizim tavsiyasidan chetga
                    chiqqanini shu yerda ko'radi; rang faqat ikonkada. */}
                <Icon
                  className={cn(
                    'size-4 shrink-0',
                    f.tone === 'best' && 'text-primary',
                    f.tone === 'worse' && 'text-amber-600 dark:text-amber-400',
                  )}
                />
                <span className={cn('min-w-0 flex-1', f.tone && 'text-foreground')}>
                  {f.text}
                </span>
                {f.tone === 'worse' ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    disabled={busy}
                    onClick={() =>
                      f.kind === 'mode' && f.mode && onSwitchMode
                        ? onSwitchMode(f.mode)
                        : runOptimize()
                    }
                  >
                    {f.kind === 'mode'
                      ? t('tasks.driver.routeSwitchMode')
                      : t('tasks.driver.routeApplyRecommended')}
                  </Button>
                ) : null}
              </div>
            );
          })}
          <button
            type="button"
            onClick={() => setHowOpen((v) => !v)}
            aria-expanded={howOpen}
            className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            <ChevronDown
              className={cn('size-4 transition-transform', howOpen && 'rotate-180')}
            />
            {t('tasks.driver.routeHowTitle')}
          </button>
          {howOpen ? (
            <ol className="mt-1 space-y-2 rounded-lg bg-muted/40 p-3 text-sm dark:bg-white/5">
              {routeHowItems(
              t,
              plan?.summary.stopMinutes ?? 10,
              mixed ? { byLeg: plan?.summary.stopMinutesByLeg } : undefined,
            ).map((item, i) => (
                <li key={item.title} className="flex gap-2.5">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span>
                    <span className="font-medium">{item.title}.</span>{' '}
                    <span className="text-muted-foreground">{item.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      </div>
      {/* «Optimal tartib» NATIJASI — nima o'zgardi (yangi taxmin kelgach). */}
      {optimizedResult ? (
        // Bitta ixcham qator: natija + (o'zgargan bo'lsa) nima o'zgargani,
        // o'ngda yopish. Sarlavha + bo'sh qator + pastdagi «Yopish» yozuvi
        // «xunuk» deb rad etilgan.
        <InfoCallout tone="primary" icon={CheckCircle2} compact>
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0">
              {optimizedResult === t('tasks.driver.routeOptimizedSame') ? (
                <span className="font-medium">{optimizedResult}</span>
              ) : (
                <>
                  <span className="font-medium">
                    {t('tasks.driver.routeOptimizedTitle')}
                  </span>
                  <span className="text-muted-foreground"> — {optimizedResult}</span>
                </>
              )}
            </span>
            <HintTooltip label={t('common.actions.close')}>
              <button
                type="button"
                aria-label={t('common.actions.close')}
                onClick={() => setOptimized(null)}
                className="-my-1 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground dark:hover:bg-white/10"
              >
                <X className="size-4" />
              </button>
            </HintTooltip>
          </div>
        </InfoCallout>
      ) : null}
      {lateItems.length > 0 ? (
        <InfoCallout tone="warning" icon={Clock} title={t('tasks.driver.routeLateTitle')}>
          {/* Har buyurtma alohida qator: kim, ikki vaqt va qanchaga kech;
              qo'ng'iroq shu yerning o'zida (xabar aynan shuni so'raydi). */}
          <ul className="mt-1 divide-y divide-amber-300/40 dark:divide-amber-400/15">
            {lateItems.map((item) => {
              const tel = normalizePhone(item.phone ?? '');
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="flex min-w-0 items-center gap-2 text-foreground">
                      <span className="rounded-md bg-background/70 px-1.5 py-0.5 text-xs font-semibold tabular-nums dark:bg-white/10">
                        № {item.number}
                      </span>
                      <span className="truncate font-medium">{item.customer ?? '—'}</span>
                    </p>
                    <p className="mt-0.5 text-xs">
                      {item.agreed} · {item.eta}
                      {item.lateBy ? (
                        <span className="font-semibold text-destructive"> · {item.lateBy}</span>
                      ) : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1.5">
                    {allowCalls && tel ? (
                      <Button asChild size="sm" variant="outline" className="h-8 bg-background/70">
                        <a href={`tel:${tel}`}>
                          <Phone />
                          {t('tasks.driver.callShort')}
                        </a>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 bg-background/70"
                      onClick={() => setReschedule({ id: item.id, leg: item.phase })}
                    >
                      <CalendarClock />
                      {t('dispatch.reschedule.action')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </InfoCallout>
      ) : null}
      {reschedule ? (
        <DriverRescheduleDialog
          open
          onOpenChange={(v) => {
            if (!v) setReschedule(null);
          }}
          orderId={reschedule.id}
          leg={reschedule.leg}
        />
      ) : null}
    </div>
  );
}
