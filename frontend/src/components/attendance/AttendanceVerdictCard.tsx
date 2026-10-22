import type { ReactNode } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { AttendanceTone } from '@/modules/attendance';

const TONE: Record<AttendanceTone, { icon: typeof Info; wrap: string; text: string }> = {
  ok: {
    icon: CheckCircle2,
    wrap: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
    text: 'text-foreground',
  },
  warn: {
    icon: AlertTriangle,
    wrap: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
    text: 'text-foreground',
  },
  bad: { icon: AlertCircle, wrap: 'bg-destructive/10 text-destructive', text: 'text-foreground' },
  muted: { icon: Info, wrap: 'bg-muted text-muted-foreground', text: 'text-foreground' },
};

/**
 * Davr tanlovi — «Bugun» (kun) va «Tabel» (oy) ulashadi: oldingi /
 * nom / keyingi bitta chegaralangan boshqaruv bo'lib turadi, aks holda
 * strelkalar matnga yopishib, tugma ekani bilinmasdi.
 */
export function PeriodSwitcher({
  label,
  prevLabel,
  nextLabel,
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
}: {
  label: ReactNode;
  prevLabel: string;
  nextLabel: string;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
}) {
  return (
    <div className="inline-flex h-9 items-center rounded-lg border border-border/70 bg-background">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 rounded-r-none"
        aria-label={prevLabel}
        disabled={prevDisabled}
        onClick={onPrev}
      >
        <ChevronLeft className="size-4" />
      </Button>
      <span className="min-w-[9rem] border-x border-border/70 px-3 text-center text-sm font-medium leading-9">
        {label}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 rounded-l-none"
        aria-label={nextLabel}
        disabled={nextDisabled}
        onClick={onNext}
      >
        <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

/**
 * Davomat xulosasi kartasi. Tartib: tepada davr tanlovi, ostida ajratuvchi
 * chiziq va xulosa — holat ikonkasi bilan BITTA o'rtacha sarlavha, izohlar
 * uning ostida. Ilgari xulosa 3xl harf bilan yozilib, davr tanlovi uning
 * ustida kichkina suzib turardi — foydalanuvchi «yozuvlar juda katta,
 * tartib yo'q» degan.
 */
export function AttendanceVerdictCard({
  switcher,
  tone,
  title,
  children,
}: {
  /** Davr tanlovi; tanlovsiz sahifada (logistika — doim «hozir») berilmaydi. */
  switcher?: ReactNode;
  tone?: AttendanceTone;
  title?: ReactNode;
  children?: ReactNode;
}) {
  const look = TONE[tone ?? 'muted'];
  const Icon = look.icon;
  return (
    <Card>
      <CardContent className="p-0">
        {switcher && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">{switcher}</div>
        )}
        {title && (
          <div
            className={cn(
              'flex items-start gap-3 px-4 py-4 sm:px-5',
              switcher && 'border-t border-border/50',
            )}
          >
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-full',
                look.wrap,
              )}
            >
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-1">
              <p className={cn('text-base font-semibold leading-snug', look.text)}>{title}</p>
              {children}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
