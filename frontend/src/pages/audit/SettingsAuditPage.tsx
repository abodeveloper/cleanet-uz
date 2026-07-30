import { Settings2 } from 'lucide-react';
import { DomainAuditPage } from './DomainAuditPage';

export function SettingsAuditPage() {
  return (
    <DomainAuditPage
      category="settings"
      titleKey="auditHub.settings.title"
      descriptionKey="auditHub.settings.description"
      icon={Settings2}
    />
  );
}
