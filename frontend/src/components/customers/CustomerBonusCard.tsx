import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { MoneyInput } from '@/components/ui/money-input';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { useCustomerBonus, useGrantBonus } from '@/modules/bonus';

/**
 * Mijoz sahifasida bonus: balans va qachon yonishi — operator mijozga aytib
 * bera oladi. «Bonus berish» faqat rahbarga (server ham tekshiradi).
 * Dastur o'chiq va bonus yo'q bo'lsa — karta yo'q (bo'sh joy egallamasin).
 */
export function CustomerBonusCard({ customerId, isOwner }: { customerId: string; isOwner: boolean }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const bonus = useCustomerBonus(customerId);
  const [open, setOpen] = useState(false);
  const d = bonus.data;
  if (!d || (!d.enabled && d.available <= 0 && !d.history.length)) return null;
  const k = 'bonus.customer';
  // Tushgan va ishlatilgan — bitta tarix: aks holda «+50 000» ko'rinib,
  // balans 20 000 bo'lsa operator tushuntira olmaydi.
  const last = [
    ...d.history.map((h) => ({
      key: h.id,
      at: h.createdAt,
      title: h.kind === 'manual' && h.note ? h.note : t(`bonus.kind.${h.kind}`),
      amount: `+${formatMoney(h.amount)}`,
      plus: true,
    })),
    ...d.spent.map((s) => ({
      key: `o${s.orderNumber}`,
      at: s.at,
      title: t(`${k}.spent`, { number: s.orderNumber }),
      amount: `−${formatMoney(s.amount)}`,
      plus: false,
    })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 4);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <Coins className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-muted-foreground">{t(`${k}.title`)}</p>
          <p className="text-xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{formatMoney(d.available)}</p>
          {d.nextExpiry ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {t(`${k}.expires`, { amount: formatMoney(d.nextExpiry.amount), date: formatDate(d.nextExpiry.at) })}
            </p>
          ) : null}
        </div>
        {isOwner && d.enabled ? (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-4" />
            {t(`${k}.grant`)}
          </Button>
        ) : null}
        {isOwner && !d.enabled ? (
          <Button asChild variant="ghost" size="sm">
            <Link to="/promotions/bonus">{t(`${k}.programOff`)}</Link>
          </Button>
        ) : null}
      </div>
      {last.length ? (
        <ul className="mt-3 divide-y divide-border border-t border-border text-sm">
          {last.map((r) => (
            <li key={r.key} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 truncate">
                {r.title}
                <span className="ml-2 text-xs text-muted-foreground">{formatDate(r.at)}</span>
              </span>
              <span
                className={
                  r.plus ? 'shrink-0 tabular-nums text-emerald-700 dark:text-emerald-300' : 'shrink-0 tabular-nums text-muted-foreground'
                }
              >
                {r.amount}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {open ? <GrantDialog customerId={customerId} onClose={() => setOpen(false)} /> : null}
    </Card>
  );
}

function GrantDialog({ customerId, onClose }: { customerId: string; onClose: () => void }) {
  const { t } = useTranslation();
  const grant = useGrantBonus(customerId);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const k = 'bonus.customer';
  const submit = () => {
    const value = Math.round(Number(amount) || 0);
    if (value < 1000) return setError(t(`${k}.amountMin`));
    if (note.trim().length < 3) return setError(t(`${k}.noteRequired`));
    grant.mutate(
      { amount: value, note: note.trim() },
      {
        onSuccess: () => {
          appToast.success(`${k}.granted`);
          onClose();
        },
      },
    );
  };
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`${k}.grantTitle`)}</DialogTitle>
          <DialogDescription>{t(`${k}.grantHint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="bonus-amount">
              {t(`${k}.amount`)}
            </label>
            <MoneyInput
              id="bonus-amount"
              value={amount}
              onChange={(v) => {
                setAmount(v);
                setError(null);
              }}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground" htmlFor="bonus-note">
              {t(`${k}.note`)}
            </label>
            <Input
              id="bonus-note"
              value={note}
              maxLength={200}
              placeholder={t(`${k}.notePlaceholder`)}
              onChange={(e) => {
                setNote(e.target.value);
                setError(null);
              }}
            />
          </div>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={grant.isPending}>
            {t(`${k}.grantSubmit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
