import { useState, type ReactNode } from 'react';
import { ArrowRight, ChevronRight, CircleCheck, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { HOME_LIST } from './HomeSection';

export type TodoTone = 'red' | 'amber' | 'blue' | 'none';
export type TodoRow = {
  key: string;
  icon: LucideIcon;
  tone: TodoTone;
  title: string;
  text?: string | null;
  /** Asosiy kartada sarlavha o'rniga: «N ta ish sizni kutyapti» ikki marta yozilmasin. */
  hero?: string;
  /** O'ngda qalin: «340 000 so'm». */
  amount?: string;
  to: string;
  /** Ochiladigan sahifaning nomi. */
  action: string;
};

const TILE: Record<TodoTone, string> = {
  red: 'bg-red-500/10 text-red-700 dark:text-red-400',
  amber: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  blue: 'bg-sky-500/10 text-sky-700 dark:text-sky-400',
  none: 'bg-muted text-muted-foreground',
};
/** Birdan shuncha; qolgani joyida ochiladi. */
const SHOWN = 5;

export function TodoIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: TodoTone }) {
  return (
    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-lg', TILE[tone])}>
      <Icon className="size-5" aria-hidden />
    </span>
  );
}

/**
 * «Hal qilish kerak» — har ish bitta qator va o'sha ishni ochadigan tugma.
 * Joyida bo'lgani alohida karta emas, pastdagi BITTA yashil qator: ilgari beshta
 * «Hammasi joyida» kartasi telefonda bir ekranni egallardi (egasi, 2026-12-27).
 */
export function TodoList({ rows, clear }: { rows: TodoRow[]; clear?: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const rest = rows.length - SHOWN;
  return (
    <div className={HOME_LIST}>
      <ul className="divide-y divide-divider">
        {(open ? rows : rows.slice(0, SHOWN)).map((row) => (
          <li key={row.key}>
            {/* Butun qator — havola: telefonda tugma sig'maydi, barmoqqa katta joy. */}
            <Link
              to={row.to}
              className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-row-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3.5 sm:px-5"
            >
              <TodoIcon icon={row.icon} tone={row.tone} />
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[15px] font-semibold leading-snug">{row.title}</span>
                {row.text ? (
                  <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">{row.text}</span>
                ) : null}
                {row.amount ? <span className="mt-0.5 block font-bold tabular-nums sm:hidden">{row.amount}</span> : null}
              </span>
              {row.amount ? <span className="shrink-0 font-bold tabular-nums max-sm:hidden">{row.amount}</span> : null}
              <span className={cn(buttonVariants({ variant: 'outline' }), 'w-56 shrink-0 max-md:hidden')}>
                {row.action}
                <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground md:hidden" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {rest > 0 ? (
        <button
          type="button"
          className="flex min-h-11 w-full items-center justify-center border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-row-hover"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {t(open ? 'roleHome.less' : 'roleHome.more', { count: rest })}
        </button>
      ) : null}
      {clear ? <ClearLine className={rows.length ? 'border-t border-divider' : undefined}>{clear}</ClearLine> : null}
    </div>
  );
}

export function ClearLine({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-start gap-2.5 bg-primary/5 px-4 py-3 text-sm leading-snug text-primary sm:px-5', className)}>
      <CircleCheck className="mt-px size-[18px] shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
