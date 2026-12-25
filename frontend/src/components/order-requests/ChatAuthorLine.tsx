import { UserAvatar } from '@/components/common/UserAvatar';

/**
 * Javobni KIM yozgani — pufak ichida, matn tepasida (egasi, 2026-12-25: AI
 * suhbatni topshirgach qaysi xodim javob bergani ko'rinmasdi). O'z javobida
 * ham ism turadi: suhbat boshqa operatorga o'tganda kimning gapi ekani aniq.
 */
export function ChatAuthorLine({
  author,
  fallback,
}: {
  author: { fullName: string; avatarUrl: string | null } | null | undefined;
  /** Muallif yozilmagan (masalan Instagram ilovasidan yuborilgan). */
  fallback?: string;
}) {
  if (!author && !fallback) return null;
  return (
    <p className="mb-0.5 flex min-w-0 items-center gap-1.5 text-xs font-semibold">
      {author ? (
        <UserAvatar
          avatarUrl={author.avatarUrl}
          fullName={author.fullName}
          className="size-4"
          fallbackClassName="bg-background/90 text-[8px] font-semibold text-primary"
        />
      ) : null}
      <span className="min-w-0 truncate">{author?.fullName ?? fallback}</span>
    </p>
  );
}
