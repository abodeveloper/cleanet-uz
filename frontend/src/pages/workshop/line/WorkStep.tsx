import { Check, Play, Undo2 } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useChangeItemWork, useItemWorks, type ItemWorkStep } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { LineList, LineRow, LineSection, NowCard, PersonTag } from './LineRows';
import { inLine, minutesSince, useWorkFacts } from './work-facts';

/** Qo'shimcha ish sahifasi («Dazmol»): qo'ldagi, boshqalarniki, navbat va bugun tugagani. */
export function WorkStep({ lineId, workKey, known, office }: { lineId: string; workKey: string; known: string[]; office: boolean }) {
  const { t, locale } = useTranslation();
  const { data, isError, refetch } = useItemWorks();
  const change = useChangeItemWork();
  const user = useAuthStore((s) => s.user);
  const facts = useWorkFacts();
  if (isError && !data) {
    return <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const act = (item: { itemId: string; workId: string | null }, step: ItemWorkStep) => {
    if (item.workId) change.mutate({ itemId: item.itemId, workId: item.workId, step });
  };
  const here = (i: { workKey: string; washLineId?: string | null }) => i.workKey === workKey && inLine(i.washLineId, lineId, known);
  const items = data.items.filter(here);
  const done = data.done.filter(here);
  const mine = items.filter((i) => i.startedAt && i.workerId === user?.id);
  const others = items.filter((i) => i.startedAt && i.workerId !== user?.id);
  const waiting = items.filter((i) => !i.startedAt);
  return (
    <div className="space-y-6">
      {mine.length ? (
        <div className="space-y-3">
          {mine.map((i) => (
            <NowCard key={i.itemId} item={facts(i)} since={formatDurationMinutes(minutesSince(i.startedAt), t)}>
              <Button variant="outline" disabled={change.isPending} onClick={() => act(i, 'undo')}>
                <Undo2 className="size-4" />
                {t('itemWorks.toQueue')}
              </Button>
              <Button disabled={change.isPending} onClick={() => act(i, 'complete')}>
                <Check className="size-4" />
                {t('linePage.finish')}
              </Button>
            </NowCard>
          ))}
        </div>
      ) : null}
      {others.length ? (
        <LineSection title={`${t(office ? 'itemWorks.active' : 'linePage.others')} (${others.length})`}>
          <LineList>
            {others.map((i) => (
              <LineRow key={i.itemId} item={facts(i)}>
                <PersonTag name={i.workerName ?? '—'} detail={formatDurationMinutes(minutesSince(i.startedAt), t)} />
                {/* Odam ketib qolgan bo'lsa — rahbar ishni navbatga qaytaradi. */}
                {user?.role === 'company_admin' ? (
                  <Button variant="outline" disabled={change.isPending} onClick={() => act(i, 'undo')}>
                    <Undo2 className="size-4" />
                    {t('itemWorks.toQueue')}
                  </Button>
                ) : null}
              </LineRow>
            ))}
          </LineList>
        </LineSection>
      ) : null}
      {items.length && !waiting.length ? null : (
        <LineSection title={`${t('linePage.queue')} (${waiting.length})`}>
          {waiting.length ? (
            <LineList>
              {waiting.map((i) => (
                <LineRow key={i.itemId} item={facts(i)}>
                  {office ? null : (
                    <Button variant="outline" disabled={change.isPending} onClick={() => act(i, 'start')}>
                      <Play className="size-4" />
                      {t('itemWorks.start')}
                    </Button>
                  )}
                </LineRow>
              ))}
            </LineList>
          ) : (
            <EmptyState title={t('itemWorks.empty')} description={t('itemWorks.emptyHint')} />
          )}
        </LineSection>
      )}
      {done.length ? (
        <LineSection title={`${t('itemWorks.done')} (${done.length})`}>
          <LineList>
            {done.map((i) => (
              <LineRow key={`${i.itemId}:${i.workId}`} item={facts(i)}>
                {office ? <PersonTag name={i.workerName ?? '—'} /> : null}
                <span className="text-sm tabular-nums text-muted-foreground">{formatTimeOfDay(i.completedAt, locale)}</span>
                {office ? null : (
                  <Button variant="ghost" disabled={change.isPending || !i.workId} onClick={() => act(i, 'undo')}>
                    <Undo2 className="size-4" />
                    {t('itemWorks.undo')}
                  </Button>
                )}
              </LineRow>
            ))}
          </LineList>
        </LineSection>
      ) : null}
    </div>
  );
}
