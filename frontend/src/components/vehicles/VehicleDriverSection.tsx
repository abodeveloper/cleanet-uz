import { useState } from 'react';
import { ArrowLeftRight, Loader2, Phone } from 'lucide-react';
import {
  useAssignVehicleDriver,
  useDriversLive,
  type Vehicle,
  type VehicleDayHistory,
} from '@/modules/driver-tracking';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';

const NOBODY = '__none__';

const timeFmt = new Intl.DateTimeFormat('uz-UZ', {
  timeZone: 'Asia/Tashkent',
  hour: '2-digit',
  minute: '2-digit',
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
const km = (v: number) => `${String(v).replace('.', ',')} km`;

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');
}

/**
 * Haydovchi — mashinaning xususiyati EMAS, kun ichida almashadi. Shuning
 * uchun bu yerda ikki narsa: HOZIR kim haydayapti (qachondan beri) va
 * «Almashtirish», ostida esa BUGUN kim qachondan qachongacha haydagani va
 * qancha yurgani (jurnaldan). Hech kim belgilanmagan paytdagi yo'l ham
 * aytiladi — yashirilsa ruxsatsiz yurish ko'rinmay qolardi.
 */
export function VehicleDriverSection({
  vehicle,
  history,
  canAssign,
}: {
  vehicle: Vehicle;
  history: VehicleDayHistory | undefined;
  canAssign: boolean;
}) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState(NOBODY);
  const { data: live } = useDriversLive(picking);
  const assign = useAssignVehicleDriver();
  const driver = vehicle.driver;

  const open = () => {
    setChoice(driver?.id ?? NOBODY);
    setPicking(true);
  };
  const save = () =>
    assign.mutate(
      { id: vehicle.id, driverId: choice === NOBODY ? null : choice },
      { onSuccess: () => setPicking(false) },
    );

  const shifts = history?.drivers ?? [];
  const unassignedKm = history?.unassignedKm ?? 0;

  return (
    <section className="space-y-3 border-t border-border/60 pt-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {t('vehicles.driverNow')}
      </p>

      {picking ? (
        <div className="space-y-2">
          <Select value={choice} onValueChange={setChoice}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NOBODY}>{t('vehicles.nobody')}</SelectItem>
              {(live?.drivers ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{t('vehicles.assignHint')}</p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setPicking(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="button" size="sm" onClick={save} disabled={assign.isPending}>
              {assign.isPending && <Loader2 className="size-3.5 animate-spin" />}
              {t('common.actions.save')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          {driver ? (
            <>
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">
                {initials(driver.fullName)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{driver.fullName}</span>
                <span className="block text-xs text-muted-foreground">
                  {t('vehicles.driverSince', { time: hm(driver.since) })}
                </span>
              </span>
              <Button type="button" variant="outline" size="icon" asChild>
                <a href={`tel:${driver.phone}`} aria-label={t('common.actions.call')}>
                  <Phone className="size-4" />
                </a>
              </Button>
            </>
          ) : (
            <span className="flex-1 text-sm text-muted-foreground">{t('vehicles.nobodyNow')}</span>
          )}
          {canAssign ? (
            <Button type="button" variant="outline" size="sm" onClick={open}>
              <ArrowLeftRight className="size-3.5" />
              {t('vehicles.changeDriver')}
            </Button>
          ) : null}
        </div>
      )}

      {shifts.length > 0 || unassignedKm > 0 ? (
        <div className="space-y-1.5 pt-1">
          <p className="text-xs text-muted-foreground">{t('vehicles.todayDrivers')}</p>
          <ul className="divide-y divide-border/50 rounded-lg border border-border/60 text-sm">
            {shifts.map((s) => (
              <li key={`${s.driverId}-${s.from}`} className="flex items-center gap-3 px-3 py-2">
                <span className="w-24 shrink-0 tabular-nums text-muted-foreground">
                  {hm(s.from)} – {s.to ? hm(s.to) : t('vehicles.now')}
                </span>
                <span className="min-w-0 flex-1 truncate">{s.driverName}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">{km(s.distanceKm)}</span>
              </li>
            ))}
            {unassignedKm > 0 ? (
              <li className="flex items-center gap-3 px-3 py-2 text-amber-600">
                <span className="min-w-0 flex-1">{t('vehicles.unassignedKm')}</span>
                <span className="shrink-0 tabular-nums">{km(unassignedKm)}</span>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
