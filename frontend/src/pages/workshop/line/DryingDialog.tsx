import { MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import type { WorkshopItemCard } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { placeWithArea } from '@/modules/orders/utils/physical-locations';
import { dryingState, dryingTimeKey } from '@/pages/tasks/drying-state';

/**
 * «Qurimoqda» kartochkasi bosilganda: HAMMA quriyotgan buyum — gilam qadoqlashga,
 * parda dazmolga boradi. Qadoqlash sahifasida faqat o'ziniki turadi, shuning
 * uchun kartochka u yerga emas, shu ro'yxatga olib boradi.
 */
export function DryingDialog({ items, open, onClose }: { items: WorkshopItemCard[]; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const now = useNow(open);
  const dryingSorted = [...items].sort((a, b) => b.durationMinutes - a.durationMinutes);
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('linePage.status.dryingList')}</DialogTitle>
          <DialogDescription>{t('linePage.status.dryingHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          {dryingSorted.length ? (
            <ul className="divide-y divide-divider">
              {dryingSorted.map((i) => {
                const dry = dryingState(i.washedAt, i.dryReadyAt, now);
                // Qabul joyi bu yerda yozilmaydi: buyum endi u yerda emas, ro'yxat
                // esa «quritishda qayerda» degan savolga javob.
                const place = placeWithArea(i.dryingLocation, i.dryingAreaName) || null;
                return (
                  <li key={i.itemId} className="py-3 text-sm first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <p className="font-medium">{i.serviceName}</p>
                        <p className="text-[13px] text-muted-foreground">
                          <span className="mr-1.5 font-mono font-semibold text-foreground">{formatShortId(i.shortId)}</span>
                          <Link to={`/orders/${i.orderId}`} className="hover:underline">
                            {t('operations.orderNum', { number: i.orderNumber })}
                          </Link>
                        </p>
                        <p className="text-[13px] text-muted-foreground">
                          {t('tasks.dryness.next', { name: (i.nextWork ?? t('washLines.job.pack')).toLowerCase() })}
                        </p>
                      </div>
                      <div className="sm:text-right">
                        {dry ? (
                          <>
                            <p className={dry.ready ? 'font-medium text-success' : 'text-muted-foreground'}>
                              {t(dry.ready ? 'tasks.drying.ready' : 'tasks.drying.drying')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {t('tasks.drying.passed', { time: formatDurationMinutes(dry.passed, t) })}
                              {', '}
                              {t(`tasks.drying.${dryingTimeKey(dry.usual, i.dryingMinutes)}`, { time: formatDurationMinutes(dry.usual, t) })}
                            </p>
                          </>
                        ) : (
                          <Badge variant="muted">{t('linePage.status.dryingNoTimer')}</Badge>
                        )}
                      </div>
                    </div>
                    {place ? (
                      <p className="mt-1.5 flex items-center gap-1.5 text-[13px]">
                        <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
                        {place}
                      </p>
                    ) : (
                      <p className="mt-1.5 text-[13px] text-amber-700 dark:text-amber-300">{t('linePage.status.dryingNoPlace')}</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title={t('linePage.status.dryingEmpty')} />
          )}
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
