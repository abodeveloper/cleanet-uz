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
import { lineAddonGroups } from './service-entry';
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
  onChange,
  disabled,
}: {
  lines: PickupLine[];
  services: OrderFormService[];
  agreement?: OrderServiceAddon[] | null;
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
    return [
      t('tasks.pickup.lineCount', { count: Math.max(1, Number(line.quantity) || 1) }),
      ...(groups.all.length ? [groups.all.join(', ')] : []),
      ...groups.partial.map((p) =>
        t('tasks.pickup.extraForSome', { count: p.count, names: p.names.join(', ') }),
      ),
    ].join(' · ');
  };

  const save = (line: PickupLine) => {
    const exists = lines.some((l) => l.id === line.id);
    onChange(exists ? lines.map((l) => (l.id === line.id ? line : l)) : [...filled, line]);
  };

  return (
    <NestedFieldList>
      <NestedFieldListHeader
        title={t('tasks.pickup.recordTitle')}
        description={t('tasks.pickup.recordHint')}
      />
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
