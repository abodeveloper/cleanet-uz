import { workshopJobsOf } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { SuperAdminDashboard } from './dashboard/SuperAdminDashboard';
import { AdminDashboard } from './dashboard/AdminDashboard';
import { ManagerDashboard } from './dashboard/ManagerDashboard';
import { OperatorHome } from './dashboard/OperatorHome';
import { CashierDashboard } from './dashboard/CashierDashboard';
import { DriverDashboard } from './dashboard/DriverDashboard';
import { OnSiteWasherDashboard } from './dashboard/OnSiteWasherDashboard';
import { WorkshopWorkerDashboard } from './dashboard/WorkshopWorkerDashboard';

/** Rolga qarab mos maqsadli dashboardni ko'rsatadi. */
export function DashboardPage() {
  const role = useAuthStore((s) => s.user?.role);

  switch (role) {
    case 'super_admin':
      return <SuperAdminDashboard />;
    case 'company_admin':
      return <AdminDashboard />;
    case 'manager':
      return <ManagerDashboard />;
    case 'operator':
      return <OperatorHome />;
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
  return <WorkshopWorkerDashboard job={job ?? 'work'} />;
}
