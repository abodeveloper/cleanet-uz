import { Navigate, useSearchParams } from 'react-router-dom';
import { WAIVERS_PAGE_TABS } from '@/pages/finance/WaiversPageBody';

/**
 * Eski «Kechish tasdiqlari» manzili — birlashtirilgan «Kechishlar» sahifasiga.
 * `?view=` saqlanadi (queue / liabilities / history).
 */
export function WaiverRequestsPage() {
  const [params] = useSearchParams();
  const view = params.get('view');
  const allowed = (WAIVERS_PAGE_TABS as readonly string[]).includes(view ?? '');
  const to =
    view && allowed
      ? `/finance/waivers?view=${encodeURIComponent(view)}`
      : '/finance/waivers';
  return <Navigate to={to} replace />;
}
