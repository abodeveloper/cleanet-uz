import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Banknote,
  Bell,
  CalendarClock,
  Check,
  Gift,
  Lock,
  MessageCircleQuestion,
  Percent,
  RefreshCw,
  TicketCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { api } from '@/api';
import { InfoCallout, LoadingState, UserAvatar } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  focusDialogItself,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { MoneyInput } from '@/components/ui/money-input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import {
  GIFT_AMOUNT_PRESETS,
  GIFT_REASONS,
  GIFT_TERMS,
  giftDefaultPercent,
  giftDraftError,
  giftInput,
  giftIsPercent,
  giftPercentPresets,
  giftTitle,
  giftUntil,
  giftUntilText,
  giftValue,
  useCustomerBonus,
  useGiftCode,
  useGiveGift,
  type CustomerBonus,
  type GiftDraft,
  type GiftField,
} from '@/modules/bonus';
import { BonusTile } from './BonusTile';
import { GIFT_REASON_ICON } from './bonus-look';
import { GiftCustomerPicker, type GiftCustomer } from './GiftCustomerPicker';
import { GiftPreview } from './GiftPreview';

const K = 'bonus.gift';
const NO_ORDER = 'none';
const DEFAULT_AMOUNT = '20000';

/**
 * «Sovg'a berish» — mijoz sahifasidan (mijoz ma'lum) va «Bonus» sahifasidan
 * (avval mijoz tanlanadi) bitta oyna. Tartib: nima uchun (xabar ohangi
 * shundan), nima va qancha, muddat, keyin faqat xodimlarga tegishlisi.
 * O'ngda — mijozga boradigan xabarning o'zi (maket, 2026-12-03).
 */
export function GiveGiftDialog({ customer, onClose }: { customer?: GiftCustomer; onClose: () => void }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<GiftCustomer | null>(customer ?? null);
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        className={picked ? 'sm:max-w-4xl' : 'sm:max-w-lg'}
        onOpenAutoFocus={picked ? focusDialogItself : undefined}
      >
        <DialogHeader className="flex items-start gap-3 space-y-0 pb-3 text-left">
          <BonusTile kind="manual" />
          <div className="min-w-0 space-y-1.5 pt-0.5">
            <DialogTitle>{t(picked ? `${K}.give` : `${K}.dialog.who`)}</DialogTitle>
            <DialogDescription>{t(`${K}.dialog.${picked ? 'description' : 'whoHint'}`)}</DialogDescription>
          </div>
        </DialogHeader>
        {picked ? (
          <GiftLoader
            key={picked.id}
            customer={picked}
            onChange={customer ? undefined : () => setPicked(null)}
            onClose={onClose}
          />
        ) : (
          <GiftCustomerPicker onPick={setPicked} />
        )}
      </DialogContent>
    </Dialog>
  );
}

const valueError = (d: GiftDraft, max: number) => giftDraftError({ ...d, reason: 'other' }, max) !== null;

type FormProps = { customer: GiftCustomer; onChange?: () => void; onClose: () => void };

/** Chegara va balans kelmaguncha forma ochilmaydi — tayyor qiymat chegaradan oshib qolmasin. */
function GiftLoader(props: FormProps) {
  const { t } = useTranslation();
  const bonus = useCustomerBonus(props.customer.id);
  if (bonus.data) return <GiftForm {...props} data={bonus.data} />;
  return (
    <DialogBody>
      {bonus.isLoading ? (
        <LoadingState bare />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 py-6 text-sm">
          <p className="min-w-0 flex-1 basis-48">{t('bonus.gift.dialog.loadFailed')}</p>
          <Button size="sm" variant="outline" disabled={bonus.isFetching} onClick={() => void bonus.refetch()}>
            {t('promotions.loadFailed.retry')}
          </Button>
        </div>
      )}
    </DialogBody>
  );
}

function GiftForm({ customer, data, onChange, onClose }: FormProps & { data: CustomerBonus }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const give = useGiveGift(customer.id);
  const max = data.maxGiftPercent;
  const [now] = useState(() => Date.now());
  const [error, setError] = useState<{ field: GiftField; key: string } | null>(null);
  const [d, setDraft] = useState<GiftDraft>({
    reason: null,
    kind: 'discount',
    rewardType: 'percent',
    value: giftDefaultPercent(max),
    term: 6,
    orderId: '',
    note: '',
    notify: true,
  });
  const set = (patch: Partial<GiftDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    setError(null);
  };
  const orders = useQuery({
    queryKey: ['bonus', 'gift-orders', customer.id],
    queryFn: () =>
      api
        .get<{ data: Array<{ id: string; orderNumber: number; createdAt: string; totalAmount: string }> }>('/orders', {
          params: { customerId: customer.id, limit: 10 },
        })
        .then((r) => r.data.data ?? []),
  });

  const percent = giftIsPercent(d);
  const amount = giftValue(d);
  const presets = percent ? giftPercentPresets(max) : GIFT_AMOUNT_PRESETS;
  const until = d.kind === 'bonus' ? data.bonusUntil : giftUntil(d.term, now);
  // Yozilayotgan har raqamda so'ramaydi; eski qiymatning kodi ko'rinib qolmaydi.
  const settled = useDebouncedValue(amount);
  const wantsCode = d.kind === 'code' && amount > 0 && !valueError(d, max);
  const codeQuery = useGiftCode(customer.id, d.rewardType, settled, wantsCode && settled === amount);
  const code = wantsCode && settled === amount ? codeQuery.data : undefined;
  const waiting = d.kind === 'bonus' ? undefined : data.gifts.find((g) => g.status === 'waiting');
  // Ikkalasi ham o'zi tushsa — navbatma-navbat; biri promokod bo'lsa bitta buyurtmada kattasi yutadi.
  const waitingKey = d.kind === 'discount' && !waiting?.code ? 'waitingText' : 'waitingBigger';
  const errorText = (field: GiftField) =>
    error?.field === field ? (
      <p className="text-sm font-medium text-destructive" role="alert">
        {t(`${K}.errors.${error.key}`, { percent: max })}
      </p>
    ) : null;

  /** Chegirma ↔ promokod: miqdor o'sha qoladi, faqat bonusdan qaytganda tiklanadi. */
  const pickDiscount = (kind: 'discount' | 'code') =>
    set(d.kind === 'bonus' ? { kind, rewardType: 'percent', value: giftDefaultPercent(max) } : { kind });

  const submit = () => {
    const wrong = giftDraftError(d, max);
    if (wrong || !d.reason) {
      setError(wrong);
      document.getElementById(`gift-${wrong?.field}`)?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (d.kind === 'code' && !code) return;
    give.mutate(giftInput({ ...d, reason: d.reason }, code), {
      onSuccess: () => {
        appToast.success(`${K}.given`, { name: customer.name });
        onClose();
      },
    });
  };

  return (
    <>
      <DialogBody className="space-y-5 pt-1">
        <CustomerStrip customer={customer} data={data} onChange={onChange} />
        <div className="grid gap-x-7 gap-y-5 md:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="min-w-0 space-y-5">
            <Field id="gift-reason" icon={MessageCircleQuestion} label={t(`${K}.dialog.why`)}>
              <div className="flex flex-wrap gap-2">
                {GIFT_REASONS.map((r) => (
                  <Chip key={r} icon={GIFT_REASON_ICON[r]} on={d.reason === r} onClick={() => set({ reason: r })}>
                    {t(`${K}.reason.${r}`)}
                  </Chip>
                ))}
              </div>
              {errorText('reason')}
            </Field>

            <Field icon={Gift} label={t(`${K}.dialog.what`)}>
              <div className="grid gap-2" role="radiogroup" aria-label={t(`${K}.dialog.what`)}>
                <KindOption
                  kind="discount"
                  on={d.kind === 'discount'}
                  title={t(`${K}.dialog.kindDiscount`)}
                  hint={t(`${K}.dialog.kindDiscountHint`)}
                  onClick={() => pickDiscount('discount')}
                />
                <KindOption
                  kind="code"
                  on={d.kind === 'code'}
                  title={t(`${K}.dialog.kindCode`)}
                  hint={t(`${K}.dialog.kindCodeHint`)}
                  onClick={() => pickDiscount('code')}
                />
                <KindOption
                  kind="manual"
                  on={d.kind === 'bonus'}
                  disabled={!data.enabled}
                  title={t(`${K}.dialog.kindBonus`)}
                  hint={data.enabled ? t(`${K}.dialog.kindBonusHint`, { percent: max }) : t(`${K}.dialog.bonusOff`)}
                  onClick={() => set({ kind: 'bonus', value: DEFAULT_AMOUNT })}
                />
              </div>
              {waiting ? (
                <InfoCallout tone="warning" title={t(`${K}.dialog.waitingTitle`)}>
                  {t(`${K}.dialog.${waitingKey}`, {
                    gift: giftTitle(waiting, t, formatMoney),
                    until: giftUntilText(waiting.expiresAt, t, formatDate),
                  })}
                </InfoCallout>
              ) : null}
            </Field>

            <Field id="gift-value" icon={percent ? Percent : Banknote} label={t(`${K}.dialog.value`)}>
              <div className="flex flex-wrap items-center gap-2">
                {d.kind !== 'bonus' ? (
                  <div className="inline-flex h-10 rounded-lg border border-border p-0.5" role="group">
                    {(['percent', 'amount'] as const).map((type) => (
                      <button
                        key={type}
                        type="button"
                        aria-pressed={d.rewardType === type}
                        onClick={() =>
                          set({ rewardType: type, value: type === 'percent' ? giftDefaultPercent(max) : DEFAULT_AMOUNT })
                        }
                        className={cn(
                          'min-w-11 rounded-md px-3 text-sm transition-colors',
                          d.rewardType === type
                            ? 'bg-primary/10 font-semibold text-primary'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {type === 'percent' ? '%' : t('bonus.som')}
                      </button>
                    ))}
                  </div>
                ) : null}
                {percent ? (
                  <div className="relative w-24">
                    <Input
                      inputMode="numeric"
                      className="pr-7 font-semibold tabular-nums"
                      value={d.value}
                      aria-label={t(`${K}.dialog.value`)}
                      aria-invalid={error?.field === 'value'}
                      onChange={(e) => set({ value: e.target.value.replace(/\D/g, '').slice(0, 3) })}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
                  </div>
                ) : (
                  <div className="w-44">
                    <MoneyInput
                      className="font-semibold tabular-nums"
                      suffix={t('bonus.som')}
                      value={d.value}
                      aria-label={t(`${K}.dialog.value`)}
                      aria-invalid={error?.field === 'value'}
                      onChange={(value) => set({ value })}
                    />
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {presets.map((v) => (
                  <Chip key={v} on={amount === v} onClick={() => set({ value: String(v) })}>
                    {percent ? `${v}%` : formatMoney(v)}
                  </Chip>
                ))}
              </div>
              {errorText('value') ??
                (percent ? <Hint>{t(`${K}.dialog.percentMax`, { percent: max })}</Hint> : null)}
            </Field>

            {d.kind === 'code' ? (
              <Field icon={TicketCheck} label={t(`${K}.dialog.code`)}>
                {codeQuery.isError ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <p className="text-destructive">{t(`${K}.dialog.loadFailed`)}</p>
                    <Button size="sm" variant="outline" onClick={() => void codeQuery.refetch()}>
                      {t('promotions.loadFailed.retry')}
                    </Button>
                  </div>
                ) : (
                  <p className="text-xl font-bold tracking-wide">{code ?? '…'}</p>
                )}
                <Hint>{t(`${K}.dialog.codeHint`)}</Hint>
              </Field>
            ) : null}

            <Field icon={CalendarClock} label={t(`${K}.dialog.term`)}>
              {d.kind !== 'bonus' ? (
                <div className="flex flex-wrap gap-2">
                  {GIFT_TERMS.map((n) => (
                    <Chip key={n} on={d.term === n} onClick={() => set({ term: n })}>
                      {t(`${K}.dialog.terms.${n}`)}
                    </Chip>
                  ))}
                </div>
              ) : null}
              <p className="text-sm">
                {until ? t(`${K}.dialog.until`, { date: formatDate(until) }) : t(`${K}.dialog.forever`)}
              </p>
              {d.kind === 'bonus' ? <Hint>{t(`${K}.dialog.bonusFinal`)}</Hint> : null}
            </Field>

            <Field icon={Lock} label={t(`${K}.dialog.internal`)}>
              <div className="space-y-2">
                {orders.data?.length ? (
                  <Select value={d.orderId || NO_ORDER} onValueChange={(v) => set({ orderId: v === NO_ORDER ? '' : v })}>
                    <SelectTrigger className="text-left" aria-label={t(`${K}.dialog.order`)}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_ORDER}>{t(`${K}.dialog.noOrder`)}</SelectItem>
                      {orders.data.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {`№\u00a0${o.orderNumber}`}, {formatDate(o.createdAt)}, {formatMoney(Number(o.totalAmount))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                <Input
                  value={d.note}
                  maxLength={300}
                  aria-label={t(`${K}.dialog.note`)}
                  placeholder={t(`${K}.dialog.notePlaceholder`)}
                  onChange={(e) => set({ note: e.target.value })}
                />
              </div>
            </Field>
          </div>

          <aside className="min-w-0 space-y-4 md:sticky md:top-0 md:self-start">
            <GiftPreview draft={d} data={data} until={until} code={code} />
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm">
              <Bell className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{t(`${K}.dialog.notify`)}</span>
                {d.notify ? (
                  <span
                    className={cn(
                      'mt-0.5 block text-xs',
                      data.hasTelegram ? 'text-muted-foreground' : 'text-amber-700 dark:text-amber-400',
                    )}
                  >
                    {t(`${K}.dialog.${data.hasTelegram ? 'notifyBoth' : 'notifyAppOnly'}`)}
                  </span>
                ) : null}
              </span>
              <Switch checked={d.notify} onCheckedChange={(notify) => set({ notify })} />
            </label>
          </aside>
        </div>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {t('common.actions.cancel')}
        </Button>
        <Button onClick={submit} disabled={give.isPending || (d.kind === 'code' && Boolean(d.reason) && !valueError(d, max) && !code)}>
          <Gift className="size-4" />
          {t(`${K}.dialog.submit`)}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Kimga: ism, telefon, hozirgi bonusi — ikkala joydan ochilganda bir xil. */
function CustomerStrip({
  customer: c,
  data,
  onChange,
}: {
  customer: GiftCustomer;
  data: CustomerBonus;
  onChange?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-muted/50 px-3 py-2.5 sm:px-4">
      <div className="flex min-w-0 flex-1 basis-48 items-center gap-3">
        <UserAvatar fullName={c.name} className="size-9 shrink-0" fallbackClassName="bg-card text-foreground" />
        <div className="min-w-0 text-sm">
          <p className="break-words font-semibold">{c.name}</p>
          <p className="text-muted-foreground">{formatPhoneDisplay(c.phone)}</p>
        </div>
      </div>
      {data.enabled ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Wallet className="size-4 shrink-0" aria-hidden />
          {t(`${K}.balance`)}
          <b className="font-semibold tabular-nums text-foreground">{formatMoney(data.available)}</b>
        </p>
      ) : null}
      {onChange ? (
        <Button variant="outline" size="sm" onClick={onChange}>
          <RefreshCw className="size-4" />
          {t(`${K}.dialog.change`)}
        </Button>
      ) : null}
    </div>
  );
}

function Field({ id, icon: Icon, label, children }: { id?: string; icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <section id={id} className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        {label}
      </h3>
      {children}
    </section>
  );
}

const Hint = ({ children }: { children: ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

/** Ko'rinishi aksiya formasidagi tanlov tugmasi bilan bir (`PromotionFormPage`). */
function Chip({ on, icon: Icon, onClick, children }: { on: boolean; icon?: LucideIcon; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm tabular-nums transition-colors',
        on
          ? 'border-emerald-500 bg-emerald-50 font-semibold text-emerald-800 dark:border-emerald-500/60 dark:bg-emerald-500/10 dark:text-emerald-300'
          : 'border-border hover:border-primary/40 hover:bg-muted/40',
      )}
    >
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
}

function KindOption({
  kind,
  on,
  disabled,
  title,
  hint,
  onClick,
}: {
  kind: 'discount' | 'code' | 'manual';
  on: boolean;
  disabled?: boolean;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        on ? 'border-emerald-500 ring-1 ring-emerald-500 dark:border-emerald-500/60 dark:ring-emerald-500/60' : 'border-border hover:bg-muted/40',
      )}
    >
      <BonusTile kind={kind} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </span>
      {on ? <Check className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden /> : null}
    </button>
  );
}
