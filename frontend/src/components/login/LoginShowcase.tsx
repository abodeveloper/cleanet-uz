import {
  Clock,
  Package,
  Repeat,
  Sparkles,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

const CRITICAL = 'bg-red-100 text-red-600 dark:bg-red-400/14 dark:text-red-300';
const WARNING = 'bg-amber-100 text-amber-700 dark:bg-amber-400/12 dark:text-amber-300';

const FINDINGS: { key: string; icon: LucideIcon; tone: string }[] = [
  { key: 'overdue', icon: Clock, tone: CRITICAL },
  { key: 'cash', icon: Wallet, tone: WARNING },
  { key: 'rewash', icon: Repeat, tone: WARNING },
];

const AREAS: { key: string; icon: LucideIcon }[] = [
  { key: 'orders', icon: Package },
  { key: 'logistics', icon: Truck },
  { key: 'money', icon: Wallet },
  { key: 'customers', icon: Users },
];

/** Namuna haftalik tushum (foizda); oxirgisi — savoldagi kun. */
const WEEK = [45, 60, 52, 75, 65, 82, 100];

/**
 * Kirish formasi yonidagi panel, faqat keng ekranda (rahbar uch variantdan A ni
 * tanladi, 2026-12-22). Kartalar — CHIZMA: raqamlar namuna, server so'rovi yo'q
 * (odam hali kirmagan), shuning uchun ekran o'qigichdan yashirin.
 */
export function LoginShowcase() {
  const { t } = useTranslation();

  return (
    <section className="login-showcase m-3 ml-0 hidden flex-col justify-center overflow-hidden rounded-xl px-10 py-7 lg:flex xl:px-12">
      <div className="mx-auto w-full max-w-[560px]">
        <h2 className="max-w-[15em] text-[28px] leading-tight font-semibold tracking-tight text-balance xl:text-[32px]">
          {t('login.showcase.title')}
        </h2>

        <div aria-hidden className="mt-7">
          <Card className="mr-14 shadow-[var(--shadow-float)]">
            <div className="flex items-center justify-between gap-3 border-b px-4.5 py-3.5">
              <span className="font-semibold">{t('login.showcase.today')}</span>
              <span className="shrink-0 text-[13px] text-muted-foreground">
                {t('login.showcase.count', { count: FINDINGS.length })}
              </span>
            </div>
            <ul className="divide-y">
              {FINDINGS.map(({ key, icon: Icon, tone }) => (
                <li key={key} className="flex items-start gap-3 px-4.5 py-2.5 text-sm">
                  <IconTile icon={Icon} className={tone} />
                  <div className="min-w-0">
                    <p className="font-medium">{t(`login.showcase.${key}.title`)}</p>
                    <p className="text-[13px] text-muted-foreground">
                      {t(`login.showcase.${key}.text`)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="mt-3.5 ml-14 px-4.5 py-4 text-sm shadow-[var(--shadow-float)]">
            <p className="ml-auto w-fit max-w-[90%] rounded-lg bg-accent px-3 py-2">
              {t('login.showcase.question')}
            </p>
            <div className="mt-3 flex items-start gap-2.5">
              <IconTile icon={Sparkles} className="bg-accent text-primary" />
              <div className="min-w-0">
                <p>{t('login.showcase.answer')}</p>
                <div className="mt-2.5 flex h-11 items-end gap-1.5">
                  {WEEK.map((height, index) => (
                    <span
                      key={height}
                      className={cn(
                        'w-6.5 rounded-t-sm bg-primary',
                        index < WEEK.length - 1 && 'opacity-35',
                      )}
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </Card>
        </div>

        <ul className="mt-7 grid grid-cols-2 gap-x-6 gap-y-3 text-sm font-medium">
          {AREAS.map(({ key, icon: Icon }) => (
            <li key={key} className="flex items-center gap-2.5">
              <Icon className="size-4.5 shrink-0 text-primary" aria-hidden />
              {t(`login.showcase.areas.${key}`)}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function IconTile({ icon: Icon, className }: { icon: LucideIcon; className: string }) {
  return (
    <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md', className)}>
      <Icon className="size-4" />
    </span>
  );
}
