import { joinSentences } from '@/modules/text/join-text';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  History,
  Scale,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { CompactEmpty } from '@/components/finance/CompactEmpty';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney } from '@/lib/utils';
import { describeMovement, type PlaceMovement } from '@/modules/money';

/**
 * Kassa harakatlari — bank ilovalaridagidek ro'yxat: KUN bo'yicha guruhlar,
 * har qatorda chapda yo'nalish belgisi (kirdi ↙ yashil, chiqdi ↗ qizil),
 * o'rtada nima bo'ldi va kim qildi, o'ngda summa va shundan keyingi qoldiq.
 *
 * Ilgari besh ustunli jadval edi: har qatorda bir xil ism takrorlanar,
 * kirim va chiqim faqat raqam rangidan bilinar, kunlar ajralmasdi —
 * foydalanuvchi dizaynni «umuman yoqmayapti» degan. «Kassa tarixi» va
 * «Kunlik yopish» BITTA komponentni ishlatadi. Karta ichida chiziladi.
 */
export function PlaceMovementsList({ rows, empty }: { rows: PlaceMovement[]; empty: string }) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const { expenseCategories } = useLabels();
  const describe = (m: PlaceMovement) =>
    describeMovement(m, t, {
      categoryLabel: (c) => expenseCategories.find((x) => x.value === c)?.label ?? c,
      formatDate,
    });

  if (!rows.length) {
    return (
      <div className="border-t border-border/60">
        <CompactEmpty icon={History} text={empty} />
      </div>
    );
  }

  // Kun bo'yicha guruhlar (ro'yxat allaqachon yangidan eskiga tartiblangan).
  const groups: { day: string; label: string; items: PlaceMovement[] }[] = [];
  for (const m of rows) {
    const day = m.at.slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(m);
    else groups.push({ day, label: formatDate(m.at), items: [m] });
  }

  return (
    <div className="border-t border-border/60">
      {groups.map((g) => (
        <section key={g.day}>
          <h4 className="sticky top-0 z-[1] bg-muted/60 px-5 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur sm:px-6">
            {g.label}
          </h4>
          <ul className="divide-y divide-border/50">
            {g.items.map((m) => {
              const d = describe(m);
              const n = Number(m.amount);
              const { icon: Icon, tone } = visualOf(m, n);
              const time = formatDateTime(m.at).split(/,\s*|\s+/).pop();
              return (
                <li key={m.key} className="flex items-start gap-3 px-5 py-3 sm:gap-4 sm:px-6">
                  <span
                    className={cn(
                      'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
                      tone,
                    )}
                  >
                    <Icon className="size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {m.detail.orderId ? (
                        <Link to={`/orders/${m.detail.orderId}`} className="hover:underline">
                          {d.title}
                        </Link>
                      ) : (
                        d.title
                      )}
                    </p>
                    {d.lines.length ? (
                      <p className="text-sm text-muted-foreground">{joinSentences(d.lines)}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[time, m.actorName].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p
                      className={cn(
                        'text-sm font-semibold tabular-nums',
                        n > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-foreground',
                      )}
                    >
                      {`${n > 0 ? '+' : '−'}${formatMoney(Math.abs(n))}`}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">
                      {t('cashboxes.detail.balanceAfter', {
                        amount: formatMoney(Number(m.balanceAfter)),
                      })}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Harakat belgisi: kassa farqi va boshlang'ich qoldiq — o'z belgisi bilan. */
function visualOf(m: PlaceMovement, n: number): { icon: LucideIcon; tone: string } {
  if (m.type === 'cash_difference') {
    return {
      icon: Scale,
      tone: n < 0
        ? 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400'
        : 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-400',
    };
  }
  if (m.type === 'opening') {
    return { icon: Wallet, tone: 'bg-muted text-muted-foreground' };
  }
  return n > 0
    ? { icon: ArrowDownLeft, tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400' }
    : { icon: ArrowUpRight, tone: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400' };
}
