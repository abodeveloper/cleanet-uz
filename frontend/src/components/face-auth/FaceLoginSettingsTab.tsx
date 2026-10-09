import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { FaceIncidentsCard } from './FaceIncidentsCard';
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
  const [search, setSearch] = useState('');
  // «Yuz tasdiqlanmadi» xabaridan kelinganda o'sha hodisa darhol ochiladi.
  const [params, setParams] = useSearchParams();
  const openIncident = params.get('incident');
  const setOpenIncident = (id: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (id) next.set('incident', id);
        else next.delete('incident');
        return next;
      },
      { replace: true },
    );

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
    .filter((u) => !query || u.fullName.toLowerCase().includes(query))
    .sort((a, b) => rank(a) - rank(b) || a.fullName.localeCompare(b.fullName));

  // Ikki bo'lim: ish qolganlar tepada. Yoniq paytda kiritilmaganlar kira
  // olmayapti — bo'lim nuqtasi qizil.
  const groups = [
    {
      key: 'missing',
      label: t('faceLogin.staff.filterMissing'),
      dot: required ? 'bg-destructive' : 'bg-amber-500',
      rows: rows.filter((u) => !enrolledAt.has(u.id)),
    },
    {
      key: 'enrolled',
      label: t('faceLogin.staff.enrolledShort'),
      dot: 'bg-emerald-500',
      rows: rows.filter((u) => enrolledAt.has(u.id)),
    },
  ].filter((g) => g.rows.length > 0);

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
          <div className="space-y-3">
            <div className="flex items-center gap-3.5">
              <span
                className={cn(
                  'flex size-12 shrink-0 items-center justify-center rounded-2xl',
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
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-muted-foreground">
                  {t('faceLogin.settings.title')}
                </p>
                <p className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
                  <span
                    className={cn(
                      'size-2 shrink-0 rounded-full',
                      required ? 'bg-emerald-500' : 'bg-muted-foreground/40',
                    )}
                  />
                  {t(required ? 'faceLogin.settings.on' : 'faceLogin.settings.off')}
                </p>
              </div>
              <Switch
                checked={required}
                disabled={!canToggle || toggle.isPending}
                aria-label={t('faceLogin.settings.title')}
                className="scale-125"
                onCheckedChange={(next) => {
                  toggle.reset();
                  setConfirm(next ? 'on' : 'off');
                }}
              />
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {t('faceLogin.settings.description')}
            </p>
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
                      'flex gap-3 rounded-xl p-3.5',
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

          {all.length > 6 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('faceLogin.staff.search')}
                className="pl-9"
              />
            </div>
          )}

          {rows.length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-10 text-center text-sm text-muted-foreground">
              {t('faceLogin.staff.empty')}
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.key} className="space-y-1">
                <h3 className="flex items-center gap-2 px-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  <span className={cn('size-1.5 rounded-full', group.dot)} />
                  {group.label}
                  <span className="font-medium tabular-nums opacity-70">
                    {group.rows.length}
                  </span>
                </h3>
                <ul>
                  {group.rows.map((u) => {
                    const at = enrolledAt.get(u.id);
                    return (
                      <li
                        key={u.id}
                        className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-muted/50"
                      >
                        <UserAvatar
                          avatarUrl={u.avatarUrl}
                          fullName={u.fullName}
                          className="size-10 shrink-0"
                          fallbackClassName={cn(
                            'font-semibold',
                            at
                              ? 'bg-primary/15 text-primary'
                              : 'bg-muted text-muted-foreground',
                          )}
                        />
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
                            {at && (
                              <span className="hidden sm:inline">
                                {' · '}
                                {t('faceLogin.staff.enrolled', {
                                  date: formatDate(at),
                                })}
                              </span>
                            )}
                          </p>
                        </div>
                        {at ? (
                          <div className="flex shrink-0 items-center">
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
                            variant="outline"
                            className="shrink-0"
                            disabled={!engineReady}
                            onClick={() => openEnroll(u)}
                          >
                            <ScanFace className="size-4 text-primary" />
                            <span className="sm:hidden">
                              {t('faceLogin.staff.enrollShort')}
                            </span>
                            <span className="hidden sm:inline">
                              {t('faceLogin.staff.enroll')}
                            </span>
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>

      <FaceIncidentsCard openId={openIncident} onOpenChange={setOpenIncident} />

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
        'size-8 rounded-full p-0 text-muted-foreground hover:bg-muted sm:size-9',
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
