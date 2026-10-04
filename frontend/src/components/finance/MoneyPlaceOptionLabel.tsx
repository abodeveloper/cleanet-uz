import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { moneyPlaceLabel, type MoneyPlace } from '@/modules/money';

/**
 * Tanlov ro'yxatidagi kassa: nomi + ichidagi pul (ko'rish huquqi bo'lsa).
 * Odam kassani nomi bilan emas, puli bilan tanlaydi — «qaysi birida
 * yetarli?» degan savolga ro'yxatning o'zi javob bersin. Pul topshirish,
 * oylik va chiqim oynalari shu BITTA ko'rinishni ishlatadi.
 */
export function MoneyPlaceOptionLabel({ place }: { place: MoneyPlace }) {
  const { t } = useTranslation();
  const l = moneyPlaceLabel(place);
  return (
    <span className="flex w-full items-center justify-between gap-3">
      <span className="truncate">{t(l.key, l.params)}</span>
      {place.balance != null ? (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {formatMoney(Number(place.balance))}
        </span>
      ) : null}
    </span>
  );
}
