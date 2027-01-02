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
  moneyPlaceLabel,
  newRequestId,
  useCreateMoneyTransfer,
  type MoneyPlace,
  isMerchantPlace,
} from '@/modules/money';

/**
 * Pul topshirish: qayerdan → qayerga → qancha. Oluvchi kassani ham shu
 * odam boshqarsa pul darhol o'tadi, aks holda oluvchi tasdiqlaguncha
 * beruvchida turadi — oyna buni OLDINDAN aytadi, aks holda odam «pul
 * ketdi» deb o'ylab qolardi.
 */
export function MoneyTransferDialog({
  open,
  onOpenChange,
  places,
  fromId,
  toId = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  places: MoneyPlace[];
  /** Oldindan tanlangan beruvchi kassa (kartadagi «Topshirish» tugmasi). */
  fromId: string | null;
  /** Oldindan tanlangan oluvchi (yopiq balansli kartadagi «Shu yerga topshirish»). */
  toId?: string | null;
}) {
  const { t } = useTranslation();
  const create = useCreateMoneyTransfer();
  // Click hisobi bu oynada yo'q: undan pul faqat bankka tushadi (alohida
  // «Bankka tushdi» oynasi, komissiya bilan), unga esa pul topshirib bo'lmaydi.
  // Manba — o'tkazma qila oladigan joy (`canTransferFrom`): kassir ishlaydigan
  // umumiy kassadan rahbar pulni o'zi olmaydi, kassir topshiradi.
  const sources = places.filter(
    (p) => (p.canTransferFrom ?? p.canSend) && !isMerchantPlace(p.kind),
  );
  const [from, setFrom] = useState<string>('');
  // Bitta oyna — bitta o'tkazma: qayta bosish yoki tarmoq uzilishida server
  // shu kalit bilan yozilganini qaytaradi.
  const [requestId, setRequestId] = useState('');
  const [to, setTo] = useState<string>('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    // Odatiy manba — PULI BOR kassa: bo'sh kassadan boshlash odamni har
    // safar ro'yxatni ochishga majbur qilardi.
    const candidates = sources.filter((p) => p.id !== toId);
    setFrom(
      fromId ??
        (candidates.find((p) => p.mine && Number(p.available) > 0) ??
          candidates.find((p) => Number(p.available) > 0) ??
          candidates.find((p) => p.mine) ??
          candidates[0])?.id ??
        '',
    );
    setTo(toId ?? '');
    setAmount('');
    setNote('');
    setRequestId(newRequestId());
  });

  const source = places.find((p) => p.id === from) ?? null;
  const target = places.find((p) => p.id === to) ?? null;
  const targets = places.filter((p) => p.id !== from && !isMerchantPlace(p.kind));
  const available = source?.available != null ? Number(source.available) : null;
  const value = Number(amount);
  // Bank va karta server tomonda ham tekshirilmaydi (tushum hali tizimda
  // to'liq yo'q) — oyna ham ularni to'smasin.
  const checksAvailable = source?.kind !== 'bank' && source?.kind !== 'card';
  const tooMuch = checksAvailable && available != null && value > available + 0.01;
  const instant = !!target && (target.instantIn ?? target.canSend);
  const valid = !!source && !!target && value > 0 && !tooMuch;
  const label = (p: MoneyPlace) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };

  const option = (p: MoneyPlace) => (
    <SelectItem key={p.id} value={p.id}>
      <MoneyPlaceOptionLabel place={p} />
    </SelectItem>
  );

  const submit = () => {
    if (!valid) return;
    create.mutate(
      {
        fromPlaceId: from,
        toPlaceId: to,
        amount: value,
        note: note.trim() || undefined,
        requestId: requestId || undefined,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cashboxes.dialog.title')}</DialogTitle>
          <DialogDescription>{t('cashboxes.dialog.description')}</DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('cashboxes.dialog.from')}</Label>
              <Select value={from} onValueChange={(v) => { setFrom(v); if (v === to) setTo(''); }}>
                <SelectTrigger>
                  <SelectValue placeholder={t('cashboxes.dialog.pick')} />
                </SelectTrigger>
                <SelectContent>
                  {sources.map(option)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t('cashboxes.dialog.to')}</Label>
              <Select value={to} onValueChange={setTo}>
                <SelectTrigger>
                  <SelectValue placeholder={t('cashboxes.dialog.pick')} />
                </SelectTrigger>
                <SelectContent>
                  {targets.map(option)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label>{t('cashboxes.dialog.amount')}</Label>
              {available != null && available > 0 && checksAvailable ? (
                <button
                  type="button"
                  className="text-xs font-medium text-primary hover:underline"
                  onClick={() => setAmount(String(Math.floor(available)))}
                >
                  {t('cashboxes.dialog.all', { amount: formatMoney(available) })}
                </button>
              ) : available != null && checksAvailable ? (
                <span className="text-xs text-muted-foreground">
                  {t('cashboxes.dialog.available', { amount: formatMoney(Math.max(0, available)) })}
                </span>
              ) : null}
            </div>
            <MoneyInput
              value={amount}
              onChange={setAmount}
              className="h-11 text-lg font-semibold tabular-nums"
            />
            {tooMuch ? (
              <p className="text-xs text-destructive">
                {t('cashboxes.dialog.tooMuch', { amount: formatMoney(Math.max(0, available ?? 0)) })}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label>{t('cashboxes.dialog.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('cashboxes.dialog.notePlaceholder')}
            />
          </div>

          {target ? (
            <InfoCallout tone="info">
              {instant
                ? t('cashboxes.dialog.instant')
                : t('cashboxes.dialog.needsConfirm', { to: label(target) })}
            </InfoCallout>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={create.isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" onClick={submit} disabled={!valid || create.isPending}>
            {create.isPending && <Loader2 className="size-4 animate-spin" />}
            {instant ? t('cashboxes.dialog.submitMove') : t('cashboxes.dialog.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
