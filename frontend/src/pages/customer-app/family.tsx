import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Check, LogOut, UserRound, Users, X } from 'lucide-react';
import { customerAppApi, type CustomerAppOverview } from '@/modules/customer-app';
import { formatPhoneDisplay } from '@/lib/phone';
import { overviewKey } from './orders';
import { confirmAsk, haptic, useApp } from './shared';
import { Card, Divider, IconBadge, Row } from './ui';

/** Kartadagi ism — ko'pincha birinchi so'z yetadi («Zuhra»), raqam bo'lsa raqam. */
function shortCardName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? '';
  return first.length >= 2 ? first : name.trim();
}

/** Kartaga o'tish — ikkala joy (Profil ro'yxati, bosh sahifa qatori) bitta yo'ldan. */
function useSwitchCard() {
  const { switchCard, webApp } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const open = async (customerId: string) => {
    if (!switchCard || busy) return;
    haptic(webApp, 'select');
    setBusy(customerId);
    try {
      await switchCard(customerId);
    } finally {
      setBusy(null);
    }
  };
  return { open, busy, enabled: !!switchCard };
}

/**
 * «Kimning kartasi» — Profil ichida (rahbar bilan kelishilgan, 2026-11-25:
 * bosh sahifa tepasidagi «Men · Zuhra» tugmalari rad etilgan). Almashish
 * kamdan-kam ish, shuning uchun sozlamalar yonida. Bitta karta — chizilmaydi.
 */
export function CardsGroup({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { open, busy, enabled } = useSwitchCard();
  const cards = data.viewer?.cards ?? [];
  if (cards.length < 2 || !enabled) return null;
  return (
    <div className="space-y-2">
      <p className="px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">
        {t('customerApp.family.cardsTitle')}
      </p>
      <Card className="px-4 py-1">
        {cards.map((c, i) => (
          <div key={c.customerId}>
            {i > 0 ? <Divider /> : null}
            <Row
              onClick={c.current || busy ? undefined : () => void open(c.customerId)}
              before={
                <IconBadge icon={c.self ? UserRound : Users} tone={c.self ? undefined : 'slate'} size={40} />
              }
              title={c.self ? t('customerApp.family.myCard') : c.name}
              subtitle={c.self ? undefined : t('customerApp.family.relativeCard')}
              after={
                c.current ? (
                  <Check className="size-5 text-(--accent)" aria-label={t('customerApp.family.current')} />
                ) : busy === c.customerId ? (
                  <span className="text-[13px] text-(--muted)">…</span>
                ) : null
              }
              chevron={!c.current}
            />
          </div>
        ))}
      </Card>
    </div>
  );
}

/**
 * Bosh sahifada — faqat YAQINNING kartasi ochiq bo'lganda: kimning kartasi
 * ekanini aytadi va bir bosishda o'zinikiga qaytaradi. O'z kartasida yo'q.
 */
export function FamilyCardLine({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { open, busy, enabled } = useSwitchCard();
  const cards = data.viewer?.cards ?? [];
  const current = cards.find((c) => c.current);
  const mine = cards.find((c) => c.self);
  if (!enabled || !current || current.self || !mine) return null;
  return (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => void open(mine.customerId)}
      className="ca-press mt-3 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold text-white"
      style={{ background: 'rgba(255,255,255,.16)' }}
    >
      <Users className="size-3.5 shrink-0" />
      <span className="truncate">{t('customerApp.family.viewing', { name: shortCardName(current.name) })}</span>
      <span className="text-white/60">·</span>
      <span className="shrink-0 underline underline-offset-2">{t('customerApp.family.backToMine')}</span>
    </button>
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
    if (!(await confirmAsk(webApp, { title: t('customerApp.family.leaveConfirm', { name: card.name }), confirm: t('customerApp.family.leave'), danger: true }))) return;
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
    if (!(await confirmAsk(webApp, { title: t('customerApp.family.removeConfirm', { name: who }), confirm: t('customerApp.family.remove'), danger: true }))) return;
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
