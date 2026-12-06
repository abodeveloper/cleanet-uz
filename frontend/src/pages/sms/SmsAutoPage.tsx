import { CustomerSmsAutoTab } from '@/components/notifications/CustomerSmsAutoTab';
import { SmsSectionHeader } from './SmsSectionHeader';

/** «SMS → Avtomatik SMS» — buyurtma xabarlarining SMS tomoni. */
export function SmsAutoPage() {
  return (
    <div className="space-y-4">
      <SmsSectionHeader />
      <CustomerSmsAutoTab />
    </div>
  );
}
