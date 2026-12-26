import { Sparkles, UserRoundX } from 'lucide-react';
import { UserAvatar } from '@/components/common/UserAvatar';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatPhoneOrDash } from '@/lib/phone';
import { useLeadHolders, type LeadHolder } from '@/modules/order-requests';
import { useAuthStore } from '@/stores/auth-store';

const K = 'orderRequests.inbox.holders';

/**
 * Tanlangan ro'yxat bo'sh: ochiq murojaatlar hozir KIMDA (egasi, 2026-12-27). Ilgari
 * bu yerda bo'sh rasm, tabda esa «Hammasi 0» turardi — operator ish yo'q deb
 * o'ylardi, aslida AI va boshqa xodim mijoz bilan gaplashayotgan edi.
 */
export function LeadHoldersPanel({ onOpen }: { onOpen: (patch: { scope: string; id: string | null }) => void }) {
  const { t } = useTranslation();
  const { data } = useLeadHolders(true);
  if (!data) return null;
  return (
    <div className="m-auto w-full max-w-[38rem] space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-lg font-semibold leading-snug tracking-tight">
          {data.need ? t(`${K}.need`, { count: data.need }) : t(`${K}.clear`)}
        </h2>
        {data.open ? (
          <p className="text-sm text-muted-foreground">{t(`${K}.who`, { count: data.open })}</p>
        ) : null}
      </div>
      {data.holders.length ? (
        <ul className="divide-y divide-divider overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
          {data.holders.map((h) => (
            <HolderRow key={h.ownerId ?? h.kind} holder={h} onOpen={onOpen} />
          ))}
          {data.morePeople ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">
              {t(`${K}.morePeople`, { count: data.morePeople })}
            </li>
          ) : null}
        </ul>
      ) : null}
      {data.holders.some((h) => h.kind === 'ai') ? (
        <p className="text-sm text-muted-foreground">{t(`${K}.aiHint`)}</p>
      ) : null}
    </div>
  );
}

function HolderRow({
  holder: h,
  onOpen,
}: {
  holder: LeadHolder;
  onOpen: (patch: { scope: string; id: string | null }) => void;
}) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.user?.id) === h.ownerId;
  const name = h.fullName ?? '—';
  const title =
    h.kind === 'person'
      ? me
        ? t(`${K}.me`, { count: h.open })
        : t(`${K}.person`, { name, count: h.open })
      : t(`${K}.${h.kind}`, { count: h.open });
  const names = h.names.map((n) =>
    n ? (/^\+?\d{9,}$/.test(n) ? formatPhoneOrDash(n) : n) : t('orderRequests.inbox.guest'),
  );
  const rest = h.open - names.length;
  const scope = h.kind === 'nobody' ? 'unowned' : me ? 'mine' : 'all';
  return (
    <li className="flex items-center gap-3.5 px-4 py-3.5">
      {h.kind === 'person' ? (
        <UserAvatar
          fullName={name}
          avatarUrl={h.avatarUrl}
          className="size-10"
          fallbackClassName="bg-muted text-sm font-semibold text-foreground"
        />
      ) : (
        <span
          className={
            h.kind === 'ai'
              ? 'flex size-10 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-700 dark:text-violet-300'
              : 'flex size-10 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-400'
          }
        >
          {h.kind === 'ai' ? <Sparkles className="size-5" aria-hidden /> : <UserRoundX className="size-5" aria-hidden />}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[15px] font-semibold leading-snug">{title}</span>
        <span className="block break-words text-sm leading-snug text-muted-foreground">
          {names.join(', ')}
          {rest > 0 ? ` ${t(`${K}.more`, { count: rest })}` : ''}
        </span>
      </span>
      <Button
        variant="outline"
        className="shrink-0 max-sm:h-11"
        aria-label={`${t(`${K}.see`)}: ${title}`}
        onClick={() => onOpen({ scope, id: h.onlyId })}
      >
        {t(`${K}.see`)}
      </Button>
    </li>
  );
}
