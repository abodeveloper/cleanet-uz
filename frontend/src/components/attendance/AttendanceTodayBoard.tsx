import { joinLabels } from '@/modules/text/join-text';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  CircleCheck,
  DoorOpen,
  Hourglass,
  LogOut,
  UserX,
  type LucideIcon,
  Check,
  MoreHorizontal,
  Pencil,
  ScanFace,
  X,
} from 'lucide-react';
import { useFormatDate, useLabels, useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { EmptyState, LoadingState, UserAvatar } from '@/components/common';
import { PersonCell } from '@/components/common/PersonCell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { MetricCard, type MetricTone } from '@/pages/dashboard/_components';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import {
  ATTENDANCE_GROUPS,
  addDays,
  attendanceGroup,
  businessToday,
  durationText,
  formatTimeOf,
  reviewReasonKey,
  todayMetrics,
  todayVerdict,
  type TodayMetricKind,
  useAttendanceToday,
  useReviewAttendance,
  type AttendanceGroup,
  type AttendanceTodayRow,
  placeText,
  shownLeave,
} from '@/modules/attendance';
import { useAuthStore } from '@/stores/auth-store';
import { AttendancePhotoButton } from './AttendancePhotoButton';
import { PersonDayDialog } from './PersonDayDialog';
import { AttendanceVerdictCard, PeriodSwitcher } from './AttendanceVerdictCard';
import {
  AttendancePhotoLightbox,
  type AttendancePhotoTarget,
} from './AttendancePhotoLightbox';
import {
  AttendanceRecordDialog,
  type AttendanceEditTarget,
} from './AttendanceRecordDialog';
import {
  AttendanceScheduleDialog,
  type AttendanceScheduleTarget,
} from './AttendanceScheduleDialog';
import { useManagerAccess } from '@/lib/use-manager-access';

/** Bo'lim sarlavhasidagi nuqta — ohang bo'lim nomidan oldin ko'rinadi. */
const GROUP_DOT: Record<AttendanceGroup, string> = {
  review: 'bg-amber-500',
  unmarked: 'bg-amber-500',
  absent: 'bg-destructive',
  missingCheckout: 'bg-amber-500',
  present: 'bg-emerald-500',
  notYet: 'bg-muted-foreground/40',
  left: 'bg-emerald-500/50',
  leave: 'bg-sky-400',
  off: 'bg-muted-foreground/25',
};

/** Tizim hukmi belgisi: kechikdi, erta ketdi. */
const FLAG_CLASS =
  'inline-flex rounded-full bg-amber-100 px-2 py-0.5 font-medium whitespace-nowrap text-amber-800 dark:bg-amber-400/12 dark:text-amber-300';

const METRIC_ICON: Record<TodayMetricKind, LucideIcon> = {
  arrived: CircleCheck,
  late: AlarmClock,
  earlyLeave: LogOut,
  absent: UserX,
  notYet: Hourglass,
  missingCheckout: DoorOpen,
  unmarked: BriefcaseBusiness,
};

const METRIC_TONE: Record<TodayMetricKind, MetricTone> = {
  arrived: 'green',
  late: 'amber',
  earlyLeave: 'amber',
  absent: 'red',
  notYet: 'blue',
  missingCheckout: 'amber',
  unmarked: 'amber',
};

/**
 * «Bugun» taxtasi.
 *
 * Tepada XULOSA bitta jumla bilan. Pastda BITTA jadval (Keldi / Ketdi /
 * Ishladi / Izoh ustunlari bir chiziqda), ichida HOLAT bo'yicha bo'lim
 * sarlavhalari: rahbardan amal kutayotganlar birinchi va amal tugmasi
 * qatorning O'ZIDA. Vaqti yo'q qatorda (kelmagan, dam olish) uchta bo'sh
 * katak o'rniga bitta jumla turadi — jadval «—» ga to'lmaydi.
 *
 * Ekranda diagramma, rangli chiziq va filtr YO'Q va bu ataylab. Ikki marta
 * rad etilgan: avval besh ustunli jadval («—» to'la kataklar), keyin
 * rangli kun chizig'i, ulush chizig'i va filtr tugmalari — foydalanuvchi
 * «sariq-yashil narsalarni tushunmayapman, elementlar ko'payib ketgan»
 * degan. Bo'limlarning o'zi filtr vazifasini bajaradi.
 */
export function AttendanceTodayBoard() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateAbsolute } = useFormatDate();
  const today = businessToday();
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<AttendanceEditTarget | null>(null);
  // Xodimning shu kuni to'liq — «Oy bo'yicha» ga o'tmasdan.
  const { attendance: mayCorrect } = useManagerAccess();
  const [dayOf, setDayOf] = useState<string | null>(null);
  // Kalendardan boshqa kun tuzatilsa — sarlavha o'sha kunniki.
  const [editLabel, setEditLabel] = useState<string | null>(null);
  const [scheduling, setScheduling] = useState<AttendanceScheduleTarget | null>(null);
  const [photo, setPhoto] = useState<AttendancePhotoTarget | null>(null);
  const { data, isLoading } = useAttendanceToday(date === today ? undefined : date);
  const review = useReviewAttendance();
  const isOwner = useAuthStore((st) => st.user?.role) === 'company_admin';

  const dateLabel = formatDateAbsolute(`${date}T12:00:00+05:00`);

  if (isLoading || !data) return <LoadingState kind="data" />;

  const counted = !data.trackedFrom || data.workDate >= data.trackedFrom;
  const verdict = todayVerdict(data.summary, { isToday: data.isToday, counted });
  const firstDay = data.enabledDate ?? data.workDate;
  // Sanoq boshlanmagan kunda holati yo'q qatorlar hech narsa aytmaydi.
  const visible = data.rows.filter((r) => r.state !== 'none');
  const rows = visible;
  const s = data.summary;
  const metrics = counted && s.expected > 0 ? todayMetrics(s, data.isToday) : [];

  const decide = (id: string, decision: 'approve' | 'reject') =>
    review.mutate(
      { id, decision },
      {
        onSuccess: () => appToast.success(`attendance.review.${decision}dToast`),
        onError: (err) => appToast.fromError(err),
      },
    );

  const edit = (r: AttendanceTodayRow, focus?: 'checkout') =>
    setEditing({
      userId: r.userId,
      fullName: r.fullName,
      day: r,
      focus,
      workEnd: r.schedule.workEnd,
      firstActivityAt: r.workedUnmarked ? r.firstActivityAt : null,
    });

  /** Vaqti yo'q qator (kelmagan, sababli, dam olish) — holati so'z bilan. */
  const describe = (r: AttendanceTodayRow): string => {
    const leave = shownLeave(r);
    if (leave) {
      const date = (d: string) => formatDateAbsolute(`${d}T12:00:00+05:00`);
      return [
        t(`attendance.leave.until.${leave.kind}`, { date: date(leave.to) }),
        leave.returnsOn && t('attendance.leave.returns', { date: date(leave.returnsOn) }),
      ]
        .filter(Boolean)
        .join('. ');
    }
    if (r.state === 'excused' && r.record?.absenceKind) {
      return t(`attendance.edit.mode.${r.record.absenceKind}`);
    }
    if (r.state === 'day_off') {
      return r.holiday != null
        ? t('attendance.holidays.dayIs', { name: r.holiday || t('attendance.holidays.unnamed') })
        : t('attendance.state.day_off');
    }
    if (r.workedUnmarked && r.firstActivityAt) {
      return t('attendance.board.unmarkedHint', {
        time: formatTimeOf(r.firstActivityAt),
      });
    }
    if (r.state === 'absent') return t('attendance.board.absentHint');
    return t('attendance.board.notYetHint');
  };

  const action = (r: AttendanceTodayRow, group: AttendanceGroup) => {
    if (!mayCorrect) return null;
    if (group === 'review' && r.record) {
      return (
        <>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={review.isPending}
            onClick={() => decide(r.record!.id, 'reject')}
          >
            <X className="size-4" />
            {t('attendance.review.reject')}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={review.isPending}
            onClick={() => decide(r.record!.id, 'approve')}
          >
            <Check className="size-4" />
            {t('attendance.review.approve')}
          </Button>
        </>
      );
    }
    if (group === 'unmarked') {
      return (
        <Button type="button" size="sm" variant="outline" onClick={() => edit(r)}>
          {t('attendance.board.setCheckIn')}
        </Button>
      );
    }
    if (group === 'absent' || group === 'missingCheckout') {
      return (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => edit(r, group === 'missingCheckout' ? 'checkout' : undefined)}
        >
          {t(group === 'absent' ? 'attendance.board.markReason' : 'attendance.board.setCheckout')}
        </Button>
      );
    }
    return null;
  };

  const renderRow = (r: AttendanceTodayRow, group: AttendanceGroup) => {
    const rec = r.record;
    const late = rec && rec.lateMinutes > 0 && r.late ? durationText(rec.lateMinutes) : null;
    const worked = rec?.workedMinutes != null ? durationText(rec.workedMinutes) : null;
    const early =
      rec && rec.earlyLeaveMinutes > 0 && r.earlyLeave ? durationText(rec.earlyLeaveMinutes) : null;
    const quiet = group === 'off' || group === 'notYet';
    return (
      <TableRow key={r.userId}>
        <TableCell>
          <button
            type="button"
            onClick={() => setDayOf(r.userId)}
            className="-m-1.5 flex items-center gap-3 rounded-lg p-1.5 text-left transition hover:bg-muted/60"
          >
            <UserAvatar avatarUrl={r.avatarUrl} fullName={r.fullName} className="size-10" />
            <PersonCell
              name={r.fullName}
              role={r.role}
              roleLabel={labels.positions[r.role as keyof typeof labels.roles]}
            />
          </button>
        </TableCell>

        {rec?.checkInAt ? (
          <>
            <TableCell>
              <p className="text-sm font-semibold tabular-nums">{formatTimeOf(rec.checkInAt)}</p>
              {rec.checkInSource && (
                <p className="text-xs text-muted-foreground">
                  {t(`attendance.source.${rec.checkInSource}`)}
                </p>
              )}
              {rec.checkInPhotoId && (
                <div className="mt-1">
                  <AttendancePhotoButton
                    onClick={() =>
                      setPhoto({
                        photoId: rec.checkInPhotoId as string,
                        caption: `${r.fullName} — ${t('attendance.columns.checkIn')} ${formatTimeOf(rec.checkInAt)}`,
                      })
                    }
                  />
                </div>
              )}
            </TableCell>
            <TableCell>
              {rec.checkOutAt ? (
                <>
                  <p className="text-sm font-semibold tabular-nums">
                    {formatTimeOf(rec.checkOutAt)}
                  </p>
                  {rec.checkOutSource && (
                    <p className="text-xs text-muted-foreground">
                      {t(`attendance.source.${rec.checkOutSource}`)}
                    </p>
                  )}
                  {rec.checkOutPhotoId && (
                    <div className="mt-1">
                      <AttendancePhotoButton
                        onClick={() =>
                          setPhoto({
                            photoId: rec.checkOutPhotoId as string,
                            caption: `${r.fullName} — ${t('attendance.columns.checkOut')} ${formatTimeOf(rec.checkOutAt)}`,
                          })
                        }
                      />
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {t(
                    group === 'missingCheckout'
                      ? 'attendance.board.notMarked'
                      : 'attendance.board.stillHere',
                  )}
                </p>
              )}
            </TableCell>
            <TableCell className="text-sm whitespace-nowrap tabular-nums">
              {worked ? t(worked.key, worked.params) : ''}
            </TableCell>
          </>
        ) : (
          // Vaqti yo'q qatorda uchta bo'sh katak o'rniga BITTA jumla —
          // jadval «—» belgilariga to'lib qolmasin.
          <TableCell colSpan={3}>
            <p className={cn('text-sm', quiet ? 'text-muted-foreground' : 'font-medium')}>
              {describe(r)}
            </p>
          </TableCell>
        )}

        <TableCell>
          {/* Ikki xil narsa aralashmasin: TIZIM hukmi — sariq belgi
              (kechikdi, erta ketdi), ODAM yozgani — yorlig'i bilan matn.
              Yorliqsiz turganda «bu ikkisi nima?» degan savol tug'ilgan. */}
          <div className="max-w-72 space-y-1.5 text-xs">
            {(r.rejectedAttempts ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => setDayOf(r.userId)}
                className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 font-medium whitespace-nowrap text-destructive hover:bg-destructive/15"
              >
                {t('attendance.board.rejectedAttempts', { count: r.rejectedAttempts ?? 0 })}
              </button>
            )}
            {(late || early) && (
              <div className="flex flex-wrap gap-1.5">
                {late && (
                  <span className={FLAG_CLASS}>
                    {t('attendance.board.lateBy', { duration: t(late.key, late.params) })}
                  </span>
                )}
                {early && (
                  <span className={FLAG_CLASS}>
                    {t('attendance.board.earlyBy', { duration: t(early.key, early.params) })}
                  </span>
                )}
              </div>
            )}
            {/* Sexdan tashqarida belgilagan (joyi tekshirilmaydigan lavozim) —
                hukm emas, ma'lumot: rahbar qayerdan belgilanganini ko'rsin. */}
            {group !== 'review' && rec?.checkInPlace?.zone === 'out' && (
              <p className="text-muted-foreground">
                {t('attendance.place.markedFrom', {
                  place: t(placeText(rec.checkInPlace).key, placeText(rec.checkInPlace).params),
                })}
              </p>
            )}
            {group === 'review' && rec && (
              <p className="text-amber-700 dark:text-amber-400">
                {rec.reviewReasons.map((x) => t(reviewReasonKey(x))).join(', ')}
                {rec.checkInDistance != null &&
                  `, ${t('attendance.review.distance', { meters: rec.checkInDistance })}`}
              </p>
            )}
            {(
              [
                ['in', rec?.checkInEdit],
                ['out', rec?.checkOutAt ? rec.checkOutEdit : null],
              ] as const
            ).map(
              ([side, edit]) =>
                edit?.note && (
                  <p key={side} className="text-muted-foreground">
                    <span className="font-medium text-foreground/70">
                      {t(`attendance.board.manual.${side}`)}
                    </span>{' '}
                    {edit.note}
                  </p>
                ),
            )}
            {rec?.note && !rec.checkInAt && <p className="text-muted-foreground">{rec.note}</p>}
            {!r.hasFace && (
              <p className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <ScanFace className="size-3" />
                {t('attendance.board.noFace')}
              </p>
            )}
          </div>
        </TableCell>

        <TableCell>
          <div className="flex items-center justify-end gap-2">
            {action(r, group)}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('attendance.board.actions')}
                >
                  <MoreHorizontal className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setDayOf(r.userId)}>
                  <CalendarDays className="size-4" />
                  {t('attendance.board.openDay')}
                </DropdownMenuItem>
                {mayCorrect ? (
                  <>
                <DropdownMenuItem onSelect={() => edit(r)}>
                  <Pencil className="size-4" />
                  {t('attendance.edit.title')}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    setScheduling({
                      userId: r.userId,
                      fullName: r.fullName,
                      own: r.ownSchedule ?? (r.customSchedule ? r.schedule : null),
                      effective: r.schedule,
                    })
                  }
                >
                  <CalendarClock className="size-4" />
                  {t('attendance.schedule.title')}
                </DropdownMenuItem>
                  </>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TableCell>
      </TableRow>
    );
  };

  const groups = ATTENDANCE_GROUPS.map((group) => ({
    group,
    rows: rows
      .filter((r) => attendanceGroup(r) === group)
      .sort((a, b) => a.fullName.localeCompare(b.fullName)),
  })).filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-4">
      <AttendanceVerdictCard
        switcher={
          <PeriodSwitcher
            label={date === today ? t('attendance.board.todayDate', { date: dateLabel }) : dateLabel}
            prevLabel={t('attendance.board.prevDay')}
            nextLabel={t('attendance.board.nextDay')}
            onPrev={() => setDate(addDays(date, -1))}
            onNext={() => setDate(addDays(date, 1))}
            prevDisabled={date <= firstDay}
            nextDisabled={date >= today}
          />
        }
        tone={verdict.tone}
        title={[
          t(verdict.key, verdict.params),
          data.summary.excused > 0 &&
            t('attendance.verdict.onLeave', { count: data.summary.excused }),
        ]
          .filter(Boolean)
          .join('. ')}
      >
        {!counted && (
          <p className="text-sm text-muted-foreground">
            {t('attendance.board.notCountedHint')}
          </p>
        )}
        {s.withoutFace > 0 && (
          <p className="text-sm text-muted-foreground">
            {t('attendance.board.withoutFace', { count: s.withoutFace })}
            {isOwner && (
              <>
                {', '}
                <Link
                  to="/settings?tab=faces"
                  className="font-medium text-primary underline underline-offset-2"
                >
                  {t('attendance.settings.enrollLink')}
                </Link>
              </>
            )}
          </p>
        )}
      </AttendanceVerdictCard>

      {metrics.length > 0 && (
        // «Belgilamasdan ishlagan» katagi faqat bor bo'lsa — o'shanda to'r
        // 3 × 2 bo'ladi: yolg'iz katak yangi qatorga tushmasin, oltita tor
        // ustunda esa yorliqlar kesilardi.
        <div
          className={cn(
            'grid grid-cols-2 gap-3 sm:grid-cols-3',
            metrics.length > 5 ? 'lg:grid-cols-3' : 'lg:grid-cols-5',
          )}
        >
          {metrics.map((metric) => (
            <MetricCard
              key={metric.kind}
              label={t(`attendance.board.metric.${metric.kind}`)}
              value={metric.count}
              icon={METRIC_ICON[metric.kind]}
              tone={metric.count > 0 ? METRIC_TONE[metric.kind] : 'default'}
              hint={
                metric.kind === 'absent' || metric.kind === 'notYet'
                  ? t(`attendance.board.metricHint.${metric.kind}`)
                  : undefined
              }
              sub={
                metric.kind === 'arrived'
                  ? joinLabels([
                      t('attendance.board.metric.of', { count: s.expected }),
                      s.excused > 0 && t('attendance.board.excused', { count: s.excused }),
                    ])
                  : undefined
              }
            />
          ))}
        </div>
      )}

      {groups.length === 0 ? (
        counted ? (
          <EmptyState
            title={t('attendance.board.emptyTitle')}
            description={t('attendance.board.emptyHint')}
          />
        ) : null
      ) : (
        <Card>
          <CardContent className="p-0">
            <Table phone="cards" phoneHideEmpty>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('attendance.columns.employee')}</TableHead>
                  <TableHead>{t('attendance.columns.checkIn')}</TableHead>
                  <TableHead>{t('attendance.columns.checkOut')}</TableHead>
                  <TableHead>{t('attendance.columns.worked')}</TableHead>
                  <TableHead>{t('attendance.columns.note')}</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {groups.flatMap(({ group, rows: groupRows }) => [
                  <TableRow key={`group-${group}`} className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={6} className="py-2.5">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className={cn('size-2 rounded-full', GROUP_DOT[group])} />
                        <span className="text-sm font-semibold">
                          {t(`attendance.board.group.${group}`)}
                        </span>
                        <span className="text-sm text-muted-foreground tabular-nums">
                          {groupRows.length}
                        </span>
                        {group === 'review' && (
                          <span className="text-xs text-muted-foreground">
                            {t('attendance.review.hint')}
                          </span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>,
                  ...groupRows.map((r) => renderRow(r, group)),
                ])}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {photo && <AttendancePhotoLightbox target={photo} onClose={() => setPhoto(null)} />}
      {dayOf && !editing && data && (
        <PersonDayDialog
          userId={dayOf}
          date={data.workDate}
          onClose={() => setDayOf(null)}
          onEditDay={(day) => {
            const person = data.rows.find((x) => x.userId === dayOf);
            setEditLabel(formatDateAbsolute(`${day.workDate}T12:00:00+05:00`));
            setEditing({
              userId: dayOf,
              fullName: person?.fullName ?? '',
              day,
              focus: day.missingCheckout ? 'checkout' : undefined,
              workEnd: person?.schedule.workEnd,
            });
          }}
        />
      )}
      {editing && (
        <AttendanceRecordDialog
          target={editing}
          dateLabel={editLabel ?? dateLabel}
          onClose={() => {
            setEditing(null);
            setEditLabel(null);
          }}
        />
      )}
      {scheduling && (
        <AttendanceScheduleDialog
          target={scheduling}
          onClose={() => setScheduling(null)}
        />
      )}
    </div>
  );
}
