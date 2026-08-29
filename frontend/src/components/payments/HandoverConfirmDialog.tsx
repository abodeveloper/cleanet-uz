import { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, Smartphone } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn, formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string | number;
  fullAmount: string | number;
  paymentMethod: string;
  customerName?: string | null;
  isLoading?: boolean;
  onConfirm: (acceptedAmount: number) => void;
};

function MethodIcon({ method }: { method: string }) {
  if (method === 'cash') return <Banknote className="size-5" />;
  if (method === 'click') return <Smartphone className="size-5" />;
  return <CreditCard className="size-5" />;
}

/**
 * Kassa topshirig'ini tasdiqlash.
 * Naqd: summani o'zgartirish mumkin (qisman qabul — qoldiq haydovchida).
 * Click/terminal: faqat to'liq tasdiq.
 */
export function HandoverConfirmDialog({
  open,
  onOpenChange,
  orderNumber,
  fullAmount,
  paymentMethod,
  customerName,
  isLoading,
  onConfirm,
}: Props) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const full = Number(fullAmount);
  const isCash = paymentMethod === 'cash';
  const [amountStr, setAmountStr] = useState(String(full));

  // Ochilganda to'liq summa taklif qilinadi.
  useOnValueChange(open, (isOpen) => {
    if (isOpen) setAmountStr(String(full));
  });

  const accepted = Number(amountStr.replace(',', '.'));
  const remaining = useMemo(() => {
    if (!Number.isFinite(accepted)) return 0;
    return Math.max(0, Number((full - accepted).toFixed(2)));
  }, [accepted, full]);

  const isPartial = isCash && remaining > 0.01;
  const invalid =
    !Number.isFinite(accepted) ||
    accepted <= 0 ||
    accepted > full + 0.01;

  const methodLabel =
    paymentMethods.find((m) => m.value === paymentMethod)?.label ?? paymentMethod;

  const setQuick = (value: number) => {
    setAmountStr(String(Number(value.toFixed(2))));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <div
          className={cn(
            'flex items-start gap-3 border-b px-5 py-4',
            isCash
              ? 'border-amber-200/70 bg-amber-50/80 dark:border-amber-800/40 dark:bg-amber-950/30'
              : 'border-border/60 bg-muted/30',
          )}
        >
          <div
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-xl',
              isCash
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-100'
                : 'bg-background text-foreground shadow-sm',
            )}
          >
            <MethodIcon method={paymentMethod} />
          </div>
          <DialogHeader className="space-y-1 text-left">
            <DialogTitle className="text-base leading-snug">
              {isCash
                ? t('cashHandover.partial.title')
                : t('cashHandover.confirmSingleTitle')}
            </DialogTitle>
            <DialogDescription className="text-sm">
              <span className="font-medium text-foreground">#{orderNumber}</span>
              {customerName ? (
                <>
                  {' · '}
                  <span>{customerName}</span>
                </>
              ) : null}
              <span className="mt-1 block text-muted-foreground">
                {methodLabel} · {formatMoney(String(full))}
              </span>
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="max-h-[min(70vh,calc(100dvh-12rem))] space-y-4 overflow-y-auto px-5 py-4">
          {isCash ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="handover-amount">
                  {t('cashHandover.partial.amountLabel')}
                </Label>
                <MoneyInput
                  id="handover-amount"
                  value={amountStr}
                  onChange={setAmountStr}
                  disabled={isLoading}
                  className="h-11 text-lg font-semibold tabular-nums"
                  autoFocus
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isLoading || full < 0.02}
                    onClick={() => setQuick(full / 2)}
                  >
                    {t('cashHandover.partial.half')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isLoading}
                    onClick={() => setQuick(full)}
                  >
                    {t('cashHandover.partial.full')}
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/70 bg-muted/20 p-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">
                    {t('cashHandover.partial.accepting')}
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 font-bold tabular-nums',
                      invalid ? 'text-destructive' : 'text-foreground',
                    )}
                  >
                    {invalid ? '—' : formatMoney(String(accepted))}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">
                    {t('cashHandover.partial.staysWithDriver')}
                  </p>
                  <p
                    className={cn(
                      'mt-0.5 font-bold tabular-nums',
                      isPartial ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground',
                    )}
                  >
                    {invalid ? '—' : formatMoney(String(remaining))}
                  </p>
                </div>
              </div>

              {isPartial && !invalid ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t('cashHandover.partial.remainingHint', {
                    amount: formatMoney(String(remaining)),
                  })}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t('cashHandover.confirmSingleDesc', {
                order: String(orderNumber),
                amount: formatMoney(String(full)),
              })}
            </p>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 rounded-b-lg border-t bg-muted/15 px-5 py-4">
          <Button
            type="button"
            variant="outline"
            disabled={isLoading}
            onClick={() => onOpenChange(false)}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            disabled={isLoading || (isCash && invalid)}
            onClick={() => {
              const value = isCash ? accepted : full;
              if (!(value > 0) || value > full + 0.01) return;
              onConfirm(Number(value.toFixed(2)));
            }}
          >
            <CheckCircle2 className="size-4" />
            {isPartial
              ? t('cashHandover.partial.confirmPartial')
              : t('cashHandover.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
