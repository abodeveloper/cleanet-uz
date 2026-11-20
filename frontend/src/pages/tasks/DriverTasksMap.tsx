import { useMemo, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import {
  useDriverMyMap,
  useMyVehicle,
  vehicleFromMine,
  vehiclePosition,
  type DriverMapStop,
} from '@/modules/driver-tracking';
import {
  useDriverMapStops,
  driverMapStageTabKey,
} from '@/modules/orders';
import { useNavigationApp } from '@/modules/companies';
import {
  EmptyState,
  InfoCallout,
  LoadingState,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  FleetMap,
  type DispatchLayer,
  type MapPerson,
  type MapTarget,
} from '@/components/vehicles/FleetMap';
import { mapTipHtml } from '@/components/vehicles/vehicle-marker';
import { buildRouteLink } from '@/lib/map-utils';
import type { NavigationApp } from '@/lib/geocode';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';

/**
 * Haydovchi o‘z xaritası — logistika kabi: xarita + o‘ngda manzillar
 * ro‘yxati. Pin ustidagi/pastdagi suzuvchi karta YO‘Q (chalkashtirardi).
 */
export function DriverTasksMap() {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const stopsQuery = useDriverMapStops();
  const mine = useMyVehicle(true);
  const myMap = useDriverMyMap();
  const [selectedStopId, setSelectedStopId] = useState<string | null>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(
    null,
  );

  const stops = stopsQuery.data?.stops ?? [];
  const missingCoords = stopsQuery.data?.missingCoords ?? 0;
  const vehicle = useMemo(
    () => myMap.data?.vehicle ?? vehicleFromMine(mine.data?.current ?? null),
    [myMap.data?.vehicle, mine.data?.current],
  );
  const phone = myMap.data?.phone ?? null;
  const workshop = myMap.data?.company.location ?? null;
  const now =
    mine.dataUpdatedAt ||
    stopsQuery.dataUpdatedAt ||
    myMap.dataUpdatedAt ||
    Date.now();
  const currentMine = mine.data?.current ?? null;
  const vehicleGpsHint = (() => {
    if (!currentMine || vehicle) return null;
    if (!('last' in currentMine))
      return t('tasks.driver.mapVehicleGpsPendingDeploy');
    if (currentMine.hasTracker === false) return t('tasks.driver.mapNoTracker');
    return t('tasks.driver.mapNoVehicleGps');
  })();

  const me = useMemo(() => {
    if (vehicle) {
      const p = vehiclePosition(vehicle);
      return p ? { lat: p.lat, lng: p.lng } : null;
    }
    return phone ? { lat: phone.lat, lng: phone.lng } : null;
  }, [vehicle, phone]);

  const selected = stops.find((s) => s.id === selectedStopId) ?? null;

  const people: MapPerson[] = useMemo(() => {
    if (vehicle && vehiclePosition(vehicle)) return [];
    if (!phone) return [];
    return [
      {
        id: 'me',
        lat: phone.lat,
        lng: phone.lng,
        initials: 'M',
        name: t('tasks.driver.mapMe'),
        tone: 'live' as const,
        tip: mapTipHtml({
          glyph: '●',
          color: '#0284c7',
          title: t('tasks.driver.mapMe'),
          lines: [t('tasks.driver.mapMePhone')],
        }),
      },
    ];
  }, [vehicle, phone, t]);

  const targets: MapTarget[] = useMemo(
    () =>
      stops.map((o) => ({
        id: o.id,
        lat: o.customerLat!,
        lng: o.customerLng!,
        label: t(
          o.phase === 'pickup'
            ? 'tasks.driver.mapPinShortPickup'
            : 'tasks.driver.mapPinShortDelivery',
          { n: o.orderNumber },
        ),
        kind: o.phase,
        urgent: false,
        tip: tipForStop(t, o),
      })),
    [stops, t],
  );

  const focus = useMemo(() => {
    if (
      !selected ||
      selected.customerLat == null ||
      selected.customerLng == null
    ) {
      return null;
    }
    const points = [{ lat: selected.customerLat, lng: selected.customerLng }];
    if (me) points.push(me);
    return { key: `stop:${selected.id}`, points };
  }, [selected, me]);

  const dispatch: DispatchLayer = {
    people,
    targets,
    links: [],
    selectedPersonId: people.length && !selectedStopId ? 'me' : null,
    selectedTargetId: selectedStopId,
    focus,
    orderLegend: 'driver',
    onSelectPerson: () => {
      setSelectedStopId(null);
      setSelectedVehicleId(null);
    },
    onSelectTarget: (id) => {
      setSelectedStopId((cur) => (cur === id ? null : id));
      setSelectedVehicleId(null);
    },
  };

  if (stopsQuery.isLoading) return <LoadingState />;

  const vehicleOnMap = Boolean(vehicle && vehiclePosition(vehicle));
  const hasAnything =
    targets.length > 0 ||
    people.length > 0 ||
    vehicleOnMap ||
    Boolean(workshop);

  if (!hasAnything) {
    return (
      <EmptyState
        icon={MapPin}
        scene="mapEmpty"
        title={t('tasks.driver.mapNoPins')}
        description={
          missingCoords > 0
            ? t('tasks.driver.mapMissingCoords', { count: missingCoords })
            : t('tasks.driver.mapEmptyHint')
        }
      />
    );
  }

  const mapVehicles = vehicleOnMap && vehicle ? [vehicle] : [];

  return (
    <div className="space-y-3">
      {vehicleGpsHint ? (
        <InfoCallout tone="warning">{vehicleGpsHint}</InfoCallout>
      ) : null}
      {missingCoords > 0 ? (
        <InfoCallout tone="warning">
          {t('tasks.driver.mapMissingCoords', { count: missingCoords })}
        </InfoCallout>
      ) : null}

      <Card className="overflow-hidden shadow-[var(--shadow-card)]">
        <div className="grid lg:grid-cols-[1fr_320px]">
          <div className="h-[52vh] min-h-[360px] p-1.5 lg:h-[calc(100dvh-16rem)] lg:min-h-[480px]">
            <div className="h-full overflow-hidden rounded-lg ring-1 ring-border/70">
              <FleetMap
                vehicles={mapVehicles}
                selectedId={selectedVehicleId}
                route={[]}
                routeKey={null}
                workshop={workshop}
                now={now}
                onSelect={(id) => {
                  setSelectedVehicleId((cur) => (cur === id ? null : id));
                  setSelectedStopId(null);
                }}
                liveUpdatedAt={now}
                dispatch={dispatch}
              />
            </div>
          </div>

          <div className="flex min-h-0 flex-col border-t border-border/60 lg:max-h-[calc(100dvh-16rem)] lg:min-h-[480px] lg:border-l lg:border-t-0">
            <div className="border-b border-border/60 px-3 py-2.5">
              <p className="text-sm font-semibold">
                {t('tasks.driver.mapStopsTitle')}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('tasks.driver.mapStopsHint')}
              </p>
            </div>

            <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
              {stops.length === 0 ? (
                <li className="px-2 py-8 text-center text-sm text-muted-foreground">
                  {t('tasks.driver.mapNoPins')}
                </li>
              ) : (
                stops.map((stop) => (
                  <StopRow
                    key={stop.id}
                    stop={stop}
                    selected={selectedStopId === stop.id}
                    onSelect={() =>
                      setSelectedStopId((cur) =>
                        cur === stop.id ? null : stop.id,
                      )
                    }
                  />
                ))
              )}
            </ul>

            {selected ? (
              <div className="shrink-0 space-y-2 border-t border-border/60 p-3">
                <StopAction stop={selected} app={app} />
              </div>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  );
}

function StopRow({
  stop,
  selected,
  onSelect,
}: {
  stop: DriverMapStop;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  const pickup = stop.phase === 'pickup';
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'w-full rounded-xl border px-3 py-2.5 text-left transition-colors',
          selected
            ? 'border-primary/40 bg-primary/5'
            : 'border-transparent bg-muted/40 hover:bg-muted/70',
        )}
      >
        <p
          className={cn(
            'text-sm font-semibold',
            pickup
              ? 'text-sky-700 dark:text-sky-400'
              : 'text-emerald-700 dark:text-emerald-400',
          )}
        >
          {t(
            pickup
              ? 'tasks.driver.mapPinPickup'
              : 'tasks.driver.mapPinDelivery',
            { n: stop.orderNumber },
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {t(driverMapStageTabKey(stop.phase, stop.stage))}
          {stop.customerName ? ` · ${stop.customerName}` : ''}
        </p>
        {stop.address ? (
          <p className="mt-1 line-clamp-2 text-xs leading-snug text-foreground/80">
            {stop.address}
          </p>
        ) : null}
      </button>
    </li>
  );
}

function StopAction({
  stop,
  app,
}: {
  stop: DriverMapStop;
  app: NavigationApp;
}) {
  const { t } = useTranslation();
  if (stop.customerLat == null || stop.customerLng == null) {
    return (
      <p className="text-xs text-muted-foreground">
        {t('tasks.driver.mapNoAddress')}
      </p>
    );
  }
  return (
    <>
      <Button asChild className="w-full" size="lg">
        <a
          href={buildRouteLink(stop.customerLat, stop.customerLng, app)}
          target="_blank"
          rel="noreferrer"
        >
          <Navigation className="size-4" />
          {t('customers.location.navigate')}
        </a>
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {t('tasks.driver.mapNavigateHint')}
      </p>
    </>
  );
}

function tipForStop(
  t: (key: string, params?: Record<string, string | number>) => string,
  o: DriverMapStop,
) {
  const action =
    o.phase === 'pickup'
      ? t('tasks.driver.mapPinPickup', { n: o.orderNumber })
      : t('tasks.driver.mapPinDelivery', { n: o.orderNumber });
  return mapTipHtml({
    glyph: '#',
    color: o.phase === 'pickup' ? '#0ea5e9' : '#14d34b',
    title: action,
    lines: [
      t(driverMapStageTabKey(o.phase, o.stage)),
      o.customerName,
      o.address,
    ],
  });
}
