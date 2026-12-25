import { useState } from 'react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber } from '@/lib/number-format';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { expressUnitPrice, filterServicesForFulfillment } from '@/modules/services';

const SHORT = 4;

/**
 * Tezkor tanlanganda narx farqi. Buyurtma ochilayotganda buyum hali
 * tanlanmagan, shuning uchun bitta narx emas, ro'yxat: avval murojaatda
 * so'ralgani, keyin eng ko'p ishlatiladigani — operator mijozga shu yerdan
 * aytadi. `services` — XOM katalog: `catalogForFulfillment` dan o'tgani
 * standart narxni tezkori bilan almashtirib qo'ygan bo'ladi.
 */
export function ExpressPriceList({ services, requested = [] }: { services: OrderFormService[]; requested?: string[] }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const [all, setAll] = useState(false);
  const rows = filterServicesForFulfillment(services, 'workshop')
    .map((s) => ({ s, express: expressUnitPrice(s) }))
    .sort((a, b) => Number(requested.includes(b.s.id)) - Number(requested.includes(a.s.id)));
  if (!rows.length) return null;
  const missing = rows.filter((r) => r.express == null).length;
  if (missing === rows.length) {
    return <InfoCallout tone="warning">{t('createOrder.express.noneSet')}</InfoCallout>;
  }
  const shown = all ? rows : rows.slice(0, SHORT);
  return (
    <div className="space-y-2" data-express-prices>
      <div className="rounded-xl border border-border">
        <p className="px-3.5 pt-3 pb-1 text-sm font-medium">{t('createOrder.express.title')}</p>
        <ul className="divide-y divide-border/70">
          {shown.map(({ s, express }) => (
            <li key={s.id} className="flex items-baseline justify-between gap-4 px-3.5 py-2.5 text-sm">
              <span className="min-w-0 break-words">{s.name}</span>
              <span className="shrink-0 text-right tabular-nums">
                <span className="block whitespace-nowrap">
                  <span className="font-semibold">{formatNumber(express ?? s.pricePerUnit)}</span>
                  <span className="text-muted-foreground"> {t('serviceAddons.perUnit', { unit: serviceUnits[s.unitType] ?? s.unitType })}</span>
                </span>
                <span className="block text-xs text-muted-foreground">
                  {express == null
                    ? t('createOrder.express.notSet')
                    : t('createOrder.express.standard', { price: formatNumber(s.pricePerUnit) })}
                </span>
              </span>
            </li>
          ))}
        </ul>
        {rows.length > SHORT ? (
          <div className="border-t border-border/70 px-1.5 py-1">
            <Button type="button" size="sm" variant="ghost" className="text-primary hover:text-primary" onClick={() => setAll(!all)}>
              {all ? t('createOrder.express.less') : t('createOrder.express.more', { count: rows.length - SHORT })}
            </Button>
          </div>
        ) : null}
      </div>
      {missing ? <InfoCallout tone="warning">{t('createOrder.express.someMissing', { count: missing })}</InfoCallout> : null}
    </div>
  );
}
