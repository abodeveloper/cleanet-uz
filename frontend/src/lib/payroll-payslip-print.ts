import { formatMoney } from '@/lib/utils';

export type PayslipEntry = {
  workerName: string;
  roleLabel: string;
  baseAmount: string;
  variableAmount: string;
  earnedAmount: string;
  workCount?: string;
};

export type PayslipPrintInput = {
  companyName: string;
  periodLabel: string;
  closedBy: string | null;
  totalAmount: string;
  entries: PayslipEntry[];
  labels: {
    registerTitle: string;
    payslipTitle: string;
    company: string;
    period: string;
    closedBy: string;
    worker: string;
    role: string;
    base: string;
    variable: string;
    earned: string;
    total: string;
    signature: string;
    date: string;
    pageOf: (n: number, total: number) => string;
  };
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Chop oynasini ochadi.
 * Muhim: `noopener` feature bilan window.open() null qaytaradi — yozib bo‘lmaydi.
 * @returns false — popup bloklangan yoki ochilmadi
 */
function openPrintWindow(title: string, bodyHtml: string): boolean {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return false;

  // Xavfsizlik: opener uziladi, lekin oynaga yozish uchun referens saqlanadi.
  try {
    win.opener = null;
  } catch {
    /* ignore */
  }

  const html = `<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4; margin: 16mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Plus Jakarta Sans", system-ui, -apple-system, sans-serif;
      color: #1a1f26;
      font-size: 12px;
      line-height: 1.45;
    }
    h1 { font-size: 18px; margin: 0 0 4px; }
    h2 { font-size: 15px; margin: 0 0 12px; }
    .meta { color: #5c6570; margin-bottom: 16px; }
    .meta p { margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 8px 6px; border-bottom: 1px solid #e2e6ec; text-align: left; }
    th { font-size: 11px; color: #5c6570; font-weight: 600; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .total-row td { font-weight: 700; border-top: 2px solid #1a1f26; border-bottom: none; }
    .page { page-break-after: always; padding-bottom: 8px; }
    .page:last-child { page-break-after: auto; }
    .sig {
      display: flex;
      gap: 40px;
      margin-top: 36px;
    }
    .sig div { flex: 1; }
    .sig .line {
      margin-top: 28px;
      border-bottom: 1px solid #1a1f26;
      height: 1px;
    }
    .card {
      border: 1px solid #e2e6ec;
      border-radius: 8px;
      padding: 12px 14px;
      margin: 12px 0 20px;
    }
    .card-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 6px 0;
      border-bottom: 1px solid #f0f2f5;
    }
    .card-row:last-child { border-bottom: none; font-weight: 700; font-size: 14px; }
    .muted { color: #5c6570; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
${bodyHtml}
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();

  const triggerPrint = () => {
    try {
      win.focus();
      win.print();
    } catch {
      /* ignore */
    }
  };

  // document.write dan keyin load allaqachon o‘tgan bo‘lishi mumkin.
  if (win.document.readyState === 'complete') {
    window.setTimeout(triggerPrint, 150);
  } else {
    win.addEventListener('load', () => window.setTimeout(triggerPrint, 150));
  }

  return true;
}

export function printPayrollRegister(input: PayslipPrintInput): boolean {
  const { labels } = input;
  const rows = input.entries
    .map(
      (e) => `<tr>
      <td>${escapeHtml(e.workerName)}</td>
      <td>${escapeHtml(e.roleLabel)}</td>
      <td class="num">${escapeHtml(formatMoney(e.baseAmount))}</td>
      <td class="num">${escapeHtml(formatMoney(e.variableAmount))}</td>
      <td class="num">${escapeHtml(formatMoney(e.earnedAmount))}</td>
    </tr>`,
    )
    .join('');

  const body = `
    <h1>${escapeHtml(labels.registerTitle)}</h1>
    <div class="meta">
      <p><strong>${escapeHtml(labels.company)}:</strong> ${escapeHtml(input.companyName)}</p>
      <p><strong>${escapeHtml(labels.period)}:</strong> ${escapeHtml(input.periodLabel)}</p>
      ${
        input.closedBy
          ? `<p><strong>${escapeHtml(labels.closedBy)}:</strong> ${escapeHtml(input.closedBy)}</p>`
          : ''
      }
    </div>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(labels.worker)}</th>
          <th>${escapeHtml(labels.role)}</th>
          <th class="num">${escapeHtml(labels.base)}</th>
          <th class="num">${escapeHtml(labels.variable)}</th>
          <th class="num">${escapeHtml(labels.earned)}</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
        <tr class="total-row">
          <td colspan="4">${escapeHtml(labels.total)}</td>
          <td class="num">${escapeHtml(formatMoney(input.totalAmount))}</td>
        </tr>
      </tbody>
    </table>
    <div class="sig">
      <div>
        <div class="muted">${escapeHtml(labels.signature)}</div>
        <div class="line"></div>
      </div>
      <div>
        <div class="muted">${escapeHtml(labels.date)}</div>
        <div class="line"></div>
      </div>
    </div>
  `;

  return openPrintWindow(labels.registerTitle, body);
}

export function printPayrollPayslips(input: PayslipPrintInput): boolean {
  const { labels } = input;
  const total = input.entries.length || 1;

  const pages = input.entries
    .map((e, i) => {
      return `
      <section class="page">
        <h1>${escapeHtml(labels.payslipTitle)}</h1>
        <p class="muted">${escapeHtml(labels.pageOf(i + 1, total))}</p>
        <div class="meta">
          <p><strong>${escapeHtml(labels.company)}:</strong> ${escapeHtml(input.companyName)}</p>
          <p><strong>${escapeHtml(labels.period)}:</strong> ${escapeHtml(input.periodLabel)}</p>
        </div>
        <h2>${escapeHtml(e.workerName)}</h2>
        <p class="muted">${escapeHtml(e.roleLabel)}</p>
        <div class="card">
          <div class="card-row">
            <span class="muted">${escapeHtml(labels.base)}</span>
            <span>${escapeHtml(formatMoney(e.baseAmount))}</span>
          </div>
          <div class="card-row">
            <span class="muted">${escapeHtml(labels.variable)}</span>
            <span>${escapeHtml(formatMoney(e.variableAmount))}</span>
          </div>
          <div class="card-row">
            <span>${escapeHtml(labels.earned)}</span>
            <span>${escapeHtml(formatMoney(e.earnedAmount))}</span>
          </div>
        </div>
        <div class="sig">
          <div>
            <div class="muted">${escapeHtml(labels.signature)} (korxona)</div>
            <div class="line"></div>
          </div>
          <div>
            <div class="muted">${escapeHtml(labels.signature)} (xodim)</div>
            <div class="line"></div>
          </div>
        </div>
      </section>`;
    })
    .join('');

  return openPrintWindow(
    labels.payslipTitle,
    pages || `<p>${escapeHtml(labels.total)}</p>`,
  );
}
