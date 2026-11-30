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
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import { useCheckExpense, type Expense } from '@/modules/expenses';

type Result = 'ok' | 'error' | 'unjustified';

/**
 * Rahbar chiqimni KEYIN ko'rib chiqadi (`docs/agents/money/cash-model.md`,
 * 3-qoida). Uch natija va har birining OQIBATI oynaning o'zida yoziladi:
 * «Xato yozuv» va «Asossiz sarf» bir-biriga o'xshaydi, lekin biri pulni
 * kassaga qaytaradi, ikkinchisi esa xodimdan undiradi.
 */
export function CheckExpenseDialog({
  expense,
  onClose,
  onUnjustified,
}: {
  expense: Expense | null;
  onClose: () => void;
  /** «Asossiz sarf» saqlangach — jarima oynasini ochish uchun. */
  onUnjustified: (e: Expense, note: string) => void;
}) {
  const { t } = useTranslation();
  const check = useCheckExpense();
  const [result, setResult] = useState<Result>('ok');
  const [note, setNote] = useState('');
  const close = () => {
    setResult('ok');
    setNote('');
    onClose();
  };
  const needsNote = result !== 'ok';
  const options: Result[] = ['ok', 'error', 'unjustified'];

  return (
    <Dialog open={!!expense} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('expenses.check.title')}</DialogTitle>
          <DialogDescription>
            {expense
              ? t('expenses.check.description', {
                  amount: formatMoney(Number(expense.amount)),
                  name: expense.createdByName ?? '—',
                })
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="grid gap-2">
            {options.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setResult(r)}
                className={cn(
                  'rounded-xl border px-4 py-3 text-left transition-colors',
                  result === r ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                )}
              >
                <span className="block text-sm font-semibold">{t(`expenses.check.${r}.label`)}</span>
                <span className="block text-sm text-muted-foreground">{t(`expenses.check.${r}.hint`)}</span>
              </button>
            ))}
          </div>
          {needsNote ? (
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('expenses.check.notePlaceholder')}
              rows={2}
              className="resize-none"
            />
          ) : null}
          {result === 'error' && expense?.awaitingCash === false ? (
            <InfoCallout tone="info">{t('expenses.check.errorClosedHint')}</InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {/* «Yopish» — amal tugmasi ham «bekor qilish» bo'lishi mumkin. */}
          <Button type="button" variant="outline" onClick={close} disabled={check.isPending}>
            {t('common.actions.close')}
          </Button>
          <Button
            type="button"
            variant={result === 'ok' ? 'default' : 'destructive'}
            disabled={check.isPending || (needsNote && note.trim().length < 2)}
            onClick={() =>
              expense &&
              check.mutate(
                { id: expense.id, result, note: note.trim() || undefined },
                {
                  onSuccess: () => {
                    const e = expense;
                    const n = note.trim();
                    close();
                    if (result === 'unjustified') onUnjustified(e, n);
                  },
                },
              )
            }
          >
            {check.isPending && <Loader2 className="size-4 animate-spin" />}
            {t(`expenses.check.${result}.submit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
