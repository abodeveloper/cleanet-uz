import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ComplaintItemsPicker, type ComplaintPickItem } from './ComplaintItemsPicker';
import { RatingReasonPicker } from './RatingReasonPicker';
import { useOpenStaffComplaint } from '@/modules/quality-complaints';
import { useTranslation } from '@/i18n';

/**
 * Operator: mijoz o'zi qo'ng'iroq qilib norozi bo'ldi — «Shikoyatni qayd
 * etish». Topshirishdagi e'tiroz bilan bir xil savollar (buyum, sabab, izoh);
 * shikoyat darhol ochiladi, kutilayotgan sifat qo'ng'irog'i bekor bo'ladi.
 */
export function RecordComplaintDialog({
  open,
  onOpenChange,
  orderId,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderId: string;
  items: ComplaintPickItem[];
}) {
  const { t } = useTranslation();
  const K = 'qualityComplaints.record';
  const openComplaint = useOpenStaffComplaint();
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [prevOpen, setPrevOpen] = useState(open);
  if (prevOpen !== open) {
    setPrevOpen(open);
    if (open) {
      setItemIds([]);
      setReason('');
      setNote('');
    }
  }
  const canSave = !!reason || !!note.trim();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${K}.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.description`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <ComplaintItemsPicker items={items} value={itemIds} onChange={setItemIds} />
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              {t('qualityComplaints.reasonLabel')}
            </label>
            <RatingReasonPicker value={reason} onChange={setReason} />
          </div>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t(`${K}.notePlaceholder`)}
            rows={3}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={!canSave || openComplaint.isPending}
            onClick={() =>
              openComplaint.mutate(
                {
                  orderId,
                  kind: 'manual',
                  ...(reason ? { reason } : {}),
                  ...(note.trim() ? { note: note.trim() } : {}),
                  itemIds,
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {t(`${K}.save`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
