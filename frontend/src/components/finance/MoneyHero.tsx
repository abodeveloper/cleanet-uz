import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

/**
 * Moliya sahifasining asosiy bloki: sahifaning ENG MUHIM raqami tepada,
 * aniq, lekin vazmin — oddiy oq karta, ikonka o'rami va katta raqam.
 *
 * Bir muddat bu yashil gradientli «hero» edi (bosh sahifadagidek), lekin
 * foydalanuvchi uni «bachkana» deb topdi: har sahifada ulkan yashil blok
 * va 5xl raqam diqqatni tortib olar, tugmalar oq-shaffof bo'lib
 * o'qilmasdi. Ish sahifasi bosh sahifadek bezakli bo'lmasligi kerak.
 */
export function MoneyHero({
  icon: Icon,
  label,
  amount,
  amountTone = 'default',
  subtitle,
  meta,
  actions,
}: {
  icon: LucideIcon;
  label: ReactNode;
  amount: ReactNode;
  /** `warn` — kamomad/manfiy (qizil), `amber` — ortiqcha, `ok` — hammasi mos. */
  amountTone?: 'default' | 'warn' | 'amber' | 'ok';
  subtitle?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon className="size-6" />
          </span>
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-muted-foreground">{label}</p>
            <p
              className={cn(
                'text-3xl font-bold tabular-nums tracking-tight',
                amountTone === 'warn' && 'text-destructive',
                amountTone === 'amber' && 'text-amber-700 dark:text-amber-400',
                amountTone === 'ok' && 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {amount}
            </p>
            {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
            {meta ? <div className="flex flex-wrap gap-2 pt-1.5">{meta}</div> : null}
          </div>
        </div>
        {actions ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap lg:shrink-0 lg:justify-end">
            {actions}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Asosiy raqam ostidagi kichik ko'rsatkich: «Naqd · 5 140 000 so'm». */
export function HeroChip({ label, value }: { label: ReactNode; value?: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      {value ? <span className="inline-flex items-center font-semibold tabular-nums">{value}</span> : null}
    </span>
  );
}

/** Asosiy blokdagi tugmalar — oddiy tugmalar, telefonda to'liq kenglik. */
export const heroPrimaryButton = 'w-full sm:w-auto';
export const heroSecondaryButton = 'w-full sm:w-auto';
