import { useState } from 'react';
import { PriceGridFields } from '@/components/services/PriceGridFields';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { gridCells, gridOfServices, gridProblem, removedIds, useUpdateServicePrices, type ServiceCategory } from '@/modules/services';

/** Kategoriyaning hamma narxi bir oynada: o'lcham × tur. Haq, tezkor narx — turning o'zida. */
export function ServicePricesDialog({ category, onClose }: { category: ServiceCategory; onClose: () => void }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const save = useUpdateServicePrices();
  // Ochilgandagi turlar: fonda yangilangan ro'yxat yozilayotgan narxni almashtirmasin.
  const [before] = useState(category.types);
  const [grid, setGrid] = useState(() => gridOfServices(before));
  const [checked, setChecked] = useState(false);
  const unit = serviceUnits[before[0].unitType] ?? before[0].unitType;
  const problem = gridProblem(grid);
  const gone = removedIds(grid, before);
  const submit = async () => {
    setChecked(true);
    if (problem) return;
    await save.mutateAsync({ key: category.key, cells: gridCells(grid), removeIds: gone });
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
