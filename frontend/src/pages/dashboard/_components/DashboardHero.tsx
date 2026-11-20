import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SceneIllustration, type SceneName } from "@/components/illustrations";

export interface HeroCta {
  to: string;
  label: string;
  icon?: LucideIcon;
}

export interface DashboardHeroProps {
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
}

export function DashboardHero({
  title,
  subtitle,
  icon: Icon,
  cta,
  secondaryCta,
  aside,
  scene,
}: DashboardHeroProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#002a30] to-[#0a7a32] p-5 text-white shadow-lg shadow-[rgb(0_42_48_/0.2)] dark:from-primary dark:to-[#0a9f38] dark:text-primary-foreground dark:shadow-primary/20 sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2.5">
            {Icon ? (
              <Icon className="mt-0.5 size-5 shrink-0 text-white/85 dark:text-primary-foreground/85" />
            ) : null}
            <div className="min-w-0">
              <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
                {title}
              </h2>
              {subtitle ? (
                <p className="mt-1.5 max-w-xl text-sm text-white/75 dark:text-primary-foreground/70">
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
          {(cta || secondaryCta) && (
            <div className="mt-4 flex flex-col gap-2 sm:mt-5 sm:flex-row sm:flex-wrap sm:gap-2.5">
              {cta ? (
                <Button
                  asChild
                  size="default"
                  className="h-10 w-full bg-white text-[#002a30] hover:bg-white/90 sm:h-11 sm:w-auto sm:px-6 dark:bg-[#002a30] dark:text-white dark:hover:bg-[#002a30]/90"
                >
                  <Link to={cta.to}>
                    {cta.icon ? <cta.icon className="size-4" /> : null}
                    {cta.label}
                  </Link>
                </Button>
              ) : null}
              {secondaryCta ? (
                <Button
                  asChild
                  size="default"
                  variant="outline"
                  className="h-10 w-full border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white sm:h-11 sm:w-auto sm:px-6 dark:border-[#002a30]/25 dark:bg-white/35 dark:text-primary-foreground dark:hover:bg-white/50 dark:hover:text-primary-foreground"
                >
                  <Link to={secondaryCta.to}>
                    {secondaryCta.icon ? (
                      <secondaryCta.icon className="size-4" />
                    ) : null}
                    {secondaryCta.label}
                  </Link>
                </Button>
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
