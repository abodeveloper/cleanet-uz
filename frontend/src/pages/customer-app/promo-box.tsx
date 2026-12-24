import { useState } from 'react';
import { ChevronRight, Gift, TicketPercent, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppGift, type CustomerAppPromo, type CustomerAppPromoOffers } from '@/modules/customer-app';
import { useBonusQuery } from './use-bonus';
import { promoMinOrder, promoReward, type CheckedPromo } from './promo-rules';
import { money, type T } from './shared';
import { BottomSheet, IconBadge, PrimaryButton, SheetHeader } from './ui';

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
          <MinOrderNote t={t} promo={bonus} />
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
          <MinOrderNote t={t} promo={friend.promotion} />
        </p>
      </div>
    </div>
  );
}

/** «200 000 so'mdan katta buyurtmaga» — sovg'a banneri izohiga qo'shimcha. */
function MinOrderNote({ t, promo }: { t: T; promo: CustomerAppPromo }) {
  const min = promoMinOrder(promo);
  return min ? <> {t('customerApp.newOrder.promo.minOrder', { amount: money(t, min) })}</> : null;
}

/**
 * Promokod — formada bitta qator, kiritish pastki oynada. Ilgari maydon va
 * «Tekshirish» tugmasi forma ichida ochilardi; xato forma o'rtasida qolib,
 * natija summaga ta'sir qilmasdi (egasi, 2026-12-03 — yetkazib berish
 * ilovalaridagidek: oyna → natija → summa o'zgaradi). Xato oynada aytiladi,
 * qo'llansa oyna yopiladi va qatorda kod + chegirma turadi.
 */
export function PromoCodeField({
  t,
  value,
  onChange,
  hasBonus,
  discount,
  estimate,
}: {
  t: T;
  value: CheckedPromo | null;
  onChange: (next: CheckedPromo | null) => void;
  hasBonus: boolean;
  /** Taxminiy narxdan tushadigan summa (0 — narx hali noma'lum yoki shartdan kam). */
  discount: number;
  /** Taxminiy narx (0 — hali hisoblanmagan). */
  estimate: number;
}) {
  const [open, setOpen] = useState(false);
  // Xodim bergan shaxsiy kodlar: mijoz kodni eslab o'tirmaydi, bosib qo'llaydi.
  const mine = (useBonusQuery().data?.gifts ?? []).filter((g) => g.code);

  if (value) {
    const min = promoMinOrder(value.promotion);
    // Eng kam summa: narx ma'lum va undan kam — nega summa o'zgarmaganini
    // aytamiz; narx noma'lum — shartni oldindan aytamiz (o'lchangach chiqadi).
    const hint = hasBonus
      ? t('customerApp.newOrder.promo.noStacking')
      : discount > 0
        ? t('customerApp.newOrder.promo.saving', { amount: money(t, discount) })
        : min && estimate > 0
          ? t('customerApp.newOrder.promo.minNotReached', { amount: money(t, min) })
          : min
            ? `${t('customerApp.newOrder.promo.minOrder', { amount: money(t, min) })} ${t('customerApp.newOrder.promo.appliedHint')}`
            : t('customerApp.newOrder.promo.appliedHint');
    return (
      <div className="flex items-center gap-3 rounded-[16px] bg-(--card) px-4 py-3.5 shadow-(--shadow)">
        <IconBadge icon={TicketPercent} size={36} />
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] font-bold leading-snug">
            <span className="tracking-wide">{value.code}</span> — {promoReward(t, value.promotion)}
          </p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-(--muted)">{hint}</p>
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
    );
  }

  return (
    <>
      <button
        type="button"
        className="ca-press flex w-full items-center gap-3 rounded-[16px] bg-(--card) px-4 py-3 text-left shadow-(--shadow)"
        onClick={() => setOpen(true)}
      >
        <IconBadge icon={TicketPercent} size={36} />
        <span className="flex-1 text-[15px] font-semibold">{t('customerApp.newOrder.promo.title')}</span>
        <span className="text-[13.5px] text-(--muted)">
          {mine.length ? t('customerApp.newOrder.promo.have') : t('customerApp.newOrder.promo.enter')}
        </span>
        <ChevronRight className="size-5 text-(--muted) opacity-60" />
      </button>
      {open ? (
        <PromoCodeSheet
          t={t}
          mine={mine}
          onClose={() => setOpen(false)}
          onApplied={(next) => {
            onChange(next);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

function PromoCodeSheet({
  t,
  mine,
  onClose,
  onApplied,
}: {
  t: T;
  mine: CustomerAppGift[];
  onClose: () => void;
  onApplied: (next: CheckedPromo) => void;
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = async (picked = code) => {
    const raw = picked.trim().toUpperCase();
    if (!raw) return setError(t('customerApp.newOrder.promo.enterCode'));
    setBusy(true);
    setError(null);
    try {
      const res = await customerAppApi.checkPromo(raw);
      if (res.ok) onApplied({ code: raw, promotion: res.promotion });
      else setError(t(`customerApp.newOrder.promo.rejection.${res.reason}`));
    } catch {
      setError(t('customerApp.newOrder.promo.checkFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={t('customerApp.newOrder.promo.title')} icon={TicketPercent} onClose={onClose} />
      {mine.length ? (
        <div className="space-y-2 pt-2">
          <p className="text-[13px] text-(--muted)">{t('customerApp.newOrder.promo.mine')}</p>
          {mine.map((g) => (
            <button
              key={g.id}
              type="button"
              disabled={busy}
              onClick={() => {
                setCode(g.code!);
                void apply(g.code!);
              }}
              className="ca-press flex w-full items-center gap-3 rounded-[14px] bg-(--card-2) px-4 py-3 text-left"
            >
              <TicketPercent className="size-5 shrink-0" style={{ color: 'var(--success)' }} />
              <span className="min-w-0 flex-1 break-all text-[15px] font-bold tracking-wide">{g.code}</span>
              <span className="shrink-0 text-[13.5px] font-semibold tabular-nums" style={{ color: 'var(--success)' }}>
                {g.rewardType === 'percent' ? `${g.rewardValue}%` : money(t, g.rewardValue)}
              </span>
            </button>
          ))}
        </div>
      ) : null}
      <form
        className="space-y-3 pt-2"
        onSubmit={(e) => {
          e.preventDefault();
          void apply();
        }}
      >
        <div>
          <input
            value={code}
            autoFocus={!mine.length}
            maxLength={32}
            autoCapitalize="characters"
            autoComplete="off"
            placeholder={t('customerApp.newOrder.promo.placeholder')}
            aria-invalid={Boolean(error)}
            className={cn(
              'w-full rounded-[14px] border-2 bg-(--card-2) px-4 py-3 text-[16px] uppercase tracking-wide outline-none placeholder:normal-case placeholder:tracking-normal placeholder:text-(--muted)',
              error ? 'border-[#f43f5e]' : 'border-transparent focus:border-(--accent)',
            )}
            onChange={(e) => {
              setError(null);
              setCode(e.target.value.toUpperCase());
            }}
          />
          {error ? <p className="px-1 pt-1.5 text-[13px] text-[#f43f5e]">{error}</p> : null}
        </div>
        <PrimaryButton busy={busy} onClick={() => void apply()}>
          {t('customerApp.newOrder.promo.apply')}
        </PrimaryButton>
      </form>
    </BottomSheet>
  );
}
