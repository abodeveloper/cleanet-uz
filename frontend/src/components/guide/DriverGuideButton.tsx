import { useState } from 'react';
import { BookOpenText, ChevronDown, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  currentDriverGuide,
  DRIVER_GUIDE,
  DRIVER_GUIDE_ICON,
  guideStepText,
  type DriverGuideId,
  type GuideGroup,
} from '@/modules/guide';
import { useMyBreakdown } from '@/modules/dispatch';
import { useTasksSummary } from '@/modules/orders';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { driverTodayKeys, firstRouteStop } from '@/modules/orders/utils/driver-now';
import { GuideSteps } from './GuideSteps';

/** Hozirgi holat — «Hozir» sahifasi allaqachon olgan ma'lumotdan. */
function useCurrentDriverGuide(): DriverGuideId | null {
  const { step, paused } = useDriverFlow();
  const route = useDriverRoute().data;
  const active = useTasksSummary().data?.activeStop;
  const fault = useMyBreakdown().data?.fault;
  return currentDriverGuide({
    broken: Boolean(fault),
    paused,
    step,
    leg: active?.leg ?? firstRouteStop(driverTodayKeys(route))?.phase ?? null,
  });
}

/**
 * «Qanday ishlaydi?» — haydovchi yo'riqnomasi. Hozirgi ishi tepada va ochiq,
 * qolgani «Kun tartibi» va «Kutilmagan holat» guruhlarida yopiq turadi
 * (rahbar tanlagan chizma, 2027-01-02). AI'ga savol yubormaydi: shunday
 * tugma 2026-12-20 da olib tashlangan.
 */
export function DriverGuideButton({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="tap size-9 text-muted-foreground"
          aria-label={t('driverGuide.title')}
          onClick={() => setOpen(true)}
        >
          <CircleHelp className="size-4" />
        </Button>
      ) : (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <BookOpenText className="size-4" />
          {t('driverGuide.title')}
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-lg"
        >
          <SheetHeader className="space-y-0 border-b bg-card px-4 py-4 pr-12 text-left sm:px-6">
            <SheetTitle className="text-lg">{t('driverGuide.title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('driverGuide.description')}</SheetDescription>
          </SheetHeader>
          <DriverGuideList onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function DriverGuideList({ onNavigate }: { onNavigate: () => void }) {
  const { t } = useTranslation();
  const live = useCurrentDriverGuide();
  // Oyna ochilgandagi holat: o'qib turganda ma'lumot yangilanib, qatorlar joyi almashmasin.
  const [now] = useState(live);
  const [active, setActive] = useState<DriverGuideId | null>(now);

  const rows = (items: typeof DRIVER_GUIDE) => (
    <ul className="divide-y divide-divider overflow-hidden rounded-xl border bg-card">
      {items.map((s) => {
        const isOpen = s.id === active;
        const Icon = DRIVER_GUIDE_ICON[s.id];
        const base = `driverGuide.scenarios.${s.id}`;
        return (
          <li key={s.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setActive(isOpen ? null : s.id)}
              className="flex min-h-15 w-full items-center gap-3 px-4 py-3 text-left"
            >
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-lg',
                  isOpen ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-sm font-semibold">{t(`${base}.title`)}</span>
              <ChevronDown
                className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')}
              />
            </button>
            {isOpen ? (
              <GuideSteps
                onNavigate={onNavigate}
                steps={s.steps.map((step) => ({
                  key: step.key,
                  text: guideStepText(t, base, step),
                  href: step.href,
                  hrefLabel: step.hrefLabelKey ? t(step.hrefLabelKey) : undefined,
                }))}
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );

  const section = (label: string, items: typeof DRIVER_GUIDE) =>
    items.length ? (
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold text-muted-foreground">{label}</h3>
        {rows(items)}
      </section>
    ) : null;
  const group = (g: GuideGroup) => DRIVER_GUIDE.filter((s) => s.group === g && s.id !== now);

  return (
    <div className="space-y-5 p-4 sm:p-6">
      {section(t('driverGuide.now'), DRIVER_GUIDE.filter((s) => s.id === now))}
      {section(t('driverGuide.groups.day'), group('day'))}
      {section(t('driverGuide.groups.trouble'), group('trouble'))}
    </div>
  );
}
