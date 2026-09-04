import { Navigate, useSearchParams } from 'react-router-dom';

const SECTION_REDIRECTS: Record<string, string> = {
  all: '/follow-ups/logs',
  queue: '/follow-ups/scheduled',
  quality: '/follow-ups/quality',
  'quality-history': '/follow-ups/quality-results',
  telephony: '/follow-ups/telephony',
};

/** Eski `/follow-ups?section=...` havolalarini yangi marshrutlarga yo'naltiradi. */
export function FollowUpsLegacyRedirect() {
  const [searchParams] = useSearchParams();
  const section = searchParams.get('section');
  if (section && SECTION_REDIRECTS[section]) {
    return <Navigate to={SECTION_REDIRECTS[section]} replace />;
  }
  return <Navigate to="/follow-ups/scheduled" replace />;
}
