/** Platforma nazorat jurnali — super admin ko'radigan platforma amallari. */
export type PlatformAuditEntityType = 'company' | 'subscription';
export type PlatformAuditAction = 'create' | 'update' | 'delete';

export interface PlatformAuditRow {
  id: string;
  entityType: PlatformAuditEntityType;
  entityId: string;
  action: PlatformAuditAction;
  actorName: string | null;
  actorRole: string | null;
  note: string | null;
  snapshot: Record<string, unknown> | null;
  createdAt: string;
  /** Korxona nomi — o'chirilgan bo'lsa jurnaldagi nusxadan. */
  companyName: string | null;
  /** Korxona hali bazadami (havola berish mumkinmi). */
  companyExists: boolean;
}

export const PLATFORM_AUDIT_ENTITY_TYPES: PlatformAuditEntityType[] = [
  'company',
  'subscription',
];

export const PLATFORM_AUDIT_ACTIONS: PlatformAuditAction[] = [
  'create',
  'update',
  'delete',
];
