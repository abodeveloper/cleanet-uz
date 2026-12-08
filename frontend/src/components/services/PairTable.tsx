import type { ReactNode } from 'react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

type Pair = { id: string; name: string };

/**
 * Har turga bir qator, ustunlarda sonlar (haq, tezkor narx). Telefonda nomi
 * sonlar ustida. Bitta turda jadval yo'q — oddiy maydonlar.
 */
export function PairTable<K extends string>({
  items,
  columns,
  field,
}: {
  items: Pair[];
  columns: { key: K; label: string }[];
  /** `null` — bu turda bunday son yo'q. */
  field: (item: Pair, key: K, label: string) => ReactNode | null;
}) {
  const { t } = useTranslation();
  if (items.length === 1) {
    return (
      <div className="grid gap-2 sm:grid-cols-3">
        {columns.map((c) => (
          <label key={c.key} className="block">
            <span className="mb-1.5 block text-xs text-muted-foreground">{c.label}</span>
            {field(items[0], c.key, c.label)}
          </label>
        ))}
      </div>
    );
  }
  const row = 'grid grid-cols-(--cols) gap-2 sm:grid-cols-[11.125rem_minmax(0,1fr)] sm:items-center';
  // Bitta ustun ham ikki ustunlik kenglikda: son butun qatorga cho'zilmasin, ostidagi haq bilan tekis tursin.
  const cells = cn('contents sm:grid sm:gap-2', columns.length === 1 ? 'sm:grid-cols-2' : 'sm:grid-cols-(--cols)');
  return (
    <div
      className="space-y-2 max-sm:space-y-3"
      style={{ '--cols': `repeat(${columns.length}, minmax(0, 1fr))` } as React.CSSProperties}
    >
      <div className={`${row} text-xs text-muted-foreground`}>
        <span className="max-sm:hidden" />
        <div className={cells}>
          {columns.map((c) => (
            <span key={c.key} className="self-end">
              {c.label}
            </span>
          ))}
        </div>
      </div>
      {items.map((x) => {
        const item = { ...x, name: x.name || t('servicesPage.grid.unnamed') };
        return (
          <div key={x.id} className={row}>
            <p className="text-sm font-medium wrap-break-word max-sm:col-span-full">{item.name}</p>
            <div className={cells}>
              {columns.map((c) => (
                <div key={c.key}>
                  {field(item, c.key, `${item.name}: ${c.label}`) ?? (
                    <span className="flex h-10 items-center px-3 text-sm text-muted-foreground">—</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
