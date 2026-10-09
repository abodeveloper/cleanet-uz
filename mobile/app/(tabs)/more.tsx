import { useRouter } from 'expo-router';
import { ChevronRight, LogOut, Settings } from 'lucide-react-native';
import { useMemo } from 'react';
import { Alert, View } from 'react-native';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { sessionsApi } from '@/modules/sessions/sessions.api';
import { AppTopBar } from '~/components/app/AppTopBar';
import { AppearancePanel } from '~/components/app/AppearancePanel';
import {
  Avatar,
  Badge,
  Card,
  CountBadge,
  Divider,
  ListGroup,
  ListRow,
  Screen,
  Text,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { getMoreSections } from '~/lib/nav';
import { useNavBadges } from '~/lib/use-nav-badges';
import { useAuthStore, useCurrentUser } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

/**
 * «Yana» — Account + ish menyusi.
 *
 * Profil / sozlamalar / chiqish SHU yerda (yoki avatar orqali Settings).
 * Tema/til — shu yerda (web avatar sheet bilan bir xil); Sozlamalar hubida yo‘q.
 * Bildirishnoma — faqat AppTopBar qo'ng'irog'ida.
 */
export default function MoreScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const user = useCurrentUser();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const logout = useAuthStore((s) => s.logout);
  const colors = useThemeColors();

  const sections = useMemo(
    () => getMoreSections(user?.role, perms, allowedActions),
    [user?.role, perms, allowedActions],
  );
  const navBadges = useNavBadges();

  const handleLogout = () => {
    Alert.alert(
      t('mobile.more.logoutConfirm'),
      t('mobile.more.logoutHint'),
      [
        { text: t('common.actions.cancel'), style: 'cancel' },
        {
          text: t('common.logout'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              // Server shu qurilma qatorini yopsin — javob kutilmaydi.
              const token = useAuthStore.getState().token;
              void sessionsApi.logout(token).catch(() => undefined);
              await logout();
              router.replace('/login');
            })();
          },
        },
      ],
    );
  };

  return (
    <>
      <AppTopBar
        title={t('mobile.more.title')}
        subtitle={user?.companyName ?? undefined}
      />

      <Screen>
        <Card padded onPress={() => router.push('/settings')}>
          <View className="flex-row items-center gap-3">
            <Avatar name={user?.fullName ?? '—'} url={user?.avatarUrl} size={48} />
            <View className="flex-1 items-start gap-1">
              <Text variant="subheading" numberOfLines={1}>
                {user?.fullName}
              </Text>
              <Badge
                label={labels.roles[user?.role ?? ''] ?? user?.role ?? ''}
                tone="primary"
              />
              <Text variant="caption" tone="muted" numberOfLines={1}>
                {t('mobile.more.accountHint')}
              </Text>
            </View>
            <ChevronRight size={20} color={colors.mutedForeground} />
          </View>
        </Card>

        <ListGroup title={t('settings.tabs.appearance')}>
          <AppearancePanel />
        </ListGroup>

        {sections.map((section) => (
          <ListGroup key={section.titleKey} title={t(section.titleKey)}>
            {section.items.map((item, index) => (
              <View key={item.href}>
                {index > 0 ? <Divider inset /> : null}
                <ListRow
                  icon={item.icon}
                  title={t(item.labelKey)}
                  right={
                    item.badgeKey && navBadges[item.badgeKey]?.count ? (
                      <CountBadge
                        count={navBadges[item.badgeKey]!.count}
                        tone={
                          navBadges[item.badgeKey]!.overdue
                            ? 'destructive'
                            : 'primary'
                        }
                      />
                    ) : undefined
                  }
                  onPress={() => router.push(item.href as never)}
                />
              </View>
            ))}
          </ListGroup>
        ))}

        <ListGroup title={t('mobile.more.accountSection')}>
          <ListRow
            icon={Settings}
            iconTone="primary"
            title={t('settings.title')}
            subtitle={t('mobile.more.accountHint')}
            onPress={() => router.push('/settings')}
          />
          <Divider inset />
          <ListRow
            icon={LogOut}
            iconTone="destructive"
            title={t('common.logout')}
            destructive
            showChevron={false}
            onPress={handleLogout}
          />
        </ListGroup>
      </Screen>
    </>
  );
}
