import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useAnswerPayReceipt, useMyPayReceipts, type PayReceipt } from '@/modules/payroll';
import { FactLines } from '@/components/common/FactLines';

/** «Hisobim» tepasida: xodimga yozilgan pulni o'zi tasdiqlaydi. Savol bo'lmasa chizilmaydi. */
export function PayReceiptCards({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const rows = useMyPayReceipts().data ?? [];
  const answer = useAnswerPayReceipt();
  const [refusing, setRefusing] = useState<PayReceipt | null>(null);
  const [note, setNote] = useState('');
  if (!rows.length) return null;

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card) ${className ?? ''}`}
    >
      <header className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <span className="size-2 rounded-full bg-amber-500" aria-hidden />
        <h2 className="text-sm font-semibold">{t('payReceipt.title')}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
      </header>
      <div className="divide-y divide-border/60">
        {rows.map((r) => (
          <div key={r.id} className="space-y-3 px-4 py-4">
            <p className="font-semibold">
              {t(r.isBonus ? 'payReceipt.givenBonus' : 'payReceipt.given', {
                name: r.giverName ?? t('payReceipt.someone'),
                amount: formatMoney(r.amount),
              })}
            </p>
            <FactLines
              facts={[
                [t('payReceipt.date'), formatDateAbsolute(r.paidAt)],
                [t('payReceipt.note'), r.note],
                [t('payReceipt.disputes.ownerNote'), r.decisionNote],
              ]}
            />
            {r.state === 'waiting' ? null : (
              <p className="text-sm font-medium">
                {t(r.state === 'to_give' ? 'payReceipt.toGive' : 'payReceipt.waitingOwner')}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button
                disabled={answer.isPending}
                onClick={() => answer.mutate({ id: r.id, answer: 'received' })}
              >
                <Check className="size-4" />
                {t('payReceipt.received')}
              </Button>
              {r.state === 'waiting' ? (
                <Button
                  variant="outline"
                  disabled={answer.isPending}
                  onClick={() => {
                    setNote('');
                    setRefusing(r);
                  }}
                >
                  <X className="size-4" />
                  {t('payReceipt.notReceived')}
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      <ConfirmDialog
        open={refusing !== null}
        onOpenChange={(open) => !open && setRefusing(null)}
        title={t('payReceipt.askTitle', { amount: formatMoney(refusing?.amount ?? 0) })}
        description={t('payReceipt.askDesc')}
        confirmLabel={t('payReceipt.send')}
        confirmVariant="default"
        isLoading={answer.isPending}
        onConfirm={() =>
          refusing &&
          answer.mutate(
            {
              id: refusing.id,
              answer: 'not_received',
              ...(note.trim() ? { note: note.trim() } : {}),
            },
            { onSettled: () => setRefusing(null) },
          )
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="receipt-note">{t('payReceipt.optionalNote')}</Label>
          <Textarea
            id="receipt-note"
            value={note}
            maxLength={500}
            rows={3}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t('payReceipt.notePlaceholder')}
          />
        </div>
      </ConfirmDialog>
    </section>
  );
}
