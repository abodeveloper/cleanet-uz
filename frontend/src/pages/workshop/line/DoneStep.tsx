import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { queryKeys } from '@/api';
import { DateRangeFilter, ListToolbar, PaginatedListView } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useListFilters } from '@/hooks/useListFilters';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatTimeOfDay } from '@/lib/format-date';
import { useChangeItemWork, useItemWorks, type WorkshopLineStep } from '@/modules/item-works';
import type { QueueItem } from '@/modules/orders';
import { laborFacts } from './labor-facts';
import { LaborItemDialog } from './LaborItemDialog';
import { LineList, LineRow, LineSection, PersonTag } from './LineRows';
import { inLine, useWorkFacts } from './work-facts';

/**
 * Shu bo'limda bajarilgan ish (xodimga — o'ziniki, ofisga — hammaniki). Qo'shimcha ish faqat bugungisi
 * (bekor qilish uchun); yuvish va qadoqlash — hammasi, sana bo'yicha.
 */
export function DoneStep({ lineId, steps, known, office }: { lineId: string; steps: WorkshopLineStep[]; known: string[]; office: boolean }) {
  const { t, locale } = useTranslation();
  const { data } = useItemWorks();
  const change = useChangeItemWork();
  const facts = useWorkFacts();
  const filters = useListFilters({ period: '', dateFrom: '', dateTo: '' }, 300, undefined, {
    persistSearchInUrl: true,
    keyPrefix: 'done_',
  });
  const { period, dateFrom, dateTo } = filters.filters;
  const works = (data?.done ?? []).filter((i) => inLine(i.washLineId, lineId, known));
  const sides = steps.flatMap((s) => (s.kind === 'work' ? [] : [s.kind]));
  return (
    <div className="space-y-6">
      {sides.length ? (
        <ListToolbar
          search={filters.search}
          onSearchChange={filters.setSearch}
          searchPlaceholder={t('tasks.queue.searchPlaceholder')}
          dateFilter={
            <DateRangeFilter value={{ period, dateFrom, dateTo }} onChange={filters.setFilters} label={t('common.dateFilter.byDone')} />
          }
          onClear={filters.clearAll}
          showClear={filters.hasActiveFilters}
        />
      ) : null}
      {sides.map((side) => {
        const params = {
          ...filters.params,
          department: side,
          stage: 'done',
          ...(lineId === 'all' ? {} : { washLine: lineId }),
        };
        return (
          <LineSection key={side} title={t(`washLines.job.${side}`)}>
            <PaginatedListView<QueueItem>
              bare
              queryKey={queryKeys.orders.workQueue(params)}
              url="/orders/items/queue"
              params={params}
              emptyTitle={t('tasks.queue.emptyDone')}
              // Ikki bo'lim ustma-ust — katta rasm har birida takrorlanmasin.
              emptyIllustration={<></>}
              hasActiveFilters={filters.hasActiveFilters}
              onClearFilters={filters.clearAll}
            >
              {(rows) => (
                <LineList>
                  {rows.map((item) => (
                    <DoneRow key={item.id} item={item} side={side} office={office} />
                  ))}
                </LineList>
              )}
            </PaginatedListView>
          </LineSection>
        );
      })}
      {works.length ? (
        <LineSection title={t('linePage.worksToday')}>
          <LineList>
            {works.map((i) => (
              <LineRow key={`${i.itemId}:${i.workId}`} item={{ ...facts(i), note: i.workName }}>
                {office ? <PersonTag name={i.workerName ?? '—'} /> : null}
                <span className="text-sm tabular-nums text-muted-foreground">{formatTimeOfDay(i.completedAt, locale)}</span>
                {office ? null : (
                <Button
                  variant="ghost"
                  disabled={change.isPending || !i.workId}
                  onClick={() => i.workId && change.mutate({ itemId: i.itemId, workId: i.workId, step: 'undo' })}
                >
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

function DoneRow({ item, side, office }: { item: QueueItem; side: 'wash' | 'pack'; office: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const [open, setOpen] = useState(false);
  const team = (side === 'wash' ? item.washers : item.packagers) ?? [];
  return (
    <LineRow item={laborFacts(item, t)}>
      {office ? <PersonTag name={team.map((m) => m.workerName).join(', ') || '—'} /> : null}
      {item.completedAt ? (
        <span className="text-sm tabular-nums text-muted-foreground">{formatDateTime(item.completedAt)}</span>
      ) : null}
      {office ? null : (
        <Button variant="outline" onClick={() => setOpen(true)}>
          {t('linePage.details')}
        </Button>
      )}
      {open ? (
        <LaborItemDialog item={item} side={side} title={t('linePage.doneTitle')} onClose={() => setOpen(false)} />
      ) : null}
    </LineRow>
  );
}
