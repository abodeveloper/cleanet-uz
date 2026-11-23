import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, LogOut, UserRound, Users, X } from 'lucide-react';
import { customerAppApi, type CustomerAppOverview } from '@/modules/customer-app';
import { formatPhoneDisplay } from '@/lib/phone';
import { cn } from '@/lib/utils';
import { overviewKey } from './orders';
import { confirmAsk, haptic, useApp } from './shared';
import { Card, Divider, IconBadge, Row } from './ui';

/** Kartadagi ism — ko'pincha birinchi so'z yetadi («Zuhra»), raqam bo'lsa raqam. */
function shortCardName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first.length >= 2 ? first : name.trim();
}

/**
 * Kartalar tanlovi — «Men · Zuhra». Bitta Telegram bir nechta kartani
 * kuzatsa (oila a'zosi) bir bosishda almashadi: chiqib-kirish yo'q.
 * Bitta karta bo'lsa chizilmaydi.
 */
export function CardSwitcher({ data }: { data: CustomerAppOverview }) {
  const { t, switchCard, webApp } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const cards = data.viewer?.cards ?? [];
  if (cards.length < 2 || !switchCard) return null;
  return (
    <div
      role="tablist"
      aria-label={t('customerApp.family.switchLabel')}
      className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]"
    >
      {cards.map((c) => (
        <button
          key={c.customerId}
          type="button"
          role="tab"
          aria-selected={c.current}
          disabled={busy !== null}
          onClick={async () => {
            if (c.current) return;
            haptic(webApp, 'select');
            setBusy(c.customerId);
            try {
              await switchCard(c.customerId);
            } finally {
              setBusy(null);
            }
          }}
          className={cn(
            'ca-press flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-bold transition-colors',
            c.current ? 'bg-white text-(--accent)' : 'bg-white/18 text-white',
            busy === c.customerId && 'opacity-70',
          )}
        >
          {c.self ? <UserRound className="size-4" /> : <Users className="size-4" />}
          {c.self ? t('customerApp.family.me') : shortCardName(c.name)}
        </button>
      ))}
    </div>
  );
}

/**
 * Oila a'zosining kartasi ochiq — «Profil» da: kimning kartasi, botdagi
 * xabarlar (o'chirish / yoqish) va kuzatishni to'xtatish.
 */
export function FamilyViewGroup({ data }: { data: CustomerAppOverview }) {
  const { t, locale, webApp, go } = useApp();
  const qc = useQueryClient();
  const card = data.viewer?.cards.find((c) => c.current);
  const [busy, setBusy] = useState(false);
  if (!card) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      await customerAppApi.muteCard(card.customerId, !card.muted);
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: overviewKey(locale) });
    } finally {
      setBusy(false);
    }
  };
  const leave = async () => {
    if (!(await confirmAsk(webApp, t('customerApp.family.leaveConfirm', { name: card.name })))) return;
    setBusy(true);
    try {
      await customerAppApi.leaveCard(card.customerId);
      haptic(webApp, 'success');
      go();
      await qc.resetQueries({ queryKey: ['customer-app'] });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <p className="px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">
        {t('customerApp.family.groupTitle')}
      </p>
      <Card className="px-4 py-1">
        <Row
          onClick={busy ? undefined : () => void toggle()}
          before={<IconBadge icon={card.muted ? BellOff : BellRing} size={40} />}
          title={card.muted ? t('customerApp.family.mutedTitle') : t('customerApp.family.notifyTitle')}
          subtitle={card.muted ? t('customerApp.family.mutedText') : t('customerApp.family.notifyText')}
        />
        <Divider />
        <Row
          onClick={busy ? undefined : () => void leave()}
          before={<IconBadge icon={LogOut} tone="slate" size={40} />}
          title={t('customerApp.family.leave')}
          subtitle={t('customerApp.family.leaveText')}
        />
      </Card>
    </div>
  );
}

/** Egasiga — kartasini kim kuzatadi, olib tashlash bilan. Hech kim bo'lmasa chizilmaydi. */
export function FollowersGroup({ data }: { data: CustomerAppOverview }) {
  const { t, locale, webApp } = useApp();
  const qc = useQueryClient();
  const followers = data.viewer?.followers ?? [];
  if (data.viewer?.family || followers.length === 0) return null;
  const remove = async (f: (typeof followers)[number]) => {
    const who = f.name ?? formatPhoneDisplay(f.phone);
    if (!(await confirmAsk(webApp, t('customerApp.family.removeConfirm', { name: who })))) return;
    await customerAppApi.removeFollower(f.id);
    haptic(webApp, 'success');
    await qc.invalidateQueries({ queryKey: overviewKey(locale) });
  };
  return (
    <div className="space-y-2">
      <p className="px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">
        {t('customerApp.family.followersTitle')}
      </p>
      <Card className="px-4 py-1">
        {followers.map((f, i) => (
          <div key={f.id}>
            {i > 0 ? <Divider /> : null}
            <div className="flex items-center gap-3 py-3">
              <IconBadge icon={Users} size={40} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15.5px] font-semibold leading-snug">
                  {f.name ?? formatPhoneDisplay(f.phone)}
                  {f.note ? <span className="font-normal text-(--muted)"> · {f.note}</span> : null}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-(--muted)">
                  {f.name ? `${formatPhoneDisplay(f.phone)} · ` : ''}
                  {t('customerApp.family.followerText')}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void remove(f)}
                aria-label={t('customerApp.family.remove')}
                className="ca-press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-(--card-2) text-(--muted)"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}
