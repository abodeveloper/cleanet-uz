import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Bosh sahifaning bitta bo'lagi: sarlavha, qisqa izoh, o'ngda o'sha sahifaga
 * havola. Hamma rolda BIR XIL va bittadan ustma-ust — yonma-yon ustunlar
 * chalg'itardi (egasi, 2026-12-27).
 */
export function HomeSection({
  title,
  hint,
  link,
  children,
}: {
  title: string;
  hint?: string | null;
  link?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {hint ? <span className="text-[13px] text-muted-foreground">{hint}</span> : null}
        {link ? (
          <Link
            to={link.to}
            className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline max-sm:-my-3 max-sm:py-3"
          >
            {link.label}
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

/** Ro'yxat va sonlar turadigan oq karta. */
export const HOME_LIST = 'overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]';
