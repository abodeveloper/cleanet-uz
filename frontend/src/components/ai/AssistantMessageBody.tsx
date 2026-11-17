import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import { keepNumbersTogether } from '@/modules/ai-assistant/answer-format';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Download } from 'lucide-react';
import { resources, useTranslation } from '@/i18n';
import { getAssistantNavPages } from '@/modules/ai-assistant/nav-pages';
import { getNestedValue } from '@/i18n/utils';
import { canAccessRoute } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import {
  readTable,
  tableExportRows,
  type AnswerTable,
} from '@/modules/ai-assistant/answer-table';
import { downloadExcelTable } from '@/lib/csv-export';
import type { RichUiEnv } from './rich-ui/library';

/** OpenUI kutubxonasi faqat bloki bor javobda yuklanadi. */
const RichUiView = lazy(() => import('./rich-ui/RichUiView'));

/**
 * Javobdagi jadval: ixcham, eni sig'masa gorizontal suriladi; ostida
 * «Excel» — shu jadvalni yuklab olish.
 */
function AnswerTableView({
  table,
  render,
  exportLabel,
  exportTitle,
}: {
  table: AnswerTable;
  render: (text: string) => ReactNode;
  exportLabel: string;
  exportTitle: string;
}) {
  const download = () => {
    const { headers, rows } = tableExportRows(table);
    const day = new Date().toISOString().slice(0, 10);
    downloadExcelTable({
      filename: `ai-javob-${day}`,
      title: exportTitle,
      subtitle: day,
      headers,
      rows,
    });
  };
  return (
    <div className="space-y-1">
      <div className="overflow-x-auto rounded-lg border border-border/70">
        <table className="w-full border-collapse text-[13px]">
          <thead className="bg-muted/50">
            <tr>
              {table.header.map((h, j) => (
                <th
                  key={j}
                  className="whitespace-nowrap px-2.5 py-2 text-left font-semibold text-muted-foreground"
                >
                  {render(h)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <tr key={r} className="border-t border-border/60">
                {row.map((cell, j) => (
                  <td key={j} className="px-2.5 py-2 align-top">
                    {render(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > 0 && (
        <button
          type="button"
          onClick={download}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Download className="size-3" />
          {exportLabel}
        </button>
      )}
    </div>
  );
}

export type AssistantNavLink = {
  href: string;
  label: string;
  kind: 'order' | 'customer' | 'page';
};

type Props = {
  text: string;
  links?: AssistantNavLink[];
  /** Ichki havolaga bosilganda (masalan mobilda chat yopish). */
  onNavigate?: () => void;
  /**
   * Matndan KEYIN, havolalardan OLDIN — grafik va amal kartasi. Tartib:
   * matn → jadval → grafik → amal → «Ochish» havolalari.
   */
  children?: ReactNode;
  /** Matndan keyingi qism (grafik, amal, havolalar) uchun — yumshoq paydo bo'lish. */
  tailClassName?: string;
  /** Vizual blok (OpenUI Lang, server tekshirgan) va matndagi joyi. */
  ui?: string;
  uiAt?: number;
};

const HREF_NAV_KEY: Record<string, string> = {
  '/': 'nav.dashboard',
  '/orders': 'nav.orders',
  '/orders/new': 'nav.newOrder',
  '/customers': 'nav.customers',
  '/customers/new': 'nav.newCustomer',
  '/debtors': 'nav.debtors',
  '/tasks': 'nav.tasks',
  '/tasks/plan': 'nav.driverPlan',
  '/intake': 'nav.intake',
  '/returned-orders': 'nav.returnedOrders',
  '/ready-orders': 'nav.readyOrders',
  '/dispatch': 'nav.dispatch',
  '/warehouse': 'nav.warehouse',
  '/operations/workshop': 'nav.operationsWorkshop',
  '/operations/logistics': 'nav.logisticsDrivers',
  '/operations/logistics/map': 'nav.logisticsMap',
  '/finance/income': 'nav.income',
  '/finance/expenses': 'nav.expenses',
  '/follow-ups/logs': 'nav.callsLogs',
  '/follow-ups/scheduled': 'nav.callsScheduled',
  '/follow-ups/quality': 'nav.callsQuality',
  '/follow-ups/quality-results': 'nav.callsQualityResults',
  '/follow-ups/telephony': 'nav.callsTelephony',
  '/reports/overview': 'nav.reportsOverview',
  '/reports/orders': 'nav.reportsOrders',
  '/reports/customers': 'nav.reportsCustomers',
  '/reports/finance': 'nav.reportsFinance',
  '/my-work': 'nav.myWork',
  '/my-cash': 'nav.myCash',
  '/my-account': 'nav.myAccount',
  '/settings': 'nav.settings',
  '/companies': 'nav.companies',
};

function isInternalHref(href: string): boolean {
  return href.startsWith('/') && !href.startsWith('//');
}

/**
 * AI ba’zan qoidaga qaramay javob ichida yalang‘och yo‘l yozadi
 * («/tasks sahifasida»). Shu yo‘llarni tanib, sahifa nomi bilan
 * bosiladigan havolaga almashtiramiz.
 *
 * Faqat ma’lum statik sahifalar — noaniq matn havolaga aylanmaydi.
 * Uzunidan qisqasiga: «/orders/new» «/orders» dan oldin tekshiriladi.
 */
const KNOWN_PATHS = Object.keys(HREF_NAV_KEY)
  .filter((href) => href !== '/')
  .sort((a, b) => b.length - a.length);

const INLINE_TOKEN_RE = new RegExp(
  '(\\*\\*[^*]+\\*\\*|`[^`]+`|\\[[^\\]]+\\]\\([^)]+\\)|(?:' +
    KNOWN_PATHS.map((href) => href.replace(/[/-]/g, '\\$&')).join('|') +
    ')/?(?![\\w-]))',
  'g',
);

/**
 * Sahifa nomlarini solishtirish uchun normallashtirish: katta-kichik harf,
 * apostrof turlari va «sahifasi/bo‘limi» qo‘shimchasi hisobga olinmaydi.
 */
function normalizePageLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[‘’ʻʼ`´']/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s+(sahifasi|sahifa|bolimi|bolim|moduli|modul)$/u, '')
    .trim();
}

/**
 * Qisqartirilgan nom menyu nomiga BUTUN SO'Z bo'lib kiradimi: «topshirish» ←
 * «Kassaga topshirish», «statistika» ← «Ish statistikasi» (o'zbekcha
 * egalik/ko'plik qo'shimchasi bilan). Oddiy `includes` «**Telefon**» maydon
 * nomini «Telefoniya» sahifasiga havola qilib yuborardi.
 */
const UZ_WORD_SUFFIX = /^(?:si|i|im|imiz|ingiz|lar|lari|larim|larimiz|ga|da|dan)?$/u;
export function labelContainsWords(label: string, needle: string): boolean {
  const lw = label.split(' ');
  const nw = needle.split(' ');
  for (let i = 0; i + nw.length <= lw.length; i++) {
    const ok = nw.every((w, j) => {
      const word = lw[i + j];
      if (j < nw.length - 1) return word === w;
      return word.startsWith(w) && UZ_WORD_SUFFIX.test(word.slice(w.length));
    });
    if (ok) return true;
  }
  return false;
}

/**
 * Havolaga aylantirish uchun kontekst: ikkalasi ham rolni tekshiradi va
 * ruxsat bo‘lmasa `null` qaytaradi (ya'ni oddiy matn bo‘lib qoladi).
 */
type InlineContext = {
  /** «**Vazifalar**» kabi qalin sahifa nomi → href. */
  hrefFromLabel: (label: string) => string | null;
  /** «/tasks» kabi yalang‘och yo‘l → href. */
  hrefFromPath: (path: string) => string | null;
  /** Yo‘l o‘rniga ko‘rsatiladigan o‘zbekcha sahifa nomi. */
  labelForPath: (path: string) => string;
  onNavigate?: () => void;
};

/** Matnda havolaga aylanadigan sahifalar — pastdagi tugmalarni takrorlamaslik uchun. */
function collectInlineHrefs(text: string, ctx: InlineContext): Set<string> {
  const found = new Set<string>();
  const re = new RegExp(INLINE_TOKEN_RE.source, 'g');
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const token = match[0];
    const href = token.startsWith('**')
      ? ctx.hrefFromLabel(token.slice(2, -2))
      : token.startsWith('/')
        ? ctx.hrefFromPath(token.replace(/\/$/, ''))
        : null;
    if (href) found.add(href);
  }
  return found;
}

const INLINE_LINK_CLASS =
  'text-primary underline-offset-2 hover:underline focus-visible:underline';

function renderInline(text: string, ctx: InlineContext): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = new RegExp(INLINE_TOKEN_RE.source, 'g');
  let last = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = re.exec(text))) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('**')) {
      // Qalin yozilgan sahifa nomi — bosiladigan havola (qalinligi saqlanadi).
      // Matnda AI yozgani emas, menyudagi AYNAN nom ko‘rsatiladi.
      const written = token.slice(2, -2);
      const href = ctx.hrefFromLabel(written);
      parts.push(
        href ? (
          <Link
            key={key++}
            to={href}
            onClick={() => ctx.onNavigate?.()}
            className={cn('font-semibold', INLINE_LINK_CLASS)}
          >
            {ctx.labelForPath(href)}
          </Link>
        ) : (
          <strong key={key++} className="font-semibold text-foreground">
            {written}
          </strong>
        ),
      );
    } else if (token.startsWith('`')) {
      parts.push(
        <span key={key++} className="font-mono text-[13px] text-foreground">
          {token.slice(1, -1)}
        </span>,
      );
    } else if (token.startsWith('/')) {
      const path = token.replace(/\/$/, '');
      const href = ctx.hrefFromPath(path);
      const label = ctx.labelForPath(path);
      parts.push(
        href ? (
          <Link
            key={key++}
            to={href}
            onClick={() => ctx.onNavigate?.()}
            className={cn('font-medium', INLINE_LINK_CLASS)}
          >
            {label}
          </Link>
        ) : (
          <span key={key++}>{label}</span>
        ),
      );
    } else {
      const md = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const href = md?.[2]?.trim() ?? '';
      const label = md?.[1] ?? href;
      if (md && isInternalHref(href)) {
        parts.push(
          <Link
            key={key++}
            to={href}
            onClick={() => ctx.onNavigate?.()}
            className="font-medium text-primary underline-offset-2 hover:underline"
          >
            {label}
          </Link>,
        );
      } else {
        parts.push(label);
      }
    }
    last = match.index + token.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

/**
 * Har variant bitta literal `type` bilan — aks holda TS `block.items` ni
 * torayta olmaydi (union diskriminanti bo‘lsa narrowing ishlamaydi).
 */
type MessageBlock =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; table: AnswerTable };

function parseBlocks(raw: string): MessageBlock[] {
  const lines = raw
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((l) => l.replace(/[ \t]+$/g, ''));

  const blocks: MessageBlock[] = [];

  const pushPara = (text: string) => {
    const t = text.trim();
    if (!t) return;
    if (/^[-_*]{3,}$/.test(t)) return;
    if (t.startsWith('```')) return;
    const heading = t.match(/^#{1,3}\s+(.+)$/);
    if (heading) {
      blocks.push({ type: 'h', text: heading[1] });
      return;
    }
    blocks.push({ type: 'p', text: t });
  };

  let list: { type: 'ul' | 'ol'; items: string[] } | null = null;

  const flushList = () => {
    if (list && list.items.length) blocks.push(list);
    list = null;
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const read = readTable(lines, i);
    if (read) {
      flushList();
      blocks.push({ type: 'table', table: read.table });
      i = read.end - 1;
      continue;
    }
    const ul = line.match(/^\s*[-•*]\s+(.+)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (ul) {
      if (!list || list.type !== 'ul') {
        flushList();
        list = { type: 'ul', items: [] };
      }
      list.items.push(ul[1]);
      continue;
    }
    if (ol) {
      if (!list || list.type !== 'ol') {
        flushList();
        list = { type: 'ol', items: [] };
      }
      list.items.push(ol[1]);
      continue;
    }
    flushList();
    if (!line.trim()) continue;
    // Taklif savol qatori («[[Kim sabab?]]») — tugma bo'lib chiqadi, matnda
    // emas. Eski saqlangan javoblarda xom qolgan bo'lishi mumkin.
    if (/^\s*(?:[-*•]\s*)?\[\[.+\]\]\s*$/.test(line)) continue;
    pushPara(line);
  }
  flushList();
  return blocks;
}

export function AssistantMessageBody({
  text: raw,
  links = [],
  onNavigate,
  children,
  tailClassName,
  ui,
  uiAt,
}: Props) {
  // Blok matnning o'rtasida turadi: matn shu joyda ikkiga bo'linadi.
  const at = ui ? Math.max(0, Math.min(uiAt ?? raw.length, raw.length)) : raw.length;
  const text = useMemo(() => keepNumbersTogether(raw), [raw]);
  const head = useMemo(() => keepNumbersTogether(raw.slice(0, at)), [raw, at]);
  const tail = useMemo(() => keepNumbersTogether(raw.slice(at)), [raw, at]);
  const { t, locale } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const headBlocks = parseBlocks(head);
  const tailBlocks = ui ? parseBlocks(tail) : [];

  // Nom avval menyudan olinadi — statik xarita hamma sahifani qamramaydi
  // (masalan «/users», «/payroll»), aks holda nom o‘rniga yo‘l ko‘rinardi.
  const labelKeyByHref = useMemo(() => {
    const map = new Map<string, string>();
    for (const page of getAssistantNavPages(role)) {
      map.set(page.href, page.labelKey);
    }
    return map;
  }, [role]);

  const pageLabel = (href: string) => {
    const key = labelKeyByHref.get(href) ?? HREF_NAV_KEY[href];
    return key ? t(key as 'nav.orders') : href;
  };

  // Havola qilinadigan sahifalar — FAQAT foydalanuvchi menyusidagilari
  // (sidebar bilan bir manbadan). Marshrutga ruxsat borligi yetarli emas:
  // masalan «/my-reports» ochiladi, lekin menyuda yo‘q — unga havola bermaymiz.
  //
  // Indeks BARCHA tillar bo‘yicha quriladi: backend AI ga ro‘yxatni bir tilda
  // beradi, foydalanuvchi esa boshqa tilda bo‘lishi mumkin.
  const menuPages = useMemo(
    () => [...labelKeyByHref].map(([href, labelKey]) => ({ href, labelKey })),
    [labelKeyByHref],
  );

  const pageIndex = useMemo(() => {
    const entries: Array<{ href: string; label: string }> = [];
    const seen = new Set<string>();
    for (const { href, labelKey } of menuPages) {
      for (const dict of Object.values(resources)) {
        const raw = getNestedValue(dict as Record<string, unknown>, labelKey);
        if (typeof raw !== 'string') continue;
        const label = normalizePageLabel(raw);
        if (!label || seen.has(`${href}|${label}`)) continue;
        seen.add(`${href}|${label}`);
        entries.push({ href, label });
      }
    }
    return entries;
  }, [menuPages]);

  const menuHrefs = useMemo(
    () => new Set(menuPages.map((p) => p.href)),
    [menuPages],
  );

  const inlineCtx: InlineContext = useMemo(() => {
    const allowed = (href: string | undefined) =>
      href && canAccessRoute(role, href) ? href : null;

    /**
     * AI nomni menyudagidek yozishi kerak, lekin ba’zan qisqartiradi
     * («Statistika» ← «Ish statistikasi», «Topshirish» ← «Kassaga topshirish»).
     * Avval aniq moslik; topilmasa — YAGONA nomga qism sifatida kirsa.
     *
     * Qism nomning KAMIDA 60% ini qoplashi shart: aks holda oddiy so‘z
     * («ishlar» → «Bajarilgan ishlarim») xato havolaga aylanadi.
     * Bir nechta nomga to‘g‘ri kelsa noaniq deb hisoblanadi va havola
     * qilinmaydi — noto‘g‘ri sahifaga yuborgandan ko‘ra shunisi yaxshi.
     */
    /** Bir nechta sahifaga to‘g‘ri kelsa — noaniq, havola qilinmaydi. */
    const onlyHref = (
      matches: Array<{ href: string }>,
    ): string | undefined => {
      const hrefs = new Set(matches.map((m) => m.href));
      return hrefs.size === 1 ? matches[0].href : undefined;
    };

    const findPageHref = (raw: string): string | undefined => {
      const needle = normalizePageLabel(raw);
      if (!needle) return undefined;
      const exact = onlyHref(
        pageIndex.filter((entry) => entry.label === needle),
      );
      if (exact) return exact;
      if (needle.length < 5) return undefined;
      return onlyHref(
        pageIndex.filter(
          (entry) =>
            labelContainsWords(entry.label, needle) &&
            needle.length / entry.label.length >= 0.6,
        ),
      );
    };

    return {
      hrefFromLabel: (label) => allowed(findPageHref(label)),
      hrefFromPath: (path) => allowed(menuHrefs.has(path) ? path : undefined),
      labelForPath: (path) => (menuHrefs.has(path) ? pageLabel(path) : path),
      onNavigate,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageIndex, menuHrefs, role, t, onNavigate]);

  // Matn ichida havola bo‘lgan sahifa pastdagi tugmalarda takrorlanmaydi;
  // buyurtma/mijoz tugmalari esa har doim qoladi.
  const inlineHrefs = useMemo(
    () => collectInlineHrefs(text, inlineCtx),
    [text, inlineCtx],
  );

  const visibleLinks = links.filter(
    (l) =>
      isInternalHref(l.href) &&
      canAccessRoute(role, l.href) &&
      !(l.kind === 'page' && inlineHrefs.has(l.href)),
  );

  const linkLabel = (link: AssistantNavLink) => {
    const key = HREF_NAV_KEY[link.href];
    if (key) return t(key as 'nav.orders');
    return link.label;
  };

  const renderBlocks = (blocks: MessageBlock[], prefix: string) =>
    blocks.map((block, i) => {
          if (block.type === 'h') {
            return (
              <p
                key={`${prefix}${i}`}
                className="pt-1 text-[15px] font-semibold leading-snug"
              >
                {renderInline(block.text, inlineCtx)}
              </p>
            );
          }
          if (block.type === 'p') {
            return <p key={`${prefix}${i}`}>{renderInline(block.text, inlineCtx)}</p>;
          }
          if (block.type === 'table') {
            return (
              <AnswerTableView
                key={`${prefix}${i}`}
                table={block.table}
                render={(text) => renderInline(text, inlineCtx)}
                exportLabel={t('assistant.table.excel')}
                exportTitle={t('assistant.table.exportTitle')}
              />
            );
          }
          const List = block.type === 'ol' ? 'ol' : 'ul';
          return (
            <List
              key={`${prefix}${i}`}
              className={cn(
                'space-y-1.5 pl-5',
                block.type === 'ol' ? 'list-decimal' : 'list-disc',
              )}
            >
              {block.items.map((item, j) => (
                <li key={j} className="pl-1 marker:text-muted-foreground">
                  {renderInline(item, inlineCtx)}
                </li>
              ))}
            </List>
          );
    });

  // Jadval katagi: matndagidek havolalar va «№ 12» — o'sha buyurtmaga.
  const orderHref = (cell: string) => {
    const m = /^№\s?(\d+)$/.exec(cell.trim());
    if (!m) return undefined;
    return links.find(
      (l) => l.kind === 'order' && new RegExp(`№\\s?${m[1]}(?!\\d)`).test(l.label),
    )?.href;
  };
  const richEnv: RichUiEnv = {
    renderCell: (cell) => {
      const href = orderHref(cell);
      return href ? (
        <Link to={href} onClick={() => onNavigate?.()} className="font-medium text-primary hover:underline">
          {cell}
        </Link>
      ) : (
        renderInline(cell, inlineCtx)
      );
    },
    excelLabel: t('assistant.table.excel'),
    exportTitle: t('assistant.table.exportTitle'),
    totalLabel: t('assistant.chartTotal'),
    locale,
  };

  return (
    <div className="space-y-3">
      {/* Matn o'lchami va oralig'i ChatGPT/Claude kabi: 14 px, keng qator. */}
      <div className="space-y-3 text-[14px] leading-[1.65] text-foreground">
        {renderBlocks(headBlocks, 'h')}
        {ui ? (
          <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-muted/50" />}>
            <RichUiView ui={ui} env={richEnv} />
          </Suspense>
        ) : null}
        {renderBlocks(tailBlocks, 't')}
      </div>

      {(children || visibleLinks.length > 0) && (
        <div className={cn('space-y-3', tailClassName)}>
          {children}
          {visibleLinks.length > 0 && (
            <div className="border-t border-border/60 pt-2">
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {t('assistant.linksTitle')}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {visibleLinks.map((link) => (
                  <Link
                    key={link.href}
                    to={link.href}
                    onClick={() => onNavigate?.()}
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary hover:text-primary-foreground"
                  >
                    <span className="truncate">{linkLabel(link)}</span>
                    <ArrowUpRight className="size-3 shrink-0" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
