import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { formatMoney } from '@/lib/utils';
import { useOrderClickCheckout } from '@/modules/company-click';
import type { TenderLineData } from '@/modules/orders';
import type { AdvanceCollectFormData } from '@/components/orders/AdvanceCollectFields';

export type AdvanceLink = {
  paymentUrl: string;
  amount: string;
  paymentId: string;
};

type Outcome =
  /** Ishlandi (xato ko'rsatildi yoki havola yaratildi) — oyna ochiq qoladi. */
  | { kind: 'stay' }
  /** Havola tayyor, «Tayyor» bosildi — oynani yopish. */
  | { kind: 'close' }
  /** Naqd — shu qatorlar bilan odatdagi avans yozuvi. */
  | { kind: 'cash'; lines: TenderLineData[] };

/**
 * Onlayn Click yoqilgan avans oynasining BITTA asosiy tugmasi.
 * Ilgari Click havolasi panel ichidagi alohida tugma bilan yaratilar,
 * pastdagi «Tayyor» esa faqat naqdni yozardi — oynada ikkita yashil tugma
 * turardi va qaysi biri nima qilishi noaniq edi. Endi pastdagi tugma
 * tanlangan usulga qarab ishlaydi: «Naqdni saqlash» yoki «Havola yaratish»,
 * havola yaratilgach — «Tayyor». Web haydovchi kartasi va sex stoli ulashadi.
 */
export function useOnlineAdvance(orderId: string, remaining: number) {
  const { t } = useTranslation();
  const checkout = useOrderClickCheckout();
  const [link, setLink] = useState<AdvanceLink | null>(null);
  const unbounded = !(remaining > 0.01);

  /** `setAmountError` — xato summa maydonining TAGIDA chiqadi (toast emas). */
  const submit = async (
    data: AdvanceCollectFormData,
    setAmountError: (message: string) => void,
  ): Promise<Outcome> => {
    if (link) return { kind: 'close' };

    const amount = Number(data.advanceAmount ?? '');
    if (!(amount > 0)) {
      setAmountError(t('tasks.driver.advanceAmountRequired'));
      return { kind: 'stay' };
    }
    if (!unbounded && amount > remaining + 0.01) {
      setAmountError(
        t('payment.clickOnline.amountTooHigh', {
          remaining: formatMoney(String(remaining)),
        }),
      );
      return { kind: 'stay' };
    }

    if (data.channel === 'click') {
      const res = await checkout.mutateAsync({
        orderId,
        amount,
        asAdvance: true,
      });
      setLink({
        paymentUrl: res.paymentUrl,
        amount: String(res.amount),
        paymentId: res.paymentId,
      });
      appToast.success('payment.clickOnline.created');
      return { kind: 'stay' };
    }

    return {
      kind: 'cash',
      lines: [
        { paymentMethod: 'cash', amount: String(amount), receiptUrl: null },
      ],
    };
  };

  return {
    link,
    setLink,
    reset: () => setLink(null),
    submit,
    isPending: checkout.isPending,
  };
}
