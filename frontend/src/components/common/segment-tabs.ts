/**
 * Asosiy segment tablar (Vazifalar, Qayta qo'ng'iroqlar, Mijoz va h.k.)
 *
 * Tanlangan tab QORA, yashil emas: yashil — sahifadagi asosiy amal tugmasi
 * (logo palitrasi, 2026-12-18). Ikkalasi yashil bo'lsa qaysi biri bosiladigan
 * amal ekani bilinmasdi.
 */

export const segmentTabsShell =
  'rounded-lg border border-border bg-card p-1 shadow-[var(--shadow-card)] dark:border-white/15 dark:bg-muted/40';

/**
 * Telefonda ham YONMA-YON: ustma-ust qo'yilganda ikki variantli tanlov
 * (Ro'yxat | Xarita) ikki katta tugmaga o'xshab ekranning yarmini olardi.
 * Sig'maganda gorizontal suriladi.
 */
export const segmentTabsList =
  'h-auto w-full flex-row gap-1 overflow-x-auto bg-transparent p-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';

export const segmentTabsTrigger =
  'group flex-1 shrink-0 gap-2 rounded-md px-3 text-muted-foreground transition-colors sm:px-4 hover:bg-muted/50 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-foreground data-[state=active]:text-background data-[state=active]:shadow-none hover:data-[state=active]:bg-foreground hover:data-[state=active]:text-background dark:data-[state=active]:bg-foreground dark:data-[state=active]:text-background dark:hover:data-[state=active]:bg-foreground dark:hover:data-[state=active]:text-background';

export const segmentTabsCountBadge =
  'inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-muted-foreground group-data-[state=active]:bg-background/20 group-data-[state=active]:text-background';
