import { useState } from 'react';
import { Info, Loader2 } from 'lucide-react';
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
import {
  useRecordPayment,
  useUpdatePayment,
  type PaymentType,
} from '@/modules/payroll';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';

export interface EditablePayment {
  id: string;
  amount: string;
  type: PaymentType;
  note: string | null;
}

interface RecordEmployeePaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string;
  workerName: string;
  balance: number;
  reimbursable: number;
  /** Berilsa — tahrirlash rejimi. */
  payment?: EditablePayment | null;
  /**
   * Cho'ntak chiqimi qatoridan ochilganda — tayyor tur va summa.
   * Summani chaqiruvchi NAVBAT bo'yicha hisoblaydi (eski xarajat
   * birinchi qoplanadi), shuning uchun bu yerda qayta hisoblanmaydi.
   */
  prefill?: { type: PaymentType; amount: number } | null;
}

export function RecordEmployeePaymentDialog({
  open,
  onOpenChange,
  workerId,
  workerName,
  balance,
  reimbursable,
  payment,
  prefill,
}: RecordEmployeePaymentDialogProps) {
  const { t } = useTranslation();
  const record = useRecordPayment();
  const update = useUpdatePayment();
  const isEdit = !!payment;
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<PaymentType>('advance');
  const [note, setNote] = useState('');

  // Ochilganda: tahrir bo'lsa — mavjud qiymatlar, aks holda — taklif qilingan
  // summa (avval qaytariladigan xarajat, keyin qoldiq).
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    if (payment) {
      setAmount(String(Number(payment.amount)));
      setType(payment.type);
      setNote(payment.note ?? '');
      return;
    }
    setNote('');
    if (prefill) {
      setType(prefill.type);
      setAmount(String(Math.round(prefill.amount)));
      return;
    }
    if (reimbursable > 0) {
      setType('reimbursement');
      setAmount(String(Math.round(reimbursable)));
    } else if (balance > 0) {
      setType('settlement');
      setAmount(String(Math.round(balance)));
    } else {
      setType('advance');
      setAmount('');
    }
  });

  const amountNum = Number(amount);
  const isPending = record.isPending || update.isPending;
  const canSubmit = amountNum > 0 && !isPending;

  const submit = async () => {
    if (!canSubmit) return;
    if (isEdit && payment) {
      await update.mutateAsync({
        id: payment.id,
        amount: amountNum,
        type,
        note: note.trim(),
      });
    } else {
      await record.mutateAsync({
        workerId,
        amount: amountNum,
        type,
        note: note.trim() || undefined,
      });
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('payroll.accounts.editPayment')
              : t('payroll.accounts.recordPayment')}
          </DialogTitle>
          <DialogDescription>
            {t('payroll.accounts.payTitle', { name: workerName })}
            {!isEdit && (balance > 0 || reimbursable > 0) ? (
              <span className="mt-1 block text-muted-foreground">
                {reimbursable > 0 && (
                  <>
                    {t('payroll.accounts.reimbursable')}:{' '}
                    {formatMoney(reimbursable)}
                  </>
                )}
                {reimbursable > 0 && balance > 0 && ' · '}
                {balance > 0 && (
                  // «Qoldiq» yolg'iz turganda nimani anglatishi
                  // noaniq edi — kartadagidek ANIQ aytiladi.
                  <>
                    {t('payroll.accounts.companyOwes')}: {formatMoney(balance)}
                  </>
                )}
              </span>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('payroll.accounts.type')}</Label>
            <Select value={type} onValueChange={(v) => setType(v as PaymentType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="advance">
                  {t('payroll.accounts.advance')}
                </SelectItem>
                <SelectItem value="settlement">
                  {t('payroll.accounts.settlement')}
                </SelectItem>
                <SelectItem value="reimbursement">
                  {t('payroll.accounts.reimbursement')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>{t('payroll.accounts.amount')}</Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
            />
          </div>

          {type === 'reimbursement' && !isEdit ? (
            // Taqsimot NAVBAT bo'yicha: eski xarajat birinchi yopiladi.
            // Buni aytmasak, odam uchinchi qatorni tanlab pul bergach
            // ikkinchisi yopilganini ko'rib chalkashardi.
            <p className="flex items-start gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {t('payroll.accounts.reimburseQueueHint')}
            </p>
          ) : null}

          <div className="space-y-1.5">
            <Label>{t('payroll.accounts.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                // Namuna TANLANGAN turga mos bo'lsin: «avans / hisob-kitob»
                // degan umumiy matn xarajat qoplanishida nimani yozishni
                // aytmasdi.
                type === 'advance'
                  ? t('payroll.accounts.notePlaceholderAdvance')
                  : type === 'settlement'
                    ? t('payroll.accounts.notePlaceholderSettlement')
                    : t('payroll.accounts.notePlaceholderReimbursement')
              }
            />
          </div>
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={!canSubmit}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            {t('payroll.accounts.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
