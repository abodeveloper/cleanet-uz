import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  eventChanges,
  formatTimeOf,
  type AttendanceEvent,
  type AttendanceEventType,
} from '@/modules/attendance';
import { AttendancePhotoButton } from './AttendancePhotoButton';
import type { AttendancePhotoTarget } from './AttendancePhotoLightbox';

/** Nuqta rangi: xodimning o'zi — yashil, qo'lda — sariq, rad/o'chirish — qizil. */
const DOT: Record<AttendanceEventType, string> = {
  check_in: 'bg-emerald-500',
  check_out: 'bg-emerald-500',
  check_out_undone: 'bg-emerald-500',
  manual: 'bg-amber-500',
  absence: 'bg-amber-500',
  review_approved: 'bg-emerald-500',
  review_rejected: 'bg-destructive',
  removed: 'bg-destructive',
  face_rejected: 'bg-destructive',
};

/** Xodimning o'zi belgilagan hodisa — vaqti chapda turibdi, takrorlanmaydi. */
const SELF_MARKS: ReadonlySet<AttendanceEventType> = new Set([
  'check_in',
  'check_out',
  'check_out_undone',
]);

/**
 * Bir kunning tarixi — vaqt chizig'i: chapda soat, nuqta, o'ngda KIM nima
 * qilgani bitta jumla bilan; ostida nimadan nimaga o'zgargani va sababi.
 *
 * Har hodisa aynan shu uch qatordan iborat va ortiqcha takror yo'q:
 * xodim o'zi belgilaganda vaqt allaqachon chapda turibdi («Keldi: 12:40»
 * deb yana yozilmaydi), o'chirilganda esa ikki alohida «→ olib tashlandi»
 * o'rniga bitta chizilgan qator. Ilgari shular ustma-ust turib, ro'yxat
 * tartibsiz ko'rinardi.
 *
 * Rahbar (kalendar oynasi) va xodimning o'zi («Mening davomatim») bitta
 * ro'yxatni ko'radi; suratlar faqat rahbar va menejerga keladi.
 */
export function AttendanceHistoryList({
  events,
  loading,
  onPhoto,
}: {
  events: AttendanceEvent[] | undefined;
  loading: boolean;
  onPhoto?: (target: AttendancePhotoTarget) => void;
}) {
  const { t } = useTranslation();
  if (loading || !events) return <p className="text-xs text-muted-foreground">…</p>;
  if (events.length === 0) {
    return <p className="text-xs text-muted-foreground">{t('attendance.history.empty')}</p>;
  }
  return (
    <ol>
      {events.map((e, i) => {
        const rejected = e.type === 'face_rejected';
        const changes = SELF_MARKS.has(e.type) ? [] : eventChanges(e);
        const last = i === events.length - 1;
        return (
          <li key={e.id} className="flex gap-3">
            <span className="w-10 shrink-0 pt-0.5 text-right text-xs font-semibold tabular-nums">
              {formatTimeOf(e.at)}
            </span>
            {/* Nuqta va uni keyingisiga ulaydigan chiziq. */}
            <span className="flex flex-col items-center">
              <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', DOT[e.type])} />
              {!last && <span className="mt-1 w-px flex-1 bg-border" />}
            </span>
            <div className={cn('min-w-0 flex-1 space-y-1', !last && 'pb-4')}>
              <p className="text-sm leading-snug">
                <span className={cn('font-semibold', rejected && 'text-destructive')}>
                  {e.actorName ?? t('attendance.history.unknownActor')}
                </span>{' '}
                <span className={rejected ? 'text-destructive' : 'text-foreground/80'}>
                  {t(`attendance.history.type.${e.type}`)}
                </span>
              </p>

              {(e.source && e.source !== 'manual') || (e.photoId && onPhoto) ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {e.source && e.source !== 'manual' && (
                    <span className="inline-flex h-6 items-center rounded-full bg-muted px-2 text-[11px] font-medium text-muted-foreground">
                      {t(`attendance.source.${e.source}`)}
                    </span>
                  )}
                  {e.photoId && onPhoto && (
                    <AttendancePhotoButton
                      onClick={() =>
                        onPhoto({
                          photoId: e.photoId as string,
                          caption: `${t(`attendance.history.type.${e.type}`)} ${formatTimeOf(e.at)}`,
                        })
                      }
                    />
                  )}
                </div>
              ) : null}

              {changes.length > 0 &&
                (e.type === 'removed' ? (
                  <p className="text-xs text-muted-foreground tabular-nums line-through">
                    {changes
                      .map((c) => `${t(`attendance.history.field.${c.field}`)} ${c.from ?? ''}`)
                      .join(' · ')}
                  </p>
                ) : (
                  changes.map((c) => (
                    <p key={c.field} className="text-xs text-muted-foreground tabular-nums">
                      {t(`attendance.history.field.${c.field}`)}{' '}
                      {c.from && <span className="line-through">{c.from}</span>}
                      {c.from && ' → '}
                      <span className="font-semibold text-foreground">
                        {c.to ?? t('attendance.history.cleared')}
                      </span>
                    </p>
                  ))
                ))}

              {e.type === 'absence' && e.after?.absenceKind && (
                <p className="text-xs text-muted-foreground">
                  {t(`attendance.edit.mode.${e.after.absenceKind}`)}
                </p>
              )}

              {e.note && !rejected && (
                <p className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground/70">
                    {t('attendance.month.reason')}
                  </span>{' '}
                  {e.note}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
