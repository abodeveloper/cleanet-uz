import { useState } from 'react';
import {
  CalendarOff,
  CircleSlash,
  LogIn,
  LogOut,
  Trash2,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from '@/i18n';
import { appToast } from '@/lib/app-toast';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  formatMinuteOfDay,
  minuteOfDayOf,
  parseMinuteOfDay,
  useUpsertAttendanceRecord,
  type AttendanceAbsenceKind,
  type AttendanceDay,
} from '@/modules/attendance';

type Mode = 'came' | 'absent' | 'clear';

/**
 * Kelmagan kun IKKI xil: sababli yoki sababsiz. Ilgari «Kasal» va «Ruxsat
 * bilan» alohida tugma edi, lekin ikkalasining oqibati bir xil (sababli
 * kun) — foydalanuvchi «farqi nima?» deb so'ragan va u haqli: farq yo'q
 * edi. Aniq sabab (kasal, ta'til, to'y) baribir izohga yoziladi.
 * Bazadagi eski `sick` yozuvlari o'qilaveradi — ular ham «sababli».
 */
const KINDS: { key: 'excused' | 'unexcused'; kind: AttendanceAbsenceKind; icon: LucideIcon }[] = [
  { key: 'excused', kind: 'leave', icon: CalendarOff },
  { key: 'unexcused', kind: 'unexcused', icon: CircleSlash },
];

/** Tez-tez uchraydigan sabablar — bosilsa izohga yoziladi. */
const QUICK_NOTES = ['forgot', 'phoneDead', 'deviceDown'] as const;

export interface AttendanceEditTarget {
  userId: string;
  fullName: string;
  day: AttendanceDay;
  /**
   * Aniq vazifa bilan ochildi: `checkout` — ketishi belgilanmagan kun, ya'ni
   * yagona ish ketish vaqtini yozish. Oyna faqat shu maydonni so'raydi;
   * umumiy tuzatish «Boshqa narsani tuzatish» ortida.
   */
  focus?: 'checkout';
  /** Xodimning ish tugash vaqti (daqiqa) — tez tanlov uchun. */
  workEnd?: number;
  /**
   * Belgilamasdan ishlagan kun: tizimdagi birinchi amali. Oyna «Keldi» bilan
   * ochiladi va shu vaqt tez tanlov bo'lib turadi (majburlanmaydi — odam
   * undan oldinroq kelgan bo'lishi mumkin).
   */
  firstActivityAt?: string | null;
}

/** Katta tanlov tugmasi: ikonka, nom va bir qator izoh. */
function Choice({
  icon: Icon,
  title,
  hint,
  selected,
  tone = 'primary',
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  selected: boolean;
  tone?: 'primary' | 'danger';
  onClick: () => void;
}) {
  const active = tone === 'danger' ? 'bg-destructive/10 ring-destructive/50' : 'bg-primary/10 ring-primary/50';
  const iconActive =
    tone === 'danger' ? 'bg-destructive text-white' : 'bg-primary text-primary-foreground';
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-2xl p-3 text-left ring-1 transition',
        selected ? active : 'bg-muted/40 ring-transparent hover:bg-muted/70',
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl transition',
          selected ? iconActive : 'bg-background text-muted-foreground',
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-semibold">{title}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </button>
  );
}

/** Kun kartasidagi bitta vaqt: belgi, nomi, katta vaqt va ostida qanday belgilangani. */
function TimeCell({
  icon: Icon,
  tone,
  label,
  value,
  hint,
}: {
  icon: LucideIcon;
  tone: 'ok' | 'warn';
  label: string;
  value: string;
  hint: string | null;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3.5">
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-xl',
          tone === 'ok'
            ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
            : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400',
        )}
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-lg leading-tight font-semibold tabular-nums">{value}</p>
        {hint && <p className="truncate text-xs text-muted-foreground">{hint}</p>}
      </div>
    </div>
  );
}

/**
 * Yozuvni qo'lda kiritish / tuzatish.
 *
 * Savol ikki qadamda: avval «Keldi» yoki «Kelmadi», keyin o'shaning
 * tafsiloti (vaqt yoki sabab turi). Ilgari beshta bir xil tugma ustma-ust
 * turardi — «Keldi», uchta «Kelmadi — …» va «Yozuvni o'chirish» teng
 * huquqda; o'chirish esa kamdan-kam kerak bo'ladigan amal, shuning uchun
 * u endi pastdagi alohida tugma.
 *
 * Izoh MAJBURIY (qaror serverda): qo'lda yozilgan har yozuv nimaga
 * asoslanganini aytishi kerak.
 */
export function AttendanceRecordDialog({
  target,
  dateLabel,
  onClose,
}: {
  target: AttendanceEditTarget;
  dateLabel: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useUpsertAttendanceRecord();
  const r = target.day.record;
  const [mode, setMode] = useState<Mode>(
    r?.absenceKind ||
      (!r?.checkInAt && target.day.state === 'absent' && !target.firstActivityAt)
      ? 'absent'
      : 'came',
  );
  const [kind, setKind] = useState<AttendanceAbsenceKind | null>(r?.absenceKind ?? null);
  const [checkIn, setCheckIn] = useState(
    r?.checkInAt ? formatMinuteOfDay(minuteOfDayOf(r.checkInAt)) : '',
  );
  const [checkOut, setCheckOut] = useState(
    r?.checkOutAt ? formatMinuteOfDay(minuteOfDayOf(r.checkOutAt)) : '',
  );
  const [note, setNote] = useState('');
  const [expanded, setExpanded] = useState(false);
  // Ketishi belgilanmagan kun: kelish FAKT (o'qish uchun), so'raladigani —
  // faqat ketish vaqti. Avval umumiy oyna ochilardi: «Keldi/Kelmadi»
  // tanlovi va kelish maydoni birinchi turar, kerakli bo'sh maydon esa
  // ikkinchi o'rinda edi — kelishni adashib o'zgartirish xavfi bor edi.
  const focusCheckout =
    target.focus === 'checkout' && !expanded && Boolean(r?.checkInAt) && !r?.checkOutAt;
  // Dam olish / bayram kuni: xodim kutilmagan, ya'ni «kelmadi» bo'lmaydi —
  // faqat kelgan bo'lsa vaqti yoziladi. Eski xato yozuv (shu kunga
  // qo'yilgan «kelmadi») bo'lsa tanlov qoladi: uni olib tashlash kerak.
  const offDay =
    (target.day.workDay === false || target.day.state === 'day_off') &&
    !r?.absenceKind;
  const workEndText =
    target.workEnd != null ? formatMinuteOfDay(target.workEnd) : null;
  const firstActivityText = target.firstActivityAt
    ? formatMinuteOfDay(minuteOfDayOf(target.firstActivityAt))
    : null;

  const inMinute = parseMinuteOfDay(checkIn);
  const outMinute = checkOut ? parseMinuteOfDay(checkOut) : null;
  // Sabab O'ZGARGAN vaqtga yoziladi (kelish va ketish alohida saqlanadi),
  // shuning uchun qaysi biri o'zgargani yorliqda aytiladi.
  const initialIn = r?.checkInAt ? minuteOfDayOf(r.checkInAt) : null;
  const initialOut = r?.checkOutAt ? minuteOfDayOf(r.checkOutAt) : null;
  const inChanged = inMinute !== initialIn;
  const outChanged = outMinute !== initialOut;
  const changed = mode !== 'came' || inChanged || outChanged;
  const valid =
    changed &&
    note.trim().length >= 3 &&
    (mode === 'clear' ||
      (mode === 'absent' && kind !== null) ||
      (mode === 'came' && inMinute !== null && (!checkOut || outMinute !== null)));

  // Izoh yorlig'i va namunasi TANLOVGA qarab: «Sababsiz» tanlanganda
  // «Masalan: kasal…» degan namuna tanlovga zid edi.
  const noteKind =
    mode === 'clear'
      ? 'clear'
      : mode === 'came'
        ? inChanged && !outChanged
          ? 'cameIn'
          : outChanged && !inChanged
            ? 'cameOut'
            : 'came'
        : kind === 'unexcused'
          ? 'unexcused'
          : 'excused';

  const submit = () => {
    save.mutate(
      {
        userId: target.userId,
        workDate: target.day.workDate,
        note: note.trim(),
        ...(mode === 'came'
          ? { checkInMinute: inMinute, checkOutMinute: outMinute }
          : mode === 'absent' && kind
            ? { absenceKind: kind }
            : {}),
      },
      {
        onSuccess: () => {
          appToast.success('attendance.edit.savedToast');
          onClose();
        },
        onError: (err) => appToast.fromError(err),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t(focusCheckout ? 'attendance.edit.checkoutTitle' : 'attendance.edit.title')}
          </DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-5">
          {focusCheckout && r?.checkInAt ? (
            // Kun kartasi: kim, qaysi kun va ikki vaqt yonma-yon — kelish
            // FAKT, ketish esa so'ralayotgan bo'sh joy (kiritilgach shu
            // yerda ko'rinadi). Avval ism kartasi va alohida «Keldi 08:49»
            // qatori bir-biridan uzilib turardi.
            <div className="overflow-hidden rounded-2xl ring-1 ring-border/60">
              <div className="flex items-center justify-between gap-3 bg-muted/40 px-4 py-2.5">
                <p className="min-w-0 truncate text-sm font-semibold">{target.fullName}</p>
                <p className="shrink-0 text-sm text-muted-foreground">{dateLabel}</p>
              </div>
              <div className="grid grid-cols-2 divide-x divide-border/60">
                <TimeCell
                  icon={LogIn}
                  tone="ok"
                  label={t('attendance.columns.checkIn')}
                  value={checkIn}
                  hint={r.checkInSource ? t(`attendance.source.${r.checkInSource}`) : null}
                />
                <TimeCell
                  icon={LogOut}
                  tone={outMinute !== null ? 'ok' : 'warn'}
                  label={t('attendance.columns.checkOut')}
                  value={outMinute !== null ? checkOut : '— : —'}
                  hint={t(
                    outMinute !== null ? 'attendance.source.manual' : 'attendance.board.notMarked',
                  )}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 px-4 py-3">
              <p className="min-w-0 truncate text-sm font-semibold">{target.fullName}</p>
              <p className="shrink-0 text-sm text-muted-foreground">{dateLabel}</p>
            </div>
          )}

          {focusCheckout && r?.checkInAt ? (
            <div className="space-y-3">
              <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                {t('attendance.edit.checkOutAsk')}
                <Input
                  type="time"
                  autoFocus
                  value={checkOut}
                  onChange={(e) => setCheckOut(e.target.value)}
                />
              </label>
              {workEndText && (
                // Eng ko'p uchraydigan javob: ish oxirida ketgan, belgilashni
                // unutgan. Tanlanadi, lekin majburlanmaydi.
                <button
                  type="button"
                  onClick={() => setCheckOut(workEndText)}
                  className={cn(
                    'h-8 rounded-full px-3 text-xs font-medium transition',
                    checkOut === workEndText
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:text-foreground',
                  )}
                >
                  {t('attendance.edit.workEndQuick', { time: workEndText })}
                </button>
              )}
            </div>
          ) : mode === 'clear' ? (
            <InfoCallout tone="warning" title={t('attendance.edit.remove')}>
              {t('attendance.edit.clearHint')}
            </InfoCallout>
          ) : (
            <>
              {offDay ? (
                <p className="rounded-2xl bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
                  {target.day.holiday != null
                    ? t('attendance.edit.offDayHoliday', {
                        name: target.day.holiday || t('attendance.holidays.unnamed'),
                      })
                    : t('attendance.edit.offDay')}
                </p>
              ) : (
              <div className="grid grid-cols-2 gap-2">
                <Choice
                  icon={LogIn}
                  title={t('attendance.edit.came')}
                  selected={mode === 'came'}
                  onClick={() => setMode('came')}
                />
                <Choice
                  icon={UserX}
                  title={t('attendance.edit.absent')}
                  tone="danger"
                  selected={mode === 'absent'}
                  onClick={() => setMode('absent')}
                />
              </div>
              )}

              {mode === 'came' ? (
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    {t('attendance.edit.checkIn')}
                    <Input
                      type="time"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                    />
                    {r?.checkInEdit?.note && !inChanged && (
                      <span className="block font-normal">
                        {t('attendance.edit.enteredBefore', { note: r.checkInEdit.note })}
                      </span>
                    )}
                    {firstActivityText && (
                      <button
                        type="button"
                        onClick={() => setCheckIn(firstActivityText)}
                        className={cn(
                          'h-8 self-start rounded-full px-3 text-xs font-medium transition',
                          checkIn === firstActivityText
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-muted text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {t('attendance.edit.firstActivityQuick', { time: firstActivityText })}
                      </button>
                    )}
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
                    {t('attendance.edit.checkOut')}
                    <Input
                      type="time"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                    />
                    {r?.checkOutEdit?.note && !outChanged && (
                      <span className="block font-normal">
                        {t('attendance.edit.enteredBefore', { note: r.checkOutEdit.note })}
                      </span>
                    )}
                  </label>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    {t('attendance.edit.kindLabel')}
                  </p>
                  <div className="grid gap-2">
                    {KINDS.map((k) => (
                      <Choice
                        key={k.key}
                        icon={k.icon}
                        title={t(`attendance.edit.kind.${k.key}`)}
                        hint={t(`attendance.edit.kindHint.${k.key}`)}
                        tone={k.key === 'unexcused' ? 'danger' : 'primary'}
                        selected={
                          kind !== null && (kind === 'unexcused') === (k.key === 'unexcused')
                        }
                        onClick={() => setKind(k.kind)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {changed || focusCheckout ? (
          <div className="space-y-2">
            <label className="flex flex-col gap-1.5 text-xs font-medium text-muted-foreground">
              <span>
                {t(`attendance.edit.noteLabel.${noteKind}`)}
                <span className="text-destructive"> *</span>
              </span>
              <Textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t(`attendance.edit.notePlaceholders.${noteKind}`)}
              />
            </label>
            {mode === 'came' && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_NOTES.map((q) => {
                  const text = t(`attendance.edit.quick.${q}`);
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setNote(text)}
                      className={cn(
                        'h-8 rounded-full px-3 text-xs font-medium transition',
                        note === text
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
          ) : (
            <p className="rounded-2xl bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
              {t('attendance.edit.unchanged')}
            </p>
          )}
        </DialogBody>
        <DialogFooter>
          {focusCheckout ? (
            <Button
              type="button"
              variant="ghost"
              className="sm:mr-auto"
              onClick={() => setExpanded(true)}
            >
              {t('attendance.edit.moreEdits')}
            </Button>
          ) : r &&
            (mode === 'clear' ? (
              <Button
                type="button"
                variant="ghost"
                className="sm:mr-auto"
                onClick={() => setMode(r.absenceKind ? 'absent' : 'came')}
              >
                {t('attendance.edit.keep')}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive sm:mr-auto"
                onClick={() => setMode('clear')}
              >
                <Trash2 className="size-4" />
                {t('attendance.edit.remove')}
              </Button>
            ))}
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            variant={mode === 'clear' ? 'destructive' : 'default'}
            disabled={!valid || save.isPending}
            onClick={submit}
          >
            {t(mode === 'clear' ? 'attendance.edit.removeConfirm' : 'common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
