/** Asosiy segment tablar (Vazifalar, Qayta qo'ng'iroqlar, Mijoz va h.k.) */

export const segmentTabsShell =
  'rounded-xl border border-border/35 bg-card p-1.5 shadow-[var(--shadow-card)] dark:border-white/15 dark:bg-muted/40';

/**
 * Telefonda ham YONMA-YON: ustma-ust qo'yilganda ikki variantli tanlov
 * (Ro'yxat | Xarita) ikki katta tugmaga o'xshab ekranning yarmini olardi.
 * Sig'maganda gorizontal suriladi.
 */
export const segmentTabsList =
  'h-auto w-full flex-row gap-1 overflow-x-auto bg-transparent p-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const segmentTabsTrigger =
  'group flex-1 shrink-0 gap-2 rounded-lg px-3 text-muted-foreground transition-colors sm:px-4 hover:bg-muted/50 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground dark:data-[state=active]:shadow-md dark:data-[state=active]:shadow-primary/25';

export const segmentTabsCountBadge =
  'inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-muted-foreground group-data-[state=active]:bg-primary-foreground/20 group-data-[state=active]:text-primary-foreground';
