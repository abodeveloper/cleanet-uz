import { Check } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney } from '@/lib/utils';
import type { AddonGroup, OrderAddonPick } from '@/modules/services';

/** Qo'shimcha xizmatlar — xizmat bo'yicha belgilash (yangi buyurtma va tahrir). */
export function OrderAddonsPicker({
  groups,
  value,
  onChange,
}: {
  groups: AddonGroup[];
  value: OrderAddonPick[];
  onChange: (next: OrderAddonPick[]) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  return (
    <div className="space-y-3">
      {groups.map((g) => (
        <div key={g.serviceId} className="space-y-1.5">
          <p className="text-sm text-muted-foreground">{g.serviceName}</p>
          <div className="flex flex-wrap gap-2">
            {g.options.map((o) => {
              const same = (p: OrderAddonPick) => p.serviceId === g.serviceId && p.addonId === o.addonId;
              const on = value.some(same);
              return (
                <button
                  key={o.addonId}
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() =>
                    onChange(
                      on ? value.filter((p) => !same(p)) : [...value, { serviceId: g.serviceId, addonId: o.addonId }],
                    )
                  }
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors',
                    on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-4 shrink-0 items-center justify-center rounded border',
                      on ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/40',
                    )}
                  >
                    {on ? <Check className="size-3 stroke-[3]" /> : null}
                  </span>
                  <span>
                    <span className="font-medium">{o.name}</span>{' '}
                    <span className="tabular-nums text-muted-foreground">
                      +{formatMoney(o.price)}/{serviceUnits[o.per ?? g.unitType]}
                    </span>
                    <span className="block text-xs text-muted-foreground">{t(`serviceAddons.legs.${o.leg}`)}{o.usual ? ` · ${t('serviceAddons.usualShort')}` : ''}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
