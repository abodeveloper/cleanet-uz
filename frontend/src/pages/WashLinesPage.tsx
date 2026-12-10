import { useState } from 'react';
import { Pencil, Plus, Split } from 'lucide-react';
import { ConfirmDialog, EmptyState, IconActionButton, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { WashLineDialog } from '@/components/services/WashLineDialog';
import { WashLineWorkerDialog } from '@/components/services/WashLineWorkerDialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  lineTeam,
  missingWashLineJobs,
  useChangeWashLines,
  usePlaceAreas,
  useWashLines,
  type PlaceAreasOverview,
  type PlaceStage,
  type WashLine,
  type WashLinesOverview,
} from '@/modules/services';

const PLACE_STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];

/**
 * Bo'lim har bosqichda qayerga qo'yadi — o'zgartirish bo'lim oynasida,
 * bu yerda faqat ko'rinadi (avval faqat «Sexdagi joylar» kartasida edi).
 * Serverdagi qoida bilan bir xil (`areasForLine`): o'chirilgan joy
 * ishlatilmaydi, hech biri qolmasa — «Umumiy».
 */
function LinePlaces({ lineId, areas }: { lineId: string; areas: PlaceAreasOverview }) {
  const { t } = useTranslation();
  const line = areas.lines.find((l) => l.id === lineId);
  if (!line) return null;
  return (
    <dl className="grid gap-3 sm:grid-cols-3">
      {PLACE_STAGES.map((stage) => {
        const ids = [line.places[stage]].flat();
        const all = areas.stages[stage];
        const nameOf = (id: string) => {
          const area = all.find((a) => a.id === id);
          return area?.isDefault ? t(`placeAreas.defaultName.${stage}`) : (area?.name ?? '');
        };
        const picked = ids.map((id) => all.find((a) => a.id === id)).filter((a) => a !== undefined);
        const used = picked.filter((a) => a.active);
        const off = picked.filter((a) => !a.active);
        const shown = used.length ? used : all.filter((a) => a.id === DEFAULT_AREA_ID);
        const notAsked = ids.includes(AREA_NOT_ASKED) || (shown.length > 0 && shown.every((a) => a.mode === 'off'));
        return (
          <div key={stage} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{t(`placeAreas.stages.${stage}`)}</dt>
            <dd className="mt-0.5 text-sm">
              {notAsked ? (
                <span className="text-muted-foreground">{t('placeAreas.notAsked')}</span>
              ) : (
                shown.map((a) => nameOf(a.id)).join(', ')
              )}
              {!notAsked && off.length ? (
                <span className="text-muted-foreground">
                  {' · '}
                  {off.map((a) => `${nameOf(a.id)} (${t('placeAreas.offShort')})`).join(', ')}
                </span>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/**
 * Bo'limda kim nima qiladi. Avval sahifa pastida ikki alohida ro'yxat edi
 * («Qo'shimcha ishlar» va «Xodimlar»): «Umid dazmol qiladi» ikkalasida
 * takrorlanardi, bo'limda kim ishlashini topish uchun ro'yxatni bo'lim nomi
 * bo'yicha ko'zdan kechirish kerak edi (egasi, 2026-12-10: «hammasi chalkash»).
 */
function LineTeam({ data, lineId, onPick }: { data: WashLinesOverview; lineId: string | null; onPick: (id: string) => void }) {
  const { t } = useTranslation();
  const here = new Set(data.categories.filter((c) => c.lineId === lineId).map((c) => c.key));
  return (
    <div>
      <p className="text-xs text-muted-foreground">{t('washLines.team')}</p>
      <dl className="mt-1.5 grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm sm:grid-cols-3">
        {lineTeam(data, lineId).map((row) => {
          const key = row.kind === 'job' ? row.job : row.work.key;
          const kinds =
            row.kind === 'work'
              ? data.categories.filter((c) => here.has(c.key) && row.work.categoryKeys.includes(c.key)).map((c) => c.name)
              : [];
          const empty =
            row.kind === 'job'
              ? t('washLines.nobody')
              : row.assigned.length
                ? t('washLines.workElsewhere', { names: row.assigned.map((w) => w.fullName).join(', ') })
                : t(`washLines.workFallback.${row.work.leg}`);
          return (
            <div key={key} className="contents" data-team={key}>
              <dt>
                {row.kind === 'job' ? t(`washLines.job.${row.job}`) : row.work.name}
                {kinds.length ? <span className="text-muted-foreground"> · {kinds.join(', ')}</span> : null}
              </dt>
              <dd className="min-w-0 sm:col-span-2">
                {row.people.length ? (
                  row.people.map((w, i) => (
                    <span key={w.id}>
                      {i ? ', ' : null}
                      <button
                        type="button"
                        onClick={() => onPick(w.id)}
                        className="rounded-sm text-left underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        {w.fullName}
                      </button>
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground">{empty}</span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function Categories({ items }: { items: WashLinesOverview['categories'] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-3">
      {items.map((c) => (
        <li key={c.key} className="flex items-center gap-2 text-sm">
          <ServiceArt flat name={c.name} kind={c.kind} size={32} />
          {c.name}
        </li>
      ))}
    </ul>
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
            {data.lines.map((line) => {
              const items = data.categories.filter((c) => c.lineId === line.id);
              const missing = missingWashLineJobs(data, line.id);
              return (
                <Card key={line.id} data-line={line.name}>
                  <div className="flex items-center gap-3 p-4">
                    <h2 className="min-w-0 flex-1 truncate text-base font-semibold">{line.name}</h2>
                    <IconActionButton label={t('washLines.editTitle')} className="-mr-2 text-muted-foreground" onClick={() => setEditing({ line })}>
                      <Pencil className="size-4" />
                    </IconActionButton>
                  </div>
                  <div className="space-y-3 border-t border-border/70 p-4">
                    {items.length ? (
                      <Categories items={items} />
                    ) : (
                      <p className="text-sm text-muted-foreground">{t('washLines.noCategories')}</p>
                    )}
                    {areas ? <LinePlaces lineId={line.id} areas={areas} /> : null}
                    <LineTeam data={data} lineId={line.id} onPick={setWorkerId} />
                    {missing.map((job) => (
                      <InfoCallout key={job} tone="warning">
                        {t(`washLines.missing.${job}`)}
                      </InfoCallout>
                    ))}
                  </div>
                </Card>
              );
            })}
            {loose.length || !data.lines.length ? (
              <Card data-line="">
                <div className="p-4">
                  <h2 className="text-base font-semibold">{t(data.lines.length ? 'washLines.loose' : 'washLines.single')}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{t('washLines.looseHint')}</p>
                </div>
                <div className="space-y-3 border-t border-border/70 p-4">
                  {loose.length ? <Categories items={loose} /> : null}
                  <LineTeam data={data} lineId={null} onPick={setWorkerId} />
                </div>
              </Card>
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
