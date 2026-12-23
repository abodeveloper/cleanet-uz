import { formatMoney } from '@/lib/utils';

export type AuditSnapshot = Record<string, unknown> | null;

export interface AuditFieldChange {
  key: string;
  from: unknown;
  to: unknown;
}

export interface AuditSnapshotView {
  /** before/after formatidagi yangi yozuvlar */
  isDiff: boolean;
  /** Faqat o'zgargan maydonlar (diff bo'lsa) */
  changes: AuditFieldChange[];
  /** Ko'rsatish uchun yakuniy/yagona holat */
  fields: Record<string, unknown>;
}

const MONEY_KEYS = new Set(['amount', 'refundAmount']);
const SKIP_KEYS = new Set(['payerId', 'workerId', 'orderId', 'before', 'after']);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeScalar(value: unknown): string {
  if (value == null || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'ha' : 'yo‘q';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') return value;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

/** Obyekt/massivni tartibli JSON'ga aylantiradi (kalit tartibi ahamiyatsiz). */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (isPlainObject(value)) {
    const entries = Object.entries(value).sort(([a], [b]) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null && b == null) return true;
  // Sozlama ustunlari (JSONB) — obyekt. `String(obyekt)` hammasini
  // "[object Object]" qilib yuborardi va ikkita HAR XIL sozlama ham teng
  // bo'lib chiqardi: haqiqiy o'zgarish tafsilotda umuman ko'rinmasdi.
  if (typeof a === 'object' && a !== null && typeof b === 'object' && b !== null) {
    return stableJson(a) === stableJson(b);
  }
  // Sana / raqam stringlari: "10000.00" vs "10000.00"
  return normalizeScalar(a) === normalizeScalar(b);
}

/**
 * Snapshotni UI uchun ajratadi.
 * Yangi format: { before, after }
 * Eski format: tekis obyekt (amount, category, ...)
 */
export function parseAuditSnapshot(snapshot: AuditSnapshot): AuditSnapshotView {
  if (!snapshot || !isPlainObject(snapshot)) {
    return { isDiff: false, changes: [], fields: {} };
  }

  const before = snapshot.before;
  const after = snapshot.after;

  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = Array.from(
      new Set([...Object.keys(before), ...Object.keys(after)]),
    ).filter((k) => !SKIP_KEYS.has(k));

    const changes: AuditFieldChange[] = [];
    for (const key of keys) {
      if (!valuesEqual(before[key], after[key])) {
        changes.push({ key, from: before[key], to: after[key] });
      }
    }

    return {
      isDiff: true,
      changes,
      fields: after,
    };
  }

  const fields: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (SKIP_KEYS.has(key)) continue;
    fields[key] = value;
  }

  return { isDiff: false, changes: [], fields };
}

/** Ichidagi qiymatlari tarjima qilinadigan obyekt sozlamalar (`formatOverviewAuditValue`). */
const READABLE_OBJECTS = new Set(['actionPermissions', 'fieldRules']);

/**
 * Obyekt sozlama (JSONB) o'zgarishi ekranda qanday ko'rinadi. `null` — ichini
 * o'qiladigan qilib bo'lmaydi, faqat «o'zgartirildi» deyiladi: ilgari bunday
 * qator «[object Object] → [object Object]» bo'lib chiqardi (2026-12-23).
 * Huquqlar va maydon qoidalarida faqat FARQ qilgan bandlar qoladi — o'nta
 * banddan bittasi o'zgarganda qaysi biri ekanini qidirib o'tirmaslik uchun.
 */
export function readableChange(change: AuditFieldChange): AuditFieldChange | null {
  const { key, from, to } = change;
  const opaque = (v: unknown) =>
    Array.isArray(v) ? v.some((x) => typeof x === 'object' && x !== null) : isPlainObject(v);
  if (!opaque(from) && !opaque(to)) return change;
  if (key === 'workshopLocation') return change;
  if (!READABLE_OBJECTS.has(key)) return null;
  const a = isPlainObject(from) ? from : {};
  const b = isPlainObject(to) ? to : {};
  const differs = (k: string) => !valuesEqual(a[k], b[k]);
  const only = (o: Record<string, unknown>) =>
    Object.fromEntries(Object.entries(o).filter(([k]) => differs(k)));
  return { key, from: only(a), to: only(b) };
}

/** Maydon qiymatini o'qiladigan matnga aylantiradi. */
export function formatAuditValue(
  key: string,
  value: unknown,
  labels: {
    category?: (v: string) => string;
    status?: (v: string) => string;
    paidBy?: (v: string) => string;
    paymentMethod?: (v: string) => string;
    paymentType?: (v: string) => string;
    adjustmentType?: (v: string) => string;
    formatDateTime?: (v: string) => string;
  } = {},
): string {
  if (value == null || value === '') return '—';

  if (MONEY_KEYS.has(key) && (typeof value === 'string' || typeof value === 'number')) {
    return formatMoney(value);
  }

  if (typeof value === 'boolean') {
    return value ? 'ha' : 'yo‘q';
  }

  const str = String(value);

  if (key === 'category' && labels.category) return labels.category(str);
  if (key === 'status' && labels.status) return labels.status(str);
  if (key === 'paidBy' && labels.paidBy) return labels.paidBy(str);
  if (key === 'paymentMethod' && labels.paymentMethod) {
    return labels.paymentMethod(str);
  }
  if (key === 'type') {
    if (labels.paymentType && (str === 'advance' || str === 'salary' || str === 'bonus' || str === 'penalty' || str === 'reimbursement')) {
      return labels.paymentType(str);
    }
    if (labels.adjustmentType && (str === 'bonus' || str === 'penalty')) {
      return labels.adjustmentType(str);
    }
  }
  if (
    (key === 'spentAt' || key === 'paidAt' || key === 'recordedAt') &&
    labels.formatDateTime
  ) {
    return labels.formatDateTime(str);
  }

  return str;
}

/** Jadval qatori uchun qisqa xulosa (matn — orqaga moslik). */
export function buildAuditSummary(
  view: AuditSnapshotView,
  formatValue: (key: string, value: unknown) => string,
  fieldLabel: (key: string) => string,
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  return buildAuditSummaryLines(view, formatValue, fieldLabel, t)
    .map((line) =>
      line.kind === 'change'
        ? `${line.label}: ${line.from} → ${line.to}`
        : line.kind === 'labeled'
          ? `${line.label}: ${line.value}`
          : line.value,
    )
    .join('; ') || t('finance.audit.summaryEmpty');
}

export type AuditSummaryLine =
  | { kind: 'value'; key: string; value: string }
  | { kind: 'labeled'; key: string; label: string; value: string }
  | { kind: 'change'; key: string; label: string; from: string; to: string }
  | { kind: 'message'; key: string; value: string };

/** Jadval tafsilot ustuni uchun tuzilgan qatorlar. */
export function buildAuditSummaryLines(
  view: AuditSnapshotView,
  formatValue: (key: string, value: unknown) => string,
  fieldLabel: (key: string) => string,
  t: (key: string, params?: Record<string, string | number>) => string,
): AuditSummaryLine[] {
  if (view.isDiff) {
    if (view.changes.length === 0) {
      return [{ kind: 'message', key: 'empty', value: t('finance.audit.summaryNoChange') }];
    }
    return view.changes.slice(0, 4).map((change): AuditSummaryLine => {
      const label = fieldLabel(change.key);
      const c = readableChange(change);
      return c
        ? { kind: 'change', key: c.key, label, from: formatValue(c.key, c.from), to: formatValue(c.key, c.to) }
        : { kind: 'labeled', key: change.key, label, value: t('finance.audit.summaryChanged') };
    });
  }

  const preferred = [
    'amount',
    'refundAmount',
    'category',
    'type',
    'status',
    'paidBy',
    'paymentMethod',
    'note',
  ] as const;
  const lines: AuditSummaryLine[] = [];
  for (const key of preferred) {
    if (view.fields[key] == null || view.fields[key] === '') continue;
    const value = formatValue(key, view.fields[key]);
    if (key === 'amount' || key === 'refundAmount' || key === 'note') {
      lines.push({ kind: 'value', key, value });
    } else {
      lines.push({ kind: 'labeled', key, label: fieldLabel(key), value });
    }
    if (lines.length >= 4) break;
  }
  return lines;
}
