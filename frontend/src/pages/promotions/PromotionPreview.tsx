import type { ReactNode } from 'react';
import { Headset, MessageCircle, Smartphone, type LucideIcon } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { PromotionChannel, PromotionKind } from '@/modules/promotions';

/**
 * «Mijoz buni qanday ko'radi» — haqiqiy joylardagi matn: Kabinet satrlari
 * Kabinetning o'z kalitlaridan (`customerApp.*`), bot satri
 * `telegram-customer-copy.ts` dagi kabi («Birinchi buyurtma uchun: …» buyurtma tasdig'ida,
 * do'stga taklif xabari). Yangi so'z o'ylab topilmaydi — ko'rinish yolg'on
 * bo'lsa rahbar yolg'onga ishonadi.
 *
 * Forma ostida, to'liq enda (yon tomonda emas — rahbar 2026-11 da maydonlarni
 * siqib qo'ygan yon ko'rinishni rad etgan).
 */
export function PromotionPreview({
  kind,
  code,
  channels,
  reward,
  friendAmount,
  referrerAmount,
}: {
  kind: PromotionKind;
  code: string;
  channels: PromotionChannel[];
  /** «20 000 so'm chegirma» / «15% chegirma, ko'pi bilan …». */
  reward: string;
  /** Do'st tavsiyasi kartasi: summa yoki foiz matni (Kabinet kartasidagi kabi). */
  friendAmount: string;
  referrerAmount: number;
}) {
  const { t } = useTranslation();
  const tiles: ReactNode[] = [];
  if (kind === 'channel') {
    if (channels.includes('bot')) {
      tiles.push(
        <Tile kind={kind} key="bot" icon={MessageCircle} where={t('promotions.preview.botConfirm')}>
          <Fact label={t('promotions.preview.bonus')} value={reward} />
        </Tile>,
      );
    }
    if (channels.includes('app')) {
      tiles.push(
        <Tile kind={kind} key="app" icon={Smartphone} where={t('promotions.preview.appNewOrder')}>
          <p className="font-semibold">{t('customerApp.newOrder.promo.bonusTitle', { reward })}</p>
          <p className="text-muted-foreground">{t('customerApp.newOrder.promo.bonusHint')}</p>
        </Tile>,
      );
    }
  } else if (kind === 'code') {
    const shown = code.trim().toUpperCase() || '…';
    tiles.push(
      <Tile kind={kind} key="app" icon={Smartphone} where={t('promotions.preview.appCode')}>
        <p className="font-semibold">
          <span className="tracking-wide">{shown}</span> — {reward}
        </p>
        <p className="text-muted-foreground">{t('customerApp.newOrder.promo.appliedHint')}</p>
      </Tile>,
      <Tile kind={kind} key="staff" staff icon={Headset} where={t('promotions.preview.staffCode')}>
        <p>{t('promotions.preview.staffCodeText', { code: shown })}</p>
      </Tile>,
    );
  } else {
    tiles.push(
      <Tile kind={kind} key="app" icon={Smartphone} where={t('promotions.preview.referralApp')}>
        <p className="font-semibold">{t('customerApp.referral.title')}</p>
        <p className="text-muted-foreground">
          {t('customerApp.referral.sub', { friend: friendAmount, mine: formatMoney(referrerAmount) })}
        </p>
      </Tile>,
      <Tile kind={kind} key="bot" icon={MessageCircle} where={t('promotions.preview.referralBot')}>
        <p className="font-semibold">{t('promotions.preview.inviteTitle')}</p>
        <p>{t('promotions.preview.inviteText', { reward })}</p>
      </Tile>,
    );
  }
  if (!tiles.length) return <p className="text-sm text-muted-foreground">{t('promotions.preview.noChannel')}</p>;
  return <div className="grid gap-3 sm:grid-cols-2">{tiles}</div>;
}

/** Rang `KIND_LOOK` bilan bir (ro'yxat va aksiya sahifasidagi tur rangi). */
const TONE: Record<PromotionKind, string> = {
  code: 'border-violet-200 bg-violet-50 text-violet-950 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-100',
  channel: 'border-sky-200 bg-sky-50 text-sky-950 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-100',
  referral: 'border-teal-200 bg-teal-50 text-teal-950 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-100',
};

/** Mijozga ko'rinadigan plitka — aksiya turi rangida; xodimniki (`staff`) kulrang. */
function Tile({
  icon: Icon,
  where,
  kind,
  staff,
  children,
}: {
  icon: LucideIcon;
  where: string;
  kind: PromotionKind;
  staff?: boolean;
  children: ReactNode;
}) {
  const tone = staff ? undefined : TONE[kind];
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5 shrink-0" aria-hidden />
        {where}
      </p>
      <div
        className={cn(
          'space-y-0.5 rounded-2xl rounded-tl-md border px-3.5 py-2.5 text-sm leading-relaxed',
          tone ?? 'border-transparent bg-muted/60',
        )}
      >
        {children}
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <p className="border-l-2 border-primary/40 pl-2">
      {label}: <b className="font-semibold">{value}</b>
    </p>
  );
}
