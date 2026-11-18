/**
 * Model JSON → OpenUI Lang.
 * UI tuzilmasi SERVERDA. KPI — SnippetCardBlock (OpenUI rasmiy KPI naqshi).
 * Ichma-ich Card yaroqsiz: Card ichida Card.ref yo'q, Renderer tashlaydi.
 */

export type OpenUiLabKpi = {
  label: string;
  value: string;
  hint?: string;
};

export type OpenUiLabPayload = {
  title?: string;
  note?: string;
  kpis?: OpenUiLabKpi[];
  barChart?: {
    title?: string;
    labels?: string[];
    series?: Array<{ name?: string; values?: number[] }>;
  };
  pieChart?: {
    title?: string;
    labels?: string[];
    values?: number[];
  };
  table?: {
    title?: string;
    columns?: string[];
    rows?: string[][];
  };
};

function esc(s: string): string {
  return String(s ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, ' ');
}

function str(s: string): string {
  return `"${esc(s)}"`;
}

function numArr(values: number[]): string {
  return `[${values.map((n) => (Number.isFinite(n) ? n : 0)).join(', ')}]`;
}

function strArr(values: string[]): string {
  return `[${values.map((v) => str(v)).join(', ')}]`;
}

function slug(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return base || 'kpi';
}

/** Label bo'yicha Icon (OpenUI Icon + category majburiy). */
function kpiIcon(label: string): { name: string; category: string } {
  const t = label.toLowerCase();
  if (/tushum|daromad|summa|so['']m|pul|to['']lov/.test(t)) {
    return { name: 'circle-dollar-sign', category: 'finance' };
  }
  if (/buyurtma|order|№/.test(t)) {
    return { name: 'package', category: 'shopping' };
  }
  if (/qayta|rewash|nuqson/.test(t)) {
    return { name: 'refresh-cw', category: 'tools' };
  }
  if (/mijoz|customer|foydalanuvchi/.test(t)) {
    return { name: 'users', category: 'people' };
  }
  if (/kechik|muddat|vaqt/.test(t)) {
    return { name: 'clock', category: 'time' };
  }
  return { name: 'chart-column', category: 'charts' };
}

/** JSON ma'lumotdan kafolatli OpenUI Lang. */
export function buildOpenUiLang(data: OpenUiLabPayload): string {
  const lines: string[] = [];
  const children: string[] = [];
  let n = 0;
  const id = (prefix: string) => `${prefix}${++n}`;

  const note = (data.note ?? '').trim();
  if (note) {
    const nid = id('note');
    children.push(nid);
    lines.push(
      `${nid} = Callout("success", "Sinov", ${str(note)})`,
    );
  }

  const title = (data.title ?? 'Xulosa').trim() || 'Xulosa';
  const tid = id('title');
  children.push(tid);
  lines.push(`${tid} = TextContent(${str(title)}, "large-heavy")`);

  let kpis = (data.kpis ?? [])
    .filter((k) => k?.label && k?.value)
    .slice(0, 6);
  // SnippetCardBlock / OverviewCardBlock kamida 2 ta item talab qiladi.
  if (kpis.length === 1) {
    kpis = [
      ...kpis,
      { label: 'Izoh', value: '—', hint: 'Sinov' },
    ];
  }
  if (kpis.length >= 2) {
    const itemIds: string[] = [];
    for (const k of kpis) {
      const itemId = id('kpi');
      const lhsId = id('kl');
      const rhsId = id('kr');
      const iconId = id('ki');
      const icon = kpiIcon(k.label);
      itemIds.push(itemId);
      lines.push(
        `${iconId} = Icon(${str(icon.name)}, ${str(icon.category)})`,
      );
      const subtitle = k.hint?.trim() || '';
      lines.push(
        `${lhsId} = IconText(${iconId}, "neutral", "m", ${str(k.label)}, ${str(subtitle)}, false, "horizontal")`,
      );
      lines.push(
        `${rhsId} = BoldText("number", ${str(k.value)})`,
      );
      lines.push(
        `${itemId} = SnippetCardItem(${str(slug(k.label) + String(n))}, ${lhsId}, ${rhsId})`,
      );
    }
    const block = id('kpis');
    children.push(block);
    lines.push(
      `${block} = SnippetCardBlock([${itemIds.join(', ')}])`,
    );
  }

  const bar = data.barChart;
  const barLabels = (bar?.labels ?? []).filter(Boolean).slice(0, 14);
  const barSeries = (bar?.series ?? [])
    .filter((s) => Array.isArray(s?.values) && s.values.length)
    .slice(0, 3);
  if (bar && barLabels.length && barSeries.length) {
    const barTitle = bar.title?.trim();
    if (barTitle) {
      const bt = id('bt');
      children.push(bt);
      lines.push(
        `${bt} = TextContent(${str(barTitle)}, "large-heavy")`,
      );
    }
    const days = id('days');
    lines.push(`${days} = ${strArr(barLabels)}`);
    const seriesIds: string[] = [];
    for (const s of barSeries) {
      const sid = id('ser');
      const vals = (s.values ?? []).slice(0, barLabels.length);
      while (vals.length < barLabels.length) vals.push(0);
      seriesIds.push(sid);
      lines.push(
        `${sid} = Series(${str(s.name?.trim() || 'Qiymat')}, ${numArr(vals)})`,
      );
    }
    const chart = id('bar');
    children.push(chart);
    lines.push(
      `${chart} = BarChart(${days}, [${seriesIds.join(', ')}], "grouped")`,
    );
  }

  const pie = data.pieChart;
  const pieLabels = (pie?.labels ?? []).filter(Boolean).slice(0, 8);
  const pieValues = (pie?.values ?? []).slice(0, pieLabels.length);
  if (pie && pieLabels.length >= 2 && pieValues.length >= 2) {
    const pieTitle = pie.title?.trim();
    if (pieTitle) {
      const pt = id('pt');
      children.push(pt);
      lines.push(
        `${pt} = TextContent(${str(pieTitle)}, "large-heavy")`,
      );
    }
    const pl = id('pl');
    const pv = id('pv');
    const pieId = id('pie');
    children.push(pieId);
    lines.push(`${pl} = ${strArr(pieLabels)}`);
    lines.push(`${pv} = ${numArr(pieValues)}`);
    lines.push(`${pieId} = PieChart(${pl}, ${pv}, "donut")`);
  }

  const table = data.table;
  const cols = (table?.columns ?? []).filter(Boolean).slice(0, 6);
  const rows = (table?.rows ?? [])
    .filter((r) => Array.isArray(r) && r.length)
    .slice(0, 12);
  if (cols.length && rows.length) {
    if (table?.title?.trim()) {
      const tt = id('tt');
      children.push(tt);
      lines.push(
        `${tt} = TextContent(${str(table.title.trim())}, "large-heavy")`,
      );
    }
    const colIds: string[] = [];
    for (let c = 0; c < cols.length; c++) {
      const colId = id('col');
      const dataId = id('cd');
      const cells = rows.map((r) => String(r[c] ?? ''));
      colIds.push(colId);
      lines.push(`${dataId} = ${strArr(cells)}`);
      lines.push(`${colId} = Col(${str(cols[c])}, ${dataId})`);
    }
    const tbl = id('tbl');
    children.push(tbl);
    lines.push(`${tbl} = Table([${colIds.join(', ')}])`);
  }

  if (children.length === 0) {
    return `root = Stack([t])
t = TextContent(${str(title)}, "large-heavy")`;
  }

  return [`root = Stack([${children.join(', ')}])`, ...lines].join('\n');
}

export const OPENUI_LAB_JSON_PROMPT = `Siz Cleanet (gilam yuvish) sinov yordamchisisiz.
Savolga JAVOBNI FAQAT JSON qilib bering (OpenUI Lang emas).

Qoidalar:
- Matnlar o'zbekcha (lotin).
- Bu sinov: haqiqiy baza yo'q — namunaviy, ishonchli raqamlar yozing.
- kpis: 3–4 ta (label, value; ixtiyoriy hint).
- Trend so'ralganda yoki umumiy tahlilda barChart qo'shing (7 kun, 2 series).
- Ulush/sabab bo'lsa pieChart (donut uchun labels+values).
- Ro'yxat kerak bo'lsa table (columns + rows).
- title qisqa bo'lsin.
`;

/** Gemini uslubidagi JSON sxema. */
export const OPENUI_LAB_JSON_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    note: { type: 'STRING' },
    kpis: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          label: { type: 'STRING' },
          value: { type: 'STRING' },
          hint: { type: 'STRING' },
        },
        required: ['label', 'value'],
      },
    },
    barChart: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        labels: { type: 'ARRAY', items: { type: 'STRING' } },
        series: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              name: { type: 'STRING' },
              values: { type: 'ARRAY', items: { type: 'NUMBER' } },
            },
            required: ['name', 'values'],
          },
        },
      },
    },
    pieChart: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        labels: { type: 'ARRAY', items: { type: 'STRING' } },
        values: { type: 'ARRAY', items: { type: 'NUMBER' } },
      },
    },
    table: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        columns: { type: 'ARRAY', items: { type: 'STRING' } },
        rows: {
          type: 'ARRAY',
          items: { type: 'ARRAY', items: { type: 'STRING' } },
        },
      },
    },
  },
  required: ['title', 'kpis'],
};
