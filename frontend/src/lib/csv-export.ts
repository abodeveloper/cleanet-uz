export type ExportValue = string | number | boolean | null | undefined;

export type ExportRow = Record<string, ExportValue>;

function formatValue(value: ExportValue): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Ha' : "Yo'q";
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—';
    // Butun sonlar: 12; pul/foiz: 1 234.50
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  const text = String(value).trim();
  if (!text) return '—';
  // API dan kelgan "1234.50" pul qiymatlari
  if (/^-?\d+\.\d{2}$/.test(text)) {
    const n = Number(text);
    if (Number.isFinite(n)) {
      return n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    }
  }
  return text;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/**
 * Excel ochadigan haqiqiy jadval (.xls).
 * CSV emas — ustunlar chalkashmaydi, UTF-8 matn to'g'ri chiqadi.
 */
export function downloadExcelTable(opts: {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: ExportRow[];
}) {
  const { filename, title, subtitle, headers, rows } = opts;
  if (!rows.length) return;

  const head = headers
    .map(
      (h) =>
        `<th style="background:#002a30;color:#fff;padding:8px 10px;text-align:left;border:1px solid #14d34b;">${escapeHtml(h)}</th>`,
    )
    .join('');

  const body = rows
    .map((row, i) => {
      const bg = i % 2 === 0 ? '#ffffff' : '#f0fdf4';
      const cells = headers
        .map((h) => {
          const raw = row[h];
          const display = formatValue(raw);
          const isNumber =
            typeof raw === 'number' ||
            (typeof raw === 'string' && /^-?\d+(\.\d+)?$/.test(raw.trim()));
          return `<td style="padding:7px 10px;border:1px solid #dcfce7;${isNumber ? 'text-align:right;font-variant-numeric:tabular-nums;' : ''}">${escapeHtml(display)}</td>`;
        })
        .join('');
      return `<tr style="background:${bg};">${cells}</tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<!-- Excel UTF-8 -->
<style>
  body { font-family: Arial, sans-serif; }
  h1 { font-size: 16px; margin: 0 0 4px; color: #002a30; }
  p { font-size: 12px; margin: 0 0 12px; color: #4a6569; }
  table { border-collapse: collapse; }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}
  <table>
    <thead><tr>${head}</tr></thead>
    <tbody>${body}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filename.replace(/[^\p{L}\p{N}._-]+/gu, '-')}.xls`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Davr matni: 2026-07-01 — 2026-07-18 */
export function formatPeriodLabel(from?: string | Date | null, to?: string | Date | null) {
  const a = from ? String(from).slice(0, 10) : '';
  const b = to ? String(to).slice(0, 10) : '';
  if (a && b) return `Davr: ${a} — ${b}`;
  if (a) return `Davr: ${a}`;
  return '';
}
