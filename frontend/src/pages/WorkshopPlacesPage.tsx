import { useState } from 'react';
import { ChevronRight, CircleCheck, MapPinned } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  EmptyState,
  LoadingState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { MobileBottomSheet } from '@/components/common/MobileBottomSheet';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { ItemPlaceDialog } from '@/components/orders/ItemPlaceDialog';
import { SlotMapBrowse } from '@/components/orders/SlotMapBrowse';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  buildPlaceStage,
  itemDueText,
  itemsInSlot,
  itemStateText,
  itemWhoText,
  placeAreaLabel,
  placedCount,
  useWorkshopItems,
  useWorkshopPlaces,
  type ItemPlaceStage,
  type PlaceAreaView,
  type WorkshopItemRow,
} from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { useAuthStore } from '@/stores/auth-store';
import { useItemFormat, useItemPath } from './workshop/items/use-item-text';

const STAGES = ['intake', 'drying', 'rack', 'warehouse'] as const satisfies readonly ItemPlaceStage[];
/** Joy yozadiganlar — serverdagi `items/:itemId/place` bilan bir xil. */
const WRITERS = ['company_admin', 'washer', 'packager'];
const CARD = 'rounded-xl bg-card shadow-[var(--shadow-card)]';

/**
 * «TSEX → JOYLAR» (egasi, 2026-12-23, maket `2026-12-22-buyumlar-joylar`): shu joyda
 * nima turibdi? Tepada joyi yozilmaganlar — ularni keyin hech kim topa olmaydi.
 * Sonlar «Buyumlar» ro'yxatidan sanaladi, alohida so'rovdan emas.
 */
export function WorkshopPlacesPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const wide = useMediaQuery('(min-width: 1024px)');
  const items = useWorkshopItems();
  const places = useWorkshopPlaces();
  const [stage] = useUrlTabs<ItemPlaceStage>('stage', STAGES, 'drying');
  const [params, setParams] = useSearchParams();
  const header = <PageHeader title={t('workshopPlaces.title')} description={t('workshopPlaces.hint')} icon={MapPinned} />;
  if (!items.data || !places.data) {
    const failed = items.isError || places.isError;
    return (
      <div className="space-y-6">
        {header}
        {failed ? (
          <EmptyState
            title={t('workshopItems.loadError')}
            action={
              <Button
                onClick={() => {
                  void items.refetch();
                  void places.refetch();
                }}
              >
                {t('readiness.retry')}
              </Button>
            }
          />
        ) : (
          <LoadingState />
        )}
      </div>
    );
  }
  const rows = items.data.items;
  const asked = places.data.stages.some((s) => s.stage !== 'warehouse' && s.areas.some((a) => a.active && a.mode !== 'off'));
  const areas = buildPlaceStage(places.data, rows, stage);
  const area = areas.find((a) => a.id === params.get('area'));
  const code = area ? (params.get('slot') ?? '') : '';
  const picked = area && code ? { stage, areaId: area.id, code } : null;
  const inside = picked ? itemsInSlot(places.data, rows, picked) : [];
  const pick = (areaId: string, slot: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('area');
        next.delete('slot');
        if (slot) {
          next.set('area', areaId);
          next.set('slot', slot);
        }
        return next;
      },
      { replace: true },
    );
  const title = picked && area ? t('workshopPlaces.slotTitle', { area: placeAreaLabel(stage, area.name, t), code }) : '';
  const count = inside.length ? t('workshopPlaces.inSlot', { count: inside.length }) : t('workshopPlaces.slotEmpty');

  return (
    <div className="space-y-6">
      {header}
      {/* Joy ishlatmaydigan korxonaga «hammasining joyi yozilgan» deyish yolg'on bo'lardi. */}
      {asked ? <Unplaced rows={rows.filter((i) => i.askPlace)} canSet={WRITERS.includes(role ?? '')} /> : null}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">{t('workshopPlaces.map')}</h2>
        <Tabs
          value={stage}
          onValueChange={(v) => setParams(v === 'drying' ? {} : { stage: v }, { replace: true })}
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {STAGES.map((key) => (
                <TabsTrigger key={key} value={key} className={cn(segmentTabsTrigger, 'max-sm:gap-1 max-sm:px-1.5 max-sm:text-[13px]')}>
                  <span className={key === 'rack' ? 'max-sm:hidden' : undefined}>{t(`placeAreas.stages.${key}`)}</span>
                  {key === 'rack' ? <span className="sm:hidden">{t('workshopPlaces.rackShort')}</span> : null}
                  <span className={segmentTabsCountBadge}>{placedCount(rows, key)}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
        {areas.length ? (
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="space-y-4">
              {areas.map((a) => (
                <AreaCard
                  key={a.id}
                  stage={stage}
                  area={a}
                  hasLines={items.data.lines.length > 0}
                  selected={picked?.areaId === a.id ? code : ''}
                  onPick={(slot) => pick(a.id, slot)}
                />
              ))}
            </div>
            <div className={cn(CARD, 'overflow-hidden max-lg:hidden lg:sticky lg:top-20')}>
              <div className="border-b border-divider px-5 py-4 last:border-b-0">
                <p className="font-semibold">{picked ? title : t('workshopPlaces.pick')}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{picked ? count : t('workshopPlaces.pickHint')}</p>
              </div>
              {picked ? <SlotItems rows={inside} /> : null}
            </div>
          </div>
        ) : (
          <EmptyState
            title={t('workshopPlaces.notAsked')}
            description={role === 'company_admin' ? t('workshopPlaces.notAskedHint') : undefined}
            action={
              role === 'company_admin' ? (
                <Button asChild variant="outline">
                  <Link to="/workshop/lines?tab=places">{t('workshopPlaces.settings')}</Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </section>
      {wide ? null : (
        <MobileBottomSheet
          open={!!picked}
          onOpenChange={(open) => !open && pick('', '')}
          title={title}
          header={
            <div className="px-4 pt-1 pb-3">
              <p className="text-lg font-semibold">{title}</p>
              <p className="text-sm text-muted-foreground">{count}</p>
            </div>
          }
          footer={
            <div className="px-4 pt-3">
              <Button variant="outline" size="lg" className="w-full" onClick={() => pick('', '')}>
                {t('common.actions.close')}
              </Button>
            </div>
          }
        >
          <SlotItems rows={inside} />
        </MobileBottomSheet>
      )}
    </div>
  );
}

function AreaCard({
  stage,
  area,
  hasLines,
  selected,
  onPick,
}: {
  hasLines: boolean;
  stage: ItemPlaceStage;
  area: PlaceAreaView;
  selected: string;
  onPick: (slot: string) => void;
}) {
  const { t } = useTranslation();
  const note = !area.active
    ? t('workshopPlaces.off')
    : area.lines.length
      ? t('workshopPlaces.usedBy', { names: area.lines.join(', ') })
      : hasLines && stage !== 'warehouse'
        ? t('workshopPlaces.unused')
        : null;
  return (
    <div className={cn(CARD, 'space-y-3.5 p-4 sm:p-5')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold">{placeAreaLabel(stage, area.name, t)}</p>
          {note ? <p className="text-[13px] text-muted-foreground">{note}</p> : null}
        </div>
        <Badge variant="muted" className="shrink-0">
          {t('workshopPlaces.count', { count: area.itemCount })}
        </Badge>
      </div>
      <SlotMapBrowse map={area.map} value={selected} onChange={onPick} />
    </div>
  );
}

function SlotItems({ rows }: { rows: WorkshopItemRow[] }) {
  const { t } = useTranslation();
  const format = useItemFormat();
  const pathOf = useItemPath();
  return (
    <ul className="divide-y divide-divider">
      {rows.map((item) => {
        const due = itemDueText(item, format, t);
        return (
          <li key={item.itemId}>
            <Link to={pathOf(item)} className="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-muted/40 lg:px-5">
              <ServiceArt flat name={item.kindName} kind={item.itemKind} size={38} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {item.kindName} {formatShortId(item.shortId)}
                </p>
                <p className="text-[13px] text-muted-foreground">{itemStateText(item, format, t)}</p>
                {due ? (
                  <p className={cn('text-[13px]', due.late ? 'font-medium text-red-700 dark:text-red-400' : 'text-muted-foreground')}>
                    {t('workshopPlaces.due', { when: due.text.charAt(0).toLowerCase() + due.text.slice(1) })}
                  </p>
                ) : null}
              </div>
              <ChevronRight className="size-[18px] shrink-0 text-muted-foreground" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Joyi yozilmaganlar: kim qoldirgani ham aytiladi — joyni o'sha odam biladi. */
function Unplaced({ rows, canSet }: { rows: WorkshopItemRow[]; canSet: boolean }) {
  const { t } = useTranslation();
  const format = useItemFormat();
  const pathOf = useItemPath();
  const first = useMediaQuery('(max-width: 639px)') ? 2 : 3;
  const [all, setAll] = useState(false);
  const [editing, setEditing] = useState<WorkshopItemRow | null>(null);
  if (!rows.length) {
    return (
      <p className={cn(CARD, 'flex items-center gap-2.5 p-4 text-sm text-muted-foreground sm:px-5')}>
        <CircleCheck className="size-5 shrink-0 text-success" aria-hidden />
        {t('workshopPlaces.allPlaced')}
      </p>
    );
  }
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t('workshopPlaces.unplaced', { count: rows.length })}</h2>
      <div className={cn(CARD, 'overflow-hidden')}>
        <ul className="divide-y divide-divider">
          {(all ? rows : rows.slice(0, first)).map((item) => {
            const who = itemWhoText(item, format, t);
            const by = who.person && who.detail ? t('workshopPlaces.by', { name: who.name, detail: who.detail }) : who.detail;
            return (
              <li key={item.itemId} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:px-5">
                <div className="flex min-w-0 flex-1 basis-full items-center gap-3 sm:basis-auto">
                  <ServiceArt flat name={item.kindName} kind={item.itemKind} size={38} />
                  <div className="min-w-0 text-sm">
                    <Link to={pathOf(item)} className="font-semibold hover:underline">
                      {item.kindName} {formatShortId(item.shortId)}
                    </Link>
                    <p className="mt-0.5 text-muted-foreground">
                      {[itemStateText(item, format, t), by].flatMap((s) => (s ? [s.charAt(0).toUpperCase() + s.slice(1)] : [])).join('. ')}
                    </p>
                  </div>
                </div>
                {canSet ? (
                  <Button variant="outline" className="max-sm:w-full" onClick={() => setEditing(item)}>
                    {t('workshopPlaces.set')}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {!all && rows.length > first ? (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="w-full border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
          >
            {t('workshopItems.more', { count: rows.length - first })}
          </button>
        ) : null}
      </div>
      {editing ? <ItemPlaceDialog key={editing.itemId} item={editing} onClose={() => setEditing(null)} /> : null}
    </section>
  );
}
