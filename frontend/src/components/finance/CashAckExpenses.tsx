import { useState } from 'react';
import { Check, Loader2, ReceiptText, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/utils';
import {
  useCashAckExpense,
  useCashAckExpenses,
  type CashAckExpense,
} from '@/modules/expenses';

/**
 * Rahbar kassir ishlaydigan kassadan yozgan chiqimlar — KASSIR «Pul berildi»
 * deydi. Kunni u yopadi va farq unga yoziladi, shuning uchun kassadan pul
 * chiqqanini aynan u tasdiqlaydi (o'tkazmadagi «Qabul qildim» bilan bir xil
 * mantiq). Faqat menga tegishli qatorlar (`canAck`) chiziladi.
 */
export function CashAckExpenses({
  enabled = true,
  hint,
}: {
  enabled?: boolean;
  /** Izoh o'rniga (kunlik yopishda: «hal qilmaguncha kun yopilmaydi»). */
  hint?: string;
}) {
  const { t } = useTranslation();
  const { data = [] } = useCashAckExpenses(enabled);
  const [rejecting, setRejecting] = useState<CashAckExpense | null>(null);
  const mine = data.filter((e) => e.canAck);
  if (!mine.length) return null;
  return (
    <Card className="border-amber-300/70 dark:border-amber-500/40">
      <CardContent className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <ReceiptText className="size-4 text-amber-600 dark:text-amber-400" />
          <h2 className="text-sm font-semibold">
            {t('cashAck.title', { count: mine.length })}
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">{hint ?? t('cashAck.hint')}</p>
        <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
          {mine.map((e) => (
            <CashAckRow key={e.id} expense={e} onReject={() => setRejecting(e)} />
          ))}
        </ul>
      </CardContent>
      <RejectCashAckDialog expense={rejecting} onClose={() => setRejecting(null)} />
    </Card>
  );
}

function CashAckRow({ expense: e, onReject }: { expense: CashAckExpense; onReject: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { expenseCategories } = useLabels();
  const ack = useCashAckExpense();
  const category = expenseCategories.find((c) => c.value === e.category)?.label ?? e.category;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-base font-semibold tabular-nums">{formatMoney(Number(e.amount))}</p>
        <p className="text-sm">{[category, e.note].filter(Boolean).join(' · ')}</p>
        <p className="text-xs text-muted-foreground">
          {[e.createdByName && t('cashAck.by', { name: e.createdByName }), formatDateTime(e.spentAt)]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onReject} disabled={ack.isPending}>
          <X className="size-3.5" />
          {t('cashAck.reject')}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => ack.mutate({ id: e.id, accept: true })}
          disabled={ack.isPending}
        >
          {ack.isPending ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />}
          {t('cashAck.given')}
        </Button>
      </div>
    </li>
  );
}

export function RejectCashAckDialog({
  expense,
  onClose,
}: {
  expense: CashAckExpense | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const ack = useCashAckExpense();
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onClose();
  };
  return (
    <Dialog open={!!expense} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashAck.rejectTitle')}</DialogTitle>
          <DialogDescription>
            {expense ? t('cashAck.rejectDesc', { amount: formatMoney(Number(expense.amount)) }) : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
            placeholder={t('cashAck.reasonPlaceholder')}
            autoFocus
          />
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={close} disabled={ack.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={ack.isPending || reason.trim().length < 2}
            onClick={() =>
              expense &&
              ack.mutate(
                { id: expense.id, accept: false, reason: reason.trim() },
                { onSuccess: close },
              )
            }
          >
            {ack.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('cashAck.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
