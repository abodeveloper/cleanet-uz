import { useState } from 'react';
import { ConfirmDialog, UserAvatar } from '@/components/common';
import { FactLines } from '@/components/common/FactLines';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/utils';
import { useDecidePayReceipt, useDisputedPayReceipts, type PayReceipt } from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';

type Decision = 'given' | 'not_given';

/**
 * «Maosh berish» tepasida: xodim olmaganini aytgan pul. Qaror faqat rahbarda,
 * kassir nima qilishini ko'radi. Qaror yozuv va kassaga tegmaydi.
 */
export function PayReceiptDisputes() {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { positions } = useLabels();
  const K = 'payReceipt.disputes';
  const isAdmin = useAuthStore((s) => s.user?.role) === 'company_admin';
  const rows = useDisputedPayReceipts().data ?? [];
  const decide = useDecidePayReceipt();
  const [picked, setPicked] = useState<{ row: PayReceipt; decision: Decision } | null>(null);
  const [note, setNote] = useState('');
  if (!rows.length) return null;

  const pick = (row: PayReceipt, decision: Decision) => {
    setNote('');
    setPicked({ row, decision });
  };
  const name = picked?.decision === 'not_given' ? 'notGiven' : 'given';

  return (
    <section className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card)">
      <header className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <span className="size-2 rounded-full bg-red-500" aria-hidden />
        <h2 className="text-sm font-semibold">{t(`${K}.title`)}</h2>
        <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
      </header>
      <div className="divide-y divide-border/60">
        {rows.map((r) => {
          const decided = r.state === 'to_give';
          const hint = decided
            ? t(isAdmin ? `${K}.ownerWaits` : `${K}.mustGive`)
            : isAdmin
              ? null
              : t(`${K}.cashierWaits`);
          return (
            <div key={r.id} className="space-y-3 px-4 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <UserAvatar
                  fullName={r.workerName}
                  avatarUrl={r.avatarUrl}
                  className="size-8 shrink-0"
                  fallbackClassName="bg-muted text-xs font-semibold text-muted-foreground"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{r.workerName}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {positions[r.role] ?? r.role}
                  </p>
                </div>
              </div>
              <p className="font-semibold">{t(`${K}.says`, { amount: formatMoney(r.amount) })}</p>
              <FactLines
                facts={[
                  [t(`${K}.giver`), r.giverName],
                  [t('payReceipt.date'), formatDateAbsolute(r.paidAt)],
                  [t('payReceipt.note'), r.note],
                  [t(`${K}.workerNote`), r.answerNote],
                  [t(`${K}.ownerNote`), r.decisionNote],
                ]}
              />
              {hint ? <p className="text-sm font-medium">{hint}</p> : null}
              {isAdmin && !decided ? (
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button variant="outline" onClick={() => pick(r, 'given')}>
                    {t(`${K}.given`)}
                  </Button>
                  <Button variant="outline" onClick={() => pick(r, 'not_given')}>
                    {t(`${K}.notGiven`)}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <ConfirmDialog
        open={picked !== null}
        onOpenChange={(open) => !open && setPicked(null)}
        title={t(`${K}.${name}Title`, { amount: formatMoney(picked?.row.amount ?? 0) })}
        description={t(`${K}.${name}Desc`)}
        confirmLabel={t(`${K}.${name}`)}
        confirmVariant="default"
        isLoading={decide.isPending}
        onConfirm={() =>
          picked &&
          decide.mutate(
            {
              id: picked.row.id,
              decision: picked.decision,
              ...(note.trim() ? { note: note.trim() } : {}),
            },
            { onSettled: () => setPicked(null) },
          )
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="receipt-decision-note">{t('payReceipt.optionalNote')}</Label>
          <Textarea
            id="receipt-decision-note"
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
