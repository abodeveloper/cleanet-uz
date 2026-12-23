import type { ReactNode } from 'react';
import { isAxiosError } from 'axios';
import { MapPin } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { EmptyState, LoadingState } from '@/components/common';
import { BackButton } from '@/components/common/HeaderActions';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { itemDueText, itemPlaceText, itemStateText, placeAreaLabel, useWorkshopItem, type WorkshopItemPage as Item } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { collectItemPhysicalLocations, physicalLocationLabelKey } from '@/modules/orders/utils/physical-locations';
import { ItemPathRow } from './tasks/ItemPathRow';
import { RewashBadge } from './tasks/taskCardParts';
import { formatItemMeasure } from './tasks/task-card.utils';
import { ItemBadges, ItemWho } from './workshop/items/ItemParts';
import { useItemFormat } from './workshop/items/use-item-text';

/**
 * Buyum sahifasi TSEX XODIMI va operatorga (egasi, 2026-12-23): qayerda, yo'li,
 * kim ishlagan. Narx va mijoz telefoni yo'q — server ham yubormaydi. Rahbar va
 * menejerda to'liq sahifa (`ItemDetailPage`).
 */
export function WorkshopItemPage() {
  const { itemId = '' } = useParams();
  const { t } = useTranslation();
  const { data: item, error, isLoading, refetch } = useWorkshopItem(itemId);
  const gone = isAxiosError(error) && error.response?.status === 404;
  return (
    <div className="space-y-6">
      <div>
        <BackButton to="/workshop/items" label={t('workshopItems.title')} />
        {/* Pastida sarlavha emas, KARTA turadi — yozuv unga yopishmasin. */}
        {item && !gone ? <div className="mt-1.5"><Head item={item} /></div> : null}
      </div>
      {item && !gone ? (
        <Body item={item} />
      ) : isLoading ? (
        <LoadingState />
      ) : !gone ? (
        <EmptyState title={t('workshopItems.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
      ) : (
        <EmptyState
          title={t('workshopItems.gone')}
          description={t('workshopItems.goneHint')}
          action={
            <Button asChild variant="outline">
              <Link to="/workshop/items">{t('workshopItems.title')}</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}

const CARD = 'rounded-xl bg-card shadow-[var(--shadow-card)]';

function Head({ item }: { item: Item }) {
  return (
    <div className={`${CARD} space-y-3 p-4 sm:p-5`}>
      <div className="flex items-start gap-3.5">
        <ServiceArt flat name={item.kindName} kind={item.itemKind} size={52} />
        <div className="min-w-0">
          <h1 className="text-xl font-semibold">
            {item.kindName} {formatShortId(item.shortId)}
          </h1>
          <p className="text-muted-foreground">{item.customerName}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <ItemBadges item={item} />
        {item.isRewash ? <RewashBadge itemStatus={item.status} /> : null}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{title}</h2>
      <div className={`${CARD} p-4 sm:p-5`}>{children}</div>
    </section>
  );
}

function Body({ item }: { item: Item }) {
  const { t } = useTranslation();
  const format = useItemFormat();
  const place = itemPlaceText(item, t);
  const due = itemDueText(item, format, t);
  // Hozirgi joyi yuqorida katta turibdi — bu yerda faqat oldin qayerda turgani.
  const trace = collectItemPhysicalLocations(item.trace, { itemStatus: item.status }).filter((entry) => !entry.current);
  const siblings = item.siblings.map((s) => t('workshopItems.sibling', { count: s.count, kind: s.kindName.toLowerCase() }));
  const facts: [string, ReactNode][] = [
    [
      t('workshopItems.cols.due'),
      due ? <span className={due.late ? 'text-red-700 dark:text-red-400' : undefined}>{due.text}</span> : null,
    ],
    [t('workshopItems.size'), formatItemMeasure({ ...item.measure, quantity: item.measure.quantity ?? 1 }, t)],
    [t('workshopItems.washedBy'), item.washers.join(', ') || null],
    [t('workshopItems.washedAt'), item.washedAt ? format.dateTime(item.washedAt) : null],
    [t('workshopItems.packedBy'), item.packagers.join(', ') || null],
    [t('workshopItems.packedAt'), item.packagedAt ? format.dateTime(item.packagedAt) : null],
    ...trace.map((entry): [string, ReactNode] => [t(physicalLocationLabelKey(entry.code)), entry.value]),
    [
      t('workshopItems.inOrder'),
      siblings.length ? t('workshopItems.siblings', { list: siblings.join(', ') }) : t('workshopItems.onlyOne'),
    ],
  ];
  return (
    <>
      <Section title={t('workshopItems.cols.where')}>
        <div className="flex items-center gap-4">
          <span className="flex h-16 min-w-16 max-w-40 shrink-0 items-center justify-center rounded-lg bg-foreground px-3 text-2xl font-semibold text-background dark:bg-white/15 dark:text-foreground">
            {item.place ? <span className="truncate">{item.place.code}</span> : <MapPin className="size-7" aria-hidden />}
          </span>
          <div className="min-w-0">
            <p className="font-semibold">
              {item.place ? (
                placeAreaLabel(item.place.stage, item.place.areaName, t)
              ) : place?.missing ? (
                <span className="text-amber-700 dark:text-amber-400">{place.text}</span>
              ) : (
                (place?.text ?? itemStateText(item, format, t))
              )}
            </p>
            {item.place || place ? <p className="text-sm text-muted-foreground">{itemStateText(item, format, t)}</p> : null}
          </div>
        </div>
      </Section>
      {item.who?.kind === 'active' ? (
        <Section title={t('workshopItems.nowWith')}>
          <ItemWho item={item} />
        </Section>
      ) : null}
      {item.path.length ? (
        <Section title={t('workshopItems.path')}>
          <ItemPathRow path={item.path} />
        </Section>
      ) : null}
      <Section title={t('workshopItems.info')}>
        <dl className="divide-y divide-divider text-sm">
          {facts.flatMap(([label, value]) =>
            value ? (
              <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 text-right font-medium">{value}</dd>
              </div>
            ) : (
              []
            ),
          )}
        </dl>
      </Section>
    </>
  );
}
