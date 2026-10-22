import { useMemo, useState } from 'react';
import { Archive, Car, Search, UserRound } from 'lucide-react';
import { minutesSince, vehicleSpeedKmh, type Vehicle } from '@/modules/driver-tracking';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import { VEHICLE_BG } from './vehicle-marker';
import { agoText, matchesVehicleFilter, vehicleStatus, type VehicleFilter } from '@/modules/driver-tracking';

/** O'ng panel — ro'yxat. E'tibor talab qiladigani tepada. */
export function VehicleListPanel({
  vehicles,
  now,
  filter,
  onSelect,
  onShowArchive,
}: {
  vehicles: Vehicle[];
  now: number;
  filter: VehicleFilter;
  onSelect: (id: string) => void;
  /** Arxivdagi mashinalar — ro'yxat oxiridagi havola. */
  onShowArchive: () => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  const rows = useMemo(
    () =>
      vehicles
        .map((v) => ({ v, s: vehicleStatus(t, v, now) }))
        .sort(
          (a, b) =>
            Number(b.s.attention) - Number(a.s.attention) ||
            Number(b.s.state === 'moving') - Number(a.s.state === 'moving') ||
            a.v.name.localeCompare(b.v.name),
        ),
    [vehicles, now, t],
  );
  const q = query.trim().toLowerCase();
  const visible = rows.filter(
    ({ v, s }) =>
      matchesVehicleFilter(filter, s) &&
      (!q ||
        v.name.toLowerCase().includes(q) ||
        (v.plateNumber ?? '').toLowerCase().includes(q) ||
        (v.driver?.fullName ?? '').toLowerCase().includes(q)),
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border/60 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('vehicles.search')}
            className="pl-9"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-muted">
            <Car className="size-6 text-muted-foreground" />
          </span>
          <p className="text-sm font-medium">
            {vehicles.length === 0 ? t('vehicles.empty') : t('vehicles.nothingFound')}
          </p>
          {vehicles.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('vehicles.emptyHint')}</p>
          ) : null}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 divide-y divide-border/50 overflow-y-auto">
          {visible.map(({ v, s }) => (
            <li key={v.id}>
              <button
                type="button"
                onClick={() => onSelect(v.id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
              >
                <span
                  className={cn(
                    'flex size-10 shrink-0 items-center justify-center rounded-xl text-white',
                    VEHICLE_BG[s.state],
                  )}
                >
                  <Car className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2">
                    <span className="truncate text-sm font-semibold">{v.name}</span>
                    {v.plateNumber ? (
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                        {v.plateNumber}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={cn(
                      'block truncate text-xs',
                      s.attention ? 'text-amber-600' : 'text-foreground/75',
                    )}
                  >
                    {s.short}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                    <UserRound className="size-3 shrink-0" />
                    {v.driver?.fullName ?? t('vehicles.noDriver')}
                  </span>
                </span>
                {s.state === 'moving' && v.last ? (
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-semibold leading-none tabular-nums">
                      {vehicleSpeedKmh(v.last)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{t('vehicles.kmh')}</span>
                  </span>
                ) : v.last ? (
                  <span className="shrink-0 text-[11px] text-muted-foreground">
                    {agoText(t, minutesSince(v.last.recordedAt, now))}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onShowArchive}
        className="flex items-center justify-center gap-1.5 border-t border-border/60 px-4 py-2.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <Archive className="size-3.5" />
        {t('vehicles.archiveTitle')}
      </button>
    </div>
  );
}
