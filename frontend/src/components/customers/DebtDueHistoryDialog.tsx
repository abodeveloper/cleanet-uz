import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { DebtDueHistoryList } from '@/components/customers/DebtDueHistoryList';
import { useTranslation } from '@/i18n';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
};

export function DebtDueHistoryDialog({
  open,
  onOpenChange,
  customerId,
}: Props) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('customers.debt.dueHistory')}</DialogTitle>
          <DialogDescription>
            {t('customers.debt.dueHistoryHint')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <DebtDueHistoryList
            customerId={customerId}
            enabled={open}
            className="max-h-[min(60vh,28rem)]"
          />
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
