/**
 * Javobdagi VIZUAL BLOK — OpenUI Lang (```openui … ```). Model ekranni o'zi
 * tuzadi (KPI kartalar, grafik, jadval), server esa uni TEKSHIRADI:
 *
 * - faqat ma'lum komponentlar va argumentlar (frontend kutubxonasi bilan
 *   bir xil — `frontend/src/components/ai/rich-ui/library.tsx`, guard);
 * - har RAQAM tool natijasida AYNAN bor bo'lishi shart (`numbersIn`).
 *   Kichik sonlarga ruxsat YO'Q (matndagidek ≤ 7 emas): KPI va grafik
 *   qiymati — dalil, gap tuzilishi emas. Hisoblangan foiz/yig'indi
 *   ma'lumotda bo'lmasa tashlanadi («3 tadan 1 = 20%» xatosi);
 * - jadvalda har qatorning KALIT ustuni (birinchisi) ham ma'lumotda bo'lsin —
 *   DeepSeek mavjud bo'lmagan ism/mashina to'qigan edi;
 * - tasdiqlanmagan element jim tashlanadi, unga havolalar olib tashlanadi,
 *   bo'sh qolgan konteyner ham. Hech narsa qolmasa blok YO'Q — javob
 *   oddiy matn + server grafigi bo'lib qoladi.
 *
 * Natija qayta YOZILADI (normal shakl) — model yozgan xom matn ekranga
 * bormaydi. Sof.
 */
import { numbersIn } from '../analytics/weekly-brief-rules';
import { orderNoSign } from './assistant-answer-codes';
import { chartToOpenUi, type AssistantChart } from './assistant-charts';

/** Javob matnida blok turgan joy — keyin `uiAt` indeksiga aylanadi. */
export const RICH_UI_SENTINEL = '\u0000UI\u0000';

const FENCE_RE = /```\s*openui[^\n]*\n([\s\S]*?)(?:```|$)/i;

const LIMITS = {
  kpis: 6,
  labels: 31,
  series: 3,
  cols: 6,
  rows: 30,
  pie: 8,
  str: 160,
};

type Node =
  | { t: 'call'; name: string; args: Node[] }
  | { t: 'list'; items: Node[] }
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

// ── Parser (OpenUI Lang qismi: `nom = Ifoda`) ─────────────────────────────

function tokenize(src: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === '"') {
      let j = i + 1;
      let s = '';
      while (j < src.length && src[j] !== '"') {
        if (src[j] === '\\' && j + 1 < src.length) {
          s += src[j + 1] === 'n' ? ' ' : src[j + 1];
          j += 2;
        } else {
          s += src[j];
          j += 1;
        }
      }
      if (j >= src.length) return null;
      out.push(`"${s}`);
      i = j + 1;
    } else if ('()[],='.includes(c)) {
      out.push(c);
      i += 1;
    } else {
      const m = /^-?\d+(?:\.\d+)?|^[A-Za-z_$][\w$]*/.exec(src.slice(i));
      if (!m) return null;
      out.push(m[0]);
      i += m[0].length;
    }
  }
  return out;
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
    const items: Node[] = [];
    while (tokens[pos.i] !== ']') {
      const item = parseExpr(tokens, pos);
      if (!item) return null;
      items.push(item);
      if (tokens[pos.i] === ',') pos.i += 1;
      else if (tokens[pos.i] !== ']') return null;
    }
    pos.i += 1;
    return { t: 'list', items };
  }
  if (/^[A-Za-z_$]/.test(tok)) {
    pos.i += 1;
    if (tok === 'true' || tok === 'false') return { t: 'lit', v: tok === 'true' };
    if (tok === 'null') return { t: 'lit', v: null };
    if (tokens[pos.i] === '(') {
      pos.i += 1;
      const args: Node[] = [];
      while (tokens[pos.i] !== ')') {
        const a = parseExpr(tokens, pos);
        if (!a) return null;
        args.push(a);
        if (tokens[pos.i] === ',') pos.i += 1;
        else if (tokens[pos.i] !== ')') return null;
      }
      pos.i += 1;
      return { t: 'call', name: tok, args };
    }
    return { t: 'ref', name: tok };
  }
  return null;
}

/** `nom = …` bayonotlari; ko'p qatorli ro'yxat ham bitta bayonot. */
export function parseStatements(block: string): Map<string, Node> {
  const tokens = tokenize(block);
  const out = new Map<string, Node>();
  if (!tokens) return out;
  const pos = { i: 0 };
  while (pos.i < tokens.length) {
    const name = tokens[pos.i];
    if (!/^[A-Za-z_$][\w$]*$/.test(name) || tokens[pos.i + 1] !== '=') {
      pos.i += 1; // tushunilmagan bo'lak — keyingi bayonotgacha o'tkazib yuboriladi
      continue;
    }
    pos.i += 2;
    const expr = parseExpr(tokens, pos);
    if (!expr) break;
    out.set(name, expr);
  }
  return out;
}

// ── Tekshiruv ──────────────────────────────────────────────────────────────

const ICONS = ['money', 'orders', 'clock', 'users', 'refresh', 'alert', 'check', 'truck', 'chart'];
const TONES = ['good', 'bad', 'warning', 'neutral'];
const UNITS = ['som', 'count', 'percent'];

type Ctx = {
  defs: Map<string, Node>;
  allowed: Set<string>;
  factsLower: string;
  dropped: string[];
  seen: Set<string>;
  /** Kpis ichiga adashib qo'yilgan grafik/jadval — alohida blok bo'ladi. */
  lifted: Node[];
};

const normText = (s: string) =>
  s.toLowerCase().replace(/[‘’ʻʼ`´']/g, '').replace(/[ \s]+/g, ' ').trim();

/**
 * Ekran matni: «#12» → «№ 12», tutuq belgisi bitta («so'm» → «so‘m»),
 * foizda vergul («46.2%» → «46,2%»). Sana («12.11») tegilmaydi.
 */
const clip = (s: string) =>
  orderNoSign(s.trim())
    .replace(/'/g, '‘')
    .replace(/(\d)\.(\d+)\s?%/g, '$1,$2%')
    .slice(0, LIMITS.str);

function grounded(text: string, ctx: Ctx): boolean {
  return numbersIn(text).every((n) => ctx.allowed.has(n));
}

function resolve(node: Node | undefined, ctx: Ctx, depth = 0): Node | undefined {
  if (!node || depth > 4) return undefined;
  if (node.t !== 'ref') return node;
  if (ctx.seen.has(node.name)) return undefined; // aylana
  ctx.seen.add(node.name);
  const r = resolve(ctx.defs.get(node.name), ctx, depth + 1);
  ctx.seen.delete(node.name);
  return r;
}

const strArg = (n: Node | undefined) => (n && n.t === 'str' ? n.v : undefined);
const enumArg = (n: Node | undefined, allowed: string[]) => {
  const v = strArg(n);
  return v && allowed.includes(v) ? v : undefined;
};

function strList(n: Node | undefined, ctx: Ctx): string[] | undefined {
  const r = resolve(n, ctx);
  if (!r || r.t !== 'list') return undefined;
  return r.items.map((x) => {
    const v = resolve(x, ctx);
    return v?.t === 'str' ? v.v : v?.t === 'num' ? v.raw : '';
  });
}

function numList(n: Node | undefined, ctx: Ctx): number[] | null | undefined {
  const r = resolve(n, ctx);
  if (!r || r.t !== 'list') return undefined;
  const out: number[] = [];
  for (const x of r.items) {
    const v = resolve(x, ctx);
    if (!v || v.t !== 'num' || !Number.isFinite(v.v)) return undefined;
    if (!grounded(v.raw, ctx)) return null; // to'qilgan
    out.push(v.v);
  }
  return out;
}

const q = (s: string) => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const qList = (xs: string[]) => `[${xs.map(q).join(', ')}]`;
const nList = (xs: number[]) => `[${xs.join(', ')}]`;

/** Bitta element → normal OpenUI Lang ifodasi yoki `null` (tashlandi). */
function rebuild(node: Node | undefined, ctx: Ctx, where: string): string | null {
  const n = resolve(node, ctx);
  if (!n || n.t !== 'call') return null;
  const a = n.args;
  switch (n.name) {
    case 'Kpis': {
      const list = resolve(a[0], ctx);
      if (!list || list.t !== 'list') return null;
      // Qatorda FAQAT Kpi: model grafikni ham shu ro'yxatga qo'yardi va u
      // kichik katakda bo'sh chizilardi — u alohida blokka chiqariladi.
      const own = list.items.filter((x) => {
        const r = resolve(x, ctx);
        if (r?.t === 'call' && r.name !== 'Kpi') {
          ctx.lifted.push(x);
          return false;
        }
        return true;
      });
      const items = own
        .map((x, i) => rebuild(x, ctx, `${where}.kpi${i + 1}`))
        .filter((x): x is string => !!x)
        .slice(0, LIMITS.kpis);
      return items.length ? `Kpis([${items.join(', ')}])` : null;
    }
    case 'Kpi': {
      const label = strArg(resolve(a[0], ctx));
      const value = strArg(resolve(a[1], ctx)) ?? numText(resolve(a[1], ctx));
      const hint = strArg(resolve(a[2], ctx)) ?? '';
      if (!label || !value) return null;
      if (!grounded(value, ctx) || !grounded(hint, ctx)) {
        ctx.dropped.push(`${where}:${label}`);
        return null;
      }
      const icon = enumArg(resolve(a[3], ctx), ICONS) ?? 'chart';
      const tone = enumArg(resolve(a[4], ctx), TONES) ?? 'neutral';
      return `Kpi(${q(clip(label))}, ${q(clip(value))}, ${q(clip(hint))}, ${q(icon)}, ${q(tone)})`;
    }
    case 'BarChart':
    case 'LineChart': {
      const title = clip(strArg(resolve(a[0], ctx)) ?? '');
      const labels = strList(a[1], ctx)?.slice(0, LIMITS.labels).map(clip);
      const seriesList = resolve(a[2], ctx);
      const unit = enumArg(resolve(a[3], ctx), UNITS) ?? 'count';
      if (!labels?.length || !seriesList || seriesList.t !== 'list') return null;
      const series: string[] = [];
      for (const s of seriesList.items.slice(0, LIMITS.series)) {
        const sn = resolve(s, ctx);
        if (!sn || sn.t !== 'call' || sn.name !== 'Series') continue;
        const name = clip(strArg(resolve(sn.args[0], ctx)) ?? '');
        const values = numList(sn.args[1], ctx);
        if (values === null) {
          ctx.dropped.push(`${where}:${name || 'series'}`);
          continue;
        }
        if (!values || values.length !== labels.length) continue;
        if (values.every((v) => v === 0)) {
          ctx.dropped.push(`${where}:${name || 'series'}:zero`);
          continue;
        }
        series.push(`Series(${q(name)}, ${nList(values)})`);
      }
      if (!series.length) return null;
      return `${n.name}(${q(title)}, ${qList(labels)}, [${series.join(', ')}], ${q(unit)})`;
    }
    case 'PieChart': {
      const title = clip(strArg(resolve(a[0], ctx)) ?? '');
      const labels = strList(a[1], ctx)?.slice(0, LIMITS.pie).map(clip);
      const values = numList(a[2], ctx);
      const unit = enumArg(resolve(a[3], ctx), UNITS) ?? 'count';
      if (values === null) {
        ctx.dropped.push(`${where}:pie`);
        return null;
      }
      if (!labels || labels.length < 2 || !values || values.length < labels.length) return null;
      if (values.every((v) => v === 0)) return null;
      return `PieChart(${q(title)}, ${qList(labels)}, ${nList(values.slice(0, labels.length))}, ${q(unit)})`;
    }
    case 'Table': {
      const title = clip(strArg(resolve(a[0], ctx)) ?? '');
      const colList = resolve(a[1], ctx);
      if (!colList || colList.t !== 'list') return null;
      const cols: Array<{ header: string; cells: string[] }> = [];
      for (const c of colList.items.slice(0, LIMITS.cols)) {
        const cn = resolve(c, ctx);
        if (!cn || cn.t !== 'call' || cn.name !== 'Col') continue;
        const header = clip(strArg(resolve(cn.args[0], ctx)) ?? '');
        const cells = strList(cn.args[1], ctx);
        if (!header || !cells) continue;
        cols.push({ header, cells: cells.slice(0, LIMITS.rows).map(clip) });
      }
      if (cols.length < 2) return null;
      const rows = Math.min(...cols.map((c) => c.cells.length));
      const keep: number[] = [];
      for (let r = 0; r < rows; r += 1) {
        const key = cols[0].cells[r];
        const keyOk =
          numbersIn(key).length > 0
            ? grounded(key, ctx)
            : ctx.factsLower.includes(normText(key));
        const numsOk = cols.every((c) => grounded(c.cells[r], ctx));
        if (keyOk && numsOk) keep.push(r);
        else ctx.dropped.push(`${where}:row${r + 1}`);
      }
      if (!keep.length) return null;
      const colsOut = cols.map(
        (c) => `Col(${q(c.header)}, ${qList(keep.map((r) => c.cells[r]))})`,
      );
      return `Table(${q(title)}, [${colsOut.join(', ')}])`;
    }
    default:
      ctx.dropped.push(`${where}:${n.name}?`);
      return null;
  }
}

function numText(n: Node | undefined): string | undefined {
  return n?.t === 'num' ? n.raw : undefined;
}

export type RichUiCheck = {
  /** Tekshirilgan, normal shakldagi OpenUI Lang; hech narsa qolmasa `null`. */
  ui: string | null;
  /** Tashlangan elementlar (jurnal uchun). */
  dropped: string[];
  hasChart: boolean;
};

/**
 * Blokni tekshiradi. `facts` — modelga berilgan tool natijalari va savol:
 * raqam faqat shu yerda bo'lsa qabul qilinadi.
 */
export function checkRichUi(block: string, facts: string): RichUiCheck {
  const defs = parseStatements(block);
  const ctx: Ctx = {
    defs,
    allowed: new Set(numbersIn(facts)),
    factsLower: normText(facts),
    dropped: [],
    seen: new Set(),
    lifted: [],
  };
  const root = resolve(defs.get('root'), ctx);
  const children =
    root?.t === 'call' && root.name === 'Stack'
      ? resolve(root.args[0], ctx)
      : root?.t === 'call'
        ? { t: 'list' as const, items: [root] }
        : undefined;
  if (!children || children.t !== 'list') {
    return { ui: null, dropped: ['root'], hasChart: false };
  }
  const parts: string[] = [];
  const queue = [...children.items];
  for (let i = 0; i < queue.length && i < 12; i += 1) {
    const c = queue[i];
    let part = rebuild(c, ctx, `el${i + 1}`);
    if (ctx.lifted.length) queue.splice(i + 1, 0, ...ctx.lifted.splice(0));
    if (!part) continue;
    // Yolg'iz Kpi — qatorga o'raladi; oldingi blokda allaqachon bor element
    // takrorlanmaydi (model `k = Kpis([a, b, c])` va `root = Stack([k, c])` yozardi).
    if (part.startsWith('Kpi(')) part = `Kpis([${part}])`;
    const inner = part.startsWith('Kpis([') ? part.slice(6, -2) : part;
    if (parts.some((p) => p.includes(inner))) continue;
    parts.push(part);
  }
  parts.splice(6);
  if (!parts.length) return { ui: null, dropped: ctx.dropped, hasChart: false };
  const lines = parts.map((p, i) => `e${i + 1} = ${p}`);
  return {
    ui: [`root = Stack([${parts.map((_, i) => `e${i + 1}`).join(', ')}])`, ...lines].join('\n'),
    dropped: ctx.dropped,
    hasChart: parts.some((p) => /^(Bar|Line|Pie)Chart\(/.test(p)),
  };
}

/**
 * Tekshirilgan blokka server grafiklarini qo'shadi (yoki faqat ulardan blok
 * yasaydi). Ular tool natijasidan — tekshiruv shart emas.
 */
export function mergeServerCharts(
  ui: string | null,
  charts: AssistantChart[],
): string | null {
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
