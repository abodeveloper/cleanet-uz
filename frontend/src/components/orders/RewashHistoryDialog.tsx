import { RefreshCw } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useItemRewashHistory } from '@/modules/orders';
import { RewashHistoryList } from '@/components/orders/RewashHistoryList';
import { useTranslation } from '@/i18n';

interface RewashHistoryDialogProps {
  itemId: string;
  shortId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RewashHistoryDialog({
  itemId,
  shortId,
  open,
  onOpenChange,
}: RewashHistoryDialogProps) {
  const { t } = useTranslation();
  const { data, isLoading } = useItemRewashHistory(itemId, open);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCw className="size-4 text-orange-600" />
            {t('tasks.queue.rewashHistoryTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('tasks.queue.rewashHistoryDesc', { shortId })}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <RewashHistoryList entries={data} isLoading={isLoading} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
