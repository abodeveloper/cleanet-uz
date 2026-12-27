import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Cake, Check, ChevronRight, Coins, Copy, Gift, HandCoins, QrCode, Receipt, TicketPercent, Undo2, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppBonus, type CustomerAppGift } from '@/modules/customer-app';
import { Retry, dayLabel, farDayLabel, haptic, money, useApp, useBackButton, type T } from './shared';
import { useBonusQuery } from './use-bonus';
import { BottomSheet, Divider, Hero, IconBadge, Reveal, Row, ScreenSkeleton, SheetHeader, type IconTone } from './ui';

/**
 * Bir yildan keyingi sana ogohlantirish emas. 30 kun — xodim ekranidagi
 * `BONUS_EXPIRING_DAYS` bilan bir xil; `modules/bonus` xodim API'sini tortib
 * keladi, Kabinet esa yengil qolishi kerak.
 */
const EXPIRING_DAYS = 30;
const expiryColor = (at: string) =>
  Date.parse(at) - Date.now() <= EXPIRING_DAYS * 86_400_000 ? 'var(--warning)' : 'var(--muted)';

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
  const { t, locale, go, webApp } = useApp();
  const { data } = useBonusQuery();
  if (!data) return null;
  // Xodim bergan chegirma — bonus dasturi o'chiq bo'lsa ham ko'rinadi.
  const gifts = data.gifts?.length ? <GiftCards gifts={data.gifts} /> : null;
  if (!data.program) return gifts ? <div className="space-y-3">{gifts}</div> : null;
  const b = data as Bonus;
  const sub = b.nextExpiry
    ? t('customerApp.bonus.expires', { amount: money(t, b.nextExpiry.amount), date: farDayLabel(b.nextExpiry.at, locale) })
    : t('customerApp.bonus.cap', { percent: b.program.maxPayPercent });
  return (
    <div className="space-y-3">
      {gifts}
      <div className="flex w-full items-stretch gap-2 rounded-[16px] bg-(--card) p-2 shadow-(--shadow)">
        <button
          type="button"
          onClick={() => {
            haptic(webApp, 'tap');
            go('bonus');
          }}
          className="ca-press flex min-w-0 flex-1 items-center gap-3 rounded-[12px] p-2 text-left"
        >
          <IconBadge icon={Coins} tone="green" size={44} />
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] text-(--muted)">{t('customerApp.bonus.title')}</span>
            <span className="block text-[22px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
              {money(t, b.available)}
            </span>
            <span
              className="block text-[12.5px]"
              style={{ color: b.nextExpiry ? expiryColor(b.nextExpiry.at) : 'var(--muted)' }}
            >
              {sub}
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-(--muted)" />
        </button>
        <QrButton compact available={b.available} />
      </div>
    </div>
  );
}

/**
 * «QR kodni ko'rsatish» — sodiqlik ilovalaridagidek (Starbucks, do'kon
 * kartalari): QR sahifada ochiq turmaydi, bosilganda katta oynada chiqadi.
 * `compact` — bosh sahifadagi kartaning o'ng chetidagi kvadrat tugma.
 */
function QrButton({ available, compact = false }: { available: number; compact?: boolean }) {
  const { t, webApp } = useApp();
  const [open, setOpen] = useState(false);
  const show = () => {
    haptic(webApp, 'tap');
    setOpen(true);
  };
  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={show}
          aria-label={t('customerApp.bonus.qrShow')}
          className="ca-press flex w-[68px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] text-[11.5px] font-bold"
          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          <QrCode className="size-6" strokeWidth={2.2} />
          QR
        </button>
      ) : (
        <button
          type="button"
          onClick={show}
          className="ca-press flex h-12 w-full items-center justify-center gap-2 rounded-[12px] text-[15px] font-bold text-white"
          style={{ background: 'var(--accent)', boxShadow: 'var(--accent-shadow)' }}
        >
          <QrCode className="size-5" strokeWidth={2.4} />
          {t('customerApp.bonus.qrShow')}
        </button>
      )}
      {open ? <QrSheet available={available} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/**
 * «Sizga sovg'a» — xodim bergan chegirma (masalan, noqulaylik uchun uzr).
 * Sabab mijozga aytilmaydi; faqat nima, qachongacha va «o'zi qo'llanadi».
 * Shaxsiy promokodda — kodning o'zi va nusxalash: xabarni yo'qotgan mijoz
 * kodni shu yerdan topadi.
 */
function GiftCards({ gifts }: { gifts: CustomerAppGift[] }) {
  const { t, locale } = useApp();
  return (
    <>
      {gifts.map((g) => (
        <div key={g.id} className="flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-4 shadow-(--shadow)">
          <IconBadge icon={TicketPercent} tone="green" size={44} />
          <span className="min-w-0 flex-1">
            <span className="block text-[12.5px] text-(--muted)">
              {t(`customerApp.bonus.${g.code ? 'giftCodeTitle' : 'giftTitle'}`)}
            </span>
            {g.code ? <span className="block break-all text-[19px] font-extrabold leading-tight tracking-wide">{g.code}</span> : null}
            <span
              className={cn('block font-bold leading-tight tabular-nums', g.code ? 'pt-0.5 text-[15px]' : 'text-[20px]')}
              style={{ color: 'var(--success)' }}
            >
              {g.rewardType === 'percent'
                ? t('customerApp.bonus.giftPercent', { value: g.rewardValue })
                : t('customerApp.bonus.giftAmount', { amount: money(t, g.rewardValue) })}
            </span>
            <span className="block pt-0.5 text-[12.5px] leading-snug text-(--muted)">
              {t(`customerApp.bonus.${g.code ? (g.expiresAt ? 'codeUntil' : 'codeForever') : g.expiresAt ? 'giftUntil' : 'giftForever'}`, {
                date: g.expiresAt ? farDayLabel(g.expiresAt, locale) : '',
              })}
            </span>
          </span>
          {g.code ? <CopyCode code={g.code} /> : null}
        </div>
      ))}
    </>
  );
}

function CopyCode({ code }: { code: string }) {
  const { t, webApp } = useApp();
  const [done, setDone] = useState(false);
  const Icon = done ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={t(`customerApp.bonus.${done ? 'codeCopied' : 'codeCopy'}`)}
      className="ca-press grid size-11 shrink-0 place-items-center rounded-[12px] bg-(--card-2) text-(--muted)"
      onClick={() => {
        haptic(webApp, 'tap');
        void navigator.clipboard?.writeText(code).then(
          () => setDone(true),
          () => undefined,
        );
      }}
    >
      <Icon className="size-5" style={done ? { color: 'var(--success)' } : undefined} />
    </button>
  );
}

/**
 * Profil → «Hisob» guruhidagi «Bonus» qatori: balans va «Bonus» ekraniga
 * kirish. Dastur o'chiq bo'lsa qator yo'q (sovg'alar bosh sahifada qoladi).
 */
export function BonusRow() {
  const { t, go, webApp } = useApp();
  const { data } = useBonusQuery();
  if (!data?.program) return null;
  const b = data as Bonus;
  return (
    <>
      <Divider />
      <Row
        onClick={() => {
          haptic(webApp, 'tap');
          go('bonus');
        }}
        before={<IconBadge icon={Coins} tone="green" size={40} />}
        title={t('customerApp.tabs.bonus')}
        subtitle={<span className="tabular-nums">{money(t, b.available)}</span>}
        chevron
      />
    </>
  );
}

/**
 * «Bonus» ekrani — Profil ichidan ochiladi, «Orqaga» Profilga qaytaradi
 * (egasi 2026-12-03: pastki menyudagi alohida tab xato edi). Balans,
 * kelganda xodimga ko'rsatiladigan QR, sovg'alar, qanday ishlashi va tarix.
 */
export function BonusScreen() {
  const { t, locale, family, go } = useApp();
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useBonusQuery();
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const gifts = data.gifts?.length ? <GiftCards gifts={data.gifts} /> : null;
  const b = data.program ? (data as Bonus) : null;
  return (
    <div className="pb-16">
      <Hero className="pb-16 pt-2">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.tabs.bonus')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-4 px-5">
        {b ? (
          <Reveal>
            <div className="rounded-[16px] bg-(--card) p-4 shadow-(--shadow)">
              <p className="text-[12.5px] text-(--muted)">{t('customerApp.bonus.title')}</p>
              <p className="text-[30px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
                {money(t, b.available)}
              </p>
              {b.nextExpiry ? (
                <p className="text-[13px]" style={{ color: expiryColor(b.nextExpiry.at) }}>
                  {t('customerApp.bonus.expires', { amount: money(t, b.nextExpiry.amount), date: farDayLabel(b.nextExpiry.at, locale) })}
                </p>
              ) : null}
              <p className="pt-2 text-[13px] leading-snug text-(--muted)">
                {t('customerApp.bonus.how', { percent: b.program.maxPayPercent })}
                {b.program.cashbackPercent > 0 ? ` ${t('customerApp.bonus.cashback', { percent: b.program.cashbackPercent })}` : ''}
              </p>
              {family ? null : (
                <div className="pt-3">
                  <QrButton available={b.available} />
                </div>
              )}
            </div>
          </Reveal>
        ) : gifts ? null : (
          <p className="rounded-[16px] bg-(--card) p-4 text-[14px] text-(--muted) shadow-(--shadow)">
            {t('customerApp.bonus.programOff')}
          </p>
        )}
        {/* Dastur o'chiq bo'lsa ham xodim bergan chegirma bor: xabar tugmasi shu
            ekranga olib keladi, «dastur yo'q» sovg'ani yo'qdek ko'rsatardi. */}
        {gifts}
        {b ? (
          <Reveal delay={90}>
            <div className="rounded-[16px] bg-(--card) px-4 pb-2 pt-1 shadow-(--shadow)">
              {b.program.birthdayGift > 0 ? <BirthdayRow t={t} birthDate={b.birthDate} gift={b.program.birthdayGift} /> : null}
              <History data={b} />
            </div>
          </Reveal>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Katta QR oynasi. Kod har daqiqada almashadi (skrinshot tarqalsa ham
 * ishlamasin): oyna ochiq turganda tugash paytida o'zi yangilanadi, ostida
 * qolgan soniya. So'rov faqat oyna ochiqligida.
 */
function QrSheet({ available, onClose }: { available: number; onClose: () => void }) {
  const { t } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'bonus-qr'],
    queryFn: customerAppApi.bonusQr,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (q) => {
      const at = q.state.data ? Date.parse(q.state.data.expiresAt) : 0;
      return at ? Math.max(1_000, at - Date.now()) : false;
    },
  });
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(id);
  }, []);
  const left = data ? Math.max(0, Math.ceil((Date.parse(data.expiresAt) - now) / 1_000)) : null;
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={t('customerApp.bonus.qrSheetTitle')} onClose={onClose} />
      <div className="flex flex-col items-center pb-2 pt-1 text-center">
        <p className="text-[13px] text-(--muted)">{t('customerApp.bonus.title')}</p>
        <p className="text-[24px] font-bold leading-tight tabular-nums" style={{ color: 'var(--success)' }}>
          {money(t, available)}
        </p>
        <div className="mt-4 flex size-[256px] items-center justify-center rounded-[16px] border border-(--line) bg-white p-3">
          {data ? (
            <QRCodeSVG value={data.code} size={228} level="M" marginSize={0} />
          ) : isError ? (
            <button type="button" onClick={() => void refetch()} className="ca-press px-4 text-[13.5px] text-(--muted)">
              {t('customerApp.bonus.qrFailed')}
            </button>
          ) : (
            <span className="size-[228px] animate-pulse rounded-[10px] bg-black/5" />
          )}
        </div>
        <p className="pt-4 text-[15px] font-bold">{t('customerApp.bonus.qrTitle')}</p>
        <p className="max-w-[300px] pt-1 text-[13px] leading-snug text-(--muted)">{t('customerApp.bonus.qrHint')}</p>
        {left !== null ? (
          <p className="pt-2 text-[12.5px] tabular-nums text-(--muted)">
            {t('customerApp.bonus.qrRefresh', { sec: left })}
          </p>
        ) : null}
      </div>
    </BottomSheet>
  );
}

function History({ data }: { data: Bonus }) {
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
    ...data.history
      .filter((h) => h.reclaimed > 0)
      .map((h) => ({
        key: `r${h.id}`,
        at: h.reclaimedAt ?? h.createdAt,
        icon: Undo2,
        tone: 'slate' as IconTone,
        title: t('customerApp.bonus.reclaimed'),
        sub: `${t('customerApp.bonus.reclaimedWhy')}, ${dayLabel(h.reclaimedAt ?? h.createdAt, locale)}`,
        amount: `−${money(t, h.reclaimed)}`,
        plus: false,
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
    <div className="pt-3">
      <p className="pb-1 text-[13px] text-(--muted)">{t('customerApp.bonus.history')}</p>
      {rows.length ? (
        rows.map((r) => (
          <div key={r.key} className="flex items-center gap-3 border-t border-(--line) py-2.5">
            <IconBadge icon={r.icon} tone={r.tone} size={34} />
            <span className="min-w-0 flex-1">
              <span className="block break-words text-[14.5px]">{r.title}</span>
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
