import type { LucideIcon } from 'lucide-react';

/**
 * Sahifa ICHIDAGI ro'yxatning bo'sh holati — ixcham (ikonka + bir qator).
 * Umumiy `EmptyState` butun sahifa bo'sh bo'lganda uchun: ichki ro'yxatda
 * u ekranning yarmini egallab, asosiy ma'lumotni pastga surardi.
 */
export function CompactEmpty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex items-center justify-center gap-3 px-6 py-8 text-sm text-muted-foreground">
      <span className="flex size-9 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-4" />
      </span>
      {text}
    </div>
  );
}
