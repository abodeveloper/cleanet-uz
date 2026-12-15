import { workshopJobsOf } from '@/lib/role-access';
import { WorksDashboard } from './dashboard/WorksDashboard';
import { useAuthStore } from '@/stores/auth-store';
import { SuperAdminDashboard } from './dashboard/SuperAdminDashboard';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { OperatorDashboard } from './dashboard/OperatorDashboard';
import { CashierDashboard } from './dashboard/CashierDashboard';
import { DriverDashboard } from './dashboard/DriverDashboard';
import { OnSiteWasherDashboard } from './dashboard/OnSiteWasherDashboard';
import { WasherDashboard } from './dashboard/WasherDashboard';
import { PackagerDashboard } from './dashboard/PackagerDashboard';

/** Rolga qarab mos maqsadli dashboardni ko'rsatadi. */
export function DashboardPage() {
  const role = useAuthStore((s) => s.user?.role);

  switch (role) {
    case 'super_admin':
      return <SuperAdminDashboard />;
    case 'company_admin':
      return <AdminDashboard />;
    case 'manager':
    case 'operator':
      return <OperatorDashboard />;
    case 'cashier':
      return <CashierDashboard />;
    case 'driver':
      return <DriverDashboard />;
    case 'on_site_washer':
      return <OnSiteWasherDashboard />;
    case 'washer':
      return <WorkshopDashboard />;
    case 'packager':
      return <WorkshopDashboard />;
    default:
      return null;
  }
}

/** Bosh sahifa lavozimga emas, ruxsat berilgan ishga qarab: qadoqlovchi faqat dazmollashi mumkin. */
function WorkshopDashboard() {
  const user = useAuthStore((s) => s.user);
  const [job] = workshopJobsOf(user?.role, user?.workshopJobs);
  if (job === 'wash') return <WasherDashboard />;
  return job === 'pack' ? <PackagerDashboard /> : <WorksDashboard />;
}
