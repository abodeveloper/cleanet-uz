import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  Info,
  MapPin,
  MoreHorizontal,
  Navigation,
  Phone,
  Truck,
  Undo2,
  UserCog,
  UserPlus,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useTranslation } from "@/i18n";
import { useManagerAccess } from "@/lib/use-manager-access";
import { cn } from "@/lib/utils";
import { dispatchBlockKey } from "@/modules/dispatch";
import {
  suggestDriver,
  type DeskProblem,
  type LoadLimits,
  type LogisticsDriver,
  type LogisticsOrderCard,
  type ProblemAction,
} from "@/modules/operations";
import { TodoIcon } from "@/pages/dashboard/_components/TodoList";
import { OrderBadges } from "@/pages/tasks/taskCardParts";
import { D, L, useWhen } from "./logistics-hooks";
import { PhaseBadge } from "./logistics-ui";
import {
  firstName,
  giveLabel,
  PROBLEM_ICON,
  problemTone,
  useActions,
  type DeskHandlers,
  type RowAction,
} from "./problem-actions";
import { useProblemText } from "./problem-text";

const S = `${L}.solve`;

const ROW =
  "space-y-1.5 @4xl:col-span-4 @4xl:grid @4xl:grid-cols-subgrid @4xl:items-center @4xl:gap-x-5 @4xl:space-y-0";

const isBreakdown = (kind: DeskProblem["kind"]) => kind.startsWith("vehicle_");

/** Muammo qatori. `alone` — guruhsiz: chapda tur belgisi, jumlada muammo nomi. */
export function ProblemRow({
  problem: p,
  alone,
  drivers,
  limits,
  handlers: h,
}: {
  problem: DeskProblem;
  alone: boolean;
  drivers: LogisticsDriver[];
  limits: LoadLimits | null;
  handlers: DeskHandlers;
}) {
  const { t } = useTranslation();
  const text = useProblemText();
  const actionOf = useActions(h);
  const o = p.order;
  const suggestion = p.kind === "unassigned_overdue" && o ? suggestDriver(o, drivers, limits) : null;
  const make = (a: ProblemAction | null) => (a ? actionOf(a, p, suggestion?.driver ?? null) : null);
  const [primary, secondary] = [make(p.primary), make(p.secondary)];
  const driverName = p.failed?.driverName ?? p.item?.driverName;

  return (
    <li className={cn(ROW, "px-4 py-3.5 sm:px-5")}>
      <Who
        icon={alone ? <TodoIcon icon={PROBLEM_ICON[p.kind]} tone={problemTone(p)} /> : null}
        order={o}
        title={text.driverTitle(p)}
        subtitle={p.item?.vehicleName}
      />
      <Fact
        strong={isBreakdown(p.kind)}
        order={o} bad={p.severity === "bad"} text={text.fact(p, alone)} />
      <div className="space-y-1">
        {p.opener === "me" ? <Line icon={UserRound}>{t(`${S}.yourOrder`)}</Line> : null}
        {o && !driverName && p.failed ? (
          <Line icon={Info}>{reasonText(t, p.failed.reason, p.failed.note)}</Line>
        ) : null}
        {o && driverName ? (
          <Line icon={Truck}>
            {p.failed
              ? [driverName, reasonText(t, p.failed.reason, p.failed.note)].join(": ")
              : p.kind === "return_request"
                ? [driverName, reasonText(t, p.item?.returnReason, p.item?.returnNote)]
                    .filter(Boolean)
                    .join(": ")
                : driverName}
          </Line>
        ) : null}
        {p.kind === "vehicle_broken" && p.item?.cargoCount && p.item.aheadCount ? (
          <Line icon={MapPin}>{t(`${S}.fact.aheadLeft`, { count: p.item.aheadCount })}</Line>
        ) : null}
        {isBreakdown(p.kind) && p.item?.faultNote ? (
          <Line icon={Info}>«{p.item.faultNote}»</Line>
        ) : null}
        {suggestion ? <SuggestionLine {...suggestion} /> : null}
        {o ? <PoolNotes order={o} /> : null}
        {p.holder ? (
          <Line icon={p.holder.party === "owner" ? UserCog : Users}>{text.holder(p.holder)}</Line>
        ) : null}
      </div>
      <Actions
        call={callTargets(t, p)}
        primary={primary}
        secondary={secondary}
        menu={p.menu.map(make)}
      />
    </li>
  );
}

/** «Berilmagan» — hali kechikmagan ish, o'sha qatorning o'zi. */
export function WaitingRow({
  order: o,
  drivers,
  limits,
  now,
  handlers: h,
}: {
  order: LogisticsOrderCard;
  drivers: LogisticsDriver[];
  limits: LoadLimits | null;
  now: number;
  handlers: DeskHandlers;
}) {
  const { t } = useTranslation();
  const when = useWhen();
  const { orders: canDispatch } = useManagerAccess();
  const suggestion = suggestDriver(o, drivers, limits);
  const w = when(o, now);
  return (
    <li className={cn(ROW, "px-4 py-3.5 sm:px-5")}>
      <Who icon={null} order={o} title="" />
      <Fact order={o} bad={false} text={w.text} />
      <div className="space-y-1">
        {suggestion ? <SuggestionLine {...suggestion} /> : null}
        <PoolNotes order={o} />
      </div>
      <Actions
        outline
        call={
          o.customerPhone
            ? [{ label: o.customerName, role: t(`${S}.call.customer`), phone: o.customerPhone }]
            : []
        }
        primary={
          canDispatch
            ? {
                key: "assign",
                label: giveLabel(t, suggestion?.driver ?? null),
                icon: UserPlus,
                run: () => h.onAssign(o, suggestion?.driver.workerId),
              }
            : null
        }
        secondary={
          canDispatch
            ? { key: "newTime", label: t(`${S}.action.newTime`), icon: CalendarClock, run: () => h.onNewTime(o) }
            : null
        }
        menu={[]}
      />
    </li>
  );
}

type T = ReturnType<typeof useTranslation>["t"];

const reasonText = (t: T, reason?: string | null, note?: string | null) =>
  [reason ? t(`dispatch.returnReason.${reason}`) : null, note ? `«${note}»` : null]
    .filter(Boolean)
    .join(", ");

type CallTarget = { label: string; role: string; phone: string };

function callTargets(t: T, p: DeskProblem): CallTarget[] {
  const out: CallTarget[] = [];
  if (p.order?.customerPhone) {
    out.push({
      label: p.order.customerName,
      role: t(`${S}.call.customer`),
      phone: p.order.customerPhone,
    });
  }
  if (p.item?.driverPhone) {
    out.push({
      label: p.item.driverName ?? "",
      role: t(`${S}.call.driver`),
      phone: p.item.driverPhone,
    });
  }
  return out;
}

function Who({
  icon,
  order: o,
  title,
  subtitle,
}: {
  icon: ReactNode;
  order: LogisticsOrderCard | null;
  title: string;
  subtitle?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {o ? (
            <Link
              to={`/orders/${o.id}`}
              className="min-w-0 break-words text-[15px] font-semibold leading-snug hover:underline"
            >
              № {o.orderNumber}, {o.customerName}
            </Link>
          ) : (
            <p className="text-[15px] font-semibold leading-snug">{title}</p>
          )}
          {o ? <OrderBadges orderType={o.orderType} isUrgent={o.isUrgent} reason={null} /> : null}
        </div>
        {(o?.address ?? subtitle) ? (
          <p className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted-foreground">
            {o?.address ?? subtitle}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function Fact({
  order,
  text,
  bad,
  strong = false,
}: {
  order: LogisticsOrderCard | null;
  text: string;
  bad: boolean;
  /** Haydovchi haqidagi muammo ham qizil: yo'lda qolgan mashina shoshilinch. */
  strong?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 @4xl:flex-col @4xl:items-start">
      {order ? <PhaseBadge phase={order.phase} /> : null}
      <span
        className={cn(
          "min-w-0 text-sm leading-snug",
          bad ? "font-medium text-red-600 dark:text-red-400" : "text-foreground/80",
          !order && !strong && "line-clamp-2 text-muted-foreground",
        )}
      >
        {text}
      </span>
    </div>
  );
}

function Line({ icon: Icon, tone, children }: { icon: LucideIcon; tone?: "warn"; children: ReactNode }) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 text-sm leading-snug",
        tone === "warn" ? "text-amber-800 dark:text-amber-300" : "text-foreground/80",
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

function SuggestionLine({ driver, distanceKm }: { driver: LogisticsDriver; distanceKm: number | null }) {
  const { t } = useTranslation();
  return (
    <Line icon={Navigation}>
      {distanceKm != null
        ? // Son va «km» ikki qatorga bo'linmasin.
          t(`${D}.queue.suggest`, {
            driver: firstName(driver),
            km: distanceKm.toLocaleString("ru-RU"),
          }).replace(/ (?=\S+$)/, "\u00a0")
        : t(driver.totalActive > 0 ? `${S}.lightest` : `${D}.queue.suggestFree`, {
            driver: firstName(driver),
          })}
    </Line>
  );
}

/** Tizim nega bermagani va bugun kim qaytargani — kimga berishni shu hal qiladi. */
function PoolNotes({ order: o }: { order: LogisticsOrderCard }) {
  const { t } = useTranslation();
  const block = dispatchBlockKey(o.dispatchBlock);
  const r = o.returned;
  return (
    <>
      {block ? (
        <Line icon={Info} tone="warn">
          {t(block)}
        </Line>
      ) : null}
      {r ? (
        <Line icon={Undo2}>
          {[
            r.reason === "not_loaded"
              ? t(`${D}.queue.notLoaded`, { driver: r.driverName ?? "" })
              : r.driverName
                ? t(`${D}.queue.returnedBy`, { driver: r.driverName })
                : t(`${D}.queue.returned`),
            reasonText(t, r.reason === "not_loaded" ? null : r.reason, r.note),
          ]
            .filter(Boolean)
            .join(": ")}
        </Line>
      ) : null}
    </>
  );
}

function Actions({
  call,
  primary,
  secondary,
  menu,
  outline,
}: {
  call: CallTarget[];
  primary: RowAction | null;
  secondary: RowAction | null;
  menu: (RowAction | null)[];
  outline?: boolean;
}) {
  const { t } = useTranslation();
  // Telefonda uchta yozuvli tugma sig'maydi: ikkinchisi «⋯» ichiga o'tadi.
  const phone = useMediaQuery("(max-width: 639px)");
  const rest = [...(phone && primary ? [secondary] : []), ...menu].filter(
    (a): a is RowAction => a !== null,
  );
  const side = phone && primary ? null : secondary;
  // Kompyuterda ikki yozuvli tugma yonida uchinchisi matnni siqib qo'yardi.
  const callInMenu = Boolean(side && primary);
  return (
    <div className="flex items-center gap-2 pt-1.5 @4xl:justify-end @4xl:pt-0">
      {callInMenu ? null : <CallButton targets={call} compact={Boolean(primary)} />}
      {side ? <ActionButton action={side} variant="outline" /> : null}
      {primary ? (
        <ActionButton action={primary} variant={outline ? "outline" : "default"} className="max-sm:flex-1" />
      ) : null}
      {rest.length || (callInMenu && call.length) ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline" size="icon" aria-label={t(`${S}.action.more`)}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {callInMenu ? <CallItems targets={call} /> : null}
            {rest.map((a) =>
              a.to ? (
                <DropdownMenuItem key={a.key} asChild>
                  <Link to={a.to}>
                    <a.icon className="size-4" />
                    {a.label}
                  </Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem key={a.key} onSelect={a.run}>
                  <a.icon className="size-4" />
                  {a.label}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}

export function ActionButton({
  action: a,
  variant,
  className,
}: {
  action: RowAction;
  variant: "default" | "outline";
  className?: string;
}) {
  const body = (
    <>
      <a.icon />
      {/* Uzun nom («Hammasini boshqasiga berish») telefonda ikki qatorga tushadi. */}
      <span className="min-w-0 max-sm:whitespace-normal">{a.label}</span>
    </>
  );
  return a.to ? (
    <Button asChild variant={variant} className={cn("min-w-0 max-sm:h-auto max-sm:min-h-10 max-sm:py-1.5", className)}>
      <Link to={a.to}>{body}</Link>
    </Button>
  ) : (
    <Button type="button" variant={variant} className={cn("min-w-0 max-sm:h-auto max-sm:min-h-10 max-sm:py-1.5", className)} onClick={a.run}>
      {body}
    </Button>
  );
}

/** Bitta raqam — darrov qo'ng'iroq; mijoz ham, haydovchi ham bo'lsa — tanlov. */
function CallButton({ targets, compact }: { targets: CallTarget[]; compact: boolean }) {
  const { t } = useTranslation();
  if (!targets.length) return null;
  const label = t(`${S}.action.call`);
  const cls = cn("shrink-0", compact && "max-sm:size-10 max-sm:px-0");
  const body = (
    <>
      <Phone />
      <span className={compact ? "max-sm:sr-only" : undefined}>{label}</span>
    </>
  );
  if (targets.length === 1) {
    return (
      <Button asChild variant="outline" className={cls}>
        <a href={`tel:${targets[0].phone}`}>{body}</a>
      </Button>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" className={cls}>
          {body}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <CallItems targets={targets} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function CallItems({ targets }: { targets: CallTarget[] }) {
  return targets.map((c) => (
    <DropdownMenuItem key={c.role} asChild>
      <a href={`tel:${c.phone}`}>
        <Phone className="size-4" />
        <span className="min-w-0">
          <span className="block text-xs text-muted-foreground">{c.role}</span>
          <span className="block break-words">{c.label}</span>
        </span>
      </a>
    </DropdownMenuItem>
  ));
}
