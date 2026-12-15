import { useMyWorkshopLines } from '@/modules/item-works';
import { canAccessOperationsBoards, workshopJobsOf } from '@/lib/role-access';
import { Fragment, useMemo, useState } from 'react';
import { IncomingCallCard } from '@/components/order-requests/IncomingCallCard';
import { useWebDriverTracking } from '@/modules/driver-tracking/hooks/useWebDriverTracking';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  MoreHorizontal,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useAuthStore } from '@/stores/auth-store';
import {
  useCompanyBranding,
  useCompanyPermissions,
  useCompanyAllowedActions,
  useAttendanceEnabled,
  useOrderRequestsEnabled,
  useTelephonyEnabled,
  useInternalRulesEnabled,
  useAiEnabled,
} from '@/modules/companies';
import {
  getNavItems,
  isNavItemActive,
  isNavGroup,
  type NavItem,
  type NavGroup,
} from '@/lib/role-access';
import {
  useNavBadges,
  type NavBadge,
  type NavBadges,
} from '@/lib/use-nav-badges';
import {
  useSidebarStore,
} from '@/stores/sidebar-store';
import { useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { HeaderPreferences } from '@/components/preferences';
import { HeaderUserMenu } from '@/components/layout/HeaderUserMenu';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { CustomerQrScanButton } from '@/components/customers/CustomerQrScanButton';
import { ItemScanButton } from '@/components/item-labels/ItemScanButton';
import { AiAssistantWidget } from '@/components/ai/AiAssistantWidget';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import { AttendanceReminder } from '@/components/attendance/AttendanceReminder';
import { AttendanceWorkNudge } from '@/components/attendance/AttendanceWorkNudge';
import { VehiclePickNudge } from '@/components/vehicles/VehiclePickNudge';
import { SubscriptionBanner } from '@/components/subscription/SubscriptionBanner';
import { SubscriptionBlockDialog } from '@/components/subscription/SubscriptionBlockDialog';
import { useRealtimeStream } from '@/modules/notifications';
import { sessionsApi } from '@/modules/sessions/sessions.api';
import { SidebarBrand } from '@/components/common/SidebarBrand';
import { SidebarUserCard } from '@/components/common/SidebarUserCard';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const TOPBAR_HEIGHT = 'box-border h-14 shrink-0 sm:h-16';
const TOPBAR_ROW = `${TOPBAR_HEIGHT} flex items-center border-b`;
const MOBILE_TAB_COUNT = 3;

/** Pastki panel uchun qisqa yorliq (masalan «Platforma jurnali» → «Jurnal»). */
function mobileNavLabel(
  labelKey: string,
  t: (key: string) => string,
): string {
  const shortKey = `${labelKey}Short`;
  const short = t(shortKey);
  return short !== shortKey ? short : t(labelKey);
}

function NavCountBadge({
  badge,
  collapsed,
}: {
  badge: NavBadge;
  collapsed?: boolean;
}) {
  if (badge.count <= 0) return null;

  if (collapsed) {
    return (
      <span
        className={cn(
          'absolute right-2 top-1.5 size-2 rounded-full ring-2 ring-sidebar',
          badge.overdue ? 'bg-destructive' : 'bg-primary',
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        'ml-auto min-w-5 shrink-0 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold tabular-nums',
        badge.overdue
          ? 'bg-destructive/15 text-destructive'
          : 'bg-primary/10 text-primary',
      )}
    >
      {badge.count > 99 ? '99+' : badge.count}
    </span>
  );
}

function SidebarNavItem({
  to,
  labelKey,
  label: ownLabel,
  icon: Icon,
  excludeActivePaths,
  badgeKey,
  count,
  badges,
  collapsed,
  onNavigate,
}: NavItem & {
  badges?: NavBadges;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const label = ownLabel ?? t(labelKey);
  const { pathname } = useLocation();
  const isActive = isNavItemActive(to, pathname, excludeActivePaths);
  const badge = count ? { count, overdue: false } : badgeKey ? badges?.[badgeKey] : undefined;

  const linkClassName = cn(
    'relative flex items-center rounded-lg text-sm font-medium transition-colors',
    collapsed ? 'w-full justify-center px-0 py-2.5' : 'gap-3 px-3 py-2',
    isActive
      ? 'bg-primary/10 font-medium text-sidebar-foreground'
      : 'text-sidebar-foreground/55 hover:bg-sidebar-accent hover:text-sidebar-foreground',
  );

  const linkContent = (
    <>
      {isActive && !collapsed && (
        <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
      )}
      <Icon
        className={cn(
          'size-[18px] shrink-0',
          isActive ? 'text-primary' : 'text-sidebar-foreground/50',
        )}
      />
      {!collapsed && <span className="truncate">{label}</span>}
      {badge && <NavCountBadge badge={badge} collapsed={collapsed} />}
    </>
  );

  if (!collapsed) {
    return (
      <NavLink to={to} end={to === '/'} onClick={onNavigate} className={linkClassName}>
        {linkContent}
      </NavLink>
    );
  }

  return (
    <div className="w-full">
      <Tooltip>
        <TooltipTrigger asChild>
          <NavLink to={to} end={to === '/'} onClick={onNavigate} className={linkClassName}>
            {linkContent}
          </NavLink>
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {label}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}

function SidebarNavGroup({
  group,
  badges,
  collapsed,
  onNavigate,
}: {
  group: NavGroup;
  badges?: NavBadges;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const label = group.label ?? t(group.labelKey);
  const { icon: Icon, children } = group;

  // Ichma-ich menyu (`children`) — faol holat uning sahifalaridan.
  const leaves = children.flatMap((c) => c.children ?? [c]);
  // Yig'ilgan menyuda faqat ikonka: ikki bo'limning «Yuvish»i nomi bilan farqlansin.
  const hints = new Map(
    [...(group.label ? [{ label: group.label, children }] : []), ...children].flatMap((c) =>
      c.label && c.children ? c.children.map((leaf) => [leaf.to, c.label!] as const) : [],
    ),
  );
  const childActive = leaves.some((c) =>
    isNavItemActive(c.to, pathname, c.excludeActivePaths),
  );
  const [open, setOpen] = useState(childActive || Boolean(group.pinned));

  // Guruh yopiq turganda bolalarning badge'lari ko'rinmaydi — yig'indini
  // guruh sarlavhasida ko'rsatamiz.
  const groupBadge = useMemo(() => {
    const own = children
      .map((c) => (c.count ? { count: c.count, overdue: false } : c.badgeKey ? badges?.[c.badgeKey] : undefined))
      .filter((b): b is NavBadge => Boolean(b));
    if (!own.length) return undefined;
    return {
      count: own.reduce((sum, b) => sum + b.count, 0),
      overdue: own.some((b) => b.overdue),
    };
  }, [children, badges]);

  // Guruh ichidagi sahifa ochilsa — guruh ham ochiladi.
  useOnValueChange(childActive, (active) => {
    if (active) setOpen(true);
  });

  // Yig'ilgan (icon-only) sidebarda guruh bolalarini alohida ikonalar sifatida ko'rsatamiz
  if (collapsed) {
    return (
      <>
        {leaves.map((child) => (
          <SidebarNavItem
            key={child.to}
            {...child}
            label={hints.has(child.to) ? `${hints.get(child.to)} · ${child.label ?? t(child.labelKey)}` : child.label}
            badges={badges}
            collapsed
            onNavigate={onNavigate}
          />
        ))}
      </>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          childActive
            ? 'text-sidebar-foreground'
            : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground',
        )}
      >
        <Icon
          className={cn(
            'size-[18px] shrink-0',
            childActive ? 'text-primary' : 'opacity-65',
          )}
        />
        <span className="flex-1 truncate text-left">{label}</span>
        {!open && groupBadge && <NavCountBadge badge={groupBadge} />}
        <ChevronDown
          className={cn(
            'size-4 shrink-0 opacity-40 transition-transform',
            open && 'rotate-180',
          )}
        />
      </button>
      {open && (
        <div className="mt-0.5 ml-4 flex flex-col gap-0.5 border-l border-divider pl-3">
          {children.map((child) =>
            child.children ? (
              <SidebarNavSubmenu
                key={child.to}
                item={child}
                badges={badges}
                onNavigate={onNavigate}
              />
            ) : (
              <SidebarNavItem
                key={child.to}
                {...child}
                badges={badges}
                onNavigate={onNavigate}
              />
            ),
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Guruh ichidagi ochiladigan menyu (masalan «Mijozlar bilan ishlash → SMS»):
 * qator ko'rinishi oddiy menyu qatori bilan bir xil, o'ngda ochish belgisi;
 * ichidagilar guruhniki kabi chiziq bilan bir pog'ona ichkarida.
 */
function SidebarNavSubmenu({
  item,
  badges,
  onNavigate,
}: {
  item: NavItem;
  badges?: NavBadges;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { icon: Icon, label, count } = item;
  const children = item.children ?? [];
  const active = children.some((c) => isNavItemActive(c.to, pathname, c.excludeActivePaths));
  const [open, setOpen] = useState(active);
  useOnValueChange(active, (a) => {
    if (a) setOpen(true);
  });
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          active
            ? 'text-sidebar-foreground'
            : 'text-sidebar-foreground/55 hover:bg-sidebar-accent hover:text-sidebar-foreground',
        )}
      >
        <Icon className={cn('size-[18px] shrink-0', active ? 'text-primary' : 'text-sidebar-foreground/50')} />
        <span className="flex-1 truncate text-left">{label ?? t(item.labelKey)}</span>
        {!open && count ? <NavCountBadge badge={{ count, overdue: false }} /> : null}
        <ChevronDown className={cn('size-4 shrink-0 opacity-40 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="mt-0.5 ml-4 flex flex-col gap-0.5 border-l border-divider pl-3">
          {children.map((c) => (
            <SidebarNavItem key={c.to} {...c} badges={badges} onNavigate={onNavigate} />
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarNav({
  items,
  collapsed,
  onNavigate,
}: {
  items: ReturnType<typeof getNavItems>;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const badges = useNavBadges();

  return (
    <nav className={cn('flex flex-col gap-0.5', collapsed ? 'px-2' : 'px-3')}>
      {items.map((item, index) => {
        // Bo'lim sarlavhasi — bo'lim almashganda bir marta. Yig'ilgan
        // sidebarda yozuv sig'maydi: o'rniga ingichka chiziq.
        const section = item.section;
        const sectionStarts =
          section !== undefined && items[index - 1]?.section !== section;
        const entry = isNavGroup(item) ? (
          <SidebarNavGroup
            key={`${item.labelKey}:${item.label ?? ''}`}
            group={item}
            badges={badges}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ) : (
          <SidebarNavItem
            key={item.to}
            {...item}
            badges={badges}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        );
        if (!sectionStarts) return entry;
        return (
          <Fragment key={`section-${section}`}>
            {collapsed ? (
              <span
                role="separator"
                className="mx-2 my-2 border-t border-sidebar-foreground/10"
              />
            ) : (
              // Bo'limlar chiziq bilan emas, QALIN sarlavha va ustidagi havo
              // bilan ajraladi — chiziqli variant rad etildi (2026-12-04).
              <p className="mb-1.5 mt-5 px-3 text-xs font-bold uppercase tracking-wider text-sidebar-foreground/80 first:mt-1">
                {t(`nav.sections.${section}`)}
              </p>
            )}
            {entry}
          </Fragment>
        );
      })}
    </nav>
  );
}

function SidebarBody({
  navItems,
  user,
  collapsed,
  onNavigate,
  onLogout,
}: {
  navItems: ReturnType<typeof getNavItems>;
  user: ReturnType<typeof useAuthStore.getState>['user'];
  collapsed?: boolean;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="safe-top flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground">
      <div
        className={cn(
          TOPBAR_ROW,
          'border-divider',
          collapsed ? 'justify-center px-2' : 'px-4',
        )}
      >
        <SidebarBrand collapsed={collapsed} user={user} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-4">
        <SidebarNav
          items={navItems}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
      </div>

      <div
        className={cn(
          'shrink-0 border-t border-divider',
          collapsed ? 'p-2.5' : 'p-3',
        )}
      >
        <SidebarUserCard
          user={user}
          collapsed={collapsed}
          onLogout={onLogout}
        />
      </div>
    </div>
  );
}

export function DashboardLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  useCompanyBranding();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const { t } = useTranslation();
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggle);
  const [menuOpen, setMenuOpen] = useState(false);
  const internalRules = useInternalRulesEnabled();
  const attendance = useAttendanceEnabled();
  const aiEnabled = useAiEnabled();
  const openAssistant = useAssistantUiStore((st) => st.openChat);
  /** AI sahifasida suzuvchi panel yo'q — chat sahifaning o'zida. */
  const onAssistantPage = location.pathname.startsWith('/assistant');
  /** «Murojaatlar» — ekran balandligida, ustunlar o'zi aylanadi. */
  const onConversationsPage = location.pathname.startsWith('/order-requests');
  const orderRequests = useOrderRequestsEnabled();
  const telephony = useTelephonyEnabled();
  const workshopWorker = workshopJobsOf(user?.role, user?.workshopExtraJobs).length > 0;
  const lines = useMyWorkshopLines(workshopWorker || canAccessOperationsBoards(user?.role));
  const navItems = getNavItems(user?.role, perms, allowedActions, {
    internalRules,
    attendance,
    orderRequests,
    telephony,
    vehicles: true,
    logisticsMap: true,
    logisticsPages: true,
    insights: true,
    workshopExtraJobs: user?.workshopExtraJobs,
    // Yuklanmasa eski bandlar chiqadi — ular ham bo'lim sahifasiga olib boradi.
    workshopLines: lines.isError && !lines.data ? undefined : (lines.data ?? []),
  });
  const badges = useNavBadges();

  // Real vaqt bildirishnoma oqimini (SSE) ochamiz — butun ilova bo'ylab bitta ulanish.
  useRealtimeStream();
  // Haydovchi yo'lda va trackerli mashinada bo'lmasa — joy brauzerdan (sahifa ochiq paytda).
  useWebDriverTracking();

  const mobileTabs = navItems
    .flatMap((i) => (isNavGroup(i) ? (i.mobileItem ? [i.mobileItem] : []) : [i]))
    .slice(0, MOBILE_TAB_COUNT);

  // Sahifa almashsa mobil menyu yopiladi.
  useOnValueChange(location.pathname, () => setMenuOpen(false));

  const handleLogout = () => {
    // Server shu qurilma qatorini yopsin — aks holda u «Faol qurilmalar»da
    // token muddati tugaguncha osilib turardi. Javob kutilmaydi.
    const token = useAuthStore.getState().token;
    void sessionsApi.logout(token).catch(() => undefined);
    logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-background">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden overflow-hidden border-r border-divider transition-[width] duration-300 ease-in-out lg:block',
          collapsed ? 'w-[72px]' : 'w-[280px]',
        )}
      >
        <SidebarBody
          navItems={navItems}
          user={user}
          collapsed={collapsed}
          onLogout={handleLogout}
        />
      </aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="left"
          className="w-[300px] border-0 bg-sidebar p-0 text-sidebar-foreground"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{t('common.navigation')}</SheetTitle>
          </SheetHeader>
          <SidebarBody
            navItems={navItems}
            user={user}
            onNavigate={() => setMenuOpen(false)}
            onLogout={handleLogout}
          />
        </SheetContent>
      </Sheet>

      <div
        className={cn(
          'transition-[padding-left] duration-300 ease-in-out',
          collapsed ? 'lg:pl-[72px]' : 'lg:pl-[280px]',
        )}
      >
        <header className="safe-top sticky top-0 z-30 bg-header">
          <div
            className={cn(
              TOPBAR_ROW,
              'gap-2 border-divider px-4 sm:gap-3 sm:px-6',
            )}
          >
            <Button
              variant="ghost"
              size="icon"
              className="text-muted-foreground hover:text-foreground lg:hidden"
              onClick={() => setMenuOpen(true)}
              aria-label={t('common.openMenu')}
            >
              <Menu className="size-5" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              className="hidden text-muted-foreground hover:text-foreground lg:inline-flex"
              onClick={toggleSidebar}
              aria-label={
                collapsed ? t('common.expandSidebar') : t('common.collapseSidebar')
              }
            >
              {collapsed ? (
                <ChevronsRight className="size-5" />
              ) : (
                <ChevronsLeft className="size-5" />
              )}
            </Button>

            <div className="flex-1" />

            <div className="flex items-center gap-1">
              <HeaderPreferences className="hidden sm:flex" />

              <CustomerQrScanButton />

              <ItemScanButton />

              {/* Telefonda AI yordamchi shu yerda: pastdagi suzuvchi tugma
                  kartalar va pastki menyu ustida kontentni yopardi (rahbar,
                  2026-12-04). Katta ekranda suzuvchi tugma qoladi. */}
              {aiEnabled && !onAssistantPage && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-primary hover:text-primary lg:hidden"
                  onClick={() => openAssistant()}
                  aria-label={t('assistant.open')}
                >
                  <Sparkles />
                </Button>
              )}

              <NotificationBell />

              <HeaderUserMenu onLogout={handleLogout} />
            </div>
          </div>
        </header>

        {/* Obuna ogohlantirishi — kontentdan ustunda, e'tibordan chetda qolmasin. */}
        <SubscriptionBanner />

        {/* Pastki bo'shliq telefonda pastki menyudan, katta ekranda AI
            yordamchi tugmasidan (`AiAssistantWidget`: pastdan 2.5rem + 3rem) baland:
            aks holda sahifa oxiridagi qatorning o'ng tomoni (masalan jadvaldagi
            «Bekor qilish») tugma ostida qolib, bosib bo'lmasdi. */}
        <main
          className={cn(
            // AI sahifasi to'liq balandlikda o'zi aylanadi — bo'shliqsiz.
            onAssistantPage
              ? 'p-0'
              : onConversationsPage
                ? 'px-4 py-4 sm:px-6'
                : 'px-4 py-5 pb-28 sm:px-6 sm:py-6 sm:pb-28',
          )}
        >
          <AttendanceReminder enabled={attendance} />
          <AttendanceWorkNudge enabled={attendance} />
          <VehiclePickNudge enabled={user?.role === 'driver'} />
          <Outlet />
        </main>

        <SubscriptionBlockDialog />

        {/* Super admin korxonada AI ni o'chirgan bo'lsa tugma yo'q. */}
        {aiEnabled && !onAssistantPage && <AiAssistantWidget />}
        <IncomingCallCard />

        <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-card/95 px-2 py-1.5 backdrop-blur-md lg:hidden">
          <div
            className="mx-auto grid max-w-md gap-0"
            style={{
              gridTemplateColumns: `repeat(${mobileTabs.length + 1}, minmax(0, 1fr))`,
            }}
          >
            {mobileTabs.map(({ to, labelKey, label: ownLabel, icon: Icon, excludeActivePaths, badgeKey, count }) => {
              const isActive = isNavItemActive(
                to,
                location.pathname,
                excludeActivePaths,
              );
              const label = ownLabel ?? mobileNavLabel(labelKey, t);
              const badge = count ? { count, overdue: false } : badgeKey ? badges[badgeKey] : undefined;
              return (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  aria-label={label}
                  title={ownLabel ?? t(labelKey)}
                  className="flex min-w-0 flex-col items-center gap-0.5 px-1 py-1"
                >
                  <div
                    className={cn(
                      'relative flex size-9 items-center justify-center rounded-md transition-colors',
                      isActive ? 'bg-primary/15 text-primary' : 'text-muted-foreground',
                    )}
                  >
                    <Icon className="size-5" />
                    {badge && badge.count > 0 ? (
                      <span
                        className={cn(
                          'absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold leading-none',
                          badge.overdue
                            ? 'bg-destructive text-destructive-foreground'
                            : 'bg-primary text-primary-foreground',
                        )}
                      >
                        {badge.count > 99 ? '99+' : badge.count}
                      </span>
                    ) : null}
                  </div>
                  <span
                    className={cn(
                      'w-full min-w-0 truncate text-center text-[10px] font-medium leading-tight',
                      isActive ? 'text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {label}
                  </span>
                </NavLink>
              );
            })}
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label={t('common.more')}
              className="flex min-w-0 flex-col items-center gap-0.5 px-1 py-1 text-muted-foreground"
            >
              <div className="flex size-9 items-center justify-center rounded-md">
                <MoreHorizontal className="size-5" />
              </div>
              <span className="w-full min-w-0 truncate text-center text-[10px] font-medium leading-tight">
                {t('common.more')}
              </span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
