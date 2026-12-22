import { useEffect, useRef, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PaginatedListRenderContext } from '@/components/common/PaginatedListView';
import { useTranslation } from '@/i18n';
import type { ItemStart, StartGroup } from '@/modules/orders';
import { START_GROUP_PARAM, START_GROUPS, startAnchor } from '@/pages/tasks/start-reason';

/**
 * Navbat to'rt guruhga bo'linadi: Shoshilinch → Muddati o'tgan → Bugun boshlash
 * kerak → Keyinroq bo'ladi. Tartib SERVERDAN tayyor keladi, bu yerda faqat
 * sarlavha qo'yiladi. Bosh sahifadagi qator `?group=<guruh>` bilan ochadi
 * (`#` emas: filtr va sahifa kodi manzilni yangilaganda uni o'chirib yuboradi).
 */
export function StartGroups<T>({
  items,
  startOf,
  list,
  children,
}: {
  items: T[];
  /** Kutayotgan buyumda bor; qolgan ro'yxatlar sarlavhasiz chiqadi. */
  startOf: (item: T) => ItemStart | undefined;
  /** Sahifalangan ro'yxat: jami sonlar va kerakli sahifaga o'tish. */
  list?: PaginatedListRenderContext;
  children: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const count = (group: StartGroup) =>
    list?.groups?.[group] ?? items.filter((i) => startOf(i)?.group === group).length;
  useGroupLink(count, list);
  const groups = START_GROUPS.map((group) => ({
    group,
    own: items.filter((i) => startOf(i)?.group === group),
  })).filter(({ own }) => own.length);
  if (!groups.length) return <div className="space-y-4">{items.map(children)}</div>;
  return (
    <div className="space-y-6">
      {groups.map(({ group, own }) => (
        <section key={group} id={startAnchor(group)} className="scroll-mt-24 space-y-3">
          <StageHeading title={t(`tasks.start.group.${group}`)} count={count(group)} />
          <div className="space-y-4">{own.map(children)}</div>
        </section>
      ))}
    </div>
  );
}

/** Havoladagi guruhga bir marta tushadi; u keyingi sahifada bo'lsa — avval o'sha sahifa. */
function useGroupLink(count: (group: StartGroup) => number, list?: PaginatedListRenderContext) {
  const [params, setParams] = useSearchParams();
  const wanted = params.get(START_GROUP_PARAM);
  const asked = useRef(false);
  useEffect(() => {
    const group = START_GROUPS.find((g) => g === wanted);
    if (!group) return;
    const target = document.getElementById(startAnchor(group));
    if (!target) {
      // Guruh keyingi sahifada: o'sha sahifa kelguncha kutamiz.
      if (!list || asked.current || !count(group)) return;
      asked.current = true;
      const before = START_GROUPS.slice(0, START_GROUPS.indexOf(group)).reduce((sum, g) => sum + count(g), 0);
      list.goToPage(Math.floor(before / list.limit) + 1);
      return;
    }
    target.scrollIntoView({ block: 'start' });
    // Bir marta: orqaga qaytganda yoki ro'yxat yangilanganda sahifa sakramasin.
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete(START_GROUP_PARAM);
        return next;
      },
      { replace: true, preventScrollReset: true },
    );
  });
}

export function StageHeading({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="text-sm font-semibold text-foreground">
      {title}
      <span className="ml-2 text-muted-foreground tabular-nums">({count})</span>
    </h2>
  );
}
