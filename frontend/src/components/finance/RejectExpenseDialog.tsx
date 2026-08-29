import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useRejectExpense, type Expense } from '@/modules/expenses';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';

interface RejectExpenseDialogProps {
  expense: Expense | null;
  onClose: () => void;
}

export function RejectExpenseDialog({ expense, onClose }: RejectExpenseDialogProps) {
  const { t } = useTranslation();
  const reject = useRejectExpense();
  const [reason, setReason] = useState('');

  // Yangi chiqim tanlanganda sabab tozalanadi.
  useOnValueChange(expense, (next) => {
    if (next) setReason('');
  });

  return (
    <Dialog open={expense !== null} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('expenses.rejectTitle')}</DialogTitle>
          <DialogDescription>
            {t('expenses.rejectDesc', { amount: formatMoney(expense?.amount ?? '0') })}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-1.5">
          <Label>{t('expenses.rejectReasonLabel')}</Label>
          <Textarea
            placeholder={t('expenses.rejectReasonPlaceholder')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              if (!expense) return;
              reject.mutate(
                { id: expense.id, reason: reason.trim() || undefined },
                { onSuccess: onClose },
              );
            }}
            disabled={reject.isPending}
          >
            {reject.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('expenses.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
