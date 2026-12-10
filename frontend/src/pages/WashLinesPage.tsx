import { Fragment, useState, type ReactNode } from 'react';
import { ChevronRight, Pencil, Plus, Split } from 'lucide-react';
import { ConfirmDialog, EmptyState, IconActionButton, InfoCallout, LoadingState, PageHeader, UserAvatar } from '@/components/common';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { WashLineWorkerDialog } from '@/components/services/WashLineWorkerDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  lineTeam,
  missingWashLineJobs,
  useChangeWashLines,
  usePlaceAreas,
  useWashLines,
  type LineTeamRow,
  type PlaceAreasOverview,
  type PlaceStage,
  type WashLine,
  type WashLinesOverview,
} from '@/modules/services';

type Translate = ReturnType<typeof useTranslation>['t'];

/**
 * Bo'lim shu bosqichda qayerga qo'yadi — o'zgartirish bo'lim oynasida, bu
 * yerda faqat ko'rinadi. Serverdagi qoida bilan bir xil (`areasForLine`):
 * o'chirilgan joy ishlatilmaydi, hech biri qolmasa — «Umumiy».
 * `lineId: null` — bo'limsiz buyumlar, ular «Umumiy» joyga tushadi.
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

function People({ row, onPick, t }: { row: LineTeamRow; onPick: (id: string) => void; t: Translate }) {
  if (!row.people.length) {
    const text =
      row.kind === 'job'
        ? t('washLines.nobody')
        : row.assigned.length
          ? t('washLines.workElsewhere', { names: row.assigned.map((w) => w.fullName).join(', ') })
          : t(`washLines.workFallback.${row.work.leg}`);
    return <span className="text-muted-foreground">{text}</span>;
  }
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1.5 @4xl:flex-col">
      {row.people.map((w) => (
        <button
          key={w.id}
          type="button"
          onClick={() => onPick(w.id)}
          className="flex min-w-0 items-center gap-1.5 rounded-md text-left transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <UserAvatar fullName={w.fullName} className="size-6 shrink-0" fallbackClassName="text-[11px]" />
          <span className="min-w-0 break-words">{w.fullName}</span>
        </button>
      ))}
    </span>
  );
}

type Step = { key: string; label: ReactNode; value: ReactNode; place: boolean };

/**
 * Bo'lim kartasi — buyum sexda o'tadigan yo'l: qabul joyi → yuvishdan
 * oldingi ishlar → yuvish → quritish joyi → keyingi ishlar → qadoqlash →
 * javon. Kulrang qadam — joy, oq — odamlar; ismga bosilsa xodim oynasi.
 * Qo'shimcha ish shu yo'lning bir qadami, alohida ro'yxat emas.
 * Rad etilgan (egasi, 2026-12-10): pastdagi «Qo'shimcha ishlar» va «Xodimlar»
 * ro'yxatlari (bir fakt ikki joyda) va karta ichida yorliq/qiymat qatorlari
 * («matnlar uyumi», «dizayn yoqmayabdi»).
 */
function LineFlow({
  data,
  areas,
  lineId,
  onPick,
}: {
  data: WashLinesOverview;
  areas: PlaceAreasOverview | undefined;
  lineId: string | null;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const here = new Set(data.categories.filter((c) => c.lineId === lineId).map((c) => c.key));
  const place = (stage: PlaceStage): Step[] =>
    areas
      ? [{ key: stage, place: true, label: t(`placeAreas.stages.${stage}`), value: <PlaceValue areas={areas} lineId={lineId} stage={stage} t={t} /> }]
      : [];
  const team = lineTeam(data, lineId).map(
    (row): Step => {
      const kinds =
        row.kind === 'work'
          ? data.categories.filter((c) => here.has(c.key) && row.work.categoryKeys.includes(c.key)).map((c) => c.name)
          : [];
      return {
        key: row.kind === 'job' ? row.job : `work-${row.work.key}`,
        place: false,
        label: (
          <>
            {row.kind === 'job' ? t(`washLines.job.${row.job}`) : row.work.name}
            {kinds.length ? <span className="font-normal text-muted-foreground"> · {kinds.join(', ')}</span> : null}
          </>
        ),
        value: <People row={row} onPick={onPick} t={t} />,
      };
    },
  );
  const wash = team.findIndex((s) => s.key === 'wash');
  const steps = [...place('intake'), ...team.slice(0, wash + 1), ...place('drying'), ...team.slice(wash + 1), ...place('rack')];
  return (
    <ol className="flex flex-col gap-1 @4xl:flex-row @4xl:items-stretch">
      {steps.map((s, i) => (
        <Fragment key={s.key}>
          {i ? (
            <li aria-hidden className="flex items-center justify-center text-muted-foreground/60">
              <ChevronRight className="size-4 rotate-90 @4xl:rotate-0" />
            </li>
          ) : null}
          <li
            data-step={s.key}
            className={cn(
              'flex min-w-0 gap-3 rounded-lg px-3 py-2.5 text-sm @4xl:flex-1 @4xl:flex-col @4xl:gap-1.5',
              s.place ? 'bg-muted/70' : 'border border-border/70 bg-card',
            )}
          >
            <span className="w-28 shrink-0 font-medium @4xl:w-auto">{s.label}</span>
            <span className="min-w-0 flex-1">{s.value}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}

function LineCard({
  data,
  areas,
  lineId,
  title,
  hint,
  onEdit,
  onPick,
}: {
  data: WashLinesOverview;
  areas: PlaceAreasOverview | undefined;
  lineId: string | null;
  title: string;
  hint?: string;
  onEdit?: () => void;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation();
  const items = data.categories.filter((c) => c.lineId === lineId);
  const people = new Set(lineTeam(data, lineId).flatMap((r) => r.people.map((w) => w.id))).size;
  const missing = lineId ? missingWashLineJobs(data, lineId) : [];
  return (
    <Card data-line={lineId ? title : ''} className="@container space-y-4 p-4">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <h2 className="truncate text-base font-semibold">{title}</h2>
          <span className="text-sm text-muted-foreground">{hint ?? t('washLines.summary', { items: items.length, people })}</span>
        </div>
        {onEdit ? (
          <IconActionButton label={t('washLines.editTitle')} className="-mr-2 text-muted-foreground" onClick={onEdit}>
            <Pencil className="size-4" />
          </IconActionButton>
        ) : null}
      </div>
      {items.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((c) => (
            <li key={c.key}>
              <Badge variant="outline" className="font-normal">
                {c.name}
              </Badge>
            </li>
          ))}
        </ul>
      ) : lineId ? (
        <p className="text-sm text-muted-foreground">{t('washLines.noCategories')}</p>
      ) : null}
      <LineFlow data={data} areas={areas} lineId={lineId} onPick={onPick} />
      {missing.map((job) => (
        <InfoCallout key={job} tone="warning">
          {t(`washLines.missing.${job}`)}
        </InfoCallout>
      ))}
    </Card>
  );
}

/**
 * Yuvish bo'limlari: har bo'lim kartasi o'zi haqidagi hamma narsani aytadi —
 * qaysi buyum boradi, qayerga qo'yiladi va kim nima ish qiladi.
 */
export function WashLinesPage() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWashLines();
  const { data: areas } = usePlaceAreas();
  const change = useChangeWashLines();
  const [editing, setEditing] = useState<{ line: WashLine | null } | null>(null);
  const [workerId, setWorkerId] = useState<string | null>(null);
  const [removing, setRemoving] = useState<WashLine | null>(null);
  const worker = data?.workers.find((w) => w.id === workerId);
  const loose = data?.categories.filter((c) => !c.lineId) ?? [];
  const add = (
    <Button onClick={() => setEditing({ line: null })}>
      <Plus size={16} />
      {t('washLines.add')}
    </Button>
  );

  return (
    <div className="space-y-6">
      <PageHeader title={t('washLines.title')} description={t('washLines.description')} icon={Split} action={data?.lines.length ? add : undefined} />
      {isError && !data ? (
        <EmptyState title={t('washLines.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
      ) : !data ? (
        <LoadingState />
      ) : (
        <>
          <section className="space-y-4">
            {data.lines.length ? null : <EmptyState title={t('washLines.empty')} description={t('washLines.emptyHint')} action={add} />}
            {data.lines.map((line) => (
              <LineCard
                key={line.id}
                data={data}
                areas={areas}
                lineId={line.id}
                title={line.name}
                onEdit={() => setEditing({ line })}
                onPick={setWorkerId}
              />
            ))}
            {loose.length || !data.lines.length ? (
              <LineCard
                data={data}
                areas={areas}
                lineId={null}
                title={t(data.lines.length ? 'washLines.loose' : 'washLines.single')}
                hint={t('washLines.looseHint')}
                onPick={setWorkerId}
              />
            ) : null}
          </section>
        </>
      )}
      {data && editing ? (
        <WashLineDialog
          data={data}
          line={editing.line}
          onClose={() => setEditing(null)}
          onDelete={() => {
            setRemoving(editing.line);
            setEditing(null);
          }}
        />
      ) : null}
      {data && worker ? <WashLineWorkerDialog data={data} worker={worker} onClose={() => setWorkerId(null)} /> : null}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('washLines.deleteTitle')}
        description={t('washLines.deleteText', { name: removing?.name ?? '' })}
        onConfirm={() => removing && change.mutate({ kind: 'remove', id: removing.id }, { onSuccess: () => setRemoving(null) })}
        isLoading={change.isPending}
      />
    </div>
  );
}
