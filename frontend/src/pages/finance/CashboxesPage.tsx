import { CompactEmpty } from "@/components/finance/CompactEmpty";
import { MoneyGuideButton } from "@/components/finance/MoneyGuideButton";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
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
} from "lucide-react";
import { LoadingState, PageHeader } from "@/components/common";
import { LedgerHealth } from "@/components/finance/LedgerHealth";
import { MoneyCardDialog } from "@/components/finance/MoneyCardDialog";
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
  moneyPlacePurposeKey,
  sortMoneyPlaces,
  useCancelMoneyTransfer,
  useConfirmMoneyTransfer,
  useAddBank,
  useMoneyPlaces,
  useMoneyTransfers,
  useRejectMoneyTransfer,
  type MoneyPlace,
  type MoneyPlaceKind,
  type MoneyPlaceRef,
  type MoneyTransfer,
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

  const sorted = sortMoneyPlaces(places ?? []);
  const incoming = pending.filter((tr) => tr.canConfirm);
  const canSendAny = sorted.some((p) => p.canSend && p.kind !== "click");
  // Balansi ko'rinmaydigan Click hisobi kassirga hech narsa aytmaydi.
  const visible = sorted.filter(
    (p) => !(p.kind === "click" && p.balance == null),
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
  const inTransit = visible.reduce((s, p) => s + Number(p.pendingOut ?? 0), 0);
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
        showHelp={false}
        action={<MoneyGuideButton />}
      />

      {isLoading ? (
        <LoadingState />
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
                  {inTransit > 0 ? (
                    <HeroChip
                      label={t("cashboxes.total.inTransit", {
                        amount: formatMoney(inTransit),
                      })}
                    />
                  ) : null}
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

          {isAdmin && mainDrawer ? (
            <TodayCashCard variant="strip" placeId={mainDrawer.id} />
          ) : null}

          <StaffCashStrip enabled={isAdmin || role === "cashier"} />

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

          {groups.map((g) => (
            <section key={g.key} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <SectionHeading>{t(`cashboxes.group.${g.key}`)}</SectionHeading>
                {isAdmin ? (
                  <div className="flex flex-wrap gap-1">
                    {/* Bank — kerak bo'lganda: hisob raqami bor korxonada qo'shiladi. */}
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
              {g.places.length === 0 ? (
                <p className="rounded-xl border border-dashed px-4 py-5 text-sm text-muted-foreground">
                  {t("cashboxes.bank.empty")}
                </p>
              ) : null}
              <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {g.places.map((p) => (
                  <PlaceTile
                    key={p.id}
                    place={p}
                    onSendTo={
                      !p.canSend && canSendAny && p.kind !== "click"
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
      <MoneyCardDialog
        open={!!newPlace}
        onOpenChange={(o) => !o && setNewPlace(null)}
        card={null}
        kind={newPlace ?? "card"}
      />
    </div>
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
  // Kassaning VAZIFASI — nega u bor va pul unga qayerdan keladi.
  const hint = t(moneyPlacePurposeKey(p));
  const holder =
    p.kind === "card" && p.userName
      ? t("cashboxes.card.heldBy", { name: p.userName })
      : null;

  const body = (
    <CardContent className="flex h-full flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">
            <span className="truncate">{name(p)}</span>
            {/* Rahbar kassasida «Meniki» faqat bir nechta rahbar bo'lganda
                (ism ham shunda keladi) — bitta rahbarda ortiqcha belgi. */}
            {p.mine && (p.kind !== "owner_cash" || p.userName) ? (
              <Badge variant="info">{t("cashboxes.mine")}</Badge>
            ) : null}
          </p>
          {holder ? (
            <p className="truncate text-sm text-muted-foreground">{holder}</p>
          ) : null}
          <p className="mt-1 text-sm leading-snug text-muted-foreground">
            {hint}
          </p>
        </div>
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl",
            PLACE_TONE[p.kind],
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </span>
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
      <div className="mt-auto space-y-0.5 text-sm text-muted-foreground">
        {negative ? (
          <p className="font-medium text-destructive">
            {t("cashboxes.negativeShort")}
          </p>
        ) : null}
        {pendingOut > 0 ? (
          <p>
            {t("cashboxes.pendingOut", { amount: formatMoney(pendingOut) })}
          </p>
        ) : null}
        {pendingIn > 0 ? (
          <p>{t("cashboxes.pendingIn", { amount: formatMoney(pendingIn) })}</p>
        ) : null}
      </div>
      {balance != null ? (
        <p className="flex items-center gap-1 text-sm font-medium text-primary">
          {t("cashboxes.openHistory")}
          <ChevronRight className="size-4" />
        </p>
      ) : onSendTo ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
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
      {balance != null ? (
        <Link
          to={`/finance/cashboxes/${p.id}`}
          className="block h-full rounded-xl transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

function Route({ from, to }: { from: MoneyPlaceRef; to: MoneyPlaceRef }) {
  const name = usePlaceName();
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span>{name(from)}</span>
      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
      <span>{name(to)}</span>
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
            .join(" · ")}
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
                  <Badge variant={STATUS_VARIANT[tr.status]}>
                    {t(`cashboxes.status.${tr.status}`)}
                  </Badge>
                </div>
                <p className="text-sm">
                  <Route from={tr.from} to={tr.to} />
                </p>
                <p className="text-xs text-muted-foreground">
                  {[tr.createdByName, formatDateTime(tr.createdAt), tr.note]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {tr.resolvedByName && tr.status !== "pending" ? (
                  <p className="text-xs text-muted-foreground">
                    {[
                      t(`cashboxes.resolvedBy.${tr.status}`, {
                        name: tr.resolvedByName,
                      }),
                      tr.resolveNote,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
                {tr.status === "pending" && tr.canCancel ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={cancel.isPending}
                    onClick={() => cancel.mutate(tr.id)}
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
                    </p>
                  ) : null}
                </TableCell>
                <TableCell>
                  <Badge variant={STATUS_VARIANT[tr.status]}>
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
                        onClick={() => cancel.mutate(tr.id)}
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
            disabled={reject.isPending}
            onClick={() =>
              transfer &&
              reject.mutate(
                { id: transfer.id, note: note.trim() || undefined },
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
