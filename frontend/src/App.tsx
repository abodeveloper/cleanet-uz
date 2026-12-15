import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { LoadingState } from '@/components/common';
import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { RoleRoute } from '@/components/layout/RoleRoute';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { OrdersPage } from '@/pages/OrdersPage';
import { CreateOrderPage } from '@/pages/CreateOrderPage';
import { OrderDetailPage } from '@/pages/OrderDetailPage';
import { ItemDetailPage } from '@/pages/ItemDetailPage';
import { TasksPage } from '@/pages/TasksPage';
import { DriverPlanPage } from '@/pages/DriverPlanPage';
import { ReadyOrdersPage } from '@/pages/ReadyOrdersPage';
import { ReturnedOrdersPage } from '@/pages/ReturnedOrdersPage';
import { DispatchPage } from '@/pages/DispatchPage';
import { IntakePage } from '@/pages/IntakePage';
import { WarehousePage } from '@/pages/WarehousePage';
import { WorkshopLocationsPage } from '@/pages/WorkshopLocationsPage';
import { ItemWorksPage } from '@/pages/ItemWorksPage';
import { WorkshopLinePage } from '@/pages/WorkshopLinePage';
import { WashLinePage } from '@/pages/WashLinePage';
import { WashLinesPage } from '@/pages/WashLinesPage';
import { MyWorkPage } from '@/pages/MyWorkPage';
import { MyReportsPage } from '@/pages/MyReportsPage';
import { MyAccountSelfPage } from '@/pages/me/MyAccountSelfPage';
import { CreateCustomerPage } from '@/pages/CreateCustomerPage';
import { CustomerDetailPage } from '@/pages/CustomerDetailPage';
import { CustomersPage } from '@/pages/CustomersPage';
import { DebtorsPage } from '@/pages/DebtorsPage';
import { IncomePage } from '@/pages/finance/IncomePage';
import { ExpensesPage } from '@/pages/finance/ExpensesPage';
import { PayrollPage } from '@/pages/PayrollPage';
import { EmployeeAccountsPage } from '@/pages/EmployeeAccountsPage';
import { PaydayPage } from '@/pages/PaydayPage';
import { EmployeeAccountDetailPage } from '@/pages/EmployeeAccountDetailPage';
import { ReportsOverviewPage } from '@/pages/reports/ReportsOverviewPage';
import { RewashPage } from '@/pages/RewashPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ReportsOrdersPage } from '@/pages/reports/ReportsOrdersPage';
import { ReportsServicesPage } from '@/pages/reports/ReportsServicesPage';
import { ReportsWorkforcePage } from '@/pages/reports/ReportsWorkforcePage';
import { ReportsWorkerDetailPage } from '@/pages/reports/ReportsWorkerDetailPage';
import { MarketingPage } from '@/pages/reports/MarketingPage';
import { AnnouncementsPage } from '@/pages/announcements/AnnouncementsPage';
import { AnnouncementFormPage } from '@/pages/announcements/AnnouncementFormPage';
import { AnnouncementViewPage } from '@/pages/announcements/AnnouncementViewPage';
import { PromoSmsPage } from '@/pages/promo-sms/PromoSmsPage';
import { SmsAccountPage } from '@/pages/sms/SmsAccountPage';
import { SmsAutoPage } from '@/pages/sms/SmsAutoPage';
import { PromotionsPage } from '@/pages/promotions/PromotionsPage';
import { PromotionFormPage } from '@/pages/promotions/PromotionFormPage';
import { PromotionPage } from '@/pages/promotions/PromotionPage';
import { BonusProgramPage } from '@/pages/promotions/BonusProgramPage';
import { PromoSmsNewPage } from '@/pages/promo-sms/PromoSmsNewPage';
import { PromoSmsReportPage } from '@/pages/promo-sms/PromoSmsReportPage';
import { InstagramCallbackPage } from '@/pages/InstagramCallbackPage';
import { CustomerResultsPage } from '@/pages/CustomerResultsPage';
import { LeadOperatorPage } from '@/pages/LeadOperatorPage';
import { ReportsFinancePage } from '@/pages/reports/ReportsFinancePage';
import { ReportsCashFlowPage } from '@/pages/reports/ReportsCashFlowPage';
import { ClosedDaysPage } from '@/pages/finance/ClosedDaysPage';
import { OperationsLogisticsPage } from '@/pages/operations/OperationsLogisticsPage';
import { LogisticsMapPage } from '@/pages/operations/LogisticsMapPage';
import { VehicleDetailPage } from '@/pages/vehicles/VehicleDetailPage';
import { VehiclesPage } from '@/pages/vehicles/VehiclesPage';
import { WaiversPage } from '@/pages/finance/WaiversPage';
import { WaiverRequestsPage } from '@/pages/finance/WaiverRequestsPage';
import { CashClosePage } from '@/pages/finance/CashClosePage';
import { OwnerAccountPage } from '@/pages/finance/OwnerAccountPage';
import { CashboxDetailPage } from '@/pages/finance/CashboxDetailPage';
import { CashboxesPage } from '@/pages/finance/CashboxesPage';
import { FinancialAuditPage } from '@/pages/finance/FinancialAuditPage';
import { SecurityAuditPage } from '@/pages/security/SecurityAuditPage';
import { UsersAuditPage } from '@/pages/audit/UsersAuditPage';
import { OrdersAuditPage } from '@/pages/audit/OrdersAuditPage';
import { SettingsAuditPage } from '@/pages/audit/SettingsAuditPage';
import { CustomersAuditPage } from '@/pages/audit/CustomersAuditPage';
import { AuditLayout, DEFAULT_AUDIT_PATH } from '@/pages/audit/AuditLayout';
import { ServicesPage } from '@/pages/ServicesPage';
import { UsersPage } from '@/pages/UsersPage';
import { UserDetailPage } from '@/pages/UserDetailPage';
import { CompaniesPage } from '@/pages/CompaniesPage';
import { CompanyDetailPage } from '@/pages/CompanyDetailPage';
import { CashHandoverPage } from '@/pages/CashHandoverPage';
import { DriverMyCashPage } from '@/pages/DriverMyCashPage';
import { RulesPage } from '@/pages/RulesPage';
import { LossesPage } from '@/pages/LossesPage';
import { InsightsPage } from '@/pages/InsightsPage';
import { AssistantPage } from '@/pages/AssistantPage';
import { OrderRequestsPage } from '@/pages/OrderRequestsPage';
import { AttendancePage } from '@/pages/AttendancePage';
import { KioskPage } from '@/pages/KioskPage';
import { LegalPage } from '@/pages/legal/LegalPage';
import { CustomerAppPage, CustomerAppShortLink } from '@/pages/customer-app/CustomerAppPage';
import { IncentivesPage } from '@/pages/IncentivesPage';
import { IncentiveDetailPage } from '@/pages/IncentiveDetailPage';
import { LossCaseDetailPage } from '@/pages/LossCaseDetailPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { FollowUpsPage } from '@/pages/FollowUpsPage';
import { FollowUpsLegacyRedirect } from '@/pages/FollowUpsLegacyRedirect';
import { PlatformAboutPage } from '@/pages/PlatformAboutPage';
import { PlatformAiPage } from '@/pages/platform/PlatformAiPage';
import { PlatformAuditPage } from '@/pages/platform/PlatformAuditPage';
import { PlatformOutboxPage } from '@/pages/platform/PlatformOutboxPage';
import { PlatformBillingPage } from '@/pages/platform/PlatformBillingPage';
import { PlatformSmsPage } from '@/pages/platform/PlatformSmsPage';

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

function AppRoutes() {
  return (
    <Routes>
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
              element={<WorkshopLocationsPage department="wash" />}
            />
          }
        />
        <Route
          path="workshop/pack"
          element={
            <GuardedPage
              path="/workshop/pack"
              element={<WorkshopLocationsPage department="pack" />}
            />
          }
        />
        <Route
          path="workshop/line/:lineId"
          element={<GuardedPage path="/workshop/line/" element={<WorkshopLinePage />} />}
        />
        <Route
          path="workshop/works"
          element={<GuardedPage path="/workshop/works" element={<ItemWorksPage />} />}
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
          element={<Navigate to="/workshop/wash" replace />}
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
          path="follow-ups/quality-results"
          element={
            <GuardedPage
              path="/follow-ups"
              element={<FollowUpsPage section="quality-results" />}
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
          <Route index element={<Navigate to={DEFAULT_AUDIT_PATH} replace />} />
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
          element={<GuardedPage path="/promotions" element={<BonusProgramPage />} />}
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
        <Route path="platform" element={<PlatformAboutPage />} />
        {/* Mavjud bo'lmagan manzil — jim yo'naltirish emas, 404 sahifasi. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return <AppRoutes />;
}
