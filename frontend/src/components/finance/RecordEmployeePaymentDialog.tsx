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
  useRecordPayment,
  useUpdatePayment,
  type PaymentType,
} from '@/modules/payroll';
import { useTranslation, useFormatDate } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { todayIso } from '@/modules/payroll/open-period';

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
  /**
   * Xodimning to'lov ritmi (maosh turidan). Oylikchida to'lov kunidan
   * oldingi pul — AVANS, to'lov kunida — oylik; kunlikda — ish haqi.
   * Berilmasa (eski chaqiruv) — kunlikdek.
   */
  payout?: { rhythm: string; nextDay: string | null } | null;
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
  payout,
}: RecordEmployeePaymentDialogProps) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  // Oylikchi (oyda bir marta / ikki marta / haftalik): to'lov kunidan
  // oldingi pul — avans. Kunlikda avans tushunchasi yo'q: ishlagani darhol
  // beriladi. Ilgari hamma uchun «Avans / Hisob-kitob / …» tanlovi turardi
  // va kassir qaysi biri ekanini o'zi taxmin qilardi.
  const scheduled = !!payout && payout.rhythm !== 'daily';
  const isPayday = scheduled && payout?.nextDay === todayIso();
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
    } else if (scheduled && !isPayday) {
      // To'lov kuni emas — avans: summa kassir bilan xodim kelishadi.
      setType('advance');
      setAmount('');
    } else if (balance > 0) {
      setType('settlement');
      setAmount(String(Math.round(balance)));
    } else {
      setType(scheduled ? 'advance' : 'settlement');
      setAmount('');
    }
  });

  // Tanlov xodimga qarab: oylikchida «Avans | Oylik», kunlikda «Ish haqi»;
  // xarajat qaytarish faqat qaytariladigan xarajat bo'lsa (yoki tahrirda).
  const kinds: { value: PaymentType; label: string }[] = [
    ...(scheduled
      ? [
          { value: 'advance' as const, label: t('payroll.accounts.kindAdvance') },
          { value: 'settlement' as const, label: t('payroll.accounts.kindSalary') },
        ]
      : [
          { value: 'settlement' as const, label: t('payroll.accounts.kindWage') },
          // Eski yozuvni tahrirlashda turi yo'qolmasin.
          ...(type === 'advance'
            ? [{ value: 'advance' as const, label: t('payroll.accounts.kindAdvance') }]
            : []),
        ]),
    ...(reimbursable > 0 || type === 'reimbursement'
      ? [{ value: 'reimbursement' as const, label: t('payroll.accounts.kindReimbursement') }]
      : []),
  ];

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
                    {scheduled && payout?.nextDay
                      ? t('payroll.receipt.staff.companyOwesOn', {
                          date: formatDateAbsolute(payout.nextDay),
                        })
                      : t('payroll.accounts.companyOwes')}
                    : {formatMoney(balance)}
                  </>
                )}
              </span>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('payroll.accounts.kind')}</Label>
            <div className="flex flex-wrap gap-1.5">
              {kinds.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  onClick={() => setType(k.value)}
                  className={cn(
                    'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                    type === k.value
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border/70 text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                  )}
                >
                  {k.label}
                </button>
              ))}
            </div>
            {scheduled && type === 'advance' && payout?.nextDay ? (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {t('payroll.accounts.advanceHint', {
                  date: formatDateAbsolute(payout.nextDay),
                })}
              </p>
            ) : null}
            {scheduled && type === 'settlement' && isPayday ? (
              <p className="text-xs text-muted-foreground">
                {t('payroll.accounts.salaryHint')}
              </p>
            ) : null}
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
