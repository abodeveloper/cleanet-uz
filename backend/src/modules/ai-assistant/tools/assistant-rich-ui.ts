/**
 * Javobdagi VIZUAL BLOK — OpenUI Lang (```openui … ```), OpenUI'ning O'Z
 * komponentlari (`@openuidev/react-ui`; ro'yxat — generated katalog). Model
 * ekranni o'zi tuzadi, server uni TEKSHIRADI va normal shaklda qayta yozadi:
 *
 * - faqat katalogdagi komponentlar; `$holat`, `Query`, `@Filter` kabi brauzer
 *   funksiyalari yo'q (ma'lumot serverda tool'lardan olinadi);
 * - amallar: `@ToAssistant("…")` (savol yuboradi) va `@OpenUrl("/…")` —
 *   faqat tizim ichidagi manzil;
 * - RAQAM qoidasi: ma'lumot komponentlari (grafik, jadval, kartalar,
 *   ko'rsatkich) ichidagi har raqam tool natijasida AYNAN bo'lishi shart —
 *   kichik songa ham ruxsat yo'q. Oddiy matnda (izoh, qadamlar) 10 dan
 *   kattasi asosli bo'lsin; forma sozlamalari (min, max, qator soni) —
 *   ma'lumot emas, tekshirilmaydi;
 * - jadval kaliti (birinchi ustun) ma'lumotda bo'lsin — to'qilgan ism yo'q;
 * - tasdiqlanmagan element jim tashlanadi; bo'sh qolgan konteyner ham;
 *   hamma qiymati nol grafik chizilmaydi.
 * Sof.
 */
import { numbersIn } from '../analytics/weekly-brief-rules';
import { orderNoSign } from './assistant-answer-codes';
import { chartToOpenUi, type AssistantChart } from './assistant-charts';
import { RICH_UI_ALLOWED } from './assistant-rich-ui-catalog.generated';

/** Javob matnida blok turgan joy — keyin `uiAt` indeksiga aylanadi. */
export const RICH_UI_SENTINEL = '\u0000UI\u0000';

const FENCE_RE = /```\s*openui[^\n]*\n([\s\S]*?)(?:```|$)/i;
const MAX_NODES = 1500;
const MAX_STR = 400;

const ALLOWED = new Set(RICH_UI_ALLOWED);

/** Ma'lumot ko'rsatadigan komponentlar — ichidagi HAR raqam asosli bo'lsin. */
const DATA_COMPONENT =
  /Chart$|^(Series|Slice|Point|ScatterSeries|Table|Col|EntityList|TagBlock|Tag|MetricIndicatorInline|MetricIndicatorWithStrikethrough|SnippetCardBlock|SnippetCardItem|OverviewCardBlock|OverviewCardItem|ContextCardBlock|ContextCardItem|CompositeCardBlock|CompositeCardItem|BoldText|Text|IconText)$/;
/** Forma — raqamlar sozlama (min/max/qator), ma'lumot emas. */
const FORM_COMPONENT =
  /^(Form|FormControl|Input|TextArea|Select|SelectItem|DatePicker|Slider|CheckBoxGroup|CheckBoxItem|RadioGroup|RadioItem|SwitchGroup|SwitchItem|Chips|ChipItem|OptionCards|OptionCard|Label|Buttons|Button|IconButton|Icon)$/;
const CHART_WITH_SERIES = /^(BarChart|LineChart|AreaChart|RadarChart|HorizontalBarChart)$/;
const LEADING_ID = /^(SnippetCardItem|OverviewCardItem|ContextCardItem|CompositeCardItem)$/;
const CHART_WITH_VALUES = /^(PieChart|RadialChart|SingleStackedBarChart)$/;

type Node =
  | { t: 'call'; name: string; args: Node[] }
  | { t: 'step'; name: string; args: Node[] }
  | { t: 'list'; items: Node[] }
  | { t: 'obj'; entries: Array<[string, Node]> }
  | { t: 'str'; v: string }
  | { t: 'num'; v: number; raw: string }
  | { t: 'ref'; name: string }
  | { t: 'lit'; v: boolean | null };

/** Javobdan blokni ajratadi: matnda o'rniga belgi qoladi. */
export function extractRichUi(text: string): { text: string; block: string | null } {
  const m = FENCE_RE.exec(text);
  if (!m) return { text, block: null };
  const before = text.slice(0, m.index).trimEnd();
  const after = text.slice(m.index + m[0].length).trimStart();
  return {
    text: `${before}\n\n${RICH_UI_SENTINEL}\n\n${after}`.trim(),
    block: m[1],
  };
}

/** Belgini matndan olib, joyini qaytaradi (belgi yo'q — matn oxiri). */
export function takeSentinel(text: string): { text: string; uiAt: number } {
  const i = text.indexOf(RICH_UI_SENTINEL);
  if (i < 0) return { text, uiAt: text.length };
  const before = text.slice(0, i).trimEnd();
  const after = text.slice(i + RICH_UI_SENTINEL.length).trimStart();
  return {
    text: after ? `${before}\n\n${after}` : before,
    uiAt: before.length,
  };
}

// ── Parser (OpenUI Lang: `nom = Ifoda`) ───────────────────────────────────

function tokenize(src: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i += 1; // izoh
    } else if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) {
          s += src[j + 1] === 'n' ? '\n' : src[j + 1];
          j += 2;
        } else {
          s += src[j];
          j += 1;
        }
      }
      if (j >= src.length) return null;
      out.push(`"${s}`);
      i = j + 1;
    } else if ('()[]{},=:'.includes(c)) {
      out.push(c);
      i += 1;
    } else {
      const m = /^-?\d+(?:\.\d+)?|^@?[A-Za-z_$][\w$]*/.exec(src.slice(i));
      if (!m) return null; // ternar, solishtirish va h.k. — bizda yo'q
      out.push(m[0]);
      i += m[0].length;
    }
  }
  return out;
}

function parseArgs(tokens: string[], pos: { i: number }, close: string): Node[] | null {
  const args: Node[] = [];
  while (tokens[pos.i] !== close) {
    if (tokens[pos.i] === undefined) return null;
    const a = parseExpr(tokens, pos);
    if (!a) return null;
    args.push(a);
    if (tokens[pos.i] === ',') pos.i += 1;
    else if (tokens[pos.i] !== close) return null;
  }
  pos.i += 1;
  return args;
}

function parseExpr(tokens: string[], pos: { i: number }): Node | null {
  const tok = tokens[pos.i];
  if (tok === undefined) return null;
  if (tok.startsWith('"')) {
    pos.i += 1;
    return { t: 'str', v: tok.slice(1) };
  }
  if (/^-?\d/.test(tok)) {
    pos.i += 1;
    return { t: 'num', v: Number(tok), raw: tok };
  }
  if (tok === '[') {
    pos.i += 1;
    const items = parseArgs(tokens, pos, ']');
    return items ? { t: 'list', items } : null;
  }
  if (tok === '{') {
    pos.i += 1;
    const entries: Array<[string, Node]> = [];
    while (tokens[pos.i] !== '}') {
      const key = tokens[pos.i];
      if (key === undefined || tokens[pos.i + 1] !== ':') return null;
      pos.i += 2;
      const v = parseExpr(tokens, pos);
      if (!v) return null;
      entries.push([key.startsWith('"') ? key.slice(1) : key, v]);
      if (tokens[pos.i] === ',') pos.i += 1;
      else if (tokens[pos.i] !== '}') return null;
    }
    pos.i += 1;
    return { t: 'obj', entries };
  }
  if (/^@?[A-Za-z_$]/.test(tok)) {
    pos.i += 1;
    if (tok === 'true' || tok === 'false') return { t: 'lit', v: tok === 'true' };
    if (tok === 'null') return { t: 'lit', v: null };
    if (tokens[pos.i] === '(') {
      pos.i += 1;
      const args = parseArgs(tokens, pos, ')');
      if (!args) return null;
      return tok.startsWith('@')
        ? { t: 'step', name: tok.slice(1), args }
        : { t: 'call', name: tok, args };
    }
    return { t: 'ref', name: tok };
  }
  return null;
}

/** `nom = …` bayonotlari; buzilgan bayonot tashlanadi, qolgani o'qiladi. */
export function parseStatements(block: string): Map<string, Node> {
  const out = new Map<string, Node>();
  // Har bayonot yangi qatordan `nom =` bilan boshlanadi — bittasi buzilsa
  // qolganlari yo'qolmasin.
  const chunks = block.split(/\n(?=[A-Za-z_$][\w$]*\s*=)/);
  for (const chunk of chunks) {
    const tokens = tokenize(chunk);
    if (!tokens || tokens.length < 3 || tokens[1] !== '=') continue;
    const pos = { i: 2 };
    const expr = parseExpr(tokens, pos);
    if (expr && pos.i === tokens.length) out.set(tokens[0], expr);
  }
  return out;
}

// ── Tekshiruv va qayta yozish ─────────────────────────────────────────────

type Ctx = {
  defs: Map<string, Node>;
  allowed: Set<string>;
  factsLower: string;
  dropped: string[];
  seen: Set<string>;
  budget: number;
  autoId: number;
};

type Mode = 'data' | 'text' | 'form';

const normText = (s: string) =>
  s.toLowerCase().replace(/[‘’ʻʼ`´']/g, '').replace(/[ \s]+/g, ' ').trim();

/**
 * Ekran matni: «#12» → «№ 12», tutuq belgisi bitta («so'm» → «so‘m»),
 * foizda vergul («46.2%» → «46,2%»). Sana («12.11») tegilmaydi.
 */
const clip = (s: string) =>
  orderNoSign(s)
    .replace(/'/g, '‘')
    .replace(/(\d)\.(\d+)\s?%/g, '$1,$2%')
    .slice(0, MAX_STR);

function grounded(text: string, ctx: Ctx, mode: Mode): boolean {
  if (mode === 'form') return true;
  return numbersIn(text).every((n) => {
    if (ctx.allowed.has(n)) return true;
    // Oddiy matnda kichik butun son — gap tuzilishi («3 qadam»), dalil emas.
    const v = Number(n);
    return mode === 'text' && Number.isInteger(v) && Math.abs(v) <= 10;
  });
}

function resolve(node: Node | undefined, ctx: Ctx, depth = 0): Node | undefined {
  if (!node || depth > 8) return undefined;
  if (node.t !== 'ref') return node;
  if (ctx.seen.has(node.name)) return undefined; // aylana
  ctx.seen.add(node.name);
  const r = resolve(ctx.defs.get(node.name), ctx, depth + 1);
  ctx.seen.delete(node.name);
  return r;
}

const q = (s: string) =>
  `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

/** Elementni qayta yozadi; `null` — tashlandi. */
function rebuild(node: Node | undefined, ctx: Ctx, mode: Mode, where: string): string | null {
  if (--ctx.budget < 0) return null;
  const n = resolve(node, ctx);
  if (!n) return null;
  switch (n.t) {
    case 'str': {
      const v = clip(n.v);
      if (!grounded(v, ctx, mode)) {
        ctx.dropped.push(`${where}:"${v.slice(0, 30)}"`);
        return null;
      }
      return q(v);
    }
    case 'num':
      if (!grounded(n.raw, ctx, mode)) {
        ctx.dropped.push(`${where}:${n.raw}`);
        return null;
      }
      return n.raw;
    case 'lit':
      return String(n.v);
    case 'ref':
      return null;
    case 'list': {
      const built = n.items.map((x, i) => rebuild(x, ctx, mode, `${where}[${i}]`));
      // Qiymatlar ro'yxati (grafik sonlari, yorliqlar, ustun kataklari):
      // bittasi tashlansa qolganlari siljib, BOSHQA yorliqqa tushardi —
      // shuning uchun butun ro'yxat tashlanadi. Komponentlar ro'yxatidan esa
      // faqat yaroqsiz element olinadi.
      const primitive = n.items.every((x) => {
        const r = resolve(x, ctx);
        return r?.t === 'num' || r?.t === 'str' || r?.t === 'lit';
      });
      if (primitive && built.some((x) => x === null)) return null;
      const items = built.filter((x): x is string => x !== null);
      // Ro'yxat bo'shab qolsa (hammasi tashlandi) — ota element ham yo'q.
      if (n.items.length && !items.length) return null;
      return `[${items.join(', ')}]`;
    }
    case 'obj': {
      const parts: string[] = [];
      for (const [k, v] of n.entries) {
        const r = rebuild(v, ctx, mode, `${where}.${k}`);
        if (r === null) return null;
        parts.push(`${/^[A-Za-z_]\w*$/.test(k) ? k : q(k)}: ${r}`);
      }
      return `{${parts.join(', ')}}`;
    }
    case 'step':
      return rebuildStep(n, ctx, where);
    case 'call':
      return rebuildCall(n, ctx, mode, where);
  }
}

function rebuildStep(n: Extract<Node, { t: 'step' }>, ctx: Ctx, where: string): string | null {
  const arg = resolve(n.args[0], ctx);
  if (arg?.t !== 'str') return null;
  if (n.name === 'ToAssistant') return `@ToAssistant(${q(clip(arg.v).slice(0, 200))})`;
  // Faqat tizim ichidagi sahifa — tashqi havola javobga tushmasin.
  if (n.name === 'OpenUrl' && /^\/(?!\/)[\w\-/?=&.%]*$/.test(arg.v)) {
    return `@OpenUrl(${q(arg.v)})`;
  }
  ctx.dropped.push(`${where}:@${n.name}`);
  return null;
}

function rebuildCall(
  n: Extract<Node, { t: 'call' }>,
  ctx: Ctx,
  parentMode: Mode,
  where: string,
): string | null {
  if (n.name === 'Action') {
    const steps = resolve(n.args[0], ctx);
    if (steps?.t !== 'list') return null;
    const out = steps.items
      .map((s, i) => {
        const r = resolve(s, ctx);
        return r?.t === 'step' ? rebuildStep(r, ctx, `${where}.step${i}`) : null;
      })
      .filter((x): x is string => !!x);
    return out.length ? `Action([${out.join(', ')}])` : null;
  }
  if (!ALLOWED.has(n.name)) {
    ctx.dropped.push(`${where}:${n.name}?`);
    return null;
  }
  const mode: Mode = FORM_COMPONENT.test(n.name)
    ? 'form'
    : DATA_COMPONENT.test(n.name) || parentMode === 'data'
      ? 'data'
      : 'text';
  const at = `${where}>${n.name}`;

  if (n.name === 'Table') return rebuildTable(n, ctx, at);
  // `id?` birinchi turadigan kartalar: model id ni tushirib qoldirsa
  // argumentlar siljiydi (sarlavha id o'rniga tushadi) — id o'zi qo'yiladi.
  if (LEADING_ID.test(n.name) && resolve(n.args[0], ctx)?.t !== 'str') {
    ctx.autoId += 1;
    // Raqamsiz (id ichidagi raqam asossiz son bo'lib tashlanardi): ka, kb, kc …
    const id = `k${String.fromCharCode(96 + ((ctx.autoId - 1) % 26) + 1)}`;
    n = { ...n, args: [{ t: 'str', v: id }, ...n.args] };
  }
  if (CHART_WITH_VALUES.test(n.name) && !nonZero(n.args[1], ctx)) {
    ctx.dropped.push(`${at}:zero`);
    return null;
  }

  const args: string[] = [];
  for (let i = 0; i < n.args.length; i += 1) {
    const r = rebuild(n.args[i], ctx, mode, `${at}#${i}`);
    if (r === null) {
      ctx.dropped.push(`${at}#${i}`);
      return null;
    }
    args.push(r);
  }
  // Grafik: hamma seriya nol bo'lsa chizilmaydi.
  if (CHART_WITH_SERIES.test(n.name)) {
    const series = resolve(n.args[1], ctx);
    if (series?.t !== 'list' || !series.items.some((s) => seriesNonZero(s, ctx))) {
      ctx.dropped.push(`${at}:zero`);
      return null;
    }
    // Radar — o'qlar BITTA shkalada: so'm va dona aralashsa (tushum 0, chiqim
    // 6 372 700, buyurtma 13) bitta o'q chiziladi, qolgani nuqtaga tushadi.
    if (n.name === 'RadarChart' && radarScaleBroken(series.items, ctx)) {
      ctx.dropped.push(`${at}:scale`);
      return null;
    }
  }
  return `${n.name}(${args.join(', ')})`;
}

/** Radar qiymatlari bir shkalada emas — eng kattasi eng kichigidan 20 baravardan ko'p. */
export const RADAR_MAX_SPREAD = 20;
function radarScaleBroken(series: Node[], ctx: Ctx): boolean {
  const vals = series
    .flatMap((s) => {
      const r = resolve(s, ctx);
      return r?.t === 'call' ? numbersOf(r.args[1], ctx) : [];
    })
    .map(Math.abs)
    .filter((v) => v > 0);
  if (!vals.length) return false;
  return Math.max(...vals) / Math.max(Math.min(...vals), 1) > RADAR_MAX_SPREAD;
}

function numbersOf(node: Node | undefined, ctx: Ctx): number[] {
  const r = resolve(node, ctx);
  if (r?.t !== 'list') return [];
  return r.items.flatMap((x) => {
    const v = resolve(x, ctx);
    return v?.t === 'num' ? [v.v] : [];
  });
}
const nonZero = (node: Node | undefined, ctx: Ctx) => numbersOf(node, ctx).some((v) => v !== 0);
function seriesNonZero(s: Node, ctx: Ctx): boolean {
  const r = resolve(s, ctx);
  return r?.t === 'call' && nonZero(r.args[1], ctx);
}

/** Jadval: qatorlar bo'yicha — kaliti yoki raqami asossiz qator tashlanadi. */
function rebuildTable(n: Extract<Node, { t: 'call' }>, ctx: Ctx, at: string): string | null {
  const colList = resolve(n.args[0], ctx);
  if (colList?.t !== 'list') return null;
  const cols: Array<{ label: string; cells: Node[]; type?: string }> = [];
  for (const c of colList.items.slice(0, 8)) {
    const cn = resolve(c, ctx);
    if (cn?.t !== 'call' || cn.name !== 'Col') continue;
    const label = resolve(cn.args[0], ctx);
    const data = resolve(cn.args[1], ctx);
    const type = resolve(cn.args[2], ctx);
    if (label?.t !== 'str' || data?.t !== 'list') continue;
    cols.push({ label: clip(label.v), cells: data.items, type: type?.t === 'str' ? type.v : undefined });
  }
  if (cols.length < 2) return null;
  const rows = Math.min(...cols.map((c) => c.cells.length), 40);
  const out: string[][] = cols.map(() => []);
  for (let r = 0; r < rows; r += 1) {
    const key = resolve(cols[0].cells[r], ctx);
    const keyText = key?.t === 'str' ? clip(key.v) : key?.t === 'num' ? key.raw : '';
    const keyOk =
      numbersIn(keyText).length > 0
        ? grounded(keyText, ctx, 'data')
        : !keyText || ctx.factsLower.includes(normText(keyText));
    const cells = cols.map((c, j) => rebuild(c.cells[r], ctx, 'data', `${at}r${r}c${j}`));
    if (keyOk && cells.every((x) => x !== null)) {
      cells.forEach((x, j) => out[j].push(x as string));
    } else {
      ctx.dropped.push(`${at}:row${r + 1}`);
    }
  }
  if (!out[0].length) return null;
  return `Table([${cols
    .map((c, j) => `Col(${q(c.label)}, [${out[j].join(', ')}]${c.type ? `, ${q(c.type)}` : ''})`)
    .join(', ')}])`;
}

export type RichUiCheck = {
  /** Tekshirilgan, normal shakldagi OpenUI Lang; hech narsa qolmasa `null`. */
  ui: string | null;
  /** Tashlangan elementlar (jurnal uchun). */
  dropped: string[];
  hasChart: boolean;
};

/**
 * Blokni tekshiradi. `facts` — modelga berilgan tool natijalari, bilim
 * bazasi va savol: raqam faqat shu yerda bo'lsa qabul qilinadi.
 */
export function checkRichUi(block: string, facts: string): RichUiCheck {
  const ctx: Ctx = {
    defs: parseStatements(block),
    allowed: new Set(numbersIn(facts)),
    factsLower: normText(facts),
    dropped: [],
    seen: new Set(),
    budget: MAX_NODES,
    autoId: 0,
  };
  const root = resolve(ctx.defs.get('root'), ctx);
  const children =
    root?.t === 'call' && root.name === 'Stack'
      ? resolve(root.args[0], ctx)
      : root?.t === 'call'
        ? ({ t: 'list', items: [root] } as Node)
        : undefined;
  if (children?.t !== 'list') return { ui: null, dropped: ['root'], hasChart: false };
  const parts = children.items
    .map((c, i) => rebuild(c, ctx, 'text', `el${i + 1}`))
    .filter((x): x is string => !!x && x !== '[]')
    .slice(0, 8);
  if (!parts.length) return { ui: null, dropped: ctx.dropped, hasChart: false };
  return {
    ui: [
      `root = Stack([${parts.map((_, i) => `e${i + 1}`).join(', ')}])`,
      ...parts.map((p, i) => `e${i + 1} = ${p}`),
    ].join('\n'),
    dropped: ctx.dropped,
    hasChart: parts.some((p) => /Chart\(/.test(p)),
  };
}

/**
 * Tekshirilgan blokka server grafiklarini qo'shadi (yoki faqat ulardan blok
 * yasaydi). Ular tool natijasidan — tekshiruv shart emas.
 */
export function mergeServerCharts(ui: string | null, charts: AssistantChart[]): string | null {
  if (!charts.length) return ui;
  const lines = ui ? ui.split('\n') : [];
  const ids = lines.length
    ? (/^root = Stack\(\[(.*)\]\)$/.exec(lines[0])?.[1] ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : [];
  const body = lines.slice(1);
  charts.forEach((c, i) => {
    const id = `c${i + 1}`;
    ids.push(id);
    body.push(`${id} = ${chartToOpenUi(c)}`);
  });
  return [`root = Stack([${ids.join(', ')}])`, ...body].join('\n');
}
