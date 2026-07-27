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
    <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 p-6 text-white shadow-lg shadow-teal-500/20 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            {Icon ? <Icon className="size-5 text-teal-100" /> : null}
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              {title}
            </h2>
          </div>
          {subtitle ? (
            <p className="mt-1.5 max-w-xl text-sm text-teal-50/90">
              {subtitle}
            </p>
          ) : null}
          {(cta || secondaryCta) && (
            <div className="mt-5 flex flex-wrap gap-2.5">
              {cta ? (
                <Button asChild variant="secondary" size="lg">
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
                  className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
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
