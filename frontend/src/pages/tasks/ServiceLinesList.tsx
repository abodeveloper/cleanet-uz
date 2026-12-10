import { useState } from 'react';
import { Trash2 } from 'lucide-react';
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
import type { PickupLine } from './pickup-lines';
import { groupServiceTiles, serviceTitle, tileOfService } from './service-tiles';
import { lineAddonGroups, lineEstimate } from './service-entry';
import { formatMoney } from '@/lib/utils';
import { ServiceEntryDialog } from './ServiceEntryDialog';

/**
 * Haydovchi: mijozda qabul qilingan xizmatlar ro'yxati — har qator ixcham
 * (rasm, «Gilam · Oddiy», «2 dona · 1 tasiga: Yig'ib olish»). Qo'shish va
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
  const [editing, setEditing] = useState<PickupLine | null>(null);
  const [adding, setAdding] = useState(false);
  const tiles = groupServiceTiles(services);
  const filled = lines.filter((l) => l.serviceId);
  const total = filled.reduce((sum, l) => sum + Math.max(1, Number(l.quantity) || 1), 0);

  const describe = (line: PickupLine) => {
    const service = services.find((s) => s.id === line.serviceId);
    const groups = lineAddonGroups(line, service, agreement);
    const size =
      service?.unitType === 'sq_meter' && Number(line.width) > 0 && Number(line.length) > 0
        ? `${line.width} × ${line.length} m`
        : null;
    return [
      t('tasks.pickup.lineCount', { count: Math.max(1, Number(line.quantity) || 1) }),
      ...(size ? [size] : []),
    ].join(' · ') + worksText(groups);
  };

  // «Yig'ib olish 1 tasiga, Solib berish» — qismiga aytilgani birinchi.
  const worksText = (groups: ReturnType<typeof lineAddonGroups>) => {
    const parts = [
      ...groups.partial.map((p) =>
        t('tasks.pickup.extraForSome', { count: p.count, names: p.names.join(', ') }),
      ),
      ...groups.all,
    ];
    return parts.length ? ` · ${parts.join(', ')}` : '';
  };

  // Taxminiy summa — mijoz eshik oldida «qancha bo'ladi?» deydi.
  const estimateText = (line: PickupLine) => {
    const service = services.find((s) => s.id === line.serviceId);
    const est = lineEstimate(line, service, agreement, servicePriceOverrides);
    if (!est) return null;
    if ('amount' in est) return `≈ ${formatMoney(est.amount)}`;
    return t(est.measure === 'kg' ? 'tasks.pickup.lineWeighed' : 'tasks.pickup.lineMeasured');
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
                    <span className="block text-sm font-medium break-words">
                      {service ? serviceTitle(service) : '—'}
                    </span>
                    <span className="block text-xs text-muted-foreground">{describe(line)}</span>
                    <span className="mt-1 block text-sm font-semibold tabular-nums">
                      {estimateText(line)}
                    </span>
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
        initial={editing}
        onSubmit={save}
      />
    </NestedFieldList>
  );
}
