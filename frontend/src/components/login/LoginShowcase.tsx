import {
  Check,
  Factory,
  Sparkles,
  Star,
  TriangleAlert,
  Truck,
  UserRound,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

/** Muammo topilgan soha PASTKI qatorda birinchi: chiziq undan topilma kartasiga tushadi. */
const AREAS: { name: string; icon: LucideIcon; problem?: boolean }[] = [
  { name: 'cash', icon: Wallet },
  { name: 'customers', icon: UserRound },
  { name: 'staff', icon: Users },
  { name: 'workshop', icon: Factory, problem: true },
  { name: 'quality', icon: Star },
  { name: 'vehicles', icon: Truck },
];

/** Namuna kechikkan buyurtmalar: qayerda to'xtagani va qancha vaqtdan beri. */
const ORDERS = ['first', 'second', 'third'];

/**
 * Kirish formasi yonidagi panel, faqat keng ekranda: AI hamma sohani tekshirdi,
 * tsexda muammo topdi. Bu CHIZMA — raqamlar namuna («Namuna» deb yozilgan, xodim
 * o'z korxonasiniki deb o'ylamasin), so'rov yo'q, ekran o'qigichdan yashirin.
 * Mazmun va rad etilgan variantlar: `docs/agents/ui/login.md`.
 */
export function LoginShowcase() {
  const { t } = useTranslation();

  return (
    <section className="login-showcase m-3 ml-0 hidden flex-col justify-center overflow-hidden rounded-xl px-10 py-5 lg:flex xl:px-12">
      <div className="mx-auto w-full max-w-[580px]">
        <h2 className="max-w-[17em] text-[27px] leading-[1.18] font-semibold tracking-tight text-balance xl:text-[34px]">
          {t('login.showcase.title')}
        </h2>
        <p className="mt-3 max-w-[36em] text-[15px] leading-relaxed text-pretty text-muted-foreground">
          {t('login.showcase.text')}
        </p>

        <div aria-hidden className="mt-5">
          <ul className="grid grid-cols-3 gap-2.5">
            {AREAS.map((area) => (
              <AreaTile key={area.name} {...area} />
            ))}
          </ul>

          <Card className="mt-5 overflow-hidden shadow-[var(--shadow-float)]">
            <div className="px-6 pt-4 pb-3">
              <div className="flex items-center gap-2 text-sm">
                <Sparkles className="size-4 text-primary" />
                <span className="font-medium text-primary">{t('login.showcase.found')}</span>
                <span className="ml-auto text-muted-foreground">{t('login.showcase.sample')}</span>
              </div>
              <p className="mt-2 text-xl leading-snug font-semibold tracking-tight text-balance">
                {t('login.showcase.problem')}
              </p>
            </div>
            <ul className="divide-y border-t px-6 text-sm">
              {ORDERS.map((key, index) => (
                <li key={key} className="grid grid-cols-[1.15fr_1.1fr_0.85fr] items-center gap-3 py-2">
                  <span className="font-medium">{t(`login.showcase.orders.${key}.order`)}</span>
                  <span className="text-muted-foreground">
                    {t(`login.showcase.orders.${key}.place`)}
                  </span>
                  <span
                    className={cn(
                      'text-right font-medium',
                      index === 0
                        ? 'text-red-600 dark:text-red-300'
                        : 'text-amber-700 dark:text-amber-300',
                    )}
                  >
                    {t(`login.showcase.orders.${key}.since`)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex items-start gap-3 bg-accent/70 px-6 py-3 text-sm leading-snug">
              <Zap className="mt-px size-4.5 shrink-0 text-primary" />
              <div>
                <p className="font-semibold">{t('login.showcase.advice')}</p>
                <p className="mt-0.5">{t('login.showcase.action')}</p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

function AreaTile({ name, icon: Icon, problem }: { name: string; icon: LucideIcon; problem?: boolean }) {
  const { t } = useTranslation();
  const Status = problem ? TriangleAlert : Check;
  return (
    <li
      className={cn(
        'relative flex items-center gap-2.5 rounded-lg border px-3 py-2.5 xl:gap-3 xl:px-3.5',
        problem
          ? 'border-amber-400 bg-amber-50 dark:border-amber-300/70 dark:bg-amber-300/12'
          : 'bg-card/80',
      )}
    >
      <Icon
        className={cn(
          'size-5 shrink-0',
          problem ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground',
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{t(`login.showcase.areas.${name}`)}</p>
        <p
          className={cn(
            'text-[13px]',
            problem ? 'text-amber-700 dark:text-amber-300' : 'text-muted-foreground',
          )}
        >
          {t(problem ? 'login.showcase.problemFound' : 'login.showcase.fine')}
        </p>
      </div>
      <Status
        className={cn(
          'size-4 shrink-0',
          // Tor panelda belgi matnni ikki qatorga surardi; katakni rangi ham ajratadi.
          problem ? 'text-amber-700 max-xl:hidden dark:text-amber-300' : 'text-primary',
        )}
        strokeWidth={2.4}
      />
      {problem && (
        <span className="absolute top-full left-1/2 h-5 w-px bg-amber-400 dark:bg-amber-300/70" />
      )}
    </li>
  );
}
