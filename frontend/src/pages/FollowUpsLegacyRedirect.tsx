import { Navigate, useSearchParams } from 'react-router-dom';
import { canAccessOpsReports } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';

const SECTION_REDIRECTS: Record<string, string> = {
  all: '/follow-ups/logs',
  queue: '/order-requests',
  quality: '/follow-ups/quality',
  'quality-history': '/follow-ups/quality-history',
  telephony: '/follow-ups/telephony',
};

/** Eski `/follow-ups?section=...` havolalarini yangi marshrutlarga yo'naltiradi. */
export function FollowUpsLegacyRedirect() {
  const [searchParams] = useSearchParams();
  const section = searchParams.get('section');
  if (section && SECTION_REDIRECTS[section]) {
    return <Navigate to={SECTION_REDIRECTS[section]} replace />;
  }
  return <Navigate to="/follow-ups/logs" replace />;
}

/**
 * Eski «Sifat nazorati → Natijalar» havolasi: hisobotni ko'radiganlarga —
 * «Baholar bo'yicha», operatorga — o'zi qilgan qo'ng'iroqlar tarixi.
 */
export function QualityResultsRedirect() {
  const role = useAuthStore((s) => s.user?.role);
  return (
    <Navigate
      to={canAccessOpsReports(role) ? '/reports/ratings' : '/follow-ups/quality-history'}
      replace
    />
  );
}
