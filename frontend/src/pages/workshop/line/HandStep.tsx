import type { ReactNode } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { queryKeys } from '@/api';
import { EmptyState, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { HAND_STEP, useItemWorks, workshopLinePath, type WorkshopLineView } from '@/modules/item-works';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { QueueItemCard } from '@/pages/tasks/TaskCards';
import { useAuthStore } from '@/stores/auth-store';
import { lineParam, WORK_STAGES } from './labor-query';
import { inLine } from './work-facts';
import { WorkCard } from './WorkQueueStep';

/** Bir odamning qo'lida bir vaqtda shunchadan ko'p buyum bo'lmaydi. */
const HAND_LIMIT = 100;

/**
 * «Qo'limda» — xodim shu bo'limda hozir ishlayotgan buyumlar, qaysi ish ekanidan
 * qat'i nazar: parda yuvilib dazmolga o'tsa ham shu yerda turadi (egasi,
 * 2026-12-20). Faqat bir nechta ish qiladigan xodimda bor. Birinchi olingani tepada.
 */
export function HandStep({ line, known }: { line: WorkshopLineView; known: string[] }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user?.id);
  const sides = (['wash', 'pack'] as const).filter((side) => line.steps.some((s) => s.kind === side));
  const works = useItemWorks();
  const queues = useQueries({
    queries: sides.map((side) => {
      const params = { department: side, stage: WORK_STAGES[side].active, mine: true, limit: HAND_LIMIT, ...lineParam(line.id) };
      return { queryKey: queryKeys.orders.workQueue(params), queryFn: () => ordersApi.getWorkQueue(params) };
    }),
  });

  const all = [works, ...queues];
  if (all.some((q) => q.isError && !q.data)) {
    return (
      <EmptyState
        title={t('itemWorks.loadError')}
        action={<Button onClick={() => all.forEach((q) => void q.refetch())}>{t('readiness.retry')}</Button>}
      />
    );
  }
  if (all.some((q) => !q.data)) return <LoadingState />;

  const handPath = workshopLinePath(line.id, HAND_STEP);
  const cards: { key: string; startedAt: string; node: ReactNode }[] = [
    ...(works.data?.items ?? [])
      .filter((i) => i.startedAt && i.workerId === me && inLine(i.washLineId, line.id, known))
      .map((i) => ({ key: `${i.itemId}:${i.workId}`, startedAt: i.startedAt ?? '', node: <WorkCard item={i} mine handPath={handPath} /> })),
    ...queues.flatMap((q, n) =>
      (q.data?.data ?? []).map((i) => ({
        key: i.id,
        startedAt: i.stageStartedAt ?? '',
        node: <QueueItemCard item={i} laborRole={sides[n] === 'wash' ? 'washer' : 'packager'} handPath={handPath} />,
      })),
    ),
  ].sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  if (!cards.length) {
    // Ish kutayotgan birinchi bosqich — bo'sh sahifadan keyingi qadam bitta bosishda.
    const waiting = line.steps.find((s) => s.waiting > 0);
    return (
      <EmptyState
        title={t('linePage.handEmpty')}
        description={t('linePage.handEmptyHint')}
        action={
          waiting ? (
            <Button asChild>
              <Link to={workshopLinePath(line.id, waiting.key)}>
                {t('linePage.toQueue', {
                  name: waiting.kind === 'work' ? (waiting.name ?? '') : t(`washLines.job.${waiting.kind}`),
                  count: waiting.waiting,
                })}
              </Link>
            </Button>
          ) : null
        }
      />
    );
  }
  return (
    <div className="space-y-4">
      {cards.map((c) => (
        <div key={c.key}>{c.node}</div>
      ))}
    </div>
  );
}
