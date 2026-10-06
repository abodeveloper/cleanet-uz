import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Eye,
  Lock,
  RefreshCw,
  ScanFace,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, queryKeys } from '@/api';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import {
  ConfirmDialog,
  FilterCountChips,
  InfoCallout,
  LoadingState,
  UserAvatar,
} from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { faceAuthApi } from '@/modules/face-auth';
import { useAuthStore } from '@/stores/auth-store';
import { FaceEnrollDialog } from './FaceEnrollDialog';
import { FacePhotoLightbox } from './FacePhotoLightbox';

const STATUS_KEY = ['face-auth', 'status'] as const;

interface StaffRow {
  id: string;
  fullName: string;
  role: string;
  avatarUrl?: string | null;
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
  const [viewFor, setViewFor] = useState<StaffRow | null>(null);
  const closeView = useCallback(() => setViewFor(null), []);
  const [filter, setFilter] = useState<'all' | 'missing'>('all');
  const [search, setSearch] = useState('');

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
  const hasPhoto = new Set(
    profiles.filter((p) => p.hasPhoto).map((p) => p.userId),
  );
  const all = staff.data ?? [];
  const missing = all.filter((u) => !enrolledAt.has(u.id));
  const enrolledCount = all.length - missing.length;
  const self = all.find((u) => u.id === me?.id) ?? null;
  const selfEnrolled = me ? enrolledAt.has(me.id) : false;
  // O'chirish har doim mumkin; yoqish — model bor va o'z yuzi kiritilgan bo'lsa.
  const canToggle = required || (engineReady && selfEnrolled);

  // O'zi tepada, keyin yuzi kiritilmaganlar — ish qolgan qatorlar ko'rinsin.
  const rank = (u: StaffRow) =>
    u.id === me?.id ? 0 : enrolledAt.has(u.id) ? 2 : 1;
  const query = search.trim().toLowerCase();
  const rows = all
    .filter((u) => (filter === 'missing' ? !enrolledAt.has(u.id) : true))
    .filter((u) => !query || u.fullName.toLowerCase().includes(query))
    .sort((a, b) => rank(a) - rank(b) || a.fullName.localeCompare(b.fullName));

  const openEnroll = (u: StaffRow) => {
    enroll.reset();
    setEnrollFor(u);
  };

  const steps = [
    {
      done: selfEnrolled,
      title: t('faceLogin.settings.steps.self'),
      hint: t('faceLogin.settings.steps.selfHint'),
      action:
        !selfEnrolled && self && engineReady ? (
          <Button type="button" size="sm" onClick={() => openEnroll(self)}>
            {t('faceLogin.staff.enroll')}
          </Button>
        ) : null,
    },
    {
      done: all.length > 0 && missing.length === 0,
      title: t('faceLogin.settings.steps.staff'),
      hint: t('faceLogin.settings.steps.staffHint', {
        enrolled: enrolledCount,
        total: all.length,
      }),
      action: null,
    },
    {
      done: false,
      title: t('faceLogin.settings.steps.enable'),
      hint: t('faceLogin.settings.steps.enableHint'),
      action: null,
    },
  ];

  const stepIndex = steps.findIndex((st) => !st.done);
  const percent = all.length ? (enrolledCount / all.length) * 100 : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-xl',
                required
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'bg-primary/10 text-primary',
              )}
            >
              {required ? (
                <ShieldCheck className="size-6" />
              ) : (
                <ScanFace className="size-6" />
              )}
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-medium text-muted-foreground">
                {t('faceLogin.settings.title')}
              </p>
              <p className="text-2xl font-bold tracking-tight">
                {t(required ? 'faceLogin.settings.on' : 'faceLogin.settings.off')}
              </p>
              <p className="text-sm text-muted-foreground">
                {t('faceLogin.settings.description')}
              </p>
            </div>
            <Switch
              checked={required}
              disabled={!canToggle || toggle.isPending}
              aria-label={t('faceLogin.settings.title')}
              className="mt-1.5"
              onCheckedChange={(next) => {
                toggle.reset();
                setConfirm(next ? 'on' : 'off');
              }}
            />
          </div>

          {!engineReady && (
            <InfoCallout tone="warning">
              {t('faceLogin.settings.engineMissing')}
            </InfoCallout>
          )}

          {required ? (
            missing.length > 0 && (
              <InfoCallout tone="warning">
                {t('faceLogin.settings.missingLocked', { count: missing.length })}
              </InfoCallout>
            )
          ) : (
            <ol className="grid gap-2 sm:grid-cols-3">
              {steps.map((step, i) => {
                const current = i === stepIndex;
                return (
                  <li
                    key={step.title}
                    className={cn(
                      'flex gap-3 rounded-xl p-3.5 sm:flex-col sm:p-4',
                      current ? 'bg-primary/[0.07]' : 'bg-muted/40',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold',
                        step.done
                          ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : current
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-background text-muted-foreground',
                      )}
                    >
                      {step.done ? <Check className="size-4" /> : i + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p
                        className={cn(
                          'text-sm font-semibold',
                          !step.done && !current && 'text-muted-foreground',
                        )}
                      >
                        {step.title}
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {step.hint}
                      </p>
                      {step.action && <div className="pt-1.5">{step.action}</div>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" />
            {t('faceLogin.settings.privacy')}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0 space-y-0.5">
                <p className="text-base font-semibold">
                  {t('faceLogin.staff.title')}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t(
                    missing.length > 0
                      ? 'faceLogin.staff.left'
                      : 'faceLogin.staff.allEnrolled',
                    { count: missing.length },
                  )}
                </p>
              </div>
              <p className="shrink-0 text-2xl font-bold tabular-nums tracking-tight">
                {enrolledCount}
                <span className="text-muted-foreground/60"> / {all.length}</span>
              </p>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={all.length}
              aria-valuenow={enrolledCount}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-500"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <FilterCountChips
              items={[
                { value: 'all', label: t('faceLogin.staff.filterAll'), count: all.length },
                {
                  value: 'missing',
                  label: t('faceLogin.staff.filterMissing'),
                  count: missing.length,
                },
              ]}
              activeValue={filter}
              onSelect={(v) => setFilter(v as 'all' | 'missing')}
            />
            {all.length > 6 && (
              <div className="relative sm:w-56">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('faceLogin.staff.search')}
                  className="pl-9"
                />
              </div>
            )}
          </div>

          {rows.length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
              {t(
                filter === 'missing' && !query
                  ? 'faceLogin.staff.allEnrolled'
                  : 'faceLogin.staff.empty',
              )}
            </p>
          ) : (
            <ul className="space-y-1.5">
              {rows.map((u) => {
                const at = enrolledAt.get(u.id);
                return (
                  <li
                    key={u.id}
                    className="flex flex-col gap-3 rounded-xl bg-muted/40 p-3 transition-colors hover:bg-muted/70 sm:flex-row sm:items-center sm:px-4"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span className="relative shrink-0">
                        <UserAvatar
                          avatarUrl={u.avatarUrl}
                          fullName={u.fullName}
                          className="size-10"
                        />
                        {at && (
                          <span className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-white ring-2 ring-card">
                            <Check className="size-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-sm font-semibold">
                          <span className="truncate">{u.fullName}</span>
                          {u.id === me?.id && (
                            <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-px text-[11px] font-medium text-primary">
                              {t('faceLogin.staff.you')}
                            </span>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {labels.roles[u.role] ?? u.role}
                          {' · '}
                          <span
                            className={cn(
                              at
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : required && 'font-medium text-destructive',
                            )}
                          >
                            {at
                              ? t('faceLogin.staff.enrolled', { date: formatDate(at) })
                              : t('faceLogin.staff.notEnrolled')}
                          </span>
                        </p>
                      </div>
                    </div>
                    {at ? (
                      <div className="flex items-center justify-end gap-1 sm:shrink-0">
                        {hasPhoto.has(u.id) && (
                          <RowIconButton
                            label={t('faceLogin.staff.view')}
                            onClick={() => setViewFor(u)}
                          >
                            <Eye className="size-4" />
                          </RowIconButton>
                        )}
                        <RowIconButton
                          label={t('faceLogin.staff.replace')}
                          disabled={!engineReady}
                          onClick={() => openEnroll(u)}
                        >
                          <RefreshCw className="size-4" />
                        </RowIconButton>
                        <RowIconButton
                          label={t('faceLogin.staff.remove')}
                          danger
                          onClick={() => {
                            remove.reset();
                            setRemoveFor(u);
                          }}
                        >
                          <Trash2 className="size-4" />
                        </RowIconButton>
                      </div>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        className="w-full sm:w-auto sm:shrink-0"
                        disabled={!engineReady}
                        onClick={() => openEnroll(u)}
                      >
                        <ScanFace className="size-4" />
                        {t('faceLogin.staff.enroll')}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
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

      {viewFor && (
        <FacePhotoLightbox
          userId={viewFor.id}
          userName={viewFor.fullName}
          onClose={closeView}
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

/** Qatordagi ixcham amal — nomi `title` va ekran o'quvchisi uchun. */
function RowIconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className={cn(
        'size-9 rounded-lg p-0 text-muted-foreground hover:bg-background',
        danger ? 'hover:text-destructive' : 'hover:text-foreground',
      )}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
