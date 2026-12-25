import { useId, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { LogisticsModeSegment } from '@/components/orders/LogisticsModeSegment';
import { FormTextarea } from '@/components/forms';
import { Card } from '@/components/ui/card';
import { SearchableSelect, type SearchableSelectOption } from '@/components/ui/searchable-select';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { OperatorCallFormData } from '@/modules/follow-ups';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { OrderAgreedPriceSection, OrderPercentDiscountSection } from '@/pages/orders/OrderDiscountSection';
import { PromoCodeField } from './PromoCodeField';
import { SettingRow } from './SettingRow';

/**
 * Kam ishlatiladigan sozlamalar — yig'ilgan holda. Belgilangani sarlavha ostida
 * NOMI bilan aytiladi: yopiq bo'limda chegirma yoqilib qolgani ko'rinsin.
 * Yetkazuvchi haydovchi ataylab yo'q: bir necha kundan keyingi ish, u buyurtma
 * tayyor bo'lganda tanlanadi (2026-12-25).
 */
export function OrderExtraSettings({
  open,
  onOpenChange,
  isOnSite,
  drivers,
  services,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isOnSite: boolean;
  drivers: SearchableSelectOption[];
  services: OrderFormService[];
}) {
  const { t } = useTranslation();
  const bodyId = useId();
  const form = useFormContext<OperatorCallFormData>();
  const [isUrgent, pickupMode, driverId, deliveryMode, agreedPrice, discount, promoCode, notes, customerId] = useWatch({
    control: form.control,
    name: [
      'isUrgent',
      'pickupMode',
      'driverId',
      'deliveryMode',
      'servicePriceEnabled',
      'discountEnabled',
      'promoCode',
      'notes',
      'customerId',
    ],
  });
  const asksDriver = !isOnSite && pickupMode === 'driver';
  const chosen = [
    !isOnSite && isUrgent && t('createOrder.fields.isUrgent'),
    asksDriver && driverId && drivers.find((d) => d.value === driverId)?.label,
    !isOnSite && deliveryMode === 'customer' && t('createOrder.extra.customerTakes'),
    agreedPrice && t('createOrder.discount.modeService'),
    discount && t('createOrder.discount.orderDiscountLabel'),
    promoCode && t('createOrder.promo.code', { code: promoCode }),
    notes?.trim() && t('createOrder.extra.note'),
  ].filter(Boolean) as string[];

  const rows: ReactNode[] = [
    /*
      Shoshilinch — NAVBATDAGI o'rin. Joyida yuvishda navbat emas, TASHRIF
      JADVALI bor: «tezroq bo'lsin» degani tashrif vaqtini oldinga surish.
    */
    isOnSite ? null : (
      <div key="urgent" className="space-y-3">
        <SettingRow inline title={t('createOrder.fields.isUrgent')} hint={t('createOrder.fields.isUrgentHint')}>
          <Controller
            control={form.control}
            name="isUrgent"
            render={({ field }) => (
              <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={t('createOrder.fields.isUrgent')} />
            )}
          />
        </SettingRow>
        {isUrgent ? (
          <FormTextarea<OperatorCallFormData>
            name="urgentReason"
            label={t('createOrder.fields.urgentReason')}
            placeholder={t('createOrder.fields.urgentReasonPlaceholder')}
            hint={t('createOrder.fields.urgentReasonHint')}
          />
        ) : null}
      </div>
    ),
    asksDriver ? (
      <SettingRow key="driver" title={t('createOrder.extra.pickupDriver')} hint={t('createOrder.extra.pickupDriverHint')}>
        <Controller
          control={form.control}
          name="driverId"
          render={({ field }) => (
            <SearchableSelect
              value={field.value}
              onValueChange={field.onChange}
              options={drivers}
              placeholder={t('common.options.unselected')}
              searchPlaceholder={t('common.search.placeholder')}
              emptyMessage={t('common.search.noResults')}
              className="w-full @lg:w-60"
            />
          )}
        />
      </SettingRow>
    ) : null,
    isOnSite ? null : (
      <SettingRow key="delivery" title={t('createOrder.extra.whenReady')} hint={t('createOrder.extra.whenReadyHint')}>
        <LogisticsModeSegment
          value={deliveryMode === 'customer' ? 'customer' : 'driver'}
          onChange={(next) => form.setValue('deliveryMode', next, { shouldDirty: true })}
          driverLabel={t('createOrder.extra.weDeliver')}
          customerLabel={t('createOrder.extra.customerTakes')}
          aria-label={t('createOrder.extra.whenReady')}
        />
      </SettingRow>
    ),
    services.length ? <OrderAgreedPriceSection key="price" plain services={services} /> : null,
    services.length ? <OrderPercentDiscountSection key="discount" plain /> : null,
    <PromoCodeField
      key="promo"
      value={promoCode}
      customerId={customerId}
      withDiscount={discount}
      onChange={(code) => form.setValue('promoCode', code, { shouldDirty: true })}
    />,
    <FormTextarea<OperatorCallFormData>
      key="notes"
      name="notes"
      label={t('createOrder.extra.note')}
      hint={t('createOrder.extra.noteHint')}
      placeholder={t('createOrder.extra.notePlaceholder')}
    />,
  ].filter(Boolean);

  return (
    <Card>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className="flex w-full items-center gap-4 rounded-[inherit] p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/60 sm:p-6"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{t('createOrder.extra.title')}</span>
          <span className={cn('mt-1 block break-words text-sm', chosen.length ? 'font-medium' : 'text-muted-foreground')}>
            {chosen.length
              ? t('createOrder.extra.chosen', { list: chosen.join(', ') })
              : t(open ? 'createOrder.extra.hintOpen' : isOnSite ? 'createOrder.extra.hintOnSite' : 'createOrder.extra.hint')}
          </span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {/* Yopilganda ham DOM'da: kelishuv qatorlaridagi foiz kabi ichki holat yo'qolmasin. */}
      <div id={bodyId} hidden={!open} className="@container px-5 pb-5 sm:px-6 sm:pb-6">
        <div className="divide-y divide-border/70 border-t border-border/70 [&>*]:py-4 [&>*:last-child]:pb-0">{rows}</div>
      </div>
    </Card>
  );
}
