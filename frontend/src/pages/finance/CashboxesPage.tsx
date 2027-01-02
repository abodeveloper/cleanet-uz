import { joinSentences } from "@/modules/text/join-text";
import { CashAckExpenses } from "@/components/finance/CashAckExpenses";
import { CompactEmpty } from "@/components/finance/CompactEmpty";
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronRight,
  Inbox,
  Loader2,
  Lock,
  Plus,
  Send,
  UserRound,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { ConfirmDialog, LoadingState, PageHeader } from "@/components/common";
import { LedgerHealth } from "@/components/finance/LedgerHealth";
import { MoneyCardDialog } from "@/components/finance/MoneyCardDialog";
import { MoneyOpeningDialog } from "@/components/finance/MoneyOpeningDialog";
import { MoneyTransferDialog } from "@/components/finance/MoneyTransferDialog";
import {
  isCashPlace,
  PLACE_ICON,
  PLACE_TONE,
} from "@/components/finance/place-visual";
import { SectionHeading } from "@/pages/dashboard/_components";
import { StaffCashStrip } from "@/components/finance/StaffCashStrip";
import { TodayCashCard } from "@/components/finance/TodayCashCard";
import {
  HeroChip,
  MoneyHero,
  heroPrimaryButton,
  heroSecondaryButton,
} from "@/components/finance/MoneyHero";
import { useUrlAction } from "@/hooks/useUrlAction";
import { useAuthStore } from "@/stores/auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useFormatDate, useTranslation } from "@/i18n";
import { cn, formatMoney } from "@/lib/utils";
import {
  moneyPlaceLabel,
  sortMoneyPlaces,
  useCancelMoneyTransfer,
  useConfirmMoneyTransfer,
  useAddBank,
  useAnswerMoveHint,
  useMoneyPlaces,
  useMoneyTransfers,
  useRejectMoneyTransfer,
  type MoneyPlace,
  type MoneyPlaceKind,
  type MoneyPlaceRef,
  type MoneyTransfer,
  isMerchantPlace,
} from "@/modules/money";

/**
 * «Kassalar» (`/finance/cashboxes`) — pul JISMONAN kimda turgani.
 *
 * Tuzilish savollar tartibida (yuqoridan pastga):
 * 1. menga kelgan pul bormi? — qabul qilish kutayotgan topshirishlar;
 * 2. (rahbar) korxonada qancha pul bor va men qancha ola olaman?;
 * 3. pul qaysi kassada? — IXCHAM ro'yxat, har qator bosilsa o'sha kassa
 *    TARIXI ochiladi («bu pul qayerdan kelgan?»);
 * 4. topshirishlar tarixi.
 *
 * Ilgari har kassa katta karta edi va unga boshlang'ich qoldiq, tahrir,
 * Click tushumi tugmalari osilgan edi — asosiy raqam (qoldiq) ularning
 * orasida yo'qolardi. Sozlash amallari kassa sahifasiga ko'chdi.
 */
export function CashboxesPage() {
  const { t } = useTranslation();
  const { data: places, isLoading } = useMoneyPlaces();
  const { data: pending = [] } = useMoneyTransfers("pending");
  const { data: history = [] } = useMoneyTransfers("history");
  const [dialog, setDialog] = useState<{
    fromId: string | null;
    toId?: string;
  } | null>(null);
  const [rejecting, setRejecting] = useState<MoneyTransfer | null>(null);
  const [newPlace, setNewPlace] = useState<"card" | "cash_drawer" | null>(null);
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "company_admin";
  const addBank = useAddBank();
  const [openingId, setOpeningId] = useState<string | null>(null);

  const sorted = sortMoneyPlaces(places ?? []);
  // «Ishga tayyorlik» dan: boshlang'ich puli kiritilmagan birinchi kassaning
  // oynasi. Bu amal kassa sahifasidagi «⋯» ichida — rahbar uni topa olmasdi.
  useUrlAction("opening", isAdmin && !!places, () =>
    setOpeningId(
      sorted.find((p) => isCashPlace(p.kind) && p.openingConfirmed === false)
        ?.id ?? null,
    ),
  );
  const incoming = pending.filter((tr) => tr.canConfirm);
  const canSendAny = sorted.some(
    (p) => (p.canTransferFrom ?? p.canSend) && !isMerchantPlace(p.kind),
  );
  // Balansi ko'rinmaydigan Click hisobi kassirga hech narsa aytmaydi.
  const visible = sorted.filter(
    (p) => !(isMerchantPlace(p.kind) && p.balance == null),
  );
  const groups = (["cash", "nonCash"] as const)
    .map((key) => ({
      key,
      places: visible.filter((p) => isCashPlace(p.kind) === (key === "cash")),
    }))
    .filter((g) => g.places.length || (g.key === "nonCash" && isAdmin));
  const sum = (list: MoneyPlace[]) =>
    list.reduce((s, p) => s + Number(p.balance ?? 0), 0);
  // Jami faqat HAMMA balans ko'ringanda — yarim yig'indi yolg'on raqam bo'lardi.
  const showTotal =
    visible.length > 1 && visible.every((p) => p.balance != null);
  const moveHintPlace = sorted.find((p) => p.moveHint);
  // Rahbarga «bugungi kassa» — sexdagi asosiy kassa (rahbarning o'z kassasi emas).
  const mainDrawer = sorted.find(
    (p) => p.kind === "cash_drawer" && !p.userId && !p.name,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("cashboxes.title")}
        description={t("cashboxes.description")}
        icon={ArrowLeftRight}
        help={(compact) => <StaffGuideButton now={{ cashier: null, owner: 'receive' }} money compact={compact} />}
      />

      {isLoading ? (
        <LoadingState kind="data" />
      ) : (
        <>
          {/* Bosh blok — sahifaning eng muhim raqami. Rahbarga: korxonadagi
              jami pul; kassirga: bugungi kassa va «Kunni yopish». */}
          {isAdmin && showTotal ? (
            <MoneyHero
              icon={Wallet}
              label={t("cashboxes.total.title")}
              amount={formatMoney(sum(visible))}
              meta={
                <>
                  {(["cash", "nonCash"] as const)
                    // Bank va karta yo'q korxonada «0 so'm» chipi ma'nosiz.
                    .filter(
                      (key) =>
                        key === "cash" ||
                        visible.some((p) => !isCashPlace(p.kind)),
                    )
                    .map((key) => (
                      <HeroChip
                        key={key}
                        label={t(`cashboxes.total.${key}`)}
                        value={formatMoney(
                          sum(
                            visible.filter(
                              (p) => isCashPlace(p.kind) === (key === "cash"),
                            ),
                          ),
                        )}
                      />
                    ))}
                  {/* Kassalar orasidagi kutilayotgan o'tkazma bu yerda YO'Q:
                      u jami pulni o'zgartirmaydi (pul korxonada qoladi) va
                      «Topshirilgan, qabul kutilmoqda» belgisi faqat
                      chalg'itardi. U kassa kartasida va «Topshirishlar»da. */}
                </>
              }
              actions={
                <>
                  <Button
                    asChild
                    variant="outline"
                    className={heroSecondaryButton}
                  >
                    <Link to="/finance/owner">{t("nav.ownerAccount")}</Link>
                  </Button>
                  {canSendAny ? (
                    <Button
                      type="button"
                      className={heroPrimaryButton}
                      onClick={() => setDialog({ fromId: null })}
                    >
                      <Send className="size-4" />
                      {t("cashboxes.send")}
                    </Button>
                  ) : null}
                </>
              }
            />
          ) : (
            <TodayCashCard
              variant="hero"
              extraAction={
                canSendAny ? (
                  <Button
                    type="button"
                    variant="outline"
                    className={heroSecondaryButton}
                    onClick={() => setDialog({ fromId: null })}
                  >
                    <Send className="size-4" />
                    {t("cashboxes.send")}
                  </Button>
                ) : null
              }
            />
          )}

          {/* Qabul kutayotgan pul — birinchi: bu sahifadagi yagona
              kechiktirib bo'lmaydigan ish. */}
          {incoming.length ? (
            <Card className="border-amber-300/70 dark:border-amber-500/40">
              <CardContent className="space-y-3 p-4 sm:p-5">
                <div className="flex items-center gap-2">
                  <Inbox className="size-4 text-amber-600 dark:text-amber-400" />
                  <h2 className="text-sm font-semibold">
                    {t("cashboxes.incoming.title", { count: incoming.length })}
                  </h2>
                </div>
                <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
                  {incoming.map((tr) => (
                    <IncomingRow
                      key={tr.id}
                      transfer={tr}
                      onReject={() => setRejecting(tr)}
                    />
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          {/* Rahbar shu kassadan yozgan chiqim — kassir «Pul berildi» deydi. */}
          <CashAckExpenses enabled={role === "cashier"} />

          {isAdmin && mainDrawer ? (
            <TodayCashCard variant="strip" placeId={mainDrawer.id} />
          ) : null}

          <StaffCashStrip enabled={isAdmin || role === "cashier"} />

          {moveHintPlace?.moveHint ? (
            <MoveHintCard
              placeId={moveHintPlace.id}
              amount={Number(moveHintPlace.moveHint.amount)}
            />
          ) : null}

          {groups.map((g) => (
            <section key={g.key} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <SectionHeading>{t(`cashboxes.group.${g.key}`)}</SectionHeading>
                {/* Guruh bo'sh bo'lsa qo'shish tugmalari sarlavhada EMAS —
                    pastdagi kartalarning o'zi qo'shish taklifi. */}
                {isAdmin && g.places.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {g.key === "nonCash" &&
                    !g.places.some((p) => p.kind === "bank") ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={addBank.isPending}
                        onClick={() => addBank.mutate()}
                      >
                        <Plus className="size-3.5" />
                        {t("cashboxes.bank.add")}
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setNewPlace(g.key === "cash" ? "cash_drawer" : "card")
                      }
                    >
                      <Plus className="size-3.5" />
                      {g.key === "cash"
                        ? t("cashboxes.drawer.add")
                        : t("cashboxes.card.add")}
                    </Button>
                  </div>
                ) : null}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {/* Bank va karta — KERAK BO'LGANDA: bo'sh guruhda uzun matn
                    o'rniga ikkita aniq taklif. */}
                {isAdmin && g.places.length === 0 ? (
                  <>
                    <AddTile
                      icon={PLACE_ICON.bank}
                      title={t("cashboxes.bank.add")}
                      hint={t("cashboxes.bank.addHint")}
                      disabled={addBank.isPending}
                      onClick={() => addBank.mutate()}
                    />
                    <AddTile
                      icon={PLACE_ICON.card}
                      title={t("cashboxes.card.add")}
                      hint={t("cashboxes.card.addHint")}
                      onClick={() => setNewPlace("card")}
                    />
                  </>
                ) : null}
                {g.places.map((p) => (
                  <PlaceTile
                    key={p.id}
                    place={p}
                    onSendTo={
                      !(p.canTransferFrom ?? p.canSend) &&
                      canSendAny &&
                      !isMerchantPlace(p.kind)
                        ? () => setDialog({ fromId: null, toId: p.id })
                        : undefined
                    }
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {/* Topshirishlar — BITTA ro'yxat: qabul kutayotganlari tepada (ular
          bekor qilinishi mumkin), keyin tarix. Ilgari uch tab edi va odatiy
          tab ko'pincha bo'sh «yo'q» qutisini ko'rsatardi. */}
      <section className="space-y-3">
        <SectionHeading>{t("cashboxes.transfersTitle")}</SectionHeading>
        <TransfersTable
          rows={[...pending.filter((tr) => !tr.canConfirm), ...history]}
        />
      </section>

      {isAdmin ? <LedgerHealth /> : null}

      <MoneyTransferDialog
        open={!!dialog}
        onOpenChange={(o) => !o && setDialog(null)}
        places={sorted}
        fromId={dialog?.fromId ?? null}
        toId={dialog?.toId ?? null}
      />
      <RejectDialog transfer={rejecting} onClose={() => setRejecting(null)} />
      <MoneyOpeningDialog
        place={sorted.find((p) => p.id === openingId) ?? null}
        onClose={() => setOpeningId(null)}
      />
      <MoneyCardDialog
        open={!!newPlace}
        onOpenChange={(o) => !o && setNewPlace(null)}
        card={null}
        kind={newPlace ?? "card"}
      />
    </div>
  );
}

/**
 * Bir martalik savol (rahbarga): ilgari o'zi qabul qilgan naqd «Rahbar
 * kassasi»da yozilgan, lekin jismonan qutida bo'lishi mumkin. Taxmin
 * qilinmaydi — so'raladi. Javobdan keyin blok qayta chiqmaydi. Ichida
 * amal tugmalari bor, shuning uchun `InfoCallout` emas.
 */
function MoveHintCard({ placeId, amount }: { placeId: string; amount: number }) {
  const { t } = useTranslation();
  const answer = useAnswerMoveHint();
  return (
    <Card>
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Wallet className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold">
              {t("cashboxes.moveHint.title", { amount: formatMoney(amount) })}
            </p>
            <p className="text-sm text-muted-foreground">
              {t("cashboxes.moveHint.hint")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ id: placeId, inDrawer: false })}
          >
            {t("cashboxes.moveHint.keep")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={answer.isPending}
            onClick={() => answer.mutate({ id: placeId, inDrawer: true })}
          >
            {answer.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
            {t("cashboxes.moveHint.move")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function usePlaceName() {
  const { t } = useTranslation();
  return (p: {
    kind: MoneyPlaceKind;
    userName: string | null;
    name?: string | null;
  }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
}

/**
 * Bitta kassa — karta (bosh sahifadagi ko'rsatkich kartalari uslubida):
 * nomi, nima ekani, QOLDIQ va kutilayotgan pul. Balansi ko'rinadigan kassa
 * bosilsa — uning tarixi («bu pul qayerdan?»). Balansi yopiq kassada tarix
 * ham yopiq; yagona amal — «Shu yerga topshirish».
 */
function PlaceTile({
  place: p,
  onSendTo,
}: {
  place: MoneyPlace;
  onSendTo?: () => void;
}) {
  const { t } = useTranslation();
  const name = usePlaceName();
  const Icon =
    p.kind === "cash_drawer" && p.userId && !p.mine
      ? UserRound
      : PLACE_ICON[p.kind];
  const balance = p.balance != null ? Number(p.balance) : null;
  const negative = balance != null && balance < -0.005 && isCashPlace(p.kind);
  const pendingOut = Number(p.pendingOut ?? 0);
  const pendingIn = Number(p.pendingIn ?? 0);
  // Sarlavha va qisqa izoh. Rahbar kassasida ism SARLAVHAGA emas, izohga
  // tushadi: «Rahbar kassasi — Abbos Ibra…» bo'lib qirqilib qolardi.
  const named = p.kind === "owner_cash" && !!p.userName;
  const title = named ? t("cashboxes.place.owner") : name(p);
  const subtitle = named
    ? p.userName
    : p.kind === "card" && p.userName
      ? t("cashboxes.card.heldBy", { name: p.userName })
      : t(`cashboxes.short.${shortKey(p)}`);
  const clickable = balance != null;

  const body = (
    <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            PLACE_TONE[p.kind],
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className="truncate text-sm font-semibold">{title}</span>
            {/* «Sizniki» rahbar kassasida faqat bir nechta rahbar bo'lganda
                (ism ham shunda keladi) — bitta rahbarda ortiqcha belgi. */}
            {p.mine && (p.kind !== "owner_cash" || p.userName) ? (
              <Badge variant="info" className="shrink-0">
                {t("cashboxes.mine")}
              </Badge>
            ) : null}
          </p>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {clickable ? (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
        ) : null}
      </div>

      {balance != null ? (
        <p
          className={cn(
            "text-2xl font-bold tabular-nums tracking-tight",
            negative && "text-destructive",
          )}
        >
          {formatMoney(balance)}
        </p>
      ) : (
        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Lock className="size-3.5" />
          {t("cashboxes.hiddenBalance")}
        </p>
      )}

      {/* Yo'ldagi pul — rangli belgi: oddiy kulrang matnda u qoldiq ostida
          yo'qolib qolardi, holbuki bu «pul hali yetib bormagan» degan gap. */}
      {negative || pendingOut > 0 || pendingIn > 0 ? (
        <div className="mt-auto flex flex-wrap gap-1.5">
          {negative ? (
            <span className="rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-800 dark:bg-red-400/15 dark:text-red-300">
              {t("cashboxes.negativeShort")}
            </span>
          ) : null}
          {pendingOut > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900 dark:bg-amber-400/15 dark:text-amber-300">
              <ArrowUpRight className="size-3.5" />
              {t("cashboxes.pendingOutShort", { amount: formatMoney(pendingOut) })}
            </span>
          ) : null}
          {pendingIn > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-1 text-xs font-medium text-sky-900 dark:bg-sky-400/15 dark:text-sky-300">
              <ArrowDownLeft className="size-3.5" />
              {t("cashboxes.pendingInShort", { amount: formatMoney(pendingIn) })}
            </span>
          ) : null}
        </div>
      ) : null}

      {!clickable && onSendTo ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-auto self-start"
          onClick={onSendTo}
        >
          <Send className="size-3.5" />
          {t("cashboxes.sendTo")}
        </Button>
      ) : null}
    </CardContent>
  );

  return (
    <li>
      {clickable ? (
        <Link
          to={`/finance/cashboxes/${p.id}`}
          className="group block h-full rounded-xl transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`${name(p)} — ${t("cashboxes.openHistory")}`}
        >
          <Card className="h-full">{body}</Card>
        </Link>
      ) : (
        <Card className="h-full">{body}</Card>
      )}
    </li>
  );
}

/** Qisqa izoh kaliti: kartada bir qator, uzun tushuntirish — kassa sahifasida. */
function shortKey(p: MoneyPlace): string {
  if (p.kind === "cash_drawer") return p.name || p.userId ? "drawer" : "main";
  return p.kind === "owner_cash" ? "owner" : p.kind;
}

/** Bo'sh guruhdagi «qo'shish» kartasi — nima qo'shiladi va qachon kerak. */
function AddTile({
  icon: Icon,
  title,
  hint,
  onClick,
  disabled,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="flex h-full w-full items-center gap-3 rounded-xl border border-dashed border-border bg-card p-4 text-left transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:p-5"
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-sm font-semibold">
            <Plus className="size-3.5" />
            {title}
          </span>
          <span className="block text-sm text-muted-foreground">{hint}</span>
        </span>
      </button>
    </li>
  );
}

function Route({ from, to }: { from: MoneyPlaceRef; to: MoneyPlaceRef }) {
  const name = usePlaceName();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className="whitespace-nowrap">{name(from)}</span>
      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="whitespace-nowrap">{name(to)}</span>
    </span>
  );
}

function IncomingRow({
  transfer: tr,
  onReject,
}: {
  transfer: MoneyTransfer;
  onReject: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const confirm = useConfirmMoneyTransfer();
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        <p className="text-base font-semibold tabular-nums">
          {formatMoney(Number(tr.amount))}
        </p>
        <p className="text-sm">
          <Route from={tr.from} to={tr.to} />
        </p>
        <p className="text-xs text-muted-foreground">
          {[tr.createdByName, formatDateTime(tr.createdAt), tr.note]
            .filter(Boolean)
            .join(", ")}
        </p>
      </div>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onReject}
          disabled={confirm.isPending}
        >
          <X className="size-3.5" />
          {t("cashboxes.reject")}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => confirm.mutate(tr.id)}
          disabled={confirm.isPending}
        >
          {confirm.isPending ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Check className="size-3.5" />
          )}
          {t("cashboxes.confirm")}
        </Button>
      </div>
    </li>
  );
}

const STATUS_VARIANT = {
  pending: "warning",
  confirmed: "success",
  rejected: "danger",
  cancelled: "muted",
} as const;

function TransfersTable({ rows }: { rows: MoneyTransfer[] }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const cancel = useCancelMoneyTransfer();
  // Bekor qilish bir bosishda bo'lmasin: oluvchi ham xabar oladi va pul
  // topshiruvchida qoladi — bu ataylab qilinadigan amal.
  const [cancelling, setCancelling] = useState<MoneyTransfer | null>(null);
  const hasActions = rows.some((tr) => tr.status === "pending" && tr.canCancel);
  if (!rows.length) {
    return (
      <Card>
        <CompactEmpty icon={ArrowLeftRight} text={t("cashboxes.emptyHistory")} />
      </Card>
    );
  }
  return (
    <>
      {/* Telefonda besh ustunli jadval sig'maydi — o'rniga ro'yxat. */}
      <ul className="space-y-2 sm:hidden">
        {rows.map((tr) => (
          <li key={tr.id}>
            <Card>
              <CardContent className="space-y-1.5 p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-base font-semibold tabular-nums">
                    {formatMoney(Number(tr.amount))}
                  </p>
                  <Badge variant={STATUS_VARIANT[tr.status]} className="whitespace-nowrap">
                    {t(`cashboxes.status.${tr.status}`)}
                  </Badge>
                </div>
                <p className="text-sm">
                  <Route from={tr.from} to={tr.to} />
                </p>
                <p className="text-xs text-muted-foreground">
                  {[tr.createdByName, formatDateTime(tr.createdAt), tr.note]
                    .filter(Boolean)
                    .join(", ")}
                </p>
                {tr.resolvedByName && tr.status !== "pending" ? (
                  <p className="text-xs text-muted-foreground">
                    {joinSentences([
                      t(`cashboxes.resolvedBy.${tr.status}`, {
                        name: tr.resolvedByName,
                      }),
                      tr.resolvedAt ? formatDateTime(tr.resolvedAt) : null,
                      tr.resolveNote,
                    ])}
                  </p>
                ) : null}
                {tr.status === "pending" && tr.canCancel ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={cancel.isPending}
                    onClick={() => setCancelling(tr)}
                  >
                    {t("cashboxes.cancel")}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
      <Card className="hidden sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("cashboxes.col.date")}</TableHead>
              <TableHead>{t("cashboxes.col.route")}</TableHead>
              <TableHead className="text-right">
                {t("cashboxes.col.amount")}
              </TableHead>
              <TableHead>{t("cashboxes.col.by")}</TableHead>
              <TableHead>{t("cashboxes.col.status")}</TableHead>
              {hasActions ? <TableHead /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((tr) => (
              <TableRow key={tr.id}>
                <TableCell className="whitespace-nowrap text-sm">
                  {formatDateTime(tr.createdAt)}
                </TableCell>
                <TableCell className="text-sm">
                  <Route from={tr.from} to={tr.to} />
                  {tr.note ? (
                    <p className="text-xs text-muted-foreground">{tr.note}</p>
                  ) : null}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                  {formatMoney(Number(tr.amount))}
                </TableCell>
                <TableCell className="text-sm">
                  <p>{tr.createdByName ?? "—"}</p>
                  {tr.resolvedByName && tr.status !== "pending" ? (
                    <p className="text-xs text-muted-foreground">
                      {t(`cashboxes.resolvedBy.${tr.status}`, {
                        name: tr.resolvedByName,
                      })}
                      {tr.resolvedAt ? `, ${formatDateTime(tr.resolvedAt)}` : ""}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[tr.status]} className="whitespace-nowrap">
                    {t(`cashboxes.status.${tr.status}`)}
                  </Badge>
                  {tr.resolveNote ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tr.resolveNote}
                    </p>
                  ) : null}
                </TableCell>
                {hasActions ? (
                  <TableCell className="text-right">
                    {tr.canCancel ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={cancel.isPending}
                        onClick={() => setCancelling(tr)}
                      >
                        {t("cashboxes.cancel")}
                      </Button>
                    ) : null}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={t("cashboxes.cancelConfirm.title")}
        description={
          cancelling
            ? t("cashboxes.cancelConfirm.description", {
                amount: formatMoney(Number(cancelling.amount)),
              })
            : ""
        }
        // Ikkala tugma «Bekor qilish» bo'lsa qaysi biri o'tkazmani bekor
        // qilishi noaniq edi — amal tugmasi nima qilishini aytadi.
        confirmLabel={t("cashboxes.cancelConfirm.confirm")}
        dismissLabel={t("common.actions.close")}
        isLoading={cancel.isPending}
        onConfirm={() =>
          cancelling &&
          cancel.mutate(cancelling.id, { onSuccess: () => setCancelling(null) })
        }
      />
    </>
  );
}

function RejectDialog({
  transfer,
  onClose,
}: {
  transfer: MoneyTransfer | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const reject = useRejectMoneyTransfer();
  const [note, setNote] = useState("");
  return (
    <Dialog
      open={!!transfer}
      onOpenChange={(o) => {
        if (!o) {
          setNote("");
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("cashboxes.rejectTitle")}</DialogTitle>
          <DialogDescription>
            {transfer
              ? t("cashboxes.rejectDesc", {
                  amount: formatMoney(Number(transfer.amount)),
                })
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={t("cashboxes.rejectPlaceholder")}
            autoFocus
          />
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={reject.isPending}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            // Rad etish — pul bo'yicha nizo: sababsiz topshirgan odam nima
            // bo'lganini bilmaydi (server ham talab qiladi).
            disabled={reject.isPending || note.trim().length < 2}
            onClick={() =>
              transfer &&
              reject.mutate(
                { id: transfer.id, note: note.trim() },
                {
                  onSuccess: () => {
                    setNote("");
                    onClose();
                  },
                },
              )
            }
          >
            {reject.isPending && <Loader2 className="size-4 animate-spin" />}
            {t("cashboxes.reject")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
