import { Fragment, useMemo, useState } from 'react';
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
import { ItemPathDialog } from '@/components/services/ItemPathDialog';
import { ServiceCategoryDialog } from '@/components/services/ServiceCategoryDialog';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { PolicyOption } from '@/components/services/WashLinePolicyPick';
import { WashLineWorkerDialog } from '@/components/services/WashLineWorkerDialog';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  LOOSE_LINE,
  groupServiceCategories,
  kindPath,
  lineTeam,
  lineWorkers,
  missingWashLineJobs,
  policyConflicts,
  useChangeWashLines,
  useDeleteServiceCategory,
  usePlaceAreas,
  useServiceCatalog,
  useWashLines,
  type LineTeamRow,
  type MultiJobPolicy,
  type PlaceAreasOverview,
  type PlaceStage,
  type ServiceCategory,
  type WashLine,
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

const STEP = 'rounded-md bg-muted px-2 py-1';

/** Yo'ldagi bitta qadam; qo'shimcha ish — qachon qilinishi va kim qilishi bilan. */
function Step({ row, categoryKey, t }: { row: LineTeamRow; categoryKey: string; t: Translate }) {
  if (row.kind === 'job') {
    return <span className={STEP}>{t(`washLines.job.${row.job}`)}</span>;
  }
  const who = row.people.map((w) => w.fullName).join(', ');
  return (
    <span className={STEP}>
      {row.work.name}
      {row.work.optionalKeys.includes(categoryKey) ? (
        <span className="text-muted-foreground">
          {' '}
          {t(row.work.usualKeys?.includes(categoryKey) ? 'serviceAddons.usualShort' : 'washLines.optional')}
        </span>
      ) : null}
      <span className="text-muted-foreground"> · {who || t(`washLines.workFallback.${row.work.leg}`)}</span>
    </span>
  );
}

function Items({
  data,
  lineId,
  t,
  onEditPath,
}: {
  data: WashLinesOverview;
  lineId: string | null;
  t: Translate;
  onEditPath: (key: string) => void;
}) {
  const items = data.categories.filter((c) => c.lineId === lineId);
  if (!items.length) return <p className="text-sm text-muted-foreground">{t('washLines.noCategories')}</p>;
  return (
    <ul className="-my-3 divide-y divide-border/70">
      {items.map((c) => (
        <li key={c.key} data-kind={c.name} className="relative flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-4">
          <span className="flex min-h-9 min-w-0 items-center gap-2.5 max-sm:pr-24 sm:w-48 sm:shrink-0">
            <ServiceArt flat name={c.name} kind={c.kind} size={28} />
            <span className="truncate text-sm font-medium">{c.name}</span>
          </span>
          <ol className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 text-xs">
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
                {row.kind === 'job' && row.job === 'wash' && c.dryingMinutes ? (
                  <>
                    <li aria-hidden className="text-muted-foreground/60">
                      <ChevronRight className="size-3.5" />
                    </li>
                    <li className={STEP}>
                      {t('servicesPage.category.drying')}{' '}
                      <span className="text-muted-foreground">{formatDurationMinutes(c.dryingMinutes, t)}</span>
                    </li>
                  </>
                ) : null}
              </Fragment>
            ))}
          </ol>
          {/* Yo'l — pasportda ochiladi; Xizmatlarga sakrash yo'q. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 max-sm:absolute max-sm:right-0 max-sm:top-2"
            onClick={() => onEditPath(c.key)}
          >
            <Pencil className="size-3.5" />
            {t('washLines.editPath')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Bo'limning ko'p vazifa siyosati — pasport «Xodimlar» ichida.
 * Xodim dialogidagi checkbox qatorlari (JobRow) bilan bir uslub.
 */
function LinePolicy({ data, line, t }: { data: WashLinesOverview; line: WashLine; t: Translate }) {
  const change = useChangeWashLines();
  const policy = line.multiJobPolicy ?? null;
  const company = data.defaultWorkPolicy ?? 'anyone';
  const categoryKeys = data.categories.filter((c) => c.lineId === line.id).map((c) => c.key);
  const setPolicy = (next: MultiJobPolicy | null) =>
    change.mutate({
      kind: 'save',
      id: line.id,
      name: line.name,
      categoryKeys,
      multiJobPolicy: next,
    });
  const companyHint = company === 'separate' ? t('washLines.policySeparate') : t('washLines.policyAnyone');

  return (
    <fieldset className="mb-5 space-y-1" role="radiogroup" aria-label={t('washLines.linePolicyHint')}>
      <p className="mb-1.5 text-sm text-muted-foreground">{t('washLines.linePolicyHint')}</p>
      <PolicyOption
        label={t('washLines.policyDefault')}
        hint={companyHint}
        checked={policy === null}
        disabled={change.isPending}
        onChange={() => setPolicy(null)}
      />
      <PolicyOption
        label={t('washLines.policySeparate')}
        hint={t('washLines.policySeparateHint')}
        checked={policy === 'separate'}
        disabled={change.isPending}
        onChange={() => setPolicy('separate')}
      />
      <PolicyOption
        label={t('washLines.policyAnyone')}
        hint={t('washLines.policyAnyoneHint')}
        checked={policy === 'anyone'}
        disabled={change.isPending}
        onChange={() => setPolicy('anyone')}
      />
    </fieldset>
  );
}

function Staff({ data, lineId, onPick, t }: { data: WashLinesOverview; lineId: string | null; onPick: (id: string) => void; t: Translate }) {
  const workers = lineWorkers(data, lineId);
  if (!workers.length) return <p className="text-sm text-muted-foreground">{t('washLines.nobody')}</p>;
  const rows = lineTeam(data, lineId);
  return (
    <ul className="-mx-2 -my-1">
      {workers.map((w) => {
        const team = rows.filter((r) => r.people.some((p) => p.id === w.id));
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
                  {team.map((r) => (r.kind === 'job' ? t(`washLines.job.${r.job}`) : r.work.name)).join(', ')}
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
 * Bo'lim pasporti — shu bo'limning bitta sozlash joyi (egasi, 2026-12-17):
 * buyumlar + yo'l (joyida tahrir), jamoa + siyosat, joylar.
 * Qo'shimcha ish buyum turi qatorida: «Dazmol» — pardada, yostiqda emas.
 * Rad etilgan (2026-12-10): hamma bo'lim bitta sahifada; bo'lim yo'li («ish
 * oqimi»); (2026-12-16) yo'l uchun Xizmatlarga sakrash — egasi pasportda
 * qolishni xohlaydi.
 */
export function WashLinePage() {
  const { t } = useTranslation();
  const { lineId = '' } = useParams();
  const navigate = useNavigate();
  const { data, isError, refetch } = useWashLines();
  const { data: areas } = usePlaceAreas();
  const { data: catalog } = useServiceCatalog();
  const categories = useMemo(() => groupServiceCategories(catalog ?? []), [catalog]);
  const change = useChangeWashLines();
  const deleteCategory = useDeleteServiceCategory();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [workerId, setWorkerId] = useState<string | null>(null);
  const [fullCategory, setFullCategory] = useState<ServiceCategory | null>(null);
  const [pathCategory, setPathCategory] = useState<ServiceCategory | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<ServiceCategory | null>(null);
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
  const conflicts = id ? policyConflicts(data, id) : [];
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
            <Button variant="outline" className="phone-icon" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              <span>{t('common.actions.edit')}</span>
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
          <Items
            data={data}
            lineId={id}
            t={t}
            onEditPath={(key) => {
              const cat = categories.find((c) => c.key === key);
              if (cat) setPathCategory(cat);
            }}
          />
        </DetailSection>
        <DetailSection icon={Users} title={t('washLines.staff')} description={t('washLines.staffHint')}>
          {line ? <LinePolicy data={data} line={line} t={t} /> : null}
          {conflicts.length ? (
            <InfoCallout tone="warning" className="mb-4">
              {t('washLines.policyConflict', { names: conflicts.map((w) => w.fullName).join(', ') })}
            </InfoCallout>
          ) : null}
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
      {pathCategory ? (
        <ItemPathDialog
          category={pathCategory}
          onClose={() => setPathCategory(null)}
          onFull={() => {
            setFullCategory(pathCategory);
            setPathCategory(null);
          }}
        />
      ) : null}
      {fullCategory ? (
        <ServiceCategoryDialog
          category={fullCategory}
          onClose={() => setFullCategory(null)}
          onDelete={() => {
            setCategoryToDelete(fullCategory);
            setFullCategory(null);
          }}
        />
      ) : null}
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
      <ConfirmDialog
        open={!!categoryToDelete}
        onOpenChange={(open) => !open && setCategoryToDelete(null)}
        title={t('servicesPage.category.deleteTitle')}
        description={t('servicesPage.category.deleteText', {
          name: categoryToDelete?.name ?? '',
          count: categoryToDelete?.types.length ?? 0,
        })}
        onConfirm={() =>
          categoryToDelete &&
          deleteCategory.mutate(categoryToDelete.key, { onSuccess: () => setCategoryToDelete(null) })
        }
        isLoading={deleteCategory.isPending}
      />
    </div>
  );
}
