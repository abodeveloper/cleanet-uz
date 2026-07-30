import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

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
}

export function DashboardHero({
  title,
  subtitle,
  icon: Icon,
  cta,
  secondaryCta,
  aside,
}: DashboardHeroProps) {
  return (
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-[#002a30] to-[#0a7a32] p-6 text-white shadow-lg shadow-[rgb(0_42_48_/0.2)] dark:from-primary dark:to-[#0a9f38] dark:text-primary-foreground dark:shadow-primary/20 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            {Icon ? (
              <Icon className="size-5 text-primary dark:text-primary-foreground/80" />
            ) : null}
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              {title}
            </h2>
          </div>
          {subtitle ? (
            <p className="mt-1.5 max-w-xl text-sm text-white/75 dark:text-primary-foreground/70">
              {subtitle}
            </p>
          ) : null}
          {(cta || secondaryCta) && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {cta ? (
                <Button
                  asChild
                  size="lg"
                  className="bg-white text-[#002a30] hover:bg-white/90 dark:bg-[#002a30] dark:text-white dark:hover:bg-[#002a30]/90"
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
                  size="lg"
                  variant="outline"
                  className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white dark:border-[#002a30]/25 dark:bg-white/35 dark:text-primary-foreground dark:hover:bg-white/50 dark:hover:text-primary-foreground"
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
        {aside ? <div className="shrink-0">{aside}</div> : null}
      </div>
    </div>
  );
}
