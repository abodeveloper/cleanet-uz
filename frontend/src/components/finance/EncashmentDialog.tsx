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
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { useRecordEncashment } from '@/modules/reports';
import { useTranslation } from '@/i18n';

interface EncashmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Joriy kassa yopish sanasi — muvaffaqiyatdan keyin cache yangilanadi. */
  date: string;
}

/** Inkassatsiya — kassadan naqdni bank/seyfga chiqarish. */
export function EncashmentDialog({
  open,
  onOpenChange,
  date,
}: EncashmentDialogProps) {
  const { t } = useTranslation();
  const encash = useRecordEncashment(date);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  const value = Number(amount);
  const valid = Number.isFinite(value) && value > 0;

  const submit = () => {
    if (!valid) return;
    encash.mutate(
      { amount: value, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setAmount('');
          setNote('');
          onOpenChange(false);
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('finance.cashClose.encashTitle')}</DialogTitle>
          <DialogDescription>
            {t('finance.cashClose.encashDesc')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <div>
            <Label className="mb-1.5 block">
              {t('finance.cashClose.encashAmountLabel')}
            </Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
              autoFocus
              className="h-11 text-lg font-semibold tabular-nums"
            />
          </div>
          <div>
            <Label className="mb-1.5 block">
              {t('finance.cashClose.encashNoteLabel')}
            </Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('finance.cashClose.encashNotePlaceholder')}
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={encash.isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={!valid || encash.isPending}
          >
            {encash.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('finance.cashClose.encashConfirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
