import { useState } from 'react';
import { TicketPercent } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { useOrderPromo, type OrderDetail } from '@/modules/orders';
import { orderPromoKey, orderPromoTarget, promoRejectionOf, promotionRewardText } from '@/modules/promotions';

/**
 * «Chegirma» oynasida, qo'lda chegirma USTIDA: promokod. Forma saqlanishini
 * kutmaydi — kod alohida tugma bilan darhol qo'llanadi (server summani
 * qayta hisoblaydi). Rad etilsa sababi maydon ostida, toast emas.
 */
export function OrderPromoCodeBox({ order }: { order: OrderDetail }) {
  const { t } = useTranslation();
  const { apply, remove } = useOrderPromo(order.id);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Kod va kanal bonusi ikkalasi bo'lishi mumkin — har biri o'z qatorida.
  // Kod — bitta: kod qatori bo'lsa maydon yashiriladi (server ham rad etadi).
  const rows = [...(order.promotion ? [order.promotion] : []), ...(order.otherPromotions ?? [])];
  const hasCode = rows.some((p) => p.kind === 'code' || (p.gift && p.code));

  const submit = () => {
    const value = code.trim();
    if (!value) return setError(t('orderDetail.promo.enterCode'));
    apply.mutate(value, {
      onSuccess: () => setCode(''),
      onError: (e) => {
        const reason = promoRejectionOf(e);
        setError(
          reason
            ? t(`promotions.rejection.${reason}`)
            : t('orderDetail.promo.applyFailed'),
        );
      },
    });
  };

  return (
    <div className="space-y-1.5 border-b border-border pb-4">
      <Label>{t('orderDetail.promo.codeLabel')}</Label>
      {rows.map((current) => (
        <div
          key={orderPromoKey(current)}
          className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
        >
          <span className="flex min-w-0 items-center gap-2">
            <TicketPercent className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {current.gift ? t(`orderDetail.promo.${current.code ? 'giftCodeName' : 'giftName'}`) : current.name}
              {current.code ? (
                <span className="ml-1.5 text-xs font-medium tracking-wide text-muted-foreground">{current.code}</span>
              ) : null}
              <span className="ml-1.5 text-muted-foreground">{promotionRewardText(current, t, formatMoney)}</span>
            </span>
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 text-destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate(orderPromoTarget(current))}
          >
            {t('orderDetail.promo.remove')}
          </Button>
        </div>
      ))}
      {hasCode ? null : (
        <div className="flex gap-2">
          <Input
            value={code}
            maxLength={32}
            placeholder="BAHOR20"
            aria-invalid={Boolean(error)}
            className="uppercase tracking-wide"
            onChange={(e) => {
              setError(null);
              setCode(e.target.value.toUpperCase());
            }}
            onKeyDown={(e) => {
              // Oyna formasini yubormasin — kod alohida qo'llanadi.
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Button type="button" variant="outline" disabled={apply.isPending} onClick={submit}>
            {t('orderDetail.promo.apply')}
          </Button>
        </div>
      )}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <p className="text-xs text-muted-foreground">{t('orderDetail.promo.noStackingHint')}</p>
    </div>
  );
}
