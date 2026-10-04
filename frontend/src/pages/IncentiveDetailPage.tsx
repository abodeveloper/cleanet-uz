import { Link, useParams } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { canManageIncentives } from '@/lib/role-access';
import { useAuthStore } from '@/stores/auth-store';
import { useIncentiveRules } from '@/modules/incentives';
import { IncentiveRuleDetail } from '@/components/incentives/IncentiveRuleDetail';

/** `/incentives/:id` — bitta rag'bat qoidasining ish joyi. */
export function IncentiveDetailPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const role = useAuthStore((s) => s.user?.role);
  const { data, isLoading } = useIncentiveRules();
  const rule = (data ?? []).find((r) => r.id === id);

  if (isLoading) {
    return <LoadingState />;
  }

  if (!rule) {
    // O'chirilgan qoida (yoki eski havola) — ro'yxatga qaytish yo'li.
    return (
      <div className="space-y-4 py-10 text-center">
        <p className="text-sm text-muted-foreground">{t('incentives.page.notFound')}</p>
        <Button variant="outline" asChild>
          <Link to="/incentives">
            <ArrowLeft className="size-4" />
            {t('incentives.page.back')}
          </Link>
        </Button>
      </div>
    );
  }

  return <IncentiveRuleDetail rule={rule} canManage={canManageIncentives(role)} />;
}
