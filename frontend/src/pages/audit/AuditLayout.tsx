import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ScrollText,
  Settings2,
  Shield,
  ShoppingBag,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';
import {
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';

/**
 * «Nazorat jurnali» — menyuda BITTA band, olti jurnal shu tablarda
 * (2026-12-04). Har jurnal o'z manzilida qoladi (`/audit/security` …):
 * bildirishnoma va xatcho'p havolalari buzilmaydi, sahifalar o'zgarmaydi.
 * Ilgari menyuda olti alohida band edi.
 */
const AUDIT_TABS: ReadonlyArray<{ path: string; labelKey: string; icon: LucideIcon }> = [
  { path: 'security', labelKey: 'nav.auditSecurity', icon: Shield },
  { path: 'finance', labelKey: 'nav.auditFinance', icon: ScrollText },
  { path: 'users', labelKey: 'nav.auditUsers', icon: UserCog },
  { path: 'orders', labelKey: 'nav.auditOrders', icon: ShoppingBag },
  { path: 'settings', labelKey: 'nav.auditSettings', icon: Settings2 },
  { path: 'customers', labelKey: 'nav.auditCustomers', icon: Users },
];

export const DEFAULT_AUDIT_PATH = `/audit/${AUDIT_TABS[0].path}`;

export function AuditLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const current =
    AUDIT_TABS.find((tab) => pathname.startsWith(`/audit/${tab.path}`))?.path ??
    AUDIT_TABS[0].path;

  return (
    <div className="space-y-4">
      <Tabs value={current} onValueChange={(v) => navigate(`/audit/${v}`)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList} aria-label={t('nav.audit')}>
            {AUDIT_TABS.map(({ path, labelKey, icon: Icon }) => (
              <TabsTrigger key={path} value={path} className={segmentTabsTrigger}>
                <Icon className="size-4 shrink-0 opacity-70" />
                {t(labelKey)}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>
      <Outlet />
    </div>
  );
}
