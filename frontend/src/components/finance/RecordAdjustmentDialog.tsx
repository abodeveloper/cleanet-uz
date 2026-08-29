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
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useRecordAdjustment, type AdjustmentType } from '@/modules/payroll';
import { useTranslation } from '@/i18n';

interface RecordAdjustmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string;
  workerName: string;
}

export function RecordAdjustmentDialog({
  open,
  onOpenChange,
  workerId,
  workerName,
}: RecordAdjustmentDialogProps) {
  const { t } = useTranslation();
  const record = useRecordAdjustment();
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<AdjustmentType>('bonus');
  const [note, setNote] = useState('');
  const [paidInCash, setPaidInCash] = useState(true);

  // Dialog ochilganda forma tozalanadi.
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setAmount('');
    setType('bonus');
    setNote('');
    setPaidInCash(true);
  });

  const handleSubmit = async () => {
    const n = Number(amount);
    if (!n || n <= 0) return;
    if (note.trim().length < 2) return;
    await record.mutateAsync({
      workerId,
      type,
      amount: n,
      note: note.trim(),
      paidInCash: type === 'bonus' ? paidInCash : false,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('payroll.adjustment.title')}</DialogTitle>
          <DialogDescription>
            {workerName} — {t('payroll.adjustment.description')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.type')}</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                const next = v as AdjustmentType;
                setType(next);
                if (next === 'bonus') setPaidInCash(true);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bonus">
                  {t('payroll.adjustment.bonus')}
                </SelectItem>
                <SelectItem value="penalty">
                  {t('payroll.adjustment.penalty')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.amount')}</Label>
            <MoneyInput value={amount} onChange={setAmount} />
          </div>

          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('payroll.adjustment.notePlaceholder')}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t('payroll.adjustment.noteHint')}
            </p>
          </div>

          {type === 'bonus' ? (
            <label className="flex items-start gap-2 rounded-lg border border-border px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={paidInCash}
                onChange={(e) => setPaidInCash(e.target.checked)}
              />
              <span>
                <span className="font-medium">
                  {t('payroll.adjustment.paidInCash')}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {t('payroll.adjustment.paidInCashHint')}
                </span>
              </span>
            </label>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              record.isPending ||
              !Number(amount) ||
              note.trim().length < 2
            }
          >
            {record.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              t('common.actions.save')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
