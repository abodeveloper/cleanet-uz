import { Minus, Plus } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { EXPECTED_COUNT_MAX, setExpectedCount, type ExpectedItem } from '@/modules/orders/utils/expected-items';
import { norm } from '@/modules/services/utils/price-grid';
import { groupServiceTiles } from '@/pages/tasks/service-tiles';

/**
 * Mijoz aytgan buyumlar va soni. Turi va o'lchami ATAYLAB so'ralmaydi: telefonda
 * ma'lum emas, operator taxmin qilib yozgani haydovchida mos kelmay qolardi
 * (2026-12-25). Tor joyda belgilangani tepaga to'liq qator bo'lib chiqadi.
 */
export function ExpectedItemsPicker({
  services,
  value,
  onChange,
}: {
  /** Shu bajarish turiga mos xizmatlar. */
  services: OrderFormService[];
  value: ExpectedItem[];
  onChange: (next: ExpectedItem[]) => void;
}) {
  const { t } = useTranslation();
  const tiles: { name: string; kind?: string | null }[] = groupServiceTiles(services);
  // So'rovdan kelgan, katalogda endi yo'q buyum ham ko'rinib tursin.
  const all = [...tiles, ...value.filter((v) => !tiles.some((x) => norm(x.name) === norm(v.name)))];

  return (
    <div className="@container">
      <div className="grid grid-cols-3 gap-2 @lg:grid-cols-4 @xl:grid-cols-5 @lg:gap-2.5">
        {value.length && value.length < all.length ? (
          <p className="col-span-3 mt-1 text-sm font-medium @lg:hidden">{t('createOrder.said.addMore')}</p>
        ) : null}
        {all.map((tile) => {
          const count = value.find((v) => norm(v.name) === norm(tile.name))?.count ?? 0;
          const set = (n: number) => onChange(setExpectedCount(value, tile, n));
          const art = <ServiceArt flat name={tile.name} kind={tile.kind} size={42} />;
          if (!count) {
            return (
              <button
                key={norm(tile.name)}
                type="button"
                onClick={() => set(1)}
                aria-label={t('createOrder.said.addOne', { name: tile.name })}
                className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg border border-border px-1.5 py-2.5 text-center transition-colors hover:bg-muted/50 @lg:gap-2"
              >
                {art}
                <span className="w-full text-[13px] font-medium leading-tight @lg:text-sm">{tile.name}</span>
                <span className="mt-auto hidden h-8 items-center gap-1 text-sm font-medium text-muted-foreground @lg:flex" aria-hidden>
                  <Plus className="size-3.5" />
                  {t('createOrder.said.add')}
                </span>
              </button>
            );
          }
          return (
            <div
              key={norm(tile.name)}
              className={cn(
                'order-first col-span-3 flex min-w-0 items-center gap-3 rounded-lg border border-primary bg-primary/5 px-2.5 py-2 ring-1 ring-primary',
                '@lg:order-none @lg:col-span-1 @lg:flex-col @lg:gap-2 @lg:px-1.5 @lg:py-2.5 @lg:text-center',
              )}
            >
              {art}
              <span className="min-w-0 flex-1 text-sm font-medium leading-tight @lg:flex-none">{tile.name}</span>
              <span className="flex shrink-0 items-center @lg:mt-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 @lg:size-8"
                  onClick={() => set(count - 1)}
                  aria-label={t('createOrder.said.removeOne', { name: tile.name })}
                >
                  <Minus className="size-3.5" />
                </Button>
                <input
                  inputMode="numeric"
                  value={count}
                  // O'chirib qayta yozayotganda qator yo'qolib qolmasin — bo'sh bo'lsa 1.
                  onChange={(e) => set(Number(e.target.value.replace(/\D/g, '')) || 1)}
                  onFocus={(e) => e.target.select()}
                  aria-label={t('createOrder.said.countOf', { name: tile.name })}
                  className="w-10 rounded bg-transparent text-center text-base font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring/60 @lg:w-8"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-10 @lg:size-8"
                  disabled={count >= EXPECTED_COUNT_MAX}
                  onClick={() => set(count + 1)}
                  aria-label={t('createOrder.said.addOne', { name: tile.name })}
                >
                  <Plus className="size-3.5" />
                </Button>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
