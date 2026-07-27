import { Link, Navigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

/** Eski bookmarklar uchun. */
export function MyReportsPage() {
  return <Navigate to="/my-pay" replace />;
}

/** Dashboard — bitta asosiy havola (menyuda 3 ta sahifa bor). */
export function MyReportsLink() {
  const { t } = useTranslation();
  return (
    <Button variant="outline" className="w-full sm:w-auto" asChild>
      <Link to="/my-pay">{t('nav.myPay')}</Link>
    </Button>
  );
}
