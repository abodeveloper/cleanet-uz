import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarCheck2,
  Check,
  ChevronDown,
  Eye,
  RefreshCw,
  Clock,
  MapPin,
  Pencil,
  Hammer,
  ScanFace,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  Users,
  Wallet,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  REMINDER_LEAD_MINUTES,
  scheduleDiff,
  weekdaysText,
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
  reminderLeadMinutes: string;
  locationStrict: boolean;
  locationFreeRoles: string[];
  requireCheckIn: boolean;
  checkInRoles: string[];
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

/**
 * Server ro'yxati bilan bir xil (`ATTENDANCE_GATE_ROLES`) — «kelmasdan ish
 * boshlab bo'lmaydi» faqat JISMONIY ish qiladiganlarga qo'llanadi.
 */
const GATE_ROLES = ['washer', 'packager', 'driver', 'on_site_washer'] as const;
/** Server defaulti (`ATTENDANCE_DEFAULTS.checkInRoles`): sexdagilar. */
const DEFAULT_GATE_ROLES = ['washer', 'packager'];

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
  reminderLeadMinutes: String(r.reminderLeadMinutes ?? REMINDER_LEAD_MINUTES),
  locationStrict: r.locationMode !== 'review',
  locationFreeRoles: r.locationFreeRoles ?? [],
  requireCheckIn: r.requireCheckIn === true,
  checkInRoles: r.checkInRoles ?? DEFAULT_GATE_ROLES,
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
  const lead = Number(f.reminderLeadMinutes);
  if (workStart === null || workEnd === null || !Number.isFinite(grace)) return null;
  if (!Number.isFinite(repeat) || repeat < 1) return null;
  if (!Number.isFinite(lead) || lead < 0 || lead > 240) return null;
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
    reminderLeadMinutes: lead,
    locationMode: f.locationStrict ? 'strict' : 'review',
    locationFreeRoles: f.locationFreeRoles,
    requireCheckIn: f.requireCheckIn,
    checkInRoles: f.checkInRoles,
  };
}

/**
 * Lavozim tanlovi — chiplar. Tanlangani to'q va belgili, tanlanmagani
 * hoshiyali: avval ikkalasi ham kulrang fonda kulrang edi va farqi
 * bilinmasdi.
 */
function RoleChips({
  roles,
  value,
  onChange,
}: {
  roles: readonly string[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const labels = useLabels();
  return (
    <div className="flex flex-wrap gap-1.5">
      {roles.map((role) => {
        const on = value.includes(role);
        return (
          <button
            key={role}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== role) : [...value, role])}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition',
              on
                ? 'bg-primary text-primary-foreground'
                : 'bg-card text-foreground ring-1 ring-border hover:bg-muted',
            )}
          >
            {on && <Check className="size-3.5" strokeWidth={3} />}
            {labels.roles[role as keyof typeof labels.roles]}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Sozlamalarning bir MAVZUSI — alohida karta: belgi, nom, bitta qator izoh
 * va ostida boshqaruv. Avval hammasi bitta «Qoidalar» kartasida, chapda uzun
 * izoh — o'ngda boshqaruv bo'lib turardi: matn ko'p, mavzular bir-biriga
 * qo'shilib ketgan edi (foydalanuvchi: «ortiqcha so'zlar, qayta ko'rib chiq»).
 */
function Section({
  id,
  icon: Icon,
  title,
  hint,
  action,
  children,
}: {
  id?: string;
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Card id={id} className="scroll-mt-24">
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">{title}</p>
            {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
          </div>
          {action}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/** Karta ichidagi kichik bo'lim sarlavhasi. */
function SubTitle({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-semibold">{children}</p>;
}

/** Bir-birini istisno qiladigan tanlov qatori: belgi, nomi va nima bo'lishi. */
function ChoiceRow({
  checked,
  title,
  hint,
  onSelect,
}: {
  checked: boolean;
  title: string;
  hint: string;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
        checked ? 'bg-primary/10 ring-1 ring-primary/40' : 'bg-muted/40 hover:bg-muted/70',
      )}
    >
      <span
        className={cn(
          'flex size-5 shrink-0 items-center justify-center rounded-full',
          checked ? 'bg-primary text-primary-foreground' : 'bg-background ring-1 ring-border',
        )}
      >
        {checked && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </button>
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

/** «Yuzlarni kiritish» shu kartaga olib keladi (yuz jadvalning o'zida kiritiladi). */
const STAFF_SECTION_ID = 'attendance-staff';

/**
 * Xodimlar jadvalidagi tez filtr. Avval sarlavha ostida «12 xodimdan davomat
 * so'raladi · 1 tasida shaxsiy jadval · 1 tasi ozod» degan jumla turardi:
 * raqamni ko'rib, kimligini topish uchun qatorlarni ko'z bilan izlash kerak
 * edi, eng kerakli raqam (yuzi kiritilmaganlar) esa umuman yo'q edi. Endi
 * har raqam — bosiladigan chip.
 */
type StaffFilter = 'all' | 'noFace' | 'custom' | 'locationFree' | 'exempt';

/** Qidiruv va lavozim tanlovi faqat ro'yxat uzun bo'lganda (kichik sexda shovqin). */
const STAFF_SEARCH_MIN = 8;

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
  const [staffFilter, setStaffFilter] = useState<StaffFilter>('all');
  const [staffQuery, setStaffQuery] = useState('');
  const [staffRole, setStaffRole] = useState('all');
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
  // Joy faqat telefonda va sex nuqtasi belgilangan bo'lsa tekshiriladi.
  const locationApplies = data.rules.methods.phone && Boolean(data.rules.location);
  const kioskList = kiosks.data ?? [];

  type StaffRow = (typeof data.staff)[number];
  const staffMatches: Record<StaffFilter, (s: StaffRow) => boolean> = {
    all: () => true,
    noFace: (s) => !s.schedule?.exempt && !s.hasFace,
    // Ekrandagi «shaxsiy» belgisi bilan BIR qoida: korxonanikidan farq qilsa.
    custom: (s) => {
      if (s.schedule?.exempt) return false;
      const d = scheduleDiff(s.schedule, data.rules);
      return d.hours || d.days;
    },
    locationFree: (s) => locationApplies && !s.schedule?.exempt && s.locationChecked === false,
    exempt: (s) => s.schedule?.exempt === true,
  };
  // Soni 0 bo'lgan chip chizilmaydi; «Hammasi» doim (tanlovdan chiqish yo'li).
  const staffChips = (
    [
      { key: 'all', label: t('attendance.settings.staffFilter.all') },
      { key: 'noFace', label: t('attendance.settings.staffFilter.noFace'), warn: true },
      { key: 'custom', label: t('attendance.settings.staffFilter.custom') },
      { key: 'locationFree', label: t('attendance.settings.staffFilter.locationFree') },
      { key: 'exempt', label: t('attendance.settings.staffFilter.exempt') },
    ] as { key: StaffFilter; label: string; warn?: boolean }[]
  )
    .map((chip) => ({ ...chip, count: data.staff.filter(staffMatches[chip.key]).length }))
    .filter((chip) => chip.key === 'all' || chip.count > 0 || chip.key === staffFilter);
  const staffRoles = [...new Set(data.staff.map((s) => s.role))];
  const staffNeedle = staffQuery.trim().toLocaleLowerCase();
  const staffRows = data.staff
    .filter(staffMatches[staffFilter])
    .filter((s) => staffRole === 'all' || s.role === staffRole)
    .filter((s) => !staffNeedle || s.fullName.toLocaleLowerCase().includes(staffNeedle))
    // Ish qolganlar tepada: yuzi yo'q, keyin qolganlar.
    .sort(
      (a, b) =>
        Number(a.hasFace || a.schedule?.exempt === true) -
          Number(b.hasFace || b.schedule?.exempt === true) ||
        a.fullName.localeCompare(b.fullName),
    );

  const dayLabel = (d: number) => t(`attendance.weekdays.${d}`);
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

  /**
   * Har qatorda BIR XIL shakl: vaqt va kunlar (amaldagi jadval). Korxona
   * jadvalidagilar so'nik — ko'z o'tib ketadi; shaxsiy jadvalda faqat
   * FARQ qilgan qism to'q va «shaxsiy» belgisi. Ilgari bir qatorda vaqt va
   * kunlar, boshqasida faqat vaqt, qolganlarida «Korxona jadvali» degan
   * so'z turardi — nimasi boshqa ekani ko'rinmasdi.
   */
  const scheduleLabel = (s: (typeof data.staff)[number]) => {
    const own = s.schedule;
    if (own?.exempt) return { exempt: true as const };
    const company = data.rules;
    const diff = scheduleDiff(own, company);
    return {
      exempt: false as const,
      hours: `${formatMinuteOfDay(own?.workStart ?? company.workStart)}–${formatMinuteOfDay(own?.workEnd ?? company.workEnd)}`,
      days: weekdaysText(own?.workDays ?? company.workDays, dayLabel),
      diff,
      own: diff.hours || diff.days,
    };
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Holat: nom, o'chirgich va faqat HARAKAT talab qiladigan ogohlantirish.
          Hozirgi sozlamalar chiplari olib tashlandi — ular pastdagi kartalarni
          takrorlardi. */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="flex items-center gap-4">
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
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight">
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
              <p className="text-sm text-muted-foreground">
                {t('attendance.settings.description')}{' '}
                {t('attendance.settings.photoNote', {
                  days: data.photoRetentionDays ?? 90,
                })}{' '}
                {/* Muddat «Jurnal muddati» da sozlanadi — shu yerda emas. */}
                <Link to="/settings?tab=retention" className="font-medium underline">
                  {t('attendance.settings.photoNoteLink')}
                </Link>
              </p>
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
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  // Jadvalga olib boradi va faqat yuzi yo'qlarni qoldiradi.
                  setStaffFilter('noFace');
                  document
                    .getElementById(STAFF_SECTION_ID)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              >
                {t('attendance.settings.enrollLink')}
              </button>
            </InfoCallout>
          )}
        </CardContent>
      </Card>

      {/* Belgilash usuli */}
      <Section
        icon={ScanFace}
        title={t('attendance.settings.methods')}
        hint={t('attendance.settings.methodsHint')}
      >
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
      </Section>

      {/* Ish vaqti va bayramlar */}
      <Section
        icon={Clock}
        title={t('attendance.settings.schedule')}
        hint={t('attendance.settings.scheduleHint')}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('attendance.settings.workStart')}
            <Input
              type="time"
              value={form.workStart}
              onChange={(e) => set('workStart', e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('attendance.settings.workEnd')}
            <Input
              type="time"
              value={form.workEnd}
              onChange={(e) => set('workEnd', e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
            {t('attendance.settings.grace')}
            <span className="flex items-center gap-2">
              <Input
                type="number"
                min={0}
                max={120}
                value={form.graceMinutes}
                onChange={(e) => set('graceMinutes', e.target.value)}
              />
              <span className="shrink-0 text-sm font-normal">
                {t('attendance.settings.repeatUnit')}
              </span>
            </span>
          </label>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">
            {t('attendance.settings.workDays')}
          </p>
          <WeekdayPicker value={form.workDays} onChange={(d) => set('workDays', d)} />
        </div>
        {/* Eslatma kartasi qachondan chiqadi — sex ertaroq ochiladigan
            korxonada odam kelganda karta hali ko'rinmasdi. */}
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="font-medium">{t('attendance.settings.reminderLead')}</span>
          <Input
            type="number"
            min={0}
            max={240}
            value={form.reminderLeadMinutes}
            onChange={(e) => set('reminderLeadMinutes', e.target.value)}
            className="w-24"
          />
          <span className="text-muted-foreground">{t('attendance.settings.reminderLeadUnit')}</span>
          <span className="basis-full text-xs text-muted-foreground">
            {t('attendance.settings.reminderLeadHint')}
          </span>
        </label>
        <div className="space-y-2 border-t border-border/60 pt-4">
          <SubTitle>{t('attendance.holidays.title')}</SubTitle>
          <HolidayEditor value={form.holidays} onChange={(h) => set('holidays', h)} />
        </div>
      </Section>

      {/* Sex joyi — faqat telefonda belgilashga tegishli */}
      {form.phone && (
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
          {location && (
            <>
              <div className="space-y-2 border-t border-border/60 pt-4">
                <SubTitle>{t('attendance.settings.mismatch')}</SubTitle>
                <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup">
                  <ChoiceRow
                    checked={form.locationStrict}
                    title={t('attendance.settings.mismatchReject')}
                    hint={t('attendance.settings.mismatchRejectHint')}
                    onSelect={() => set('locationStrict', true)}
                  />
                  <ChoiceRow
                    checked={!form.locationStrict}
                    title={t('attendance.settings.mismatchReview')}
                    hint={t('attendance.settings.mismatchReviewHint')}
                    onSelect={() => set('locationStrict', false)}
                  />
                </div>
              </div>
              <div className="space-y-2 border-t border-border/60 pt-4">
                <div>
                  <SubTitle>{t('attendance.settings.locationFree')}</SubTitle>
                  <p className="text-xs text-muted-foreground">
                    {t('attendance.settings.locationFreeHint')}
                  </p>
                </div>
                <RoleChips
                  roles={LOCATION_ROLES}
                  value={form.locationFreeRoles}
                  onChange={(next) => set('locationFreeRoles', next)}
                />
              </div>
            </>
          )}
        </Section>
      )}

      {/* Ishni boshlash: eslatish yoki to'siq */}
      <Section
        icon={Hammer}
        title={t('attendance.gate.title')}
        hint={t('attendance.gate.hint')}
      >
        <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup">
          <ChoiceRow
            checked={!form.requireCheckIn}
            title={t('attendance.gate.remind')}
            hint={t('attendance.gate.remindHint')}
            onSelect={() => set('requireCheckIn', false)}
          />
          <ChoiceRow
            checked={form.requireCheckIn}
            title={t('attendance.gate.block')}
            hint={t('attendance.gate.blockHint')}
            onSelect={() => set('requireCheckIn', true)}
          />
        </div>
        {form.requireCheckIn && (
          <>
            <div className="space-y-2 border-t border-border/60 pt-4">
              <div>
                <SubTitle>{t('attendance.gate.roles')}</SubTitle>
                <p className="text-xs text-muted-foreground">{t('attendance.gate.rolesHint')}</p>
              </div>
              <RoleChips
                roles={GATE_ROLES}
                value={form.checkInRoles}
                onChange={(next) => set('checkInRoles', next)}
              />
            </div>
            {/* Nima TO'SILMASLIGI — rahbar qaror qilishdan oldin bilsin. */}
            <InfoCallout tone="info" title={t('attendance.gate.notBlockedTitle')}>
              {t('attendance.gate.notBlocked')}
            </InfoCallout>
            <InfoCallout tone="warning">{t('attendance.gate.mobileNote')}</InfoCallout>
          </>
        )}
      </Section>

      {/* Ish haqi */}
      <Section icon={Wallet} title={t('attendance.pay.title')}>
        <label className="flex items-center gap-3 rounded-xl bg-muted/40 p-3.5">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium">{t('attendance.pay.toggle')}</span>
            <span className="block text-xs text-muted-foreground">
              {t('attendance.pay.toggleHint')}
            </span>
          </span>
          <Switch checked={form.paysWorkDay} onCheckedChange={(v) => set('paysWorkDay', v)} />
        </label>
      </Section>

      {/* Qurilmalar — faqat «qurilmada» usuli tanlanganda */}
      {form.kiosk && (
      <Section
        icon={Tablet}
        title={t('attendance.kiosk.settingsTitle')}
        hint={t('attendance.kiosk.settingsHint')}
        action={
          <Button
            type="button"
            variant="outline"
            disabled={!data.enabled}
            onClick={() => setConnectOpen(true)}
          >
            <Tablet className="size-4" />
            {t('attendance.kiosk.connect')}
          </Button>
        }
      >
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
        <label className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-4 text-sm">
          <span className="font-medium">{t('attendance.settings.repeat')}</span>
          <Input
            type="number"
            min={1}
            max={240}
            value={form.repeatMinutes}
            onChange={(e) => set('repeatMinutes', e.target.value)}
            className="w-24"
          />
          <span className="text-muted-foreground">{t('attendance.settings.repeatUnit')}</span>
          <span className="basis-full text-xs text-muted-foreground">
            {t('attendance.settings.repeatHint')}
          </span>
        </label>
      </Section>
      )}

      {/* Xodimlar */}
      <Section
        id={STAFF_SECTION_ID}
        icon={Users}
        title={t('attendance.settings.staffTitle')}
      >
          <div className="flex flex-wrap gap-1.5">
            {staffChips.map((chip) => {
              const on = staffFilter === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setStaffFilter(on ? 'all' : chip.key)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ring-1 transition',
                    on
                      ? 'bg-primary text-primary-foreground ring-primary'
                      : chip.warn
                        ? 'bg-amber-500/10 text-amber-800 ring-amber-500/30 hover:bg-amber-500/15 dark:text-amber-300'
                        : 'bg-card ring-border hover:bg-muted',
                  )}
                >
                  {chip.label}
                  <span
                    className={cn(
                      'tabular-nums',
                      on ? 'text-primary-foreground/80' : 'text-muted-foreground',
                      !on && chip.warn && 'text-amber-700 dark:text-amber-400',
                    )}
                  >
                    {chip.count}
                  </span>
                </button>
              );
            })}
          </div>
          {data.staff.length > STAFF_SEARCH_MIN && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={staffQuery}
                  onChange={(e) => setStaffQuery(e.target.value)}
                  placeholder={t('attendance.settings.staffSearch')}
                  className="pl-9"
                />
              </div>
              {staffRoles.length > 1 && (
                <Select value={staffRole} onValueChange={setStaffRole}>
                  <SelectTrigger className="w-full sm:w-[200px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('attendance.settings.staffRoleAll')}</SelectItem>
                    {staffRoles.map((role) => (
                      <SelectItem key={role} value={role}>
                        {labels.roles[role as keyof typeof labels.roles] ?? role}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}
          {staffRows.length === 0 ? (
            <p className="rounded-xl bg-muted/40 px-4 py-8 text-center text-sm text-muted-foreground">
              {t('attendance.settings.staffEmpty')}
            </p>
          ) : (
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
              {staffRows.map((s) => {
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
                        {sch.exempt ? (
                          <p className="text-sm text-muted-foreground">
                            {t('attendance.schedule.exemptShort')}
                          </p>
                        ) : (
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 tabular-nums">
                              <p
                                className={cn(
                                  'text-sm',
                                  sch.diff.hours ? 'font-semibold' : 'text-muted-foreground',
                                )}
                              >
                                {sch.hours}
                              </p>
                              <p
                                className={cn(
                                  'text-xs',
                                  sch.diff.days
                                    ? 'font-semibold text-foreground'
                                    : 'text-muted-foreground',
                                )}
                              >
                                {sch.days}
                              </p>
                            </div>
                            {sch.own && (
                              <span className="mt-0.5 shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                                {t('attendance.schedule.ownBadge')}
                              </span>
                            )}
                          </div>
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
          )}
      </Section>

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
