import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** «Qo'shimcha sozlamalar» qatori: nomi va izohi chapda, boshqaruvi o'ngda. */
export function SettingRow({
  title,
  hint,
  inline = false,
  children,
}: {
  title: string;
  hint?: ReactNode;
  /** Kichik boshqaruv (switch) — tor joyda ham yonida qoladi. */
  inline?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex gap-x-4 gap-y-2.5',
        inline ? 'items-center justify-between' : 'flex-col @lg:flex-row @lg:items-center @lg:justify-between',
      )}
    >
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold">{title}</p>
        {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}
