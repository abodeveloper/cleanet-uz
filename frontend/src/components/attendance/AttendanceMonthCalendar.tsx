import { useState } from 'react';
import { Camera, ChevronDown, History, MapPin, Pencil } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  businessToday,
  dayStatus,
  durationText,
  formatTimeOf,
  placeText,
  shownLeave,
  useAttendanceHistory,
  useMyAttendanceDayHistory,
  type AttendanceDay,
  type AttendanceEditInfo,
  type AttendancePlace,
  type AttendanceTimesheetRow,
  type AttendanceTone,
} from '@/modules/attendance';
import { AttendanceHistoryList } from './AttendanceHistoryList';
import {
  AttendancePlaceDialog,
  type AttendancePlaceTarget,
} from './AttendancePlaceDialog';
import {
  AttendancePhotoLightbox,
  type AttendancePhotoTarget,
} from './AttendancePhotoLightbox';
import { useManagerAccess } from '@/lib/use-manager-access';

/** To'ldirilgan katak — xodim sahifasidagi «ishlagan kunlari» kalendari uslubida. */
const CELL_CLASS: Record<AttendanceTone, string> = {
  ok: 'bg-primary font-semibold text-primary-foreground',
  warn: 'bg-amber-400 font-semibold text-amber-950',
  bad: 'bg-destructive font-semibold text-white',
  muted: 'bg-muted font-medium text-muted-foreground',
};

/**
 * Dam olish kuni — chiziqli (shtrixli) fon. Ilgari u kelajak kunlar bilan
 * bir xil so'nik raqam edi va «bu kun ishlanmaydimi yoki hali kelmadimi?»
 * degan savolga kalendar javob bermasdi (foydalanuvchi ko'rsatgan). To'liq
 * rang emas: rangli kataklar HUKM (keldi/kechikdi/kelmadi), dam olish esa
 * hukm emas — jadval.
 */
const OFF_CLASS =
  'bg-[repeating-linear-gradient(135deg,var(--color-muted)_0_5px,transparent_5px_10px)] text-muted-foreground ring-1 ring-border/60 ring-inset';

/** Belgilamasdan ishlagan — kechikish (to'q sariq) bilan adashmasin. */
const UNMARKED_CLASS =
  'bg-amber-100 font-semibold text-amber-900 ring-1 ring-amber-400 ring-inset dark:bg-amber-400/15 dark:text-amber-200';

/** Ta'til — hukm emas: rahbar oldindan yozgan. */
const LEAVE_CLASS =
  'bg-sky-100 font-semibold text-sky-900 ring-1 ring-sky-300 ring-inset dark:bg-sky-400/15 dark:text-sky-200 dark:ring-sky-400/40';

const FLAG_CLASS =
  'inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium whitespace-nowrap text-amber-800 dark:bg-amber-400/12 dark:text-amber-300';

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

/** 1 = dushanba … 7 = yakshanba (faqat kalendar arifmetikasi). */
function isoWeekday(workDate: string): number {
  const [y, m, d] = workDate.split('-').map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * Kim ko'ryapti. Rahbar/menejer — tuzatadi va suratlarni ko'radi; xodimning
 * o'zi — faqat o'qiydi (tarixi suratlarsiz keladi).
 */
export type AttendanceCalendarViewer =
  | { kind: 'manager'; userId: string; onEditDay: (day: AttendanceDay) => void }
  | { kind: 'self' };

/** Tarix manbasi ko'ruvchiga qarab: rahbar — xodim bo'yicha, xodim — o'ziniki. */
function useDayHistory(viewer: AttendanceCalendarViewer, workDate: string, open: boolean) {
  const manager = useAttendanceHistory(
    viewer.kind === 'manager' ? viewer.userId : '',
    workDate,
    open && viewer.kind === 'manager',
  );
  const self = useMyAttendanceDayHistory(workDate, open && viewer.kind === 'self');
  return viewer.kind === 'manager' ? manager : self;
}

/**
 * Tanlangan kun: tepada nima bo'lgani YORLIQLI qatorlar bilan (Keldi /
 * Ketdi / Ishladi — har vaqt yonida o'z usuli va, qo'lda kiritilgan
 * bo'lsa, o'z sababi), ostida ALOHIDA blokda o'zgarishlar tarixi.
 *
 * Tarix kun kartasining ICHIDA edi va u bilan bitta yashil fonda aralashib
 * turardi — foydalanuvchi «tartibsiz» degan. Endi ikki blok: «hozir
 * qanday» va «qanday shu holga kelgan».
 */
function DayDetail({
  day,
  viewer,
  historyOpen,
  onPhoto,
  onPlace,
}: {
  day: AttendanceDay;
  viewer: AttendanceCalendarViewer;
  historyOpen: boolean;
  onPhoto: (target: AttendancePhotoTarget) => void;
  onPlace: (target: AttendancePlaceTarget) => void;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const today = businessToday();
  const r = day.record;
  const leave = shownLeave(day);
  // Qo'lda o'zgartirilgan kunda tarix darrov ochiq: aynan shu kerak.
  const [open, setOpen] = useState(historyOpen || Boolean(r?.edited));
  const history = useDayHistory(viewer, day.workDate, open);
  const worked = r?.workedMinutes != null ? durationText(r.workedMinutes) : null;
  const late = r && r.lateMinutes > 0 && day.late ? durationText(r.lateMinutes) : null;
  const early =
    r && r.earlyLeaveMinutes > 0 && day.earlyLeave ? durationText(r.earlyLeaveMinutes) : null;
  const { attendance: mayCorrect } = useManagerAccess();
  const canEdit = viewer.kind === 'manager' && mayCorrect && day.workDate <= today;

  const CHIP =
    'inline-flex h-7 items-center gap-1.5 rounded-full bg-background/80 px-2.5 text-xs font-medium text-foreground/75 ring-1 ring-border/60 transition hover:bg-background hover:text-foreground';

  /**
   * Bir vaqt qatori — TARTIB har qatorda bir xil:
   *   yorliq | 1) vaqt ........ amallar (o'ngda)
   *          | 2) usul · joy   3) qo'lda tuzatish sababi   4) hukm belgisi
   * Avval vaqt, usul, joy va tugmalar bitta satrga tizilib, sig'maganda
   * tartibsiz ikkinchi qatorga o'tardi (foydalanuvchi: «har xil
   * joylashtirib tashlangan, juda xunuk»).
   */
  const line = (
    label: string,
    value: string,
    hint?: string | null,
    edit?: AttendanceEditInfo | null,
    photoId?: string | null,
    place?: AttendancePlace | null,
    flag?: string | null,
  ) => {
    // Vaqt yo'q («—»): izohning o'zi qiymat — bo'sh chiziq ostida matn turmasin.
    const empty = value === '—' && Boolean(hint);
    const meta = empty ? null : hint;
    const actions = viewer.kind === 'manager' && (place || photoId);
    return (
      <div className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
        <dt className="w-14 shrink-0 pt-1 text-xs text-muted-foreground">{label}</dt>
        <dd className="min-w-0 flex-1 space-y-1">
          {/* 1-qator: vaqt chapda, amallar o'ngda — matn ustunini siqmaydi. */}
          <div className="flex min-h-7 items-center gap-2">
            {empty ? (
              <span className="text-sm text-muted-foreground">{hint}</span>
            ) : (
              <span className="text-base font-semibold tabular-nums">{value}</span>
            )}
            {actions && (
              <div className="ml-auto flex shrink-0 items-center gap-1.5">
                {place && (
                  <button
                    type="button"
                    onClick={() => onPlace({ place, caption: `${label} ${value}` })}
                    title={t('attendance.place.view')}
                    aria-label={t('attendance.place.view')}
                    className={CHIP}
                  >
                    <MapPin className="size-3.5" />
                    {t('attendance.place.short')}
                  </button>
                )}
                {photoId && (
                  <button
                    type="button"
                    onClick={() => onPhoto({ photoId, caption: `${label} ${value}` })}
                    title={t('attendance.photo.view')}
                    aria-label={t('attendance.photo.view')}
                    className={CHIP}
                  >
                    <Camera className="size-3.5" />
                    {t('attendance.photo.short')}
                  </button>
                )}
              </div>
            )}
          </div>
          {/* 2-qator: usul va joy — to'liq kenglikda. */}
          {(meta || place) && (
            <p className="text-xs text-muted-foreground">
              {meta}
              {meta && place && ', '}
              {/* QAYERDAN belgilagani: joyi tekshirilmaydigan lavozimda ham. */}
              {place && (
                <span
                  className={cn(
                    place.zone === 'out' && 'font-medium text-amber-700 dark:text-amber-400',
                  )}
                >
                  {t(placeText(place).key, placeText(place).params)}
                </span>
              )}
            </p>
          )}
          {edit?.note && (
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground/70">
                {t('attendance.month.reason')}
              </span>{' '}
              {edit.note}
              {edit.byName && ` (${edit.byName})`}
            </p>
          )}
          {/* Oxirida: tizim hukmi (kechikdi / erta ketdi). */}
          {flag && (
            <p>
              <span className={FLAG_CLASS}>{flag}</span>
            </p>
          )}
        </dd>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      <div className="space-y-3 rounded-2xl bg-linear-to-br from-primary/12 via-primary/6 to-transparent px-4 py-3.5 ring-1 ring-primary/25">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold tracking-tight">
            {formatDateAbsolute(`${day.workDate}T12:00:00+05:00`)}
          </p>
          {canEdit && viewer.kind === 'manager' && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => viewer.onEditDay(day)}
            >
              <Pencil className="size-4" />
              {t('attendance.month.editDay')}
            </Button>
          )}
        </div>

        {r?.checkInAt ? (
          <dl className="divide-y divide-border/50">
            {line(
              t('attendance.columns.checkIn'),
              formatTimeOf(r.checkInAt),
              r.checkInSource && t(`attendance.source.${r.checkInSource}`),
              r.checkInEdit,
              r.checkInPhotoId,
              r.checkInPlace,
              late ? t('attendance.board.lateBy', { duration: t(late.key, late.params) }) : null,
            )}
            {line(
              t('attendance.columns.checkOut'),
              r.checkOutAt ? formatTimeOf(r.checkOutAt) : '—',
              r.checkOutAt
                ? r.checkOutSource && t(`attendance.source.${r.checkOutSource}`)
                : t(
                    day.missingCheckout
                      ? 'attendance.board.notMarked'
                      : 'attendance.board.stillHere',
                  ),
              r.checkOutAt ? r.checkOutEdit : null,
              r.checkOutAt ? r.checkOutPhotoId : null,
              r.checkOutAt ? r.checkOutPlace : null,
              early
                ? t('attendance.board.earlyBy', { duration: t(early.key, early.params) })
                : null,
            )}
            {(r?.breaks ?? []).map((b) =>
              line(
                t('attendance.columns.away'),
                `${formatTimeOf(b.from)} – ${formatTimeOf(b.to)}`,
              ),
            )}
            {worked && line(t('attendance.columns.worked'), t(worked.key, worked.params))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            {day.holiday != null
              ? t('attendance.holidays.dayIs', {
                  name: day.holiday || t('attendance.holidays.unnamed'),
                })
              : day.workedUnmarked && day.firstActivityAt
                ? t('attendance.board.unmarkedHint', { time: formatTimeOf(day.firstActivityAt) })
                : leave
                  ? t(`attendance.leave.until.${leave.kind}`, {
                      date: formatDateAbsolute(`${leave.to}T12:00:00+05:00`),
                    })
                  : t(dayStatus(day).key)}
            {leave && leave.paid !== null && (
              <span className="block">
                {t(leave.paid ? 'attendance.leave.paid' : 'attendance.leave.unpaid')}
              </span>
            )}
          </p>
        )}

        {/* Umumiy izoh — faqat kelmagan kunniki; kelgan kunda sabab har
            vaqtning o'z qatorida. */}
        {r?.note && !r.checkInAt && (
          <p className="text-xs text-muted-foreground">{r.note}</p>
        )}
      </div>

      <div className="rounded-2xl bg-muted/40">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold"
        >
          <History className="size-4 text-muted-foreground" />
          <span className="flex-1">{t('attendance.history.title')}</span>
          <ChevronDown
            className={cn('size-4 text-muted-foreground transition-transform', open && 'rotate-180')}
          />
        </button>
        {open && (
          <div className="px-4 pb-4">
            <AttendanceHistoryList
              events={history.data}
              loading={history.isLoading}
              onPhoto={viewer.kind === 'manager' ? onPhoto : undefined}
            />
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Bir xodimning oyi — xodim sahifasidagi «Ishlagan kunlari» kalendari
 * (`WorkerActivityDaysCard`) bilan BIR XIL shaklda: ixcham kataklar, holati
 * bor kun to'ldirilgan, bugun burchakdagi nuqta bilan. Kun tanlanadi va
 * ostida o'sha kun ochiladi.
 *
 * Rahbarning tabel oynasi ham, xodimning «Mening davomatim» sahifasi ham
 * SHU komponentni ishlatadi — bir xil kalendar ikki joyda ikki xil
 * chizilmasin. Farqi faqat `viewer` da (tuzatish va suratlar).
 */
export function AttendanceMonthCalendar({
  row,
  viewer,
  focusDate,
}: {
  row: Pick<AttendanceTimesheetRow, 'days'>;
  viewer: AttendanceCalendarViewer;
  /** Xabardan kelinganda: shu kun tanlanadi va tarixi ochiq turadi. */
  focusDate?: string | null;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const today = businessToday();
  const lead = row.days.length > 0 ? isoWeekday(row.days[0].workDate) - 1 : 0;
  // Odatiy tanlov — bugun (shu oyda bo'lsa), aks holda oxirgi yozuvli kun.
  const [selected, setSelected] = useState<string | null>(
    () =>
      row.days.find((d) => d.workDate === focusDate)?.workDate ??
      row.days.find((d) => d.workDate === today)?.workDate ??
      [...row.days].reverse().find((d) => d.record)?.workDate ??
      null,
  );
  const [photo, setPhoto] = useState<AttendancePhotoTarget | null>(null);
  const [place, setPlace] = useState<AttendancePlaceTarget | null>(null);
  const day = row.days.find((d) => d.workDate === selected) ?? null;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-linear-to-b from-muted/40 to-muted/15 p-2.5 ring-1 ring-border/50 sm:p-3">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {WEEKDAYS.map((d) => (
            <div
              key={d}
              className="pb-1.5 text-center text-[10px] font-semibold tracking-wider text-muted-foreground/80 uppercase"
            >
              {t(`attendance.weekdays.${d}`)}
            </div>
          ))}
          {Array.from({ length: lead }, (_, i) => (
            <div key={`lead-${i}`} className="h-11 sm:h-12" />
          ))}
          {row.days.map((d) => {
            const status = dayStatus(d);
            // Holati bor kun to'ldiriladi (oldindan yozilgan ta'til ham); kelajak, dam olish va
            // sanalmaydigan kun — faqat raqam.
            const filled =
              d.state === 'present' ||
              d.state === 'left' ||
              d.state === 'absent' ||
              d.state === 'excused';
            const off = d.state === 'day_off';
            const holiday = off && d.holiday != null;
            const isToday = d.workDate === today;
            const isSelected = d.workDate === selected;
            return (
              <button
                key={d.workDate}
                type="button"
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                title={`${formatDateAbsolute(`${d.workDate}T12:00:00+05:00`)} — ${t(status.key)}`}
                onClick={() => setSelected(d.workDate)}
                className={cn(
                  'relative flex h-11 items-center justify-center rounded-xl text-[13px] tabular-nums transition-[box-shadow,filter] duration-150 outline-none sm:h-12 sm:text-sm',
                  'focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  filled
                    ? cn(
                        d.workedUnmarked
                          ? UNMARKED_CLASS
                          : d.state === 'excused'
                            ? LEAVE_CLASS
                            : CELL_CLASS[status.tone],
                        'hover:brightness-110',
                      )
                    : off
                      ? cn(OFF_CLASS, 'font-medium hover:brightness-95')
                      : cn(
                        'hover:bg-muted/60',
                        isToday ? 'font-semibold text-foreground' : 'text-muted-foreground/40',
                      ),
                  isSelected && 'z-1 ring-2 ring-primary ring-offset-2 ring-offset-background',
                )}
              >
                {isToday && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute top-1.5 right-1.5 size-1.5 rounded-full',
                      filled ? 'bg-white' : 'bg-amber-500',
                    )}
                  />
                )}
                {Number(d.workDate.slice(8))}
                {holiday && (
                  // Bayram — oddiy dam olishdan ajralsin (nomi kun tafsilotida).
                  <span
                    aria-hidden
                    className="absolute bottom-1.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-sky-500"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        {(
          [
            ['ok', 'attendance.legend.present'],
            ['warn', 'attendance.legend.lateOrEarly'],
            ['bad', 'attendance.state.absent'],
          ] as const
        ).map(([tone, key]) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className={cn('size-3 rounded', CELL_CLASS[tone])} />
            {t(key)}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded', OFF_CLASS)} />
          {t('attendance.legend.dayOff')}
        </li>
        <li className="flex items-center gap-1.5">
          <span className={cn('size-3 rounded', LEAVE_CLASS)} />
          {t('attendance.leave.legend')}
        </li>
        {row.days.some((d) => d.workedUnmarked) && (
          <li className="flex items-center gap-1.5">
            <span className={cn('size-3 rounded', UNMARKED_CLASS)} />
            {t('attendance.state.unmarked')}
          </li>
        )}
        {row.days.some((d) => d.state === 'day_off' && d.holiday != null) && (
          <li className="flex items-center gap-1.5">
            <span className="flex size-3 items-center justify-center">
              <span className="size-1.5 rounded-full bg-sky-500" />
            </span>
            {t('attendance.legend.holiday')}
          </li>
        )}
      </ul>

      {day && (
        <DayDetail
          // Kun almashganda tarix o'z holatidan boshlansin.
          key={day.workDate}
          day={day}
          viewer={viewer}
          historyOpen={day.workDate === focusDate}
          onPhoto={setPhoto}
          onPlace={setPlace}
        />
      )}
      {photo && <AttendancePhotoLightbox target={photo} onClose={() => setPhoto(null)} />}
      {place && <AttendancePlaceDialog target={place} onClose={() => setPlace(null)} />}
    </div>
  );
}
