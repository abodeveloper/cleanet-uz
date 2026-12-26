import { LeadAvatar } from '@/components/order-requests/LeadAvatar';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Checkbox } from '@/components/ui/checkbox';
import { useNow } from '@/hooks/useNow';
import { useFormatDate, useTranslation } from '@/i18n';
import { businessDayKey, formatTimeOfDay } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { requestPreview, waitTone, type InboxItem } from '@/modules/order-requests';
import { WAIT_TONE } from '@/modules/order-requests/utils/inbox-row-state';
import { requestDisplayName } from '@/modules/order-requests/utils/request-text';
import { useAuthStore } from '@/stores/auth-store';

const K = 'orderRequests.inbox';
/** Ikki vaqtdan keyingisi: mijoz oxirgi xabardan keyin so'rov ham yuborgan bo'lishi mumkin. */
const latest = (a?: string | null, b?: string | null) => (a && b ? (a > b ? a : b) : (a ?? b ?? null));
type T = (k: string, p?: Record<string, string | number>) => string;

function waitText(since: string, now: number, t: T) {
  const minutes = Math.max(0, Math.round((now - Date.parse(since)) / 60_000));
  if (minutes < 60) return t(`${K}.wait.minutes`, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t(`${K}.wait.hours`, { count: hours });
  return t(`${K}.wait.days`, { count: Math.floor(hours / 24) });
}

/**
 * Ro'yxat qatori — ikki satr (egasi tasdiqlagan maket, 2026-12-25): kim va
 * oxirgi gap; o'ngda bitta vaqt. Holat so'zi yozilmaydi: u ro'yxat sarlavhasida.
 */
export function InboxRow({
  item,
  slaMinutes,
  active,
  checked,
  showOwner,
  onPick,
}: {
  item: InboxItem;
  slaMinutes: number;
  active: boolean;
  /** Belgilash rejimida — tanlanganmi (`undefined` — rejim o'chiq). */
  checked?: boolean;
  /** «Hammasi» da — kimniki ekani (kichik surat). */
  showOwner: boolean;
  onPick: () => void;
}) {
  const { t } = useTranslation();
  const { formatDate, locale } = useFormatDate();
  const userId = useAuthStore((s) => s.user?.id);
  const now = useNow();
  const { inbox } = item;
  const name = requestDisplayName(item, t);
  const preview = requestPreview(item, userId, t);

  const clock = (iso: string) =>
    businessDayKey(iso) === businessDayKey(new Date(now).toISOString())
      ? formatTimeOfDay(iso, locale)
      : formatDate(iso);
  const waiting = inbox.group === 'waiting' && inbox.waitingSince ? inbox.waitingSince : null;
  const planned =
    (inbox.group === 'due' || inbox.group === 'later') && item.callbackAt ? item.callbackAt : null;
  // Javob muddati sozlangan bo'lsa: oshgan — qizil, yarmidan o'tgan — sariq.
  // Va'da qilingan qo'ng'iroq vaqti o'tgan bo'lsa ham qizil.
  const tone = WAIT_TONE[inbox.group === 'due' ? 'late' : waiting ? waitTone(waiting, now, slaMinutes) : 'ok'];
  const time = waiting
    ? waitText(waiting, now, t)
    : clock(
        planned ??
          latest(inbox.lastMessage?.at, item.source === 'telegram' ? item.submittedAt : null) ??
          item.lastMissedCallAt ??
          item.createdAt,
      );

  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        aria-current={active || undefined}
        className={cn(
          'flex w-full items-center gap-3 px-4 py-3 text-left outline-none focus-visible:bg-muted/60',
          active ? 'bg-primary/10' : 'hover:bg-muted/50',
        )}
      >
        {checked !== undefined ? (
          <Checkbox checked={checked} className="shrink-0" tabIndex={-1} aria-hidden />
        ) : null}
        <LeadAvatar
          name={name}
          src={item.instagram?.profilePic ?? null}
          source={item.source}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{name}</span>
            <span className={cn('shrink-0 text-xs tabular-nums', tone)}>{time}</span>
          </span>
          <span className="mt-0.5 flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{preview}</span>
            {showOwner && item.owner ? (
              <span title={`${t(`${K}.owner.label`)}: ${item.owner.fullName ?? '—'}`}>
                <UserAvatar
                  avatarUrl={item.owner.avatarUrl}
                  fullName={item.owner.fullName ?? '?'}
                  className="size-5"
                  fallbackClassName="bg-muted text-[9px] font-semibold text-muted-foreground"
                />
              </span>
            ) : null}
          </span>
        </span>
      </button>
    </li>
  );
}
