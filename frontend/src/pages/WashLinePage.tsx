import { Fragment, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, MapPin, Pencil, Plus, Shirt, Split, Users } from 'lucide-react';
import {
  ConfirmDialog,
  DetailFacts,
  DetailHeader,
  DetailLayout,
  DetailSection,
  EmptyState,
  InfoCallout,
  LoadingState,
} from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ItemPathDialog } from '@/components/services/ItemPathDialog';
import { ServiceCategoryDialog } from '@/components/services/ServiceCategoryDialog';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { PolicyOption } from '@/components/services/WashLinePolicyPick';
import { AddLineWorkerDialog, LineStaff } from '@/components/services/LineStaff';
import { JOB_CHIP } from '@/components/services/job-tone';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import {
  ALL_LINES,
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  LOOSE_LINE,
  groupServiceCategories,
  kindPath,
  lineWorkers,
  missingWashLineJobs,
  policyConflicts,
  useChangeWashLines,
  useSetDefaultPolicy,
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
  // Bo'limda o'chirilgan bo'lsa ham quriydigan buyumda «Umumiy» joyi ixtiyoriy so'raladi (`dryingAreasFor`).
  if (stage === 'drying' && ids.includes(AREA_NOT_ASKED) && all.some((a) => a.isDefault && a.mode !== 'off')) {
    return <span className="text-muted-foreground">{t('placeAreas.optionalDrying')}</span>;
  }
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

const STEP = 'inline-block rounded-md px-2 py-1 font-medium';
const DRY = 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300';

/** Yo'ldagi bitta qadam; qo'shimcha ish — qachon qilinishi va kim qilishi bilan. */
function Step({ row, categoryKey, t }: { row: LineTeamRow; categoryKey: string; t: Translate }) {
  if (row.kind === 'job') {
    return <span className={cn(STEP, JOB_CHIP[row.job])}>{t(`washLines.job.${row.job}`)}</span>;
  }
  const who = row.people.map((w) => w.fullName).join(', ');
  return (
    <span className={cn(STEP, JOB_CHIP.work)}>
      {row.work.name}
      {row.work.optionalKeys.includes(categoryKey) ? (
        <span className="font-normal opacity-80">
          {' '}
          {t(row.work.usualKeys?.includes(categoryKey) ? 'serviceAddons.usualShort' : 'washLines.optional')}
        </span>
      ) : null}
      <span className="font-normal opacity-80"> · {who || t(`washLines.workFallback.${row.work.leg}`)}</span>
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
        // Nom va «Yo‘l» tepada, yo‘l pastda: yonma-yon turganda bo‘lim
        // sahifasining tor ustunida qadamlar har qatorga bittadan tushardi.
        <li key={c.key} data-kind={c.name} className="relative space-y-2 py-3">
          <span className="flex min-h-9 min-w-0 items-center gap-2.5 pr-24">
            <ServiceArt flat name={c.name} kind={c.kind} size={28} />
            <span className="truncate text-sm font-semibold">{c.name}</span>
          </span>
          <ol className="flex min-w-0 flex-wrap items-center gap-1.5 pl-[38px] text-xs">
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
                    <li className={cn(STEP, DRY)}>
                      {t('servicesPage.category.drying')}{' '}
                      <span className="ml-1 font-normal opacity-80">{formatDurationMinutes(c.dryingMinutes, t)}</span>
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
            className="absolute right-0 top-3"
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
 * «Bitta xodim ham yuvib, ham qadoqlay oladimi?» — faqat bo‘limda, ikki
 * variant (egasi, 2026-12-21). Korxona darajasidagi «Vazifalar taqsimoti» va
 * «Korxona sozlamasi» varianti olib tashlandi: bir savol ikki joyda edi.
 * Bo‘lim o‘zi tanlamagan bo‘lsa (`null`), serverdagidek korxona qiymati
 * amalda — u belgilangan holda ko‘rinadi, bosilsa bo‘limga yoziladi.
 * Bo‘lim ochilmagan korxonada («Bitta navbat», `line` yo‘q) — korxona
 * qiymatiga yoziladi: aks holda u savolni hech qayerda o‘zgartirib bo‘lmasdi.
 */
function LinePolicy({ data, line, t }: { data: WashLinesOverview; line: WashLine | null; t: Translate }) {
  const change = useChangeWashLines();
  const setDefault = useSetDefaultPolicy();
  const policy = line?.multiJobPolicy ?? data.defaultWorkPolicy ?? 'anyone';
  const categoryKeys = line ? data.categories.filter((c) => c.lineId === line.id).map((c) => c.key) : [];
  const setPolicy = (next: MultiJobPolicy) =>
    line
      ? change.mutate({ kind: 'save', id: line.id, name: line.name, categoryKeys, multiJobPolicy: next })
      : setDefault.mutate(next);
  const pending = change.isPending || setDefault.isPending;
  const question = t(line ? 'washLines.linePolicyHint' : 'washLines.companyPolicyHint');
  return (
    <fieldset className="mb-5 space-y-2 rounded-xl bg-muted/40 p-3" role="radiogroup" aria-label={question}>
      <p className="text-sm font-semibold">{question}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <PolicyOption
          label={t('washLines.policySeparate')}
          hint={t('washLines.policySeparateHint')}
          checked={policy === 'separate'}
          disabled={pending}
          onChange={() => setPolicy('separate')}
        />
        <PolicyOption
          label={t('washLines.policyAnyone')}
          hint={t('washLines.policyAnyoneHint')}
          checked={policy === 'anyone'}
          disabled={pending}
          onChange={() => setPolicy('anyone')}
        />
      </div>
    </fieldset>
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
  const [adding, setAdding] = useState(false);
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
  const conflicts = id ? policyConflicts(data, id) : data.lines.length ? [] : policyConflicts(data, ALL_LINES);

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
        <DetailSection
          icon={Users}
          title={t('washLines.staff')}
          description={t('washLines.staffHint')}
          action={
            <Button type="button" variant="outline" size="sm" onClick={() => setAdding(true)}>
              <Plus className="size-4" />
              {t('washLines.addWorker')}
            </Button>
          }
        >
          {line || !data.lines.length ? <LinePolicy data={data} line={line ?? null} t={t} /> : null}
          {conflicts.length ? (
            <InfoCallout tone="warning" className="mb-4">
              {t('washLines.policyConflict', { names: conflicts.map((w) => w.fullName).join(', ') })}
            </InfoCallout>
          ) : null}
          <LineStaff data={data} lineId={id} />
          {line && people ? <p className="mt-4 text-sm text-muted-foreground">{t('washLines.staffLeaves')}</p> : null}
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
      {adding ? <AddLineWorkerDialog data={data} lineId={id} onClose={() => setAdding(false)} /> : null}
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
