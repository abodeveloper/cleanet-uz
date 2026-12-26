import { useState, type ReactNode } from "react";
import {
  MessagesSquare,
  Route,
  ShieldCheck,
  Timer,
  Truck,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { SectionHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VehicleRulesDialog } from "@/components/vehicles/VehicleRulesDialog";
import { useTranslation } from "@/i18n";

/**
 * «Ish qoidalari» — 20 dan ortiq karta MAVZU bo'yicha besh bo'limda
 * (joylar 2026-12-21 da «Tsex sozlamalari → Joylar»ga ko'chdi).
 * Ilgari ular qo'shilgan vaqti bo'yicha bitta uzun ro'yxat edi: huquq
 * kartalari orasida QR yorliq, muddatlar orasida joylar turardi.
 *
 * 2026-12-04 dan har bo'lim — Sozlamalar chap menyusida ALOHIDA sahifa
 * (`?tab=rules-*`, `settings-nav.ts`). Bitta uzun sahifa va tepadagi
 * aylanma tanlov rad etildi: tab ~11 ekran edi, kerakli kartani topish
 * uchun aylantirish kerak bo'lardi.
 */
const WORK_RULES_SECTIONS = [
  { id: "who", icon: UsersRound },
  { id: "orders", icon: Timer },
  { id: "leads", icon: MessagesSquare },
  { id: "control", icon: ShieldCheck },
  { id: "logistics", icon: Truck },
] as const satisfies ReadonlyArray<{ id: string; icon: LucideIcon }>;

type WorkRulesSectionId = (typeof WORK_RULES_SECTIONS)[number]["id"];

const K = "settings.company.workRulesSections";
const anchor = (id: WorkRulesSectionId) => `work-rules-${id}`;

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
