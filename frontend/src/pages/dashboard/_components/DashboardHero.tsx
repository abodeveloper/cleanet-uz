import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SceneIllustration, type SceneName } from "@/components/illustrations";
import { cn } from "@/lib/utils";

export interface HeroCta {
  /** Sahifa yoki oyna: bittasi beriladi. */
  to?: string;
  onClick?: () => void;
  /** Xarita (yangi oynada) yoki `tel:`. */
  href?: string;
  label: string;
  icon?: LucideIcon;
}

export interface DashboardHeroProps {
  /** Sarlavha ustidagi kichik gap (salom) — sarlavhaning o'zi ishni aytganda. */
  eyebrow?: string;
  /** Salom yonidagi kichik «?» — bosh sahifada sarlavha qatori yo'q. */
  help?: ReactNode;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  cta?: HeroCta;
  secondaryCta?: HeroCta;
  /** O'ng tomonda ko'rsatiladigan qo'shimcha kontent (masalan katta raqam). */
  aside?: ReactNode;
  /**
   * Rol rasmi (bezak, holat emas). Keng ekranda o'ngda katta; tor ekranda
   * (telefon, `aside` bo'lsa planshet ham) sarlavha yonida KICHIK nusxa —
   * tugmalar birinchi ekranda qolsin.
   */
  scene?: SceneName;
  /** Telefonda ikki tugma yonma-yon. */
  sideBySide?: boolean;
}

export function DashboardHero({
  eyebrow,
  help,
  title,
  subtitle,
  icon: Icon,
  cta,
  secondaryCta,
  aside,
  scene,
  sideBySide = false,
}: DashboardHeroProps) {
  // «?» oxirgi so'zga bog'langan: uzun ismda yolg'iz o'zi pastki qatorga tushardi.
  const words = eyebrow?.split(' ') ?? [];
  return (
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#002a30] to-[#0a7a32] p-5 text-white shadow-lg shadow-[rgb(0_42_48_/0.2)] dark:border dark:border-border dark:from-card dark:to-[#14432a] dark:shadow-none sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2.5">
            {Icon ? (
              <Icon className="mt-0.5 size-5 shrink-0 text-white/85" />
            ) : null}
            <div className="min-w-0">
              {eyebrow ? (
                // Yuklanayotganda salom sarlavhada — «?» yolg'iz qator bo'lib turmasin.
                // «?» matn ichida: yonma-yon turganda telefonda salom ikki qatorga bo'linardi.
                <div className="mb-0.5 text-sm text-white/80">
                  {words.slice(0, -1).join(' ')}{' '}
                  <span className="whitespace-nowrap">
                    {words.at(-1)}
                    {help ? <span className="ml-1 inline-flex align-middle">{help}</span> : null}
                  </span>
                </div>
              ) : null}
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-1.5 max-w-xl text-sm text-white/75 max-sm:hidden">
                  {subtitle}
                </p>
              ) : null}
            </div>
            {scene ? (
              <div
                className={
                  aside
                    ? "-my-2 -mr-2 ml-auto w-[124px] shrink-0 xl:hidden"
                    : "-my-2 -mr-2 ml-auto w-[124px] shrink-0 md:hidden"
                }
              >
                <SceneIllustration scene={scene} blob={false} />
              </div>
            ) : null}
          </div>
          {/* Telefonda izoh rasm ostida, to'liq enda: yonida tor ustunda besh
              qatorga cho'zilib, tugmani pastga surardi. */}
          {subtitle ? (
            <p className="mt-2 text-sm text-white/75 sm:hidden">{subtitle}</p>
          ) : null}
          {(cta || secondaryCta) && (
            <div
              className={cn(
                'mt-4 flex flex-col gap-2 sm:mt-5 sm:flex-row sm:flex-wrap sm:gap-2.5',
                // Ikki qisqa tugma telefonda yonma-yon: birinchi ekranda ish ham ko'rinsin.
                // Kengligi matniga qarab (teng emas): «Qadoqlashga o'tish» yarmiga sig'masdi.
                sideBySide && 'max-sm:flex-row max-sm:flex-wrap max-sm:*:w-auto max-sm:*:flex-auto',
              )}
            >
              {cta ? (
                <HeroButton
                  cta={cta}
                  className={cn(
                    'h-10 w-full bg-white text-[#002a30] hover:bg-white/90 sm:h-11 sm:w-auto sm:px-6',
                    sideBySide && 'max-sm:h-11 max-sm:gap-1.5 max-sm:px-3 max-sm:text-[13px]',
                  )}
                />
              ) : null}
              {secondaryCta ? (
                <HeroButton
                  cta={secondaryCta}
                  variant="outline"
                  className={cn(
                    'h-10 w-full border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:h-11 sm:w-auto sm:px-6 dark:border-white/20 dark:bg-white/10 dark:hover:bg-white/15',
                    sideBySide && 'max-sm:h-11 max-sm:gap-1.5 max-sm:px-3 max-sm:text-[13px]',
                  )}
                />
              ) : null}
            </div>
          )}
        </div>
        {scene ? (
          <div
            className={
              aside
                ? "-my-4 hidden w-[200px] shrink-0 self-center xl:block"
                : "-my-6 -mr-2 hidden w-[240px] shrink-0 self-center md:block lg:w-[280px]"
            }
          >
            <SceneIllustration scene={scene} blob={false} />
          </div>
        ) : null}
        {aside ? (
          <div className="w-full shrink-0 sm:w-auto sm:min-w-[9.5rem]">{aside}</div>
        ) : null}
      </div>
    </div>
  );
}

function HeroButton({
  cta,
  variant,
  className,
}: {
  cta: HeroCta;
  variant?: "outline";
  className: string;
}) {
  const body = (
    <>
      {cta.icon ? <cta.icon className="size-4" /> : null}
      {cta.label}
    </>
  );
  if (cta.href)
    return (
      <Button asChild variant={variant} className={className}>
        <a href={cta.href} {...(cta.href.startsWith('http') ? { target: '_blank', rel: 'noreferrer' } : {})}>
          {body}
        </a>
      </Button>
    );
  return cta.to ? (
    <Button asChild variant={variant} className={className}>
      <Link to={cta.to}>{body}</Link>
    </Button>
  ) : (
    <Button type="button" variant={variant} className={className} onClick={cta.onClick}>
      {body}
    </Button>
  );
}
