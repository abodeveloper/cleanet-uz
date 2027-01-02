import { useState, type ReactNode } from 'react';
import { BookOpenText, ChevronDown, CircleHelp, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { guideStepText, type GuideGroup, type GuideScenario } from '@/modules/guide';
import { GuideSteps } from './GuideSteps';

interface GuideListProps {
  /** Matnlar ildizi: `<root>.scenarios.<id>`. */
  root: string;
  scenarios: GuideScenario[];
  icons: Record<string, LucideIcon>;
  /** Odam HOZIR turgan holat: tepada va ochiq. Noma'lum bo'lsa — ro'yxat yopiq. */
  now: string | null;
  /** Ro'yxat ostida: shu sahifaning holatlar lug'ati. */
  extra?: ReactNode;
}

/**
 * «Qanday ishlaydi?» — lavozim yo'riqnomasi. Hozirgi ish tepada va ochiq,
 * qolgani «Kun tartibi» va «Kutilmagan holat» guruhlarida yopiq turadi
 * (rahbar tanlagan chizma, 2027-01-02). AI'ga savol yubormaydi: shunday
 * tugma 2026-12-20 da olib tashlangan.
 */
export function GuideButton({
  compact = false,
  className,
  ...list
}: GuideListProps & { compact?: boolean; className?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn('tap size-9 text-muted-foreground', className)}
          aria-label={t('staffGuide.title')}
          onClick={() => setOpen(true)}
        >
          <CircleHelp className="size-4" />
        </Button>
      ) : (
        <Button type="button" variant="outline" className={className} onClick={() => setOpen(true)}>
          <BookOpenText className="size-4" />
          {t('staffGuide.title')}
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-lg"
        >
          <SheetHeader className="space-y-0 border-b bg-card px-4 py-4 pr-12 text-left sm:px-6">
            <SheetTitle className="text-lg">{t('staffGuide.title')}</SheetTitle>
            <SheetDescription className="sr-only">{t('staffGuide.description')}</SheetDescription>
          </SheetHeader>
          <GuideList {...list} onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function GuideList({
  root,
  scenarios,
  icons,
  now: live,
  extra,
  onNavigate,
}: GuideListProps & { onNavigate: () => void }) {
  const { t } = useTranslation();
  // Oyna ochilgandagi holat: o'qib turganda ma'lumot yangilanib, qatorlar joyi almashmasin.
  const [now] = useState(live);
  const [active, setActive] = useState<string | null>(now);

  const rows = (items: GuideScenario[]) => (
    <ul className="divide-y divide-divider overflow-hidden rounded-xl border bg-card">
      {items.map((s) => {
        const isOpen = s.id === active;
        const Icon = icons[s.id];
        const base = `${root}.scenarios.${s.id}`;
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

  const section = (label: string, items: GuideScenario[]) =>
    items.length ? (
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold text-muted-foreground">{label}</h3>
        {rows(items)}
      </section>
    ) : null;
  const group = (g: GuideGroup) => scenarios.filter((s) => s.group === g && s.id !== now);

  return (
    <div className="space-y-5 p-4 sm:p-6">
      {section(t('staffGuide.now'), scenarios.filter((s) => s.id === now))}
      {section(t('staffGuide.groups.day'), group('day'))}
      {section(t('staffGuide.groups.trouble'), group('trouble'))}
      {extra}
    </div>
  );
}
