import { Link } from 'react-router-dom';
import { CalendarHeart, MessageCircle, RotateCcw, SlidersHorizontal, TicketPercent, UsersRound } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { promotionRewardText, type Promotion } from '@/modules/promotions';
import { promotionTemplates, type PromotionTemplate, type PromotionTemplateId } from './promotion-templates';

const ICONS: Record<PromotionTemplateId, typeof TicketPercent> = {
  firstOrder: MessageCircle,
  referral: UsersRound,
  welcomeCode: TicketPercent,
  seasonal: CalendarHeart,
  comeback: RotateCcw,
  custom: SlidersHorizontal,
};

/**
 * Tayyor aksiya kartalari — «Yangi aksiya» va bo'sh ro'yxatda. Karta matni
 * raqamlari bilan («Do'stga 20 000, taklif qilganga 30 000 so'm»): rahbar
 * bosishdan oldin nima ochilishini ko'rsin. Faol «Do'st tavsiyasi» bo'lsa
 * karta o'shanga olib boradi — server ikkinchisini baribir rad etadi.
 */
export function PromotionTemplatePicker({ promotions }: { promotions: Promotion[] }) {
  const { t } = useTranslation();
  const activeReferral = promotions.find((p) => p.kind === 'referral' && p.isActive && p.status !== 'ended');
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {promotionTemplates(new Date()).map((tpl) => {
        const Icon = ICONS[tpl.id];
        const taken = tpl.id === 'referral' ? activeReferral : undefined;
        return (
          <Link
            key={tpl.id}
            to={taken ? `/promotions/${taken.id}` : `/promotions/new?template=${tpl.id}`}
            className={cn(
              'group flex flex-col rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30',
              tpl.id === 'custom' && 'border-dashed',
            )}
          >
            <span
              className={cn(
                'flex size-10 items-center justify-center rounded-full',
                tpl.id === 'custom' ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
              )}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="mt-3 text-[15px] font-semibold leading-tight">{t(`promotions.templates.${tpl.id}.title`)}</span>
            <span className="mt-1 text-sm leading-snug text-muted-foreground">{templateText(tpl, t)}</span>
            <span className="mt-auto pt-3 text-xs text-muted-foreground">
              {taken
                ? t('promotions.templates.referralActive', { name: taken.name })
                : tpl.audience
                  ? t(`promotions.templates.audience.${tpl.audience}`)
                  : null}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function templateText(tpl: PromotionTemplate, t: (k: string, o?: Record<string, string | number>) => string) {
  const d = tpl.draft;
  const reward = promotionRewardText(
    { rewardType: d.rewardType, rewardValue: d.rewardValue || '0', maxDiscount: d.maxDiscount || null },
    t,
    formatMoney,
  );
  return t(`promotions.templates.${tpl.id}.text`, {
    reward,
    code: d.code,
    friend: formatMoney(Number(d.rewardValue) || 0),
    mine: formatMoney(Number(d.referrerRewardAmount) || 0),
  });
}
