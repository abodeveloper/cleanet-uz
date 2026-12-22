import { useMemo, useState } from 'react';
import { MapPin, Package } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import {
  EmptyState,
  ListToolbar,
  LoadingState,
  PageHeader,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useListFilters } from '@/hooks/useListFilters';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { inItemTab, ITEM_TABS, matchesItem, useWorkshopItems, type ItemTab, type WorkshopItemRow } from '@/modules/operations';
import { formatShortId } from '@/modules/orders';
import { ItemBadges, ItemDue, ItemWhere, ItemWho } from './workshop/items/ItemParts';
import { useItemPath } from './workshop/items/use-item-text';

/** Uzun ro'yxat bo'lib-bo'lib chiqadi: yuzlab buyumda sahifa og'irlashmasin. */
const PAGE = 30;

/**
 * «TSEX → BUYUMLAR» (egasi, 2026-12-23, maket `2026-12-22-buyumlar-joylar`): shu
 * buyum hozir qayerda va kimda? Butun tsex bitta ro'yxatda — ilgari buni bilish
 * uchun har bo'limning har bosqichini ochib chiqish kerak edi. Tartib serverdan:
 * avval qutqarish kerak bo'lgani, tayyori oxirida.
 */
export function WorkshopItemsPage() {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWorkshopItems();
  const [tab, setTab] = useUrlTabs<ItemTab>('tab', ITEM_TABS, 'all');
  const filters = useListFilters({ line: '', kind: '' });
  const { line, kind } = filters.filters;
  const [shown, setShown] = useState(PAGE);
  const phone = useMediaQuery('(max-width: 639px)');
  const items = useMemo(() => data?.items ?? [], [data]);
  const header = <PageHeader title={t('workshopItems.title')} description={t('workshopItems.hint')} icon={Package} />;
  if (!data) {
    return (
      <div className="space-y-6">
        {header}
        {isError ? (
          <EmptyState title={t('workshopItems.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />
        ) : (
          <LoadingState />
        )}
      </div>
    );
  }
  // Yorliqdagi son filtrdan keyingi: bosilganda aynan shuncha qator chiqadi.
  const found = items.filter((i) => matchesItem(i, { search: filters.search, line, kind }));
  const rows = found.filter((i) => inItemTab(i, tab));
  const loose = items.some((i) => i.lineId === 'none');
  const lineOptions = [
    ...data.lines.map((l) => ({ value: l.id, label: l.name })),
    ...(loose ? [{ value: 'none', label: t('operations.workshop.lineNone') }] : []),
  ].map((o) => ({ ...o, count: items.filter((i) => i.lineId === o.value).length }));
  const kinds = [...new Set(items.map((i) => i.kindName))].sort((a, b) => a.localeCompare(b));
  const reset = () => setShown(PAGE);

  return (
    <div className="space-y-6">
      {header}
      <div className="flex flex-col gap-4">
        <Tabs
          value={tab}
          onValueChange={(v) => {
            setTab(v as ItemTab);
            reset();
          }}
        >
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {ITEM_TABS.map((key) => (
                <TabsTrigger key={key} value={key} className={segmentTabsTrigger}>
                  {t(`workshopItems.tabs.${key}`)}
                  <span className={segmentTabsCountBadge}>{found.filter((i) => inItemTab(i, key)).length}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
        {/* Telefonda qidiruv birinchi: xodim odatda bitta buyumni izlaydi. */}
        <div className="max-sm:order-first">
          <ListToolbar
            search={filters.search}
            onSearchChange={(v) => {
              filters.setSearch(v);
              reset();
            }}
            searchPlaceholder={t(phone ? 'workshopItems.searchShort' : 'workshopItems.search')}
            filters={[
              ...(lineOptions.length
                ? [
                    {
                      key: 'line',
                      label: t('workshopItems.line'),
                      emptyLabel: t('workshopItems.allLines'),
                      value: line,
                      options: lineOptions,
                      onChange: (v: string) => filters.setFilter('line', v),
                    },
                  ]
                : []),
              {
                key: 'kind',
                label: t('workshopItems.kind'),
                emptyLabel: t('workshopItems.allKinds'),
                value: kind,
                options: kinds.map((k) => ({ value: k, label: k, count: items.filter((i) => i.kindName === k).length })),
                onChange: (v) => filters.setFilter('kind', v),
              },
            ]}
            onClear={filters.clearAll}
            showClear={filters.hasActiveFilters}
            total={rows.length}
            resultsLabel={(count) => t('workshopItems.results', { count })}
          />
        </div>
        {rows.length ? (
          <>
            <ItemsTable rows={rows.slice(0, shown)} />
            <ul className="space-y-3 md:hidden">
              {rows.slice(0, shown).map((item) => (
                <li key={item.itemId}>
                  <ItemCard item={item} />
                </li>
              ))}
            </ul>
            {rows.length > shown ? (
              <Button variant="outline" className="self-start max-sm:w-full" onClick={() => setShown((n) => n + PAGE)}>
                {t('workshopItems.more', { count: rows.length - shown })}
              </Button>
            ) : null}
          </>
        ) : filters.search.trim() || line || kind ? (
          <EmptyState
            title={t('workshopItems.notFound')}
            description={t('workshopItems.notFoundHint')}
            action={
              <Button variant="outline" onClick={filters.clearAll}>
                {t('common.filters.clear')}
              </Button>
            }
          />
        ) : (
          <EmptyState title={t(tab === 'all' ? 'workshopItems.empty' : 'workshopItems.emptyTab')} />
        )}
      </div>
    </div>
  );
}

function ItemsTable({ rows }: { rows: WorkshopItemRow[] }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pathOf = useItemPath();
  return (
    <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)] max-md:hidden">
      <Table>
        <TableHeader>
          <TableRow>
            {(['item', 'where', 'who', 'due', 'state'] as const).map((col) => (
              <TableHead key={col}>{t(`workshopItems.cols.${col}`)}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((item) => (
            <TableRow key={item.itemId} className="cursor-pointer" onClick={() => navigate(pathOf(item))}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <ServiceArt flat name={item.kindName} kind={item.itemKind} size={38} />
                  <div className="min-w-0">
                    <Link to={pathOf(item)} onClick={(e) => e.stopPropagation()} className="font-semibold whitespace-nowrap hover:underline">
                      {item.kindName} {formatShortId(item.shortId)}
                    </Link>
                    <p className="max-w-48 truncate text-[13px] text-muted-foreground" title={item.customerName ?? undefined}>
                      {item.customerName}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <ItemWhere item={item} />
              </TableCell>
              <TableCell>
                <ItemWho item={item} />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <ItemDue item={item} />
              </TableCell>
              <TableCell>
                <ItemBadges item={item} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ItemCard({ item }: { item: WorkshopItemRow }) {
  const pathOf = useItemPath();
  return (
    <Link to={pathOf(item)} className="block space-y-3 rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
      <div className="flex items-start gap-3">
        <ServiceArt flat name={item.kindName} kind={item.itemKind} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-base font-semibold">
              {item.kindName} {formatShortId(item.shortId)}
            </p>
            {item.deadlineAt ? (
              <span className="font-medium">
                <ItemDue item={item} />
              </span>
            ) : null}
          </div>
          <p className="text-muted-foreground">{item.customerName}</p>
        </div>
      </div>
      <div className="flex items-start gap-2.5">
        <span className="flex w-6 shrink-0 justify-center pt-0.5">
          <MapPin className="size-[18px] text-muted-foreground" aria-hidden />
        </span>
        <ItemWhere item={item} />
      </div>
      {item.who ? <ItemWho item={item} avatar="size-6" /> : null}
      <ItemBadges item={item} />
    </Link>
  );
}
