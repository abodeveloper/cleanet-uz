import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarCheck2,
  CalendarClock,
  MapPin,
  PartyPopper,
  Wallet,
  ScanFace,
  Smartphone,
  Tablet,
  Trash2,
} from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { ConfirmDialog, InfoCallout, LoadingState } from '@/components/common';
import { PersonCell } from '@/components/common/PersonCell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  parseMinuteOfDay,
  useAttendanceKiosks,
  useAttendanceSettings,
  useCreateAttendanceKiosk,
  useRevokeAttendanceKiosk,
  useUpdateAttendanceSettings,
  type AttendanceKiosk,
  type AttendanceRules,
} from '@/modules/attendance';
import { kioskToken } from '@/modules/attendance/api/kiosk.api';
import { useAuthStore } from '@/stores/auth-store';
import {
  AttendanceScheduleDialog,
  type AttendanceScheduleTarget,
} from './AttendanceScheduleDialog';
import { HolidayEditor } from './HolidayEditor';
import { WeekdayPicker } from './WeekdayPicker';
import { WorkshopLocationPicker } from './WorkshopLocationPicker';

const DEFAULT_RADIUS = 150;

interface FormState {
  phone: boolean;
  kiosk: boolean;
  workStart: string;
  workEnd: string;
  graceMinutes: string;
  workDays: number[];
  lat: string;
  lng: string;
  radius: string;
  holidays: AttendanceRules['holidays'];
  paysWorkDay: boolean;
}

const toForm = (r: AttendanceRules): FormState => ({
  phone: r.methods.phone,
  kiosk: r.methods.kiosk,
  workStart: formatMinuteOfDay(r.workStart),
  workEnd: formatMinuteOfDay(r.workEnd),
  graceMinutes: String(r.graceMinutes),
  workDays: r.workDays,
  lat: r.location ? String(r.location.lat) : '',
  lng: r.location ? String(r.location.lng) : '',
  radius: String(r.location?.radius ?? DEFAULT_RADIUS),
  holidays: r.holidays ?? [],
  paysWorkDay: r.paysWorkDay === true,
});

/** Xaritada belgilangan nuqta; belgilanmagan bo'lsa `null`. */
function formLocation(f: FormState): AttendanceRules['location'] {
  const lat = Number(f.lat);
  const lng = Number(f.lng);
  if (f.lat.trim() === '' || f.lng.trim() === '') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng, radius: Number(f.radius) || DEFAULT_RADIUS };
}

/** Formadan qoida; yaroqsiz bo'lsa `null` (qaror baribir serverda). */
function toRules(f: FormState): AttendanceRules | null {
  const workStart = parseMinuteOfDay(f.workStart);
  const workEnd = parseMinuteOfDay(f.workEnd);
  const grace = Number(f.graceMinutes);
  if (workStart === null || workEnd === null || !Number.isFinite(grace)) return null;
  if (f.workDays.length === 0 || (!f.phone && !f.kiosk)) return null;
  return {
    methods: { phone: f.phone, kiosk: f.kiosk },
    workStart,
    workEnd,
    graceMinutes: grace,
    workDays: f.workDays,
    location: formLocation(f),
    holidays: f.holidays,
    paysWorkDay: f.paysWorkDay,
  };
}

function Section({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: typeof MapPin;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">{title}</p>
          {hint && <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="sm:pl-12">{children}</div>
    </section>
  );
}

/**
 * «Sozlamalar → Davomat»: o'chirgich, belgilash usullari, ish jadvali, sex
 * joyi, korxonadagi qurilmalar va xodimlarning shaxsiy jadvali — BITTA
 * joyda, chunki yoqishdan oldin hammasi ko'rinib turishi kerak (yuzi
 * kiritilmagan xodim belgilay olmaydi).
 */
export function AttendanceSettingsTab() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const logout = useAuthStore((s) => s.logout);
  const { data, isLoading } = useAttendanceSettings();
  const kiosks = useAttendanceKiosks();
  const update = useUpdateAttendanceSettings();
  const createKiosk = useCreateAttendanceKiosk();
  const revokeKiosk = useRevokeAttendanceKiosk();

  // Tahrir boshlanmaguncha forma serverdagi qiymatni ko'rsatadi.
  const [draft, setDraft] = useState<FormState | null>(null);
  const [kioskName, setKioskName] = useState('');
  const [connectOpen, setConnectOpen] = useState(false);
  const [revoking, setRevoking] = useState<AttendanceKiosk | null>(null);
  const [scheduling, setScheduling] = useState<AttendanceScheduleTarget | null>(null);

  if (isLoading || !data) return <LoadingState />;

  const form = draft ?? toForm(data.rules);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setDraft({ ...form, [key]: value });
  const rules = toRules(form);
  const location = formLocation(form);
  const dirty = JSON.stringify(toForm(data.rules)) !== JSON.stringify(form);
  const withoutFace = data.staff.filter((s) => !s.hasFace && !s.schedule?.exempt);

  // Menyu bandi `/companies/branding` bayrog'iga qaraydi.
  const refreshNav = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.auth.company });

  const toggle = (enabled: boolean) =>
    update.mutate(
      { enabled },
      {
        onSuccess: () => {
          appToast.success(
            enabled ? 'attendance.settings.enabledToast' : 'attendance.settings.disabledToast',
          );
          void refreshNav();
        },
        onError: (err) => appToast.fromError(err),
      },
    );

  const save = () => {
    if (!rules) return;
    update.mutate(
      { rules },
      {
        onSuccess: () => {
          setDraft(null);
          appToast.success('attendance.settings.savedToast');
        },
        onError: (err) => appToast.fromError(err),
      },
    );
  };

  // Qurilma kaliti faqat shu javobda keladi va SHU brauzerda qoladi.
  // Rahbar hisobidan chiqiladi — planshetda uning sessiyasi qolmasin.
  const connectThisDevice = () =>
    createKiosk.mutate(kioskName.trim(), {
      onSuccess: (created) => {
        kioskToken.set(created.token);
        logout();
        navigate('/kiosk');
      },
      onError: (err) => appToast.fromError(err),
    });

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-3.5">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-2xl',
                data.enabled
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'bg-primary/10 text-primary',
              )}
            >
              <CalendarCheck2 className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-muted-foreground">
                {t('attendance.settings.title')}
              </p>
              <p className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">
                <span
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    data.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/40',
                  )}
                />
                {t(data.enabled ? 'attendance.settings.on' : 'attendance.settings.off')}
              </p>
            </div>
            <Switch
              checked={data.enabled}
              disabled={update.isPending || (!data.enabled && !data.engineReady)}
              aria-label={t('attendance.settings.title')}
              className="scale-125"
              onCheckedChange={toggle}
            />
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t('attendance.settings.description')}
          </p>
          {!data.engineReady && (
            <InfoCallout tone="warning">{t('faceLogin.settings.engineMissing')}</InfoCallout>
          )}
          {withoutFace.length > 0 && (
            <InfoCallout tone="warning">
              {t('attendance.settings.withoutFace', { count: withoutFace.length })}{' '}
              <Link to="/settings?tab=face-login" className="font-medium underline">
                {t('attendance.settings.enrollLink')}
              </Link>
            </InfoCallout>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-6 p-5 sm:p-6">
          <Section
            icon={ScanFace}
            title={t('attendance.settings.methods')}
            hint={t('attendance.settings.methodsHint')}
          >
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ['phone', Smartphone],
                  ['kiosk', Tablet],
                ] as const
              ).map(([key, Icon]) => (
                <label
                  key={key}
                  className="flex items-start gap-3 rounded-xl bg-muted/40 p-3.5"
                >
                  <Switch
                    checked={form[key]}
                    onCheckedChange={(v) => set(key, v)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 space-y-0.5">
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <Icon className="size-4" />
                      {t(`attendance.settings.method.${key}`)}
                    </span>
                    <span className="block text-xs leading-relaxed text-muted-foreground">
                      {t(`attendance.settings.method.${key}Hint`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </Section>

          <Section
            icon={CalendarClock}
            title={t('attendance.settings.schedule')}
            hint={t('attendance.settings.scheduleHint')}
          >
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
                  {t('attendance.settings.workStart')}
                  <Input
                    type="time"
                    value={form.workStart}
                    onChange={(e) => set('workStart', e.target.value)}
                  />
                </label>
                <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
                  {t('attendance.settings.workEnd')}
                  <Input
                    type="time"
                    value={form.workEnd}
                    onChange={(e) => set('workEnd', e.target.value)}
                  />
                </label>
                <label className="space-y-1.5 text-xs font-medium text-muted-foreground">
                  {t('attendance.settings.grace')}
                  <Input
                    type="number"
                    min={0}
                    max={120}
                    value={form.graceMinutes}
                    onChange={(e) => set('graceMinutes', e.target.value)}
                  />
                </label>
              </div>
              <WeekdayPicker value={form.workDays} onChange={(d) => set('workDays', d)} />
            </div>
          </Section>

          <Section
            icon={Wallet}
            title={t('attendance.pay.title')}
            hint={t('attendance.pay.hint')}
          >
            <label className="flex items-start gap-3 rounded-xl bg-muted/40 p-3.5">
              <Switch
                checked={form.paysWorkDay}
                onCheckedChange={(v) => set('paysWorkDay', v)}
                className="mt-0.5"
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block text-sm font-semibold">{t('attendance.pay.toggle')}</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  {t('attendance.pay.toggleHint')}
                </span>
              </span>
            </label>
          </Section>

          <Section
            icon={PartyPopper}
            title={t('attendance.holidays.title')}
            hint={t('attendance.holidays.hint')}
          >
            <HolidayEditor value={form.holidays} onChange={(h) => set('holidays', h)} />
          </Section>

          <Section
            icon={MapPin}
            title={t('attendance.settings.location')}
            hint={t('attendance.settings.locationHint')}
          >
            <WorkshopLocationPicker
              value={location}
              onChange={(next) =>
                setDraft({
                  ...form,
                  lat: next ? String(next.lat) : '',
                  lng: next ? String(next.lng) : '',
                  radius: String(next?.radius ?? DEFAULT_RADIUS),
                })
              }
            />
          </Section>

          <div className="flex justify-end">
            <Button
              type="button"
              disabled={!dirty || !rules || update.isPending}
              onClick={save}
            >
              {t('common.actions.save')}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-base font-semibold">{t('attendance.kiosk.settingsTitle')}</p>
              <p className="text-sm text-muted-foreground">
                {t('attendance.kiosk.settingsHint')}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!data.enabled || !form.kiosk}
              onClick={() => {
                setKioskName('');
                setConnectOpen(true);
              }}
            >
              <Tablet className="size-4" />
              {t('attendance.kiosk.connect')}
            </Button>
          </div>
          {(kiosks.data ?? []).length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
              {t('attendance.kiosk.none')}
            </p>
          ) : (
            <ul className="space-y-2">
              {(kiosks.data ?? []).map((k) => (
                <li key={k.id} className="flex items-center gap-3 rounded-xl bg-muted/40 p-3">
                  <Tablet className="size-5 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{k.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {k.lastSeenAt
                        ? t('attendance.kiosk.lastSeen', { date: formatDate(k.lastSeenAt) })
                        : t('attendance.kiosk.neverSeen')}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={t('attendance.kiosk.revoke')}
                    onClick={() => setRevoking(k)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="space-y-0.5">
            <p className="text-base font-semibold">{t('attendance.settings.staffTitle')}</p>
            <p className="text-sm text-muted-foreground">
              {t('attendance.settings.staffHint')}
            </p>
          </div>
          <ul className="divide-y divide-border/50 dark:divide-white/10">
            {data.staff.map((s) => {
              const own = s.schedule;
              return (
                <li key={s.userId} className="flex flex-wrap items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <PersonCell
                      name={s.fullName}
                      role={s.role}
                      roleLabel={labels.roles[s.role as keyof typeof labels.roles]}
                    />
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {own?.exempt
                        ? t('attendance.schedule.exemptShort')
                        : own
                          ? t('attendance.schedule.custom', {
                              start: formatMinuteOfDay(own.workStart ?? data.rules.workStart),
                              end: formatMinuteOfDay(own.workEnd ?? data.rules.workEnd),
                            })
                          : t('attendance.schedule.company')}
                      {!s.hasFace && !own?.exempt && (
                        <span className="text-amber-600 dark:text-amber-400">
                          {' · '}
                          {t('attendance.board.noFace')}
                        </span>
                      )}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setScheduling({
                        userId: s.userId,
                        fullName: s.fullName,
                        own,
                        effective: {
                          workStart: own?.workStart ?? data.rules.workStart,
                          workEnd: own?.workEnd ?? data.rules.workEnd,
                          workDays: own?.workDays ?? data.rules.workDays,
                        },
                      })
                    }
                  >
                    {t('attendance.schedule.change')}
                  </Button>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        title={t('attendance.kiosk.connectTitle')}
        description={t('attendance.kiosk.connectDescription')}
        confirmLabel={t('attendance.kiosk.connectConfirm')}
        confirmVariant="default"
        confirmDisabled={kioskName.trim().length < 2}
        isLoading={createKiosk.isPending}
        onConfirm={connectThisDevice}
      >
        <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
          {t('attendance.kiosk.name')}
          <Input
            value={kioskName}
            onChange={(e) => setKioskName(e.target.value)}
            placeholder={t('attendance.kiosk.namePlaceholder')}
            maxLength={80}
          />
        </label>
        <InfoCallout tone="warning">{t('attendance.kiosk.connectWarning')}</InfoCallout>
      </ConfirmDialog>

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={t('attendance.kiosk.revokeTitle', { name: revoking?.name ?? '' })}
        description={t('attendance.kiosk.revokeDescription')}
        confirmLabel={t('attendance.kiosk.revoke')}
        isLoading={revokeKiosk.isPending}
        onConfirm={() =>
          revoking &&
          revokeKiosk.mutate(revoking.id, {
            onSuccess: () => setRevoking(null),
            onError: (err) => appToast.fromError(err),
          })
        }
      />

      {scheduling && (
        <AttendanceScheduleDialog target={scheduling} onClose={() => setScheduling(null)} />
      )}
    </div>
  );
}
