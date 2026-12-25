import { useState } from 'react';
import { PairTable } from '@/components/services/PairTable';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { fillExpress, type ExtraPriceKey } from '@/modules/services';

type ExtraPriceRow = {
  id: string;
  name: string;
  /** Asosiy narx — bo'sh katakda ko'rinib turadi, o'sha olinadi. */
  price: string;
  express?: string;
  onSite?: string;
  /** Bu turda so'raladigan narxlar (joyida yuviladiganda tezkor yo'q). */
  keys: ExtraPriceKey[];
};

/** Tezkor va joyida narxi: «Narxlar» oynasi va shablondan qo'shishda. */
export function ExtraPricesFields({
  rows,
  onChange,
  unit,
  className,
}: {
  rows: ExtraPriceRow[];
  onChange: (key: ExtraPriceKey, values: Record<string, string>) => void;
  unit: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [percent, setPercent] = useState('30');
  const [filled, setFilled] = useState<Record<string, string>>({});
  const keys = (['express', 'onSite'] as const).filter((k) => rows.some((x) => x.keys.includes(k)));
  if (!keys.length) return null;
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fill = fillExpress(
    rows.filter((r) => r.keys.includes('express')),
    percent,
    filled,
  );
  return (
    <div className={cn('space-y-3 border-t border-border/70', className)} data-extra-prices>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <p className="text-sm font-semibold">
            {t(keys.length === 2 ? 'servicesPage.grid.extraPrices' : `servicesPage.type.${keys[0]}Price`)}
          </p>
          <p className="text-xs text-muted-foreground">{t('servicesPage.grid.extraHint')}</p>
        </div>
        {keys.includes('express') ? (
          <div className="flex items-end gap-2 max-sm:w-full" data-express-fill>
            <label className="max-sm:min-w-0 max-sm:flex-1">
              <span className="mb-1.5 block whitespace-nowrap text-xs text-muted-foreground">{t('servicesPage.grid.fillPercent')}</span>
              <MoneyInput value={percent} onChange={setPercent} suffix="%" className="h-10 px-3 sm:w-40" />
            </label>
            <Button
              type="button"
              variant="outline"
              className="h-10 shrink-0"
              disabled={!Object.keys(fill).length}
              onClick={() => {
                setFilled((all) => ({ ...all, ...fill }));
                onChange('express', fill);
              }}
            >
              {t('servicesPage.grid.fillEmpty')}
            </Button>
          </div>
        ) : null}
      </div>
      <PairTable
        items={rows}
        columns={keys.map((key) => ({ key, label: `${t(`servicesPage.type.${key}Price`)}, ${t('serviceAddons.perUnit', { unit })}` }))}
        field={({ id }, key, label) => {
          const row = byId.get(id);
          return row?.keys.includes(key) ? (
            <MoneyInput
              aria-label={label}
              value={row[key] ?? ''}
              placeholder={row.price ? formatNumber(row.price) : undefined}
              onChange={(v) => onChange(key, { [id]: v })}
              className="h-10 px-3"
            />
          ) : null;
        }}
      />
    </div>
  );
}
