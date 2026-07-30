import { useMemo } from 'react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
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
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

export type PickupLine = {
  id: string;
  serviceId: string;
  quantity: string;
  width: string;
  length: string;
  unitPrice: string;
};

/** Lokal qator id — HTTP (LAN) kontekstida crypto.randomUUID yo'q bo'lishi mumkin. */
function createLineId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') {
    try {
      return c.randomUUID();
    } catch {
      // non-secure context (masalan http://192.168.x.x)
    }
  }
  if (typeof c?.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createPickupLine(): PickupLine {
  return {
    id: createLineId(),
    serviceId: '',
    quantity: '1',
    width: '',
    length: '',
    unitPrice: '',
  };
}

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
}

export function PickupLinesEditor({
  lines,
  services,
  onChange,
  disabled,
  hideHeader,
  variant = 'pickup',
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

  const addLine = () => {
    onChange([...lines, createPickupLine()]);
  };

  const items = (
    <>
      <NestedFieldItems>
        {lines.map((line, index) => {
          const service = getService(services, line.serviceId);
          const isSqMeter = service?.unitType === 'sq_meter';

          return (
            <NestedFieldItem
              key={line.id}
              index={index}
              onRemove={() => removeLine(line.id)}
              canRemove={!disabled && lines.length > 1}
              removeLabel={t('createOrder.item.remove')}
            >
              <div className="min-w-0 space-y-3">
                <div className="min-w-0 space-y-1.5">
                  <Label className="text-xs font-medium text-foreground">
                    {t('common.fields.service')}
                  </Label>
                  <SearchableSelect
                    value={line.serviceId}
                    onValueChange={(value) => {
                      const next = getService(services, value);
                      updateLine(line.id, {
                        serviceId: value,
                        width: '',
                        length: '',
                        unitPrice:
                          variant === 'on_site' && next?.pricePerUnit
                            ? String(Number(next.pricePerUnit) || '')
                            : line.unitPrice,
                      });
                    }}
                    options={services.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${serviceUnits[s.unitType]})`,
                      keywords: s.name,
                    }))}
                    placeholder={t('common.options.unselected')}
                    searchPlaceholder={t('common.search.placeholder')}
                    emptyMessage={t('common.search.noResults')}
                    disabled={disabled}
                    className="min-w-0"
                  />
                </div>

                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium text-foreground">
                      {t('createOrder.fields.quantity')}
                    </Label>
                    <MoneyInput
                      value={line.quantity}
                      onChange={(v) => updateLine(line.id, { quantity: v })}
                      disabled={disabled}
                    />
                  </div>
                  {variant === 'on_site' && (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium text-foreground">
                        {t('createOrder.item.unitPrice')}
                      </Label>
                      <MoneyInput
                        value={line.unitPrice}
                        onChange={(v) => updateLine(line.id, { unitPrice: v })}
                        disabled={disabled}
                      />
                    </div>
                  )}
                </div>

                {isSqMeter && (
                  <NestedFieldSubsection hint={t(`${copyKey}.optionalMeasure`)}>
                    <div className="grid min-w-0 grid-cols-2 gap-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-foreground">
                          {t('createOrder.fields.width')}
                        </Label>
                        <MoneyInput
                          placeholder="—"
                          value={line.width}
                          onChange={(v) => updateLine(line.id, { width: v })}
                          disabled={disabled}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-foreground">
                          {t('createOrder.fields.length')}
                        </Label>
                        <MoneyInput
                          placeholder="—"
                          value={line.length}
                          onChange={(v) => updateLine(line.id, { length: v })}
                          disabled={disabled}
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

export function buildPickupPayload(lines: PickupLine[]) {
  return lines
    .filter((l) => l.serviceId)
    .map((l) => ({
      serviceId: l.serviceId,
      quantity: Number(l.quantity) || 1,
      width: l.width ? Number(l.width) : undefined,
      length: l.length ? Number(l.length) : undefined,
      unitPrice:
        l.unitPrice !== '' && Number.isFinite(Number(l.unitPrice))
          ? Number(l.unitPrice)
          : undefined,
    }));
}
