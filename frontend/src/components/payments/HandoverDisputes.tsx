import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import {
  cashStage,
  inStage,
  useDecideShort,
  type PendingHandoverPayment,
} from '@/modules/payments';
import { TaskCardOrderRef } from '@/pages/tasks/taskCardParts';
import { ShortFacts } from './ShortFacts';

type Holder = 'cashier' | 'worker';

/**
 * Xodim «hammasini berganman» degan pul. Rahbar kimdaligini belgilaydi, pulni
 * esa faqat kassir qabul qiladi (`onAccept` — faqat kassirda).
 */
export function HandoverDisputes({
  payments,
  canDecide,
  onAccept,
}: {
  payments: PendingHandoverPayment[];
  canDecide: boolean;
  onAccept?: (p: PendingHandoverPayment) => void;
}) {
  const { t } = useTranslation();
  const K = 'cashHandover.disputes';
  const decide = useDecideShort();
  const [picked, setPicked] = useState<{ payment: PendingHandoverPayment; holder: Holder } | null>(null);
  const [note, setNote] = useState('');
  const rows = inStage(payments, 'disputed', 'atCashier');
  if (!rows.length) return null;

  const pick = (payment: PendingHandoverPayment, holder: Holder) => {
    setNote('');
    setPicked({ payment, holder });
  };
  const amount = formatMoney(picked?.payment.short?.shortAmount ?? 0);

  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card)">
      <header className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <span className="size-2 rounded-full bg-red-500" aria-hidden />
        <h2 className="text-sm font-semibold">{t(`${K}.title`)}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
      </header>
      <div className="divide-y divide-border/60">
        {rows.map((p) => {
          const undecided = cashStage(p) === 'disputed';
          const hint = undecided
            ? canDecide
              ? null
              : t(`${K}.cashierWaits`)
            : t(onAccept ? `${K}.cashierMust` : `${K}.ownerWaits`);
          return (
            <div key={p.id} className="space-y-3 px-4 py-4">
              <div>
                <p className="font-semibold">{p.collectedBy?.fullName ?? '—'}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{t(`${K}.says`)}</p>
              </div>
              <TaskCardOrderRef
                orderNumber={p.order.orderNumber}
                customerName={p.order.customer?.fullName ?? '—'}
                orderHref={`/orders/${p.order.id}`}
              />
              {p.short ? <ShortFacts short={p.short} withDifference /> : null}
              {hint ? <p className="text-sm font-medium">{hint}</p> : null}
              {canDecide && undecided ? (
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button variant="outline" onClick={() => pick(p, 'cashier')}>
                    {t(`${K}.atCashier`)}
                  </Button>
                  <Button variant="outline" onClick={() => pick(p, 'worker')}>
                    {t(`${K}.atWorker`)}
                  </Button>
                </div>
              ) : null}
              {onAccept ? (
                <Button
                  variant={undecided ? 'outline' : 'default'}
                  className="w-full sm:w-auto"
                  onClick={() => onAccept(p)}
                >
                  <CheckCircle2 className="size-4" />
                  {t('cashHandover.acceptCash')}
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={picked !== null}
        onOpenChange={(open) => !open && setPicked(null)}
        title={t(`${K}.${picked?.holder ?? 'cashier'}Title`, { amount })}
        description={t(`${K}.${picked?.holder ?? 'cashier'}Desc`)}
        confirmLabel={t(`${K}.${picked?.holder === 'worker' ? 'atWorker' : 'atCashier'}`)}
        confirmVariant="default"
        isLoading={decide.isPending}
        onConfirm={() =>
          picked?.payment.short &&
          decide.mutate(
            {
              id: picked.payment.short.id,
              holder: picked.holder,
              ...(note.trim() ? { note: note.trim() } : {}),
            },
            { onSettled: () => setPicked(null) },
          )
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="decision-note">{t('driverCash.short.note')}</Label>
          <Textarea
            id="decision-note"
            value={note}
            maxLength={500}
            rows={2}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </section>
  );
}
