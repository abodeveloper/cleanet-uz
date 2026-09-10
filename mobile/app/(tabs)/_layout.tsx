import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies/hooks/useCompanyBranding';
import { CountBadge } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { ALL_TABS, getTabs } from '~/lib/nav';
import { useTabBadges } from '~/lib/use-tab-badges';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';
import { shadow } from '~/theme/tokens';

/**
 * Rolga qarab pastki panel. Badge'lar web sidebar navbatlari bilan
 * bir xil manbadan (ops / follow-up / kassa / vazifalar).
 */
export default function TabsLayout() {
  const { t } = useTranslation();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const badges = useTabBadges();

  const visibleByName = useMemo(
    () =>
      new Map(
        getTabs(role, perms, allowedActions).map((tab) => [tab.name, tab]),
      ),
    [role, perms, allowedActions],
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.mutedForeground,
        tabBarStyle: {
          ...shadow.bar,
          backgroundColor: colors.card,
          borderTopColor: colors.divider,
          borderTopWidth: StyleSheet.hairlineWidth,
          height: 72 + insets.bottom,
          paddingTop: 10,
          paddingBottom: (insets.bottom || 8) + 6,
          elevation: 0,
        },
        tabBarItemStyle: { paddingVertical: 0 },
        tabBarIconStyle: { height: 28, marginTop: 0 },
        tabBarLabelStyle: {
          fontFamily: 'Jakarta_500Medium',
          fontSize: 11,
          lineHeight: 14,
          marginTop: 4,
          marginBottom: 0,
          flexShrink: 0,
        },
        tabBarButton: ({ ref: _ref, ...props }) => (
          <Pressable
            {...props}
            android_ripple={{ borderless: true, radius: 28 }}
            onPress={(event) => {
              if (Platform.OS !== 'web') void Haptics.selectionAsync();
              props.onPress?.(event);
            }}
          />
        ),
      }}
    >
      {ALL_TABS.map((name) => {
        const tab = visibleByName.get(name);
        const badge = badges[name];
        return (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              href: tab ? undefined : null,
              title: tab ? t(tab.labelKey) : '',
              tabBarIcon: tab
                ? ({ color, focused }) => (
                    <View className="h-8 w-10 items-center justify-center">
                      <View
                        className={
                          focused
                            ? 'h-8 w-10 items-center justify-center rounded-xl bg-primary/15'
                            : 'h-8 w-10 items-center justify-center'
                        }
                      >
                        <tab.icon
                          size={focused ? 22 : 20}
                          color={color}
                          strokeWidth={focused ? 2.5 : 2}
                        />
                      </View>
                      {badge && badge.count > 0 ? (
                        /* Qo'ng'iroq badge'i bilan bir xil siljish: o'ram
                           burchagidan biroz tashqarida, halqa bilan ajraladi. */
                        <View className="absolute -right-1 -top-1">
                          <CountBadge
                            count={badge.count}
                            size="sm"
                            ring
                            tone={badge.overdue ? 'destructive' : 'primary'}
                          />
                        </View>
                      ) : null}
                    </View>
                  )
                : undefined,
            }}
          />
        );
      })}
    </Tabs>
  );
}
