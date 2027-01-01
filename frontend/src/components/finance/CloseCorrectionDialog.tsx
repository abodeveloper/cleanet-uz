import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toNumberValue } from '@/lib/number-format';
import { useCreateExpense, useExpensePayers } from '@/modules/expenses';
import { needsOwnerApproval, useRecordPayment } from '@/modules/payroll';

type Kind = 'expense' | 'salary';

/**
 * «Yopilgan kunni tuzatish» (`docs/agents/money/cash-model.md`, 4-qoida).
 *
 * O'sha kuni kassadan berilgan, lekin yozilmay qolgan pul: chiqim yoki
 * xodimga berilgan pul. Yozuv O'SHA KUNGA va o'sha kassaga tushadi, naqdga
 * TEGMAYDI — kun sanog'i o'zgarmaydi, faqat kamomad izohlanadi. Oddiy
 * tahrir yopilgan kunga tegmaydi va shu oynaga yo'naltiradi.
 */
export function CloseCorrectionDialog({
  open,
  onOpenChange,
  cashCloseId,
  dateLabel,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cashCloseId: string;
  dateLabel: string;
}) {
  const { t } = useTranslation();
  const { expenseCategories } = useLabels();
  const createExpense = useCreateExpense();
  const recordPayment = useRecordPayment();
  const staff = useExpensePayers(open);
  const [kind, setKind] = useState<Kind>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [payType, setPayType] = useState<'advance' | 'settlement'>('advance');
  const [note, setNote] = useState('');
  const me = useAuthStore((s) => s.user);
  // Kassirga berilgan deb yozish — rahbar tasdig'i bilan (server hal qiladi).
  const needsApproval =
    kind === 'salary'
      ? needsOwnerApproval(me, {
          id: workerId,
          role: staff.data?.find((p) => p.id === workerId)?.role,
        })
      : null;
  const busy = createExpense.isPending || recordPayment.isPending;
  const value = toNumberValue(amount) ?? 0;
  const valid =
    value > 0 &&
    note.trim().length >= 2 &&
    (kind === 'expense' ? !!category : !!workerId);

  const close = () => {
    setKind('expense');
    setAmount('');
    setCategory('');
    setWorkerId('');
    setNote('');
    onOpenChange(false);
  };

  const submit = () => {
    if (!valid) return;
    if (kind === 'expense') {
      createExpense.mutate(
        { amount: value, category, note: note.trim(), paidBy: 'company_cash', cashCloseId },
        { onSuccess: close },
      );
    } else {
      recordPayment.mutate(
        { workerId, amount: value, type: payType, note: note.trim(), cashCloseId },
        { onSuccess: close },
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('finance.cashClose.correction.title')}</DialogTitle>
          <DialogDescription>
            {t('finance.cashClose.correction.description', { date: dateLabel })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {needsApproval ? <InfoCallout>{t('selfPayout.closedDayHint')}</InfoCallout> : null}
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'salary'] as const).map((k) => (
              <Button
                key={k}
                type="button"
                variant={kind === k ? 'default' : 'outline'}
                onClick={() => setKind(k)}
              >
                {t(`finance.cashClose.correction.kind.${k}`)}
              </Button>
            ))}
          </div>

          {kind === 'expense' ? (
            <div className="space-y-1.5">
              <Label>{t('expenses.form.category')}</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger>
                  <SelectValue placeholder={t('cashboxes.dialog.pick')} />
                </SelectTrigger>
                <SelectContent>
                  {expenseCategories
                    .filter((c) => c.value !== 'salary')
                    .map((c) => (
                      <SelectItem key={c.value} value={c.value}>
                        {c.label}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('finance.cashClose.correction.worker')}</Label>
                <Select value={workerId} onValueChange={setWorkerId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t('cashboxes.dialog.pick')} />
                  </SelectTrigger>
                  <SelectContent>
                    {(staff.data ?? []).map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('finance.cashClose.correction.payType')}</Label>
                <Select value={payType} onValueChange={(v) => setPayType(v as 'advance' | 'settlement')}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="advance">{t('finance.cashClose.correction.advance')}</SelectItem>
                    <SelectItem value="settlement">{t('finance.cashClose.correction.settlement')}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>{t('cashboxes.dialog.amount')}</Label>
            <MoneyInput value={amount} onChange={setAmount} className="h-11 text-lg font-semibold tabular-nums" />
          </div>
          <div className="space-y-1.5">
            <Label>{t('finance.cashClose.correction.reason')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('finance.cashClose.correction.reasonPlaceholder')}
            />
          </div>
          <InfoCallout tone="info">{t('finance.cashClose.correction.hint')}</InfoCallout>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={busy}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" onClick={submit} disabled={!valid || busy}>
            {busy && <Loader2 className="size-4 animate-spin" />}
            {t('finance.cashClose.correction.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
