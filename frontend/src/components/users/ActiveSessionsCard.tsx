import { joinLabels } from '@/modules/text/join-text';
import { useState } from 'react';
import { LogOut, Monitor, MonitorSmartphone, Smartphone } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { LoadingState } from '@/components/common/PageHeader';
import { SectionHeader } from '@/components/common/SectionHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { cn } from '@/lib/utils';
import {
  describeSession,
  sortSessions,
  useActiveSessions,
  useRevokeAllSessions,
  useRevokeSession,
  type ActiveSession,
  type SessionsOwner,
} from '@/modules/sessions';

/** Server `last_seen_at` ni 5 daqiqada bir yozadi — shundan yaqini «hozir». */
const ACTIVE_NOW_MS = 10 * 60_000;

/**
 * «Faol qurilmalar» — kim qayerdan kirgan va uni chiqarish.
 *
 * Ikki holatda bir xil chiziladi: o'z profilida (joriy qurilma belgilanadi,
 * u chiqarilmaydi — buning uchun «Chiqish» bor) va rahbar xodim sahifasida.
 * Avval XULOSA so'z bilan («2 ta qurilmada kirilgan»), keyin ro'yxat.
 */
export function ActiveSessionsCard({
  owner,
  neverSignedIn = false,
  className,
}: {
  owner: SessionsOwner;
  /**
   * Xodim tizimga umuman kirmagan (`hasNeverSignedIn`). Bo'sh ro'yxat ikki
   * xil holatda bir xil «hech qaysi qurilmada kirilmagan» edi: umuman
   * kirmagan xodim ham, kirib hamma sessiyasi yopilgani ham.
   */
  neverSignedIn?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const query = useActiveSessions(owner);
  const revoke = useRevokeSession(owner);
  const revokeAll = useRevokeAllSessions(owner);
  const [confirmAll, setConfirmAll] = useState(false);

  const sessions = sortSessions(query.data ?? []);
  const others = sessions.filter((s) => !s.current);
  const isMe = owner.kind === 'me';

  const summary =
    sessions.length === 0
      ? t(
          isMe
            ? 'sessions.summary.none'
            : neverSignedIn
              ? 'sessions.summary.neverSignedIn'
              : 'sessions.summary.noneOpen',
        )
      : sessions.length === 1
        ? t(isMe ? 'sessions.summary.onlyThis' : 'sessions.summary.one')
        : t('sessions.summary.many', { count: sessions.length });

  const handleRevoke = (session: ActiveSession) => {
    revoke.mutate(session.id, {
      onSuccess: () => appToast.success('sessions.toast.revoked'),
      onError: appToast.fromError,
    });
  };

  const handleRevokeAll = () => {
    revokeAll.mutate(undefined, {
      onSuccess: (data) => {
        setConfirmAll(false);
        appToast.success('sessions.toast.revokedMany', { count: data.revoked });
      },
      onError: appToast.fromError,
    });
  };

  return (
    <Card className={className}>
      <SectionHeader
        icon={MonitorSmartphone}
        title={t('sessions.title')}
        description={t(isMe ? 'sessions.descriptionMe' : 'sessions.descriptionUser')}
      />
      <CardContent className="space-y-3">
        {query.isLoading ? (
          <LoadingState bare />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{summary}</p>
              {others.length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConfirmAll(true)}
                >
                  <LogOut className="size-4" />
                  {t(isMe ? 'sessions.revokeOthers' : 'sessions.revokeAll')}
                </Button>
              ) : null}
            </div>
            {sessions.length > 0 ? (
              <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
                {sessions.map((session) => (
                  <SessionRow
                    key={session.id}
                    session={session}
                    onRevoke={() => handleRevoke(session)}
                    revoking={revoke.isPending && revoke.variables === session.id}
                  />
                ))}
              </ul>
            ) : null}
          </>
        )}
      </CardContent>

      <ConfirmDialog
        open={confirmAll}
        onOpenChange={setConfirmAll}
        title={t(isMe ? 'sessions.confirmOthers.title' : 'sessions.confirmAll.title')}
        description={t(
          isMe ? 'sessions.confirmOthers.description' : 'sessions.confirmAll.description',
          { count: others.length },
        )}
        confirmLabel={t(isMe ? 'sessions.revokeOthers' : 'sessions.revokeAll')}
        onConfirm={handleRevokeAll}
        isLoading={revokeAll.isPending}
      />
    </Card>
  );
}

function SessionRow({
  session,
  onRevoke,
  revoking,
}: {
  session: ActiveSession;
  onRevoke: () => void;
  revoking: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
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
    session.ipAddress ? `IP ${session.ipAddress}` : null,
  ];

  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          session.current ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="min-w-0 break-words text-sm font-medium">
            {device.title ?? t('sessions.unknownDevice')}
          </span>
          {session.current ? (
            <Badge variant="success">{t('sessions.thisDevice')}</Badge>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground">{joinLabels(facts)}</p>
        <p className="text-xs text-muted-foreground">
          {t('sessions.signedIn', { date: formatDateTime(session.createdAt) })}
        </p>
      </div>
      {session.current ? null : (
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 text-destructive hover:text-destructive"
          onClick={onRevoke}
          disabled={revoking}
        >
          {t('sessions.revoke')}
        </Button>
      )}
    </li>
  );
}
