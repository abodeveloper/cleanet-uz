import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Gift, Ticket } from 'lucide-react';
import { cn } from '@/lib/utils';
import { customerAppApi, type CustomerAppReferral } from '@/modules/customer-app';
import { promotionRewardText } from '@/modules/promotions';
import { farDayLabel, haptic, money, useApp, type T } from './shared';
import { BottomSheet, SheetHeader } from './ui';

type Program = Extract<CustomerAppReferral, { link: string }>;

/**
 * «Do'stingizni taklif qiling» (aksiyalar 2-bosqichi, maket 2026-12-02
 * tasdiqlangan). Faol «Do'st tavsiyasi» bo'lmasa — eski oddiy ulashish
 * kartasi (`fallback`): mukofot va'da qilinmaydi.
 *
 * Qoida kartada OCHIQ aytiladi (qaror 4): faqat havola orqali, qo'ng'iroq
 * qilgan do'st hisobga kirmaydi — keyin «nega menga bermadingiz» bo'lmasin.
 */
export function ReferralSection({ company, fallback }: { company: string; fallback: React.ReactNode }) {
  const { t } = useApp();
  const { data, isError } = useQuery({ queryKey: ['customer-app', 'referral'], queryFn: customerAppApi.referral, staleTime: 60_000 });
  const [open, setOpen] = useState(false);
  // Xato — oddiy ulashish kartasi (blok jim yo'qolmasin); yuklanishda — hech narsa.
  if (!data) return isError ? <>{fallback}</> : null;
  if (!data.program) {
    // Dastur to'xtagan yoki limiti tugagan: taklif yo'q, va'da qilingan mukofot turibdi.
    if (!data.reward) return <>{fallback}</>;
    return (
      <div className="space-y-3">
        <RewardCard reward={data.reward} />
        {fallback}
      </div>
    );
  }
  const friend = promotionRewardText(data.program.friend, t, (v) => money(t, v));
  const mine = t('promotions.reward.amount', { amount: money(t, Number(data.program.referrerAmount) || 0) });
  return (
    <div className="space-y-3">
      {data.reward ? <RewardCard reward={data.reward} /> : null}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="ca-press flex w-full items-center gap-3 rounded-[16px] bg-(--card) p-4 text-left shadow-(--shadow)"
      >
        <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
          <Gift className="size-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold">{t('customerApp.referral.title')}</span>
          <span className="block text-[12.5px] text-(--muted)">
            {/* «Unga 20 000 so'm, sizga 30 000 so'm chegirma» — «chegirma» bir marta. */}
            {t('customerApp.referral.sub', {
              friend: data.program.friend.rewardType === 'amount' ? money(t, Number(data.program.friend.rewardValue) || 0) : friend,
              mine: money(t, Number(data.program.referrerAmount) || 0),
            })}
          </span>
        </span>
      </button>
      {open ? <ReferralSheet data={data} company={company} friend={friend} mine={mine} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function RewardCard({ reward }: { reward: NonNullable<Program['reward']> }) {
  const { t, locale } = useApp();
  return (
    <div className="flex items-center gap-3 rounded-[16px] bg-(--card) p-4 shadow-(--shadow)">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px]" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>
        <Ticket className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-bold">
          {t('customerApp.referral.rewardTitle', { amount: money(t, Number(reward.amount) || 0) })}
        </span>
        <span className="block text-[12.5px] text-(--muted)">
          {t('customerApp.referral.rewardText', { until: farDayLabel(reward.until, locale) })}
        </span>
      </span>
    </div>
  );
}

/** Matndagi qiymatni qalin qiladi (tarjimada joyi har xil). */
function bold(text: string, value: string) {
  const i = text.indexOf(value);
  if (i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <b>{value}</b>
      {text.slice(i + value.length)}
    </>
  );
}

function ReferralSheet({
  data,
  company,
  friend,
  mine,
  onClose,
}: {
  data: Program;
  company: string;
  friend: string;
  mine: string;
  onClose: () => void;
}) {
  const { t, webApp } = useApp();
  const share = () => {
    haptic(webApp, 'tap');
    const url = `https://t.me/share/url?url=${encodeURIComponent(data.link)}&text=${encodeURIComponent(
      t('customerApp.referral.message', { company, friend }),
    )}`;
    if (webApp.openTelegramLink) webApp.openTelegramLink(url);
    else window.open(url, '_blank');
  };
  const steps = [
    t('customerApp.referral.step1'),
    bold(t('customerApp.referral.step2', { friend }), friend),
    bold(t('customerApp.referral.step3', { mine, days: data.program.referrerDays }), mine),
  ];
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={t('customerApp.referral.title')} onClose={onClose} />
      <ol className="space-y-2.5 px-1 pt-1">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-[14.5px] leading-snug">
            <span
              className="flex size-6 shrink-0 items-center justify-center rounded-full text-[12.5px] font-bold"
              style={{ background: 'var(--success-soft)', color: 'var(--success)' }}
            >
              {i + 1}
            </span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <p className="px-1 pt-3 text-[13px] leading-snug text-(--muted)">{t('customerApp.referral.note')}</p>
      <button
        type="button"
        onClick={share}
        className="ca-press mt-4 h-12 w-full rounded-[14px] text-[15.5px] font-bold text-white"
        style={{ background: 'var(--success)' }}
      >
        {t('customerApp.referral.send')}
      </button>
      <FriendsList t={t} friends={data.friends} visited={data.visited} />
    </BottomSheet>
  );
}

function FriendsList({ t, friends, visited }: { t: T; friends: Program['friends']; visited: number }) {
  if (!friends.length && !visited) return null;
  const rows = [
    ...friends.map((f) => ({
      name: f.name,
      status: t(`customerApp.referral.status.${f.status}`),
      done: f.status === 'rewarded',
    })),
    ...(visited
      ? [{ name: t('customerApp.referral.visited', { count: visited }), status: t('customerApp.referral.status.visited'), done: false }]
      : []),
  ];
  return (
    <div className="max-h-[32vh] overflow-y-auto px-1 pt-4">
      <p className="pb-1 text-[13px] text-(--muted)">{t('customerApp.referral.friends')}</p>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center justify-between gap-3 border-t border-(--line) py-2.5 text-[14.5px]">
          <span className="min-w-0 truncate">{r.name}</span>
          <span className={cn('shrink-0 text-[13px]', r.done ? 'font-semibold' : 'text-(--muted)')} style={r.done ? { color: 'var(--success)' } : undefined}>
            {r.status}
          </span>
        </div>
      ))}
    </div>
  );
}
