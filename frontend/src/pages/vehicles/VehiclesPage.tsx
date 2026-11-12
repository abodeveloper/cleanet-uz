import { useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  BarChart3,
  Car,
  CircleParking,
  List,
  MapPinned,
  Navigation,
  Plus,
  Settings2,
  TriangleAlert,
} from 'lucide-react';
import {
  matchesVehicleFilter,
  useVehicles,
  vehicleStatus,
  type VehicleFilter,
} from '@/modules/driver-tracking';
import {
  EmptyState,
  ListToolbar,
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { VehicleActionDialogs, type VehicleAction } from '@/components/vehicles/VehicleActionDialogs';
import { VehicleArchiveDialog } from '@/components/vehicles/VehicleArchiveDialog';
import { VehicleReportView } from '@/components/vehicles/VehicleReportView';
import { VehicleRulesDialog } from '@/components/vehicles/VehicleRulesDialog';
import { VehicleZonesDialog } from '@/components/vehicles/VehicleZonesDialog';
import { VehicleTable } from '@/components/vehicles/VehicleTable';
import { canManageVehicles } from '@/lib/role-access';
import { useCompanyAllowedActions, useCompanyPermissions } from '@/modules/companies';
import { MetricCard } from '@/pages/dashboard/_components';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useTranslation } from '@/i18n';

type View = 'list' | 'report';

/** Toshkent biznes kuni — `YYYY-MM-DD`. */
function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tashkent' }).format(new Date());
}

/**
 * «Mashinalar» — tizimning boshqa ro'yxatlari kabi: sarlavha va amallar,
 * ko'rsatkich kartalari (bosilsa filtr), ostida uch bo'lim — «Ro'yxat»
 * (JADVAL, odatiy) va «Hisobot». Alohida «Xaritada» bo'limi YO'Q: xarita
 * tizimda BITTA — «Logistika → Xarita» (mashinalar, haydovchilar va
 * buyurtmalar birga); eski `?view=map` o'sha yerga yo'naltiriladi. Mashina qatori bosilsa uning
 * ALOHIDA sahifasi ochiladi (`/vehicles/:id`). Qo'shish, tahrir, tracker,
 * haydovchi, qoidalar va arxiv — dialog oynalarda.
 *
 * Avvalgi shakl (xarita + o'ng panelda ro'yxat, mashina va forma) rad
 * etilgan: ro'yxat tor panelga siqilar, boshqaruv ko'rinmas edi.
 */
export function VehiclesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canEdit = canManageVehicles(role, perms, allowedActions);
  const { data: vehicles = [], isLoading, dataUpdatedAt: now } = useVehicles(true);

  const legacyMap = params.get('view') === 'map';
  const view: View = pathname.endsWith('/report') ? 'report' : 'list';
  const setView = (v: View) => navigate(v === 'report' ? '/vehicles/report' : '/vehicles');

  const [filter, setFilter] = useState<VehicleFilter>('all');
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<VehicleAction | null>(null);
  const [panel, setPanel] = useState<'rules' | 'zones' | 'archive' | null>(null);
  const open = (id: string) => navigate(`/vehicles/${id}`);

  const statuses = useMemo(
    () => new Map(vehicles.map((v) => [v.id, vehicleStatus(t, v, now)])),
    [vehicles, now, t],
  );
  const count = (f: VehicleFilter) =>
    vehicles.filter((v) => matchesVehicleFilter(f, statuses.get(v.id)!)).length;
  const noTracker = vehicles.filter((v) => !v.tracker).length;
  const pickFilter = (f: VehicleFilter) => {
    setFilter((cur) => (cur === f ? 'all' : f));
    if (view === 'report') setView('list');
  };

  if (legacyMap) return <Navigate to="/operations/logistics/map" replace />;

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('vehicles.title')}
        description={t('vehicles.description')}
        icon={Car}
        action={
          canEdit ? (
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setPanel('zones')}>
                <MapPinned className="size-4" />
                {t('vehicles.zones.open')}
              </Button>
              <Button type="button" variant="outline" onClick={() => setPanel('rules')}>
                <Settings2 className="size-4" />
                {t('vehicles.rules.open')}
              </Button>
              <Button type="button" onClick={() => setAction({ kind: 'create' })}>
                <Plus className="size-4" />
                {t('vehicles.add')}
              </Button>
            </div>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(
          [
            { f: 'all', icon: Car, tone: 'default' },
            { f: 'moving', icon: Navigation, tone: 'green' },
            { f: 'parked', icon: CircleParking, tone: 'blue' },
            { f: 'attention', icon: TriangleAlert, tone: count('attention') > 0 ? 'amber' : 'default' },
          ] as const
        ).map(({ f, icon, tone }) => (
          <MetricCard
            key={f}
            label={t(`vehicles.metric.${f}`)}
            value={isLoading ? '—' : count(f)}
            icon={icon}
            tone={tone}
            sub={
              f === 'all' && vehicles.length === 0
                ? undefined
                : f === 'all' && noTracker > 0
                  ? t('vehicles.metric.allSubNoTracker', { count: noTracker })
                  : t(`vehicles.metric.${f}Sub`)
            }
            onClick={() => pickFilter(f)}
            className={cn(filter === f && f !== 'all' && 'ring-2 ring-primary')}
          />
        ))}
      </div>

      <Tabs value={view} onValueChange={(v) => setView(v as View)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="list" className={segmentTabsTrigger}>
              <List className="size-4 shrink-0 opacity-70" />
              {t('vehicles.tabs.list')}
            </TabsTrigger>
            <TabsTrigger value="report" className={segmentTabsTrigger}>
              <BarChart3 className="size-4 shrink-0 opacity-70" />
              {t('vehicles.tabs.report')}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {/* Mashina yo'q — hech bir bo'limda ko'rsatadigan narsa yo'q (hisobot ham
          bo'sh chiqardi), shuning uchun hammasida BITTA tushuntirish. */}
      {!isLoading && vehicles.length === 0 ? (
        <EmptyState
          icon={Car}
          title={t('vehicles.empty')}
          description={t('vehicles.emptyHint')}
          action={
            canEdit ? (
              <Button type="button" onClick={() => setAction({ kind: 'create' })}>
                <Plus className="size-4" />
                {t('vehicles.add')}
              </Button>
            ) : undefined
          }
        />
      ) : view === 'report' ? (
        <VehicleReportView
          month={params.get('month') ?? todayKey().slice(0, 7)}
          onMonthChange={(m) => setParams({ month: m }, { replace: true })}
        />
      ) : isLoading ? (
        <LoadingState kind="data" />
      ) : (
        <>
          <ListToolbar search={query} onSearchChange={setQuery} searchPlaceholder={t('vehicles.search')} />
          <VehicleTable
            vehicles={vehicles}
            now={now}
            filter={filter}
            query={query}
            canEdit={canEdit}
            onOpen={open}
            onAction={setAction}
          />
          <div className="flex justify-center">
            <Button type="button" variant="ghost" size="sm" onClick={() => setPanel('archive')}>
              <Archive className="size-3.5" />
              {t('vehicles.archiveTitle')}
            </Button>
          </div>
        </>
      )}

      <VehicleActionDialogs action={action} onClose={() => setAction(null)} onSaved={(v) => open(v.id)} />
      {panel === 'rules' && canEdit ? <VehicleRulesDialog onBack={() => setPanel(null)} /> : null}
      {panel === 'zones' && canEdit ? <VehicleZonesDialog onBack={() => setPanel(null)} /> : null}
      {panel === 'archive' ? <VehicleArchiveDialog canEdit={canEdit} onBack={() => setPanel(null)} /> : null}
    </div>
  );
}
