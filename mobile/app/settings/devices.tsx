import { LogOut, Monitor, MonitorSmartphone, Smartphone } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  describeSession,
  sortSessions,
  useActiveSessions,
  useRevokeAllSessions,
  useRevokeSession,
  type ActiveSession,
} from '@/modules/sessions';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ConfirmSheet,
  Divider,
  Screen,
  ScreenHeader,
  SkeletonList,
  Text,
  appToast,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

const OWNER = { kind: 'me' } as const;

/** Server `last_seen_at` ni 5 daqiqada bir yozadi — shundan yaqini «hozir». */
const ACTIVE_NOW_MS = 10 * 60_000;

/**
 * Faol qurilmalar — web «Sozlamalar → Qurilmalar» bilan bir xil ma'lumot.
 * Joriy qurilma chiqarilmaydi (buning uchun «Chiqish» bor).
 */
export default function DevicesSettingsScreen() {
  const { t } = useTranslation();
  const query = useActiveSessions(OWNER);
  const revoke = useRevokeSession(OWNER);
  const revokeAll = useRevokeAllSessions(OWNER);
  const [confirmAll, setConfirmAll] = useState(false);

  const sessions = sortSessions(query.data ?? []);
  const others = sessions.filter((s) => !s.current);
  const summary =
    sessions.length <= 1
      ? t('sessions.summary.onlyThis')
      : t('sessions.summary.many', { count: sessions.length });

  return (
    <>
      <ScreenHeader
        title={t('sessions.title')}
        subtitle={t('sessions.descriptionMe')}
      />
      <Screen
        footer={
          others.length > 0 ? (
            <Button
              label={t('sessions.revokeOthers')}
              icon={LogOut}
              variant="outline"
              size="lg"
              fullWidth
              onPress={() => setConfirmAll(true)}
            />
          ) : undefined
        }
      >
        {query.isLoading ? (
          <SkeletonList count={2} />
        ) : (
          <Card>
            <CardHeader icon={MonitorSmartphone} title={summary} />
            {sessions.map((session, index) => (
              <View key={session.id}>
                {index > 0 ? <Divider /> : null}
                <SessionRow
                  session={session}
                  revoking={revoke.isPending && revoke.variables === session.id}
                  onRevoke={() =>
                    revoke.mutate(session.id, {
                      onSuccess: () => appToast.success('sessions.toast.revoked'),
                      onError: appToast.fromError,
                    })
                  }
                />
              </View>
            ))}
          </Card>
        )}
      </Screen>

      <ConfirmSheet
        visible={confirmAll}
        onClose={() => setConfirmAll(false)}
        title={t('sessions.confirmOthers.title')}
        description={t('sessions.confirmOthers.description', {
          count: others.length,
        })}
        confirmLabel={t('sessions.revokeOthers')}
        destructive
        loading={revokeAll.isPending}
        onConfirm={() =>
          revokeAll.mutate(undefined, {
            onSuccess: (data) => {
              setConfirmAll(false);
              appToast.success('sessions.toast.revokedMany', {
                count: data.revoked,
              });
            },
            onError: appToast.fromError,
          })
        }
      />
    </>
  );
}

function SessionRow({
  session,
  revoking,
  onRevoke,
}: {
  session: ActiveSession;
  revoking: boolean;
  onRevoke: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const colors = useThemeColors();
  const device = describeSession(session);
  const Icon = device.kind === 'phone' ? Smartphone : Monitor;
  const activeNow =
    session.current ||
    Date.now() - new Date(session.lastSeenAt).getTime() < ACTIVE_NOW_MS;
  const facts = [
    t(device.app ? 'sessions.via.app' : 'sessions.via.browser'),
    activeNow
      ? t('sessions.activeNow')
      : t('sessions.lastSeen', { date: formatDateTime(session.lastSeenAt) }),
  ].join(' · ');

  return (
    <View className="flex-row items-center gap-3 py-3">
      <Icon
        size={20}
        color={session.current ? colors.primary : colors.mutedForeground}
      />
      <View className="flex-1 gap-0.5">
        <View className="flex-row flex-wrap items-center gap-2">
          <Text variant="label" numberOfLines={1}>
            {device.title ?? t('sessions.unknownDevice')}
          </Text>
          {session.current ? (
            <Badge label={t('sessions.thisDevice')} tone="success" />
          ) : null}
        </View>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {facts}
        </Text>
        <Text variant="caption" tone="muted" numberOfLines={1}>
          {t('sessions.signedIn', { date: formatDateTime(session.createdAt) })}
        </Text>
      </View>
      {session.current ? null : (
        <Button
          label={t('sessions.revoke')}
          variant="ghost"
          size="sm"
          loading={revoking}
          onPress={onRevoke}
        />
      )}
    </View>
  );
}
