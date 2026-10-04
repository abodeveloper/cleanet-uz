import type { LucideIcon } from 'lucide-react';
import { MoneyInput } from '@/components/ui/money-input';
import { cn } from '@/lib/utils';

/**
 * Ish haqi sozlamalari qismlari — «Ish haqi tariflari» va «Qayta yuvish»
 * qoidasi oynasi bir xil ko'rinishda bo'lsin (ikki nusxa yozilmasin).
 */

export function SettingsPanel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border/60 bg-muted/20',
        className,
      )}
    >
      {children}
    </div>
  );
}

export function SettingsPanelHead({
  title,
  hint,
  icon: Icon,
  trailing,
}: {
  title: string;
  hint?: string;
  icon?: LucideIcon;
  trailing?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/50 px-4 py-3.5 dark:border-white/10">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? (
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" strokeWidth={1.75} />
          </span>
        ) : null}
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium leading-snug tracking-tight">
            {title}
          </p>
          {hint ? (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
      {trailing ? <div className="shrink-0 pt-0.5">{trailing}</div> : null}
    </div>
  );
}

export function SettingsFieldRow({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1 sm:max-w-[58%]">
        <p className="text-sm font-medium leading-snug">{label}</p>
        {hint ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
        ) : null}
      </div>
      <div className="w-full sm:w-44">{children}</div>
    </div>
  );
}

export function RateInput({
  value,
  onChange,
  suffix,
  placeholder,
  warnUnset,
}: {
  value: string;
  onChange: (v: string) => void;
  suffix: string;
  placeholder?: string;
  warnUnset?: boolean;
}) {
  const isUnset = warnUnset && !Number(value);
  return (
    <div className="relative">
      <MoneyInput
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={cn(
          'h-10 border-border/80 bg-card pr-14 font-semibold tabular-nums shadow-none',
          isUnset &&
            'border-amber-400 bg-amber-50/50 dark:border-amber-700 dark:bg-amber-950/20',
        )}
      />
      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs tabular-nums text-muted-foreground">
        {suffix}
      </span>
    </div>
  );
}
