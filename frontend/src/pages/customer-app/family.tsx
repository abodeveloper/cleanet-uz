import { useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { BellOff, BellRing, Check, LogOut, MoreHorizontal, UserRound, Users, X } from 'lucide-react';
import { customerAppApi, type CustomerAppFamilyCard, type CustomerAppOverview } from '@/modules/customer-app';
import { formatPhoneDisplay } from '@/lib/phone';
import { overviewKey } from './orders';
import { confirmAsk, haptic, useApp } from './shared';
import { Card, CenterSheet, Divider, IconBadge, PrimaryButton, ToggleSwitch } from './ui';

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
 * «Kimning buyurtmalari» — Profil ichida (rahbar bilan kelishilgan, 2026-11-25:
 * bosh sahifa tepasidagi «Men · Zuhra» tugmalari rad etilgan). Qator bosilsa
 * o'sha buyurtmalar ochiladi; har yaqin yonida «⋯» — botdagi xabarlar
 * o'chirgichi va kuzatishni to'xtatish (2026-11-28: ilgari faqat OCHIQ karta
 * uchun alohida «Oila a'zosi» bo'limi edi — bir nechta yaqinda chalkashardi,
 * xabar esa o'chirgich emas, bosiladigan qator edi). Bitta karta — chizilmaydi.
 */
export function CardsGroup({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { open, busy, enabled } = useSwitchCard();
  const [managing, setManaging] = useState<CustomerAppFamilyCard | null>(null);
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
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={c.current || busy !== null}
                onClick={() => void open(c.customerId)}
                className="ca-press flex min-w-0 flex-1 items-center gap-3 py-3 text-left disabled:cursor-default"
              >
                <IconBadge icon={c.self ? UserRound : Users} tone={c.self ? undefined : 'slate'} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15.5px] font-semibold leading-snug">
                    {c.self ? t('customerApp.family.myCard') : c.name}
                  </span>
                  {c.self ? null : (
                    <span className="mt-0.5 flex items-center gap-1 text-[13px] text-(--muted)">
                      {c.muted ? <BellOff className="size-3.5 shrink-0" aria-hidden /> : null}
                      {c.muted ? t('customerApp.family.relativeMuted') : t('customerApp.family.relativeCard')}
                    </span>
                  )}
                </span>
                {c.current ? (
                  <Check className="size-5 shrink-0 text-(--accent)" aria-label={t('customerApp.family.current')} />
                ) : busy === c.customerId ? (
                  <span className="text-[13px] text-(--muted)">…</span>
                ) : null}
              </button>
              {c.self ? null : (
                <button
                  type="button"
                  onClick={() => setManaging(c)}
                  aria-label={t('customerApp.family.manage')}
                  className="ca-press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-(--card-2) text-(--muted)"
                >
                  <MoreHorizontal className="size-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </Card>
      {managing ? (
        <RelativeSheet
          card={cards.find((c) => c.customerId === managing.customerId) ?? managing}
          onOpen={() => {
            setManaging(null);
            void open(managing.customerId);
          }}
          onClose={() => setManaging(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * Bitta yaqin — markazdagi oynada: botdagi xabarlar (o'chirgich), uning
 * buyurtmalariga o'tish va kuzatishni to'xtatish (tasdiq bilan).
 */
function RelativeSheet({
  card,
  onOpen,
  onClose,
}: {
  card: CustomerAppFamilyCard;
  onOpen: () => void;
  onClose: () => void;
}) {
  const { t, locale, webApp, go } = useApp();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const toggle = async (notify: boolean) => {
    setBusy(true);
    try {
      await customerAppApi.muteCard(card.customerId, !notify);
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
      onClose();
      if (card.current) {
        go();
        await qc.resetQueries({ queryKey: ['customer-app'] });
      } else {
        await qc.invalidateQueries({ queryKey: overviewKey(locale) });
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <CenterSheet onClose={onClose}>
      <div className="space-y-4 px-1">
        <div className="flex items-center gap-3 pr-9">
          <IconBadge icon={Users} tone="slate" size={44} />
          <div className="min-w-0">
            <p className="truncate text-[18px] font-extrabold leading-snug">{card.name}</p>
            <p className="text-[13px] text-(--muted)">{t('customerApp.family.relativeCard')}</p>
          </div>
        </div>
        <div className="flex items-start gap-3 rounded-[14px] p-3.5" style={{ background: 'var(--card-2)' }}>
          <span className="mt-0.5 text-(--accent)">
            {card.muted ? <BellOff className="size-5" aria-hidden /> : <BellRing className="size-5" aria-hidden />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold">{t('customerApp.family.notifySwitch')}</span>
            <span className="mt-0.5 block text-[12.5px] leading-snug text-(--muted)">
              {t('customerApp.family.notifySwitchText')}
            </span>
          </span>
          <ToggleSwitch
            checked={!card.muted}
            disabled={busy}
            onChange={(v) => void toggle(v)}
            label={t('customerApp.family.notifySwitch')}
          />
        </div>
        {card.current ? null : (
          <PrimaryButton className="h-12" onClick={onOpen}>
            {t('customerApp.family.open')}
          </PrimaryButton>
        )}
        <div className="space-y-1 border-t border-(--line) pt-3 text-center">
          <button
            type="button"
            disabled={busy}
            onClick={() => void leave()}
            className="ca-press inline-flex items-center gap-2 rounded-[12px] px-3 py-2 text-[15px] font-bold text-(--danger)"
          >
            <LogOut className="size-4" aria-hidden />
            {t('customerApp.family.leave')}
          </button>
          <p className="text-[12.5px] leading-snug text-(--muted)">{t('customerApp.family.leaveHint')}</p>
        </div>
      </div>
    </CenterSheet>
  );
}

/**
 * Bosh sahifada — faqat YAQINNING kartasi ochiq bo'lganda: kimning kartasi
 * ekanini aytadi va bir bosishda o'zinikiga qaytaradi. O'z kartasida yo'q.
 */
export function FamilyCardLine({ data, fallback }: { data: CustomerAppOverview; fallback?: ReactNode }) {
  const { t } = useApp();
  const { open, busy, enabled } = useSwitchCard();
  const cards = data.viewer?.cards ?? [];
  const current = cards.find((c) => c.current);
  const mine = cards.find((c) => c.self);
  if (!enabled || !current || current.self || !mine) return <>{fallback ?? null}</>;
  return (
    <button
      type="button"
      disabled={busy !== null}
      onClick={() => void open(mine.customerId)}
      className="ca-press mt-6 inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold text-white"
      style={{ background: 'rgba(255,255,255,.16)' }}
    >
      <Users className="size-3.5 shrink-0" />
      <span className="truncate">{t('customerApp.family.viewing', { name: shortCardName(current.name) })}</span>
      <span className="text-white/60">·</span>
      <span className="shrink-0 underline underline-offset-2">{t('customerApp.family.backToMine')}</span>
    </button>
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
