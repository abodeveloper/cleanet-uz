import { ChevronRight, HandCoins } from 'lucide-react';
import type { CustomerAppOverview } from '@/modules/customer-app';
import { keepNumbersWhole, money, useApp } from './shared';
import { Chip, IconBadge } from './ui';

/** Qarzi qolgan yakunlangan buyurtmalar — eng eskisi birinchi (avval o'shani to'laydi). */
function debtOrdersOf(data: CustomerAppOverview) {
  return [...data.orders].reverse().filter((o) => o.closed && !o.cancelled && o.remaining > 0);
}

/**
 * Qarz bloki — Bosh sahifa, Profil → «Hisob» va «To'lovlarim» da BITTA ko'rinish:
 * «Qarz» sarlavhasi, o'ngda «Muddati o'tgan» yorlig'i, ostida summa va izoh,
 * pastda «To'lash».
 *
 * Egasi 2026-12-02 dagi 4 variantdan «A» ni tanladi. Rad etilganlar: «Qarz · to'lash
 * muddati o'tgan» nuqta bilan qo'shilgan bitta matn («yoqmayapti — status bo'lsin»),
 * yorliq summa yonida (katta summada qatorga tushadi), ostida qizil holat qatori
 * (og'ir). Ilgari «To'lash» faqat Bosh sahifada edi — Hisob va To'lovlarim'da mijoz
 * qarzini ko'rib, to'lay olmasdi (egasi: «nega faqat bosh sahifada»).
 *
 * To'lov BUYURTMA bo'yicha: bitta qarzli buyurtma — to'liq enli «To'lash», bir
 * nechta — har biri o'z qatori bilan (summasi va «To'lash»), mijoz qaysini
 * to'layotganini ko'radi. Onlayn to'lov yo'q bo'lsa — faqat ma'lumot (naqd).
 */
export function DebtBlock({ data }: { data: CustomerAppOverview }) {
  const { t, go } = useApp();
  const { debt, debtDue, debtOverdueDays, canPayOnline } = data.account;
  if (debt <= 0) return null;
  const overdue = debtOverdueDays || null;
  const orders = canPayOnline ? debtOrdersOf(data) : [];
  const hint = debtDue
    ? overdue
      ? keepNumbersWhole(t('customerApp.home.overdueDays', { due: debtDue, days: overdue }))
      : t('customerApp.me.until', { due: debtDue })
    : null;
  return (
    <div>
      <div className="flex items-start gap-3.5">
        <IconBadge icon={HandCoins} tone="red" size={40} />
        <div className="min-w-0 flex-1">
          <div className="flex min-h-[22px] items-center justify-between gap-2">
            <span className="text-[15.5px] font-semibold leading-snug">{t('customerApp.account.debt')}</span>
            {overdue ? <Chip tone="danger">{t('customerApp.order.overdue')}</Chip> : null}
          </div>
          <p className="mt-0.5 whitespace-nowrap text-[22px] font-extrabold leading-tight tracking-tight tabular-nums">
            {money(t, debt)}
          </p>
          {hint ? <p className="mt-0.5 text-[13px] leading-snug text-(--muted)">{hint}</p> : null}
        </div>
      </div>
      {orders.length === 1 ? (
        <button
          type="button"
          onClick={() => go(`o/${orders[0].orderNumber}`)}
          className="ca-press mt-3.5 w-full rounded-[14px] py-3 text-[15px] font-bold text-white"
          style={{ background: 'var(--accent)' }}
        >
          {t('customerApp.quick.pay')}
        </button>
      ) : orders.length > 1 ? (
        <div className="mt-3 overflow-hidden rounded-[14px] bg-(--card-2)">
          {orders.map((o, i) => (
            <button
              key={o.orderNumber}
              type="button"
              onClick={() => go(`o/${o.orderNumber}`)}
              className={`ca-press flex w-full items-center gap-2 px-3.5 py-2.5 text-left ${i > 0 ? 'border-t border-(--line)' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block whitespace-nowrap text-[14px] font-semibold">
                  {t('customerApp.order.title', { number: o.orderNumber })}
                </span>
                <span className="block whitespace-nowrap text-[13px] tabular-nums text-(--muted)">{money(t, o.remaining)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-0.5 text-[14px] font-bold" style={{ color: 'var(--accent)' }}>
                {t('customerApp.quick.pay')}
                <ChevronRight className="size-4" />
              </span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
