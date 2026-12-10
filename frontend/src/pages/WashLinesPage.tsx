import { useState } from 'react';
import { ChevronRight, Pencil, Plus, Split } from 'lucide-react';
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
 * Yuvish bo'limlari — ikki savol bitta sahifada: qaysi buyum qayerga boradi
 * va kim qayerda nima ish qiladi.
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
                    {missing.map((job) => (
                      <InfoCallout key={job} tone="warning">
                        {t(`washLines.missing.${job}`)}
                      </InfoCallout>
                    ))}
                  </div>
                </Card>
              );
            })}
            {data.lines.length && loose.length ? (
              <Card data-line="">
                <div className="p-4">
                  <h2 className="text-base font-semibold">{t('washLines.loose')}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">{t('washLines.looseHint')}</p>
                </div>
                <div className="border-t border-border/70 p-4">
                  <Categories items={loose} />
                </div>
              </Card>
            ) : null}
          </section>
          {data.works.length ? (
            <section className="space-y-3">
              <div>
                <h2 className="text-base font-semibold">{t('serviceAddons.works')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('washLines.worksHint')}</p>
              </div>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-border/70">
                  {data.works.map((x) => {
                    const who = data.workers.filter((w) => w.works.includes(x.key)).map((w) => w.fullName);
                    const kinds = data.categories.filter((c) => x.categoryKeys.includes(c.key)).map((c) => c.name);
                    return (
                      <li key={x.key} className="px-4 py-3 text-sm lg:flex lg:items-baseline lg:gap-4" data-work={x.name}>
                        <p className="lg:w-72 lg:shrink-0">
                          <span className="font-medium">{x.name}</span>
                          {kinds.length ? (
                            <span className="text-muted-foreground"> · {kinds.join(', ')}</span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-muted-foreground lg:mt-0 lg:w-56 lg:shrink-0">{t(`serviceAddons.legs.${x.leg}`)}</p>
                        <p className={who.length ? 'mt-0.5 lg:mt-0' : 'mt-0.5 text-muted-foreground lg:mt-0'}>
                          {who.join(', ') || t(`washLines.workFallback.${x.leg}`)}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ) : null}
          {data.workers.length ? (
            <section className="space-y-3">
              <div>
                <h2 className="text-base font-semibold">{t('washLines.workers')}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{t('washLines.workersHint')}</p>
              </div>
              <Card className="overflow-hidden">
                <ul className="divide-y divide-border/70">
                  {data.workers.map((w) => {
                    const jobs = w.both ? (['wash', 'pack'] as const) : ([w.role === 'washer' ? 'wash' : 'pack'] as const);
                    const lines = data.lines.filter((l) => w.lineIds.includes(l.id)).map((l) => l.name);
                    return (
                      <li key={w.id}>
                        <button
                          type="button"
                          onClick={() => setWorkerId(w.id)}
                          className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40"
                        >
                          <span className="min-w-0 flex-1 lg:flex lg:items-baseline lg:gap-4">
                            <span className="block truncate text-sm font-medium lg:w-72 lg:shrink-0">{w.fullName}</span>
                            <span className="mt-0.5 block text-sm lg:mt-0 lg:w-56 lg:shrink-0">
                              {[
                                ...jobs.map((j) => t(`washLines.job.${j}`)),
                                ...data.works.filter((x) => w.works.includes(x.key)).map((x) => x.name),
                              ].join(', ')}
                            </span>
                            {data.lines.length ? (
                              <span className="mt-0.5 block text-sm text-muted-foreground lg:mt-0">
                                {lines.join(', ') || t('washLines.allLines')}
                              </span>
                            ) : null}
                          </span>
                          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ) : null}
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
