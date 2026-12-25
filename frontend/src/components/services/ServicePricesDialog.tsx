import { useState } from 'react';
import { useRateChangeToast } from '@/components/payroll/PendingRateChanges';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { ExtraPricesFields } from '@/components/services/ExtraPricesFields';
import { PriceGridFields } from '@/components/services/PriceGridFields';
import { TemplateRatesFields } from '@/components/services/TemplateRatesFields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { DEFAULT_RATE_EFFECTIVE, rateEffectiveValue, useRateCorrectable, type RateEffectiveState } from '@/modules/payroll';
import {
  extraPriceKeys,
  gridOfServices,
  gridProblem,
  ratedCells,
  ratedPairs,
  rateKeys,
  ratesOfServices,
  removedIds,
  savedRates,
  setCells,
  useUpdateServicePrices,
  type ServiceCategory,
} from '@/modules/services';

/** Kategoriyaning hamma narxi va ishchi haqi bir oynada: o'lcham × tur. Tezkor va joyida narxi ham shu yerda. */
export function ServicePricesDialog({ category, onClose }: { category: ServiceCategory; onClose: () => void }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const save = useUpdateServicePrices();
  // Ochilgandagi turlar: fonda yangilangan ro'yxat yozilayotgan narxni almashtirmasin.
  const [before] = useState(category.types);
  const [grid, setGrid] = useState(() => gridOfServices(before));
  const [rates, setRates] = useState(() => ratesOfServices(before));
  const [effective, setEffective] = useState<RateEffectiveState>(DEFAULT_RATE_EFFECTIVE);
  const rateToast = useRateChangeToast();
  const [checked, setChecked] = useState(false);
  const unit = serviceUnits[before[0].unitType] ?? before[0].unitType;
  const problem = gridProblem(grid);
  const gone = removedIds(grid, before);
  const saved = savedRates(grid, before);
  const pairs = ratedPairs(grid);
  const { cells, changed, reduced } = ratedCells(grid, rates, saved);
  const correctable = useRateCorrectable('service_rates', { enabled: reduced }).data ?? false;
  const places = new Set(pairs.flatMap((p) => rateKeys(saved[p.id].scope)));
  const scope = !places.has('onSite') ? 'workshop' : places.has('washer') ? 'both' : 'on_site';
  const submit = async () => {
    setChecked(true);
    if (problem) return;
    const res = await save.mutateAsync({
      key: category.key,
      cells,
      removeIds: gone,
      ...(changed ? { rateEffectiveFrom: rateEffectiveValue(effective) } : {}),
    });
    rateToast(res.rateChange);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl lg:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t('servicesPage.grid.title', { name: category.name })}</DialogTitle>
          <DialogDescription>{t('servicesPage.grid.lead')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <PriceGridFields grid={grid} onChange={setGrid} unit={unit} checked={checked} />
          <ExtraPricesFields
            rows={pairs.map((p) => ({ ...p, ...grid.cells[p.id], id: p.id, keys: extraPriceKeys(saved[p.id].scope) }))}
            onChange={(key, values) => setGrid((g) => setCells(g, key, values))}
            unit={unit}
            className="mt-5 pt-5 pb-1"
          />
          {pairs.length ? (
            <TemplateRatesFields
              scope={scope}
              unit={unit}
              items={pairs}
              value={rates}
              onChange={setRates}
              saved={saved}
              className="mt-5 px-0 pt-5 pb-1"
            />
          ) : null}
          {changed ? (
            <RateEffectivePicker value={effective} onChange={setEffective} reduction={reduced} correctable={correctable} className="mt-4" />
          ) : null}
        </DialogBody>
        <DialogFooter className="sm:items-center">
          <p className="text-sm text-muted-foreground sm:mr-auto" role="status">
            {checked && problem === 'price' ? (
              <span className="text-destructive">{t('servicesPage.grid.noPrice')}</span>
            ) : gone.length && !problem ? (
              t('servicesPage.grid.gone', { count: gone.length })
            ) : null}
          </p>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={save.isPending} onClick={() => void submit().catch(() => undefined)}>
            {t(save.isPending ? 'common.actions.saving' : 'common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
