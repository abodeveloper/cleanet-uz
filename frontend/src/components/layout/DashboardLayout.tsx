import { useMyWorkshopLines } from '@/modules/item-works';
import { canAccessOperationsBoards, isWorkshopWorker } from '@/lib/role-access';
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useState,
  type CSSProperties,
} from 'react';
import { IncomingCallCard } from '@/components/order-requests/IncomingCallCard';
import { useWebDriverTracking } from '@/modules/driver-tracking/hooks/useWebDriverTracking';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Menu,
  ChevronDown,
  PanelLeft,
  Sparkles,
} from 'lucide-react';
import { useFocusTarget } from '@/hooks/useFocusTarget';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { tabTitle } from '@/modules/notifications/lead-signal-rules';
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
  getMobileTabs,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { HeaderUserMenu } from '@/components/layout/HeaderUserMenu';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { CustomerQrScanButton } from '@/components/customers/CustomerQrScanButton';
import { ItemScanButton } from '@/components/item-labels/ItemScanButton';
import { AiAssistantWidget } from '@/components/ai/AiAssistantWidget';
import { useAssistantDock } from '@/components/ai/use-assistant-dock';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import { AttendanceReminder } from '@/components/attendance/AttendanceReminder';
import { AttendanceWorkNudge } from '@/components/attendance/AttendanceWorkNudge';
import { VehiclePickNudge } from '@/components/vehicles/VehiclePickNudge';
import { SubscriptionBanner } from '@/components/subscription/SubscriptionBanner';
import { SubscriptionBlockDialog } from '@/components/subscription/SubscriptionBlockDialog';
import { useRealtimeStream } from '@/modules/notifications';
import { sessionsApi } from '@/modules/sessions/sessions.api';
import { StaffSnow } from '@/components/snow/StaffSnow';
import { SidebarBrand } from '@/components/common/SidebarBrand';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const TOPBAR_HEIGHT = 'box-border h-16 shrink-0';
const TOPBAR_ROW = `${TOPBAR_HEIGHT} flex items-center border-b`;
const MOBILE_TAB_COUNT = 3;
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.userAgent);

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
          : 'bg-foreground/10 text-foreground',
      )}
    >
      {badge.count > 99 ? '99+' : badge.count}
    </span>
  );
}

/** Ochiq sahifa belgisi — yig'ilgan menyuda ham bir xil. */
function ActiveMark() {
  return (
    <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-primary" />
  );
}

function SidebarNavItem({
  to,
  labelKey,
  label: ownLabel,
  icon: Icon,
  excludeActivePaths,
  alsoActivePaths,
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
  const isActive = isNavItemActive(to, pathname, excludeActivePaths, alsoActivePaths);
  const badge = count ? { count, overdue: false } : badgeKey ? badges?.[badgeKey] : undefined;

  const linkClassName = cn(
    'relative flex items-center rounded-lg text-sm font-medium transition-colors',
    collapsed ? 'w-full justify-center px-0 py-2.5' : 'gap-3 px-3 py-2',
    isActive
      ? 'bg-muted/60 font-semibold text-sidebar-foreground'
      : 'text-sidebar-foreground hover:bg-sidebar-foreground/5',
  );

  const linkContent = (
    <>
      {isActive && <ActiveMark />}
      <Icon
        className={cn(
          'size-[18px] shrink-0',
          isActive ? 'text-sidebar-foreground' : 'text-sidebar-foreground/60',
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
  const childActive = leaves.some((c) =>
    isNavItemActive(c.to, pathname, c.excludeActivePaths, c.alsoActivePaths),
  );
  const [open, setOpen] = useState(childActive || Boolean(group.pinned));

  // Guruh yopiq turganda bolalarning badge'lari ko'rinmaydi — yig'indini
  // guruh sarlavhasida ko'rsatamiz.
  const groupBadge = useMemo(() => {
    // Navbatdagi oddiy buyumlar soni (`count`) signallarga qo'shilmaydi: 6 ta
    // muammo + 26 ta buyum qizil «32» bo'lib turardi (2026-12-23).
    const signals = children.filter((c) => c.badgeKey);
    const own = (signals.length ? signals : children)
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

  if (collapsed) {
    return (
      <CollapsedNavGroup
        label={label}
        icon={Icon}
        items={children}
        badges={badges}
        badge={groupBadge}
        active={childActive}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          childActive
            ? 'text-sidebar-foreground'
            : 'text-sidebar-foreground hover:bg-sidebar-foreground/5',
        )}
      >
        <Icon
          className={cn(
            'size-[18px] shrink-0',
            childActive ? 'text-sidebar-foreground' : 'text-sidebar-foreground/60',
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
 * Yig'ilgan sidebarda guruh — BITTA ikonka, sahifalari yonida ochiladi.
 * Ilgari hamma sahifa alohida ikonka edi: rahbarda 54 ta, ba'zilari bir xil,
 * ro'yxat bir necha ekranga cho'zilardi (rahbar, 2026-12-18).
 */
function CollapsedNavGroup({
  label,
  icon: Icon,
  items,
  badges,
  badge,
  active,
  onNavigate,
}: {
  label: string;
  icon: NavGroup['icon'];
  items: NavItem[];
  badges?: NavBadges;
  badge?: NavBadge;
  active: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  const renderItem = (item: NavItem) => {
    const ItemIcon = item.icon;
    const isActive = isNavItemActive(item.to, pathname, item.excludeActivePaths, item.alsoActivePaths);
    const itemBadge = item.count
      ? { count: item.count, overdue: false }
      : item.badgeKey
        ? badges?.[item.badgeKey]
        : undefined;
    return (
      <DropdownMenuItem key={item.to} asChild>
        <NavLink
          to={item.to}
          end={item.to === '/'}
          onClick={onNavigate}
          className={cn('cursor-pointer py-2', isActive && 'bg-foreground/10 font-semibold')}
        >
          <ItemIcon className="opacity-70" />
          <span className="min-w-0 flex-1 truncate">{item.label ?? t(item.labelKey)}</span>
          {itemBadge && <NavCountBadge badge={itemBadge} />}
        </NavLink>
      </DropdownMenuItem>
    );
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={label}
              className={cn(
                'relative flex w-full cursor-pointer items-center justify-center rounded-lg py-2.5 transition-colors data-[state=open]:bg-sidebar-accent',
                active
                  ? 'bg-muted/60 text-sidebar-foreground'
                  : 'text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground',
              )}
            >
              {active && <ActiveMark />}
              <Icon className="size-[18px] shrink-0" />
              {badge && <NavCountBadge badge={badge} collapsed />}
            </button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        {/* Ochiq menyuning sarlavhasi bor — izoh uning ostida qolib ketmasin. */}
        {open ? null : (
          <TooltipContent side="right" sideOffset={8}>
            {label}
          </TooltipContent>
        )}
      </Tooltip>
      <DropdownMenuContent
        side="right"
        align="start"
        sideOffset={12}
        collisionPadding={12}
        className="max-h-(--radix-dropdown-menu-content-available-height) w-60 overflow-y-auto"
      >
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {items.map((item) =>
          item.children ? (
            <Fragment key={item.to}>
              <DropdownMenuLabel className="flex items-center gap-2 py-2 font-medium text-muted-foreground">
                <item.icon className="size-4 shrink-0 opacity-70" />
                {item.label ?? t(item.labelKey)}
              </DropdownMenuLabel>
              {/* Chiziq va ichkariga surish: keyingi band shu ichki menyuniki emas. */}
              <div className="ml-4 border-l border-divider pl-1.5">
                {item.children.map(renderItem)}
              </div>
            </Fragment>
          ) : (
            renderItem(item)
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Guruh ichidagi ochiladigan menyu (masalan «Tsex → Rotor»):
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
  const active = children.some((c) => isNavItemActive(c.to, pathname, c.excludeActivePaths, c.alsoActivePaths));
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
            : 'text-sidebar-foreground hover:bg-sidebar-foreground/5',
        )}
      >
        <Icon className={cn('size-[18px] shrink-0', active ? 'text-sidebar-foreground' : 'text-sidebar-foreground/60')} />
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
  const id = useId();
  const blocks = useMemo(() => {
    const out: { section?: (typeof items)[number]['section']; items: typeof items }[] = [];
    for (const item of items) {
      const last = out.at(-1);
      if (last && last.section === item.section) last.items.push(item);
      else out.push({ section: item.section, items: [item] });
    }
    return out;
  }, [items]);

  return (
    <nav className={cn('flex flex-col', collapsed ? 'gap-0.5 px-2' : 'gap-6 px-3')}>
      {blocks.map(({ section, items: entries }, index) => {
        const rows = entries.map((item) =>
          isNavGroup(item) ? (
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
          ),
        );
        const key = section ?? `loose-${index}`;
        // Yig'ilgan sidebarda sarlavha sig'maydi: o'rniga ingichka chiziq.
        if (collapsed) {
          return (
            <Fragment key={key}>
              {section && (
                <span
                  role="separator"
                  className="mx-2 my-2 border-t border-sidebar-foreground/10"
                />
              )}
              {rows}
            </Fragment>
          );
        }
        if (!section) {
          return (
            <div key={key} className="flex flex-col gap-0.5">
              {rows}
            </div>
          );
        }
        // Sarlavha MAYDA va OCH, bandlar TO'Q, orasida bo'sh joy — shadcn va
        // Linear'dagi kabi (rahbar, 2026-12-18). Rad etilgan: chiziq
        // (2026-12-04), qalin qora sarlavha va kulrang bloklar (2026-12-18).
        return (
          <div
            key={key}
            role="group"
            aria-labelledby={`${id}-${section}`}
            className="flex flex-col gap-0.5"
          >
            <p
              id={`${id}-${section}`}
              className="px-3 pb-1 text-xs font-medium text-muted-foreground"
            >
              {t(`nav.sections.${section}`)}
            </p>
            {rows}
          </div>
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
}: {
  navItems: ReturnType<typeof getNavItems>;
  user: ReturnType<typeof useAuthStore.getState>['user'];
  collapsed?: boolean;
  onNavigate?: () => void;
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

    </div>
  );
}

export function DashboardLayout() {
  useFocusTarget();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  useCompanyBranding();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const { t } = useTranslation();
  const collapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggle);
  const dock = useAssistantDock();
  const toggleLabel = t(collapsed ? 'common.expandSidebar' : 'common.collapseSidebar');
  const [menuOpen, setMenuOpen] = useState(false);
  const internalRules = useInternalRulesEnabled();
  const attendance = useAttendanceEnabled();
  const aiEnabled = useAiEnabled();
  const openAssistant = useAssistantUiStore((st) => st.openChat);
  const closeAssistant = useAssistantUiStore((st) => st.closeChat);
  const assistantOpen = useAssistantUiStore((st) => st.open);
  /** AI sahifasida suzuvchi panel yo'q — chat sahifaning o'zida. */
  const onAssistantPage = location.pathname.startsWith('/assistant');
  /** «Murojaatlar» — ekran balandligida, ustunlar o'zi aylanadi. */
  const onConversationsPage = location.pathname === '/order-requests';
  const orderRequests = useOrderRequestsEnabled();
  const telephony = useTelephonyEnabled();
  const workshopWorker = isWorkshopWorker(user?.role);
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
    workshopJobs: user?.workshopJobs,
    // Yuklanmasa eski bandlar chiqadi — ular ham bo'lim sahifasiga olib boradi.
    workshopLines: lines.isError && !lines.data ? undefined : (lines.data ?? []),
  });
  const badges = useNavBadges();
  // Javob kutayotgan mijozlar soni brauzer yorlig'ida ham (menyudagi son bilan bitta).
  const waitingLeads = badges.orderRequests?.count ?? 0;
  useEffect(() => {
    document.title = tabTitle(waitingLeads);
    return () => {
      document.title = tabTitle(0);
    };
  }, [waitingLeads]);

  // Real vaqt bildirishnoma oqimini (SSE) ochamiz — butun ilova bo'ylab bitta ulanish.
  useRealtimeStream();
  // Haydovchi yo'lda va trackerli mashinada bo'lmasa — joy brauzerdan (sahifa ochiq paytda).
  useWebDriverTracking();

  const mobileTabs = getMobileTabs(navItems, user?.role, MOBILE_TAB_COUNT);

  const onMoreTab = !mobileTabs.some((tab) =>
    isNavItemActive(tab.to, location.pathname, tab.excludeActivePaths, tab.alsoActivePaths),
  );

  // Ctrl/⌘+B — `code` bo'yicha: kirill klaviaturasida ham ishlasin.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyB' || !(event.metaKey || event.ctrlKey)) return;
      if (event.shiftKey || event.altKey || event.repeat) return;
      if ((event.target as HTMLElement | null)?.isContentEditable) return;
      // Telefonda yon menyu yo'q — ko'rinmas holat o'zgarmasin.
      if (!window.matchMedia('(min-width: 1024px)').matches) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar]);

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
    <div
      className="min-h-screen bg-background"
      // Pastga qotirilgan panellar ham shu o'zgaruvchidan joy qoldiradi.
      style={
        { '--ai-dock': dock.docked && aiEnabled ? `${dock.width}px` : '0px' } as CSSProperties
      }
    >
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
          {/* Bayram qori faqat shu qatorda: jadval, summa va formalar ustida xalaqit berardi. */}
          <StaffSnow place="bar" />
          <div
            className={cn(
              TOPBAR_ROW,
              'gap-2 border-divider pl-3 pr-2 sm:gap-3 sm:px-6',
            )}
          >
            {/* Menyu pastda, «Menyu» da — tepada ikkinchi tugmasi yo'q
                (2026-12-19). O'rnida qaysi korxonada ekani ko'rinadi. */}
            <SidebarBrand user={user} compact className="lg:hidden" />

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="-ml-2 hidden lg:inline-flex"
                  onClick={toggleSidebar}
                  aria-label={toggleLabel}
                  aria-expanded={!collapsed}
                  aria-keyshortcuts="Control+B Meta+B"
                >
                  <PanelLeft className="size-[18px]" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" align="start">
                {toggleLabel}
                <span className="ml-2 opacity-60">{IS_MAC ? '⌘B' : 'Ctrl+B'}</span>
              </TooltipContent>
            </Tooltip>

            <div className="flex-1 max-lg:hidden" />

            {/* O'z foni bor: qor tugmalar orasidan o'tsa, yangi belgidek ko'rinardi. */}
            <div className="flex shrink-0 items-center gap-1 rounded-full bg-header shadow-[0_0_8px_8px_var(--color-header)]">
              <CustomerQrScanButton />

              <ItemScanButton />

              {/* AI yordamchi HAR ekranda shu yerda: suzuvchi tugma telefonda
                  kartalarni (rahbar, 2026-12-04), kompyuterda jadvalning oxirgi
                  ustunlarini yopardi (2026-12-18). */}
              {aiEnabled && !onAssistantPage && (
                // Yumaloq, ramkasiz, yashil fon: ramkali oq tugma sahifadagi
                // «Sahifa haqida» kabi tugmalarga o'xshab qolgandi; ramkasiz
                // kulrang yozuv esa tugmaga o'xshamasdi (rahbar, 2026-12-18).
                <Button
                  variant="ghost"
                  className="ai-button relative h-9 gap-2 overflow-hidden rounded-full bg-primary/12 px-3.5 text-foreground hover:bg-primary/20 dark:text-foreground aria-expanded:bg-primary/25 dark:bg-primary/15 dark:hover:bg-primary/25 dark:aria-expanded:bg-primary/30 max-lg:mr-1 max-lg:gap-1.5 max-lg:px-3 lg:mr-2"
                  onClick={() => (assistantOpen ? closeAssistant() : openAssistant())}
                  aria-label={t(assistantOpen ? 'assistant.close' : 'assistant.open')}
                  aria-expanded={assistantOpen}
                >
                  <Sparkles className="ai-button-icon text-primary" />
                  {/* Telefonda «AI» yozuvi bilan: yolg'iz yulduzcha och doirada
                      nimaligi bilinmay, begona belgidek turardi (2026-12-20). */}
                  <span className="max-lg:hidden">{t('assistant.title')}</span>
                  <span className="font-semibold lg:hidden" aria-hidden>AI</span>
                </Button>
              )}

              <NotificationBell />

              <HeaderUserMenu onLogout={handleLogout} />
            </div>
          </div>
        </header>

        {/* Obuna ogohlantirishi — kontentdan ustunda, e'tibordan chetda qolmasin. */}
        <div className="lg:pr-(--ai-dock)">
          <SubscriptionBanner />
        </div>

        {/* Pastki bo'shliq — telefondagi pastki menyudan baland. */}
        {/* AI paneli ochiq bo'lsa sahifa torayadi — u hech narsani yopmaydi. */}
        <div className="lg:pr-(--ai-dock)">
        <main
          className={cn(
            // Sig'magan element sahifani yonga surmasin. `clip`, `hidden` EMAS:
            // `hidden` ichidagi `sticky` panellarni ishlamay qo'yardi.
            'overflow-x-clip',
            // AI sahifasi to'liq balandlikda o'zi aylanadi — bo'shliqsiz.
            onAssistantPage
              ? 'p-0'
              : onConversationsPage
                ? 'px-4 py-4 sm:px-6'
                : 'px-4 py-5 pb-28 sm:px-6 sm:py-6 sm:pb-28 lg:pb-10',
          )}
        >
          <AttendanceReminder enabled={attendance} />
          <AttendanceWorkNudge enabled={attendance} />
          <VehiclePickNudge enabled={user?.role === 'driver'} />
          <Outlet />
        </main>
        </div>

        <SubscriptionBlockDialog />

        {/* Super admin korxonada AI ni o'chirgan bo'lsa tugma yo'q. */}
        {aiEnabled && !onAssistantPage && <AiAssistantWidget />}
        <IncomingCallCard />

        <nav className="safe-tabbar fixed inset-x-0 bottom-0 z-30 border-t border-divider bg-card/95 px-2 py-1.5 backdrop-blur-md lg:hidden">
          <div
            className="mx-auto grid max-w-md gap-0"
            style={{
              gridTemplateColumns: `repeat(${mobileTabs.length + 1}, minmax(0, 1fr))`,
            }}
          >
            {mobileTabs.map(({ to, labelKey, label: ownLabel, icon: Icon, excludeActivePaths, alsoActivePaths, badgeKey, count }) => {
              const isActive = isNavItemActive(
                to,
                location.pathname,
                excludeActivePaths,
                alsoActivePaths,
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
                      'line-clamp-2 w-full min-w-0 text-center text-[10px] font-medium leading-tight',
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
              aria-label={t('nav.menu')}
              className={cn(
                'flex min-w-0 flex-col items-center gap-0.5 px-1 py-1',
                // Sahifa pastki tugmalarda yo'q — u shu menyudan ochilgan.
                onMoreTab ? 'text-primary' : 'text-muted-foreground',
              )}
            >
              <div
                className={cn(
                  'flex size-9 items-center justify-center rounded-md',
                  onMoreTab && 'bg-primary/15',
                )}
              >
                <Menu className="size-5" />
              </div>
              <span className="line-clamp-2 w-full min-w-0 text-center text-[10px] font-medium leading-tight">
                {t('nav.menu')}
              </span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
