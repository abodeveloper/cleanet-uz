import { Fragment, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, MapPin, Pencil, Shirt, Split, Users } from 'lucide-react';
import {
  ConfirmDialog,
  DetailFacts,
  DetailHeader,
  DetailLayout,
  DetailSection,
  EmptyState,
  InfoCallout,
  LoadingState,
  UserAvatar,
} from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { WashLineWorkerDialog } from '@/components/services/WashLineWorkerDialog';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  LOOSE_LINE,
  kindPath,
  lineWorkers,
  missingWashLineJobs,
  useChangeWashLines,
  usePlaceAreas,
  useWashLines,
  type LineTeamRow,
  type PlaceAreasOverview,
  type PlaceStage,
  type WashLinesOverview,
} from '@/modules/services';

type Translate = ReturnType<typeof useTranslation>['t'];

const PLACE_STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];

/**
 * Bo'lim shu bosqichda qayerga qo'yadi — o'zgartirish bo'lim oynasida.
 * Serverdagi qoida bilan bir xil (`areasForLine`): o'chirilgan joy
 * ishlatilmaydi, hech biri qolmasa — «Umumiy». Bo'limsiz buyumlar — «Umumiy».
 */
function PlaceValue({ areas, lineId, stage, t }: { areas: PlaceAreasOverview; lineId: string | null; stage: PlaceStage; t: Translate }) {
  const line = areas.lines.find((l) => l.id === lineId);
  const ids = line ? [line.places[stage]].flat() : [DEFAULT_AREA_ID];
  const all = areas.stages[stage];
  const nameOf = (id: string) => {
    const area = all.find((a) => a.id === id);
    return area?.isDefault ? t(`placeAreas.defaultName.${stage}`) : (area?.name ?? '');
  };
  const picked = ids.map((id) => all.find((a) => a.id === id)).filter((a) => a !== undefined);
  const used = picked.filter((a) => a.active);
  const off = picked.filter((a) => !a.active);
  const shown = used.length ? used : all.filter((a) => a.id === DEFAULT_AREA_ID);
  if (ids.includes(AREA_NOT_ASKED) || (shown.length > 0 && shown.every((a) => a.mode === 'off'))) {
    return <span className="text-muted-foreground">{t('placeAreas.notAsked')}</span>;
  }
  return (
    <>
      {shown.map((a) => nameOf(a.id)).join(', ')}
      {off.length ? (
        <span className="text-muted-foreground">
          {' · '}
          {off.map((a) => `${nameOf(a.id)} (${t('placeAreas.offShort')})`).join(', ')}
        </span>
      ) : null}
    </>
  );
}

/** Yo'ldagi bitta qadam: yuvish/qadoqlash — kulrang, qo'shimcha ish — kim qilishi bilan. */
function Step({ row, categoryKey, t }: { row: LineTeamRow; categoryKey: string; t: Translate }) {
  if (row.kind === 'job') {
    return <span className="rounded-md bg-muted px-2 py-1">{t(`washLines.job.${row.job}`)}</span>;
  }
  // Bo'limda biriktirilgan odam bo'lmasa, server ishni biriktirilganlarning
  // hammasiga ko'rsatadi; hech kim bo'lmasa — yuvuvchi/qadoqlovchiga.
  const who = (row.people.length ? row.people : row.assigned).map((w) => w.fullName).join(', ');
  return (
    <span className="rounded-md border border-border px-2 py-1">
      <span className="font-medium">{row.work.name}</span>
      {row.work.optionalKeys.includes(categoryKey) ? (
        <span className="text-muted-foreground"> ({t('washLines.optional')})</span>
      ) : null}
      <span className="text-muted-foreground"> · {who || t(`washLines.workFallback.${row.work.leg}`)}</span>
    </span>
  );
}

function Items({ data, lineId, t }: { data: WashLinesOverview; lineId: string | null; t: Translate }) {
  const items = data.categories.filter((c) => c.lineId === lineId);
  if (!items.length) return <p className="text-sm text-muted-foreground">{t('washLines.noCategories')}</p>;
  return (
    <ul className="-my-3 divide-y divide-border/70">
      {items.map((c) => (
        <li key={c.key} data-kind={c.name} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
          <span className="flex min-w-0 items-center gap-2.5 sm:w-48 sm:shrink-0">
            <ServiceArt flat name={c.name} kind={c.kind} size={28} />
            <span className="truncate text-sm font-medium">{c.name}</span>
          </span>
          <ol className="flex flex-wrap items-center gap-1.5 text-xs">
            {kindPath(data, lineId, c.key).map((row, i) => (
              <Fragment key={row.kind === 'job' ? row.job : row.work.key}>
                {i ? (
                  <li aria-hidden className="text-muted-foreground/60">
                    <ChevronRight className="size-3.5" />
                  </li>
                ) : null}
                <li>
                  <Step row={row} categoryKey={c.key} t={t} />
                </li>
              </Fragment>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}

function Staff({ data, lineId, onPick, t }: { data: WashLinesOverview; lineId: string | null; onPick: (id: string) => void; t: Translate }) {
  const workers = lineWorkers(data, lineId);
  if (!workers.length) return <p className="text-sm text-muted-foreground">{t('washLines.nobody')}</p>;
  const here = new Set(data.categories.filter((c) => c.lineId === lineId).map((c) => c.key));
  return (
    <ul className="-mx-2 -my-1">
      {workers.map((w) => {
        const jobs = w.both ? (['wash', 'pack'] as const) : ([w.role === 'washer' ? 'wash' : 'pack'] as const);
        const works = data.works.filter((x) => w.works.includes(x.key) && x.categoryKeys.some((k) => here.has(k)));
        return (
          <li key={w.id}>
            <button
              type="button"
              onClick={() => onPick(w.id)}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <UserAvatar fullName={w.fullName} className="size-8 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{w.fullName}</span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[...jobs.map((j) => t(`washLines.job.${j}`)), ...works.map((x) => x.name)].join(', ')}
                  {data.lines.length > 1 && !w.lineIds.length ? ` · ${t('washLines.allLines')}` : null}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Bitta bo'lim sahifasi: buyum turlari — har biri o'z yo'li bilan, joylar va
 * xodimlar. Qo'shimcha ish buyum turi qatorida turadi: u buyum darajasidagi
 * ish («Dazmol» — pardada, yostiqda emas).
 * Rad etilgan (egasi, 2026-12-10): hamma bo'lim bitta sahifada kartalar bilan —
 * avval yorliq/qiymat qatorlari, keyin bo'lim yo'li («ish oqimi»): ikkinchisida
 * dazmol bo'limdagi hamma buyumning qadamidek ko'rinardi.
 */
export function WashLinePage() {
  const { t } = useTranslation();
  const { lineId = '' } = useParams();
  const navigate = useNavigate();
  const { data, isError, refetch } = useWashLines();
  const { data: areas } = usePlaceAreas();
  const change = useChangeWashLines();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [workerId, setWorkerId] = useState<string | null>(null);
  const back = { to: '/workshop/lines', label: t('washLines.title') };

  if (isError && !data) {
    return <EmptyState title={t('washLines.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const loose = lineId === LOOSE_LINE;
  const line = data.lines.find((l) => l.id === lineId);
  if (!loose && !line) {
    return (
      <EmptyState
        scene="notFound"
        title={t('washLines.notFound')}
        action={
          <Button asChild variant="outline">
            <Link to={back.to}>{back.label}</Link>
          </Button>
        }
      />
    );
  }
  const id = line?.id ?? null;
  const items = data.categories.filter((c) => c.lineId === id).length;
  const people = lineWorkers(data, id).length;
  const worker = data.workers.find((w) => w.id === workerId);

  return (
    <div className="space-y-6">
      <DetailHeader
        back={back}
        icon={Split}
        title={line?.name ?? t(data.lines.length ? 'washLines.loose' : 'washLines.single')}
        description={line ? t('washLines.summary', { items, people }) : t('washLines.looseHint')}
        actions={
          line ? (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              {t('common.actions.edit')}
            </Button>
          ) : undefined
        }
      />
      {id
        ? missingWashLineJobs(data, id).map((job) => (
            <InfoCallout key={job} tone="warning">
              {t(`washLines.missing.${job}`)}
            </InfoCallout>
          ))
        : null}
      <DetailLayout
        aside={
          areas ? (
            <DetailSection icon={MapPin} title={t('washLines.places')} description={line ? t('washLines.placesHint') : undefined}>
              <DetailFacts
                rows={PLACE_STAGES.map((stage) => ({
                  label: t(`placeAreas.stages.${stage}`),
                  value: <PlaceValue areas={areas} lineId={id} stage={stage} t={t} />,
                }))}
              />
            </DetailSection>
          ) : null
        }
      >
        <DetailSection icon={Shirt} title={t('washLines.items')} description={t('washLines.itemsHint')}>
          <Items data={data} lineId={id} t={t} />
        </DetailSection>
        <DetailSection icon={Users} title={t('washLines.staff')} description={t('washLines.staffHint')}>
          <Staff data={data} lineId={id} onPick={setWorkerId} t={t} />
        </DetailSection>
      </DetailLayout>
      {line && editing ? (
        <WashLineDialog
          data={data}
          line={line}
          onClose={() => setEditing(false)}
          onDelete={() => {
            setEditing(false);
            setRemoving(true);
          }}
        />
      ) : null}
      {worker ? <WashLineWorkerDialog data={data} worker={worker} onClose={() => setWorkerId(null)} /> : null}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={t('washLines.deleteTitle')}
        description={t('washLines.deleteText', { name: line?.name ?? '' })}
        onConfirm={() =>
          line && change.mutate({ kind: 'remove', id: line.id }, { onSuccess: () => navigate(back.to, { replace: true }) })
        }
        isLoading={change.isPending}
      />
    </div>
  );
}
