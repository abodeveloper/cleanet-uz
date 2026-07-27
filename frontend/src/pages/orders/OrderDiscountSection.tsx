import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import type { CreateOrderFormData } from '@/modules/orders';
import type { UpdateOrderAdminFormData } from '@/modules/orders/schemas/admin-order.schema';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import {
  NestedFieldAddButton,
  NestedFieldItem,
  NestedFieldItems,
  NestedFieldList,
} from '@/components/common/NestedFieldList';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/utils';

function ServicePriceOverrideRow({
  index,
  services,
  onRemove,
  canRemove,
}: {
  index: number;
  services: OrderFormService[];
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { control, setValue } = useFormContext<
    CreateOrderFormData | UpdateOrderAdminFormData
  >();
  const serviceId = useWatch({
    control,
    name: `servicePriceOverrides.${index}.serviceId`,
  });
  const catalog = services.find((s) => s.id === serviceId);

  return (
    <NestedFieldItem
      index={index}
      onRemove={onRemove}
      canRemove={canRemove}
      removeLabel={t('createOrder.item.remove')}
    >
      <div className="min-w-0 space-y-3">
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t('common.fields.service')}
          </Label>
          <SearchableSelect
            value={serviceId || ''}
            onValueChange={(value) =>
              setValue(`servicePriceOverrides.${index}.serviceId`, value)
            }
            options={services.map((s) => ({
              value: s.id,
              label: `${s.name} (${serviceUnits[s.unitType]})`,
              keywords: s.name,
            }))}
            placeholder={t('common.options.unselected')}
            searchPlaceholder={t('common.search.placeholder')}
            emptyMessage={t('common.search.noResults')}
            className="min-w-0"
          />
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label className="text-xs font-medium text-foreground">
            {t('createOrder.discount.customPrice')}
          </Label>
          <Controller
            control={control}
            name={`servicePriceOverrides.${index}.unitPrice`}
            render={({ field }) => (
              <MoneyInput
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
              />
            )}
          />
        </div>
        {catalog && (
          <p className="rounded-md bg-muted/45 px-2.5 py-1.5 text-xs text-muted-foreground">
            {t('createOrder.discount.catalogPrice', {
              price: formatMoney(catalog.pricePerUnit),
            })}
          </p>
        )}
      </div>
    </NestedFieldItem>
  );
}

interface OrderDiscountSectionProps {
  services: OrderFormService[];
}

export function OrderDiscountSection({ services }: OrderDiscountSectionProps) {
  const { t } = useTranslation();
  const { control, register } = useFormContext<
    CreateOrderFormData | UpdateOrderAdminFormData
  >();
  const discountEnabled = useWatch({ control, name: 'discountEnabled' });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'servicePriceOverrides',
  });

  return (
    <NestedFieldList className="bg-card shadow-[var(--shadow-card)]">
      <label className="flex cursor-pointer items-center gap-3">
        <input
          type="checkbox"
          className="size-4 rounded accent-teal-600"
          {...register('discountEnabled')}
        />
        <span className="font-medium">{t('createOrder.discount.enable')}</span>
      </label>

      {discountEnabled && (
        <div className="space-y-4 border-t border-border/70 pt-4">
          <p className="text-sm text-muted-foreground">
            {t('createOrder.discount.combinedHint')}
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t('createOrder.discount.percentLabel')}</Label>
              <Controller
                control={control}
                name="discountPercent"
                render={({ field }) => (
                  <MoneyInput
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </div>

            <div className="space-y-2">
              <Label>{t('createOrder.discount.amountLabel')}</Label>
              <Controller
                control={control}
                name="discountAmount"
                render={({ field }) => (
                  <MoneyInput
                    value={field.value ?? ''}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border/80 bg-muted/40 p-3.5 dark:bg-muted/25">
            <div>
              <Label>{t('createOrder.discount.modeService')}</Label>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('createOrder.discount.serviceHint')}
              </p>
            </div>
            <NestedFieldItems>
              {fields.map((field, index) => (
                <ServicePriceOverrideRow
                  key={field.id}
                  index={index}
                  services={services}
                  onRemove={() => remove(index)}
                  canRemove={fields.length > 1}
                />
              ))}
            </NestedFieldItems>
            <NestedFieldAddButton onClick={() => append({ serviceId: '', unitPrice: '' })}>
              {t('createOrder.discount.addServicePrice')}
            </NestedFieldAddButton>
          </div>
        </div>
      )}
    </NestedFieldList>
  );
}
