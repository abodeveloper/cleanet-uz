import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Cake, Coins, Gift, HandCoins, Receipt, TicketPercent, Users } from 'lucide-react';
import { customerAppApi, type CustomerAppBonus, type CustomerAppGift } from '@/modules/customer-app';
import { dayLabel, haptic, money, useApp, type T } from './shared';
import { BottomSheet, IconBadge, SheetHeader, type IconTone } from './ui';

type Bonus = Extract<CustomerAppBonus, { available: number }>;
type Kind = Bonus['history'][number]['kind'];

const KIND_LOOK: Record<Kind, { icon: typeof Gift; tone: IconTone }> = {
  kabinet: { icon: Gift, tone: 'green' },
  birthday: { icon: Cake, tone: 'green' },
  manual: { icon: HandCoins, tone: 'green' },
  cashback: { icon: Coins, tone: 'green' },
  referral: { icon: Users, tone: 'green' },
};

/**
 * «Bonusingiz» (rahbar maketni 2026-12-03 tasdiqladi; qoida —
 * `docs/agents/orders/bonus.md`). Bonus — so'm balans: buyurtmaga o'zi
 * qo'llanadi (buyurtmaning `maxPayPercent` foizigacha). Dastur o'chiq yoki
 * yaqinining kartasi — blok yo'q. Kabinetni ochish sovg'asi server
 * so'rovida tushadi — shuning uchun so'rov bosh sahifada.
 */
export function BonusSection() {
  const { t, locale } = useApp();
  const { data } = useQuery({ queryKey: ['customer-app', 'bonus'], queryFn: customerAppApi.bonus, staleTime: 60_000 });
  const [open, setOpen] = useState(false);
  if (!data) return null;
  // Xodim bergan chegirma — bonus dasturi o'chiq bo'lsa ham ko'rinadi.
  const gifts = data.gifts?.length ? <GiftCards gifts={data.gifts} /> : null;
  if (!data.program) return gifts;
  const b = data as Bonus;
  const sub = b.nextExpiry
    ? t('customerApp.bonus.expires', { amount: money(t, b.nextExpiry.amount), date: dayLabel(b.nextExpiry.at, locale) })
    : t('customerApp.bonus.cap', { percent: b.program.maxPayPercent });
  return (
    <>
      {gifts}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ca-press flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-4 text-left shadow-(--shadow)"
      >
        <IconBadge icon={Coins} tone="green" size={44} />
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] text-(--muted)">{t('customerApp.bonus.title')}</span>
          <span className="block text-[22px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
            {money(t, b.available)}
          </span>
          <span
            className="block text-[12.5px]"
            style={b.nextExpiry ? { color: 'var(--warning)' } : { color: 'var(--muted)' }}
          >
            {sub}
          </span>
        </span>
      </button>
      {open ? <BonusSheet data={b} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * «Sizga sovg'a» — xodim bergan chegirma (masalan, noqulaylik uchun uzr).
 * Sabab mijozga aytilmaydi; faqat nima, qachongacha va «o'zi qo'llanadi».
 */
function GiftCards({ gifts }: { gifts: CustomerAppGift[] }) {
  const { t, locale } = useApp();
  return (
    <>
      {gifts.map((g) => (
        <div key={g.id} className="flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-4 shadow-(--shadow)">
          <IconBadge icon={TicketPercent} tone="green" size={44} />
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] text-(--muted)">{t('customerApp.bonus.giftTitle')}</span>
            <span className="block text-[20px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
              {g.rewardType === 'percent'
                ? t('customerApp.bonus.giftPercent', { value: g.rewardValue })
                : t('customerApp.bonus.giftAmount', { amount: money(t, g.rewardValue) })}
            </span>
            <span className="block text-[12.5px]" style={{ color: 'var(--warning)' }}>
              {t('customerApp.bonus.giftUntil', { date: dayLabel(g.expiresAt, locale) })}
            </span>
          </span>
        </div>
      ))}
    </>
  );
}

function BonusSheet({ data, onClose }: { data: Bonus; onClose: () => void }) {
  const { t, locale } = useApp();
  const rows = [
    ...data.history.map((h) => ({
      key: h.id,
      at: h.createdAt,
      icon: KIND_LOOK[h.kind].icon,
      tone: KIND_LOOK[h.kind].tone,
      title: h.kind === 'manual' && h.note ? h.note : t(`customerApp.bonus.kind.${h.kind}`),
      // Tushgan kuni: muddat (yilsiz «1-dekabrgacha») o'tgan sanaga o'xshardi;
      // eng yaqin yonadigani tepada alohida aytiladi.
      sub: h.burned > 0
        ? t('customerApp.bonus.burned', { amount: money(t, h.burned) })
        : dayLabel(h.createdAt, locale),
      amount: `+${money(t, h.amount)}`,
      plus: true,
    })),
    ...data.spent.map((s) => ({
      key: `o${s.orderNumber}`,
      at: s.at,
      icon: Receipt,
      tone: 'slate' as IconTone,
      title: t('customerApp.bonus.spent', { number: s.orderNumber }),
      sub: dayLabel(s.at, locale),
      amount: `−${money(t, s.amount)}`,
      plus: false,
    })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={t('customerApp.bonus.title')} onClose={onClose} />
      <div className="rounded-[14px] p-3.5" style={{ background: 'var(--success-soft)' }}>
        <p className="text-[26px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
          {money(t, data.available)}
        </p>
        <p className="pt-1 text-[13px] leading-snug">
          {t('customerApp.bonus.how', { percent: data.program.maxPayPercent })}
          {data.program.cashbackPercent > 0 ? ` ${t('customerApp.bonus.cashback', { percent: data.program.cashbackPercent })}` : ''}
        </p>
      </div>
      {data.nextExpiry ? (
        <p className="px-1 pt-2 text-[13px]" style={{ color: 'var(--warning)' }}>
          {t('customerApp.bonus.expires', { amount: money(t, data.nextExpiry.amount), date: dayLabel(data.nextExpiry.at, locale) })}
        </p>
      ) : null}
      {data.program.birthdayGift > 0 ? <BirthdayRow t={t} birthDate={data.birthDate} gift={data.program.birthdayGift} /> : null}
      <div className="max-h-[38vh] overflow-y-auto px-1 pt-3">
        <p className="pb-1 text-[13px] text-(--muted)">{t('customerApp.bonus.history')}</p>
        {rows.length ? (
          rows.map((r) => (
            <div key={r.key} className="flex items-center gap-3 border-t border-(--line) py-2.5">
              <IconBadge icon={r.icon} tone={r.tone} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14.5px]">{r.title}</span>
                <span className="block text-[12.5px] text-(--muted)">{r.sub}</span>
              </span>
              <span
                className="shrink-0 text-[14.5px] font-semibold tabular-nums"
                style={r.plus ? { color: 'var(--success)' } : { color: 'var(--muted)' }}
              >
                {r.amount}
              </span>
            </div>
          ))
        ) : (
          <p className="border-t border-(--line) py-3 text-[14px] text-(--muted)">{t('customerApp.bonus.empty')}</p>
        )}
      </div>
    </BottomSheet>
  );
}

/** `YYYY-MM-DD` (kalendar kuni, mintaqasiz) → `dayLabel` uchun shu kunning tushi. */
function calendarDayIso(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 7)).toISOString();
}

/**
 * Tug'ilgan kun — bir marta, o'zgartirib bo'lmaydi (server ham shunday
 * deydi). Oldindan aytiladi: keyin «xato yozdim» bo'lsa — korxonaga.
 */
function BirthdayRow({ t, birthDate, gift }: { t: T; birthDate: string | null; gift: number }) {
  const { locale, webApp } = useApp();
  const qc = useQueryClient();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (birthDate) {
    return (
      <div className="flex items-center gap-3 px-1 pt-3">
        <IconBadge icon={Cake} tone="green" size={34} />
        <span className="text-[14px]">
          {t('customerApp.bonus.birthdaySet', { date: dayLabel(calendarDayIso(birthDate), locale) })}
        </span>
      </div>
    );
  }
  const save = async () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      setError(t('customerApp.bonus.birthdayEmpty'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await customerAppApi.setBirthday(value);
      haptic(webApp, 'success');
      await qc.invalidateQueries({ queryKey: ['customer-app', 'bonus'] });
    } catch {
      setError(t('customerApp.bonus.birthdayFailed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="px-1 pt-3">
      <p className="text-[14px] font-semibold">{t('customerApp.bonus.birthdayAsk', { amount: money(t, gift) })}</p>
      <p className="pt-0.5 text-[12.5px] text-(--muted)">{t('customerApp.bonus.birthdayOnce')}</p>
      <div className="flex gap-2 pt-2">
        <input
          type="date"
          value={value}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          className="h-11 min-w-0 flex-1 rounded-[12px] border border-(--line) bg-(--card) px-3 text-[15px]"
          aria-label={t('customerApp.bonus.birthdayAsk', { amount: money(t, gift) })}
        />
        <button
          type="button"
          disabled={busy}
          onClick={save}
          className="ca-press h-11 shrink-0 rounded-[12px] px-4 text-[14.5px] font-bold text-white"
          style={{ background: 'var(--success)' }}
        >
          {t('customerApp.bonus.birthdaySave')}
        </button>
      </div>
      {error ? <p className="pt-1.5 text-[12.5px]" style={{ color: 'var(--danger)' }}>{error}</p> : null}
    </div>
  );
}
