import type { LucideIcon } from 'lucide-react';
import { HintedLabel } from './HintedLabel';
import { Card, CardContent } from '@/components/ui/card';

/**
 * Holat kartasi — «SMS» sahifalarida (Hisob, Xabarnomalar, Avtomatik xabarlar)
 * bitta andoza (owner 2026-12-06 qoidalari): teng kenglik, qiymat hammasida bir
 * o'lchamda, izoh BITTA qator, amal — o'ng tepadagi kichik tugma, rang faqat
 * ma'noli. Avval faqat «Xabarnomalar» da edi (`PromoSmsStatusStrip`).
 */
export function StatusTile({
  icon: Icon,
  label,
  info,
  value,
  hint,
  action,
}: {
  icon: LucideIcon;
  label: string;
  info?: string;
  value: string;
  hint: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <Card className="py-0">
      <CardContent className="flex h-full flex-col gap-1 p-4 sm:p-5">
        <div className="flex min-h-8 items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-foreground/70">
              <Icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <HintedLabel label={label} hint={info} />
            </span>
          </span>
          {action}
        </div>
        <p className="text-2xl font-bold tracking-tight tabular-nums">{value}</p>
        {hint ? <div className="text-xs text-muted-foreground">{hint}</div> : null}
      </CardContent>
    </Card>
  );
}
