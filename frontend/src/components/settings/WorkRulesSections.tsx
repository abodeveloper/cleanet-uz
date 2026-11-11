import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  CalendarClock,
  MapPin,
  Route,
  ShieldCheck,
  Truck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { SectionHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VehicleRulesDialog } from "@/components/vehicles/VehicleRulesDialog";
import { useTranslation } from "@/i18n";
import { cn } from "@/lib/utils";

/**
 * «Ish qoidalari» — 20 dan ortiq karta MAVZU bo'yicha besh bo'limda.
 * Ilgari ular qo'shilgan vaqti bo'yicha bitta uzun ro'yxat edi: huquq
 * kartalari orasida QR yorliq, muddatlar orasida joylar turardi.
 *
 * Tepada yopishgan tanlov (`WorkRulesNav`) — bosilsa bo'limga o'tadi,
 * aylantirganda joriy bo'lim belgilanadi. Chapdagi mundarija ATAYLAB
 * emas: sozlamalarning o'z chap menyusi bor, ikkinchi ustun joyni siqardi.
 */
const WORK_RULES_SECTIONS = [
  { id: "who", icon: UsersRound },
  { id: "orders", icon: CalendarClock },
  { id: "places", icon: MapPin },
  { id: "control", icon: ShieldCheck },
  { id: "logistics", icon: Truck },
] as const satisfies ReadonlyArray<{ id: string; icon: LucideIcon }>;

type WorkRulesSectionId = (typeof WORK_RULES_SECTIONS)[number]["id"];

const K = "settings.company.workRulesSections";
const anchor = (id: WorkRulesSectionId) => `work-rules-${id}`;
/** Header (64) + oraliq (16) + tanlov (~52) + oraliq — bo'lim sarlavhasi shu chiziqdan pastda. */
const SPY_OFFSET = 170;

export function WorkRulesNav() {
  const { t } = useTranslation();
  const [active, setActive] = useState<WorkRulesSectionId>("who");
  const navRef = useRef<HTMLElement>(null);

  // Telefonda tanlov yonga suriladi — joriy band ekrandan chiqib qolmasin.
  useEffect(() => {
    const nav = navRef.current;
    const button = nav?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    if (!nav || !button) return;
    const left = button.offsetLeft - nav.clientWidth / 2 + button.offsetWidth / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let current: WorkRulesSectionId = WORK_RULES_SECTIONS[0].id;
      for (const { id } of WORK_RULES_SECTIONS) {
        const el = document.getElementById(anchor(id));
        if (el && el.getBoundingClientRect().top <= SPY_OFFSET) current = id;
      }
      // Sahifa oxiriga yetganda oxirgi bo'lim — u qisqa, tepaga chiqmaydi.
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4
      ) {
        current = WORK_RULES_SECTIONS[WORK_RULES_SECTIONS.length - 1].id;
      }
      setActive(current);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Sozlamalarning chap menyusi bilan BIR XIL: karta, soya, yopishish
  // balandligi va tanlangan band uslubi. Ortida fon tasmasi YO'Q — sahifa
  // va yonlariga chiqqan tasma kartalar ustida chiziq bo'lib ko'rinardi
  // (foydalanuvchi ko'rsatgan). Faqat header bilan tanlov orasidagi
  // bo'shliq sahifa fonida yopiladi (`before:`) — ortidan karta chiqmasin.
  return (
    <nav
      ref={navRef}
      aria-label={t(`${K}.navLabel`)}
      className="sticky top-[4.5rem] z-20 flex gap-1 overflow-x-auto rounded-xl bg-card p-1.5 shadow-[var(--shadow-card)] before:pointer-events-none before:fixed before:inset-x-0 before:top-14 before:h-4 before:bg-background before:content-[''] sm:top-20 sm:before:top-16"
    >
      {WORK_RULES_SECTIONS.map(({ id, icon: Icon }) => (
        <button
          key={id}
          type="button"
          data-section={id}
          aria-current={active === id ? 'true' : undefined}
          onClick={() =>
            document.getElementById(anchor(id))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          }
          className={cn(
            'flex min-h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors',
            active === id
              ? 'bg-primary/10 text-foreground [&_svg]:text-primary'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground dark:text-foreground/60 dark:hover:bg-white/5 [&_svg]:text-muted-foreground/60',
          )}
        >
          <Icon className="size-4" />
          {t(`${K}.${id}.title`)}
        </button>
      ))}
    </nav>
  );
}

export function WorkRulesSection({
  id,
  children,
}: {
  id: WorkRulesSectionId;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const Icon = WORK_RULES_SECTIONS.find((s) => s.id === id)!.icon;
  return (
    <section id={anchor(id)} className="scroll-mt-40 space-y-4">
      <div className="flex items-center gap-3 px-1">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight">{t(`${K}.${id}.title`)}</h2>
          <p className="text-sm text-muted-foreground">{t(`${K}.${id}.description`)}</p>
        </div>
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

/**
 * Mashina qoidalari o'z endpointida va «Mashinalar» sahifasida yashaydi —
 * bu yerda faqat o'sha oynani ochadigan karta, aks holda rahbar ularni
 * sozlamalardan izlab topa olmasdi. Oyna o'zi saqlaydi (forma emas).
 */
export function VehicleRulesCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Card>
      <SectionHeader
        icon={Route}
        title={t(`${K}.vehicleRules.title`)}
        description={t(`${K}.vehicleRules.description`)}
        action={
          <Button type="button" variant="outline" onClick={() => setOpen(true)}>
            {t(`${K}.vehicleRules.open`)}
          </Button>
        }
      />
      {open ? <VehicleRulesDialog onBack={() => setOpen(false)} /> : null}
    </Card>
  );
}
