import { useState } from 'react';
import { Coins, Gift, TicketPercent, Wallet, type LucideIcon } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { BONUS_EXPIRING_DAYS } from '@/modules/bonus';
import type { CustomerPerks } from '@/modules/customers/types/customer.types';
import { perkGiftValue } from '@/modules/customers/utils/perks';

const TONE = {
  bonus: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  gift: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300',
  debt: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300',
} as const;

/**
 * Mijozning puli bilan bog'liq hamma narsa bitta qatorda: bonus, sovg'a, qarz.
 * Buyurtma formasi, «Qo'ng'iroq keldi» va murojaatda BIR XIL ko'rinadi
 * (egasi tasdiqlagan maket, 2026-12-25). Yo'q narsa yozilmaydi.
 */
export function CustomerPerkTags({
  perks,
  short = false,
  className,
}: {
  perks: CustomerPerks | null | undefined;
  /** Tor joy: muddat va «so'm» siz. */
  short?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  // Bir marta olinadi: qator ochiq turganda yorliq o'zidan almashmasin.
  const [now] = useState(() => Date.now());
  if (!perks) return null;
  const amount = (n: number) => (short ? formatMoney(n).replace(/\D+$/, '') : formatMoney(n));
  const soon =
    perks.bonusExpiry && Date.parse(perks.bonusExpiry.at) - now <= BONUS_EXPIRING_DAYS * 86_400_000
      ? perks.bonusExpiry
      : null;
  const late = !!perks.debtDueAt && Date.parse(perks.debtDueAt) < now;
  const tags: { key: string; tone: keyof typeof TONE; icon: LucideIcon; text: string }[] = [
    ...(perks.bonus > 0
      ? [
          {
            key: 'bonus',
            tone: 'bonus' as const,
            icon: Coins,
            text: [
              t('customers.perks.bonus', { amount: amount(perks.bonus) }),
              soon && !short
                ? t('customers.perks.burns', {
                    amount: soon.amount < perks.bonus ? `${formatMoney(soon.amount)} ` : '',
                    date: formatDate(soon.at),
                  })
                : null,
            ]
              .filter(Boolean)
              .join(', '),
          },
        ]
      : []),
    ...perks.gifts.map((g) => ({
      key: g.id,
      tone: 'gift' as const,
      icon: g.code ? TicketPercent : Gift,
      text: g.code
        ? t('customers.perks.code', { code: g.code, value: perkGiftValue(g, t) })
        : short
          ? perkGiftValue(g, t)
          : t('customers.perks.gift', { value: perkGiftValue(g, t) }),
    })),
    ...(perks.debt > 0
      ? [
          {
            key: 'debt',
            tone: 'debt' as const,
            icon: Wallet,
            text: t(late && !short ? 'customers.perks.debtLate' : 'customers.perks.debt', {
              amount: amount(perks.debt),
            }),
          },
        ]
      : []),
  ];
  if (!tags.length) return null;
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)}>
      {tags.map(({ key, tone, icon: Icon, text }) => (
        <li
          key={key}
          className={cn(
            'inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-semibold leading-tight tabular-nums',
            TONE[tone],
          )}
        >
          <Icon className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0">{text}</span>
        </li>
      ))}
    </ul>
  );
}
