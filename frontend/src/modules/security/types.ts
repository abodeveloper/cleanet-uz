export type SecurityAuditEvent =
  | 'login_success'
  | 'login_failure'
  | 'password_change'
  | 'password_reset_request'
  | 'password_reset_success'
  | 'password_reset_failure'
  | 'user_created'
  | 'user_updated'
  | 'user_deleted'
  | 'user_password_reset'
  | 'session_revoked';

export interface SecurityAuditRow {
  id: string;
  event: SecurityAuditEvent;
  success: boolean;
  actorId: string | null;
  actorName: string | null;
  actorRole: string | null;
  phoneAttempt: string | null;
  targetUserId: string | null;
  targetUserName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export const SECURITY_AUDIT_EVENTS: SecurityAuditEvent[] = [
  'login_success',
  'login_failure',
  'password_change',
  'password_reset_request',
  'password_reset_success',
  'password_reset_failure',
  'user_created',
  'user_updated',
  'user_deleted',
  'user_password_reset',
  'session_revoked',
];

export type SecurityAuditCategory = 'all' | 'auth' | 'users';

export const SECURITY_AUTH_EVENTS: SecurityAuditEvent[] = [
  'login_success',
  'login_failure',
  'password_change',
  'password_reset_request',
  'password_reset_success',
  'password_reset_failure',
  'session_revoked',
];

export const SECURITY_USER_EVENTS: SecurityAuditEvent[] = [
  'user_created',
  'user_updated',
  'user_deleted',
  'user_password_reset',
  'password_change',
  'password_reset_request',
  'password_reset_success',
  'password_reset_failure',
];
