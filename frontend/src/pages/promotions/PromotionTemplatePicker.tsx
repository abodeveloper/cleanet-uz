import { Link } from 'react-router-dom';
import { CalendarHeart, CircleCheck, MessageCircle, RotateCcw, SlidersHorizontal, TicketPercent, UserPlus, UsersRound } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { promotionRewardText, type Promotion } from '@/modules/promotions';
import { KIND_LOOK, LIVE_STATUSES, MUTED_TILE } from './promotion-look';
import { promotionTemplates, type PromotionAudience, type PromotionTemplate, type PromotionTemplateId } from './promotion-templates';

const ICONS: Record<PromotionTemplateId, typeof TicketPercent> = {
  firstOrder: MessageCircle,
  referral: UsersRound,
  welcomeCode: TicketPercent,
  seasonal: CalendarHeart,
  comeback: RotateCcw,
  custom: SlidersHorizontal,
};

const AUDIENCE_ICON: Record<PromotionAudience, typeof TicketPercent> = { new: UserPlus, all: UsersRound, old: RotateCcw };

/**
 * Xuddi shu aksiya allaqachon ishlayaptimi. Tavsiya va birinchi buyurtma
 * chegirmasi — bittadan (ikkinchisi rad etiladi yoki birinchisini jimgina
 * almashtiradi), shuning uchun karta o'shanga olib boradi. Kodli aksiyada faqat
 * aytiladi: boshqa kod bilan yana bittasini ochish mumkin.
 */
function runningLike(tpl: PromotionTemplate, promotions: Promotion[]): Promotion | undefined {
  const live = promotions.filter((p) => LIVE_STATUSES.has(p.status));
  if (tpl.id === 'custom') return undefined;
  if (tpl.draft.kind === 'code') return live.find((p) => p.code === tpl.draft.code);
  return live.find((p) => p.kind === tpl.draft.kind);
}

/**
 * Tayyor aksiya kartalari — «Yangi aksiya» va bo'sh ro'yxatda. Karta matni
 * raqamlari bilan («Do'stga 20 000, taklif qilganga 30 000 so'm»): rahbar
 * bosishdan oldin nima ochilishini ko'rsin. Belgi rangi — aksiya turi rangi
 * (`KIND_LOOK`), ro'yxat va aksiya sahifasidagi kabi.
 */
export function PromotionTemplatePicker({ promotions }: { promotions: Promotion[] }) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {promotionTemplates(new Date()).map((tpl) => {
        const Icon = ICONS[tpl.id];
        const running = runningLike(tpl, promotions);
        const taken = tpl.draft.kind === 'code' ? undefined : running;
        const Audience = tpl.audience ? AUDIENCE_ICON[tpl.audience] : null;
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
                'grid size-10 place-items-center rounded-xl',
                tpl.id === 'custom' ? MUTED_TILE : KIND_LOOK[tpl.draft.kind].tile,
              )}
            >
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="mt-3 text-[15px] font-semibold leading-tight">{t(`promotions.templates.${tpl.id}.title`)}</span>
            <span className="mt-1 text-sm leading-snug text-muted-foreground">{templateText(tpl, t)}</span>
            <span className="mt-auto pt-3 text-xs">
              {running ? (
                <span className="flex items-start gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                  <CircleCheck className="size-3.5 shrink-0" aria-hidden />
                  {t(`promotions.templates.${taken ? 'referralActive' : 'codeActive'}`, { name: running.name, code: running.code ?? '' })}
                </span>
              ) : Audience ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Audience className="size-3.5 shrink-0" aria-hidden />
                  {t(`promotions.templates.audience.${tpl.audience}`)}
                </span>
              ) : null}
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
