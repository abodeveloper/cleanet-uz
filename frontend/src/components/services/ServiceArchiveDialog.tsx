import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber } from '@/lib/number-format';
import { useRestoreService, type CatalogService } from '@/modules/services';

/** Arxivdagi turlar: ko'rish va qaytarish. Butunlay o'chirish yo'q — buyurtmalar bog'langan. */
export function ServiceArchiveDialog({ services, onClose }: { services: CatalogService[]; onClose: () => void }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { serviceUnits } = useLabels();
  const restore = useRestoreService();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('servicesPage.archive.title')}</DialogTitle>
          <DialogDescription>{t('servicesPage.archive.hint')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <ul className="divide-y divide-border/70">
            {services.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0" data-archived={s.id}>
                <ServiceArt flat name={s.categoryName} kind={s.categoryKind} size={40} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{s.variantName ? `${s.categoryName}, ${s.variantName}` : s.name}</p>
                  <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                    <span className="whitespace-nowrap tabular-nums">
                      {formatNumber(s.pricePerUnit)} so‘m/{serviceUnits[s.unitType] ?? s.unitType}
                    </span>
                    {s.archivedAt ? <span>{t('servicesPage.archive.since', { date: formatDate(s.archivedAt) })}</span> : null}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" disabled={restore.isPending} onClick={() => restore.mutate(s.id)}>
                  {t('servicesPage.archive.restore')}
                </Button>
              </li>
            ))}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
