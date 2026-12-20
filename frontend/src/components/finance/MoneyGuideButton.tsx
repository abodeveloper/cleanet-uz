import { Fragment, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, BookOpenText, ChevronDown, ChevronRight, CircleHelp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { guideFor, MONEY_GUIDE_FLOW as FLOW, MONEY_GUIDE_SCENARIO_ICON as SCENARIO_ICON } from '@/modules/money';
import { useAuthStore } from '@/stores/auth-store';

/**
 * «Qanday ishlaydi?» — moliya yo'riqnomasi (yon panel).
 *
 * Tepada — pul yo'lining SXEMASI (mijoz → asosiy kassa → rahbar kassasi →
 * bank yoki rahbar): foydalanuvchi «nega ikkita kassa?» deb so'ragan edi,
 * sxema buni bir qarashda ko'rsatadi. Ostida — HOLATLAR (ikonkali kartalar),
 * ochilganda qadamlar bir-biriga ulangan chiziqli ketma-ketlik bo'lib,
 * har qadamda ish qilinadigan sahifaga tugma. Joriy sahifa holati birinchi
 * va ochiq; faqat foydalanuvchi roliga tegishli holatlar.
 */
export function MoneyGuideButton({ compact = false }: { compact?: boolean } = {}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const role = useAuthStore((s) => s.user?.role);
  const scenarios = guideFor(role, pathname);
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  if (!scenarios.length) return null;
  const active = expanded ?? scenarios[0].id;

  return (
    <>
      {compact ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 text-muted-foreground"
          aria-label={t('moneyGuide.title')}
          onClick={() => setOpen(true)}
        >
          <CircleHelp className="size-4" />
        </Button>
      ) : (
        <Button type="button" variant="outline" onClick={() => setOpen(true)}>
          <BookOpenText className="size-4" />
          {t('moneyGuide.title')}
        </Button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-full gap-0 overflow-y-auto bg-background p-0 text-foreground sm:max-w-lg"
        >
          <SheetHeader className="space-y-3 border-b bg-card p-6 pr-12">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <BookOpenText className="size-5" />
              </span>
              <SheetTitle className="text-lg">{t('moneyGuide.title')}</SheetTitle>
            </div>
            <SheetDescription className="text-sm leading-relaxed">{t('moneyGuide.intro')}</SheetDescription>
          </SheetHeader>

          <div className="space-y-6 p-6">
            {/* Pul yo'li sxemasi */}
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('moneyGuide.flowTitle')}
              </p>
              <div className="flex items-stretch gap-1.5">
                {FLOW.map((n, i) => (
                  <Fragment key={n.key}>
                    {i > 0 ? (
                      <ArrowRight className="mt-4 size-4 shrink-0 self-start text-muted-foreground/60" />
                    ) : null}
                    <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-xl border bg-card px-1.5 py-3 text-center">
                      <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <n.icon className="size-4" />
                      </span>
                      <span className="text-xs font-medium leading-tight">{t(`moneyGuide.flow.${n.key}`)}</span>
                    </div>
                  </Fragment>
                ))}
              </div>
            </section>

            {/* Holatlar */}
            <section className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t('moneyGuide.situations')}
              </p>
              <ul className="space-y-2.5">
                {scenarios.map((s) => {
                  const isOpen = s.id === active;
                  const Icon = SCENARIO_ICON[s.id] ?? BookOpenText;
                  return (
                    <li
                      key={s.id}
                      className={cn(
                        'overflow-hidden rounded-xl border bg-card transition-shadow',
                        isOpen && 'border-primary/30 shadow-sm',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => setExpanded(isOpen ? '' : s.id)}
                        className="flex w-full items-center gap-3 px-4 py-3.5 text-left hover:bg-muted/40"
                        aria-expanded={isOpen}
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-lg',
                            isOpen ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold">
                            {t(`moneyGuide.scenarios.${s.id}.title`)}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t('moneyGuide.steps', { count: s.steps.length })}
                          </span>
                        </span>
                        <ChevronDown
                          className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')}
                        />
                      </button>
                      {isOpen ? (
                        <ol className="px-4 pb-4">
                          {s.steps.map((step, i) => {
                            const last = i === s.steps.length - 1;
                            return (
                              <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                                {/* Qadamlarni ulovchi chiziq */}
                                {!last ? (
                                  <span className="absolute left-[13px] top-7 bottom-0 w-px bg-border" aria-hidden />
                                ) : null}
                                <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-primary/30 bg-card text-xs font-semibold text-primary">
                                  {i + 1}
                                </span>
                                <div className="min-w-0 space-y-2 pt-0.5">
                                  <p className="text-sm leading-relaxed">
                                    {t(`moneyGuide.scenarios.${s.id}.${step.key}`)}
                                  </p>
                                  {step.href && !pathname.startsWith(step.href) ? (
                                    <Button asChild variant="outline" size="sm" className="h-8">
                                      <Link to={step.href} onClick={() => setOpen(false)}>
                                        {t('moneyGuide.goTo')}
                                        <ChevronRight className="size-3.5" />
                                      </Link>
                                    </Button>
                                  ) : null}
                                </div>
                              </li>
                            );
                          })}
                        </ol>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
