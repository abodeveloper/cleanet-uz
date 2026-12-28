import { useState, type ReactNode } from "react";
import { Car, ChevronDown, ChevronRight, Users } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n";
import { useManagerAccess } from "@/lib/use-manager-access";
import { cn } from "@/lib/utils";
import { useVehicles, vehicleStatus } from "@/modules/driver-tracking";
import {
  FLAT_PROBLEMS_MAX,
  problemGroups,
  type DeskProblem,
  type LoadLimits,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type ProblemGroup,
  type ProblemKind,
} from "@/modules/operations";
import { ClearLine, TodoIcon } from "@/pages/dashboard/_components/TodoList";
import { L } from "./logistics-hooks";
import {
  intakePath,
  PROBLEM_ICON,
  problemTone,
  ROW_GRID,
  useActions,
  type DeskHandlers,
} from "./problem-actions";
import { ActionButton, ProblemRow, WaitingRow } from "./ProblemRow";
import { useProblemText } from "./problem-text";

const S = `${L}.solve`;
/** Ochiq guruhda birdan shuncha; qolgani joyida ochiladi. */
const GROUP_SHOWN = 5;
const WAITING_SHOWN = 20;

type Shared = {
  drivers: LogisticsDriver[];
  limits: LoadLimits | null;
  now: number;
  handlers: DeskHandlers;
};

/**
 * «Hal qilish kerak» — bir turdagi muammolar bitta guruhda (A variant, egasi
 * 2026-12-28). Muammo kam bo'lsa guruh yo'q: hammasi tugmasi bilan birdan
 * ochiq. Buni korxona katta-kichikligi emas, shu paytdagi muammolar soni hal
 * qiladi.
 */
export function ProblemList({
  problems,
  onPlan,
  ...shared
}: Shared & { problems: DeskProblem[]; onPlan: (orders: LogisticsOrderCard[]) => void }) {
  const { t } = useTranslation();
  const phone = useMediaQuery("(max-width: 639px)");
  // Foydalanuvchi bosgani; bosmaganida tepadagi guruhlar ochiq turadi.
  const [toggled, setToggled] = useState<Partial<Record<ProblemKind, boolean>>>({});
  const flat = problems.length <= FLAT_PROBLEMS_MAX;
  const groups = flat ? [] : problemGroups(problems);
  const openByDefault = phone ? 1 : 2;

  return (
    <Card className="@container overflow-hidden">
      {problems.length === 0 ? <ClearLine>{t(`${S}.clear`)}</ClearLine> : null}
      {flat ? (
        <ul className={cn(ROW_GRID, "divide-y divide-divider")}>
          {problems.map((p) => (
            <ProblemRow key={p.key} problem={p} alone {...shared} />
          ))}
        </ul>
      ) : (
        <ul className="divide-y divide-divider">
          {groups.map((g, i) =>
            g.problems.length === 1 ? (
              <li key={g.kind}>
                <ul className={ROW_GRID}>
                  <ProblemRow problem={g.problems[0]} alone {...shared} />
                </ul>
              </li>
            ) : (
              <Group
                key={g.kind}
                group={g}
                open={toggled[g.kind] ?? i < openByDefault}
                onToggle={(open) => setToggled((v) => ({ ...v, [g.kind]: open }))}
                onPlan={onPlan}
                {...shared}
              />
            ),
          )}
        </ul>
      )}
      {flat && problems.length > 0 ? (
        <ClearLine className="border-t border-divider">{t(`${S}.restOk`)}</ClearLine>
      ) : null}
      <VehicleLine quiet={flat} />
    </Card>
  );
}

function Group({
  group: g,
  open,
  onToggle,
  onPlan,
  ...shared
}: Shared & {
  group: ProblemGroup;
  open: boolean;
  onToggle: (open: boolean) => void;
  onPlan: (orders: LogisticsOrderCard[]) => void;
}) {
  const text = useProblemText().group(g);
  const [all, setAll] = useState(false);
  const rest = g.problems.length - GROUP_SHOWN;
  const action = useGroupAction(g, shared.handlers, onPlan);
  const tone = g.problems.some((p) => problemTone(p) === "red") ? "red" : problemTone(g.problems[0]);
  return (
    <li>
      <div className="flex items-center gap-3 pr-2 sm:pr-3">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => onToggle(!open)}
          className="flex min-w-0 flex-1 items-center gap-3 py-3.5 pl-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-3.5 sm:pl-5"
        >
          <TodoIcon icon={PROBLEM_ICON[g.kind]} tone={tone} />
          <span className="min-w-0 flex-1">
            <span className="block break-words text-[15px] font-semibold leading-snug">{text.title}</span>
            <span className="mt-0.5 block break-words text-sm leading-snug text-muted-foreground">
              {text.hint}
            </span>
          </span>
        </button>
        {action ? <div className="max-sm:hidden">{action}</div> : null}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          tabIndex={-1}
          aria-hidden
          onClick={() => onToggle(!open)}
        >
          <ChevronDown className={cn("transition-transform", open && "rotate-180")} />
        </Button>
      </div>
      {open ? (
        <div className="pb-3 sm:pb-4 sm:pl-[4.625rem] sm:pr-5">
          {action ? <div className="px-4 pb-2 *:w-full sm:hidden">{action}</div> : null}
          <div className="overflow-hidden border-border max-sm:border-t sm:rounded-lg sm:border">
            <ul className={cn(ROW_GRID, "divide-y divide-divider")}>
              {(all ? g.problems : g.problems.slice(0, GROUP_SHOWN)).map((p) => (
                <ProblemRow key={p.key} problem={p} alone={false} {...shared} />
              ))}
            </ul>
            {rest > 0 ? <MoreButton open={all} count={rest} onClick={() => setAll((v) => !v)} /> : null}
          </div>
        </div>
      ) : null}
    </li>
  );
}

/** Guruhni birdan yopadigan tugma — faqat bitta amal hammasiga to'g'ri kelsa. */
function useGroupAction(
  g: ProblemGroup,
  handlers: DeskHandlers,
  onPlan: (orders: LogisticsOrderCard[]) => void,
): ReactNode {
  const { t } = useTranslation();
  const { orders: canDispatch } = useManagerAccess();
  const actionOf = useActions(handlers);
  if (g.kind === "unassigned_overdue" && canDispatch) {
    const orders = g.problems.flatMap((p) => (p.order ? [p.order] : []));
    return (
      <Button type="button" variant="outline" onClick={() => onPlan(orders)}>
        <Users />
        {t(`${S}.action.plan`)}
      </Button>
    );
  }
  if (g.kind === "stuck_handover") {
    const paths = new Set(g.problems.map(intakePath));
    const action = actionOf("intake", g.problems[0], null);
    if (paths.size === 1 && action?.to && paths.has(action.to)) {
      return <ActionButton action={action} variant="outline" />;
    }
  }
  return null;
}

function MoreButton({ open, count, onClick }: { open: boolean; count: number; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onClick}
      className="flex min-h-11 w-full items-center justify-center border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-muted/40"
    >
      {t(open ? "roleHome.less" : "roleHome.more", { count })}
    </button>
  );
}

/**
 * Mashinalar — bitta qator. Trackerning jimligi ishni to'xtatmaydi, shuning
 * uchun muammolar soniga qo'shilmaydi va «Mashinalar» sahifasida hal qilinadi
 * (qoida egasi bilan 2026-12-27 da kelishilgan). Haydovchining joyi
 * kelmayotgani esa tepada alohida muammo.
 */
function VehicleLine({ quiet }: { quiet: boolean }) {
  const { t } = useTranslation();
  const query = useVehicles(true);
  const tracked = (query.data ?? []).filter((v) => v.tracker);
  const count = tracked.filter((v) => vehicleStatus(t, v, query.dataUpdatedAt).attention).length;
  if (!tracked.length || (quiet && !count)) return null;
  if (!count) {
    return <ClearLine className="border-t border-divider">{t(`${S}.vehiclesOk`)}</ClearLine>;
  }
  return (
    <Link
      to="/vehicles"
      className="flex items-center gap-2.5 border-t border-divider px-4 py-3 text-sm leading-snug hover:bg-muted/40 sm:px-5"
    >
      <Car className="size-[18px] shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
      <span className="min-w-0 flex-1">{t(`${S}.vehiclesSilent`, { count })}</span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** «Berilmagan» — haydovchisi yo'q, lekin hali vaqti bor ishlar. */
export function WaitingList({ orders, ...shared }: Shared & { orders: LogisticsOrderCard[] }) {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const rest = orders.length - WAITING_SHOWN;
  if (!orders.length) {
    return (
      <Card className="overflow-hidden">
        <ClearLine>{t(`${S}.waitingEmpty`)}</ClearLine>
      </Card>
    );
  }
  return (
    <Card className="@container overflow-hidden">
      <ul className={cn(ROW_GRID, "divide-y divide-divider")}>
        {(all ? orders : orders.slice(0, WAITING_SHOWN)).map((o) => (
          <WaitingRow key={`${o.phase}-${o.id}`} order={o} {...shared} />
        ))}
      </ul>
      {rest > 0 ? <MoreButton open={all} count={rest} onClick={() => setAll((v) => !v)} /> : null}
    </Card>
  );
}
