import type { ReactNode } from 'react';
import { Banknote, Smartphone } from 'lucide-react';
import { useFormContext, useFormState } from 'react-hook-form';
import { TenderLinesInput } from '@/components/orders/TenderLinesInput';
import { OrderClickPayPanel } from '@/components/orders/OrderClickPayPanel';
import { defaultAdvanceTenderLines } from '@/components/orders/PaymentCollectFields';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import type { TenderLineData } from '@/modules/orders';
import { useTranslation } from '@/i18n';
import { useCompanyBranding } from '@/modules/companies';
import { formatMoney } from '@/lib/utils';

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
   * Onlayn havola allaqachon ochiq — faqat naqd forma (QR yaratish takrorlanmasin).
   */
  cashOnly?: boolean;
  /** Mijoz raqami — Click havolasini SMS bilan to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

function AdvanceSectionCard({
  icon,
  title,
  hint,
  children,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-xl border border-border/70 bg-card p-3.5">
      <header className="flex items-center gap-2.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight">{title}</p>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

/**
 * Avans qabul qilish.
 * Onlayn: neytral «Onlayn to‘lov» kartasi + ixtiyoriy naqd.
 * `cashOnly` — havola ochiq bo‘lganda faqat naqd.
 */
export function AdvanceCollectFields({
  orderId,
  remaining,
  disabled,
  cashHandoverHint,
  sessionKey,
  cashOnly = false,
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
  const clickAvailable = unbounded
    ? Number.POSITIVE_INFINITY
    : Math.max(0, remaining - cashSum);

  useOnValueChange(sessionKey ?? true, () => {
    setValue('lines', defaultAdvanceTenderLines(remaining, onlineClick), {
      shouldValidate: true,
    });
  });

  if (onlineClick && cashOnly) {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {t('tasks.driver.addCashAdvanceDesc')}
        </p>
        <AdvanceSectionCard
          icon={<Banknote className="size-4" />}
          title={t('tasks.driver.advanceCashOnlyTitle')}
          hint={t('tasks.driver.advanceChannelCashHint')}
        >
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
          {cashSum > 0.01 && cashHandoverHint ? (
            <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
          ) : null}
        </AdvanceSectionCard>
      </div>
    );
  }

  if (onlineClick) {
    return (
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-muted-foreground">
          {unbounded
            ? t('tasks.driver.advanceUnknownTotalHint')
            : t('tasks.driver.advanceMixedHint', {
                remaining: formatMoney(String(remaining)),
              })}
        </p>

        <AdvanceSectionCard
          icon={<Smartphone className="size-4" />}
          title={t('tasks.driver.advanceChannelOnline')}
          hint={t('tasks.driver.advanceChannelOnlineHint')}
        >
          <OrderClickPayPanel
            orderId={orderId}
            remaining={unbounded ? 0 : clickAvailable}
            unbounded={unbounded}
            asAdvance
            disabled={disabled}
            simple
            embedded
            customerPhone={customerPhone}
          />
        </AdvanceSectionCard>

        <AdvanceSectionCard
          icon={<Banknote className="size-4" />}
          title={t('tasks.driver.advanceCashOptional')}
          hint={t('tasks.driver.advanceChannelCashHint')}
        >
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
          {cashSum > 0.01 && cashHandoverHint ? (
            <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
          ) : null}
        </AdvanceSectionCard>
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
