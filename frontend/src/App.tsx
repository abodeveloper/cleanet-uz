import {
  createRoutesFromElements,
  matchRoutes,
  Navigate,
  Route,
  useLocation,
  useRoutes,
  useSearchParams,
} from 'react-router-dom';
import { Children, isValidElement, useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { LoadingState } from '@/components/common';
import { lazyPage } from '@/lib/lazy-page';
import { hideSplash } from '@/lib/splash';
import { RoleRoute } from '@/components/layout/RoleRoute';

// Har sahifa alohida bo'lak — kod faqat ochilganda yuklanadi (`lib/lazy-page.tsx`).
const DashboardLayout = lazyPage(() => import('@/components/layout/DashboardLayout').then((m) => m.DashboardLayout), { fullScreen: true });
const LoginPage = lazyPage(() => import('@/pages/LoginPage').then((m) => m.LoginPage), { fullScreen: true });
const DashboardPage = lazyPage(() => import('@/pages/DashboardPage').then((m) => m.DashboardPage));
const OrdersPage = lazyPage(() => import('@/pages/OrdersPage').then((m) => m.OrdersPage));
const CreateOrderPage = lazyPage(() => import('@/pages/CreateOrderPage').then((m) => m.CreateOrderPage));
const OrderDetailPage = lazyPage(() => import('@/pages/OrderDetailPage').then((m) => m.OrderDetailPage));
const ItemDetailPage = lazyPage(() => import('@/pages/ItemDetailPage').then((m) => m.ItemDetailPage));
const TasksPage = lazyPage(() => import('@/pages/TasksPage').then((m) => m.TasksPage));
const DriverPlanPage = lazyPage(() => import('@/pages/DriverPlanPage').then((m) => m.DriverPlanPage));
const ReadyOrdersPage = lazyPage(() => import('@/pages/ReadyOrdersPage').then((m) => m.ReadyOrdersPage));
const ReturnedOrdersPage = lazyPage(() => import('@/pages/ReturnedOrdersPage').then((m) => m.ReturnedOrdersPage));
const DispatchPage = lazyPage(() => import('@/pages/DispatchPage').then((m) => m.DispatchPage));
const IntakePage = lazyPage(() => import('@/pages/IntakePage').then((m) => m.IntakePage));
const WarehousePage = lazyPage(() => import('@/pages/WarehousePage').then((m) => m.WarehousePage));
const WorkshopLinePage = lazyPage(() => import('@/pages/WorkshopLinePage').then((m) => m.WorkshopLinePage));
const WorkshopItemsPage = lazyPage(() => import('@/pages/WorkshopItemsPage').then((m) => m.WorkshopItemsPage));
const WorkshopItemPage = lazyPage(() => import('@/pages/WorkshopItemPage').then((m) => m.WorkshopItemPage));
const WorkshopPlacesPage = lazyPage(() => import('@/pages/WorkshopPlacesPage').then((m) => m.WorkshopPlacesPage));
const WorkshopOverviewPage = lazyPage(() => import('@/pages/WorkshopOverviewPage').then((m) => m.WorkshopOverviewPage));
const WorkshopLineRedirect = lazyPage(() => import('@/pages/WorkshopLinePage').then((m) => m.WorkshopLineRedirect));
const WashLinePage = lazyPage(() => import('@/pages/WashLinePage').then((m) => m.WashLinePage));
const WashLinesPage = lazyPage(() => import('@/pages/WashLinesPage').then((m) => m.WashLinesPage));
const MyWorkPage = lazyPage(() => import('@/pages/MyWorkPage').then((m) => m.MyWorkPage));
const MyReportsPage = lazyPage(() => import('@/pages/MyReportsPage').then((m) => m.MyReportsPage));
const MyAccountSelfPage = lazyPage(() => import('@/pages/me/MyAccountSelfPage').then((m) => m.MyAccountSelfPage));
const CreateCustomerPage = lazyPage(() => import('@/pages/CreateCustomerPage').then((m) => m.CreateCustomerPage));
const CustomerDetailPage = lazyPage(() => import('@/pages/CustomerDetailPage').then((m) => m.CustomerDetailPage));
const CustomersPage = lazyPage(() => import('@/pages/CustomersPage').then((m) => m.CustomersPage));
const DebtorsPage = lazyPage(() => import('@/pages/DebtorsPage').then((m) => m.DebtorsPage));
const IncomePage = lazyPage(() => import('@/pages/finance/IncomePage').then((m) => m.IncomePage));
const ExpensesPage = lazyPage(() => import('@/pages/finance/ExpensesPage').then((m) => m.ExpensesPage));
const PayrollPage = lazyPage(() => import('@/pages/PayrollPage').then((m) => m.PayrollPage));
const EmployeeAccountsPage = lazyPage(() => import('@/pages/EmployeeAccountsPage').then((m) => m.EmployeeAccountsPage));
const PaydayPage = lazyPage(() => import('@/pages/PaydayPage').then((m) => m.PaydayPage));
const EmployeeAccountDetailPage = lazyPage(() => import('@/pages/EmployeeAccountDetailPage').then((m) => m.EmployeeAccountDetailPage));
const ReportsOverviewPage = lazyPage(() => import('@/pages/reports/ReportsOverviewPage').then((m) => m.ReportsOverviewPage));
const RewashPage = lazyPage(() => import('@/pages/RewashPage').then((m) => m.RewashPage));
const NotFoundPage = lazyPage(() => import('@/pages/NotFoundPage').then((m) => m.NotFoundPage));
const ReportsOrdersPage = lazyPage(() => import('@/pages/reports/ReportsOrdersPage').then((m) => m.ReportsOrdersPage));
const ReportsServicesPage = lazyPage(() => import('@/pages/reports/ReportsServicesPage').then((m) => m.ReportsServicesPage));
const ReportsRatingsPage = lazyPage(() => import('@/pages/reports/ReportsRatingsPage').then((m) => m.ReportsRatingsPage));
const ReportsWorkforcePage = lazyPage(() => import('@/pages/reports/ReportsWorkforcePage').then((m) => m.ReportsWorkforcePage));
const ReportsWorkerDetailPage = lazyPage(() => import('@/pages/reports/ReportsWorkerDetailPage').then((m) => m.ReportsWorkerDetailPage));
const MarketingPage = lazyPage(() => import('@/pages/reports/MarketingPage').then((m) => m.MarketingPage));
const ArticlesPage = lazyPage(() => import('@/pages/articles/ArticlesPage').then((m) => m.ArticlesPage));
const ArticleFormPage = lazyPage(() => import('@/pages/articles/ArticleFormPage').then((m) => m.ArticleFormPage));
const AnnouncementsPage = lazyPage(() => import('@/pages/announcements/AnnouncementsPage').then((m) => m.AnnouncementsPage));
const AnnouncementFormPage = lazyPage(() => import('@/pages/announcements/AnnouncementFormPage').then((m) => m.AnnouncementFormPage));
const AnnouncementViewPage = lazyPage(() => import('@/pages/announcements/AnnouncementViewPage').then((m) => m.AnnouncementViewPage));
const PromoSmsPage = lazyPage(() => import('@/pages/promo-sms/PromoSmsPage').then((m) => m.PromoSmsPage));
const SmsAccountPage = lazyPage(() => import('@/pages/sms/SmsAccountPage').then((m) => m.SmsAccountPage));
const SmsAutoPage = lazyPage(() => import('@/pages/sms/SmsAutoPage').then((m) => m.SmsAutoPage));
const PromotionsPage = lazyPage(() => import('@/pages/promotions/PromotionsPage').then((m) => m.PromotionsPage));
const PromotionFormPage = lazyPage(() => import('@/pages/promotions/PromotionFormPage').then((m) => m.PromotionFormPage));
const PromotionPage = lazyPage(() => import('@/pages/promotions/PromotionPage').then((m) => m.PromotionPage));
const BonusPage = lazyPage(() => import('@/pages/promotions/BonusPage').then((m) => m.BonusPage));
const BonusRulesPage = lazyPage(() => import('@/pages/promotions/BonusRulesPage').then((m) => m.BonusRulesPage));
const PromoSmsNewPage = lazyPage(() => import('@/pages/promo-sms/PromoSmsNewPage').then((m) => m.PromoSmsNewPage));
const PromoSmsReportPage = lazyPage(() => import('@/pages/promo-sms/PromoSmsReportPage').then((m) => m.PromoSmsReportPage));
const InstagramCallbackPage = lazyPage(() => import('@/pages/InstagramCallbackPage').then((m) => m.InstagramCallbackPage));
const CustomerResultsPage = lazyPage(() => import('@/pages/CustomerResultsPage').then((m) => m.CustomerResultsPage));
const LeadOperatorPage = lazyPage(() => import('@/pages/LeadOperatorPage').then((m) => m.LeadOperatorPage));
const ReportsFinancePage = lazyPage(() => import('@/pages/reports/ReportsFinancePage').then((m) => m.ReportsFinancePage));
const ReportsCashFlowPage = lazyPage(() => import('@/pages/reports/ReportsCashFlowPage').then((m) => m.ReportsCashFlowPage));
const ClosedDaysPage = lazyPage(() => import('@/pages/finance/ClosedDaysPage').then((m) => m.ClosedDaysPage));
const OperationsLogisticsPage = lazyPage(() => import('@/pages/operations/OperationsLogisticsPage').then((m) => m.OperationsLogisticsPage));
const LogisticsMapPage = lazyPage(() => import('@/pages/operations/LogisticsMapPage').then((m) => m.LogisticsMapPage));
const VehicleDetailPage = lazyPage(() => import('@/pages/vehicles/VehicleDetailPage').then((m) => m.VehicleDetailPage));
const VehiclesPage = lazyPage(() => import('@/pages/vehicles/VehiclesPage').then((m) => m.VehiclesPage));
const WaiversPage = lazyPage(() => import('@/pages/finance/WaiversPage').then((m) => m.WaiversPage));
const WaiverRequestsPage = lazyPage(() => import('@/pages/finance/WaiverRequestsPage').then((m) => m.WaiverRequestsPage));
const CashClosePage = lazyPage(() => import('@/pages/finance/CashClosePage').then((m) => m.CashClosePage));
const OwnerAccountPage = lazyPage(() => import('@/pages/finance/OwnerAccountPage').then((m) => m.OwnerAccountPage));
const CashboxDetailPage = lazyPage(() => import('@/pages/finance/CashboxDetailPage').then((m) => m.CashboxDetailPage));
const CashboxesPage = lazyPage(() => import('@/pages/finance/CashboxesPage').then((m) => m.CashboxesPage));
const FinancialAuditPage = lazyPage(() => import('@/pages/finance/FinancialAuditPage').then((m) => m.FinancialAuditPage));
const SecurityAuditPage = lazyPage(() => import('@/pages/security/SecurityAuditPage').then((m) => m.SecurityAuditPage));
const UsersAuditPage = lazyPage(() => import('@/pages/audit/UsersAuditPage').then((m) => m.UsersAuditPage));
const OrdersAuditPage = lazyPage(() => import('@/pages/audit/OrdersAuditPage').then((m) => m.OrdersAuditPage));
const SettingsAuditPage = lazyPage(() => import('@/pages/audit/SettingsAuditPage').then((m) => m.SettingsAuditPage));
const CustomersAuditPage = lazyPage(() => import('@/pages/audit/CustomersAuditPage').then((m) => m.CustomersAuditPage));
const AuditLayout = lazyPage(() => import('@/pages/audit/AuditLayout').then((m) => m.AuditLayout));
const ServicesPage = lazyPage(() => import('@/pages/ServicesPage').then((m) => m.ServicesPage));
const UsersPage = lazyPage(() => import('@/pages/UsersPage').then((m) => m.UsersPage));
const UserDetailPage = lazyPage(() => import('@/pages/UserDetailPage').then((m) => m.UserDetailPage));
const CompaniesPage = lazyPage(() => import('@/pages/CompaniesPage').then((m) => m.CompaniesPage));
const CompanyDetailPage = lazyPage(() => import('@/pages/CompanyDetailPage').then((m) => m.CompanyDetailPage));
const CashHandoverPage = lazyPage(() => import('@/pages/CashHandoverPage').then((m) => m.CashHandoverPage));
const DriverMyCashPage = lazyPage(() => import('@/pages/DriverMyCashPage').then((m) => m.DriverMyCashPage));
const RulesPage = lazyPage(() => import('@/pages/RulesPage').then((m) => m.RulesPage));
const LossesPage = lazyPage(() => import('@/pages/LossesPage').then((m) => m.LossesPage));
const InsightsPage = lazyPage(() => import('@/pages/InsightsPage').then((m) => m.InsightsPage));
const AssistantPage = lazyPage(() => import('@/pages/AssistantPage').then((m) => m.AssistantPage));
const LeadOverviewPage = lazyPage(() => import('@/pages/leads/LeadOverviewPage').then((m) => m.LeadOverviewPage));
const LeadStagesPage = lazyPage(() => import('@/pages/leads/LeadStagesPage').then((m) => m.LeadStagesPage));
const OrderRequestsPage = lazyPage(() => import('@/pages/OrderRequestsPage').then((m) => m.OrderRequestsPage));
const AttendancePage = lazyPage(() => import('@/pages/AttendancePage').then((m) => m.AttendancePage));
const KioskPage = lazyPage(() => import('@/pages/KioskPage').then((m) => m.KioskPage), { fullScreen: true });
const LegalPage = lazyPage(() => import('@/pages/legal/LegalPage').then((m) => m.LegalPage), { fullScreen: true });
const CustomerAppPage = lazyPage(() => import('@/pages/customer-app/CustomerAppPage').then((m) => m.CustomerAppPage), { fullScreen: true });
const CustomerAppShortLink = lazyPage(() => import('@/pages/customer-app/CustomerAppPage').then((m) => m.CustomerAppShortLink), { fullScreen: true });
const IncentivesPage = lazyPage(() => import('@/pages/IncentivesPage').then((m) => m.IncentivesPage));
const IncentiveDetailPage = lazyPage(() => import('@/pages/IncentiveDetailPage').then((m) => m.IncentiveDetailPage));
const LossCaseDetailPage = lazyPage(() => import('@/pages/LossCaseDetailPage').then((m) => m.LossCaseDetailPage));
const SettingsPage = lazyPage(() => import('@/pages/SettingsPage').then((m) => m.SettingsPage));
const FollowUpsPage = lazyPage(() => import('@/pages/FollowUpsPage').then((m) => m.FollowUpsPage));
const FollowUpsLegacyRedirect = lazyPage(() => import('@/pages/FollowUpsLegacyRedirect').then((m) => m.FollowUpsLegacyRedirect));
const QualityResultsRedirect = lazyPage(() => import('@/pages/FollowUpsLegacyRedirect').then((m) => m.QualityResultsRedirect));
const PlatformAiPage = lazyPage(() => import('@/pages/platform/PlatformAiPage').then((m) => m.PlatformAiPage));
const PlatformAuditPage = lazyPage(() => import('@/pages/platform/PlatformAuditPage').then((m) => m.PlatformAuditPage));
const PlatformOutboxPage = lazyPage(() => import('@/pages/platform/PlatformOutboxPage').then((m) => m.PlatformOutboxPage));
const PlatformBillingPage = lazyPage(() => import('@/pages/platform/PlatformBillingPage').then((m) => m.PlatformBillingPage));
const PlatformSmsPage = lazyPage(() => import('@/pages/platform/PlatformSmsPage').then((m) => m.PlatformSmsPage));

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const [hydrated, setHydrated] = useState(() =>
    useAuthStore.persist.hasHydrated(),
  );

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
    return unsub;
  }, []);

  if (!hydrated) return <LoadingState />;
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function GuestRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.token);
  const [hydrated, setHydrated] = useState(() =>
    useAuthStore.persist.hasHydrated(),
  );

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => setHydrated(true));
    return unsub;
  }, []);

  if (!hydrated) return <LoadingState />;
  if (token) return <Navigate to="/" replace />;
  return <>{children}</>;
}

/**
 * Rag'bat qoidalari Sozlamalardan «Moliya → Rag'batlar» ga ko'chgan —
 * eski havola (`/settings?tab=incentives`, bildirishnoma, xatcho'p) yangi
 * sahifaga olib boradi.
 */
/** Tariflar va obuna qoidalari «Sozlamalar»dan ko'chdi (2026-12-05) — eski havolalar. */
const SETTINGS_TAB_REDIRECTS: Record<string, string> = {
  incentives: '/incentives',
  'platform-plans': '/platform/billing?tab=plans',
  'platform-rules': '/platform/billing?tab=rules',
  // SMS sozlamalari «SMS xizmati» ga ko'chdi (2026-12-07).
  'platform-sms': '/platform/sms?tab=settings',
  // Tsexdagi joylar «Tsex sozlamalari → Joylar»ga ko'chdi (2026-12-21).
  'rules-places': '/workshop/lines?tab=places',
};

function SettingsRoute() {
  const [params] = useSearchParams();
  const to = SETTINGS_TAB_REDIRECTS[params.get('tab') ?? ''];
  if (to) return <Navigate to={to} replace />;
  return <SettingsPage />;
}

function LegacyPaymentsRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/platform/billing${search}`} replace />;
}

function GuardedPage({
  path,
  element,
}: {
  path: string;
  element: React.ReactNode;
}) {
  return (
    <RoleRoute pathname={path}>
      {element}
    </RoleRoute>
  );
}

const ROUTES = createRoutesFromElements(
    <>
      <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
      {/* Korxonadagi davomat qurilmasi — xodim sessiyasisiz, o'z kaliti bilan. */}
      <Route path="/kiosk" element={<KioskPage />} />
      {/* Mijozning Telegram Mini App'i — xodim sessiyasisiz, Telegram imzosi bilan. */}
      <Route path="/tg/:companyId/*" element={<CustomerAppPage />} />
      {/* Brauzerdagi Kabinet havolasi (SMS kod bilan kirish) — o'sha sahifa. */}
      <Route path="/c/:companyId" element={<CustomerAppShortLink />} />
      {/* Ochiq huquqiy sahifalar — Meta ilovasini nashr qilish uchun shart. */}
      <Route path="/privacy" element={<LegalPage kind="privacy" />} />
      <Route path="/data-deletion" element={<LegalPage kind="data-deletion" />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <DashboardLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route
          path="orders"
          element={<GuardedPage path="/orders" element={<OrdersPage />} />}
        />
        <Route
          path="orders/new"
          element={<GuardedPage path="/orders/new" element={<CreateOrderPage />} />}
        />
        <Route
          path="orders/:orderId/items/:itemId"
          element={
            <GuardedPage
              path="/orders/:orderId/items/:itemId"
              element={<ItemDetailPage />}
            />
          }
        />
        <Route
          path="orders/:id"
          element={<GuardedPage path="/orders" element={<OrderDetailPage />} />}
        />
        <Route
          path="ready-orders"
          element={<GuardedPage path="/ready-orders" element={<ReadyOrdersPage />} />}
        />
        <Route
          path="dispatch"
          element={<GuardedPage path="/dispatch" element={<DispatchPage />} />}
        />
        <Route
          path="returned-orders"
          element={<GuardedPage path="/returned-orders" element={<ReturnedOrdersPage />} />}
        />
        {/* Bajarilmagan ishlar endi «Haydovchilar» taxtasidagi muammolar ro'yxatida. */}
        <Route path="failed-visits" element={<Navigate to="/operations/logistics" replace />} />
        <Route
          path="intake"
          element={<GuardedPage path="/intake" element={<IntakePage />} />}
        />
        <Route
          path="warehouse"
          element={<GuardedPage path="/warehouse" element={<WarehousePage />} />}
        />
        <Route
          path="workshop/wash"
          element={
            <GuardedPage
              path="/workshop/wash"
              element={<WorkshopLineRedirect kind="wash" />}
            />
          }
        />
        <Route
          path="workshop/pack"
          element={
            <GuardedPage
              path="/workshop/pack"
              element={<WorkshopLineRedirect kind="pack" />}
            />
          }
        />
        <Route
          path="workshop/overview"
          element={<GuardedPage path="/workshop/overview" element={<WorkshopOverviewPage />} />}
        />
        <Route
          path="workshop/items"
          element={<GuardedPage path="/workshop/items" element={<WorkshopItemsPage />} />}
        />
        <Route
          path="workshop/items/:itemId"
          element={<GuardedPage path="/workshop/items" element={<WorkshopItemPage />} />}
        />
        <Route
          path="workshop/places"
          element={<GuardedPage path="/workshop/places" element={<WorkshopPlacesPage />} />}
        />
        <Route
          path="workshop/line/:lineId/:step?"
          element={<GuardedPage path="/workshop/line/" element={<WorkshopLinePage />} />}
        />
        <Route
          path="workshop/works"
          element={<GuardedPage path="/workshop/works" element={<WorkshopLineRedirect kind="work" />} />}
        />
        <Route
          path="workshop/lines"
          element={<GuardedPage path="/workshop/lines" element={<WashLinesPage />} />}
        />
        <Route
          path="workshop/lines/:lineId"
          element={<GuardedPage path="/workshop/lines" element={<WashLinePage />} />}
        />
        <Route
          path="workshop-locations"
          element={<Navigate to="/workshop/places" replace />}
        />
        <Route
          path="tasks"
          element={<GuardedPage path="/tasks" element={<TasksPage />} />}
        />
        <Route
          path="tasks/plan"
          element={<GuardedPage path="/tasks/plan" element={<DriverPlanPage />} />}
        />
        <Route
          path="my-work"
          element={<GuardedPage path="/my-work" element={<MyWorkPage />} />}
        />
        {/* Eski shaxsiy sahifalar — pul «Hisobim» ga, statistika «Natijalarim» ga
            birlashtirilgan; bildirishnoma va xatcho'p havolalari ishlasin. */}
        <Route path="my-pay" element={<Navigate to="/my-account" replace />} />
        <Route
          path="my-account"
          element={
            <GuardedPage path="/my-account" element={<MyAccountSelfPage />} />
          }
        />
        <Route
          path="my-penalties"
          element={<Navigate to="/my-account?filter=penalty" replace />}
        />
        <Route path="my-stats" element={<Navigate to="/my-work?view=stats" replace />} />
        <Route
          path="my-reports"
          element={<GuardedPage path="/my-reports" element={<MyReportsPage />} />}
        />
        <Route
          path="workflow"
          element={<Navigate to="/tasks" replace />}
        />
        <Route
          path="cash-handover"
          element={<GuardedPage path="/cash-handover" element={<CashHandoverPage />} />}
        />
        <Route
          path="my-cash"
          element={<GuardedPage path="/my-cash" element={<DriverMyCashPage />} />}
        />
        <Route
          path="follow-ups"
          element={<GuardedPage path="/follow-ups" element={<FollowUpsLegacyRedirect />} />}
        />
        <Route
          path="follow-ups/logs"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="logs" />}
            />
          }
        />
        <Route
          path="order-requests/overview"
          element={<GuardedPage path="/order-requests/overview" element={<LeadOverviewPage />} />}
        />
        <Route
          path="order-requests/stages"
          element={<GuardedPage path="/order-requests/stages" element={<LeadStagesPage />} />}
        />
        <Route
          path="order-requests"
          element={
            <GuardedPage path="/order-requests" element={<OrderRequestsPage />} />
          }
        />
        {/* «Yozishmalar» va «AI suhbatlar» «Murojaatlar» ga birlashtirilgan
            (2026-11-19) — eski havolalar o'sha joyga. */}
        <Route
          path="conversations"
          element={<Navigate to="/order-requests?channel=instagram" replace />}
        />
        <Route
          path="bot-conversations"
          element={<Navigate to="/order-requests?channel=telegram" replace />}
        />
        <Route
          path="follow-ups/scheduled"
          // Sotuv qo'ng'iroqlari «Murojaatlar» ga birlashtirilgan.
          element={<Navigate to="/order-requests" replace />}
        />
        <Route
          path="follow-ups/quality"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="quality" />}
            />
          }
        />
        <Route
          path="follow-ups/quality-history"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="quality-history" />}
            />
          }
        />
        <Route
          path="follow-ups/complaints"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="complaints" />}
            />
          }
        />
        <Route
          path="follow-ups/telephony"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="telephony" />}
            />
          }
        />
        <Route
          path="customers"
          element={<GuardedPage path="/customers" element={<CustomersPage />} />}
        />
        <Route
          path="customers/new"
          element={<GuardedPage path="/customers/new" element={<CreateCustomerPage />} />}
        />
        <Route
          path="customers/:id"
          element={<GuardedPage path="/customers" element={<CustomerDetailPage />} />}
        />
        <Route
          path="debtors"
          element={<GuardedPage path="/debtors" element={<DebtorsPage />} />}
        />
        <Route path="finance" element={<Navigate to="/finance/income" replace />} />
        <Route
          path="finance/income"
          element={<GuardedPage path="/finance" element={<IncomePage />} />}
        />
        <Route
          path="finance/cash-close"
          element={<GuardedPage path="/finance" element={<CashClosePage />} />}
        />
        <Route
          path="finance/cashboxes"
          element={<GuardedPage path="/finance" element={<CashboxesPage />} />}
        />
        <Route
          path="finance/owner"
          element={<GuardedPage path="/finance/owner" element={<OwnerAccountPage />} />}
        />
        <Route
          path="finance/cashboxes/:id"
          element={<GuardedPage path="/finance" element={<CashboxDetailPage />} />}
        />
        <Route
          path="finance/expenses"
          element={<GuardedPage path="/finance/expenses" element={<ExpensesPage />} />}
        />
        <Route
          path="finance/waiver-requests"
          element={<GuardedPage path="/finance" element={<WaiverRequestsPage />} />}
        />
        <Route
          path="finance/waivers"
          element={<GuardedPage path="/finance" element={<WaiversPage />} />}
        />
        <Route
          path="finance/audit"
          element={<Navigate to="/audit/finance" replace />}
        />
        <Route
          path="security/audit"
          element={<Navigate to="/audit/security" replace />}
        />
        {/* Nazorat jurnali — menyuda bitta band, jurnallar tablarda (AuditLayout). */}
        <Route
          path="audit"
          element={<GuardedPage path="/audit" element={<AuditLayout />} />}
        >
          <Route index element={<Navigate to="/audit/security" replace />} />
          <Route path="security" element={<SecurityAuditPage />} />
          <Route path="finance" element={<FinancialAuditPage />} />
          <Route path="users" element={<UsersAuditPage />} />
          <Route path="orders" element={<OrdersAuditPage />} />
          <Route path="settings" element={<SettingsAuditPage />} />
          <Route path="customers" element={<CustomersAuditPage />} />
        </Route>
        <Route
          path="finance/ledger"
          // Eski havola/xatcho'plar: sahifa «Kassalar»ga qo'shilgan.
          element={<Navigate to="/finance/cashboxes" replace />}
        />
        <Route
          path="payroll"
          element={<GuardedPage path="/payroll" element={<PayrollPage />} />}
        />
        <Route
          path="payroll/payday"
          element={<GuardedPage path="/payroll" element={<PaydayPage />} />}
        />
        <Route
          path="payroll/accounts"
          element={<GuardedPage path="/payroll" element={<EmployeeAccountsPage />} />}
        />
        <Route
          path="payroll/accounts/:workerId"
          element={<GuardedPage path="/payroll" element={<EmployeeAccountDetailPage />} />}
        />
        {/* Guardga HAQIQIY yo'l uzatiladi: `canAccessRoute` da `/reports`
            ostida kengroq (`/reports/workforce` — kassirga ham) va torroq
            (`/reports/finance` — faqat rahbarga) shoxlar bor. Hammasiga
            `/reports` berilsa o'sha shoxlarga umuman yetib borilmaydi. */}
        <Route
          path="reports/overview"
          element={<GuardedPage path="/reports/overview" element={<ReportsOverviewPage />} />}
        />
        <Route
          path="reports/orders"
          element={<GuardedPage path="/reports/orders" element={<ReportsOrdersPage />} />}
        />
        <Route
          path="reports/services"
          element={<GuardedPage path="/reports/services" element={<ReportsServicesPage />} />}
        />
        <Route
          path="reports/workforce"
          element={<GuardedPage path="/reports/workforce" element={<ReportsWorkforcePage />} />}
        />
        <Route
          path="reports/workforce/:workerId"
          element={<GuardedPage path="/reports/workforce" element={<ReportsWorkerDetailPage />} />}
        />
        {/* «Hisobotlar → Mijozlar» o'rnida «Mijozlar bilan ishlash → Natijalar» (2026-11-21). */}
        <Route path="reports/customers" element={<Navigate to="/customer-results" replace />} />
        <Route
          path="reports/ratings"
          element={<GuardedPage path="/reports/ratings" element={<ReportsRatingsPage />} />}
        />
        {/* Eski «Sifat nazorati → Natijalar» (2026-12-23 gacha). */}
        <Route
          path="follow-ups/quality-results"
          element={<GuardedPage path="/follow-ups" element={<QualityResultsRedirect />} />}
        />
        <Route
          path="customer-results"
          element={<GuardedPage path="/customer-results" element={<CustomerResultsPage />} />}
        />
        <Route
          path="customer-results/operators/:userId"
          element={<GuardedPage path="/customer-results" element={<LeadOperatorPage />} />}
        />
        <Route
          path="reports/marketing"
          element={<GuardedPage path="/reports/marketing" element={<MarketingPage />} />}
        />
        {/* «SMS» bo'limi: Hisob, Xabarnomalar (`/promo-sms`), Avtomatik xabarlar. */}
        <Route path="sms" element={<GuardedPage path="/sms" element={<SmsAccountPage />} />} />
        <Route path="sms/auto" element={<GuardedPage path="/sms/auto" element={<SmsAutoPage />} />} />
        <Route
          path="promo-sms"
          element={<GuardedPage path="/promo-sms" element={<PromoSmsPage />} />}
        />
        <Route
          path="promo-sms/new"
          element={<GuardedPage path="/promo-sms" element={<PromoSmsNewPage />} />}
        />
        <Route
          path="promo-sms/:id"
          element={<GuardedPage path="/promo-sms" element={<PromoSmsReportPage />} />}
        />
        <Route
          path="promotions"
          element={<GuardedPage path="/promotions" element={<PromotionsPage />} />}
        />
        <Route
          path="promotions/bonus"
          element={<GuardedPage path="/promotions" element={<BonusPage />} />}
        />
        <Route
          path="promotions/bonus/rules"
          element={<GuardedPage path="/promotions" element={<BonusRulesPage />} />}
        />
        <Route
          path="promotions/new"
          element={<GuardedPage path="/promotions" element={<PromotionFormPage />} />}
        />
        <Route
          path="promotions/:id"
          element={<GuardedPage path="/promotions" element={<PromotionPage />} />}
        />
        <Route
          path="promotions/:id/edit"
          element={<GuardedPage path="/promotions" element={<PromotionFormPage />} />}
        />
        <Route path="articles" element={<GuardedPage path="/articles" element={<ArticlesPage />} />} />
        <Route path="articles/new" element={<GuardedPage path="/articles" element={<ArticleFormPage />} />} />
        <Route path="articles/:id" element={<GuardedPage path="/articles" element={<ArticleFormPage />} />} />
        <Route
          path="announcements"
          element={<GuardedPage path="/announcements" element={<AnnouncementsPage />} />}
        />
        <Route
          path="announcements/new"
          element={<GuardedPage path="/announcements" element={<AnnouncementFormPage />} />}
        />
        <Route
          path="announcements/:id"
          element={<GuardedPage path="/announcements" element={<AnnouncementViewPage />} />}
        />
        <Route
          path="announcements/:id/edit"
          element={<GuardedPage path="/announcements" element={<AnnouncementFormPage />} />}
        />
        <Route
          path="finance/closed-days"
          element={<GuardedPage path="/finance/closed-days" element={<ClosedDaysPage />} />}
        />
        {/* Eski manzil — sahifa «Moliya»ga ko'chdi. */}
        <Route path="reports/cash-closes" element={<Navigate to="/finance/closed-days" replace />} />
        <Route
          path="reports/cash-flow"
          element={<GuardedPage path="/reports/cash-flow" element={<ReportsCashFlowPage />} />}
        />
        <Route
          path="reports/finance"
          element={<GuardedPage path="/reports/finance" element={<ReportsFinancePage />} />}
        />
        <Route
          path="operations/logistics"
          element={
            <GuardedPage path="/operations" element={<OperationsLogisticsPage />} />
          }
        />
        <Route
          path="operations/logistics/map"
          element={<GuardedPage path="/operations" element={<LogisticsMapPage />} />}
        />
        {/* Ro'yxat (jadval, xarita, hisobot) va mashinaning alohida sahifasi. */}
        <Route
          path="vehicles"
          element={<GuardedPage path="/vehicles" element={<VehiclesPage />} />}
        />
        <Route
          path="vehicles/report"
          element={<GuardedPage path="/vehicles" element={<VehiclesPage />} />}
        />
        <Route
          path="vehicles/:id"
          element={<GuardedPage path="/vehicles" element={<VehicleDetailPage />} />}
        />
        <Route
          path="operations/workshop"
          element={<Navigate to="/workshop/wash" replace />}
        />
        <Route
          path="services"
          element={<GuardedPage path="/services" element={<ServicesPage />} />}
        />
        <Route
          path="users"
          element={<GuardedPage path="/users" element={<UsersPage />} />}
        />
        <Route
          path="users/:id"
          element={<GuardedPage path="/users/:id" element={<UserDetailPage />} />}
        />
        <Route
          path="companies"
          element={<GuardedPage path="/companies" element={<CompaniesPage />} />}
        />
        <Route
          path="companies/:id"
          element={
            <GuardedPage path="/companies" element={<CompanyDetailPage />} />
          }
        />
        <Route
          path="rules"
          element={<GuardedPage path="/rules" element={<RulesPage />} />}
        />
        <Route
          path="attendance"
          element={<GuardedPage path="/attendance" element={<AttendancePage />} />}
        />
        <Route
          path="insights"
          element={<GuardedPage path="/insights" element={<InsightsPage />} />}
        />
        <Route
          path="assistant"
          element={<GuardedPage path="/assistant" element={<AssistantPage />} />}
        />
        <Route
          path="losses"
          element={<GuardedPage path="/losses" element={<LossesPage />} />}
        />
        <Route
          path="losses/:id"
          element={
            <GuardedPage path="/losses" element={<LossCaseDetailPage />} />
          }
        />
        <Route
          path="incentives"
          element={<GuardedPage path="/incentives" element={<IncentivesPage />} />}
        />
        <Route
          path="rewash"
          element={<GuardedPage path="/rewash" element={<RewashPage />} />}
        />
        <Route
          path="incentives/:id"
          element={
            <GuardedPage path="/incentives" element={<IncentiveDetailPage />} />
          }
        />
        <Route path="settings" element={<SettingsRoute />} />
        {/* Meta ulash oynasidan qaytish — yo'l Meta panelida ro'yxatga olingan. */}
        <Route
          path="integrations/instagram/callback"
          element={<InstagramCallbackPage />}
        />
        <Route
          path="platform/billing"
          element={
            <GuardedPage
              path="/platform/billing"
              element={<PlatformBillingPage />}
            />
          }
        />
        <Route
          path="platform/sms"
          element={
            <GuardedPage path="/platform/sms" element={<PlatformSmsPage />} />
          }
        />
        {/* Eski «Obuna to'lovlari» havolasi — filtrlari bilan yangi bo'limga. */}
        <Route path="platform/payments" element={<LegacyPaymentsRedirect />} />
        <Route
          path="platform/ai"
          element={
            <GuardedPage path="/platform/ai" element={<PlatformAiPage />} />
          }
        />
        <Route
          path="platform/audit"
          element={
            <GuardedPage path="/platform/audit" element={<PlatformAuditPage />} />
          }
        />
        <Route
          path="platform/outbox"
          element={
            <GuardedPage
              path="/platform/outbox"
              element={<PlatformOutboxPage />}
            />
          }
        />
        {/* «Cleanet haqida» sahifasi olib tashlandi (rahbar, 2026-12-20) — eski havola uchun. */}
        <Route path="platform" element={<Navigate to="/" replace />} />
        {/* Mavjud bo'lmagan manzil — jim yo'naltirish emas, 404 sahifasi. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </>,
);

/** `element` ichidagi (qorovullar ostidagi ham) sahifalarni yuklaydi. */
function preloadElement(node: React.ReactNode, jobs: Promise<unknown>[]) {
  Children.forEach(node, (child) => {
    if (!isValidElement<{ element?: React.ReactNode; children?: React.ReactNode }>(child)) return;
    const { type, props } = child;
    if (typeof type !== 'string' && 'preload' in type) {
      jobs.push((type as { preload: () => Promise<unknown> }).preload());
    }
    preloadElement(props.element, jobs);
    preloadElement(props.children, jobs);
  });
}

/**
 * Ochilayotgan manzilning bo'laklari (menyu qobig'i va sahifa) birinchi
 * chizishdan OLDIN, bir vaqtda yuklanadi. Busiz ular navbat bilan kelardi:
 * avval qobiq, u chizilgach sahifa.
 */
export function preloadFirstPage(): Promise<unknown> {
  const { pathname } = window.location;
  const matches = matchRoutes(ROUTES, pathname) ?? [];
  const guard = matches[0]?.route.element;
  const guardType = isValidElement(guard) ? guard.type : null;
  const signedIn = Boolean(useAuthStore.getState().token);
  const target =
    guardType === ProtectedRoute && !signedIn
      ? matchRoutes(ROUTES, '/login')
      : guardType === GuestRoute && signedIn
        ? matchRoutes(ROUTES, '/')
        : matches;
  const jobs: Promise<unknown>[] = [];
  for (const match of target ?? []) preloadElement(match.route.element, jobs);
  return Promise.all(jobs);
}

export default function App() {
  useEffect(hideSplash, []);
  return useRoutes(ROUTES);
}
