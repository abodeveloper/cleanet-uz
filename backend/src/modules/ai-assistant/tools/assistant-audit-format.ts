/**
 * `audit_search` matni — «narxni kim o'zgartirdi?», «sozlamani kim
 * almashtirdi?». Manba — «Nazorat jurnali» (`domain_audit_logs`): har
 * yozuvda kim, qachon va NIMADAN NIMAGA (`snapshot.before/after` farqi).
 * Sof: yozuvlar tashqaridan. Maxfiy qiymatlar yozishda allaqachon
 * yashirilgan (`maskAuditSnapshot`).
 */
import { ROLE_LABELS } from './role-labels';

export type AuditRow = {
  createdAt: Date | string;
  entityType: string;
  action: string;
  actorRole: string | null;
  actorName: string | null;
  note: string | null;
  snapshot: Record<string, unknown> | null;
};

const ENTITY_UZ: Record<string, string> = {
  company: 'korxona sozlamasi',
  subscription: 'obuna',
  service: 'xizmat / narx',
  payroll_settings: 'ish haqi sozlamasi',
  compensation_plan: 'xodim ish haqi rejasi',
  customer: 'mijoz',
  company_rules: 'ichki tartib-qoidalar',
};

const ACTION_UZ: Record<string, string> = {
  create: 'yaratdi',
  update: 'o‘zgartirdi',
  delete: 'o‘chirdi',
};

/** Bir yozuvdagi farqlar soni va qiymat uzunligi cheklanadi (prompt). */
const MAX_CHANGES = 6;
const MAX_VALUE = 40;

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const text =
    typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : JSON.stringify(v);
  // eslint-disable-next-line no-control-regex
  const clean = text.replace(/[\x00-\x1f\x7f`*_#>|\\]/g, ' ').trim();
  return clean.length > MAX_VALUE ? `${clean.slice(0, MAX_VALUE)}…` : clean;
}

/** `before` → `after` farqi: faqat o'zgargan maydonlar. */
export function auditChanges(
  snapshot: Record<string, unknown> | null,
): string[] {
  const before = snapshot?.before;
  const after = snapshot?.after;
  if (
    !before ||
    !after ||
    typeof before !== 'object' ||
    typeof after !== 'object'
  ) {
    return [];
  }
  return diff(
    before as Record<string, unknown>,
    after as Record<string, unknown>,
    '',
  ).slice(0, MAX_CHANGES);
}

const isPlain = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Bir daraja ichkariga kiradi: `aiRoleLimits: {…} → {…}` emas,
 * `aiRoleLimits.manager: 30 → 20` — aks holda ikki qiymat bir xil
 * boshlanib, kesilgani uchun farq ko'rinmasdi.
 */
function diff(
  b: Record<string, unknown>,
  a: Record<string, unknown>,
  prefix: string,
): string[] {
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return keys
    .filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    .flatMap((k) =>
      !prefix && isPlain(b[k]) && isPlain(a[k])
        ? diff(b[k], a[k], `${k}.`)
        : [`${prefix}${k}: ${show(b[k])} → ${show(a[k])}`],
    );
}

export function formatAuditRows(
  rows: AuditRow[],
  total: number,
  label: string,
  stamp: (d: Date | string) => string,
): string {
  const head = `Nazorat jurnali (${label}): ${total} ta yozuv.`;
  if (rows.length === 0) return `${head} O‘zgarish yo‘q.`;
  const lines = rows.map((r) => {
    const who = r.actorName
      ? `${ROLE_LABELS[r.actorRole as keyof typeof ROLE_LABELS] ?? r.actorRole ?? ''} ${show(r.actorName)}`.trim()
      : 'tizim';
    const changes = auditChanges(r.snapshot);
    return [
      `- ${stamp(r.createdAt)} · ${who} · ${ENTITY_UZ[r.entityType] ?? r.entityType} ${ACTION_UZ[r.action] ?? r.action}`,
      r.note ? ` · belgi: ${show(r.note)}` : '',
      changes.length ? ` · ${changes.join('; ')}` : '',
    ].join('');
  });
  return [
    head,
    ...lines,
    total > rows.length
      ? `(yana ${total - rows.length} ta — ko‘rsatilmadi)`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}
