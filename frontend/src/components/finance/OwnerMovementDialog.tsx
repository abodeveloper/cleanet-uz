import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { MoneyPlaceOptionLabel } from '@/components/finance/MoneyPlaceOptionLabel';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import {
  defaultMoneySource,
  useCreateOwnerMovement,
  type MoneyPlace,
  type OwnerMovementKind,
  isMerchantPlace,
} from '@/modules/money';

/**
 * Rahbar pul oladi yoki kiritadi. Oyna ikki narsani OLDINDAN aytadi:
 * bu chiqim/daromad emas (foyda o'zgarmaydi), va naqd kassadan bor
 * puldan ko'p olib bo'lmaydi. «Foydadan ko'p» esa faqat ogohlantirish —
 * pulini qachon olishni rahbar o'zi hal qiladi.
 */
export function OwnerMovementDialog({
  kind,
  onClose,
  places,
  available,
}: {
  /** `null` — oyna yopiq. */
  kind: OwnerMovementKind | null;
  onClose: () => void;
  places: MoneyPlace[];
  /** Bo'sh pul (rahbar hisobi); noma'lum — null. */
  available: number | null;
}) {
  const { t } = useTranslation();
  const create = useCreateOwnerMovement();
  // Faqat rahbar boshqaradigan joylar; Click'dan olinmaydi va unga kiritilmaydi.
  // Kassir ishlaydigan umumiy kassaga rahbar o'zicha tegmaydi (server ham rad etadi).
  const usable = places.filter(
    (p) => (p.canTransferFrom ?? p.canSend) && !isMerchantPlace(p.kind),
  );
  const [placeId, setPlaceId] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  useOnValueChange(kind, (k) => {
    if (!k) return;
    setPlaceId(defaultMoneySource(usable)?.id ?? '');
    setAmount('');
    setNote('');
  });

  const draw = kind === 'draw';
  const place = usable.find((p) => p.id === placeId) ?? null;
  const value = Number(amount) || 0;
  const isCash = place?.kind === 'cash_drawer' || place?.kind === 'owner_cash';
  const cash = place?.available != null ? Number(place.available) : null;
  const tooMuch = draw && isCash && cash != null && value > cash + 0.01;
  const overProfit = draw && !tooMuch && available != null && value > Math.max(0, available) + 0.01;

  return (
    <Dialog open={!!kind} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {draw ? t('cashboxes.owner.dialog.drawTitle') : t('cashboxes.owner.dialog.contributeTitle')}
          </DialogTitle>
          <DialogDescription>
            {draw ? t('cashboxes.owner.dialog.drawDesc') : t('cashboxes.owner.dialog.contributeDesc')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <Label>
              {draw ? t('cashboxes.owner.dialog.placeFrom') : t('cashboxes.owner.dialog.placeTo')}
            </Label>
            <Select value={placeId} onValueChange={setPlaceId}>
              <SelectTrigger>
                <SelectValue placeholder={t('cashboxes.dialog.pick')} />
              </SelectTrigger>
              <SelectContent>
                {usable.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    <MoneyPlaceOptionLabel place={p} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>{t('cashboxes.dialog.amount')}</Label>
            <MoneyInput
              value={amount}
              onChange={setAmount}
              autoFocus
              className="h-11 text-lg font-semibold tabular-nums"
            />
            {tooMuch ? (
              <p className="text-xs text-destructive">
                {t('cashboxes.dialog.tooMuch', { amount: formatMoney(Math.max(0, cash ?? 0)) })}
              </p>
            ) : null}
          </div>
          <div className="space-y-1.5">
            <Label>{t('cashboxes.dialog.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('cashboxes.owner.dialog.notePlaceholder')}
            />
          </div>
          {overProfit ? (
            <InfoCallout tone="warning">
              {t('cashboxes.owner.overFree', {
                amount: formatMoney(Math.max(0, available ?? 0)),
              })}
            </InfoCallout>
          ) : null}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={!kind || !place || value <= 0 || tooMuch || create.isPending}
            onClick={() =>
              kind &&
              place &&
              create.mutate(
                { kind, placeId: place.id, amount: value, note: note.trim() || undefined },
                { onSuccess: onClose },
              )
            }
          >
            {create.isPending && <Loader2 className="size-4 animate-spin" />}
            {draw ? t('cashboxes.owner.draw') : t('cashboxes.owner.contribute')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
