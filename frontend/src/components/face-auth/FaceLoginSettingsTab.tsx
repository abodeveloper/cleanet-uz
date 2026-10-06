import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ScanFace, Trash2 } from 'lucide-react';
import { api, queryKeys } from '@/api';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import {
  ConfirmDialog,
  InfoCallout,
  LoadingState,
  SectionHeader,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { faceAuthApi } from '@/modules/face-auth';
import { useAuthStore } from '@/stores/auth-store';
import { FaceEnrollDialog } from './FaceEnrollDialog';

const STATUS_KEY = ['face-auth', 'status'] as const;

interface StaffRow {
  id: string;
  fullName: string;
  role: string;
}

/**
 * «Sozlamalar → Yuz orqali kirish»: o'chirgich va xodimlarning yuzlari
 * BITTA joyda — yoqishdan oldin kimning yuzi kiritilmagani ko'rinib tursin
 * (kiritilmagan xodim yoqilgandan keyin kira olmaydi).
 */
export function FaceLoginSettingsTab() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [confirm, setConfirm] = useState<'on' | 'off' | null>(null);
  const [enrollFor, setEnrollFor] = useState<StaffRow | null>(null);
  const [removeFor, setRemoveFor] = useState<StaffRow | null>(null);

  const status = useQuery({ queryKey: STATUS_KEY, queryFn: faceAuthApi.status });
  const staff = useQuery({
    queryKey: ['users', 'face-login-staff'],
    queryFn: () =>
      api
        .get<{ data: StaffRow[] }>('/users', {
          params: { isActive: 'true', limit: 100 },
        })
        .then((r) => r.data.data ?? []),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: STATUS_KEY });

  const toggle = useMutation({
    mutationFn: (required: boolean) => faceAuthApi.setRequired(required),
    onSuccess: (_data, required) => {
      setConfirm(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.auth.company });
      if (required) {
        // Yoqilishi bilan parol bilan ochilgan HAMMA sessiya yopiladi —
        // shu jumladan joriysi. Server rad etishini kutmay chiqamiz.
        appToast.success('faceLogin.settings.enabledToast');
        logout();
        navigate('/login');
        return;
      }
      appToast.success('faceLogin.settings.disabledToast');
      void refresh();
    },
  });

  const enroll = useMutation({
    mutationFn: ({ userId, photo }: { userId: string; photo: Blob }) => {
      const form = new FormData();
      form.append('photo', photo, 'face.jpg');
      form.append('consent', 'true');
      return faceAuthApi.enroll(userId, form);
    },
    onSuccess: () => {
      setEnrollFor(null);
      appToast.success('faceLogin.enroll.savedToast');
      void refresh();
    },
  });

  const remove = useMutation({
    mutationFn: (userId: string) => faceAuthApi.remove(userId),
    onSuccess: () => {
      setRemoveFor(null);
      appToast.success('faceLogin.enroll.removedToast');
      void refresh();
    },
  });

  if (status.isLoading || staff.isLoading || !status.data) {
    return <LoadingState />;
  }

  const { engineReady, required, profiles } = status.data;
  const enrolledAt = new Map(profiles.map((p) => [p.userId, p.enrolledAt]));
  const rows = staff.data ?? [];
  const missing = rows.filter((u) => !enrolledAt.has(u.id));
  const selfEnrolled = me ? enrolledAt.has(me.id) : false;
  // O'chirish har doim mumkin; yoqish — model bor va o'z yuzi kiritilgan bo'lsa.
  const canToggle = required || (engineReady && selfEnrolled);

  return (
    <div className="space-y-4">
      <Card>
        <SectionHeader
          icon={ScanFace}
          title={t('faceLogin.settings.title')}
          description={t('faceLogin.settings.description')}
          action={
            <Switch
              checked={required}
              disabled={!canToggle || toggle.isPending}
              aria-label={t('faceLogin.settings.title')}
              onCheckedChange={(next) => {
                toggle.reset();
                setConfirm(next ? 'on' : 'off');
              }}
            />
          }
        />
        <CardContent className="space-y-3">
          {!engineReady && (
            <InfoCallout tone="warning">
              {t('faceLogin.settings.engineMissing')}
            </InfoCallout>
          )}
          {engineReady && !required && !selfEnrolled && (
            <InfoCallout tone="warning">
              {t('faceLogin.settings.selfFirst')}
            </InfoCallout>
          )}
          {missing.length > 0 && (
            <InfoCallout tone={required ? 'warning' : 'info'}>
              {t(
                required
                  ? 'faceLogin.settings.missingLocked'
                  : 'faceLogin.settings.missingWillLock',
                { count: missing.length },
              )}
            </InfoCallout>
          )}
          <InfoCallout>{t('faceLogin.settings.privacy')}</InfoCallout>
        </CardContent>
      </Card>

      <Card>
        <SectionHeader
          icon={ScanFace}
          title={t('faceLogin.staff.title')}
          description={t('faceLogin.staff.description', {
            enrolled: rows.length - missing.length,
            total: rows.length,
          })}
        />
        <CardContent>
          <ul className="divide-y">
            {rows.map((u) => {
              const at = enrolledAt.get(u.id);
              return (
                <li
                  key={u.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {u.fullName}
                      {u.id === me?.id && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          {t('faceLogin.staff.you')}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {labels.roles[u.role] ?? u.role}
                    </p>
                  </div>
                  {at ? (
                    <Badge variant="success">
                      {t('faceLogin.staff.enrolled', { date: formatDate(at) })}
                    </Badge>
                  ) : (
                    <Badge variant={required ? 'danger' : 'muted'}>
                      {t('faceLogin.staff.notEnrolled')}
                    </Badge>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={at ? 'outline' : 'default'}
                    disabled={!engineReady}
                    onClick={() => {
                      enroll.reset();
                      setEnrollFor(u);
                    }}
                  >
                    {t(at ? 'faceLogin.staff.replace' : 'faceLogin.staff.enroll')}
                  </Button>
                  {at && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={t('faceLogin.staff.remove')}
                      onClick={() => {
                        remove.reset();
                        setRemoveFor(u);
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {confirm && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setConfirm(null)}
          title={t(
            confirm === 'on'
              ? 'faceLogin.settings.confirmOnTitle'
              : 'faceLogin.settings.confirmOffTitle',
          )}
          description={
            confirm === 'on'
              ? t(
                  missing.length > 0
                    ? 'faceLogin.settings.confirmOnMissing'
                    : 'faceLogin.settings.confirmOn',
                  { count: missing.length },
                )
              : t('faceLogin.settings.confirmOff')
          }
          confirmLabel={t(
            confirm === 'on'
              ? 'faceLogin.settings.confirmOnAction'
              : 'faceLogin.settings.confirmOffAction',
          )}
          confirmVariant={confirm === 'on' ? 'default' : 'destructive'}
          isLoading={toggle.isPending}
          error={toggle.error ? getErrorMessage(toggle.error) : null}
          onConfirm={() => toggle.mutate(confirm === 'on')}
        />
      )}

      {enrollFor && (
        <FaceEnrollDialog
          userName={enrollFor.fullName}
          replacing={enrolledAt.has(enrollFor.id)}
          isPending={enroll.isPending}
          error={enroll.error}
          onSubmit={(photo) => enroll.mutate({ userId: enrollFor.id, photo })}
          onClose={() => setEnrollFor(null)}
        />
      )}

      {removeFor && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setRemoveFor(null)}
          title={t('faceLogin.staff.removeTitle')}
          description={t(
            required
              ? 'faceLogin.staff.removeLocked'
              : 'faceLogin.staff.removeDescription',
            { name: removeFor.fullName },
          )}
          confirmLabel={t('faceLogin.staff.remove')}
          isLoading={remove.isPending}
          error={remove.error ? getErrorMessage(remove.error) : null}
          onConfirm={() => remove.mutate(removeFor.id)}
        />
      )}
    </div>
  );
}
