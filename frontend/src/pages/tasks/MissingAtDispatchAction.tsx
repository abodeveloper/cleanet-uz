import { useState } from 'react';
import { PackageX } from 'lucide-react';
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
import {
  isDispatchMissingStatus,
  useReportItemMissingAtDispatch,
} from '@/modules/orders';
import { warnOverpaid } from '@/components/orders/warn-overpaid';
import { useTranslation } from '@/i18n';

/**
 * Sexdan berish / ombor kartasida «Buyum topilmadi».
 *
 * Ruxsat ekranda emas — server `WAREHOUSE_DISPATCH` bilan tekshiradi.
 * Chaqiruvchi faqat tirik + javon/ombor bosqichidagi qatorga tugma qo'yadi.
 */
export function useMissingAtDispatchUi() {
  const { t } = useTranslation();
  const report = useReportItemMissingAtDispatch();
  const [target, setTarget] = useState<{
    id: string;
    shortId: string;
  } | null>(null);
  const [reason, setReason] = useState('');

  const open = (item: { id: string; shortId: string; itemStatus: string }) => {
    if (!isDispatchMissingStatus(item.itemStatus)) return;
    setTarget({ id: item.id, shortId: item.shortId });
    setReason('');
  };

  const close = () => {
    setTarget(null);
    setReason('');
  };

  const submit = async () => {
    if (!target || reason.trim().length < 3) return;
    const result = await report.mutateAsync({
      itemId: target.id,
      reason: reason.trim(),
    });
    close();
    warnOverpaid(result);
  };

  const dialog = (
    <Dialog
      open={!!target}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('tasks.dispatchMissing.title')}</DialogTitle>
          <DialogDescription>
            {t('tasks.dispatchMissing.description', {
              shortId: target?.shortId ?? '',
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-2">
          <label className="block text-xs font-medium text-muted-foreground">
            {t('tasks.dispatchMissing.reasonLabel')}
          </label>
          <Textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('tasks.dispatchMissing.reasonPlaceholder')}
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length < 3 || report.isPending}
            onClick={() => void submit()}
          >
            {t('tasks.dispatchMissing.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  const rowButton = (item: {
    id: string;
    shortId: string;
    itemStatus: string;
  }) => {
    if (!isDispatchMissingStatus(item.itemStatus)) return null;
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-8 gap-1 text-destructive hover:text-destructive"
        onClick={() => open(item)}
      >
        <PackageX className="size-3.5" />
        {t('tasks.dispatchMissing.action')}
      </Button>
    );
  };

  return { dialog, rowButton, open };
}
