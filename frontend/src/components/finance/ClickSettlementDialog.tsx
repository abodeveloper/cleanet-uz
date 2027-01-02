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
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { useSettleClick } from '@/modules/money';
import { withPayName } from '@/modules/payments/utils/pay-name';

/**
 * Click → bank tushumi. Click yig'ilgan pulni komissiyani ushlab bankka
 * o'tkazadi; rahbar bank ko'chirmasidan IKKI raqamni kiritadi: bankka
 * tushgan summa va ushlangan komissiya. Birinchisi o'tkazma, ikkinchisi
 * chiqim bo'lib yoziladi. Ilgari Click qoldig'i cheksiz o'sib borar,
 * komissiya esa hech qayerda ko'rinmasdi.
 */
export function ClickSettlementDialog({
  open,
  onOpenChange,
  balance,
  kind = 'click',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Click hisobidagi qoldiq (daftar bo'yicha). */
  balance: number | null;
  /** Qaysi onlayn hisob. Tartib bitta, faqat nomi boshqa. */
  kind?: 'click' | 'rahmat';
}) {
  const { t: translate } = useTranslation();
  const t = (key: string, params?: Record<string, string>) =>
    withPayName(translate(key, params), kind);
  const settle = useSettleClick();
  const [received, setReceived] = useState('');
  const [fee, setFee] = useState('');
  const [note, setNote] = useState('');

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setReceived('');
    setFee('');
    setNote('');
  });

  const receivedNum = Number(received) || 0;
  const feeNum = Number(fee) || 0;
  const total = receivedNum + feeNum;
  // TO'SMAYDI: daftardagi qoldiq eski (kartasiz) Click yozuvlari tufayli
  // haqiqatdan farq qilishi mumkin — faqat oldindan aytadi.
  const over = balance != null && total > balance + 0.01;

  const submit = () =>
    settle.mutate(
      { kind, received: receivedNum, fee: feeNum || undefined, note: note.trim() || undefined },
      { onSuccess: () => onOpenChange(false) },
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.click.title')}</DialogTitle>
          <DialogDescription>{t('cashboxes.click.description')}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('cashboxes.click.received')}</Label>
            <MoneyInput
              value={received}
              onChange={setReceived}
              autoFocus
              className="h-11 text-lg font-semibold tabular-nums"
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t('cashboxes.click.fee')}</Label>
            <MoneyInput value={fee} onChange={setFee} />
            <p className="text-xs text-muted-foreground">{t('cashboxes.click.feeHint')}</p>
          </div>
          <div className="space-y-1.5">
            <Label>{t('cashboxes.dialog.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('cashboxes.click.notePlaceholder')}
            />
          </div>
          {total > 0 ? (
            <InfoCallout tone={over ? 'warning' : 'info'}>
              {over
                ? t('cashboxes.click.over', {
                    total: formatMoney(total),
                    balance: formatMoney(Math.max(0, balance ?? 0)),
                  })
                : t('cashboxes.click.summary', { total: formatMoney(total) })}
            </InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={settle.isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" onClick={submit} disabled={total <= 0 || settle.isPending}>
            {settle.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
