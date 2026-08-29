import { useLocalSearchParams } from 'expo-router';
import { useRouter } from 'expo-router';
import {
  Archive,
  ArchiveRestore,
  Building2,
  CreditCard,
  KeyRound,
  Package,
  Phone,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import {
  useArchiveCompany,
  useCompanyOverview,
  useDeleteCompany,
  useRestoreCompany,
} from '@/modules/companies';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  Divider,
  EmptyState,
  ListRow,
  Screen,
  ScreenHeader,
  SkeletonList,
  StatRow,
  Text,
} from '~/components/ui';
import {
  AssignAdminSheet,
  ResetAdminPasswordSheet,
} from '~/features/companies/CompanyAdminSheets';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatNumber } from '~/lib/format';

/**
 * Korxona kartochkasi (super admin). Obunani boshqarish amallari web'da
 * qoladi — ular ko'p qadamli va xatosi qimmat; mobilda holat va aloqa.
 */
export default function CompanyDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const router = useRouter();
  const { data, isLoading, refetch, isRefetching } = useCompanyOverview(id);
  const archive = useArchiveCompany(id ?? '');
  const restore = useRestoreCompany(id ?? '');
  const remove = useDeleteCompany(id ?? '');

  const [sheet, setSheet] = useState<null | 'admin' | 'reset'>(null);
  const [confirm, setConfirm] = useState<
    null | 'archive' | 'restore' | 'delete'
  >(null);

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('nav.companies')} />
        <Screen>
          <SkeletonList count={3} />
        </Screen>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <ScreenHeader title={t('nav.companies')} />
        <Screen>
          <EmptyState title={t('common.error.generic')} />
        </Screen>
      </>
    );
  }

  const { profile, usage } = data;

  return (
    <>
      <ScreenHeader title={profile.name} subtitle={profile.phone ?? undefined} />

      <Screen onRefresh={() => void refetch()} refreshing={isRefetching}>
        <Card>
          <View className="flex-row items-center gap-3">
            <Avatar name={profile.name} url={profile.logoUrl} size={56} />
            <View className="flex-1 gap-1">
              <Text variant="heading" numberOfLines={1}>
                {profile.name}
              </Text>
              <Badge
                label={
                  profile.archivedAt
                    ? t('subscription.states.archived')
                    : profile.isActive
                      ? t('common.status.active')
                      : t('common.status.inactive')
                }
                tone={
                  profile.archivedAt
                    ? 'destructive'
                    : profile.isActive
                      ? 'success'
                      : 'neutral'
                }
              />
            </View>
          </View>
        </Card>

        <Card>
          <CardHeader title={t('companies.detail.profileTitle')} icon={Building2} />
          {profile.phone ? (
            <StatRow label={t('common.fields.phone')} value={profile.phone} />
          ) : null}
          {profile.address ? (
            <StatRow
              label={t('common.fields.address')}
              value={profile.address}
            />
          ) : null}
          <StatRow
            label={t('common.fields.createdAt')}
            value={formatDate(profile.createdAt)}
          />
          {profile.primaryAdmin ? (
            <>
              <StatRow
                label={t('roles.company_admin')}
                value={profile.primaryAdmin.fullName}
              />
              <Button
                label={profile.primaryAdmin.phone}
                icon={Phone}
                variant="outline"
                size="sm"
                onPress={() =>
                  void Linking.openURL(`tel:${profile.primaryAdmin?.phone}`)
                }
              />
            </>
          ) : (
            <Badge
              label={t('dashboard.superAdmin.attention.noAdmin')}
              tone="destructive"
            />
          )}
        </Card>

        <Card>
          <CardHeader title={t('companies.overview.usersEyebrow')} icon={Package} />
          <StatRow
            label={t('dashboard.stats.orders')}
            value={formatNumber(usage.orders)}
          />
          <StatRow
            label={t('dashboard.stats.customers')}
            value={formatNumber(usage.customers)}
          />
          <StatRow
            label={t('nav.users')}
            value={formatNumber(usage.users)}
            icon={Users}
          />
          <StatRow
            label={t('nav.expenses')}
            value={formatNumber(usage.expenses)}
          />
        </Card>

        <Card>
          <CardHeader title={t('companies.overview.retentionTitle')} icon={ShieldCheck} />
          <StatRow
            label={t('settings.company.auditRetention.label')}
            value={t('companies.overview.retentionDays', {
              days: data.settings.retention.auditDays,
            })}
          />
          <StatRow
            label={t('settings.company.orderHistoryRetention.label')}
            value={
              data.settings.retention.orderHistoryDays === 0
                ? t('companies.overview.orderHistoryUnlimited')
                : t('companies.overview.retentionDays', {
                    days: data.settings.retention.orderHistoryDays,
                  })
            }
          />
        </Card>
        <Card padded={false}>
          <View className="p-4 pb-2">
            <CardHeader title={t('subscription.detail.actions')} />
          </View>
          <ListRow
            icon={CreditCard}
            iconTone="primary"
            title={t('companies.actions.manage')}
            onPress={() => router.push(`/companies/${profile.id}/subscription`)}
          />
          <Divider inset />
          {profile.primaryAdmin ? (
            <ListRow
              icon={KeyRound}
              title={t('companies.admin.resetAction')}
              onPress={() => setSheet('reset')}
            />
          ) : (
            <ListRow
              icon={UserPlus}
              iconTone="warning"
              title={t('companies.admin.createAction')}
              subtitle={t('companies.admin.missing')}
              onPress={() => setSheet('admin')}
            />
          )}
          <Divider inset />
          {profile.archivedAt ? (
            <ListRow
              icon={ArchiveRestore}
              title={t('companies.actions.restore')}
              onPress={() => setConfirm('restore')}
            />
          ) : (
            <ListRow
              icon={Archive}
              title={t('companies.actions.archive')}
              onPress={() => setConfirm('archive')}
            />
          )}
          {usage.canPurge ? (
            <>
              <Divider inset />
              <ListRow
                icon={Trash2}
                iconTone="destructive"
                title={t('companies.actions.delete')}
                destructive
                onPress={() => setConfirm('delete')}
              />
            </>
          ) : null}
        </Card>
      </Screen>

      <AssignAdminSheet
        companyId={profile.id}
        visible={sheet === 'admin'}
        onClose={() => setSheet(null)}
      />
      <ResetAdminPasswordSheet
        companyId={profile.id}
        adminName={profile.primaryAdmin?.fullName}
        visible={sheet === 'reset'}
        onClose={() => setSheet(null)}
      />

      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        loading={archive.isPending || restore.isPending || remove.isPending}
        destructive={confirm !== 'restore'}
        title={t(`companies.confirm.${confirm ?? 'archive'}.title`)}
        description={t(`companies.confirm.${confirm ?? 'archive'}.description`, {
          name: profile.name,
        })}
        confirmLabel={t(`companies.confirm.${confirm ?? 'archive'}.confirm`)}
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === 'archive') archive.mutate(undefined, done);
          else if (confirm === 'restore') restore.mutate(undefined, done);
          else if (confirm === 'delete') remove.mutate(profile.name, done);
        }}
      />
    </>
  );
}
