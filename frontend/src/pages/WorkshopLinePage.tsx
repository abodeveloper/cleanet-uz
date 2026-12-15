import { useMemo, useState } from 'react';
import { ClipboardList, Droplets, MapPinned } from 'lucide-react';
import { Navigate, useLocation, useParams } from 'react-router-dom';
import {
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { IncentiveStrip } from '@/components/incentives/IncentiveStrip';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { useMyWorkshopLines, workshopLinePath, type WorkshopLineStep, type WorkshopLineView } from '@/modules/item-works';
import { canAccessOperationsBoards } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { DoneStep } from './workshop/line/DoneStep';
import { LaborStep } from './workshop/line/LaborStep';
import { OfficeLaborStep } from './workshop/line/OfficeLaborStep';
import { WorkStep } from './workshop/line/WorkStep';
import { WorkshopLocationsPanel } from './workshop/WorkshopLocationsPanel';

const VIEWS = ['work', 'places'] as const;

/** Bo'lim nomi: bo'limsiz korxonada — menyudagidek (`workshopLineItems`), bo'limsiz buyumlar — «Bo'limsiz». */
function workshopLineName(line: WorkshopLineView, office: boolean, t: (key: string) => string): string {
  return line.name ?? t(line.id === 'none' ? 'operations.workshop.lineNone' : office ? 'nav.workshopFloor' : 'nav.operations');
}

/**
 * BO'LIM SAHIFASI — xodim va ofis uchun bitta (egasi, 2026-12-15, maket
 * `docs/mockups/2026-12-15-bolim-sahifasi.png`): bitta bo'lim, ichida ish
 * tartibi — Yuvish → Dazmol → Qadoqlash → Bajarilgan. Ilgari menyu ish turi
 * bo'yicha edi va bitta pardani tugatish uchun uchta sahifa ochilardi.
 */
export function WorkshopLinePage() {
  const { lineId } = useParams();
  const { t } = useTranslation();
  const { data, isError, refetch } = useMyWorkshopLines();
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
  return <LineBody key={line.id} line={line} known={data.map((l) => l.id)} />;
}

function LineBody({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  // Rahbar, menejer, operator — hamma xodimniki; sex xodimi — o'ziniki.
  const office = canAccessOperationsBoards(useAuthStore((s) => s.user?.role));
  const stepKeys = line.steps.map((s) => s.key).join('|');
  const keys = useMemo(() => [...stepKeys.split('|'), 'done'], [stepKeys]);
  // Birinchi ochilganda — ishi bor birinchi bosqich. Keyin o'zi almashmaydi:
  // oxirgi buyum tugagach sahifa boshqa bosqichga sakrab ketardi.
  const [initial] = useState(() => (line.steps.find((s) => s.waiting + s.active > 0) ?? line.steps[0])?.key ?? 'done');
  const [step, setStep] = useUrlTabs<string>('step', keys, initial);
  const [view, setView] = useUrlTabs('view', VIEWS, 'work');
  const current = line.steps.find((s) => s.key === step);
  const label = (s: WorkshopLineStep) => (s.kind === 'work' ? s.name : t(`washLines.job.${s.kind}`));
  const places = view === 'places';
  return (
    <div className="space-y-5">
      <PageHeader
        title={workshopLineName(line, office, t)}
        icon={Droplets}
        action={
          <Button variant="outline" onClick={() => setView(places ? 'work' : 'places')}>
            {places ? <ClipboardList className="size-4" /> : <MapPinned className="size-4" />}
            {t(places ? 'tasks.workshopLocations.view.work' : 'linePage.places')}
          </Button>
        }
      />
      {places ? (
        <WorkshopLocationsPanel department={step === 'pack' ? 'pack' : 'wash'} />
      ) : (
        <>
          <Tabs value={step} onValueChange={setStep}>
            <div className={segmentTabsShell}>
              <TabsList className={segmentTabsList}>
                {line.steps.map((s) => (
                  <TabsTrigger key={s.key} value={s.key} className={segmentTabsTrigger}>
                    {label(s)}
                    <span className={segmentTabsCountBadge}>{s.waiting + s.active}</span>
                  </TabsTrigger>
                ))}
                <TabsTrigger value="done" className={segmentTabsTrigger}>
                  {t('linePage.done')}
                </TabsTrigger>
              </TabsList>
            </div>
          </Tabs>
          {current?.kind === 'wash' ? <IncentiveStrip metrics={['washed_area']} /> : null}
          {current?.kind === 'pack' ? <IncentiveStrip metrics={['packed_area']} /> : null}
          {!current ? (
            <DoneStep lineId={line.id} steps={line.steps} known={known} office={office} />
          ) : current.kind === 'work' ? (
            <WorkStep key={current.key} lineId={line.id} workKey={current.key.slice('work:'.length)} known={known} office={office} />
          ) : office ? (
            <OfficeLaborStep key={current.key} lineId={line.id} side={current.kind} waiting={current.waiting} />
          ) : (
            <LaborStep key={current.key} lineId={line.id} side={current.kind} waiting={current.waiting} />
          )}
        </>
      )}
    </div>
  );
}

/**
 * Eski manzillar (`/workshop/wash`, `/pack`, `/works`) — xabar, yorliq va bosh
 * sahifadan keladi. Shu ishi bor birinchi bo'limga o'tkazadi.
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
  const target = options.find(({ step }) => step.waiting + step.active > 0) ?? options[0];
  if (!target) {
    return data.length ? <Navigate to={workshopLinePath(data[0]!.id)} replace /> : <EmptyState title={t('linePage.noLine')} />;
  }
  const params = new URLSearchParams({ step: target.step.key });
  if (new URLSearchParams(search).get('view') === 'locations') params.set('view', 'places');
  return <Navigate to={`${workshopLinePath(target.line.id)}?${params.toString()}`} replace />;
}
