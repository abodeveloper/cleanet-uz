/** Vazifalar sahifasida tab darajalarini vizual ajratish */

export {
  segmentTabsShell as taskMainTabsShell,
  segmentTabsList as taskMainTabsList,
  segmentTabsTrigger as taskMainTabsTrigger,
  segmentTabsCountBadge as taskMainTabsCountBadge,
} from '@/components/common/segment-tabs';

/**
 * To'rtta yorliq telefonda teng ustunlarda, soni ostida: yonma-yon turganda
 * oxirgisi ekrandan chiqib, borligi ham bilinmasdi (egasi, 2026-12-22).
 */
export const phoneFourTabs = {
  list: 'max-sm:grid max-sm:grid-cols-4 max-sm:gap-0.5',
  trigger: 'max-sm:h-auto max-sm:min-w-0 max-sm:flex-col max-sm:gap-1 max-sm:px-0.5 max-sm:py-1.5 max-sm:text-xs',
};

/** Ichki tablar — pastki chiziq (inset shadow: tab va umumiy chiziq bir qatorda) */
export const taskSubTabsList =
  'flex h-10 w-full [overflow-anchor:none] items-stretch justify-start gap-0 overflow-x-auto rounded-none border-0 bg-transparent p-0 shadow-[inset_0_-1px_0_0_var(--color-border)] [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const taskSubTabsTrigger =
  'group inline-flex h-full shrink-0 items-center gap-1.5 rounded-none border-0 bg-transparent px-3 py-0 text-sm font-medium text-muted-foreground shadow-none sm:px-4 ring-0 transition-[color,box-shadow] duration-150 hover:text-foreground focus-visible:ring-0 data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-[inset_0_-2px_0_0_var(--color-primary)]';

export const taskSubTabsPanel =
  'mt-5 min-h-[220px] focus-visible:outline-none data-[state=inactive]:hidden';

export const taskSubTabsCountBadge =
  'inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-muted-foreground group-data-[state=active]:bg-primary/15 group-data-[state=active]:text-primary';
