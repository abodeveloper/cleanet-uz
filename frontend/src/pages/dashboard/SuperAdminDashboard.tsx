import { Link } from 'react-router-dom';
import { Building2, TrendingUp, FlaskConical } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api, queryKeys } from '@/api';
import { useCompanyStats, type Company } from '@/modules/companies';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  PageHeader,
  LoadingState,
  TableIndexHead,
  TableIndexCell,
} from '@/components/common';
import { formatPhoneOrDash } from '@/lib/phone';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { MetricCard } from './_components';

export function SuperAdminDashboard() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { subscriptionStatus } = useLabels();

  const companyStatsQuery = useCompanyStats(true);
  const recentCompaniesQuery = useQuery({
    queryKey: queryKeys.companies.recent,
    queryFn: async () => {
      const { data } = await api.get('/companies', {
        params: { page: 1, limit: 5 },
      });
      return data.data as Company[];
    },
  });

  const loading = companyStatsQuery.isLoading || recentCompaniesQuery.isLoading;
  const companyStats = companyStatsQuery.data;
  const companies = recentCompaniesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('dashboard.superAdmin.title')}
        description={t('dashboard.superAdmin.description')}
        icon={Building2}
      />

      {loading ? (
        <LoadingState />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <MetricCard
              label={t('dashboard.superAdmin.stats.totalCompanies')}
              value={companyStats?.total ?? 0}
              icon={Building2}
              tone="blue"
              to="/companies"
            />
            <MetricCard
              label={t('dashboard.superAdmin.stats.activeSubscriptions')}
              value={companyStats?.active ?? 0}
              icon={TrendingUp}
              tone="green"
            />
            <MetricCard
              label={t('dashboard.superAdmin.stats.trial')}
              value={companyStats?.trial ?? 0}
              icon={FlaskConical}
              tone="amber"
            />
          </div>

          <Card className="overflow-hidden shadow-(--shadow-card)">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>{t('dashboard.superAdmin.recentCompanies.title')}</CardTitle>
              <Button asChild size="sm">
                <Link to="/companies">{t('common.actions.viewAll')}</Link>
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableIndexHead />
                    <TableHead>{t('common.fields.company')}</TableHead>
                    <TableHead>{t('common.fields.phone')}</TableHead>
                    <TableHead>{t('common.fields.status')}</TableHead>
                    <TableHead>{t('common.fields.createdAt')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {companies.map((c, index) => (
                    <TableRow key={c.id}>
                      <TableIndexCell index={index} />
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell>{formatPhoneOrDash(c.phone)}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={c.subscriptionStatus}
                          labels={subscriptionStatus}
                        />
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {formatDateTime(c.createdAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
