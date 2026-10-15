import { useState } from 'react';
import { Banknote, Smartphone } from 'lucide-react';
import { useFormContext, useFormState } from 'react-hook-form';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { OrderClickPayPanel } from '@/components/orders/OrderClickPayPanel';
import { OutcomeOptionGrid } from '@/components/follow-ups/OutcomeOptionGrid';
import { defaultAdvanceTenderLines } from '@/components/orders/PaymentCollectFields';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import type { TenderLineData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { useCompanyBranding } from '@/modules/companies';
import { formatMoney } from '@/lib/utils';
import type { AdvanceDialogMode } from '@/modules/payments';

type AdvanceChannel = 'cash' | 'click';

export type AdvanceCollectFormData = {
  lines: TenderLineData[];
};

type Props = {
  orderId: string;
  remaining: number;
  disabled?: boolean;
  cashHandoverHint?: string;
  sessionKey?: string | number | boolean;
  /**
   * `full` — «Naqd | Click» tanlovi; `cashOnly` — havola ochiq, faqat naqd;
   * `clickOnly` — naqd olingan, qolgani Click bilan (`resolveAdvanceActions`).
   */
  mode?: AdvanceDialogMode;
  /** Mijoz raqami — Click havolasini SMS bilan to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

/**
 * Avans qabul qilish — avans faqat ba'zi mijozlardan olinadi, shuning
 * uchun summa OLDINDAN TO'LDIRILMAYDI: haydovchi o'zi yozadi.
 * Onlayn Click bo'lsa — avval usul (Naqd | Click), keyin o'sha usulning
 * bitta bo'limi. Aralash avans — ketma-ket to'lovlar (`mode`).
 */
export function AdvanceCollectFields({
  orderId,
  remaining,
  disabled,
  cashHandoverHint,
  sessionKey,
  mode = 'full',
  customerPhone,
}: Props) {
  const { t } = useTranslation();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const { control, setValue, watch } = useFormContext<AdvanceCollectFormData>();
  const { submitCount } = useFormState({ control });

  const unbounded = !(remaining > 0.01);
  const lines = watch('lines') ?? [];
  const cashSum = lines
    .filter((l) => l.paymentMethod === 'cash')
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);

  const [channel, setChannel] = useState<AdvanceChannel>('cash');
  /** Havola yaratildi — bu kirishda bitta to'lov: tanlov yopiladi, havola
   *  ko'rinib turadi (naqd keyin «Naqd qo'shish» bilan). */
  const [linkOpen, setLinkOpen] = useState(false);
  useOnValueChange(sessionKey ?? true, () => {
    setChannel('cash');
    setLinkOpen(false);
    setValue('lines', defaultAdvanceTenderLines(remaining, onlineClick), {
      shouldValidate: true,
    });
  });
  /** Click tanlansa naqd summasi tozalanadi — «Tayyor» naqdni yozib yubormasin. */
  const chooseChannel = (next: AdvanceChannel) => {
    setChannel(next);
    if (next === 'click') setValue('lines', [], { shouldValidate: true });
  };

  const clickSection = (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        {t('tasks.driver.advanceChannelClickHint')}
      </p>
      <OrderClickPayPanel
        orderId={orderId}
        remaining={unbounded ? 0 : remaining}
        unbounded={unbounded}
        asAdvance
        disabled={disabled}
        simple
        customerPhone={customerPhone}
        onPendingChange={setLinkOpen}
      />
    </div>
  );

  if (onlineClick && mode === 'clickOnly') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {unbounded
            ? t('tasks.driver.advanceUnknownTotalHint')
            : t('tasks.driver.advanceRestViaClick', {
                remaining: formatMoney(String(remaining)),
              })}
        </p>
        {clickSection}
      </div>
    );
  }

  if (onlineClick && mode === 'cashOnly') {
    // Oyna izohi allaqachon «havola ochiq, naqd yoziladi» deydi — bitta
    // usulga sarlavhali karta kerak emas (qolgan rejimlar bilan bir shakl).
    return (
      <div className="space-y-2">
        <TenderLinesInput
          value={lines}
          onChange={(next) => setValue('lines', next, { shouldValidate: true })}
          remaining={unbounded ? 0 : remaining}
          unbounded={unbounded}
          disabled={disabled}
          layout="optionalCash"
          showReceiptErrors={submitCount > 0}
        />
        <p className="text-xs text-muted-foreground">
          {cashHandoverHint ?? t('tasks.driver.advanceChannelCashHint')}
        </p>
      </div>
    );
  }

  if (onlineClick) {
    // BITTA savol: «Avans qanday olinadi?» → tanlangan usulning bitta
    // bo'limi. Ilgari ikkala usul yonma-yon turardi va har birining o'z
    // tugmasi bor edi («Havola yaratish» darhol, naqd esa pastdagi
    // «Tayyor» bilan) — haydovchi qaysi biri nima qilishini bilmasdi.
    return (
      <div className="space-y-4">
        {unbounded ? (
          <p className="text-sm text-muted-foreground">
            {t('tasks.driver.advanceUnknownTotalHint')}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t('tasks.driver.advanceOrderTotal', {
              remaining: formatMoney(String(remaining)),
            })}
          </p>
        )}

        {linkOpen ? null : (
          <div className="space-y-2">
            <p className="text-sm font-medium">
              {t('tasks.driver.advanceChannelLabel')}
            </p>
            <OutcomeOptionGrid<AdvanceChannel>
              value={channel}
              onChange={chooseChannel}
              options={[
                {
                  value: 'cash',
                  icon: Banknote,
                  tone: 'primary',
                  label: t('tasks.driver.advanceChannelCash'),
                },
                {
                  value: 'click',
                  icon: Smartphone,
                  tone: 'primary',
                  label: t('tasks.driver.advanceChannelClick'),
                },
              ]}
              columns={2}
            />
          </div>
        )}

        {channel === 'cash' ? (
          <div className="space-y-2">
            <TenderLinesInput
              value={lines}
              onChange={(next) =>
                setValue('lines', next, { shouldValidate: true })
              }
              remaining={unbounded ? 0 : remaining}
              unbounded={unbounded}
              disabled={disabled}
              layout="optionalCash"
              showReceiptErrors={submitCount > 0}
            />
            <p className="text-xs text-muted-foreground">
              {cashHandoverHint ?? t('tasks.driver.advanceChannelCashHint')}
            </p>
          </div>
        ) : (
          clickSection
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {unbounded ? (
        <p className="text-sm text-muted-foreground">
          {t('tasks.driver.advanceUnknownTotalHint')}
        </p>
      ) : null}
      <TenderLinesInput
        value={lines}
        onChange={(next) => setValue('lines', next, { shouldValidate: true })}
        remaining={unbounded ? 0 : remaining}
        unbounded={unbounded}
        disabled={disabled}
        methods={['cash', 'click']}
        allowPartial
        prefillLeftoverOnAdd={false}
        showReceiptErrors={submitCount > 0}
      />
      {cashSum > 0.01 && cashHandoverHint ? (
        <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
      ) : null}
    </div>
  );
}
