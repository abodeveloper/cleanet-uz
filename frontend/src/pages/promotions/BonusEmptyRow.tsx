import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * Kartadagi bo'sh holat — bitta past qator: belgi, nima yo'qligi va keyingi
 * qadam. `EmptyState` bu yerda baland: ikki bo'sh karta butun ekranni egallardi.
 */
export function BonusEmptyRow({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-t px-5 py-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 basis-48">
        <p className="text-sm font-medium">{title}</p>
        {text ? <p className="text-sm text-muted-foreground">{text}</p> : null}
      </div>
      {action}
    </div>
  );
}
