import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatShortId, type QueueItem } from '@/modules/orders';
import { QueueItemCard } from '@/pages/tasks/TaskCards';

/**
 * Boshlash va tugatish oynasi: o'lcham, narx, yordamchi, ulush, joy va yorliq
 * qoidalari — navbat kartasining o'zi (`QueueItemCard`), bu yerda takrorlanmaydi.
 */
export function LaborItemDialog({
  item,
  side,
  title,
  onClose,
}: {
  item: QueueItem;
  side: 'wash' | 'pack';
  title: string;
  onClose: () => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {formatShortId(item.shortId)} · {item.itemName || item.serviceName} · №{' '}
            {item.orderNumber} · {item.customerFullName}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="px-0 py-0">
          <QueueItemCard item={item} embedded laborRole={side === 'wash' ? 'washer' : 'packager'} onDone={onClose} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
