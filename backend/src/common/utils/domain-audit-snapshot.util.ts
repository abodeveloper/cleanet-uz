const SENSITIVE_KEYS = new Set([
  'telegramBotToken',
  'telegramWebhookSecret',
  'clickSecretKey',
  'rahmatSecretKey',
  'password',
  'passwordHash',
]);

/** Snapshotdan maxfiy maydonlarni maskalaydi. */
export function maskAuditSnapshot<T extends Record<string, unknown>>(
  raw: T | null | undefined,
): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (SENSITIVE_KEYS.has(key)) {
      out[key] = value ? '***' : value;
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function auditDiffSnapshot(
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
): { before: Record<string, unknown> | null; after: Record<string, unknown> | null } {
  return {
    before: maskAuditSnapshot(before),
    after: maskAuditSnapshot(after),
  };
}
