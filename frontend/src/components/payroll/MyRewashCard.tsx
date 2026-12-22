import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight, RotateCcw, ShieldCheck } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  hasRewashExposure,
  rewashChargeNoteKey,
  rewashLimitView,
  rewashRuleSentence,
  useMyRewash,
  type RewashLimit,
} from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';

/**
 * Xodimning «Qayta yuvish» kartasi — bosh sahifada va «Hisobim» da.
 *
 * Xodim o'zi bilishi kerak bo'lgan uch narsa, savol tartibida: shu oy
 * QANCHA (qaytishlar va ushlangan), LIMITDAN qancha qoldi va qanday QOIDA
 * ishlayapti (kelgusi oydan o'zgarish bo'lsa — u ham). Ilgari bularni
 * hech qayerda ko'rmasdi: «Hisobim» da faqat alohida jarima qatorlari
 * bor edi va «nega jarima yozildi, yana nechta qoldi» degan savol javobsiz
 * qolardi. Faqat o'z ma'lumoti — boshqalar qancha yo'qotgani ko'rinmaydi.
 */
export function MyRewashCard({
  className,
  compact = false,
}: {
  className?: string;
  /**
   * «Hisobim» uchun — bitta qator («qayta yuvish uchun shuncha ushlandi →
   * batafsil»). U yerda savol pul haqida: limit va qoida tafsiloti
   * «Natijalarim → Qayta yuvish» da. Shu oy qaytish bo'lmasa — umuman yo'q.
   */
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const { formatMonth, formatDateAbsolute, formatDate } = useFormatDate();
  const labels = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const exposed = hasRewashExposure(role);
  const { data } = useMyRewash(exposed);
  if (!exposed || !data) return null;

  const [y, m] = data.month.split('-').map(Number);
  if (compact) {
    if (data.me.returns === 0) return null;
    return (
      <Link
        to="/my-work?view=rewash"
        className={cn(
          'flex items-center gap-3 rounded-xl border border-border/60 bg-card px-4 py-3 shadow-sm transition-colors hover:bg-muted/40',
          className,
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <RotateCcw className="size-4" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">
            {t('myRewash.compactTitle', { month: formatMonth(y!, m! - 1) })}
          </span>
          <span className="block text-xs text-muted-foreground">
            {t('myRewash.compactSub', { count: data.me.returns })}
          </span>
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{formatMoney(data.me.total)}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    );
  }
  const sentence = rewashRuleSentence(data.rule);
  const limit = rewashLimitView(data.me.limit);
  const next = data.pending ? rewashRuleSentence(data.pending) : null;

  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <RotateCcw className="size-5" strokeWidth={1.75} />
            </span>
            <div>
              <h3 className="text-sm font-semibold">
                {t('myRewash.title', { month: formatMonth(y!, m! - 1) })}
              </h3>
              <p className="text-xs text-muted-foreground">{t('myRewash.subtitle')}</p>
            </div>
          </div>
          {limit ? (
            <Badge variant={limit.tone} className="whitespace-nowrap">
              {t(limit.key, limit.params)}
            </Badge>
          ) : null}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Stat label={t('myRewash.returns')} value={String(data.me.returns)} />
          <Stat
            label={t('myRewash.penalty')}
            value={data.me.penalty > 0 ? formatMoney(data.me.penalty) : '—'}
          />
          <Stat
            label={t('myRewash.payBack')}
            value={data.me.payBack > 0 ? formatMoney(data.me.payBack) : '—'}
          />
        </div>

        <QuotaMeter limit={data.me.limit} />

        <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/25 px-3.5 py-3">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <p className="text-sm leading-snug">
            {t(sentence.key, sentence.params)}
            {data.rule.enabled ? (
              <span className="ml-1.5 text-muted-foreground">{formatMoney(data.rule.amount)}</span>
            ) : null}
          </p>
        </div>

        {data.pending && next ? (
          <InfoCallout tone="info" icon={CalendarClock} title={t('rewashPage.pending.bannerTitle')}>
            {t('rewashPage.pending.bannerText', {
              date: formatDateAbsolute(data.pending.effectiveFrom!),
              rule: t(next.key, next.params),
            })}
          </InfoCallout>
        ) : null}

        {data.events.length ? (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">{t('myRewash.recent')}</p>
            <ul className="divide-y divide-border/50 rounded-xl border border-border/60">
              {data.events.slice(0, 3).map((e) => {
                const c = e.charges[0];
                const total = c ? c.penalty + c.payBack : 0;
                const note = c ? rewashChargeNoteKey(c.status) : null;
                const category = labels.rewashCategories[e.category || 'other'] ?? e.category;
                return (
                  <li
                    key={`${e.orderItemId}-${e.returnedAt}`}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {e.orderNumber != null ? `№ ${e.orderNumber}` : ''}
                        {e.shortId ? `, ${e.shortId}` : ''}
                        <span className="font-normal text-muted-foreground">, {category}</span>
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {[formatDate(e.returnedAt), note ? t(note) : null].filter(Boolean).join(', ')}
                      </p>
                    </div>
                    <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
                      {total > 0 ? formatMoney(total) : '—'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('myRewash.empty')}</p>
        )}

        <Link
          to="/my-account?filter=penalty"
          className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          {t('myRewash.openAccount')}
          <ChevronRight className="size-4" />
        </Link>
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-base font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/**
 * Bepul limit — xodimning OXIRGI N ta ishi bo'yicha (oy emas). Katakchalar: ishlatilgani to'ladi, qolgani bo'sh, limitdan
 * oshgani qizil. «Bepul 2/3» matnidan ko'ra bir qarashda o'qiladi.
 */
function QuotaMeter({ limit }: { limit: RewashLimit | null }) {
  const { t } = useTranslation();
  if (!limit || limit.kind !== 'window' || limit.quota <= 0) return null;
  const over = Math.max(0, limit.used - limit.quota);
  const cells = Array.from({ length: limit.quota + over }, (_, i) => i);
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {cells.map((i) => (
          <span
            key={i}
            className={cn(
              'h-2 flex-1 rounded-full',
              i >= limit.quota
                ? 'bg-red-500'
                : i < limit.used
                  ? limit.used >= limit.quota
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                  : 'bg-muted',
            )}
          />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {over > 0
          ? t('myRewash.quotaOver', { quota: limit.quota, over, window: limit.window })
          : limit.remaining > 0
            ? t('myRewash.quotaLeft', { left: limit.remaining, quota: limit.quota, window: limit.window })
            : t('myRewash.quotaDone', { quota: limit.quota, window: limit.window })}
      </p>
    </div>
  );
}
