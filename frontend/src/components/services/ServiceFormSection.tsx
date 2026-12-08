import type { ReactNode } from 'react';

/**
 * Xizmat oynalari bo'limi: chapda nima ekani, o'ngda maydonlari; telefonda
 * ustma-ust. Rad etilgan (egasi, 2026-12-08): pastdagi yopiq qatorlar —
 * ishchi haqi va qo'shimchalar ko'rinmay, «umuman yoqmadi».
 */
export function ServiceFormSection({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-6 gap-y-3 border-t border-border/70 py-5 first:border-t-0 first:pt-1 last:pb-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint ? <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  );
}
