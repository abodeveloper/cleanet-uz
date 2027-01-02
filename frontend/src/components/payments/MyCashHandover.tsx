import { useState } from 'react';
import { Banknote, Check, Clock, TriangleAlert } from 'lucide-react';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import {
  cashStage,
  inStage,
  sumAmount,
  useAnswerShort,
  useHandOverCash,
  useUndoHandOver,
  type PendingHandoverPayment,
} from '@/modules/payments';
import { TaskCardOrderRef } from '@/pages/tasks/taskCardParts';
import { ShortFacts } from './ShortFacts';

/**
 * Xodim tomoni: «Topshirdim» va kassir kam qabul qilgan pulga javob. Ikkalasi
 * ham pulni ko'chirmaydi — u kassir qabul qilguncha xodim hisobida turadi.
 */
export function MyCashHandover({ payments }: { payments: PendingHandoverPayment[] }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const handOver = useHandOverCash();
  const undo = useUndoHandOver();
  const [confirming, setConfirming] = useState(false);
  const toHand = sumAmount(inStage(payments, 'hand'));
  const handed = inStage(payments, 'handed');
  const handedAt = handed.map((p) => p.handedOverAt ?? '').sort().pop();

  return (
    <>
      {inStage(payments, 'answer', 'disputed', 'atCashier').map((p) => (
        <ShortCard key={p.id} payment={p} />
      ))}
      {toHand > 0 ? (
        <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <ActionText
            icon={Banknote}
            title={t('driverCash.claim.title', { amount: formatMoney(toHand) })}
            text={t('driverCash.claim.desc')}
          />
          <Button className="w-full shrink-0 sm:w-auto" onClick={() => setConfirming(true)}>
            <Check className="size-4" />
            {t('driverCash.claim.button')}
          </Button>
        </Card>
      ) : null}
      {handed.length ? (
        <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
          <ActionText
            icon={Clock}
            title={t('driverCash.claim.handedTitle', { amount: formatMoney(sumAmount(handed)) })}
            text={handedAt ? t('driverCash.claim.handedAt', { time: formatDateTime(handedAt) }) : null}
          />
          <Button
            variant="outline"
            className="w-full shrink-0 sm:w-auto"
            disabled={undo.isPending}
            onClick={() => undo.mutate()}
          >
            {t('driverCash.claim.undo')}
          </Button>
        </Card>
      ) : null}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('driverCash.claim.confirmTitle', { amount: formatMoney(toHand) })}
        description={t('driverCash.claim.confirmDesc')}
        confirmLabel={t('driverCash.claim.button')}
        confirmVariant="default"
        isLoading={handOver.isPending}
        onConfirm={() => handOver.mutate(toHand, { onSettled: () => setConfirming(false) })}
      />
    </>
  );
}

function ActionText({
  icon: Icon,
  title,
  text,
}: {
  icon: typeof Banknote;
  title: string;
  text?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {text ? <p className="mt-0.5 text-sm text-muted-foreground">{text}</p> : null}
      </div>
    </div>
  );
}

/** Kassir kam qabul qilgan bitta buyurtma puli. */
function ShortCard({ payment }: { payment: PendingHandoverPayment }) {
  const { t } = useTranslation();
  const answer = useAnswerShort();
  const [asking, setAsking] = useState<'agreed' | 'disputed' | null>(null);
  const [note, setNote] = useState('');
  const short = payment.short;
  if (!short) return null;
  const stage = cashStage(payment);
  const amount = formatMoney(short.shortAmount);
  const disputing = asking === 'disputed';

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <ActionText icon={TriangleAlert} title={t('driverCash.short.title', { amount })} />
      <TaskCardOrderRef
        orderNumber={payment.order.orderNumber}
        customerName={payment.order.customer?.fullName ?? '—'}
        orderHref={`/orders/${payment.order.id}`}
      />
      <ShortFacts short={short} />
      {stage === 'answer' ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => setAsking('agreed')}>
            {t('driverCash.short.agree')}
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setNote('');
              setAsking('disputed');
            }}
          >
            {t('driverCash.short.dispute')}
          </Button>
        </div>
      ) : (
        <p className="text-sm font-medium">
          {t(stage === 'disputed' ? 'driverCash.short.waitingOwner' : 'driverCash.short.atCashier')}
        </p>
      )}
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        title={t(disputing ? 'driverCash.short.disputeTitle' : 'driverCash.short.agreeTitle', { amount })}
        description={t(disputing ? 'driverCash.short.disputeDesc' : 'driverCash.short.agreeDesc')}
        confirmLabel={t(disputing ? 'driverCash.short.send' : 'driverCash.short.agree')}
        confirmVariant="default"
        isLoading={answer.isPending}
        onConfirm={() =>
          asking &&
          answer.mutate(
            { id: short.id, answer: asking, ...(disputing && note.trim() ? { note: note.trim() } : {}) },
            { onSettled: () => setAsking(null) },
          )
        }
      >
        {disputing ? (
          <div className="space-y-1.5">
            <Label htmlFor="short-note">{t('driverCash.short.note')}</Label>
            <Textarea
              id="short-note"
              value={note}
              maxLength={500}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('driverCash.short.notePlaceholder')}
            />
          </div>
        ) : null}
      </ConfirmDialog>
    </Card>
  );
}
