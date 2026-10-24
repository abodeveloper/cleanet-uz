import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Archive, ArrowLeft, ArrowLeftRight, Car, MoreHorizontal, Pencil, Radio } from 'lucide-react';
import { isIdleDay, useDriversLive, useVehicleDayHistory, useVehicles } from '@/modules/driver-tracking';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { FleetMap } from '@/components/vehicles/FleetMap';
import { VehicleActionDialogs, type VehicleAction } from '@/components/vehicles/VehicleActionDialogs';
import { VehicleDetailBody } from '@/components/vehicles/VehicleDetailBody';
import { useDayLabel } from '@/components/vehicles/use-day-label';
import { canControlVehicleEngine, canManageVehicles } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';

/** Toshkent biznes kuni — `YYYY-MM-DD`. */
function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

/**
 * Bitta mashina — ALOHIDA sahifa (`/vehicles/:id`), ro'yxatdagi qator
 * bosilganda ochiladi. Chapda tanlangan kunning yo'li xaritada, o'ngda
 * holat, kun hisobi, kim haydayapti va qurilma. Amallar sarlavhada
 * (Tahrirlash + «⋯»), oynalar jadval bilan BITTA (`VehicleActionDialogs`).
 */
export function VehicleDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEdit = canManageVehicles(role, perms, allowedActions);
  const canControlEngine = canControlVehicleEngine(role, perms, allowedActions);
  const { data: vehicles, isLoading, dataUpdatedAt: now } = useVehicles(true);
  const { data: live } = useDriversLive();
  const vehicle = vehicles?.find((v) => v.id === id) ?? null;
  const today = todayKey();
  const [day, setDay] = useState(today);
  const pastDay = day !== today;
  const dayLabel = useDayLabel(day, today);
  const history = useVehicleDayHistory(vehicle?.tracker ? vehicle.id : null, day);
  const [action, setAction] = useState<VehicleAction | null>(null);
  const back = () => navigate('/vehicles');

  if (isLoading) return <LoadingState />;
  if (!vehicle) {
    return (
      <EmptyState
        icon={Car}
        title={t('vehicles.notFound')}
        action={<Button variant="outline" onClick={back}>{t('vehicles.backToList')}</Button>}
      />
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={vehicle.name}
        description={vehicle.plateNumber ?? undefined}
        icon={Car}
        action={
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={back}>
              <ArrowLeft className="size-4" />
              {t('vehicles.backToList')}
            </Button>
            {canEdit ? (
              <>
                <Button type="button" variant="outline" onClick={() => setAction({ kind: 'edit', vehicle })}>
                  <Pencil className="size-4" />
                  {t('vehicles.menu.edit')}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" aria-label={t('common.fields.actions')}>
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setAction({ kind: 'tracker', vehicle })}>
                      <Radio className="size-4" />
                      {vehicle.tracker ? t('vehicles.menu.changeTracker') : t('vehicles.menu.attachTracker')}
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => setAction({ kind: 'driver', vehicle })}>
                      <ArrowLeftRight className="size-4" />
                      {t(vehicle.driver ? 'vehicles.driverAction.change' : 'vehicles.driverAction.assign')}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => setAction({ kind: 'archive', vehicle })}>
                      <Archive className="size-4" />
                      {t('vehicles.archive')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : null}
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {/* Trackersiz mashinada xarita yo'q — o'ng ustun butun kenglikka. */}
        {vehicle.tracker ? (
          <Card className="relative h-[48vh] overflow-hidden p-0 lg:sticky lg:top-4 lg:h-[calc(100dvh-14rem)] lg:min-h-[480px]">
            {/* O'tgan kun — faqat o'sha kunning yo'li; hozirgi belgi chizilmaydi
                (kechagi yo'l bilan bugungi joy yonma-yon chalkashtirardi). */}
            {pastDay ? (
              <span className="pointer-events-none absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-card/95 px-3 py-1.5 text-sm font-medium shadow-md">
                {history.data && isIdleDay(history.data)
                  ? t('vehicles.history.mapIdle', { day: dayLabel })
                  : t('vehicles.history.mapLabel', {
                      day: dayLabel,
                      km: `${String(history.data?.distanceKm ?? 0).replace('.', ',')} km`,
                    })}
              </span>
            ) : null}
            <FleetMap
              vehicles={pastDay ? [] : [vehicle]}
              selectedId={vehicle.id}
              route={history.data?.points ?? []}
              routeKey={`${vehicle.id}:${day}`}
              stops={history.data?.stops}
              events={history.data?.events}
              workshop={live?.company.location ?? null}
              now={now}
              onSelect={() => undefined}
            />
          </Card>
        ) : null}
        <Card className={vehicle.tracker ? undefined : 'lg:col-span-2'}>
          <CardContent className="p-5">
            <VehicleDetailBody
              vehicle={vehicle}
              now={now}
              history={history.data}
              historyLoading={history.isLoading}
              day={day}
              today={today}
              onDayChange={setDay}
              canEdit={canEdit}
              canAssign={canEdit}
              canControlEngine={canControlEngine}
              onAttachTracker={() => setAction({ kind: 'tracker', vehicle })}
              onEngineCommand={(engineAction) => setAction({ kind: 'engine', vehicle, engineAction })}
            />
          </CardContent>
        </Card>
      </div>

      <VehicleActionDialogs action={action} onClose={() => setAction(null)} onArchived={back} />
    </div>
  );
}
