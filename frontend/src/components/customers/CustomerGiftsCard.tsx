import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Cake, Coins, Gift, HandCoins, Receipt, TicketPercent, Users, type LucideIcon } from 'lucide-react';
import { api } from '@/api';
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
import { Switch } from '@/components/ui/switch';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  useCustomerBonus,
  useGiveGift,
  useRevokeGift,
  type BonusKind,
  type CustomerBonus,
  type CustomerGiftRow,
  type GiftReason,
} from '@/modules/bonus';

const K = 'bonus.gift';
const REASONS: GiftReason[] = ['unhappy', 'late', 'damaged', 'loyal', 'other'];
const TERMS = [14, 30, 90] as const;
const AMOUNT = { min: 1_000, max: 500_000 } as const;

const BONUS_ICON: Record<BonusKind, LucideIcon> = {
  kabinet: Gift,
  birthday: Cake,
  manual: HandCoins,
  cashback: Coins,
  referral: Users,
};

/**
 * Mijoz sahifasi «Sovg'alar» (rahbar maketni 2026-12-03 tasdiqladi; qoida —
 * `docs/agents/orders/bonus.md`). Mijozga berilgan hamma narsa bir joyda:
 * bonus, xodim bergan chegirma, aksiya va do'st mukofoti — har birida
 * mijozga xabar borgan-bormagani. «Sovg'a berish» — `customer_gift`
 * huquqi (server ham tekshiradi). Hech narsa yo'q va bera olmasa — karta yo'q.
 */
export function CustomerGiftsCard({
  customerId,
  customerName,
  canGive,
  isOwner,
}: {
  customerId: string;
  customerName: string;
  canGive: boolean;
  isOwner: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { data: d } = useCustomerBonus(customerId);
  const revoke = useRevokeGift(customerId);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  if (!d) return null;

  const pending = d.gifts.filter((g) => g.status === 'waiting' || g.status === 'in_order');
  const history = historyRows(d, t, formatDate);
  const hasBonus = d.enabled || d.available > 0;
  if (!canGive && !pending.length && !history.length && !hasBonus) return null;
  const shown = all ? history : history.slice(0, 5);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{t(`${K}.title`)}</p>
          <p className="text-sm text-muted-foreground">
            {hasBonus ? (
              <>
                {t(`${K}.balance`)}{' '}
                <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {formatMoney(d.available)}
                </span>
              </>
            ) : null}
            {hasBonus && pending.length ? ' · ' : null}
            {pending.length ? t(`${K}.waitingCount`, { count: pending.length }) : null}
            {!hasBonus && !pending.length ? t(`${K}.none`) : null}
          </p>
          {d.nextExpiry ? (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {t('bonus.customer.expires', { amount: formatMoney(d.nextExpiry.amount), date: formatDate(d.nextExpiry.at) })}
            </p>
          ) : null}
        </div>
        {canGive ? (
          <Button size="sm" onClick={() => setOpen(true)}>
            <Gift className="size-4" />
            {t(`${K}.give`)}
          </Button>
        ) : null}
      </div>

      {pending.length ? (
        <section className="mt-4">
          <p className="text-xs font-semibold text-muted-foreground">{t(`${K}.waitingTitle`)}</p>
          <ul className="mt-1 divide-y divide-border">
            {pending.map((g) => (
              <li key={g.id} className="flex items-start gap-3 py-2.5">
                <RowIcon icon={TicketPercent} tone="green" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">
                    {giftTitle(t, g)}
                    <ReasonTag reason={g.reason} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {[
                      g.forOrderNumber ? t(`${K}.forOrder`, { number: g.forOrderNumber }) : null,
                      [g.givenByName, formatDate(g.createdAt)].filter(Boolean).join(', '),
                      t(`${K}.until`, { date: formatDate(g.expiresAt) }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {g.status === 'in_order' && g.usedOrderNumber ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      {t(`${K}.status.in_order`, { number: g.usedOrderNumber })}
                    </p>
                  ) : null}
                  {g.note ? <p className="text-xs text-muted-foreground">{t(`${K}.noteShort`, { note: g.note })}</p> : null}
                  <Notified notified={g.notified} />
                </div>
                {canGive && g.status === 'waiting' ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={revoke.isPending}
                    onClick={() =>
                      revoke.mutate(g.id, { onSuccess: () => appToast.success(`${K}.revoked`) })
                    }
                  >
                    {t(`${K}.revoke`)}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {history.length ? (
        <section className="mt-3">
          <p className="text-xs font-semibold text-muted-foreground">{t(`${K}.historyTitle`)}</p>
          <ul className="mt-1 divide-y divide-border">
            {shown.map((r) => (
              <li key={r.key} className="flex items-start gap-3 py-2.5">
                <RowIcon icon={r.icon} tone={r.tone} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm">
                    {r.title}
                    {r.reason ? <ReasonTag reason={r.reason} /> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">{r.sub}</p>
                  {r.notified !== undefined ? <Notified notified={r.notified} /> : null}
                </div>
                <span
                  className={cn(
                    'shrink-0 text-sm font-semibold tabular-nums',
                    r.plus ? 'text-emerald-700 dark:text-emerald-300' : 'text-muted-foreground',
                  )}
                >
                  {r.amount}
                </span>
              </li>
            ))}
          </ul>
          {history.length > 5 ? (
            <Button variant="link" size="sm" className="px-0" onClick={() => setAll((v) => !v)}>
              {all ? t(`${K}.showLess`) : t(`${K}.showAll`, { count: history.length })}
            </Button>
          ) : null}
        </section>
      ) : null}

      {isOwner && !d.enabled ? (
        <Button asChild variant="link" size="sm" className="mt-1 px-0">
          <Link to="/promotions/bonus">{t('bonus.customer.programOff')}</Link>
        </Button>
      ) : null}

      {open ? (
        <GiveGiftDialog
          customerId={customerId}
          customerName={customerName}
          data={d}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </Card>
  );
}

type Tone = 'green' | 'slate';
type HistoryRow = {
  key: string;
  at: string;
  icon: LucideIcon;
  tone: Tone;
  title: string;
  sub: string;
  amount: string;
  plus: boolean;
  reason?: GiftReason;
  notified?: CustomerGiftRow['notified'];
};

type TFn = ReturnType<typeof useTranslation>['t'];

function giftTitle(t: TFn, g: Pick<CustomerGiftRow, 'kind' | 'rewardType' | 'rewardValue'>): string {
  if (g.kind === 'bonus') return t(`${K}.bonusRow`, { value: formatMoney(g.rewardValue) });
  return g.rewardType === 'percent'
    ? t(`${K}.discountPercent`, { value: g.rewardValue })
    : t(`${K}.discountAmount`, { value: formatMoney(g.rewardValue) });
}

/**
 * Tarix: tushgan bonus, ishlatilgan bonus, yopilgan sovg'alar, aksiyalar —
 * bitta ro'yxat. Xodim bergan bonus lot sifatida ham bor — ikki marta
 * chiqmasin (`bonusLotId`), sovg'a qatori sababi bilan qoladi.
 */
function historyRows(d: CustomerBonus, t: TFn, formatDate: (v: string) => string): HistoryRow[] {
  const giftLots = new Set(d.gifts.map((g) => g.bonusLotId).filter(Boolean));
  const rows: HistoryRow[] = [
    ...d.history
      .filter((h) => !giftLots.has(h.id))
      .map((h) => ({
        key: `l${h.id}`,
        at: h.createdAt,
        icon: BONUS_ICON[h.kind],
        tone: 'green' as const,
        title: h.kind === 'manual' && h.note ? h.note : t(`bonus.kind.${h.kind}`),
        sub: h.burned > 0 ? t(`${K}.burned`, { amount: formatMoney(h.burned) }) : formatDate(h.createdAt),
        amount: `+${formatMoney(h.amount)}`,
        plus: true,
      })),
    ...d.spent.map((s) => ({
      key: `s${s.orderNumber}`,
      at: s.at,
      icon: Receipt,
      tone: 'slate' as const,
      title: t('bonus.customer.spent', { number: s.orderNumber }),
      sub: formatDate(s.at),
      amount: `−${formatMoney(s.amount)}`,
      plus: false,
    })),
    ...d.gifts
      .filter((g) => g.status !== 'waiting' && g.status !== 'in_order')
      .map((g) => ({
        key: `g${g.id}`,
        at: g.createdAt,
        icon: g.kind === 'bonus' ? HandCoins : TicketPercent,
        tone: 'green' as const,
        title: giftTitle(t, g),
        reason: g.reason,
        sub: [
          [g.givenByName, formatDate(g.createdAt)].filter(Boolean).join(', '),
          g.status === 'bonus'
            ? null
            : t(`${K}.status.${g.status}`, { number: g.usedOrderNumber ?? '' }),
        ]
          .filter(Boolean)
          .join(' · '),
        notified: g.notified,
        amount: g.kind === 'bonus' ? `+${formatMoney(g.rewardValue)}` : '',
        plus: g.kind === 'bonus',
      })),
    ...d.promos.map((p) => ({
      key: `p${p.orderNumber}${p.name}`,
      at: p.at,
      icon: p.referralRole ? Users : TicketPercent,
      tone: 'slate' as const,
      title:
        p.referralRole === 'referrer'
          ? t(`${K}.promoReferrer`, { number: p.orderNumber })
          : p.referralRole === 'friend'
            ? t(`${K}.promoFriend`, { number: p.orderNumber })
            : t(`${K}.promo`, { name: p.code ?? p.name, number: p.orderNumber }),
      sub: formatDate(p.at),
      amount: `−${formatMoney(p.amount)}`,
      plus: false,
    })),
  ];
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

function RowIcon({ icon: Icon, tone }: { icon: LucideIcon; tone: Tone }) {
  return (
    <span
      className={cn(
        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg',
        tone === 'green'
          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
          : 'bg-muted text-muted-foreground',
      )}
    >
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

function ReasonTag({ reason }: { reason: GiftReason }) {
  const { t } = useTranslation();
  return (
    <span className="ml-1.5 inline-block rounded-full bg-muted px-2 py-px align-middle text-[11px] text-muted-foreground">
      {t(`${K}.reason.${reason}`)}
    </span>
  );
}

/** Mijozga xabar qayerga borgan — «aytdikmi?» degan savolga javob. */
function Notified({ notified }: { notified: CustomerGiftRow['notified'] }) {
  const { t } = useTranslation();
  const tags: Array<{ text: string; ok: boolean }> = !notified
    ? [{ text: t(`${K}.notified.none`), ok: false }]
    : [
        notified.telegram
          ? { text: t(`${K}.notified.telegram`), ok: true }
          : { text: t(`${K}.notified.noTelegram`), ok: false },
        ...(notified.app ? [{ text: t(`${K}.notified.app`), ok: true }] : []),
      ];
  return (
    <p className="mt-1 flex flex-wrap gap-1">
      {tags.map((tag) => (
        <span
          key={tag.text}
          className={cn(
            'rounded-full px-2 py-px text-[11px]',
            tag.ok
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
              : 'bg-muted text-muted-foreground',
          )}
        >
          {tag.text}
        </span>
      ))}
    </p>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 items-center rounded-full border px-3 text-sm tabular-nums transition-colors',
        on
          ? 'border-primary bg-primary/10 font-semibold text-primary'
          : 'border-border bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

function addDays(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

/**
 * «Sovg'a berish»: avval sabab (mijozga boradigan matnning ohangi shundan),
 * keyin nima va muddat. O'ngda — mijoz botda nima ko'rishi (maket, 2026-12-03).
 */
function GiveGiftDialog({
  customerId,
  customerName,
  data,
  onClose,
}: {
  customerId: string;
  customerName: string;
  data: CustomerBonus;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const give = useGiveGift(customerId);
  const [reason, setReason] = useState<GiftReason>('unhappy');
  const [orderId, setOrderId] = useState('');
  const [kind, setKind] = useState<'discount' | 'bonus'>('discount');
  const [rewardType, setRewardType] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState('20');
  const [days, setDays] = useState<(typeof TERMS)[number]>(30);
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const maxPercent = data.maxGiftPercent;

  const orders = useQuery({
    queryKey: ['bonus', 'gift-orders', customerId],
    queryFn: () =>
      api
        .get<{ data: Array<{ id: string; orderNumber: number; createdAt: string; totalAmount: string }> }>('/orders', {
          params: { customerId, limit: 10 },
        })
        .then((r) => r.data.data ?? []),
  });

  const percentChips = [10, 20, maxPercent].filter((v, i, a) => v <= maxPercent && a.indexOf(v) === i);
  const num = Math.round(Number(value) || 0);
  const isPercent = kind === 'discount' && rewardType === 'percent';
  const valueText = isPercent ? `${num}%` : `${formatMoney(num)} ${t('bonus.som')}`;
  const apology = reason === 'unhappy' || reason === 'late' || reason === 'damaged';

  const submit = () => {
    if (num <= 0) return setError(t(`${K}.errors.value`));
    if (isPercent && num > maxPercent) return setError(t(`${K}.errors.percent`, { percent: maxPercent }));
    if (!isPercent && (num < AMOUNT.min || num > AMOUNT.max)) return setError(t(`${K}.errors.amount`));
    give.mutate(
      {
        kind,
        reason,
        rewardType: kind === 'discount' ? rewardType : undefined,
        value: num,
        validDays: kind === 'discount' ? days : undefined,
        orderId: orderId || undefined,
        note: note.trim() || undefined,
        notify,
      },
      {
        onSuccess: () => {
          appToast.success(`${K}.given`);
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t(`${K}.dialog.title`, { name: customerName })}</DialogTitle>
          <DialogDescription>{t(`${K}.dialog.description`)}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="grid gap-5 md:grid-cols-[1fr_260px]">
            <div className="space-y-4">
              <Field label={t(`${K}.dialog.why`)}>
                <div className="flex flex-wrap gap-1.5">
                  {REASONS.map((r) => (
                    <Chip key={r} on={reason === r} onClick={() => setReason(r)}>
                      {t(`${K}.reason.${r}`)}
                    </Chip>
                  ))}
                </div>
              </Field>
              <Field label={t(`${K}.dialog.order`)} hint={t(`${K}.dialog.optional`)}>
                <select
                  value={orderId}
                  onChange={(e) => setOrderId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  <option value="">{t(`${K}.dialog.noOrder`)}</option>
                  {(orders.data ?? []).map((o) => (
                    <option key={o.id} value={o.id}>
                      № {o.orderNumber} · {formatDate(o.createdAt)} · {formatMoney(Number(o.totalAmount))} {t('bonus.som')}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t(`${K}.dialog.what`)}>
                <div className="grid gap-2 sm:grid-cols-2">
                  <KindOption
                    on={kind === 'discount'}
                    title={t(`${K}.dialog.kindDiscount`)}
                    hint={t(`${K}.dialog.kindDiscountHint`)}
                    onClick={() => {
                      setKind('discount');
                      setRewardType('percent');
                      setValue('20');
                    }}
                  />
                  <KindOption
                    on={kind === 'bonus'}
                    disabled={!data.enabled}
                    title={t(`${K}.dialog.kindBonus`)}
                    hint={data.enabled ? t(`${K}.dialog.kindBonusHint`, { percent: maxPercent }) : t(`${K}.dialog.bonusOff`)}
                    onClick={() => {
                      setKind('bonus');
                      setValue('20000');
                    }}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {kind === 'discount' ? (
                    <div className="inline-flex overflow-hidden rounded-md border border-input text-sm" role="radiogroup">
                      {(['percent', 'amount'] as const).map((rt) => (
                        <button
                          key={rt}
                          type="button"
                          role="radio"
                          aria-checked={rewardType === rt}
                          onClick={() => {
                            setRewardType(rt);
                            setValue(rt === 'percent' ? '20' : '20000');
                            setError(null);
                          }}
                          className={cn('h-9 px-3', rewardType === rt ? 'bg-foreground font-semibold text-background' : 'bg-background')}
                        >
                          {rt === 'percent' ? '%' : t('bonus.som')}
                        </button>
                      ))}
                    </div>
                  ) : null}
                  {isPercent ? (
                    <>
                      <Input
                        type="number"
                        inputMode="numeric"
                        className="h-9 w-20"
                        value={value}
                        min={1}
                        max={maxPercent}
                        onChange={(e) => {
                          setValue(e.target.value);
                          setError(null);
                        }}
                        aria-label={t(`${K}.dialog.value`)}
                      />
                      {percentChips.map((p) => (
                        <Chip key={p} on={num === p} onClick={() => setValue(String(p))}>
                          {p}%
                        </Chip>
                      ))}
                    </>
                  ) : (
                    <MoneyInput
                      className="h-9 w-40"
                      value={value}
                      onChange={(v) => {
                        setValue(v);
                        setError(null);
                      }}
                      aria-label={t(`${K}.dialog.value`)}
                    />
                  )}
                </div>
                {isPercent ? (
                  <p className="mt-1 text-xs text-muted-foreground">{t(`${K}.dialog.percentMax`, { percent: maxPercent })}</p>
                ) : null}
              </Field>
              {kind === 'discount' ? (
                <Field label={t(`${K}.dialog.term`)}>
                  <div className="flex flex-wrap gap-1.5">
                    {TERMS.map((n) => (
                      <Chip key={n} on={days === n} onClick={() => setDays(n)}>
                        {t(`${K}.dialog.terms.${n}`)}
                        {days === n ? ` — ${t(`${K}.until`, { date: formatDate(addDays(n)) })}` : ''}
                      </Chip>
                    ))}
                  </div>
                </Field>
              ) : null}
              <Field label={t(`${K}.dialog.note`)} hint={t(`${K}.dialog.noteHint`)}>
                <Input
                  value={note}
                  maxLength={300}
                  placeholder={t(`${K}.dialog.notePlaceholder`)}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={notify} onCheckedChange={setNotify} />
                <span>
                  {t(`${K}.dialog.notify`)}
                  <span className="ml-1 text-xs text-muted-foreground">{t(`${K}.dialog.notifyFree`)}</span>
                </span>
              </label>
              {error ? <p className="text-sm text-destructive">{error}</p> : null}
            </div>

            <aside className="space-y-1.5">
              <p className="text-xs font-semibold text-muted-foreground">{t(`${K}.dialog.preview`)}</p>
              <div className={cn('rounded-2xl bg-muted p-3', !notify && 'opacity-50')}>
                <div className="rounded-xl bg-background p-3 text-sm shadow-sm">
                  <p className="font-semibold">
                    🎁{' '}
                    {apology
                      ? t(`${K}.preview.apology`)
                      : reason === 'loyal'
                        ? t(`${K}.preview.thanks`)
                        : t(`${K}.preview.gift`)}
                  </p>
                  <div className="my-2 border-t border-border" />
                  {kind === 'discount' ? (
                    <>
                      <PreviewFact label={t(`${K}.preview.nextOrder`)} value={t(`${K}.preview.discount`, { value: valueText })} />
                      <PreviewFact label={t(`${K}.preview.valid`)} value={t(`${K}.until`, { date: formatDate(addDays(days)) })} />
                      <p className="mt-2">{t(`${K}.preview.auto`)}</p>
                    </>
                  ) : (
                    <>
                      <PreviewFact label={t(`${K}.preview.bonus`)} value={valueText} />
                      <PreviewFact label={t(`${K}.preview.balance`)} value={`${formatMoney(data.available + num)} ${t('bonus.som')}`} />
                      <p className="mt-2">{t(`${K}.preview.bonusAuto`)}</p>
                    </>
                  )}
                </div>
              </div>
              {!notify ? <p className="text-xs text-muted-foreground">{t(`${K}.dialog.silent`)}</p> : null}
            </aside>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button onClick={submit} disabled={give.isPending}>
            {t(`${K}.dialog.submit`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-semibold text-muted-foreground">
        {label}
        {hint ? <span className="ml-1 font-normal">{hint}</span> : null}
      </p>
      {children}
    </div>
  );
}

function KindOption({
  on,
  disabled,
  title,
  hint,
  onClick,
}: {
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
        'rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        on ? 'border-primary ring-1 ring-primary' : 'border-border hover:bg-muted/50',
      )}
    >
      <span className="block text-sm font-semibold">{title}</span>
      <span className="block text-xs text-muted-foreground">{hint}</span>
    </button>
  );
}

function PreviewFact({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-2 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </p>
  );
}
