import { Check, Play, Undo2 } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { useChangeItemWork, useItemWorks, type ItemWork, type ItemWorkStep } from '@/modules/item-works';
import { useAuthStore } from '@/stores/auth-store';
import { LineList, LineRow, LineSection, NowCard, PersonTag } from './LineRows';
import { inLine, useWorkFacts } from './work-facts';

/** Qo'shimcha ish bosqichi («Dazmol»): bitta ishni bitta odam qiladi, oyna kerak emas. */
export function WorkStep({ lineId, workKey, known, office }: { lineId: string; workKey: string; known: string[]; office: boolean }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useItemWorks();
  const change = useChangeItemWork();
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const facts = useWorkFacts();
  if (isError && !data) {
    return <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const act = (item: ItemWork, step: ItemWorkStep) => change.mutate({ itemId: item.itemId, workId: item.workId, step });
  const items = data.items.filter((i) => i.workKey === workKey && inLine(i.washLineId, lineId, known));
  const mine = items.filter((i) => i.startedAt && i.workerId === userId);
  const others = items.filter((i) => i.startedAt && i.workerId !== userId);
  const waiting = items.filter((i) => !i.startedAt);
  return (
    <div className="space-y-6">
      {mine.length ? (
        <div className="space-y-3">
          {mine.map((i) => (
            <NowCard key={i.itemId} item={facts(i)}>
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
        <LineSection title={t(office ? 'itemWorks.active' : 'linePage.others')}>
          <LineList>
            {others.map((i) => (
              <LineRow key={i.itemId} item={facts(i)}>
                <PersonTag name={i.workerName ?? '—'} />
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
      <LineSection title={t('linePage.queue')}>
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
    </div>
  );
}
