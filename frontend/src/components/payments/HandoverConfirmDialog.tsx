import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Banknote,
  CheckCircle2,
  CircleHelp,
  CreditCard,
  ExternalLink,
  FileImage,
  PenLine,
  ShieldAlert,
  Smartphone,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

export type HandoverDisputeReason =
  | 'fraud'
  | 'underpaid'
  | 'wrong_entry'
  | 'other';

export type DigitalHandoverResolve = {
  verifiedAmount: number;
  reason?: HandoverDisputeReason;
  note?: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orderNumber: string | number;
  fullAmount: string | number;
  paymentMethod: string;
  customerName?: string | null;
  receiptUrl?: string | null;
  /** Kartaga o'tkazmada — mijoz qaysi kartaga o'tkazgani. */
  cardName?: string | null;
  isLoading?: boolean;
  /** `note` — qisman qabulda majburiy: nega kam (server ham rad etadi). */
  onConfirmCash: (acceptedAmount: number, note?: string) => void;
  onResolveDigital: (payload: DigitalHandoverResolve) => void;
};

const DISPUTE_META: Record<
  HandoverDisputeReason,
  { icon: LucideIcon; tone: 'red' | 'amber' | 'slate' | 'violet' }
> = {
  fraud: { icon: ShieldAlert, tone: 'red' },
  underpaid: { icon: Wallet, tone: 'amber' },
  wrong_entry: { icon: PenLine, tone: 'slate' },
  other: { icon: CircleHelp, tone: 'violet' },
};

const toneSelected: Record<string, string> = {
  red: 'border-red-300 bg-red-50/80 ring-1 ring-red-200/80 dark:border-red-800/50 dark:bg-red-950/25 dark:ring-red-900/40',
  amber:
    'border-amber-300 bg-amber-50/80 ring-1 ring-amber-200/80 dark:border-amber-700/50 dark:bg-amber-950/25 dark:ring-amber-900/40',
  slate:
    'border-slate-300 bg-slate-50/80 ring-1 ring-slate-200/80 dark:border-slate-600/50 dark:bg-slate-950/25 dark:ring-slate-800/40',
  violet:
    'border-violet-300 bg-violet-50/80 ring-1 ring-violet-200/80 dark:border-violet-700/50 dark:bg-violet-950/25 dark:ring-violet-900/40',
};

const toneIcon: Record<string, string> = {
  red: 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300',
  amber:
    'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300',
  slate:
    'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  violet:
    'bg-violet-100 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
};

function MethodIcon({ method }: { method: string }) {
  if (method === 'cash') return <Banknote className="size-4" />;
  if (method === 'click') return <Smartphone className="size-4" />;
  return <CreditCard className="size-4" />;
}

function chargesEmployee(reason: HandoverDisputeReason): boolean {
  return reason === 'fraud' || reason === 'other';
}

function isImageUrl(url: string): boolean {
  return /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(url) || url.includes('/uploads/');
}

/**
 * To'lov qabul qilish dialogi.
 * Naqd: qisman qabul — qoldiq haydovchida.
 * Click/terminal: chek bo‘yicha summa; farq — jarima yoki mijoz qarzi.
 */
export function HandoverConfirmDialog({
  open,
  onOpenChange,
  orderNumber,
  fullAmount,
  paymentMethod,
  customerName,
  receiptUrl,
  cardName,
  isLoading,
  onConfirmCash,
  onResolveDigital,
}: Props) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const full = Number(fullAmount);
  const isCash = paymentMethod === 'cash';
  const [amountStr, setAmountStr] = useState(String(full));
  const [reason, setReason] = useState<HandoverDisputeReason>('fraud');
  const [note, setNote] = useState('');

  useOnValueChange(open, (isOpen) => {
    if (isOpen) {
      setAmountStr(String(full));
      setReason('fraud');
      setNote('');
    }
  });

  const accepted = Number(amountStr.replace(',', '.'));
  const remaining = useMemo(() => {
    if (!Number.isFinite(accepted)) return 0;
    return Math.max(0, Number((full - accepted).toFixed(2)));
  }, [accepted, full]);

  const isPartialCash = isCash && remaining > 0.01;
  const hasDigitalShortfall = !isCash && remaining > 0.01;
  const cashInvalid =
    !Number.isFinite(accepted) ||
    accepted <= 0 ||
    accepted > full + 0.01 ||
    (isPartialCash && note.trim().length < 2);
  const digitalInvalid =
    !Number.isFinite(accepted) ||
    accepted < 0 ||
    accepted > full + 0.01 ||
    (hasDigitalShortfall && !note.trim());

  const methodLabel =
    paymentMethods.find((m) => m.value === paymentMethod)?.label ??
    paymentMethod;

  const quickActive = (value: number) =>
    Number.isFinite(accepted) && Math.abs(accepted - value) < 0.01;

  const setQuick = (value: number) => {
    setAmountStr(String(Number(value.toFixed(2))));
  };

  const submit = () => {
    if (isCash) {
      if (cashInvalid) return;
      onConfirmCash(
        Number(accepted.toFixed(2)),
        isPartialCash ? note.trim() : undefined,
      );
      return;
    }
    if (digitalInvalid) return;
    const verified = Number(accepted.toFixed(2));
    if (hasDigitalShortfall) {
      onResolveDigital({
        verifiedAmount: verified,
        reason,
        note: note.trim(),
      });
    } else {
      onResolveDigital({ verifiedAmount: verified });
    }
  };

  const amountInvalid =
    (isCash ? cashInvalid : !Number.isFinite(accepted) || accepted < 0) ||
    accepted > full + 0.01;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg">
        <div
          className={cn(
            'flex items-center gap-2.5 border-b px-4 py-2.5',
            isCash
              ? 'border-amber-200/70 bg-amber-50/80 dark:border-amber-800/40 dark:bg-amber-950/30'
              : 'border-sky-200/60 bg-sky-50/70 dark:border-sky-900/40 dark:bg-sky-950/30',
          )}
        >
          <div
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-lg',
              isCash
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-100'
                : 'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-100',
            )}
          >
            <MethodIcon method={paymentMethod} />
          </div>
          <DialogHeader className="min-w-0 flex-1 space-y-0 text-left">
            <DialogTitle className="text-sm font-semibold leading-tight">
              {isCash
                ? t('cashHandover.partial.title')
                : t('cashHandover.digital.title')}
            </DialogTitle>
            <DialogDescription className="truncate text-xs text-muted-foreground">
              <span className="font-medium text-foreground">№ {orderNumber}</span>
              {customerName ? ` · ${customerName}` : ''}
              {' · '}
              {methodLabel} · {formatMoney(String(full))}
              {cardName ? ` · ${t('cashHandover.toCard', { name: cardName })}` : ''}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="max-h-[min(72vh,calc(100dvh-11rem))] space-y-4 overflow-y-auto px-5 py-4">
          {!isCash ? (
            <div className="overflow-hidden rounded-xl border border-border/70 bg-muted/15">
              {receiptUrl ? (
                <div className="space-y-0">
                  {isImageUrl(receiptUrl) ? (
                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative block bg-muted/40"
                    >
                      <img
                        src={receiptUrl}
                        alt={t('cashHandover.digital.receiptAlt')}
                        className="max-h-44 w-full object-contain object-center transition-opacity group-hover:opacity-95"
                      />
                      <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/55 to-transparent px-3 pb-2.5 pt-8 text-xs font-medium text-white">
                        <ExternalLink className="size-3.5" />
                        {t('cashHandover.digital.openReceipt')}
                      </span>
                    </a>
                  ) : (
                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-3 px-3.5 py-3 text-sm font-medium text-primary hover:bg-muted/40"
                    >
                      <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <FileImage className="size-4" />
                      </span>
                      <span className="flex-1">
                        {t('cashHandover.digital.openReceipt')}
                      </span>
                      <ExternalLink className="size-4 shrink-0 opacity-70" />
                    </a>
                  )}
                </div>
              ) : (
                <div className="flex items-start gap-3 px-3.5 py-3 text-sm text-muted-foreground">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    <AlertTriangle className="size-4" />
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className="font-medium text-foreground">
                      {t('cashHandover.digital.noReceiptTitle')}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed">
                      {t('cashHandover.digital.noReceiptHint')}
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <div className="space-y-2.5">
            <Label htmlFor="handover-amount" className="text-sm">
              {isCash
                ? t('cashHandover.partial.amountLabel')
                : t('cashHandover.digital.verifiedLabel')}
            </Label>
            <MoneyInput
              id="handover-amount"
              value={amountStr}
              onChange={setAmountStr}
              disabled={isLoading}
              className="h-12 text-xl font-semibold tabular-nums tracking-tight"
              autoFocus
            />

            {!isCash ? (
              <div className="grid grid-cols-2 gap-2">
                <QuickChip
                  active={quickActive(0)}
                  disabled={isLoading}
                  onClick={() => setQuick(0)}
                  icon={Ban}
                  label={t('cashHandover.digital.rejectAllShort')}
                  description={t('cashHandover.digital.rejectAllHint')}
                  tone="danger"
                />
                <QuickChip
                  active={quickActive(full)}
                  disabled={isLoading}
                  onClick={() => setQuick(full)}
                  icon={CheckCircle2}
                  label={t('cashHandover.partial.full')}
                  description={formatMoney(String(full))}
                  tone="success"
                />
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border/70">
            <div className="bg-muted/20 px-3.5 py-3">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {isCash
                  ? t('cashHandover.partial.accepting')
                  : t('cashHandover.digital.confirming')}
              </p>
              <p
                className={cn(
                  'mt-1 text-base font-bold tabular-nums',
                  amountInvalid ? 'text-destructive' : 'text-foreground',
                )}
              >
                {!Number.isFinite(accepted)
                  ? '—'
                  : formatMoney(String(Math.max(0, accepted)))}
              </p>
            </div>
            <div
              className={cn(
                'border-l border-border/70 px-3.5 py-3',
                remaining > 0.01
                  ? 'bg-amber-50/70 dark:bg-amber-950/20'
                  : 'bg-muted/10',
              )}
            >
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {isCash
                  ? t('cashHandover.partial.staysWithDriver')
                  : t('cashHandover.digital.shortfall')}
              </p>
              <p
                className={cn(
                  'mt-1 text-base font-bold tabular-nums',
                  remaining > 0.01
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-muted-foreground',
                )}
              >
                {formatMoney(String(remaining))}
              </p>
            </div>
          </div>

          {isPartialCash && Number.isFinite(accepted) && accepted > 0 ? (
            <>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t('cashHandover.partial.remainingHint', {
                  amount: formatMoney(String(remaining)),
                })}
              </p>
              {/* Qoldiq xodimda qoladi — nega kamligi yozilmasa keyingi
                  nizoda dalil bo'lmaydi. */}
              <div className="space-y-2">
                <Label htmlFor="handover-partial-note" className="text-sm">
                  {t('cashHandover.partial.noteLabel')}
                  <span className="text-destructive"> *</span>
                </Label>
                <Textarea
                  id="handover-partial-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isLoading}
                  rows={2}
                  placeholder={t('cashHandover.partial.notePlaceholder')}
                  className="resize-none"
                />
              </div>
            </>
          ) : null}

          {hasDigitalShortfall ? (
            <div className="space-y-3">
              <div className="space-y-2">
                <Label className="text-sm">
                  {t('cashHandover.digital.reasonLabel')}
                </Label>
                <div className="flex flex-col gap-2">
                  {(
                    Object.keys(DISPUTE_META) as HandoverDisputeReason[]
                  ).map((id) => {
                    const meta = DISPUTE_META[id];
                    const Icon = meta.icon;
                    const active = reason === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={isLoading}
                        onClick={() => setReason(id)}
                        className={cn(
                          'flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition-all disabled:opacity-50',
                          active
                            ? toneSelected[meta.tone]
                            : 'border-border/60 bg-background hover:border-muted-foreground/25 hover:bg-muted/25',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-lg',
                            active
                              ? toneIcon[meta.tone]
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          <Icon className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1 pt-0.5">
                          <span className="block text-sm font-medium leading-snug">
                            {t(`cashHandover.digital.reasons.${id}`)}
                          </span>
                          <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                            {t(`cashHandover.digital.reasonHints.${id}`)}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="handover-note" className="text-sm">
                  {t('cashHandover.digital.noteLabel')}
                  <span className="text-destructive"> *</span>
                </Label>
                <Textarea
                  id="handover-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isLoading}
                  rows={2}
                  placeholder={t('cashHandover.digital.notePlaceholder')}
                  className="resize-none"
                />
              </div>

              <div
                className={cn(
                  'rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed',
                  chargesEmployee(reason)
                    ? 'border-red-200/80 bg-red-50/70 text-red-800 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-200'
                    : 'border-amber-200/80 bg-amber-50/70 text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/30 dark:text-amber-200',
                )}
              >
                {chargesEmployee(reason)
                  ? t('cashHandover.digital.penaltyPreview', {
                      amount: formatMoney(String(remaining)),
                    })
                  : t('cashHandover.digital.debtPreview', {
                      amount: formatMoney(String(remaining)),
                    })}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-lg border-t bg-muted/15 px-5 py-4 sm:gap-2">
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
            className="min-w-[10rem]"
            variant={
              hasDigitalShortfall && chargesEmployee(reason)
                ? 'destructive'
                : 'default'
            }
            disabled={isLoading || (isCash ? cashInvalid : digitalInvalid)}
            onClick={submit}
          >
            <CheckCircle2 className="size-4" />
            {isCash
              ? isPartialCash
                ? t('cashHandover.partial.confirmPartial')
                : t('cashHandover.acceptCash')
              : hasDigitalShortfall
                ? accepted < 0.01
                  ? t('cashHandover.digital.confirmReject')
                  : t('cashHandover.digital.confirmPartial')
                : t('cashHandover.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function QuickChip({
  active,
  disabled,
  onClick,
  icon: Icon,
  label,
  description,
  tone = 'default',
}: {
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
  icon: LucideIcon;
  label: string;
  description?: string;
  tone?: 'default' | 'success' | 'danger';
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all disabled:opacity-40',
        active
          ? tone === 'danger'
            ? 'border-red-300 bg-red-50 ring-1 ring-red-200 dark:border-red-800/50 dark:bg-red-950/30 dark:ring-red-900/40'
            : tone === 'success'
              ? 'border-emerald-300 bg-emerald-50 ring-1 ring-emerald-200 dark:border-emerald-800/50 dark:bg-emerald-950/30 dark:ring-emerald-900/40'
              : 'border-primary/45 bg-primary/5 ring-1 ring-primary/20'
          : 'border-border/70 bg-background hover:border-muted-foreground/30 hover:bg-muted/30',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
          active
            ? tone === 'danger'
              ? 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300'
              : tone === 'success'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-primary/10 text-primary'
            : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm font-semibold leading-snug',
            active
              ? tone === 'danger'
                ? 'text-red-800 dark:text-red-200'
                : tone === 'success'
                  ? 'text-emerald-800 dark:text-emerald-200'
                  : 'text-foreground'
              : 'text-foreground',
          )}
        >
          {label}
        </span>
        {description ? (
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
    </button>
  );
}
