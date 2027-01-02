import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { ConfirmDialog, UserAvatar } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/utils';
import { moneyPlaceLabel, useMoneyPlaces } from '@/modules/money';
import {
  useApproveSelfPayout,
  useCancelSelfPayout,
  useRejectSelfPayout,
  useSelfPayouts,
  type SelfPayoutRequest,
} from '@/modules/payroll';
import { joinSentences } from '@/modules/text/join-text';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Kassir O'ZIGA yoki boshqa kassirga so'ragan pul: rahbarda — «Tasdiqlash / Rad etish», kassirda —
 * so'rovi qayerda turgani va «Bekor qilish». So'rov bo'lmasa hech narsa
 * chizilmaydi. `workerId` — xodim hisobida faqat shu odamniki.
 */
export function SelfPayoutRequests({
  workerId,
  className,
}: {
  workerId?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const isAdmin = useAuthStore((s) => s.user?.role) === 'company_admin';
  const { data } = useSelfPayouts();
  const rows = (data ?? []).filter((r) => !workerId || r.workerId === workerId);
  const { data: places } = useMoneyPlaces(rows.length > 0);
  const approve = useApproveSelfPayout();
  const reject = useRejectSelfPayout();
  const cancel = useCancelSelfPayout();
  const [approving, setApproving] = useState<SelfPayoutRequest | null>(null);
  const [rejecting, setRejecting] = useState<SelfPayoutRequest | null>(null);
  const [reason, setReason] = useState('');
  if (rows.length === 0) return null;

  const placeName = (r: SelfPayoutRequest) => {
    const place = places?.find((p) => p.id === r.sourcePlaceId);
    if (!place) return t('selfPayout.defaultPlace');
    const label = moneyPlaceLabel(place);
    return t(label.key, label.params);
  };
  // Tasdiq nimani o'zgartirishi — uch xil: naqd chiqadi, hisobga yoziladi, yopilgan kun.
  const effect = (r: SelfPayoutRequest) =>
    r.closedDay
      ? t('selfPayout.effectClosedDay')
      : r.kind === 'bonus' && !r.paidInCash
        ? t('selfPayout.effectAccount')
        : t('selfPayout.effectCash', { place: placeName(r) });

  return (
    <section
      className={`overflow-hidden rounded-2xl border border-border/60 bg-card shadow-(--shadow-card) ${className ?? ''}`}
    >
      <header className="flex items-center gap-2 border-b border-border/60 px-4 py-2.5">
        <span className="size-2 rounded-full bg-amber-500" aria-hidden />
        <h2 className="text-sm font-semibold">
          {t(isAdmin ? 'selfPayout.titleOwner' : 'selfPayout.titleMine')}
        </h2>
        <span className="text-xs tabular-nums text-muted-foreground">{rows.length}</span>
      </header>
      <div className="divide-y divide-border/60">
        {rows.map((r) => (
          <RequestRow
            key={r.id}
            row={r}
            effect={effect(r)}
            isAdmin={isAdmin}
            busy={approve.isPending || reject.isPending || cancel.isPending}
            onApprove={() => setApproving(r)}
            onReject={() => {
              setReason('');
              setRejecting(r);
            }}
            onCancel={() => cancel.mutate(r.id)}
          />
        ))}
      </div>

      <ConfirmDialog
        open={approving !== null}
        onOpenChange={(open) => !open && setApproving(null)}
        title={t('selfPayout.approveTitle', { amount: formatMoney(approving?.amount ?? 0) })}
        description={approving ? effect(approving) : ''}
        confirmLabel={t('selfPayout.approve')}
        confirmVariant="default"
        isLoading={approve.isPending}
        onConfirm={() => {
          if (approving) approve.mutate(approving.id, { onSuccess: () => setApproving(null) });
        }}
      />
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(open) => !open && setRejecting(null)}
        title={t('selfPayout.rejectTitle', { amount: formatMoney(rejecting?.amount ?? 0) })}
        description={t('selfPayout.rejectDesc')}
        confirmLabel={t('selfPayout.reject')}
        confirmDisabled={reason.trim().length < 2}
        isLoading={reject.isPending}
        onConfirm={() => {
          if (rejecting) {
            reject.mutate(
              { id: rejecting.id, reason: reason.trim() },
              { onSuccess: () => setRejecting(null) },
            );
          }
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="self-payout-reason">{t('selfPayout.reason')}</Label>
          <Textarea
            id="self-payout-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('selfPayout.reasonPlaceholder')}
            rows={3}
            autoFocus
          />
        </div>
      </ConfirmDialog>
    </section>
  );
}

function RequestRow({
  row: r,
  effect,
  isAdmin,
  busy,
  onApprove,
  onReject,
  onCancel,
}: {
  row: SelfPayoutRequest;
  effect: string;
  isAdmin: boolean;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { positions } = useLabels();
  // Hisobga yoziladigan mukofot qoldiqni kamaytirmaydi — solishtirish ma'nosiz.
  const over = r.kind === 'payment' && r.amount > r.balance + 0.01;
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-0 items-center gap-3 sm:w-48 sm:shrink-0">
        <UserAvatar
          fullName={r.workerName}
          avatarUrl={r.avatarUrl}
          className="size-8 shrink-0"
          fallbackClassName="bg-muted text-xs font-semibold text-muted-foreground"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{r.workerName}</p>
          <p className="truncate text-xs text-muted-foreground">{positions[r.role] ?? r.role}</p>
        </div>
      </div>
      <div className="min-w-0 flex-1 pl-11 sm:pl-0">
        <p className="text-sm">
          {t(
            `selfPayout.${r.requestedBy ? 'kindOther' : 'kind'}.${r.kind === 'bonus' ? 'bonus' : r.paymentType}`,
          )}{' '}
          <span className="font-semibold tabular-nums">{formatMoney(r.amount)}</span>
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
          {isAdmin
            ? joinSentences([
                r.requestedBy ? t('selfPayout.requestedBy', { name: r.requestedBy }) : null,
                effect,
                r.note ? t('selfPayout.note', { note: r.note }) : null,
              ])
            : t(
                r.closedDay
                  ? 'selfPayout.closedDayHint'
                  : r.requestedBy
                    ? 'selfPayout.mineHintOther'
                    : 'selfPayout.mineHint',
              )}
        </p>
        {isAdmin ? (
          <p
            className={`mt-0.5 text-xs ${over ? 'font-medium text-red-600 dark:text-red-400' : 'text-muted-foreground'}`}
          >
            {t(over ? 'selfPayout.balanceOver' : 'selfPayout.balance', {
              amount: formatMoney(r.balance),
            })}
          </p>
        ) : null}
      </div>
      {isAdmin ? (
        <div className="grid grid-cols-2 gap-2 pl-11 sm:flex sm:shrink-0 sm:pl-0">
          <Button size="sm" variant="outline" disabled={busy} onClick={onReject}>
            <X className="size-3.5" />
            {t('selfPayout.reject')}
          </Button>
          <Button size="sm" disabled={busy} onClick={onApprove}>
            <Check className="size-3.5" />
            {t('selfPayout.approve')}
          </Button>
        </div>
      ) : (
        <div className="pl-11 sm:shrink-0 sm:pl-0">
          <Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>
            {t('selfPayout.cancel')}
          </Button>
        </div>
      )}
    </div>
  );
}
