import { PairTable } from '@/components/services/PairTable';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { extraPriceKeys, setCell, type PriceGrid, type SavedRates } from '@/modules/services';

/** Tezkor va joyida narxi: bo'sh katakda asosiy narx ko'rinib turadi — o'sha olinadi. */
export function ExtraPricesFields({
  grid,
  onChange,
  items,
  saved,
  unit,
}: {
  grid: PriceGrid;
  onChange: (next: PriceGrid) => void;
  items: { id: string; name: string }[];
  saved: SavedRates;
  unit: string;
}) {
  const { t } = useTranslation();
  const keysOf = (id: string) => extraPriceKeys(saved[id].scope);
  const keys = (['express', 'onSite'] as const).filter((k) => items.some((x) => keysOf(x.id).includes(k)));
  if (!keys.length) return null;
  return (
    <div className="mt-5 space-y-3 border-t border-border/70 pt-5 pb-1" data-extra-prices>
      <div>
        <p className="text-sm font-semibold">
          {t(keys.length === 2 ? 'servicesPage.grid.extraPrices' : `servicesPage.type.${keys[0]}Price`)}
        </p>
        <p className="text-xs text-muted-foreground">{t('servicesPage.grid.extraHint')}</p>
      </div>
      <PairTable
        items={items}
        columns={keys.map((key) => ({ key, label: `${t(`servicesPage.type.${key}Price`)}, ${t('serviceAddons.perUnit', { unit })}` }))}
        field={(x, key, label) =>
          keysOf(x.id).includes(key) ? (
            <MoneyInput
              aria-label={label}
              value={grid.cells[x.id]?.[key] ?? ''}
              placeholder={grid.cells[x.id]?.price ? formatNumber(grid.cells[x.id].price) : undefined}
              onChange={(v) => onChange(setCell(grid, x.id, v, key))}
              className="h-10 px-3"
            />
          ) : null
        }
      />
    </div>
  );
}
