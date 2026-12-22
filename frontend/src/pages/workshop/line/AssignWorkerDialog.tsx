import { useTranslation } from '@/i18n';
import { useWorkshopOps, type WorkshopItemCard } from '@/modules/operations';
import { formatShortId, useMeasureAndWash, useStartPackaging } from '@/modules/orders';
import { AssignPeopleDialog } from './AssignPeopleDialog';
import type { Side } from './labor-query';

/**
 * Xodim tayinlash: kim bo'sh va kimda nechta buyum borligi ko'rinadi. Avval shu
 * bo'lim xodimlari, keyin qolganlari (yordamga chaqirish mumkin, taqiq emas).
 */
export function AssignWorkerDialog({
  item,
  side,
  lineId,
  onClose,
}: {
  item: Pick<WorkshopItemCard, 'itemId' | 'serviceName' | 'shortId'>;
  side: Side;
  lineId: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  // Bandlik butun sexdan: boshqa bo'limda yuvayotgan odam «bo'sh» ko'rinmasin.
  const all = useWorkshopOps();
  const own = useWorkshopOps(lineId !== 'all', lineId);
  const wash = useMeasureAndWash();
  const pack = useStartPackaging();
  const staff = (data: typeof all.data) => ((side === 'wash' ? data?.washers : data?.packagers) ?? []).filter((w) => !w.inactive);
  const here = new Set(staff(own.data).map((w) => w.workerId));
  const group = (mine: boolean) =>
    staff(all.data)
      .filter((w) => (lineId === 'all' || here.has(w.workerId)) === mine)
      .map((w) => ({ id: w.workerId, name: w.workerName, active: w.activeCount }));
  const ready = all.data && (lineId === 'all' || own.data);
  return (
    <AssignPeopleDialog
      title={t(side === 'wash' ? 'linePage.assignWash' : 'linePage.assignPack')}
      description={`${item.serviceName}, ${formatShortId(item.shortId)}`}
      groups={
        ready
          ? [
              { key: 'own', people: group(true) },
              { key: 'other', title: t('linePage.otherLines'), people: group(false) },
            ]
          : undefined
      }
      pending={wash.isPending || pack.isPending}
      onAssign={(workerId) => {
        if (side === 'wash') wash.mutate({ itemId: item.itemId, leadWasherId: workerId }, { onSuccess: onClose });
        else pack.mutate({ itemId: item.itemId, leadPackagerId: workerId }, { onSuccess: onClose });
      }}
      onClose={onClose}
    />
  );
}
