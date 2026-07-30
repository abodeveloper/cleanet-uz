import { SecurityAuditPage } from '@/pages/security/SecurityAuditPage';

/** Xodim CRUD / parol reset auditi — security API category=users. */
export function UsersAuditPage() {
  return (
    <SecurityAuditPage
      category="users"
      titleKey="auditHub.users.title"
      descriptionKey="auditHub.users.description"
    />
  );
}
