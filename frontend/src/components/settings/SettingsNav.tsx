import { useMemo, useState, type ReactNode } from "react";
import { Search } from "lucide-react";
import { useTranslation } from "@/i18n";
import { Input } from "@/components/ui/input";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  normalizeSearch,
  type SettingsNavGroup,
  type SettingsNavItem,
} from "./settings-nav";

// Guruh sarlavhasi bandlardan aniq ajralsin: to'qroq rang va ostida havo.
// (Och kulrang kichik yozuv bandlar orasida yo'qolib, hammasi bitta
// ro'yxatdek ko'rinardi — foydalanuvchi ko'rsatgan, 2026-12-04.)
const navGroupLabel =
  "hidden px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/55 lg:block";

// Guruhlar orasida chiziq: telefonda (gorizontal qator) guruh qobig'i
// yo'qoladi (`contents`), desktopda har guruh — alohida blok.
const navGroupBlock =
  "contents lg:flex lg:flex-col lg:gap-0.5 lg:[&:not(:first-child)]:mt-2 lg:[&:not(:first-child)]:border-t lg:[&:not(:first-child)]:border-foreground/10 lg:[&:not(:first-child)]:pt-3";

const navItem =
  "relative flex min-h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 dark:hover:text-foreground data-[state=active]:bg-primary/10 data-[state=active]:font-medium data-[state=active]:text-foreground data-[state=active]:shadow-none [&_svg]:text-muted-foreground/60 hover:[&_svg]:text-foreground data-[state=active]:[&_svg]:text-primary lg:w-full lg:justify-start lg:before:absolute lg:before:left-0 lg:before:top-1/2 lg:before:h-5 lg:before:w-[3px] lg:before:-translate-y-1/2 lg:before:rounded-r-full lg:before:bg-primary lg:before:opacity-0 lg:before:content-[''] lg:data-[state=active]:before:opacity-100";

// Desktopda ro'yxat SCROLLDA QOTIB turadi (`lg:sticky`): pastga tushgan odam
// boshqa bo'limga o'tish uchun sahifani qaytadan tepaga aylantirmasin. Menyuning
// O'ZI past ekranga sig'masligi mumkin — balandlik cheklanadi va u o'z ichida
// aylanadi, aks holda oxirgi bandlar ekran ostida qolib, bosib bo'lmasdi.
// Telefonda — tepada gorizontal aylanadigan qator.

/** Qidiruv shu qadar ko'p band bo'lganda chiqadi — shaxsiy 5 ta bandga keraksiz. */
const SEARCH_MIN_ITEMS = 9;

/**
 * Sozlamalarning chap menyusi: guruhlar va (bandlar ko'p bo'lsa) qidiruv.
 * Qidiruv band nomi BILAN birga sahifadagi karta sarlavhalari bo'yicha ham
 * topadi: «QR yorliq» deb yozgan rahbar «Nazorat» sahifasiga tushadi.
 */
export function SettingsNav({
  groups,
  footer,
}: {
  groups: readonly SettingsNavGroup[];
  footer?: ReactNode;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const showSearch = total >= SEARCH_MIN_ITEMS;

  const matches = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return null;
    return groups
      .flatMap((g) => g.items)
      .filter((item) =>
        normalizeSearch(
          [item.labelKey, ...(item.keywordKeys ?? [])].map((k) => t(k)).join(" "),
        ).includes(q),
      );
  }, [groups, query, t]);

  const renderItem = (item: SettingsNavItem) => {
    const Icon = item.icon;
    return (
      <TabsTrigger key={item.value} value={item.value} className={navItem}>
        <Icon className="size-4 shrink-0" />
        {t(item.labelKey)}
      </TabsTrigger>
    );
  };

  return (
    <div className="flex w-full flex-col gap-2 lg:sticky lg:top-20 lg:w-56 lg:shrink-0">
      {showSearch && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("settings.search.placeholder")}
            aria-label={t("settings.search.placeholder")}
            className="h-10 bg-card pl-9"
          />
        </div>
      )}
      <TabsList className="flex h-auto w-full justify-start gap-1 overflow-x-auto rounded-xl bg-card p-1.5 shadow-[var(--shadow-card)] lg:max-h-[calc(100vh_-_9rem)] lg:flex-col lg:items-stretch lg:overflow-y-auto lg:overflow-x-hidden lg:p-2">
        {matches ? (
          matches.length ? (
            matches.map(renderItem)
          ) : (
            <p className="px-3 py-2 text-sm text-muted-foreground">
              {t("settings.search.empty")}
            </p>
          )
        ) : (
          groups.map((group) => (
            <div key={group.labelKey} className={navGroupBlock}>
              {groups.length > 1 && (
                <span role="presentation" className={navGroupLabel}>
                  {t(group.labelKey)}
                </span>
              )}
              {group.items.map(renderItem)}
            </div>
          ))
        )}
        {footer}
      </TabsList>
    </div>
  );
}
