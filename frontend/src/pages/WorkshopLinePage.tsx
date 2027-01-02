import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Droplets, Hand, Info, LayoutDashboard, MapPinned, Package, Settings2, Shirt, Split } from 'lucide-react';
import { Navigate, NavLink, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { queryKeys } from '@/api';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { WorkerGuideButton } from '@/components/guide/WorkerGuideButton';
import { IncentiveStrip } from '@/components/incentives/IncentiveStrip';
import { StatusGlossaryDialog } from '@/components/orders/StatusGlossaryDialog';
import { Button } from '@/components/ui/button';
import { useCenterCurrent } from '@/hooks/useCenterCurrent';
import { useTranslation } from '@/i18n';
import { canAccessOperationsBoards } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { ABOUT_STEP, HAND_STEP, useMyWorkshopLines, workshopLinePath, type WorkshopLineStep, type WorkshopLineView } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { AboutPage } from './workshop/line/AboutPage';
import { HandStep } from './workshop/line/HandStep';
import { LineOverview } from './workshop/line/LineOverview';
import { OfficeBoard } from './workshop/line/OfficeBoard';
import { WorkerOverview } from './workshop/line/WorkerOverview';
import { WorkerQueue } from './workshop/line/WorkerQueue';
import { WorkQueueStep } from './workshop/line/WorkQueueStep';
import { WorkStep } from './workshop/line/WorkStep';

const ICON = { wash: Droplets, pack: Package, work: Shirt } as const;

/** Avval navbati bor bosqich, so'ng ish ketayotgani; hammasi bo'sh bo'lsa — birinchisi. */
const firstStep = <T extends { step: WorkshopLineStep }>(options: T[]): T | undefined =>
  options.find((o) => o.step.waiting > 0) ?? options.find((o) => o.step.active > 0) ?? options[0];

/**
 * BO'LIM SAHIFALARI (egasi, 2026-12-15): har bo'limda ASOSIY (ko'rsatkichlar,
 * ofisda `LineOverview`, xodimda `WorkerOverview`), YUVISH, QADOQLASH va qo'shimcha ishi bo'lsa — uning o'zi.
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
  const known = data.map((l) => l.id);
  if (!office && stepKey === ABOUT_STEP) return <AboutPage lineId={line.id} />;
  const hand = !office && hasHand(line);
  if (hand && stepKey === HAND_STEP) return <HandPage line={line} known={known} />;
  const step = line.steps.find((s) => s.key === stepKey);
  if (!step) {
    if (stepKey) return <Navigate to={workshopLinePath(line.id)} replace />;
    return office ? <OverviewPage line={line} known={known} /> : <WorkerOverviewPage line={line} />;
  }
  return (
    <StepPage key={`${line.id}:${step.key}`} line={line} step={step} known={known} office={office} />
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

const stepLabel = (s: WorkshopLineStep, t: (key: string) => string): string =>
  s.kind === 'work' ? (s.name ?? '') : t(`washLines.job.${s.kind}`);

/**
 * Sarlavha — ish nomi, bo'lim esa tavsif gapida. «Nozik buyumlar · Dazmol» va
 * «Faqat parda» rad etildi (egasi, 2026-12-22): nuqta bilan ulash chiroyli emas,
 * tavsif esa bu sahifada nima qilinishini aytmasdi.
 */
type T = (key: string, params?: Record<string, string | number>) => string;
const pageIntro = (line: string | null, text: string, t: T) =>
  line ? `${t('linePage.intro.line', { name: line })} ${text}` : text;

function stepIntro(step: WorkshopLineStep, office: boolean, t: T): string {
  if (office) return t(`linePage.intro.office.${step.kind}`);
  if (step.kind !== 'work') return t(`linePage.intro.${step.kind}`);
  return t(step.leg === 'before_wash' ? 'linePage.intro.beforeWash' : 'linePage.intro.afterWash', {
    kinds: step.kinds.join(', ').toLowerCase(),
  });
}

/** «Asosiy» — bo'limning o'z manzili, bosqich kaliti yo'q. */
const MAIN_STEP = '';

/** Bitta ish qiladigan xodimda «Qo'limda» yo'q: uning sahifasidagi «Yuvilmoqda» shuning o'zi. */
const hasHand = (line: WorkshopLineView) => line.steps.length > 1;

/**
 * Xodimning ishlari telefonda: pastki panelda faqat bo'lim turadi. Kompyuterda
 * ular yon menyuda, shuning uchun takrorlanmaydi. Maket `2026-12-20-sex-3`.
 */
function JobRow({ line, current }: { line: WorkshopLineView; current: string }) {
  const { t } = useTranslation();
  const row = useCenterCurrent<HTMLElement>(current);
  const jobs: { key: string; label: string; count?: number }[] = [
    { key: MAIN_STEP, label: t('nav.workshopOverview') },
    ...(hasHand(line) ? [{ key: HAND_STEP, label: t('linePage.hand'), count: line.hand }] : []),
    ...line.steps.map((s) => ({ key: s.key, label: stepLabel(s, t), count: s.waiting + s.active })),
  ];
  return (
    <nav ref={row} className="flex gap-1.5 overflow-x-auto lg:hidden">
      {jobs.map((job) => (
        <NavLink
          key={job.key}
          to={workshopLinePath(line.id, job.key || undefined)}
          className={cn(
            // Eni yozuviga qarab: teng bo'linsa «Asosiy» bilan beshinchi band ekrandan chiqib ketardi.
            'flex min-w-13 flex-[1_0_auto] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-center text-[13px] leading-tight font-medium',
            job.key === current ? 'bg-foreground text-background dark:bg-white/15 dark:text-foreground' : 'bg-card text-foreground shadow-[var(--shadow-card)]',
          )}
        >
          <span className="line-clamp-2 max-w-24">{job.label}</span>
          {job.count === undefined ? null : <span className="text-xs tabular-nums opacity-80">{job.count}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

const aboutLink = (line: WorkshopLineView, t: T) => ({
  label: t('linePage.about.title'),
  icon: Info,
  outline: true,
  to: workshopLinePath(line.id, ABOUT_STEP),
});

function HandPage({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  const name = lineName(line, t);
  return (
    <div className="space-y-6">
      <PageHeader title={t('linePage.hand')} description={pageIntro(name, t('linePage.intro.hand'), t)} icon={Hand} primary={aboutLink(line, t)} help={(compact) => <WorkerGuideButton now={null} compact={compact} />} />
      <JobRow line={line} current={HAND_STEP} />
      <HandStep line={line} known={known} />
    </div>
  );
}

function WorkerOverviewPage({ line }: { line: WorkshopLineView }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <PageHeader title={lineName(line, t) ?? t('nav.workshopFloor')} description={t('linePage.worker.hint')} icon={Split} primary={aboutLink(line, t)} help={(compact) => <WorkerGuideButton now="first" compact={compact} />} />
      <JobRow line={line} current={MAIN_STEP} />
      <WorkerOverview lineId={line.id} />
    </div>
  );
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
}: {
  line: WorkshopLineView;
  step: WorkshopLineStep;
  known: string[];
  office: boolean;
}) {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const placesPath = `/workshop/places${step.kind === 'pack' ? '?stage=rack' : ''}`;
  const handPath = !office && hasHand(line) ? workshopLinePath(line.id, HAND_STEP) : undefined;
  const name = lineName(line, t);
  // Eski havola: joylar 2026-12-23 da «Joylar» sahifasiga ko'chdi.
  if (params.get('view') === 'locations') return <Navigate to={placesPath} replace />;
  return (
    <div className="space-y-6">
      <PageHeader
        title={stepLabel(step, t)}
        description={pageIntro(name, stepIntro(step, office, t), t)}
        icon={ICON[step.kind]}
        primary={
          step.kind === 'work'
            ? office
              ? null
              : aboutLink(line, t)
            : {
                label: t('nav.workshopPlaces'),
                icon: MapPinned,
                to: placesPath,
                outline: true,
              }
        }
        menu={office || step.kind === 'work' ? undefined : [aboutLink(line, t)]}
        help={(compact) => {
          const glossary = step.kind === 'work' ? undefined : step.kind === 'wash' ? 'washer' : 'packager';
          return (
            <WorkerGuideButton
              compact={compact}
              glossary={glossary}
              now={
                step.kind === 'work'
                  ? 'extraWork'
                  : step.kind === 'pack'
                    ? 'pack'
                    : params.get('tab') === 'washing'
                      ? 'washDone'
                      : 'washStart'
              }
              fallback={glossary ? <StatusGlossaryDialog compact={compact} variant={glossary} /> : null}
            />
          );
        }}
      />
      {office ? null : <JobRow line={line} current={step.key} />}
      {step.kind === 'work' ? (
        office ? (
          <WorkStep lineId={line.id} workKey={step.key.slice('work:'.length)} known={known} />
        ) : (
          <WorkQueueStep
            lineId={line.id}
            workKey={step.key.slice('work:'.length)}
            name={step.name ?? ''}
            known={known}
            handPath={handPath}
            dries={step.leg === 'after_wash'}
          />
        )
      ) : (
        <>
          <IncentiveStrip metrics={[step.kind === 'wash' ? 'washed_area' : 'packed_area']} />
          {office ? (
            <OfficeBoard lineId={line.id} side={step.kind} step={step} />
          ) : (
            <WorkerQueue lineId={line.id} side={step.kind} step={step} handPath={handPath} />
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
