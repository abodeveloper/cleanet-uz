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
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useFormatDate, useTranslation } from '@/i18n';
import { moneyPlaceLabel, useSetOpeningBalance, type MoneyPlace } from '@/modules/money';

/**
 * Boshlang'ich qoldiq (rahbar): korxona tizimni ishlata boshlaganda shu
 * joyda allaqachon bo'lgan pul. U kiritilmasa birinchi oylik kassani
 * manfiyga tushiradi, birinchi kun yopishda esa mavjud pul «ortiqcha»
 * bo'lib chiqadi. Daromad emas — oyna buni OLDINDAN aytadi.
 */
export function MoneyOpeningDialog({
  place,
  onClose,
}: {
  /** Qaysi joy; `null` — oyna yopiq. */
  place: MoneyPlace | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const save = useSetOpeningBalance();
  const [amount, setAmount] = useState('');

  useOnValueChange(place?.id ?? null, (id) => {
    if (!id) return;
    const current = Number(place?.openingBalance ?? 0);
    setAmount(current > 0 ? String(current) : '');
  });

  const value = Number(amount) || 0;
  const current = Number(place?.openingBalance ?? 0);
  const label = place ? moneyPlaceLabel(place) : null;

  return (
    <Dialog open={!!place} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.opening.title')}</DialogTitle>
          <DialogDescription>
            {label
              ? t('cashboxes.opening.description', { place: t(label.key, label.params) })
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t('cashboxes.opening.amount')}</Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
              autoFocus
              className="h-11 text-lg font-semibold tabular-nums"
            />
          </div>
          {/* Kassa sanalgan bo'lsa bu pul sanoqda bor: qoldiq o'zgarmasligini
              OLDINDAN aytamiz, aks holda «saqladim, pul qo'shilmadi» bo'lardi. */}
          <InfoCallout tone="info">
            {place?.openingCountedOn
              ? t('cashboxes.opening.hintCounted', { date: formatDate(place.openingCountedOn) })
              : t(place?.openingConfirmed === false ? 'cashboxes.opening.hintFirst' : 'cashboxes.opening.hint')}
          </InfoCallout>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            // 0 so'm ham javob («kassa bo'sh edi»): hali kiritilmagan kassada
            // o'zgarishsiz saqlash ham mumkin — aks holda bo'sh kassali
            // korxonada «kiritilmagan» belgisi hech qachon yo'qolmasdi.
            disabled={
              save.isPending ||
              (Boolean(place?.openingConfirmed) &&
                Math.abs(value - current) < 0.005)
            }
            onClick={() =>
              place && save.mutate({ id: place.id, amount: value }, { onSuccess: onClose })
            }
          >
            {save.isPending && <Loader2 className="size-4 animate-spin" />}
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
