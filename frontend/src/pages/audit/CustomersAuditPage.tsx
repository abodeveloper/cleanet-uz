import { Users } from 'lucide-react';
import { DomainAuditPage } from './DomainAuditPage';

export function CustomersAuditPage() {
  return (
    <DomainAuditPage
      category="customers"
      titleKey="auditHub.customers.title"
      descriptionKey="auditHub.customers.description"
      icon={Users}
    />
  );
}
