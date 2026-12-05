import { useRef, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { DetailSection, InfoCallout } from '@/components/common';
import { SmsBalanceLedger } from '@/components/notifications/SmsBalancePanel';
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
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { formatMoney } from '@/lib/number-format';
import { useAdjustSmsBalance, useCompanySmsBalance } from '@/modules/sms-balance';

/**
 * Super admin: korxona SMS balansi «Obuna va to'lovlar» da — hisob-fakturalar
 * yonida (2026-12-05, egasi: pul va to'lovlar sozlama oynasiga tiqilmasin;
 * ilgari SMS yon oynasida va undan oldin «Chegaralar» qatorida edi).
 * Qo'lda qo'shish — oyna (doim ochiq forma emas). Sabab majburiy; balans
 * manfiyga tushirilmaydi (server tekshiradi).
 */
export function CompanySmsBalanceSection({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data } = useCompanySmsBalance(id);
  const { formatDateTime } = useFormatDate();
  const [open, setOpen] = useState(false);
  if (!data) return null;
  return (
    <DetailSection
      icon={Wallet}
      tone="primary"
      title={t('smsBalance.adminTitle')}
      description={t('smsBalance.sectionHint')}
      action={
        <Button type="button" size="sm" onClick={() => setOpen(true)}>
          <Plus className="size-4" />
          {t('smsBalance.adjOpen')}
        </Button>
      }
    >
      <div className="space-y-4">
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
        <SmsBalanceLedger data={data} />
      </div>
      {open && <AdjustDialog id={id} onClose={() => setOpen(false)} />}
    </DetailSection>
  );
}

function AdjustDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation();
  const adjust = useAdjustSmsBalance(id);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  // `isPending` keyingi render'da yonadi — tez ikki bosish ikkita so'rov
  // yuborardi. Ref darhol yopadi (server ham takrorni yozmaydi).
  const sending = useRef(false);
  const value = Math.trunc(Number(amount) || 0);
  const ready = value !== 0 && note.trim().length >= 3;
  const submit = () => {
    if (sending.current) return;
    sending.current = true;
    adjust.mutate(
      { amount: value, note: note.trim() },
      {
        onSuccess: onClose,
        onSettled: () => {
          sending.current = false;
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('smsBalance.adjTitle')}</DialogTitle>
          <DialogDescription>{t('smsBalance.adminHint')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">{t('smsBalance.adjAmount')}</span>
            <Input
              type="number"
              inputMode="numeric"
              className="tabular-nums"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <span className="block text-xs text-muted-foreground">{t('smsBalance.adjAmountHint')}</span>
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">{t('smsBalance.adjNote')}</span>
            <Input
              value={note}
              maxLength={300}
              placeholder={t('smsBalance.adjNotePh')}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" disabled={!ready || adjust.isPending} onClick={submit}>
            {t('smsBalance.adjSave')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
