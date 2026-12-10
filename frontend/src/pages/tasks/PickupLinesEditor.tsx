import { useMemo } from 'react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { Badge } from '@/components/ui/badge';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import {
  NestedFieldAddButton,
  NestedFieldItem,
  NestedFieldItems,
  NestedFieldList,
  NestedFieldListHeader,
  NestedFieldSubsection,
  NestedFieldSummary,
} from '@/components/common/NestedFieldList';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { createPickupLine, type PickupLine } from './pickup-lines';
import { ServiceTilePicker } from './ServiceTilePicker';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/utils';
import {
  defaultUnitPriceInput,
  isUnitPriceAboveAgreed,
  resolveAgreedUnitPrice,
  resolveCatalogUnitPrice,
  type ServicePriceOverride,
} from '@/lib/order-pricing';

function getService(services: OrderFormService[], serviceId: string) {
  return services.find((s) => s.id === serviceId);
}

function countTotalItems(lines: PickupLine[]) {
  return lines
    .filter((l) => l.serviceId)
    .reduce((sum, l) => sum + (Math.max(1, Number(l.quantity)) || 1), 0);
}

interface PickupLinesEditorProps {
  lines: PickupLine[];
  services: OrderFormService[];
  onChange: (lines: PickupLine[]) => void;
  disabled?: boolean;
  hideHeader?: boolean;
  /** Joyida yuvish — «olib kelish / sex» matnlari o‘rniga tashrif matnlari. */
  variant?: 'pickup' | 'on_site';
  /** Buyurtmadagi kelishilgan xizmat narxlari (katalogdan farq qilishi mumkin). */
  servicePriceOverrides?: ServicePriceOverride[] | null;
  /**
   * `tiles` — haydovchi: buyum plitkasi → o'lcham → turi (`ServiceTilePicker`).
   * `select` — qidiruvli ro'yxat (sex, operator: stol ortida).
   */
  servicePicker?: 'select' | 'tiles';
}

export function PickupLinesEditor({
  lines,
  services,
  onChange,
  disabled,
  hideHeader,
  variant = 'pickup',
  servicePriceOverrides,
  servicePicker = 'select',
}: PickupLinesEditorProps) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const copyKey = variant === 'on_site' ? 'tasks.onSite.lines' : 'tasks.pickup';

  const totalItems = useMemo(() => countTotalItems(lines), [lines]);
  const validLineCount = lines.filter((l) => l.serviceId).length;

  const updateLine = (id: string, patch: Partial<PickupLine>) => {
    onChange(lines.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const removeLine = (id: string) => {
    if (lines.length <= 1) return;
    onChange(lines.filter((line) => line.id !== id));
  };

  const selectService = (line: PickupLine, value: string) => {
    const next = getService(services, value);
    updateLine(line.id, {
      serviceId: value,
      width: '',
      length: '',
      unitPrice:
        variant === 'on_site'
          ? defaultUnitPriceInput(value, next?.pricePerUnit, servicePriceOverrides)
          : line.unitPrice,
    });
  };

  const addLine = () => {
    onChange([...lines, createPickupLine()]);
  };

  const items = (
    <>
      <NestedFieldItems>
        {lines.map((line, index) => {
          const service = getService(services, line.serviceId);
          const isSqMeter = service?.unitType === 'sq_meter';
          // Vazn sexda tortiladi (`area`): bu yerda faqat qop/dona soni.
          const isKg = service?.unitType === 'kg';
          const quantityField = (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label className="block text-xs font-medium text-foreground">
                {t('createOrder.fields.quantity')}
              </Label>
              <MoneyInput
                value={line.quantity}
                onChange={(v) => updateLine(line.id, { quantity: v })}
                disabled={disabled}
                className="w-full"
              />
              {isKg && variant === 'pickup' ? (
                <p className="text-xs text-muted-foreground">
                  {t('tasks.pickup.kgWeighedLater')}
                </p>
              ) : null}
            </div>
          );
          const catalogPrice = service
            ? resolveCatalogUnitPrice({
                pricePerUnit: service.pricePerUnit,
                unitType: service.unitType,
              })
            : null;
          const agreedPrice = resolveAgreedUnitPrice(
            line.serviceId,
            servicePriceOverrides,
          );
          const aboveAgreed =
            variant === 'on_site' &&
            isUnitPriceAboveAgreed(
              line.unitPrice,
              line.serviceId,
              servicePriceOverrides,
            );

          return (
            <NestedFieldItem
              key={line.id}
              index={index}
              onRemove={() => removeLine(line.id)}
              canRemove={!disabled && lines.length > 1}
              removeLabel={t('createOrder.item.remove')}
            >
              <div className="flex min-w-0 flex-col gap-3">
                {/* Xizmat + Miqdor — bir qator, yarim-yarim (kichik ekranda ustma-ust) */}
                {/* Desktop: yarim-yarim. Tor ekran (mobil brauzer): ustma-ust. */}
                {servicePicker === 'tiles' ? (
                  <>
                    <ServiceTilePicker
                      services={services}
                      value={line.serviceId}
                      onChange={(value) => selectService(line, value)}
                      priceLabel={
                        catalogPrice != null && service
                          ? `${formatMoney(catalogPrice)} / ${serviceUnits[service.unitType]}`
                          : null
                      }
                      disabled={disabled}
                    />
                    {/* Miqdor — xizmat tanlangach: mockupdagidek, tanlov paytida yo'q. */}
                    {line.serviceId ? quantityField : null}
                  </>
                ) : (
                  <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <Label className="block text-xs font-medium text-foreground">
                        {t('common.fields.service')}
                      </Label>
                      <SearchableSelect
                        value={line.serviceId}
                        onValueChange={(value) => selectService(line, value)}
                        options={services.map((s) => ({
                          value: s.id,
                          label: `${s.name} (${serviceUnits[s.unitType]})`,
                          keywords: s.name,
                        }))}
                        placeholder={t('common.options.unselected')}
                        searchPlaceholder={t('common.search.placeholder')}
                        emptyMessage={t('common.search.noResults')}
                        disabled={disabled}
                        className="min-w-0 w-full"
                      />
                    </div>
                    {quantityField}
                  </div>
                )}

                {variant === 'on_site' && (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <Label className="block text-xs font-medium text-foreground">
                      {t('createOrder.item.unitPrice')}
                    </Label>
                    <MoneyInput
                      value={line.unitPrice}
                      onChange={(v) => updateLine(line.id, { unitPrice: v })}
                      disabled={disabled}
                      className={cn(
                        'w-full',
                        aboveAgreed && 'border-destructive',
                      )}
                      aria-invalid={aboveAgreed || undefined}
                    />
                    {aboveAgreed && agreedPrice != null ? (
                      <p className="mt-1.5 text-xs text-destructive">
                        {t('tasks.queue.unitPriceAboveAgreed', {
                          price: formatMoney(agreedPrice),
                        })}
                      </p>
                    ) : catalogPrice != null ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {agreedPrice != null ? (
                          <Badge variant="outline" className="text-[10px]">
                            {t('orderDetail.pricing.agreedPrice')}
                          </Badge>
                        ) : null}
                        <p className="text-xs text-muted-foreground">
                          {t('orderDetail.pricing.catalogPrice', {
                            price: formatMoney(catalogPrice),
                          })}
                        </p>
                      </div>
                    ) : null}
                  </div>
                )}

                {isSqMeter && (
                  <NestedFieldSubsection hint={t(`${copyKey}.optionalMeasure`)}>
                    <div className="grid min-w-0 grid-cols-2 gap-3">
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <Label className="block text-xs font-medium text-foreground">
                          {t('createOrder.fields.width')}
                        </Label>
                        <MoneyInput
                          placeholder="—"
                          value={line.width}
                          onChange={(v) => updateLine(line.id, { width: v })}
                          disabled={disabled}
                          className="w-full"
                        />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1.5">
                        <Label className="block text-xs font-medium text-foreground">
                          {t('createOrder.fields.length')}
                        </Label>
                        <MoneyInput
                          placeholder="—"
                          value={line.length}
                          onChange={(v) => updateLine(line.id, { length: v })}
                          disabled={disabled}
                          className="w-full"
                        />
                      </div>
                    </div>
                  </NestedFieldSubsection>
                )}
              </div>
            </NestedFieldItem>
          );
        })}
      </NestedFieldItems>

      <NestedFieldAddButton onClick={addLine} disabled={disabled}>
        {t('tasks.pickup.addService')}
      </NestedFieldAddButton>

      {validLineCount > 0 && (
        <NestedFieldSummary>
          {t(`${copyKey}.totalItems`, { count: totalItems })}
        </NestedFieldSummary>
      )}
    </>
  );

  if (hideHeader) {
    return <div className="min-w-0 space-y-3">{items}</div>;
  }

  return (
    <NestedFieldList>
      <NestedFieldListHeader
        title={t(`${copyKey}.recordTitle`)}
        description={t(`${copyKey}.recordHint`)}
      />
      {items}
    </NestedFieldList>
  );
}
