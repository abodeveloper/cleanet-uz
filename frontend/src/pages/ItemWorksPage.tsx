import { Link } from 'react-router-dom';
import { Shirt, Undo2 } from 'lucide-react';
import { EmptyState, LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatTimeOfDay } from '@/lib/format-date';
import { formatNumber } from '@/lib/utils';
import {
  groupByWork,
  useChangeItemWork,
  useItemWorks,
  type DoneItemWork,
  type ItemWork,
  type ItemWorkStep,
} from '@/modules/item-works';
import { workshopJobsOf } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { WorkshopLineRedirect } from './WorkshopLinePage';

type Act = (item: { itemId: string; workId: string | null }, step: ItemWorkStep) => void;

/**
 * Sexdagi qo'shimcha ishlar («Dazmol», «Chang qoqish») — ofis uchun: hammaniki,
 * faqat ko'rish (rahbar boshlangan ishni navbatga qaytara oladi — odam ketib
 * qolgan bo'lsa). Xodim o'z bo'limi sahifasida ishlaydi (`WorkshopLinePage`).
 */
export function ItemWorksPage() {
  const user = useAuthStore((s) => s.user);
  return workshopJobsOf(user?.role).length ? <WorkshopLineRedirect kind="work" /> : <ItemWorksBoard />;
}

function ItemWorksBoard() {
  const { t, locale } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const { data, isError, refetch } = useItemWorks();
  const change = useChangeItemWork();
  const act: Act = ({ itemId, workId }, step) => {
    if (workId && !change.isPending) change.mutate({ itemId, workId, step });
  };
  const active = data?.items.filter((i) => i.startedAt) ?? [];
  const waiting = groupByWork(data?.items.filter((i) => !i.startedAt) ?? []);
  return (
    <div className="space-y-6">
      <PageHeader title={t('itemWorks.title')} description={t('itemWorks.description')} icon={Shirt} />
      {isError && !data ? (
        <EmptyState title={t('itemWorks.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
      ) : !data ? (
        <LoadingState />
      ) : !data.items.length && !data.done.length ? (
        <EmptyState title={t('itemWorks.empty')} description={t('itemWorks.emptyHint')} />
      ) : (
        <>
          {active.length ? (
            <Section title={t('itemWorks.active')} count={active.length}>
              {active.map((i) => (
                <Row key={i.itemId} item={i} work person={i.workerName}>
                  {user?.role === 'company_admin' ? (
                    <Button variant="outline" disabled={change.isPending} onClick={() => act(i, 'undo')}>
                      <Undo2 className="size-4" />
                      {t('itemWorks.toQueue')}
                    </Button>
                  ) : null}
                </Row>
              ))}
            </Section>
          ) : null}
          {waiting.map((g) => (
            <Section key={g.key} title={g.name} count={g.items.length}>
              {g.items.map((i) => (
                <Row key={i.itemId} item={i} />
              ))}
            </Section>
          ))}
          {data.done.length ? (
            <Section title={t('itemWorks.done')} count={data.done.length}>
              {data.done.map((i) => (
                <Row key={`${i.itemId}:${i.workId}`} item={i} work person={i.workerName}>
                  <span className="text-sm tabular-nums text-muted-foreground">{formatTimeOfDay(i.completedAt, locale)}</span>
                </Row>
              ))}
            </Section>
          ) : null}
        </>
      )}
    </div>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="space-y-3" data-section={title}>
      <h2 className="flex items-baseline gap-2 text-base font-semibold">
        {title}
        <span className="text-sm font-normal tabular-nums text-muted-foreground">{count}</span>
      </h2>
      <Card className="overflow-hidden">
        <ul className="divide-y divide-border/70">{children}</ul>
      </Card>
    </section>
  );
}

function Row({
  item,
  work,
  person,
  children,
}: {
  item: ItemWork | DoneItemWork;
  /** Bo'lim ish nomida emas — nomi qatorda. */
  work?: boolean;
  person?: string | null;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const size = item.unitType === 'piece' ? item.quantity : Number(item.area);
  const facts = [
    item.customerName,
    item.location ? t('itemWorks.location', { name: item.location }) : null,
    person,
  ].filter(Boolean);
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {work ? `${item.workName}: ` : ''}
          {item.serviceName}
          {size > 0 ? (
            <span className="font-normal text-muted-foreground">
              {' '}
              {`${formatNumber(size)}\u00a0${serviceUnits[item.unitType]}`}
            </span>
          ) : null}
          {item.isUrgent ? <span className="ml-2 text-destructive">{t('itemWorks.urgent')}</span> : null}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          <Link to={`/orders/${item.orderId}`} className="text-foreground hover:underline">
            №{'\u00a0'}
            {item.orderNumber}
          </Link>
          {' · '}
          {[item.shortId, ...facts].join(' · ')}
        </p>
        {item.orderNotes ? <p className="mt-1 text-sm">{item.orderNotes}</p> : null}
      </div>
      <div className="flex shrink-0 items-center gap-2 max-sm:[&>button]:flex-1">{children}</div>
    </li>
  );
}
