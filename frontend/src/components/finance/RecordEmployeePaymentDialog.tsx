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
import { hasAdvance } from '@/modules/payroll/account-statement';
import { allowedPaymentKinds } from '@/modules/payroll/payment-kinds';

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
  payout?: {
    rhythm: string;
    salaried?: boolean;
    nextDay: string | null;
    /** Korxona jadvali: haftalikda kun (1 = dushanba), oylikda sana. */
    weekday?: number;
    dayOfMonth?: number;
  } | null;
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
  // Avans FAQAT oklad (oylik) xodimda: to'lov kunidan oldingi pul hali
  // ishlab topilmagan. «Faqat ish» xodimning ham to'lov kuni bor (masalan
  // har dushanba), lekin qoldig'i ISHLAB TOPILGAN pul — uni erta berish
  // avans emas; ilgari unga ham «Avans | Oylik» chiqib, kassir oyliksiz
  // xodimga «Oylik» tanlashga majbur bo'lardi.
  const salaried = hasAdvance(payout);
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
    } else if (salaried && !isPayday) {
      // To'lov kuni emas — avans: summa kassir bilan xodim kelishadi.
      setType('advance');
      setAmount('');
    } else if (balance > 0) {
      setType('settlement');
      setAmount(String(Math.round(balance)));
    } else {
      setType(salaried ? 'advance' : 'settlement');
      setAmount('');
    }
  });

  // Tanlov xodimga qarab: oklad xodimda «Avans | Oylik», kunlik va «faqat
  // ish» xodimda «Ish haqi»;
  // xarajat qaytarish faqat qaytariladigan xarajat bo'lsa (yoki tahrirda).
  // Har variant o'z oqibatini ostida aytadi — alohida ogohlantirish bloki
  // (ilgari sariq quti) kerak emas.
  // Ro'yxat YAGONA qoidadan (`allowedPaymentKinds`) — mobil va server ham
  // shu qoidaga bo'ysunadi. Nomlar shu yerda: oklad xodimda «Oylik»,
  // oyliksizda «Ish haqi» — bir xil `settlement` turining ikki nomi.
  const kinds = allowedPaymentKinds({
    payout,
    reimbursable,
    current: type,
  }).map((value) => ({
    value,
    label:
      value === 'advance'
        ? t('payroll.accounts.kindAdvance')
        : value === 'reimbursement'
          ? t('payroll.accounts.kindReimbursement')
          : salaried
            ? t('payroll.accounts.kindSalary')
            : t('payroll.accounts.kindWage'),
    sub:
      value === 'advance'
        ? t('payroll.accounts.payDialog.advanceSub')
        : value === 'reimbursement'
          ? t('payroll.accounts.payDialog.reimbursementSub')
          : salaried
            ? t('payroll.accounts.payDialog.salarySub')
            : t('payroll.accounts.payDialog.wageSub'),
  }));

  const amountNum = Number(amount);
  const fillTarget = isEdit ? 0 : type === 'reimbursement' ? reimbursable : balance;
  const after = balance - amountNum;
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
          <DialogDescription>{workerName}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-5">
          {!isEdit ? (
            // Holat — bitta blokda, raqam katta: ilgari u sarlavha ostida
            // kulrang jumla bo'lib («28 sentabr kuni beriladi: …») ko'rinmasdi.
            <div className="grid grid-cols-2 divide-x divide-border/60 rounded-xl border border-border/60 bg-muted/30">
              <div className="min-w-0 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  {t('payroll.accounts.payDialog.balance')}
                </p>
                <p
                  className={cn(
                    'mt-0.5 text-lg font-semibold tabular-nums',
                    balance < 0 && 'text-red-600 dark:text-red-400',
                  )}
                >
                  {formatMoney(balance)}
                </p>
              </div>
              {reimbursable > 0 ? (
                <div className="min-w-0 px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    {t('payroll.accounts.reimbursable')}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold tabular-nums">
                    {formatMoney(reimbursable)}
                  </p>
                </div>
              ) : scheduled && payout?.nextDay ? (
                <div className="min-w-0 px-4 py-3">
                  <p className="text-xs text-muted-foreground">
                    {t('payroll.accounts.payDialog.payday')}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold">
                    {isPayday
                      ? t('payroll.accounts.payDialog.today')
                      : formatDateAbsolute(payout.nextDay)}
                  </p>
                  {/* Jadval ham — faqat sana «nega aynan shu kun?» degan
                      savolni ochiq qoldirardi (xodim sahifasidagi bilan bir matn). */}
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {t(`compensationPlan.schedule.headline.${payout.rhythm}`, {
                      weekday: t(`payrollSettings.weekday.${payout.weekday ?? 1}`),
                      day: payout.dayOfMonth ?? 5,
                    }).replace(' | ', ' · ')}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {kinds.length > 1 ? (
            // Tur — teng kenglikdagi variantlar, har birida qisqa oqibat.
            <div
              role="radiogroup"
              aria-label={t('payroll.accounts.kind')}
              className={cn(
                'grid gap-2',
                kinds.length === 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3',
              )}
            >
              {kinds.map((k) => {
                const active = type === k.value;
                return (
                  <button
                    key={k.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setType(k.value)}
                    className={cn(
                      'rounded-xl border px-3.5 py-2.5 text-left transition-colors',
                      active
                        ? 'border-primary bg-primary/10 ring-1 ring-primary'
                        : 'border-border/70 hover:bg-muted/50',
                    )}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span
                        className={cn(
                          'flex size-4 shrink-0 items-center justify-center rounded-full border',
                          active ? 'border-primary' : 'border-muted-foreground/50',
                        )}
                        aria-hidden
                      >
                        {active ? <span className="size-2 rounded-full bg-primary" /> : null}
                      </span>
                      {k.label}
                    </span>
                    <span className="mt-0.5 block pl-6 text-xs text-muted-foreground">
                      {k.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <Label>{t('payroll.accounts.amount')}</Label>
              {fillTarget > 0 && Math.round(fillTarget) !== amountNum ? (
                // Tez to'ldirish: qoldiqni (yoki qaytariladigan xarajatni) bir bosishda.
                <button
                  type="button"
                  onClick={() => setAmount(String(Math.round(fillTarget)))}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {t('payroll.accounts.payDialog.fillAll')} · {formatMoney(fillTarget)}
                </button>
              ) : null}
            </div>
            <MoneyInput value={amount} onChange={setAmount} autoFocus />
            {!isEdit && amountNum > 0 && type !== 'reimbursement' ? (
              // Oqibat — raqam bilan: berilgach hisobda qancha qoladi.
              <p className="text-xs text-muted-foreground">
                {t('payroll.accounts.payDialog.after')}:{' '}
                <span
                  className={cn(
                    'font-medium tabular-nums text-foreground',
                    after < 0 && 'text-red-600 dark:text-red-400',
                  )}
                >
                  {formatMoney(after)}
                </span>
                {after < 0 ? (
                  <span className="block">
                    {salaried
                      ? t('payroll.accounts.payDialog.afterAdvance')
                      : t('payroll.accounts.payDialog.afterWork')}
                  </span>
                ) : null}
              </p>
            ) : null}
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
