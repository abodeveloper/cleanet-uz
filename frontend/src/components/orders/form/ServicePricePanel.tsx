import { Fragment, useState } from 'react';
import { InfoCallout } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { ExpectedItem } from '@/modules/orders/utils/expected-items';
import { filterServicesForFulfillment, unitPrices, workPrices, type AddonLeg } from '@/modules/services';
import { norm } from '@/modules/services/utils/price-grid';
import { groupServiceTiles, serviceNameParts, type ServiceTile } from '@/pages/tasks/service-tiles';

/**
 * Narxlar — operator mijozga AYTISHI uchun, buyurtmaga yozilmaydi. Belgilangan
 * buyumlarniki o'zi chiqadi, boshqasi qidiriladi. `services` — XOM katalog:
 * `catalogForFulfillment` dan o'tgani standart narxni tezkori bilan almashtirib
 * qo'ygan bo'ladi.
 */
export function ServicePricePanel({
  services,
  said,
  onSite,
  express,
  skipLegs,
}: {
  services: OrderFormService[];
  said: ExpectedItem[];
  onSite: boolean;
  /** Tezkor tanlangan — tezkor ustun asosiy bo'ladi. */
  express: boolean;
  /** Mijoz o'zi olib kelsa/ketsa bajarilmaydigan uydagi ishlar. */
  skipLegs: AddonLeg[];
}) {
  const { t } = useTranslation();
  const [looked, setLooked] = useState('');
  const tiles = groupServiceTiles(filterServicesForFulfillment(services, onSite ? 'on_site' : 'workshop'));
  if (!tiles.length) return null;
  const picked = tiles.filter((x) => said.some((i) => norm(i.name) === x.key));
  const extra = tiles.find((x) => x.key === looked && !picked.includes(x));
  const shown = extra ? [...picked, extra] : picked;
  const noExpress =
    !onSite && shown.some((x) => x.services.some((s) => unitPrices(s, false).express == null));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('createOrder.prices.title')}</CardTitle>
        <CardDescription>{t(shown.length ? 'createOrder.prices.hint' : 'createOrder.prices.pick')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {shown.map((tile) => (
          <TilePrices key={tile.key} tile={tile} onSite={onSite} express={express} skipLegs={skipLegs} />
        ))}
        {noExpress ? (
          express ? (
            <InfoCallout tone="warning">{t('createOrder.prices.expressMissing')}</InfoCallout>
          ) : (
            <p className="text-xs text-muted-foreground">{t('createOrder.prices.expressMissing')}</p>
          )
        ) : null}
        <SearchableSelect
          value={extra ? looked : ''}
          onValueChange={setLooked}
          options={tiles.filter((x) => !picked.includes(x)).map((x) => ({ value: x.key, label: x.name }))}
          placeholder={t('createOrder.prices.search')}
          searchPlaceholder={t('common.search.placeholder')}
          emptyMessage={t('common.search.noResults')}
        />
      </CardContent>
    </Card>
  );
}

function TilePrices({
  tile,
  onSite,
  express,
  skipLegs,
}: {
  tile: ServiceTile;
  onSite: boolean;
  express: boolean;
  skipLegs: AddonLeg[];
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const units = new Set(tile.services.map((s) => s.unitType));
  const label = (s: OrderFormService) => {
    const { item, variants } = serviceNameParts(s);
    const name = variants.length ? variants.join(', ') : item;
    // Bir buyumning turlari har xil birlikda sotilsa birlik qatorda aytiladi.
    return units.size > 1 ? `${name}, 1 ${serviceUnits[s.unitType]}` : name;
  };
  const works = onSite ? [] : workPrices(tile.services, label, skipLegs);
  const head = 'text-xs text-muted-foreground';
  const main = 'font-semibold';

  return (
    <section className="border-t border-border/70 pt-4 first:border-t-0 first:pt-0">
      <div className="flex items-center gap-2.5">
        <ServiceArt flat name={tile.name} kind={tile.kind} size={32} />
        <h3 className="min-w-0 flex-1 text-[15px] font-semibold leading-tight">{tile.name}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">
          {units.size === 1
            ? t('createOrder.prices.perUnit', { unit: serviceUnits[tile.services[0]!.unitType] })
            : t('createOrder.prices.inSom')}
        </span>
      </div>
      <div
        className={cn(
          'mt-2.5 grid gap-x-3 gap-y-1.5 text-sm tabular-nums',
          onSite ? 'grid-cols-[minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_auto_auto]',
        )}
      >
        <span className={head}>{t('createOrder.prices.type')}</span>
        <span className={cn(head, 'text-right')}>{t(onSite ? 'createOrder.prices.price' : 'orderType.standard')}</span>
        {onSite ? null : <span className={cn(head, 'min-w-14 text-right')}>{t('orderType.express')}</span>}
        {tile.services.map((s) => {
          const p = unitPrices(s, onSite);
          return (
            <Fragment key={s.id}>
              <span className="min-w-0 break-words">{label(s)}</span>
              <span className={cn('whitespace-nowrap text-right', (!express || onSite) && main)}>{formatNumber(p.price)}</span>
              {onSite ? null : (
                <span className={cn('whitespace-nowrap text-right', p.express == null ? 'text-muted-foreground' : express && main)}>
                  {p.express == null ? t('createOrder.prices.noExpress') : formatNumber(p.express)}
                </span>
              )}
            </Fragment>
          );
        })}
      </div>
      {works.length ? (
        <div className="mt-3 space-y-1 rounded-lg bg-muted/45 px-3 py-2.5 text-sm">
          <p className="text-xs text-muted-foreground">{t('createOrder.prices.works')}</p>
          {works.map((w) => (
            <p key={`${w.name}${w.price}${w.only.join()}`} className="flex justify-between gap-3">
              <span className="min-w-0">
                {w.name}
                {w.only.length ? <span className="text-muted-foreground"> ({w.only.join('; ')})</span> : null}
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">
                +{formatNumber(w.price)}
                {w.perPiece ? <span className="text-muted-foreground"> {t('createOrder.prices.perPiece')}</span> : null}
              </span>
            </p>
          ))}
        </div>
      ) : null}
    </section>
  );
}
