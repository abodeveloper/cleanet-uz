import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Lock, ScanFace, ShieldCheck } from 'lucide-react';
import { api, queryKeys } from '@/api';
import { useTranslation } from '@/i18n';
import { appToast, getErrorMessage } from '@/lib/app-toast';
import { ConfirmDialog, InfoCallout, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { faceAuthApi } from '@/modules/face-auth';
import { useAuthStore } from '@/stores/auth-store';
import { FaceIncidentsCard } from './FaceIncidentsCard';
import {
  FACES_TAB_HREF,
  FACE_STAFF_KEY,
  FACE_STATUS_KEY,
  type FaceStaffRow,
} from './face-staff';

const STATUS_KEY = FACE_STATUS_KEY;
type StaffRow = FaceStaffRow;

/**
 * «Sozlamalar → Yuz orqali kirish»: o'chirgich va rad etilgan urinishlar.
 * Yuzlarning O'ZI alohida tabda («Xodimlar yuzlari») — ularni davomat ham
 * ishlatadi. Bu yerda faqat HOLAT: yoqishdan oldin nechta xodimning yuzi
 * kiritilmagani qadamlarda ko'rinib turadi (kiritilmagan xodim yoqilgandan
 * keyin kira olmaydi) va o'sha tabga havola beriladi.
 */
export function FaceLoginSettingsTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [confirm, setConfirm] = useState<'on' | 'off' | null>(null);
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
    queryKey: FACE_STAFF_KEY,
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

  if (status.isLoading || staff.isLoading || !status.data) {
    return <LoadingState kind="data" />;
  }

  const { engineReady, required, profiles } = status.data;
  const enrolledAt = new Map(profiles.map((p) => [p.userId, p.enrolledAt]));
  const all = staff.data ?? [];
  const missing = all.filter((u) => !enrolledAt.has(u.id));
  const enrolledCount = all.length - missing.length;
  const selfEnrolled = me ? enrolledAt.has(me.id) : false;
  // O'chirish har doim mumkin; yoqish — model bor va o'z yuzi kiritilgan bo'lsa.
  const canToggle = required || (engineReady && selfEnrolled);

  const steps = [
    {
      done: selfEnrolled,
      title: t('faceLogin.settings.steps.self'),
      hint: t('faceLogin.settings.steps.selfHint'),
      action: !selfEnrolled && engineReady ? (
          <Button type="button" size="sm" asChild>
            <Link to={FACES_TAB_HREF}>{t('faceLogin.staff.enroll')}</Link>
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
      action:
        selfEnrolled && missing.length > 0 ? (
          <Button type="button" size="sm" variant="outline" asChild>
            <Link to={FACES_TAB_HREF}>{t('settings.tabs.faces')}</Link>
          </Button>
        ) : null,
    },
    {
      done: false,
      title: t('faceLogin.settings.steps.enable'),
      hint: t('faceLogin.settings.steps.enableHint'),
      action: null,
    },
  ];

  const stepIndex = steps.findIndex((st) => !st.done);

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
                {t('faceLogin.settings.missingLocked', { count: missing.length })}{' '}
                <Link to={FACES_TAB_HREF} className="font-medium underline">
                  {t('settings.tabs.faces')}
                </Link>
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

    </div>
  );
}
