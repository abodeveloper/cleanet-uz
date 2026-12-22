import { useState } from 'react';
import { Undo2, UserPlus } from 'lucide-react';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { useAssignItemWork, useChangeItemWork, useItemWorks, useWorkPeople, type ItemWork } from '@/modules/item-works';
import { formatShortId } from '@/modules/orders';
import { DryingStatus } from '@/pages/tasks/DryingStatus';
import { useAuthStore } from '@/stores/auth-store';
import { AssignPeopleDialog } from './AssignPeopleDialog';
import { LineList, LineRow, LineSection, PersonTag } from './LineRows';
import { inLine, minutesSince, useWorkFacts } from './work-facts';

/** Qo'shimcha ish («Dazmol») ofisda: kimda, navbatda nima va bugun tugagani. Xodimniki — `WorkQueueStep`. */
export function WorkStep({ lineId, workKey, known }: { lineId: string; workKey: string; known: string[] }) {
  const { t, locale } = useTranslation();
  const { data, isError, refetch } = useItemWorks();
  const change = useChangeItemWork();
  const owner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const facts = useWorkFacts();
  const [assigning, setAssigning] = useState<ItemWork | null>(null);
  if (isError && !data) {
    return <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const here = (i: { workKey: string; washLineId?: string | null }) => i.workKey === workKey && inLine(i.washLineId, lineId, known);
  const items = data.items.filter(here);
  const done = data.done.filter(here);
  const active = items.filter((i) => i.startedAt);
  const waiting = items.filter((i) => !i.startedAt && !i.drying);
  const drying = items.filter((i) => i.drying);
  return (
    <div className="space-y-6">
      {active.length ? (
        <LineSection title={`${t('itemWorks.active')} (${active.length})`}>
          <LineList>
            {active.map((i) => (
              <LineRow key={i.itemId} item={facts(i)}>
                <PersonTag name={i.workerName ?? '—'} detail={formatDurationMinutes(minutesSince(i.startedAt), t)} />
                {/* Odam ketib qolgan bo'lsa — rahbar ishni navbatga qaytaradi. */}
                {owner ? (
                  <Button
                    variant="outline"
                    disabled={change.isPending}
                    onClick={() => change.mutate({ itemId: i.itemId, workId: i.workId, step: 'undo' })}
                  >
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
                  {owner ? (
                    <Button variant="outline" onClick={() => setAssigning(i)}>
                      <UserPlus className="size-4" />
                      {t('linePage.assign')}
                    </Button>
                  ) : null}
                </LineRow>
              ))}
            </LineList>
          ) : (
            <EmptyState title={t('itemWorks.empty')} description={t('itemWorks.emptyHint')} />
          )}
        </LineSection>
      )}
      {drying.length ? (
        <LineSection title={`${t('tasks.queue.tabDrying')} (${drying.length})`}>
          <LineList>
            {drying.map((i) => (
              <LineRow
                key={i.itemId}
                item={{
                  ...facts(i),
                  note: (
                    <>
                      {i.orderNotes}
                      <DryingStatus item={{ ...i, id: i.itemId }} usualMinutes={i.dryingMinutes} />
                    </>
                  ),
                }}
              >
                {owner ? (
                  <Button variant="outline" onClick={() => setAssigning(i)}>
                    <UserPlus className="size-4" />
                    {t('linePage.assign')}
                  </Button>
                ) : null}
              </LineRow>
            ))}
          </LineList>
        </LineSection>
      ) : null}
      {done.length ? (
        <LineSection title={`${t('itemWorks.done')} (${done.length})`}>
          <LineList>
            {done.map((i) => (
              <LineRow key={`${i.itemId}:${i.workId}`} item={facts(i)}>
                <PersonTag name={i.workerName ?? '—'} />
                <span className="text-sm tabular-nums text-muted-foreground">{formatTimeOfDay(i.completedAt, locale)}</span>
              </LineRow>
            ))}
          </LineList>
        </LineSection>
      ) : null}
      {assigning ? <AssignWorkDialog item={assigning} onClose={() => setAssigning(null)} /> : null}
    </div>
  );
}

/** Avval shu ishga ruxsati borlar; qolganlari ham — dazmolchi kelmagan kun uchun. */
export function AssignWorkDialog({
  item,
  onClose,
}: {
  item: Pick<ItemWork, 'itemId' | 'workId' | 'workName' | 'serviceName' | 'shortId'>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data } = useWorkPeople(item.itemId, item.workId);
  const assign = useAssignItemWork();
  const group = (allowed: boolean) =>
    (data ?? []).filter((p) => p.allowed === allowed).map((p) => ({ id: p.id, name: p.fullName, active: p.active }));
  return (
    <AssignPeopleDialog
      title={t('itemWorks.assignTitle', { name: item.workName })}
      description={`${item.serviceName}, ${formatShortId(item.shortId)}`}
      groups={
        data && [
          { key: 'allowed', people: group(true) },
          { key: 'other', title: t('itemWorks.notAllowed'), people: group(false) },
        ]
      }
      pending={assign.isPending}
      onAssign={(workerId) => assign.mutate({ itemId: item.itemId, workId: item.workId, workerId }, { onSuccess: onClose })}
      onClose={onClose}
    />
  );
}
