import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { orderPromoCheck, promotionRewardText, useOrderPromoCheck, type OrderPromoCheck } from '@/modules/promotions';
import { SettingRow } from './SettingRow';

type Offer = Extract<OrderPromoCheck, { ok: true }>['offer'];

function useOfferText() {
  const { t } = useTranslation();
  return (offer: Offer) => ({
    reward: promotionRewardText(offer, t, formatMoney),
    condition: Number(offer.minOrderAmount)
      ? t('createOrder.promo.minOrder', { amount: formatMoney(Number(offer.minOrderAmount)) })
      : null,
  });
}

/**
 * Promokod — saqlashdan OLDIN tekshiriladi (egasi, 2026-12-25: «buyurtma
 * yaratishni bosgandan keyingina tekshiradi, bu xato»). Mijoz almashsa qo'shilgan
 * kod yangi mijozga qayta so'raladi: kod faqat yangi mijozga yoki bir martalik
 * bo'lishi mumkin. Server saqlashda baribir yana tekshiradi.
 */
export function PromoCodeField({
  value,
  customerId,
  withDiscount,
  onChange,
}: {
  value: string;
  /** Yangi mijozda bo'sh. */
  customerId: string;
  /** Qo'lda chegirma ham yoqilgan — ikkalasi qo'shilmaydi. */
  withDiscount: boolean;
  onChange: (code: string) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const text = useOfferText();
  const { data } = useOrderPromoCheck(value, customerId);
  const offer = data?.ok ? text(data.offer) : null;
  const rejected = data && !data.ok ? t(`promotions.rejection.${data.reason}`) : null;

  return (
    <>
      <SettingRow
        title={
          !value
            ? t('orderDetail.promo.codeLabel')
            : offer
              ? t('createOrder.promo.added', { code: value, reward: offer.reward })
              : t('createOrder.promo.code', { code: value })
        }
        hint={
          rejected ? (
            <span className="font-medium text-destructive">{rejected}</span>
          ) : value ? (
            [offer?.condition, withDiscount ? t('orderDetail.promo.noStackingHint') : null].filter(Boolean).join(' ')
          ) : (
            t('createOrder.promo.hint')
          )
        }
      >
        {value ? (
          <span className="-ml-3 flex gap-1 @lg:ml-0">
            <Button type="button" variant="ghost" size="sm" className="text-primary hover:text-primary" onClick={() => setOpen(true)}>
              {t('createOrder.promo.replace')}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => onChange('')}>
              {t('orderDetail.promo.remove')}
            </Button>
          </span>
        ) : (
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            {t('createOrder.promo.enter')}
          </Button>
        )}
      </SettingRow>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          {open ? (
            <PromoForm
              initial={value}
              customerId={customerId}
              onCancel={() => setOpen(false)}
              onAdd={(code) => {
                onChange(code);
                setOpen(false);
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PromoForm({
  initial,
  customerId,
  onCancel,
  onAdd,
}: {
  initial: string;
  customerId: string;
  onCancel: () => void;
  onAdd: (code: string) => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const text = useOfferText();
  const [code, setCode] = useState(initial);
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<OrderPromoCheck | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const error = failed ?? (result && !result.ok ? t(`promotions.rejection.${result.reason}`) : null);
  const offer = result?.ok ? text(result.offer) : null;

  const check = async () => {
    const asked = code.trim();
    if (!asked) return setFailed(t('orderDetail.promo.enterCode'));
    setChecking(true);
    setFailed(null);
    setResult(null);
    try {
      // Har bosishda serverdan: limit hozirgina tugagan bo'lishi mumkin.
      setResult(await queryClient.fetchQuery({ ...orderPromoCheck(asked, customerId), staleTime: 0 }));
    } catch {
      setFailed(t('createOrder.promo.checkFailed'));
    } finally {
      setChecking(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('orderDetail.promo.codeLabel')}</DialogTitle>
        <DialogDescription>{t('createOrder.promo.dialogHint')}</DialogDescription>
      </DialogHeader>
      <DialogBody className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="order-promo-code">{t('createOrder.promo.said')}</Label>
          <div className="flex gap-2">
            <Input
              id="order-promo-code"
              autoFocus
              value={code}
              maxLength={32}
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={error ? 'order-promo-error' : undefined}
              disabled={checking}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setResult(null);
                setFailed(null);
              }}
              onKeyDown={(e) => {
                // Oyna ortidagi buyurtma formasi yuborilib ketmasin.
                if (e.key !== 'Enter') return;
                e.preventDefault();
                if (result?.ok) onAdd(code.trim());
                else void check();
              }}
            />
            <Button type="button" variant="outline" disabled={checking || !code.trim()} onClick={() => void check()}>
              {t(checking ? 'createOrder.promo.checking' : 'createOrder.promo.check')}
            </Button>
          </div>
          {error ? (
            <p id="order-promo-error" role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        {offer && result?.ok ? (
          <div role="status" className="flex gap-3 rounded-lg border border-primary/50 bg-primary/5 p-3.5 dark:bg-primary/10">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground" aria-hidden>
              <Check className="size-3 stroke-[3]" />
            </span>
            <div className="min-w-0 space-y-0.5 text-sm">
              <p className="text-[15px] font-semibold leading-tight">{offer.reward}</p>
              <p>{result.offer.name ?? t('orderDetail.promo.giftCodeName')}</p>
              {offer.condition ? <p className="text-muted-foreground">{offer.condition}</p> : null}
            </div>
          </div>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <div className="flex w-full gap-2">
          <Button type="button" variant="outline" className="flex-1" onClick={onCancel}>
            {t('common.actions.cancel')}
          </Button>
          <Button type="button" className="flex-1" disabled={!result?.ok} onClick={() => onAdd(code.trim())}>
            {t('createOrder.promo.add')}
          </Button>
        </div>
      </DialogFooter>
    </>
  );
}
