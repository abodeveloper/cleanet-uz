import type { ReactNode } from 'react';
import { HintedLabel } from '@/components/common/HintedLabel';
import { cn } from '@/lib/utils';
import { HOME_LIST } from './HomeSection';

export type HomeFact = { key: string; label: string; hint?: string; value: string | number; sub?: ReactNode };

/** Bitta kartadagi uch-to'rt natija; telefonda ikki ustun. */
export function FactStrip({ facts, children }: { facts: HomeFact[]; children?: ReactNode }) {
  return (
    <div className={HOME_LIST}>
      <dl
        className={cn(
          'grid grid-cols-2 [&>*]:border-divider max-md:[&>*:nth-child(even)]:border-l max-md:[&>*:nth-child(n+3)]:border-t max-md:[&>*:last-child:nth-child(odd)]:col-span-2 md:divide-x md:divide-divider',
          facts.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4',
        )}
      >
        {facts.map((f) => (
          <div key={f.key} className="min-w-0 px-3.5 py-3.5 sm:px-5">
            <dt className="text-[13px] leading-snug text-muted-foreground">
              {f.hint ? <HintedLabel label={f.label} hint={f.hint} /> : f.label}
            </dt>
            <dd className="mt-0.5 break-words text-lg font-bold leading-snug tabular-nums sm:text-xl">{f.value}</dd>
            {f.sub ? <dd className="mt-0.5 break-words text-[13px] leading-snug text-muted-foreground">{f.sub}</dd> : null}
          </div>
        ))}
      </dl>
      {children}
    </div>
  );
}
