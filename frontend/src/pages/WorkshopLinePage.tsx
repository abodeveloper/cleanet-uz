import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Droplets, LayoutDashboard, MapPinned, Package, Settings2, Shirt } from 'lucide-react';
import { Navigate, NavLink, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { queryKeys } from '@/api';
import { EmptyState, LoadingState, PageHeader, segmentTabsCountBadge } from '@/components/common';
import { IncentiveStrip } from '@/components/incentives/IncentiveStrip';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { canAccessOperationsBoards } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { useMyWorkshopLines, workshopLinePath, type WorkshopLineStep, type WorkshopLineView } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { LineOverview } from './workshop/line/LineOverview';
import { OfficeBoard } from './workshop/line/OfficeBoard';
import { WorkerQueue } from './workshop/line/WorkerQueue';
import { WorkQueueStep } from './workshop/line/WorkQueueStep';
import { WorkStep } from './workshop/line/WorkStep';
import { WorkshopLocationsPanel } from './workshop/WorkshopLocationsPanel';

const ICON = { wash: Droplets, pack: Package, work: Shirt } as const;

/** Avval navbati bor bosqich, so'ng ish ketayotgani; hammasi bo'sh bo'lsa — birinchisi. */
const firstStep = <T extends { step: WorkshopLineStep }>(options: T[]): T | undefined =>
  options.find((o) => o.step.waiting > 0) ?? options.find((o) => o.step.active > 0) ?? options[0];

/**
 * BO'LIM SAHIFALARI (egasi, 2026-12-15): har bo'limda ASOSIY (ko'rsatkichlar,
 * faqat ofisga), YUVISH, QADOQLASH va qo'shimcha ishi bo'lsa — uning o'zi.
 * Har biri menyuda alohida band. Hammasi bitta sahifada yorliq bo'lib turgan
 * ko'rinish shu kuni rad etildi.
 */
export function WorkshopLinePage() {
  const { lineId, step: stepKey } = useParams();
  const { t } = useTranslation();
  const office = canAccessOperationsBoards(useAuthStore((s) => s.user?.role));
  const { data, isError, refetch } = useMyWorkshopLines();
  useListsFollowCounts(data);
  if (isError && !data) {
    return (
      <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
    );
  }
  if (!data) return <LoadingState />;
  const line = data.find((l) => l.id === lineId);
  if (!line) {
    // Bo'lim o'chgan yoki xodim boshqa bo'limga o'tkazilgan; «Bo'limsiz» bo'shab qolgan.
    return data.length ? <Navigate to={workshopLinePath(data[0]!.id)} replace /> : <EmptyState title={t('linePage.noLine')} />;
  }
  const step = line.steps.find((s) => s.key === stepKey);
  if (!step) {
    if (office) return stepKey ? <Navigate to={workshopLinePath(line.id)} replace /> : <OverviewPage line={line} known={data.map((l) => l.id)} />;
    // Xodimda asosiy sahifa yo'q: ko'rsatkichlar ofisniki, u to'g'ri ishga tushadi.
    const first = firstStep(line.steps.map((s) => ({ step: s })))?.step;
    return first ? <Navigate to={workshopLinePath(line.id, first.key)} replace /> : <EmptyState title={t('linePage.noLine')} />;
  }
  return (
    <StepPage key={`${line.id}:${step.key}`} line={line} step={step} known={data.map((l) => l.id)} office={office} many={data.length > 1} />
  );
}

/**
 * Buyum qurigach navbatga O'ZI o'tadi — hech kim tugma bosmaydi, jonli oqimda
 * hodisa yo'q. Sonlar vaqti-vaqti bilan yangilanadi (`useMyWorkshopLines`):
 * ular o'zgarsa ochiq turgan ro'yxat va doska ham yangilanadi.
 */
function useListsFollowCounts(lines: WorkshopLineView[] | undefined) {
  const queryClient = useQueryClient();
  const counts = lines?.map((l) => l.steps.map((s) => `${s.waiting}:${s.drying}`).join()).join('|');
  const seen = useRef(counts);
  useEffect(() => {
    const before = seen.current;
    seen.current = counts;
    if (before === undefined || before === counts) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.orders.workQueue().slice(0, 2) });
    void queryClient.invalidateQueries({ queryKey: [...queryKeys.orders.all, 'item-works'] });
    void queryClient.invalidateQueries({ queryKey: ['operations'] });
  }, [counts, queryClient]);
}

function lineName(line: WorkshopLineView, t: (key: string) => string): string | null {
  return line.name ?? (line.id === 'none' ? t('operations.workshop.lineNone') : null);
}

function OverviewPage({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  const owner = useAuthStore((s) => s.user?.role) === 'company_admin';
  return (
    <div className="space-y-6">
      <PageHeader
        title={lineName(line, t) ?? t('nav.workshopFloor')}
        description={t('linePage.overviewHint')}
        icon={LayoutDashboard}
        primary={owner ? { label: t('linePage.setup'), shortLabel: t('linePage.setupShort'), icon: Settings2, to: line.id === 'all' ? '/workshop/lines' : `/workshop/lines/${line.id}`, outline: true } : null}
      />
      <LineOverview line={line} known={known} />
    </div>
  );
}

function StepPage({
  line,
  step,
  known,
  office,
  many,
}: {
  line: WorkshopLineView;
  step: WorkshopLineStep;
  known: string[];
  office: boolean;
  many: boolean;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const places = params.get('view') === 'locations';
  const label = (s: WorkshopLineStep) => (s.kind === 'work' ? (s.name ?? '') : t(`washLines.job.${s.kind}`));
  const name = lineName(line, t);
  return (
    <div className="space-y-6">
      <PageHeader
        title={name ? `${name} · ${label(step)}` : label(step)}
        description={step.kinds.length ? t('washLines.onlyKind', { name: step.kinds.join(', ').toLowerCase() }) : undefined}
        icon={ICON[step.kind]}
        primary={
          step.kind === 'work'
            ? null
            : {
                label: t(places ? 'tasks.workshopLocations.view.work' : `tasks.workshopLocations.view.stock.${step.kind}`),
                icon: places ? ClipboardList : MapPinned,
                onClick: () => setParams(places ? {} : { view: 'locations' }),
                outline: true,
              }
        }
        help={
          step.kind === 'work'
            ? undefined
            : (compact) => (
                <StatusGlossaryDialog compact={compact} variant={step.kind === 'wash' ? 'washer' : 'packager'} />
              )
        }
      />
      {/* Telefonda pastki panelda faqat bo'lim turadi — bosqichlar shu yerda.
          Kompyuterda ular yon menyuda, shuning uchun takrorlanmaydi. */}
      {!office && many && line.steps.length > 1 ? (
        <nav className="flex gap-2 lg:hidden">
          {line.steps.map((s) => (
            <NavLink
              key={s.key}
              to={workshopLinePath(line.id, s.key)}
              className={cn(
                'inline-flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm font-medium',
                s.key === step.key ? 'bg-primary text-primary-foreground' : 'bg-card text-foreground shadow-[var(--shadow-card)]',
              )}
            >
              {label(s)}
              <span className={segmentTabsCountBadge}>{s.waiting + s.active}</span>
            </NavLink>
          ))}
        </nav>
      ) : null}
      {step.kind === 'work' ? (
        office ? (
          <WorkStep lineId={line.id} workKey={step.key.slice('work:'.length)} known={known} />
        ) : (
          <WorkQueueStep
            lineId={line.id}
            workKey={step.key.slice('work:'.length)}
            name={step.name ?? ''}
            known={known}
            canPack={line.steps.some((s) => s.kind === 'pack')}
            dries={step.leg === 'after_wash'}
          />
        )
      ) : (
        <>
          <IncentiveStrip metrics={[step.kind === 'wash' ? 'washed_area' : 'packed_area']} />
          {places ? (
            <WorkshopLocationsPanel department={step.kind} />
          ) : office ? (
            <OfficeBoard lineId={line.id} side={step.kind} step={step} />
          ) : (
            <WorkerQueue lineId={line.id} side={step.kind} step={step} />
          )}
        </>
      )}
    </div>
  );
}

/**
 * Umumiy manzillar (`/workshop/wash`, `/pack`, `/works`) — xabar, yorliq va bosh
 * sahifadan keladi. Shu ishi bor birinchi bo'limning o'sha sahifasiga o'tkazadi.
 */
export function WorkshopLineRedirect({ kind }: { kind: WorkshopLineStep['kind'] }) {
  const { t } = useTranslation();
  const { search } = useLocation();
  const { data, isError, refetch } = useMyWorkshopLines();
  if (isError && !data) {
    return (
      <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
    );
  }
  if (!data) return <LoadingState />;
  const options = data.flatMap((line) => line.steps.filter((s) => s.kind === kind).map((step) => ({ line, step })));
  const target = firstStep(options);
  if (!target) {
    return data.length ? <Navigate to={workshopLinePath(data[0]!.id)} replace /> : <EmptyState title={t('linePage.noLine')} />;
  }
  return <Navigate to={`${workshopLinePath(target.line.id, target.step.key)}${search}`} replace />;
}
