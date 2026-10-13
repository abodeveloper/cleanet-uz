import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  CalendarDays,
  Check,
  ChevronDown,
  Eye,
  RefreshCw,
  Clock,
  MapPin,
  Pencil,
  ScanFace,
  Smartphone,
  Tablet,
  Trash2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/api';
import { appToast } from '@/lib/app-toast';
import { ConfirmDialog, InfoCallout, LoadingState, UserAvatar } from '@/components/common';
import { PersonCell } from '@/components/common/PersonCell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  hasOwnHours,
  parseMinuteOfDay,
  useAttendanceKiosks,
  useAttendanceSettings,
  useRevokeAttendanceKiosk,
  useUpdateAttendanceSettings,
  type AttendanceKiosk,
  type AttendanceRules,
} from '@/modules/attendance';
import {
  AttendanceScheduleDialog,
  type AttendanceScheduleTarget,
} from './AttendanceScheduleDialog';
import { HolidayEditor } from './HolidayEditor';
import { KioskPairingDialog } from './KioskPairingDialog';
import { useStaffFace } from '@/components/face-auth/useStaffFace';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
  repeatMinutes: string;
  locationStrict: boolean;
  locationFreeRoles: string[];
}

/** Server ro'yxati bilan bir xil (`ATTENDANCE_LOCATION_ROLES`) — rahbardan davomat so'ralmaydi. */
const LOCATION_ROLES = [
  'manager',
  'operator',
  'cashier',
  'washer',
  'packager',
  'driver',
  'on_site_washer',
] as const;

/** Server defaulti bilan bir xil (`ATTENDANCE_DEFAULTS.repeatMinutes`). */
const DEFAULT_REPEAT_MINUTES = 30;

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
  repeatMinutes: String(r.repeatMinutes ?? DEFAULT_REPEAT_MINUTES),
  locationStrict: r.locationMode !== 'review',
  locationFreeRoles: r.locationFreeRoles ?? [],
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
  const repeat = Number(f.repeatMinutes);
  if (workStart === null || workEnd === null || !Number.isFinite(grace)) return null;
  if (!Number.isFinite(repeat) || repeat < 1) return null;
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
    repeatMinutes: repeat,
    locationMode: f.locationStrict ? 'strict' : 'review',
    locationFreeRoles: f.locationFreeRoles,
  };
}

/** Sozlamalar ro'yxatining bir qatori: chapda nima va nega, o'ngda boshqaruv. */
function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 py-5 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-8">
      <div className="min-w-0">
        <p className="text-sm font-semibold">{title}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Tanlanadigan katta tugma (belgilash usuli). */
function MethodToggle({
  icon: Icon,
  title,
  hint,
  checked,
  onChange,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex items-start gap-3 rounded-xl p-3.5 text-left ring-1 transition',
        checked ? 'bg-primary/[0.07] ring-primary/40' : 'bg-muted/40 ring-transparent hover:bg-muted/70',
      )}
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg transition',
          checked ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground',
        )}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 text-sm font-semibold">
          {title}
          <span
            className={cn(
              'flex size-5 items-center justify-center rounded-full ring-1',
              checked ? 'bg-primary text-primary-foreground ring-primary' : 'ring-border',
            )}
          >
            {checked && <Check className="size-3" strokeWidth={3} />}
          </span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{hint}</span>
      </span>
    </button>
  );
}

/** Qurilma «hozir ishlayapti»mi — so'nggi 15 daqiqada murojaat qilgan bo'lsa. */
const KIOSK_ONLINE_MS = 15 * 60_000;

/**
 * «Sozlamalar → Davomat». To'rt blok, hammasi bitta joyda — yoqishdan oldin
 * nima yetishmayotgani ko'rinsin:
 * 1. holat va o'chirgich (+ hozirgi sozlama bitta qatorda);
 * 2. qoidalar — chapda nima va nega, o'ngda boshqaruv; saqlash tugmasi
 *    faqat o'zgarish bo'lganda pastda yopishib turadi;
 * 3. korxonadagi qurilmalar — holati bilan, bo'sh bo'lsa qanday ulash;
 * 4. xodimlar — jadval: kim, qaysi jadval, yuzi bormi, o'zgartirish.
 *
 * Avvalgi ko'rinish bir-biriga yopishgan bo'limlar va ustunsiz ro'yxat edi —
 * foydalanuvchi «xunuk» degan.
 */
export function AttendanceSettingsTab() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDate } = useFormatDate();
  const queryClient = useQueryClient();
  const { data, isLoading } = useAttendanceSettings();
  const kiosks = useAttendanceKiosks();
  const update = useUpdateAttendanceSettings();
  const revokeKiosk = useRevokeAttendanceKiosk();

  // Tahrir boshlanmaguncha forma serverdagi qiymatni ko'rsatadi.
  const [draft, setDraft] = useState<FormState | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const face = useStaffFace();
  const faceOf = (s: { userId: string; fullName: string }) => ({
    id: s.userId,
    fullName: s.fullName,
  });
  const [pairingKiosk, setPairingKiosk] = useState<AttendanceKiosk | null>(null);
  const [revoking, setRevoking] = useState<AttendanceKiosk | null>(null);
  const [scheduling, setScheduling] = useState<AttendanceScheduleTarget | null>(null);
  // Qurilma holati sahifa ochilgan payt bo'yicha (render ichida soat o'qilmaydi).
  const [now] = useState(() => Date.now());

  if (isLoading || !data) return <LoadingState />;

  const form = draft ?? toForm(data.rules);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setDraft({ ...form, [key]: value });
  const rules = toRules(form);
  const location = formLocation(form);
  const dirty = JSON.stringify(toForm(data.rules)) !== JSON.stringify(form);
  const tracked = data.staff.filter((s) => !s.schedule?.exempt);
  const withoutFace = tracked.filter((s) => !s.hasFace);
  const custom = data.staff.filter(
    (s) => !s.schedule?.exempt && hasOwnHours(s.schedule),
  ).length;
  // Joy faqat telefonda va sex nuqtasi belgilangan bo'lsa tekshiriladi.
  const locationApplies = data.rules.methods.phone && Boolean(data.rules.location);
  const exempt = data.staff.length - tracked.length;
  const kioskList = kiosks.data ?? [];

  const daysText = (days: number[]) => days.map((d) => t(`attendance.weekdays.${d}`)).join(', ');
  const summary: { icon: LucideIcon; label: string; value: string }[] = [
    {
      icon: ScanFace,
      label: t('attendance.settings.summary.methods'),
      value: [
        data.rules.methods.phone && t('attendance.settings.summary.phone'),
        data.rules.methods.kiosk && t('attendance.settings.summary.kiosk'),
      ]
        .filter(Boolean)
        .join(', '),
    },
    {
      icon: Clock,
      label: t('attendance.settings.summary.hours'),
      value: `${formatMinuteOfDay(data.rules.workStart)}–${formatMinuteOfDay(data.rules.workEnd)}`,
    },
    {
      icon: CalendarDays,
      label: t('attendance.settings.summary.days'),
      value: daysText(data.rules.workDays),
    },
    {
      icon: MapPin,
      label: t('attendance.settings.summary.location'),
      value: data.rules.location
        ? t('attendance.settings.summary.radius', { meters: data.rules.location.radius })
        : t('attendance.settings.summary.notSet'),
    },
  ];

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

  const scheduleLabel = (s: (typeof data.staff)[number]) => {
    const own = s.schedule;
    if (own?.exempt) return { text: t('attendance.schedule.exemptShort'), tone: 'muted' as const };
    if (hasOwnHours(own) && own) {
      return {
        text: `${formatMinuteOfDay(own.workStart ?? data.rules.workStart)}–${formatMinuteOfDay(own.workEnd ?? data.rules.workEnd)}`,
        sub: own.workDays ? daysText(own.workDays) : null,
        tone: 'custom' as const,
      };
    }
    return { text: t('attendance.schedule.companyShort'), tone: 'default' as const };
  };

  return (
    <div className="space-y-4 pb-20">
      {/* 1. Holat */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span
              className={cn(
                'flex size-12 shrink-0 items-center justify-center rounded-xl',
                data.enabled
                  ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'bg-primary/10 text-primary',
              )}
            >
              <CalendarCheck2 className="size-6" />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex items-center gap-2 text-xl font-bold tracking-tight">
                {t('attendance.settings.title')}
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                    data.enabled
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                      : 'bg-muted text-muted-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'size-1.5 rounded-full',
                      data.enabled ? 'bg-emerald-500' : 'bg-muted-foreground/50',
                    )}
                  />
                  {t(data.enabled ? 'attendance.settings.on' : 'attendance.settings.off')}
                </span>
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {t('attendance.settings.description')}
              </p>
              {data.enabled && (
                // Hozirgi sozlama — har biri alohida chip: nuqta bilan
                // ulangan bitta qatorda nima qayerda tugashi bilinmasdi.
                <ul className="flex flex-wrap gap-1.5 pt-2">
                  {summary.map((item) => (
                    <li
                      key={item.label}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1 text-xs"
                    >
                      <item.icon className="size-3.5 text-muted-foreground" />
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className="font-semibold">{item.value}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <Switch
              checked={data.enabled}
              disabled={update.isPending || (!data.enabled && !data.engineReady)}
              aria-label={t('attendance.settings.title')}
              onCheckedChange={toggle}
            />
          </div>
          {!data.engineReady && (
            <InfoCallout tone="warning">{t('faceLogin.settings.engineMissing')}</InfoCallout>
          )}
          {withoutFace.length > 0 && (
            <InfoCallout tone="warning" compact>
              {t('attendance.settings.withoutFace', { count: withoutFace.length })}{' '}
              <Link to="/settings?tab=faces" className="font-medium underline">
                {t('attendance.settings.enrollLink')}
              </Link>
            </InfoCallout>
          )}
        </CardContent>
      </Card>

      {/* 2. Qoidalar */}
      <Card>
        <CardContent className="p-5 sm:p-6">
          <p className="mb-5 text-base font-semibold">{t('attendance.settings.rulesTitle')}</p>
          <div className="divide-y divide-border/60 dark:divide-white/10">
            <Row title={t('attendance.settings.methods')} hint={t('attendance.settings.methodsHint')}>
              <div className="grid gap-2 sm:grid-cols-2">
                <MethodToggle
                  icon={Smartphone}
                  title={t('attendance.settings.method.phone')}
                  hint={t('attendance.settings.method.phoneHint')}
                  checked={form.phone}
                  onChange={(v) => set('phone', v)}
                />
                <MethodToggle
                  icon={Tablet}
                  title={t('attendance.settings.method.kiosk')}
                  hint={t('attendance.settings.method.kioskHint')}
                  checked={form.kiosk}
                  onChange={(v) => set('kiosk', v)}
                />
              </div>
            </Row>

            {form.kiosk && (
              <Row
                title={t('attendance.settings.repeat')}
                hint={t('attendance.settings.repeatHint')}
              >
                <label className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <Input
                    type="number"
                    min={1}
                    max={240}
                    value={form.repeatMinutes}
                    onChange={(e) => set('repeatMinutes', e.target.value)}
                    className="w-28"
                  />
                  {t('attendance.settings.repeatUnit')}
                </label>
              </Row>
            )}

            <Row title={t('attendance.settings.schedule')} hint={t('attendance.settings.scheduleHint')}>
              <div className="space-y-3">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    {t('attendance.settings.workStart')}
                    <Input
                      type="time"
                      value={form.workStart}
                      onChange={(e) => set('workStart', e.target.value)}
                      className="w-32"
                    />
                  </label>
                  <span className="pb-2.5 text-muted-foreground">—</span>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    {t('attendance.settings.workEnd')}
                    <Input
                      type="time"
                      value={form.workEnd}
                      onChange={(e) => set('workEnd', e.target.value)}
                      className="w-32"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    {t('attendance.settings.grace')}
                    <Input
                      type="number"
                      min={0}
                      max={120}
                      value={form.graceMinutes}
                      onChange={(e) => set('graceMinutes', e.target.value)}
                      className="w-28"
                    />
                  </label>
                </div>
                <WeekdayPicker value={form.workDays} onChange={(d) => set('workDays', d)} />
              </div>
            </Row>

            <Row title={t('attendance.holidays.title')} hint={t('attendance.holidays.hint')}>
              <HolidayEditor value={form.holidays} onChange={(h) => set('holidays', h)} />
            </Row>

            <Row title={t('attendance.settings.location')} hint={t('attendance.settings.locationHint')}>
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
              {location && (
                <label className="mt-3 flex items-start gap-3 rounded-xl bg-muted/40 p-3.5">
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block text-sm font-semibold">
                      {t('attendance.settings.locationStrict')}
                    </span>
                    <span className="block text-xs leading-relaxed text-muted-foreground">
                      {t(
                        form.locationStrict
                          ? 'attendance.settings.locationStrictOn'
                          : 'attendance.settings.locationStrictOff',
                      )}
                    </span>
                  </span>
                  <Switch
                    checked={form.locationStrict}
                    onCheckedChange={(v) => set('locationStrict', v)}
                  />
                </label>
              )}
              {location && (
                <div className="mt-3 space-y-2 rounded-xl bg-muted/40 p-3.5">
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">
                      {t('attendance.settings.locationFree')}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {t(
                        form.locationFreeRoles.length
                          ? 'attendance.settings.locationFreeSome'
                          : 'attendance.settings.locationFreeNone',
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {LOCATION_ROLES.map((role) => {
                      const on = form.locationFreeRoles.includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            set(
                              'locationFreeRoles',
                              on
                                ? form.locationFreeRoles.filter((x) => x !== role)
                                : [...form.locationFreeRoles, role],
                            )
                          }
                          className={cn(
                            'h-9 rounded-lg px-3 text-sm font-medium transition',
                            on
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-background text-muted-foreground hover:bg-background/70',
                          )}
                        >
                          {labels.roles[role as keyof typeof labels.roles]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </Row>

            <Row title={t('attendance.pay.title')} hint={t('attendance.pay.hint')}>
              <label className="flex items-start gap-3 rounded-xl bg-muted/40 p-3.5">
                <span className="min-w-0 flex-1 space-y-0.5">
                  <span className="block text-sm font-semibold">{t('attendance.pay.toggle')}</span>
                  <span className="block text-xs leading-relaxed text-muted-foreground">
                    {t('attendance.pay.toggleHint')}
                  </span>
                </span>
                <Switch
                  checked={form.paysWorkDay}
                  onCheckedChange={(v) => set('paysWorkDay', v)}
                />
              </label>
            </Row>
          </div>
        </CardContent>
      </Card>

      {/* 3. Qurilmalar */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="text-base font-semibold">{t('attendance.kiosk.settingsTitle')}</p>
              <p className="text-sm text-muted-foreground">{t('attendance.kiosk.settingsHint')}</p>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={!data.enabled || !form.kiosk}
              onClick={() => setConnectOpen(true)}
            >
              <Tablet className="size-4" />
              {t('attendance.kiosk.connect')}
            </Button>
          </div>
          {kioskList.length === 0 ? (
            <ol className="grid gap-2 sm:grid-cols-3">
              {(['one', 'two', 'three'] as const).map((step, i) => (
                <li key={step} className="flex gap-3 rounded-xl bg-muted/40 p-3.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-sm font-semibold text-muted-foreground">
                    {i + 1}
                  </span>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {t(`attendance.kiosk.steps.${step}`)}
                  </p>
                </li>
              ))}
            </ol>
          ) : (
            <ul className="divide-y divide-border/60 rounded-xl ring-1 ring-border/60 dark:divide-white/10">
              {kioskList.map((k) => {
                const online =
                  k.lastSeenAt != null && now - new Date(k.lastSeenAt).getTime() < KIOSK_ONLINE_MS;
                return (
                  <li key={k.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Tablet className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{k.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {k.paired === false
                          ? t('attendance.kiosk.pair.pendingRow')
                          : k.lastSeenAt
                            ? t('attendance.kiosk.lastSeen', { date: formatDate(k.lastSeenAt) })
                            : t('attendance.kiosk.neverSeen')}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                        online
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <span className={cn('size-1.5 rounded-full', online ? 'bg-emerald-500' : 'bg-muted-foreground/50')} />
                      {t(
                        k.paired === false
                          ? 'attendance.kiosk.pair.pending'
                          : online
                            ? 'attendance.kiosk.online'
                            : 'attendance.kiosk.offline',
                      )}
                    </span>
                    {k.paired === false && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setPairingKiosk(k)}
                      >
                        {t('attendance.kiosk.pair.showCode')}
                      </Button>
                    )}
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
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* 4. Xodimlar */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="space-y-0.5">
            <p className="text-base font-semibold">{t('attendance.settings.staffTitle')}</p>
            <p className="text-sm text-muted-foreground">
              {[
                t('attendance.settings.staffCount', { count: tracked.length }),
                custom > 0 && t('attendance.settings.staffCustom', { count: custom }),
                exempt > 0 && t('attendance.settings.staffExempt', { count: exempt }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('attendance.columns.employee')}</TableHead>
                <TableHead>{t('attendance.settings.columns.schedule')}</TableHead>
                {locationApplies && (
                  <TableHead>{t('attendance.schedule.locationColumn')}</TableHead>
                )}
                <TableHead>{t('attendance.settings.columns.face')}</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...data.staff]
                // Ish qolganlar tepada: yuzi yo'q, keyin qolganlar.
                .sort(
                  (a, b) =>
                    Number(a.hasFace || a.schedule?.exempt === true) -
                      Number(b.hasFace || b.schedule?.exempt === true) ||
                    a.fullName.localeCompare(b.fullName),
                )
                .map((s) => {
                  const own = s.schedule;
                  const sch = scheduleLabel(s);
                  return (
                    <TableRow key={s.userId}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <UserAvatar avatarUrl={s.avatarUrl} fullName={s.fullName} className="size-9" />
                          <PersonCell
                            name={s.fullName}
                            role={s.role}
                            roleLabel={labels.roles[s.role as keyof typeof labels.roles]}
                          />
                        </div>
                      </TableCell>
                      <TableCell>
                        <p
                          className={cn(
                            'text-sm',
                            sch.tone === 'custom'
                              ? 'font-semibold tabular-nums'
                              : 'text-muted-foreground',
                          )}
                        >
                          {sch.text}
                        </p>
                        {sch.tone === 'custom' && sch.sub && (
                          <p className="text-xs text-muted-foreground">{sch.sub}</p>
                        )}
                      </TableCell>
                      {locationApplies && (
                        <TableCell>
                          {own?.exempt ? (
                            <span className="text-sm text-muted-foreground">—</span>
                          ) : (
                            <>
                              <p
                                className={cn(
                                  'text-sm',
                                  s.locationChecked === false && 'text-muted-foreground',
                                )}
                              >
                                {t(
                                  s.locationChecked === false
                                    ? 'attendance.schedule.locationFree'
                                    : 'attendance.schedule.locationChecked',
                                )}
                              </p>
                              {own?.location && (
                                <p className="text-xs text-muted-foreground">
                                  {t('attendance.schedule.locationOwn')}
                                </p>
                              )}
                            </>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        {own?.exempt ? (
                          <span className="text-sm text-muted-foreground">—</span>
                        ) : s.hasFace ? (
                          // Yuz shu joyning O'ZIDA ochiladi: ko'rish, almashtirish,
                          // o'chirish — boshqa tabga yuborilmaydi.
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm text-emerald-700 transition hover:bg-muted dark:text-emerald-400"
                              >
                                <Check className="size-4" />
                                {t('attendance.settings.faceReady')}
                                <ChevronDown className="size-3.5 opacity-60" />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              {face.hasPhoto(s.userId) && (
                                <DropdownMenuItem onSelect={() => face.openView(faceOf(s))}>
                                  <Eye className="size-4" />
                                  {t('faceLogin.staff.view')}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                disabled={!data.engineReady}
                                onSelect={() => face.openEnroll(faceOf(s))}
                              >
                                <RefreshCw className="size-4" />
                                {t('faceLogin.staff.replace')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onSelect={() => face.openRemove(faceOf(s))}
                              >
                                <Trash2 className="size-4" />
                                {t('faceLogin.staff.remove')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <button
                            type="button"
                            disabled={!data.engineReady}
                            onClick={() => face.openEnroll(faceOf(s))}
                            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-amber-700 transition hover:bg-muted disabled:opacity-50 dark:text-amber-400"
                          >
                            <ScanFace className="size-4" />
                            {t('faceLogin.staff.enroll')}
                          </button>
                        )}
                      </TableCell>
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('attendance.schedule.title')}
                          title={t('attendance.schedule.title')}
                          onClick={() =>
                            setScheduling({
                              userId: s.userId,
                              fullName: s.fullName,
                              own,
                              locationApplies,
                              effective: {
                                workStart: own?.workStart ?? data.rules.workStart,
                                workEnd: own?.workEnd ?? data.rules.workEnd,
                                workDays: own?.workDays ?? data.rules.workDays,
                              },
                            })
                          }
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Saqlash — faqat o'zgarish bo'lganda, ekran pastida yopishib turadi.
          Joylashuvi ikki qo'shnisiga moslangan:
          - telefon kengligida pastki menyu (`z-30`, qotirilgan) USTIDA turadi —
            avval `bottom-4` edi va panel menyu ostida ko'rinmay qolardi;
          - o'ng tomonda AI yordamchi tugmasi uchun joy qoldiriladi (`mr-16`) —
            avval u «Saqlash» tugmasini yopib turardi. */}
      {dirty && (
        <div className="pointer-events-none sticky bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 mr-16 lg:bottom-8 lg:mr-[4.5rem]">
          <div className="pointer-events-auto flex items-center gap-3 rounded-2xl bg-card/95 p-2 pl-3 shadow-xl ring-1 ring-border backdrop-blur-md sm:pl-4">
            <span className="relative flex size-2.5 shrink-0" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-400 opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2.5 rounded-full bg-amber-500" />
            </span>
            {/* Tor ekranda to'liq jumla kesilib qolardi («O'zgaris…»). */}
            <p className="min-w-0 flex-1 truncate text-sm font-medium">
              <span className="sm:hidden">{t('attendance.settings.unsavedShort')}</span>
              <span className="hidden sm:inline">{t('attendance.settings.unsaved')}</span>
            </p>
            <Button
              type="button"
              variant="ghost"
              className="hidden h-10 rounded-xl sm:inline-flex"
              onClick={() => setDraft(null)}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-10 shrink-0 rounded-xl sm:hidden"
              aria-label={t('common.actions.cancel')}
              title={t('common.actions.cancel')}
              onClick={() => setDraft(null)}
            >
              <X className="size-4" />
            </Button>
            <Button
              type="button"
              className="h-10 shrink-0 rounded-xl px-5 font-semibold"
              disabled={!rules || update.isPending}
              onClick={save}
            >
              <Check className="size-4" />
              {t('common.actions.save')}
            </Button>
          </div>
        </div>
      )}

      {face.dialogs}
      {connectOpen && <KioskPairingDialog onClose={() => setConnectOpen(false)} />}
      {pairingKiosk && (
        <KioskPairingDialog kiosk={pairingKiosk} onClose={() => setPairingKiosk(null)} />
      )}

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
