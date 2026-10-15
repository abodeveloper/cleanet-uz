import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useOrderClickCheckout } from '@/modules/company-click';
import { PendingClickPaySheet } from '~/features/tasks/PendingClickPayRow';
import { Button, NumberField, Text } from '~/components/ui';
import {
  ClickBrandBadge,
  PaymeBrandBadge,
} from '~/components/subscription/PaymentBrandBadges';
import { useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { appToast } from '~/components/ui';
import { cn } from '~/lib/utils';

type OnlinePayMethod = 'click' | 'payme';

type Props = {
  orderId: string;
  remaining: number;
  unbounded?: boolean;
  disabled?: boolean;
  onLinkCreated?: () => void;
  /** Ota kartada sarlavha bo‘lsa — «Onlayn to‘lov usuli» takrorlanmaydi. */
  embedded?: boolean;
  /** Avans (true) yoki yakuniy to‘lov (false). */
  asAdvance?: boolean;
  /** Modal/varaq yopilib ochilganda QR qayta chiqsin. */
  existingPaymentUrl?: string | null;
  existingAmount?: string | number | null;
  existingPaymentId?: string | null;
  /** Ochiq havola — pastki naqd/qarzni qulflash uchun. */
  onPendingChange?: (pending: boolean) => void;
  /** Mijoz raqami — SMS havola to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

/**
 * Onlayn to‘lov — Click/Payme tanlovi + summa + havola.
 * Avans va yetkazish/yopish bir xil panel.
 */
export function AdvanceClickPayPanel({
  orderId,
  remaining,
  unbounded = false,
  disabled,
  onLinkCreated,
  embedded = false,
  asAdvance = true,
  existingPaymentUrl,
  existingAmount,
  existingPaymentId,
  onPendingChange,
  customerPhone,
}: Props) {
  const { t } = useTranslation();
  const checkout = useOrderClickCheckout();
  const [method, setMethod] = useState<OnlinePayMethod>('click');
  const [amount, setAmount] = useState('');
  const [paymentUrl, setPaymentUrl] = useState<string | null>(
    existingPaymentUrl ?? null,
  );
  const [linkAmount, setLinkAmount] = useState<string | number | null>(
    existingAmount ?? null,
  );
  const [paymentId, setPaymentId] = useState<string | null>(
    existingPaymentId ?? null,
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const sawServerPending = useRef(Boolean(existingPaymentUrl));

  useEffect(() => {
    if (unbounded) return;
    // Avans summasi OLDINDAN TO'LDIRILMAYDI (web bilan bir xil): avans
    // qisman to'lov va faqat ba'zi mijozdan olinadi.
    if (remaining > 0.01 && !asAdvance) {
      setAmount(String(Math.round(remaining)));
    } else {
      setAmount('');
    }
  }, [remaining, orderId, unbounded, asAdvance]);

  useEffect(() => {
    if (existingPaymentUrl) {
      sawServerPending.current = true;
      setPaymentUrl(existingPaymentUrl);
      setLinkAmount(existingAmount ?? null);
      setPaymentId(existingPaymentId ?? null);
      return;
    }
    if (sawServerPending.current) {
      sawServerPending.current = false;
      setPaymentUrl(null);
      setLinkAmount(null);
      setPaymentId(null);
    }
  }, [existingPaymentUrl, existingAmount, existingPaymentId]);

  useEffect(() => {
    onPendingChange?.(Boolean(paymentUrl));
  }, [paymentUrl, onPendingChange]);

  /** Qoldiqdan oshgan summa — maydon ostida darhol, tugma o'chadi (web bilan bir xil). */
  const amountNum = toNumberValue(amount) ?? 0;
  const overLimit = !unbounded && amount !== '' && amountNum > remaining + 0.01;
  const amountError = overLimit
    ? t('payment.clickOnline.amountTooHigh', {
        remaining: formatMoney(String(remaining)),
      })
    : undefined;

  const create = async () => {
    if (method !== 'click') {
      appToast.error(t('payment.clickOnline.paymeSoon'));
      return;
    }
    const n = toNumberValue(amount) ?? 0;
    if (!(n > 0)) {
      appToast.error(t('payment.clickOnline.amountRequired'));
      return;
    }
    if (!unbounded && n > remaining + 0.01) {
      appToast.error(
        t('payment.clickOnline.amountTooHigh', {
          remaining: formatMoney(String(remaining)),
        }),
      );
      return;
    }
    try {
      const res = await checkout.mutateAsync({
        orderId,
        amount: n,
        asAdvance: Boolean(asAdvance),
      });
      setPaymentUrl(res.paymentUrl);
      setLinkAmount(res.amount);
      setPaymentId(res.paymentId);
      setSheetOpen(true);
      onLinkCreated?.();
      appToast.success('payment.clickOnline.created');
    } catch (err) {
      appToast.fromError(err);
    }
  };

  if (paymentUrl && paymentId) {
    return (
      <>
        <View className="gap-2 rounded-xl border border-amber-200/80 bg-amber-50 p-3 dark:border-amber-800/40 dark:bg-amber-950/30">
          <Text className="text-sm font-medium">
            {t('payment.clickOnline.waitingConfirm')}
          </Text>
          {linkAmount != null && Number(linkAmount) > 0 ? (
            <Text className="text-base font-semibold tabular-nums">
              {formatMoney(linkAmount)}
            </Text>
          ) : null}
          <Text variant="caption" className="text-muted-foreground">
            {t('payment.clickOnline.afterCreate')}
          </Text>
          <Button
            label={t('payment.clickOnline.tapToShowQr')}
            variant="outline"
            size="sm"
            fullWidth
            onPress={() => setSheetOpen(true)}
          />
        </View>
        <PendingClickPaySheet
          orderId={orderId}
          paymentId={paymentId}
          paymentUrl={paymentUrl}
          amount={linkAmount}
          asAdvance={asAdvance}
          customerPhone={customerPhone}
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          onCancelled={() => {
            setPaymentUrl(null);
            setLinkAmount(null);
            setPaymentId(null);
          }}
        />
      </>
    );
  }

  const methods = [
    {
      id: 'click' as const,
      available: true,
      badge: <ClickBrandBadge />,
      label: t('payment.click'),
    },
    {
      id: 'payme' as const,
      available: false,
      badge: <PaymeBrandBadge />,
      label: t('payment.payme'),
    },
  ];

  return (
    <View className="gap-3">
      {!embedded && !asAdvance ? (
        <Text className="text-sm font-medium">
          {t('payment.clickOnline.chooseProvider')}
        </Text>
      ) : null}
      {/* Payme hali ulanmagan — avansda faqat Click (web bilan bir xil). */}
      {asAdvance ? null : (
        <View className="gap-2">
          {methods.map((item) => {
            const selected = method === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{
                  selected,
                  disabled: !item.available,
                }}
                disabled={!item.available || disabled}
                onPress={() => {
                  if (item.available) setMethod(item.id);
                }}
                className={cn(
                  'min-h-16 flex-row items-center gap-3 rounded-2xl border-2 px-3 py-3',
                  !item.available && 'opacity-70',
                  item.available && selected
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-card',
                )}
              >
                {item.badge}
                <View className="min-w-0 flex-1">
                  {!item.available ? (
                    <Text variant="caption" className="text-muted-foreground">
                      {t('payment.clickOnline.paymeSoon')}
                    </Text>
                  ) : null}
                </View>
                {item.available && selected ? (
                  <View className="size-6 items-center justify-center rounded-full bg-primary">
                    <Check size={14} color="#fff" strokeWidth={2.5} />
                  </View>
                ) : (
                  <View className="size-6 rounded-full border-2 border-muted-foreground/30" />
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      <NumberField
        label={t('common.fields.paymentAmount')}
        value={amount}
        onChangeValue={setAmount}
        editable={!disabled && !checkout.isPending}
        error={amountError}
      />
      <Button
        label={t('payment.clickOnline.createLink')}
        variant="outline"
        size="sm"
        fullWidth
        loading={checkout.isPending}
        disabled={
          disabled ||
          checkout.isPending ||
          method !== 'click' ||
          overLimit ||
          (!unbounded && !(remaining > 0.01))
        }
        onPress={() => void create()}
      />
    </View>
  );
}
