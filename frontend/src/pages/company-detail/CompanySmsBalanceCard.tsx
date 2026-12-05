import { useRef, useState } from 'react';
import { Wallet } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney } from '@/lib/number-format';
import { SmsBalanceSummary } from '@/components/notifications/SmsBalancePanel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { useAdjustSmsBalance, useCompanySmsBalance } from '@/modules/sms-balance';

/**
 * Super admin: korxona SMS balansi va qo'lda to'ldirish/tuzatish — SMS
 * oynasining ichida (2026-12-05: ilgari «Chegaralar» da alohida qator edi).
 * Forma «Qo'lda qo'shish» bosilgandagina ochiladi. Sabab majburiy; balans
 * manfiyga tushirilmaydi (server tekshiradi).
 */
export function CompanySmsBalanceCard({ id, className }: { id: string; className?: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySmsBalance(id);
  const { formatDateTime } = useFormatDate();
  const adjust = useAdjustSmsBalance(id);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  // `isPending` keyingi render'da yonadi — tez ikki bosish ikkita so'rov
  // yuborardi. Ref darhol yopadi (server ham takrorni yozmaydi).
  const sending = useRef(false);
  if (!data) return null;
  const value = Math.trunc(Number(amount) || 0);
  const ready = value !== 0 && note.trim().length >= 3;
  return (
    <section className={cn('space-y-4 rounded-xl border border-border/70 p-4 sm:p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
            <Wallet className="size-4" />
          </span>
          <h3 className="text-sm font-semibold">{t('smsBalance.adminTitle')}</h3>
        </div>
        <Button type="button" size="sm" variant={formOpen ? 'ghost' : 'default'} onClick={() => setFormOpen((v) => !v)}>
          {t(formOpen ? 'common.actions.cancel' : 'smsBalance.adjOpen')}
        </Button>
      </div>
        {data.unconfirmed?.length ? (
          <InfoCallout tone="warning" title={t('smsBalance.unconfirmedTitle')}>
            <p>{t('smsBalance.unconfirmedHint')}</p>
            <ul className="mt-2 space-y-1">
              {data.unconfirmed.map((u) => (
                <li key={u.id} className="tabular-nums">
                  {formatDateTime(u.at)} · {formatMoney(u.amount)}
                  {u.clickTransId ? ` · ${t('smsBalance.clickId')}: ${u.clickTransId}` : ''}
                </li>
              ))}
            </ul>
          </InfoCallout>
        ) : null}
        {formOpen && (
        <div className="space-y-2 rounded-lg bg-muted/40 p-3">
        <p className="text-xs text-muted-foreground">{t('smsBalance.adminHint')}</p>
        <div className="grid gap-3 sm:grid-cols-[12rem_1fr_auto] sm:items-end">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{t('smsBalance.adjAmount')}</span>
            <Input
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">{t('smsBalance.adjNote')}</span>
            <Input
              value={note}
              maxLength={300}
              placeholder={t('smsBalance.adjNotePh')}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <Button
            type="button"
            disabled={!ready || adjust.isPending}
            onClick={() => {
              if (sending.current) return;
              sending.current = true;
              adjust.mutate(
                { amount: value, note: note.trim() },
                {
                  onSuccess: () => {
                    setAmount('');
                    setNote('');
                    setFormOpen(false);
                  },
                  onSettled: () => {
                    sending.current = false;
                  },
                },
              );
            }}
          >
            {t('smsBalance.adjSave')}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{t('smsBalance.adjAmountHint')}</p>
        </div>
        )}
        <SmsBalanceSummary data={data} />
    </section>
  );
}
