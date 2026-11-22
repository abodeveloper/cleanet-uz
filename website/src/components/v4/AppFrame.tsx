import type { ReactNode } from 'react';
import {
  Activity,
  Bell,
  CalendarCheck,
  ChartColumn,
  Globe,
  Handshake,
  History,
  LayoutGrid,
  Lightbulb,
  ShoppingBag,
  ShoppingBasket,
  Sun,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import { MARK_PATH } from '../Logo';

/**
 * Cleanet ilovasining ramkasi — haqiqiy dastur tuzilishi (chap menyu,
 * yuqori qator) chizilgan holda. Ekran ichi `children`.
 */
const MENU = [
  { key: 'home', label: 'Bosh sahifa', Icon: LayoutGrid },
  { key: 'insights', label: 'Tahlil', Icon: Lightbulb },
  { key: 'orders', label: 'Buyurtmalar', Icon: ShoppingBag, badge: 1 },
  { key: 'requests', label: 'Murojaatlar', Icon: ShoppingBasket, badge: 3 },
  { key: 'contact', label: 'Mijoz bilan aloqa', Icon: Handshake },
  { key: 'customers', label: 'Mijozlar', Icon: Users },
  { key: 'workshop', label: 'Sex', Icon: Activity, badge: 5, ok: true },
  { key: 'logistics', label: 'Logistika', Icon: Truck },
  { key: 'finance', label: 'Moliya', Icon: Wallet },
  { key: 'staff', label: 'Davomat', Icon: CalendarCheck },
  { key: 'reports', label: 'Hisobotlar', Icon: ChartColumn },
  { key: 'audit', label: 'Nazorat jurnali', Icon: History },
] as const;

export type MenuKey = (typeof MENU)[number]['key'];

export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={Math.round(size * 1.22)} viewBox="3 1.4 18 22" aria-hidden="true">
      <path fill="#14d34b" fillRule="evenodd" d={MARK_PATH} />
    </svg>
  );
}

export function AppFrame({ active, children, compact }: { active: MenuKey; children: ReactNode; compact?: boolean }) {
  return (
    <div className={`s-app${compact ? ' s-app-compact' : ''}`} aria-hidden="true">
      <aside className="s-app-side">
        <div className="s-app-brand"><Mark size={20} /><div><b>Cleanet</b><span>Gilam yuvish biznesini boshqarish</span></div></div>
        <span className="s-app-menu-t">MENYU</span>
        {MENU.map(({ key, label, Icon, ...rest }) => (
          <div key={key} className={`s-app-item${key === active ? ' on' : ''}`}>
            <Icon size={15} strokeWidth={1.8} />
            <span>{label}</span>
            {'badge' in rest && <em className={'ok' in rest ? 'ok' : undefined}>{rest.badge}</em>}
          </div>
        ))}
      </aside>
      <div className="s-app-main">
        <div className="s-app-top">
          <span className="s-app-top-i"><Globe size={14} /> UZ</span>
          <Sun size={14} />
          <span className="s-app-bell"><Bell size={15} /><em>13</em></span>
          <span className="s-app-user"><i>J</i> Javlon</span>
        </div>
        <div className="s-app-body">{children}</div>
      </div>
    </div>
  );
}
