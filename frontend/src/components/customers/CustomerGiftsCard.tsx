import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellOff, Check, Copy, Gift, Receipt, Smartphone, TicketPercent, Undo2, Users, type LucideIcon } from 'lucide-react';
import { BONUS_LOOK, GIFT_REASON_ICON, giftLook } from '@/components/bonus/bonus-look';
import { GiveGiftDialog } from '@/components/bonus/GiveGiftDialog';
import { ConfirmDialog } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  BONUS_EXPIRING_DAYS,
  giftTitle,
  giftUntilText,
  useCustomerBonus,
  useRevokeGift,
  type CustomerBonus,
  type CustomerGiftRow,
  type GiftReason,
} from '@/modules/bonus';
import { joinSentences } from '@/modules/text/join-text';

const K = 'bonus.gift';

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
  customerPhone,
  canGive,
  isOwner,
}: {
  customerId: string;
  customerName: string;
  customerPhone: string;
  canGive: boolean;
  isOwner: boolean;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const { data: d } = useCustomerBonus(customerId);
  const revoke = useRevokeGift(customerId);
  const [open, setOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const [all, setAll] = useState(false);
  const [taking, setTaking] = useState<CustomerGiftRow | null>(null);
  if (!d) return null;

  const pending = d.gifts.filter((g) => g.status === 'waiting' || g.status === 'in_order');
  const history = historyRows(d, t, formatDate);
  // Bir yildan keyingi sana ogohlantirish emas — «Bonus» sahifasi bilan bir chegara.
  const soon = !!d.nextExpiry && Date.parse(d.nextExpiry.at) - now <= BONUS_EXPIRING_DAYS * 86_400_000;
  const hasBonus = d.enabled || d.available > 0;
  if (!canGive && !pending.length && !history.length && !hasBonus) return null;
  const shown = all ? history : history.slice(0, 5);

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', BONUS_LOOK.cashback.tile)}>
          <Gift className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-44">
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
            {hasBonus && pending.length ? ', ' : null}
            {pending.length ? t(`${K}.waitingCount`, { count: pending.length }) : null}
            {!hasBonus && !pending.length ? t(`${K}.none`) : null}
          </p>
          {d.nextExpiry ? (
            <p className={cn('text-xs', soon ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
              {t('bonus.customer.expires', { amount: formatMoney(d.nextExpiry.amount), date: formatDate(d.nextExpiry.at) })}
            </p>
          ) : null}
        </div>
        {canGive ? (
          <Button size="sm" className="max-sm:w-full" onClick={() => setOpen(true)}>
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
              // Telefonda tugma matn OSTIDA: yonida qolsa sovg'a nomi to'rt qatorga bo'linardi.
              <li key={g.id} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 py-2.5 sm:flex-nowrap">
                <RowIcon {...BONUS_LOOK[giftLook(g)]} />
                <div className="min-w-0 flex-1 basis-[calc(100%-2.75rem)] sm:basis-0">
                  <p className="text-sm">
                    {giftTitle(g, t, formatMoney)}
                    <ReasonTag reason={g.reason} />
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {joinSentences([
                      g.forOrderNumber ? t(`${K}.forOrder`, { number: g.forOrderNumber }) : null,
                      [g.givenByName, formatDate(g.createdAt)].filter(Boolean).join(', '),
                      g.expiresAt ? giftUntilText(g.expiresAt, t, formatDate) : t(`${K}.dialog.terms.0`),
                    ])}
                  </p>
                  {g.status === 'in_order' && g.usedOrderNumber ? (
                    <p className="text-xs text-emerald-700 dark:text-emerald-300">
                      {t(`${K}.status.in_order`, { number: g.usedOrderNumber })}
                    </p>
                  ) : null}
                  {g.note ? <p className="text-xs text-muted-foreground">{t(`${K}.noteShort`, { note: g.note })}</p> : null}
                  <Notified notified={g.notified} />
                </div>
                {g.code && g.status === 'waiting' ? <CopyCode code={g.code} /> : null}
                {canGive && g.status === 'waiting' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(!g.code && 'max-sm:ml-11')}
                    onClick={() => setTaking(g)}
                  >
                    <Undo2 className="size-4" />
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
                <RowIcon icon={r.icon} tile={r.tile} />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm">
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
          customer={{ id: customerId, name: customerName, phone: customerPhone }}
          onClose={() => setOpen(false)}
        />
      ) : null}
      <ConfirmDialog
        open={taking !== null}
        onOpenChange={(v) => !v && setTaking(null)}
        title={t(`${K}.revokeTitle`)}
        description={taking ? t(`${K}.revokeText`, { gift: giftTitle(taking, t, formatMoney) }) : ''}
        confirmLabel={t(`${K}.revoke`)}
        isLoading={revoke.isPending}
        onConfirm={() =>
          taking &&
          revoke.mutate(taking.id, {
            onSuccess: () => {
              setTaking(null);
              appToast.success(`${K}.revoked`);
            },
          })
        }
      />
    </Card>
  );
}

const PLAIN = 'bg-muted text-muted-foreground';
type HistoryRow = {
  key: string;
  at: string;
  icon: LucideIcon;
  tile: string;
  title: string;
  sub: string;
  amount: string;
  plus: boolean;
  reason?: GiftReason;
  notified?: CustomerGiftRow['notified'];
};

type TFn = ReturnType<typeof useTranslation>['t'];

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
        ...BONUS_LOOK[h.kind],
        title: h.kind === 'manual' && h.note ? h.note : t(`bonus.kind.${h.kind}`),
        sub: h.burned > 0 ? t(`${K}.burned`, { amount: formatMoney(h.burned) }) : formatDate(h.createdAt),
        amount: `+${formatMoney(h.amount)}`,
        plus: true,
      })),
    // Puli qaytarilgan buyurtma keshbeki — asl qatori ham qoladi.
    ...d.history
      .filter((h) => h.reclaimed > 0)
      .map((h) => ({
        key: `r${h.id}`,
        at: h.reclaimedAt ?? h.createdAt,
        icon: Undo2,
        tile: PLAIN,
        title: t(`${K}.reclaimed`),
        sub: `${t(`${K}.reclaimedWhy`)}, ${formatDate(h.reclaimedAt ?? h.createdAt)}`,
        amount: `−${formatMoney(h.reclaimed)}`,
        plus: false,
      })),
    ...d.spent.map((s) => ({
      key: `s${s.orderNumber}`,
      at: s.at,
      icon: Receipt,
      tile: PLAIN,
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
        ...BONUS_LOOK[giftLook(g)],
        title: giftTitle(g, t, formatMoney),
        reason: g.reason,
        sub: joinSentences([
          [g.givenByName, formatDate(g.createdAt)].filter(Boolean).join(', '),
          g.status === 'bonus'
            ? null
            : t(`${K}.status.${g.status}`, { number: g.usedOrderNumber ?? '' }),
        ]),
        notified: g.notified,
        amount: g.kind === 'bonus' ? `+${formatMoney(g.rewardValue)}` : '',
        plus: g.kind === 'bonus',
      })),
    ...d.promos.map((p) => ({
      key: `p${p.orderNumber}${p.name}`,
      at: p.at,
      icon: p.referralRole ? Users : TicketPercent,
      tile: PLAIN,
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

function RowIcon({ icon: Icon, tile }: { icon: LucideIcon; tile: string }) {
  return (
    <span className={cn('mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg', tile)}>
      <Icon className="size-4" aria-hidden />
    </span>
  );
}

/** Mijoz kodni yo'qotsa xodim qayta aytadi yoki yuboradi. */
function CopyCode({ code }: { code: string }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="outline"
      size="sm"
      className="max-sm:ml-11"
      onClick={() => {
        navigator.clipboard.writeText(code).then(
          () => appToast.success('promotions.delivery.copied'),
          () => appToast.error(t('promotions.delivery.copyFailed')),
        );
      }}
    >
      <Copy className="size-4" />
      {t('promotions.delivery.copy')}
    </Button>
  );
}

function ReasonTag({ reason }: { reason: GiftReason }) {
  const { t } = useTranslation();
  const Icon = GIFT_REASON_ICON[reason];
  return (
    <span className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-px align-middle text-[11px] text-muted-foreground">
      <Icon className="size-3 shrink-0" aria-hidden />
      {t(`${K}.reason.${reason}`)}
    </span>
  );
}

/** Mijozga xabar qayerga borgan — «aytdikmi?» degan savolga javob. */
function Notified({ notified }: { notified: CustomerGiftRow['notified'] }) {
  const { t } = useTranslation();
  const tags: Array<{ text: string; ok: boolean; icon: LucideIcon }> = !notified
    ? [{ text: t(`${K}.notified.none`), ok: false, icon: BellOff }]
    : [
        notified.telegram
          ? { text: t(`${K}.notified.telegram`), ok: true, icon: Check }
          : { text: t(`${K}.notified.noTelegram`), ok: false, icon: BellOff },
        ...(notified.app ? [{ text: t(`${K}.notified.app`), ok: true, icon: Smartphone }] : []),
      ];
  return (
    <p className="mt-1.5 flex flex-wrap gap-1">
      {tags.map(({ text, ok, icon: Icon }) => (
        <span
          key={text}
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-px text-[11px]',
            ok ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-muted text-muted-foreground',
          )}
        >
          <Icon className="size-3 shrink-0" aria-hidden />
          {text}
        </span>
      ))}
    </p>
  );
}
