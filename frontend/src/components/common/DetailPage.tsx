import type { LucideIcon } from 'lucide-react';
import { ArrowLeft, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/**
 * TAFSILOT SAHIFASI ANDOZASI — bitta yozuv (buyurtma, mijoz, mashina, e'lon…)
 * sahifasi va uning tahrir formasi shu qismlardan quriladi (2026-11-28,
 * rahbar bilan kelishilgan; chizma claude.ai/artifact/7S8FVxr8b6x4WnAt74f3c4,
 * «Umumiy andoza»). Ilgari «Orqaga» beshta sahifada besh xil joyda va shaklda
 * turardi, sarlavha va bo'limlar ham har sahifada boshqacha edi.
 *
 * Tartib DOIM bir xil:
 * 1. `DetailHeader` — tepada «← Ro'yxat» havolasi (sarlavha USTIDA, chapda),
 *    identitet qatori (rasm/ikonka, sarlavha, holat belgilari, ikonkali
 *    faktlar) va o'ngda amallar (bitta asosiy tugma + «⋯»);
 * 2. ixtiyoriy xulosa qatori — hozir nima bo'layotgani bitta jumla (sahifa
 *    o'zi chizadi, `DetailSection` emas);
 * 3. `DetailLayout` — chapda asosiy bo'limlar, o'ngda `aside` («Ma'lumot»,
 *    «Tarix»); har bo'lim `DetailSection` (ikonka, nom, bir qator izoh).
 *
 * «Orqaga» ni boshqa joyga (o'ngdagi tugma, sarlavha yonidagi kvadrat) QO'YMA —
 * guard: `components/common/detail-page.spec.ts`.
 */
export function DetailHeader({
  back,
  title,
  media,
  icon: Icon,
  badges,
  facts,
  actions,
  description,
}: {
  /** «← Ro'yxat nomi» — qaytish manzili va ro'yxat nomi. */
  back: { to: string; label: string; onClick?: () => void };
  title: React.ReactNode;
  /** Rasm (e'lon, mashina surati) — `icon` o'rniga. */
  media?: React.ReactNode;
  icon?: LucideIcon;
  /** Sarlavha yonidagi holat belgilari. */
  badges?: React.ReactNode;
  /** Sarlavha ostidagi ikonkali faktlar — `DetailFact` lar. */
  facts?: React.ReactNode;
  /** Sarlavha ostidagi oddiy matn (faktlar yo'q sahifada). */
  description?: React.ReactNode;
  /** O'ngda: bitta asosiy tugma + «⋯». */
  actions?: React.ReactNode;
}) {
  return (
    <div className="space-y-4">
      <Link
        to={back.to}
        onClick={back.onClick}
        className="inline-flex max-w-full items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{back.label}</span>
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          {media ? (
            <div className="size-16 shrink-0 overflow-hidden rounded-2xl bg-muted sm:size-[4.5rem]">
              {media}
            </div>
          ) : Icon ? (
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary sm:size-14">
              <Icon className="size-6" aria-hidden />
            </div>
          ) : null}
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="min-w-0 break-words text-xl font-bold tracking-tight sm:text-2xl">
                {title}
              </h1>
              {badges}
            </div>
            {facts ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
                {facts}
              </div>
            ) : null}
            {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 max-sm:[&>*:not(.size-10)]:flex-auto">{actions}</div>
        ) : null}
      </div>
    </div>
  );
}

/** Sarlavha ostidagi bitta ikonkali fakt («28-noyabr — 30-noyabr»). */
export function DetailFact({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate">{children}</span>
    </span>
  );
}

/** Holat belgisi — rangli nuqta bilan («● Amalda»). */
export function DetailStatus({
  tone = 'neutral',
  children,
}: {
  tone?: 'success' | 'info' | 'warning' | 'danger' | 'neutral';
  children: React.ReactNode;
}) {
  const tones = {
    success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    info: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    warning: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200',
    danger: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
    neutral: 'bg-muted text-muted-foreground',
  } as const;
  const dots = {
    success: 'bg-emerald-500',
    info: 'bg-sky-500',
    warning: 'bg-amber-500',
    danger: 'bg-red-500',
    neutral: 'bg-muted-foreground/60',
  } as const;
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone])}>
      <span className={cn('size-1.5 rounded-full', dots[tone])} aria-hidden />
      {children}
    </span>
  );
}

/** Asosiy ustun + o'ng ustun (`aside`). Telefonda ustma-ust. */
export function DetailLayout({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  if (!aside) return <div className="space-y-5">{children}</div>;
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-5">{children}</div>
      <aside className="min-w-0 space-y-5">{aside}</aside>
    </div>
  );
}

/** Bo'lim kartasi — ikonka, nom, bir qator izoh; o'ngda ixtiyoriy amal. */
export function DetailSection({
  icon: Icon,
  title,
  description,
  action,
  tone = 'neutral',
  children,
  className,
}: {
  icon?: LucideIcon;
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  tone?: 'neutral' | 'primary' | 'info' | 'violet' | 'amber';
  children?: React.ReactNode;
  className?: string;
}) {
  const iconTone = {
    neutral: 'bg-muted text-foreground/70',
    primary: 'bg-primary/10 text-primary',
    info: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  }[tone];
  return (
    <section className={cn('rounded-2xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-border/60 sm:p-5', className)}>
      <div className="flex items-start gap-3">
        {Icon ? (
          <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', iconTone)}>
            <Icon className="size-[1.125rem]" aria-hidden />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug">{title}</h2>
          {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}

/** «Ma'lumot» — kalit va qiymat qatorlari (o'ng ustunda). */
export function DetailFacts({ rows }: { rows: { label: React.ReactNode; value: React.ReactNode }[] }) {
  return (
    <dl className="divide-y divide-border/60">
      {rows.map((r, i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
          <dt className="shrink-0 text-muted-foreground">{r.label}</dt>
          <dd className="min-w-0 text-right font-medium">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Tanlov kartalari — formada ro'yxatdan tanlash o'rniga: chapda ikonka, nom va
 * izoh («Hammaga · 7 kishi»), tanlanganida burchakda belgi (✓) — boshqa
 * sahifalardagi tanlovlar (`ChoiceRow`, `OutcomeOptionGrid`) bilan bir uslub.
 * 2–4 variantli savol uchun.
 * Tanlangani — faqat yashil hoshiya, och ikonka va ✓ (2026-12-01, rahbar:
 * «xunuk»): ilgari fon, to'q ikonka, yashil nom va ✓ birga — kartada to'rt
 * yashil; tanlanmaganlarda bo'sh doira ham turardi.
 */
export function ChoiceCards<V extends string>({
  value,
  onChange,
  options,
  columns = 3,
  disabled,
}: {
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: React.ReactNode; hint?: React.ReactNode; icon?: LucideIcon }[];
  columns?: 2 | 3 | 4;
  disabled?: boolean;
}) {
  const cols = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[columns];
  return (
    <div className={cn('grid gap-2.5', cols)} role="radiogroup">
      {options.map((o) => {
        const on = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              'group relative flex items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all disabled:opacity-60',
              on ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-muted-foreground/30 hover:bg-muted/40',
            )}
          >
            {Icon ? (
              <span
                className={cn(
                  'flex size-10 shrink-0 items-center justify-center rounded-full transition-colors',
                  on ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground group-hover:bg-muted/70',
                )}
              >
                <Icon className="size-[1.125rem]" aria-hidden />
              </span>
            ) : null}
            <span className="min-w-0 flex-1 pr-5">
              <span className="block text-sm font-semibold">{o.label}</span>
              {o.hint ? <span className="mt-0.5 block text-xs text-muted-foreground">{o.hint}</span> : null}
            </span>
            {on ? (
              <span
                className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground"
                aria-hidden
              >
                <Check className="size-3" strokeWidth={3} />
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
