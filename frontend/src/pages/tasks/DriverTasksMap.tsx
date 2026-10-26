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
  type MapLink,
  type MapPerson,
  type MapTarget,
} from '@/components/vehicles/FleetMap';
import { mapTipHtml } from '@/components/vehicles/vehicle-marker';
import { buildRouteLink } from '@/lib/map-utils';
import { useTranslation } from '@/i18n';

/**
 * Haydovchi o‘z xaritası. Pin — OLISH (ko‘k) yoki BERISH (yashil);
 * admin «haydovchida/navbatda» ranglari bu yerda chalkashtiradi.
 */
export function DriverTasksMap() {
  const { t } = useTranslation();
  const app = useNavigationApp();
  const stopsQuery = useDriverMapStops();
  const mine = useMyVehicle(true);
  // Ixtiyoriy — prod’da 404 bo‘lsa ham pinlar + mine ishlaydi.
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
  // `last` maydoni yo‘q = eski server (api hali joy bermaydi). «GPS
  // yubormagan» deb yolg‘on aytmaslik — tracker aslida ishlashi mumkin.
  const vehicleGpsHint = (() => {
    if (!currentMine || vehicle) return null;
    if (!('last' in currentMine)) return t('tasks.driver.mapVehicleGpsPendingDeploy');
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

  const links: MapLink[] = useMemo(() => {
    if (
      !me ||
      !selected ||
      selected.customerLat == null ||
      selected.customerLng == null
    ) {
      return [];
    }
    return [
      {
        id: `m:${selected.id}`,
        from: me,
        to: { lat: selected.customerLat, lng: selected.customerLng },
        label: null,
        kind: 'assigned' as const,
      },
    ];
  }, [me, selected]);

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
    links,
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
      <Card className="relative h-[60vh] p-1.5 shadow-[var(--shadow-card)] lg:h-[calc(100dvh-16rem)] lg:min-h-[480px]">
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
        {selected ? (
          <div className="pointer-events-auto absolute inset-x-3 bottom-3 z-[500] rounded-xl border border-border/80 bg-card/95 p-3 shadow-lg backdrop-blur sm:inset-x-auto sm:left-3 sm:w-80">
            <p
              className={
                selected.phase === 'pickup'
                  ? 'text-sm font-semibold text-sky-700 dark:text-sky-400'
                  : 'text-sm font-semibold text-emerald-700 dark:text-emerald-400'
              }
            >
              {t(
                selected.phase === 'pickup'
                  ? 'tasks.driver.mapPinPickup'
                  : 'tasks.driver.mapPinDelivery',
                { n: selected.orderNumber },
              )}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t(driverMapStageTabKey(selected.phase, selected.stage))}
            </p>
            {selected.customerName ? (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {selected.customerName}
              </p>
            ) : null}
            <p className="mt-1 text-sm leading-snug">
              {selected.address?.trim() || t('tasks.driver.mapNoAddress')}
            </p>
            {selected.customerLat != null && selected.customerLng != null ? (
              <div className="mt-3 flex gap-2">
                <Button asChild className="flex-1">
                  <a
                    href={buildRouteLink(
                      selected.customerLat,
                      selected.customerLng,
                      app,
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Navigation className="size-4" />
                    {t('customers.location.navigate')}
                  </a>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSelectedStopId(null)}
                >
                  {t('common.actions.close')}
                </Button>
              </div>
            ) : null}
            <p className="mt-2 text-center text-xs text-muted-foreground">
              {t('tasks.driver.mapNavigateHint')}
            </p>
          </div>
        ) : null}
      </Card>
    </div>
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
