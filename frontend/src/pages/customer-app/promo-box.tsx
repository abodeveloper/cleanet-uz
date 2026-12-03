import { useState } from 'react';
import { Gift, TicketPercent, X } from 'lucide-react';
import { customerAppApi, type CustomerAppPromo, type CustomerAppPromoOffers } from '@/modules/customer-app';
import { promoReward, type CheckedPromo } from './promo-rules';
import { type T } from './shared';
import { IconBadge } from './ui';

/**
 * Kabinetdan birinchi buyurtma bonusi — forma TEPASIDA: mijoz hech narsa
 * qilmaydi, chegirma o'zi qo'llanadi. Oldindan aytilmasa bonus mijozni
 * Kabinetga olib kelmaydi.
 */
export function PromoBonusBanner({ t, bonus }: { t: T; bonus: CustomerAppPromo }) {
  return (
    <div className="flex items-center gap-3 rounded-[16px] bg-(--card) px-4 py-3.5 shadow-(--shadow)">
      <IconBadge icon={Gift} size={40} />
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-snug">
          {t('customerApp.newOrder.promo.bonusTitle', { reward: promoReward(t, bonus) })}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-(--muted)">
          {t('customerApp.newOrder.promo.bonusHint')}
        </p>
      </div>
    </div>
  );
}

/**
 * Do'st havolasi bilan kelgan mijozga — kim taklif qildi va qancha. Bot bu
 * xabarni faqat chatga yuboradi; Kabinetda ko'rinmasa mijoz «sovg'a qani?»
 * deb qoladi. Ham bosh sahifada, ham forma tepasida.
 */
export function FriendGiftBanner({
  t,
  friend,
}: {
  t: T;
  friend: NonNullable<CustomerAppPromoOffers['friend']>;
}) {
  const reward = promoReward(t, friend.promotion);
  return (
    <div className="flex items-center gap-3 rounded-[16px] bg-(--card) px-4 py-3.5 shadow-(--shadow)">
      <IconBadge icon={Gift} size={40} />
      <div className="min-w-0">
        <p className="text-[15px] font-bold leading-snug">
          {friend.referrer
            ? t('customerApp.newOrder.promo.friendTitle', { name: friend.referrer })
            : t('customerApp.newOrder.promo.friendTitleAnon')}
        </p>
        <p className="mt-0.5 text-[12.5px] leading-snug text-(--muted)">
          {t('customerApp.newOrder.promo.friendHint', { reward })}
        </p>
      </div>
    </div>
  );
}

/**
 * «Promokodingiz bormi?» — yopiq havola: kodi yo'q mijoz uchun forma
 * uzaymaydi. Kod darhol tekshiriladi, xato maydon ostida.
 */
export function PromoCodeField({
  t,
  value,
  onChange,
  hasBonus,
}: {
  t: T;
  value: CheckedPromo | null;
  onChange: (next: CheckedPromo | null) => void;
  hasBonus: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = async () => {
    const raw = code.trim().toUpperCase();
    if (!raw) return setError(t('customerApp.newOrder.promo.enterCode'));
    setBusy(true);
    setError(null);
    try {
      const res = await customerAppApi.checkPromo(raw);
      if (res.ok) {
        onChange({ code: raw, promotion: res.promotion });
        setCode('');
      } else {
        setError(t(`customerApp.newOrder.promo.rejection.${res.reason}`));
      }
    } catch {
      setError(t('customerApp.newOrder.promo.checkFailed'));
    } finally {
      setBusy(false);
    }
  };

  if (value) {
    return (
      <div className="rounded-[16px] bg-(--card) px-4 py-3.5 shadow-(--shadow)">
        <div className="flex items-center gap-3">
          <IconBadge icon={TicketPercent} size={36} />
          <div className="min-w-0 flex-1">
            <p className="text-[14.5px] font-bold leading-snug">
              <span className="font-mono">{value.code}</span> — {promoReward(t, value.promotion)}
            </p>
            <p className="mt-0.5 text-[12.5px] leading-snug text-(--muted)">
              {hasBonus ? t('customerApp.newOrder.promo.noStacking') : t('customerApp.newOrder.promo.appliedHint')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('customerApp.newOrder.promo.remove')}
            className="ca-press flex size-8 shrink-0 items-center justify-center rounded-full text-(--muted)"
            onClick={() => onChange(null)}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        className="ca-press flex items-center gap-2 px-1 text-[14.5px] font-semibold"
        style={{ color: 'var(--accent)' }}
        onClick={() => setOpen(true)}
      >
        <TicketPercent className="size-4" />
        {t('customerApp.newOrder.promo.ask')}
      </button>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input
          value={code}
          autoFocus
          maxLength={32}
          autoCapitalize="characters"
          placeholder={t('customerApp.newOrder.promo.placeholder')}
          aria-invalid={Boolean(error)}
          className="min-w-0 flex-1 rounded-[14px] bg-(--card) px-4 py-3 font-mono text-[15px] uppercase shadow-(--shadow) outline-none placeholder:font-sans placeholder:normal-case placeholder:text-(--muted)"
          onChange={(e) => {
            setError(null);
            setCode(e.target.value.toUpperCase());
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void check();
            }
          }}
        />
        <button
          type="button"
          disabled={busy}
          className="ca-press shrink-0 rounded-[14px] px-4 text-[14.5px] font-bold text-white disabled:opacity-60"
          style={{ background: 'var(--accent)' }}
          onClick={() => void check()}
        >
          {t('customerApp.newOrder.promo.check')}
        </button>
      </div>
      {error ? <p className="px-1 text-[13px] text-[#f43f5e]">{error}</p> : null}
    </div>
  );
}
