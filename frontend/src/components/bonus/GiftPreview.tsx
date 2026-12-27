import { BellOff, MessageCircle, Smartphone } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { giftBonusSplit, giftIsPercent, giftUntilText, giftValue, type CustomerBonus, type GiftDraft } from '@/modules/bonus';

const K = 'bonus.gift.preview';

/**
 * Mijozga boradigan xabarning o'zi — sarlavha, faktlar va izoh server
 * matni bilan bir xil (`bonus-notices.ts`: `giftDiscountNotice`,
 * `bonusArrivedNotice`). U yerda matn o'zgarsa, bu yer ham.
 */
export function GiftPreview({
  draft: d,
  data,
  until,
  code,
}: {
  draft: GiftDraft;
  data: CustomerBonus;
  /** `null` — muddatsiz. */
  until: string | null;
  code?: string;
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const amount = giftValue(d);
  const value = !amount ? '…' : giftIsPercent(d) ? `${amount}%` : formatMoney(amount);
  const date = giftUntilText(until, t, formatDate);
  const tone = d.reason === 'loyal' ? 'thanks' : d.reason && d.reason !== 'other' ? 'apology' : 'gift';

  let facts: Array<[string, string]>;
  let note: string;
  if (d.kind === 'code') {
    facts = [
      [t(`${K}.code`), code ?? '…'],
      [t(`${K}.off`), value],
      [t(`${K}.valid`), date],
    ];
    note = t(`${K}.codeNote`);
  } else if (d.kind === 'discount') {
    facts = [
      [t(`${K}.nextOrder`), t(`${K}.discount`, { value })],
      [t(`${K}.valid`), date],
    ];
    note = t(`${K}.auto`);
  } else {
    const { used, balance } = giftBonusSplit(amount, data.available, data.openOrders);
    const left = balance > 0 || !used.length;
    facts = [
      [t(`${K}.bonus`), value],
      ...used.map((u): [string, string] => [t(`${K}.usedIn`, { number: u.orderNumber }), formatMoney(u.amount)]),
      ...(left ? ([[t(`${K}.balance`), formatMoney(balance)], [t(`${K}.valid`), date]] as Array<[string, string]>) : []),
    ];
    note = t(`${K}.${!used.length ? 'bonusAuto' : left ? 'bonusRest' : 'bonusAll'}`, { percent: data.maxGiftPercent });
  }

  if (!d.notify) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <BellOff className="mt-0.5 size-4 shrink-0" aria-hidden />
        {t('bonus.gift.dialog.silent')}
      </div>
    );
  }
  const Where = data.hasTelegram ? MessageCircle : Smartphone;
  return (
    <div className="space-y-2">
      <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Where className="size-3.5 shrink-0" aria-hidden />
        {t(`bonus.gift.dialog.${data.hasTelegram ? 'previewBot' : 'previewApp'}`)}
      </p>
      <div className="space-y-2.5 rounded-2xl rounded-tl-md border border-sky-200 bg-sky-50 px-4 py-3 text-sm leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100">
        <p className="font-semibold">🎁 {t(`${K}.${tone}`)}</p>
        <dl className="space-y-1.5 border-l-2 border-sky-400/60 pl-3">
          {facts.map(([label, text]) => (
            <div key={label}>
              <dt className="text-xs opacity-75">{label}</dt>
              <dd className="font-semibold tabular-nums">{text}</dd>
            </div>
          ))}
        </dl>
        <p>{note}</p>
      </div>
    </div>
  );
}
