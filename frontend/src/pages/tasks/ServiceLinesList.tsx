import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon } from '@/modules/services/utils/service-addons';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import {
  NestedFieldAddButton,
  NestedFieldList,
  NestedFieldListHeader,
  NestedFieldSummary,
} from '@/components/common/NestedFieldList';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import type { PickupLine } from './pickup-lines';
import { ServiceName } from './ServiceName';
import { groupServiceTiles, tileOfService } from './service-tiles';
import { lineAddonGroups, lineEstimate } from './service-entry';
import { formatMeasureValue, formatMoney } from '@/lib/utils';
import { ServiceEntryDialog } from './ServiceEntryDialog';

/**
 * Haydovchi: mijozda qabul qilingan xizmatlar ro'yxati — har qator ixcham
 * (rasm, «Gilam» [Oddiy], «2 dona, 3 × 4 m», ishlari ✓ bilan). Qo'shish va
 * tahrir — `ServiceEntryDialog`. Rad etilgan: qator ichida plitkalar
 * (egasi, 2026-12-10: «modalda bo'lishi kerak»).
 */
export function ServiceLinesList({
  lines,
  services,
  agreement,
  servicePriceOverrides,
  onChange,
  disabled,
}: {
  lines: PickupLine[];
  services: OrderFormService[];
  agreement?: OrderServiceAddon[] | null;
  /** Kelishilgan narxlar — qatordagi taxminiy summa uchun. */
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  onChange: (lines: PickupLine[]) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const [editing, setEditing] = useState<PickupLine | null>(null);
  const [adding, setAdding] = useState(false);
  const tiles = groupServiceTiles(services);
  const filled = lines.filter((l) => l.serviceId);
  const total = filled.reduce((sum, l) => sum + Math.max(1, Number(l.quantity) || 1), 0);

  const describe = (line: PickupLine) => {
    const service = services.find((s) => s.id === line.serviceId);
    const size =
      service?.unitType === 'sq_meter' && Number(line.width) > 0 && Number(line.length) > 0
        ? `${formatMeasureValue(line.width)} × ${formatMeasureValue(line.length)} m`
        : service?.unitType === 'kg' && Number(line.weight) > 0
          ? `${formatMeasureValue(line.weight)} ${serviceUnits.kg}`
          : null;
    return [
      t('tasks.pickup.lineCount', { count: Math.max(1, Number(line.quantity) || 1) }),
      ...(size ? [size] : []),
    ].join(', ');
  };

  // «Yig'ib olish 1 tasiga, Solib berish» — qismiga aytilgani birinchi.
  const worksOf = (line: PickupLine, service: OrderFormService | undefined) => {
    const groups = lineAddonGroups(line, service, agreement);
    return [
      ...groups.partial.map((p) =>
        t('tasks.pickup.extraForSome', { count: p.count, names: p.names.join(', ') }),
      ),
      ...groups.all,
    ];
  };

  // Taxminiy summa — mijoz eshik oldida «qancha bo'ladi?» deydi.
  // Kg va o'lchamsiz m²: birlik narxi va summa qachon chiqishi.
  const estimate = (line: PickupLine, service: OrderFormService | undefined) => {
    const est = lineEstimate(line, service, agreement, servicePriceOverrides);
    if (!est) return null;
    if ('amount' in est) return { price: `≈ ${formatMoney(est.amount)}`, note: null };
    return {
      price:
        est.unitPrice == null
          ? null
          : `${formatMoney(est.unitPrice)} / ${serviceUnits[est.measure]}`,
      note: t(est.measure === 'kg' ? 'tasks.pickup.lineWeighed' : 'tasks.pickup.lineMeasured'),
    };
  };

  // Tahrir qilingan qator o'z o'rnida bir yoki bir nechta qatorga aylanadi.
  const save = (next: PickupLine[]) => {
    const at = editing ? filled.findIndex((l) => l.id === editing.id) : -1;
    onChange(at >= 0 ? [...filled.slice(0, at), ...next, ...filled.slice(at + 1)] : [...filled, ...next]);
  };

  return (
    <NestedFieldList>
      <NestedFieldListHeader title={t('tasks.pickup.recordTitle')} />
      {filled.length ? (
        <div className="flex flex-col gap-2">
          {filled.map((line) => {
            const service = services.find((s) => s.id === line.serviceId);
            const tile = service ? tileOfService(tiles, service.id) : undefined;
            const works = worksOf(line, service);
            const est = estimate(line, service);
            return (
              <div key={line.id} className="flex items-center gap-3 rounded-lg border bg-card p-3">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  disabled={disabled}
                  onClick={() => setEditing(line)}
                >
                  <ServiceArt flat name={tile?.name ?? service?.name ?? ''} kind={service?.itemKind} size={40} />
                  <span className="min-w-0 flex-1">
                    <ServiceName service={service} className="text-sm" />
                    <span className="mt-1 block text-xs text-muted-foreground">{describe(line)}</span>
                    {works.length ? (
                      <span className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-foreground">
                        {works.map((w) => (
                          <span key={w} className="inline-flex items-center gap-1">
                            <Check className="size-3.5 shrink-0 text-primary" aria-hidden />
                            {w}
                          </span>
                        ))}
                      </span>
                    ) : null}
                    {est?.price ? (
                      <span className="mt-1.5 block text-sm font-semibold tabular-nums">{est.price}</span>
                    ) : null}
                    {est?.note ? (
                      <span className="block text-xs text-muted-foreground">{est.note}</span>
                    ) : null}
                  </span>
                </button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-9 shrink-0 text-muted-foreground"
                  disabled={disabled}
                  aria-label={t('createOrder.item.remove')}
                  onClick={() => onChange(filled.filter((l) => l.id !== line.id))}
                >
                  <Trash2 />
                </Button>
              </div>
            );
          })}
        </div>
      ) : null}
      <NestedFieldAddButton onClick={() => setAdding(true)} disabled={disabled}>
        {t('tasks.pickup.addService')}
      </NestedFieldAddButton>
      {total > 0 ? (
        <NestedFieldSummary>{t('tasks.pickup.totalItems', { count: total })}</NestedFieldSummary>
      ) : null}

      <ServiceEntryDialog
        open={adding || !!editing}
        onOpenChange={(open) => {
          if (!open) {
            setAdding(false);
            setEditing(null);
          }
        }}
        services={services}
        agreement={agreement}
        servicePriceOverrides={servicePriceOverrides}
        initial={editing}
        onSubmit={save}
      />
    </NestedFieldList>
  );
}
