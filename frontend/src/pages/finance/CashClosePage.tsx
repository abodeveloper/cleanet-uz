import { MoneyGuideButton } from '@/components/finance/MoneyGuideButton';
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  CalendarCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Send,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  ConfirmDialog,
  InfoCallout,
} from "@/components/common";
import { MoneyTransferDialog } from "@/components/finance/MoneyTransferDialog";
import { HeroChip, MoneyHero, heroSecondaryButton } from "@/components/finance/MoneyHero";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { moneyPlaceLabel, sortMoneyPlaces, useMoneyPlaces, usePlaceStatement, type MoneyPlaceKind } from "@/modules/money";
import { PlaceMovementsList } from "@/components/finance/PlaceMovementsList";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { Button } from "@/components/ui/button";
import {
  useCashClose,
  useSaveCashClose,
  useReopenCashClose,
} from "@/modules/reports";
import { cn, formatMoney } from "@/lib/utils";
import { useTranslation, useFormatDate } from "@/i18n";
import { useAuthStore } from "@/stores/auth-store";

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftIso(iso: string, days: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toIsoDate(dt);
}

export function CashClosePage() {
  const { t } = useTranslation();
  const { formatDateTime, formatDate } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === "company_admin";

  const [date, setDate] = useState(() => toIsoDate(new Date()));
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [reopenConfirmOpen, setReopenConfirmOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  /**
   * Qaysi kassa. Bo'sh — o'z kassasi (server tanlaydi). Har kassa o'z
   * kunini yopadi: ikki kassirning puli bitta sanoqqa aralashmasin.
   */
  // «Bugungi kassa» kartasidan kelganda — o'sha kassa (`?placeId=`).
  const [searchParams] = useSearchParams();
  const [placeId, setPlaceId] = useState<string | undefined>(
    () => searchParams.get("placeId") ?? undefined,
  );
  /** Faqat foydalanuvchi tahrirlaganda — server qiymatini yashirmaslik uchun. */
  const [draft, setDraft] = useState<{
    key: string;
    counted: string;
    note: string;
  } | null>(null);
  /**
   * Rahbarga topshiriladigan summa. `null` — odam o'zgartirmagan: HAMMASI
   * (sanalgan pul) topshiriladi, razmen 0. Yopish va topshirish bitta
   * amal — ilgari kassir yopib, keyin boshqa sahifada alohida topshirardi.
   */
  const [handoverDraft, setHandoverDraft] = useState<{ key: string; value: string } | null>(null);

  const { data, isLoading, isFetching } = useCashClose(date, placeId);
  const dayMovements = usePlaceStatement(data?.place.id, { date });
  // Kassalar: «Pul topshirish» oynasi uchun, hamda kun yopishda QAYSI
  // rahbarga topshirilishini tanlash uchun (bir nechta rahbar bo'lsa).
  const { data: moneyPlaces } = useMoneyPlaces(sendOpen || data?.place.kind === "cash_drawer");
  const [handoverTo, setHandoverTo] = useState<string | null>(null);
  const placeName = (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const draftKey = `${date}|${data?.place.id ?? ""}`;
  const canClose = !!data?.canClose;
  const saveMutation = useSaveCashClose();
  const reopenMutation = useReopenCashClose();

  const isClosed = !!data?.record?.isClosed;
  const staffCashIn = Number(data?.staffCashIn ?? 0);

  const countedInput =
    draft?.key === draftKey
      ? draft.counted
      : data?.record
        ? String(Number(data.record.countedCash))
        : "";
  const noteInput =
    draft?.key === draftKey ? draft.note : (data?.record?.note ?? "");

  const setCountedInput = (value: string) =>
    setDraft({ key: draftKey, counted: value, note: noteInput });
  const setNoteInput = (value: string) =>
    setDraft({ key: draftKey, counted: countedInput, note: value });

  const expected = Number(data?.netCashExpected ?? 0);
  const counted = Number(
    String(countedInput).replace(/\s/g, "").replace(",", "."),
  );
  const hasCounted = countedInput.trim() !== "" && Number.isFinite(counted);
  const liveDiff = hasCounted ? counted - expected : null;
  // Topshirish faqat kassir/asosiy kassada (rahbar kassasining o'zini
  // yopayotganda pul allaqachon rahbarda).
  const canHandover = data?.place.kind === "cash_drawer";
  const ownerTargets = sortMoneyPlaces((moneyPlaces ?? []).filter((p) => p.kind === "owner_cash"));
  // Bitta rahbarda tanlov yo'q — server o'zi biladi. Bir nechta bo'lsa:
  // o'zimniki (rahbar yopayotganda), aks holda birinchisi.
  const handoverTarget =
    ownerTargets.length > 1
      ? (ownerTargets.find((p) => p.id === handoverTo) ??
        ownerTargets.find((p) => p.mine) ??
        ownerTargets[0])
      : null;
  const handoverInput =
    handoverDraft?.key === draftKey ? handoverDraft.value : hasCounted ? String(counted) : "";
  const handoverNum = Number(handoverInput) || 0;
  const handoverTooMuch = hasCounted && handoverNum > counted + 0.01;
  const displayDiff =
    isClosed && data?.record?.difference != null
      ? Number(data.record.difference)
      : liveDiff;

  const submit = (close: boolean) => {
    if (!hasCounted) return;
    saveMutation.mutate(
      {
        date,
        placeId: data?.place.id,
        countedCash: counted,
        note: noteInput.trim() || undefined,
        close,
        ...(close && canHandover && handoverNum > 0
          ? {
              handoverAmount: handoverNum,
              ...(handoverTarget ? { handoverToPlaceId: handoverTarget.id } : {}),
            }
          : {}),
      },
      {
        onSuccess: () => {
          setDraft(null);
          setHandoverDraft(null);
          if (close) setCloseConfirmOpen(false);
        },
      },
    );
  };

  const handleReopen = () => {
    reopenMutation.mutate({ date, placeId: data?.place.id }, {
      onSuccess: () => {
        setDraft(null);
        setReopenConfirmOpen(false);
      },
    });
  };

  const today = toIsoDate(new Date());
  const yesterday = shiftIso(today, -1);
  const busy = saveMutation.isPending || reopenMutation.isPending;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("finance.cashClose.title")}
        description={t("finance.cashClose.description")}
        icon={CalendarCheck}
        showHelp={false}
        action={<MoneyGuideButton />}
      />

      {/* Sana tanlovi — alohida qator: sarlavhada joy yetmay tavsif tor
          ustunga siqilib qolardi. */}
      <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 rounded-xl bg-card p-1 shadow-[var(--shadow-card)]">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setDate((d) => shiftIso(d, -1))}
                aria-label="Oldingi kun"
              >
                <ChevronLeft className="size-4" />
              </Button>
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-8 w-[124px] border-0 sm:w-[140px] bg-transparent shadow-none focus-visible:ring-0"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                onClick={() => setDate((d) => shiftIso(d, 1))}
                disabled={date >= today}
                aria-label="Keyingi kun"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
            <Button
              type="button"
              variant={date === today ? "default" : "outline"}
              onClick={() => setDate(today)}
            >
              {t("finance.cashClose.today")}
            </Button>
            <Button
              type="button"
              variant={date === yesterday ? "default" : "outline"}
              onClick={() => setDate(yesterday)}
            >
              {t("finance.cashClose.yesterday")}
            </Button>
      </div>

      {isLoading || !data ? (
        <LoadingState />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-80")}>
          {/* Bosh blok: qaysi kun, qaysi kassa, kassada qancha bo'lishi kerak
              va kun holati. Ilgari bular karta sarlavhasi va alohida banner
              bo'lib tarqoq turardi. */}
          <MoneyHero
            icon={CalendarCheck}
            label={`${formatDate(date)} · ${placeName(data.place)}`}
            amount={formatMoney(isClosed && data.record ? data.record.countedCash : data.netCashExpected)}
            amountTone={expected < -0.005 ? "warn" : "default"}
            subtitle={
              isClosed && data.record
                ? t("finance.cashClose.closedBanner", {
                    name: data.record.closedByName ?? "—",
                    time: data.record.closedAt ? formatDateTime(data.record.closedAt) : "—",
                  })
                : t("finance.cashClose.netCash")
            }
            meta={
              <>
                <HeroChip
                  label={isClosed ? t("cashboxes.today.closed") : t("finance.cashClose.statusOpen")}
                  value={isClosed ? <Lock className="size-3.5" /> : null}
                />
                {data.record?.handover ? (
                  <HeroChip
                    label={t(`finance.cashClose.handoverStatus.${data.record.handover.status}`, {
                      amount: formatMoney(data.record.handover.amount),
                    })}
                  />
                ) : null}
              </>
            }
            actions={
              <>
                {data.places.length > 1 ? (
                  <Select
                    value={data.place.id}
                    onValueChange={(v) => {
                      setPlaceId(v);
                      setDraft(null);
                    }}
                  >
                    <SelectTrigger
                      aria-label={t("finance.cashClose.placeLabel")}
                      className="w-full sm:w-[220px]"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {sortMoneyPlaces(data.places.map((p) => ({ ...p, mine: !!p.mine }))).map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {placeName(p)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
                {isClosed && isAdmin ? (
                  <Button
                    type="button"
                    variant="outline"
                    className={heroSecondaryButton}
                    disabled={busy}
                    onClick={() => setReopenConfirmOpen(true)}
                  >
                    <Unlock className="size-4" />
                    {t("finance.cashClose.reopen")}
                  </Button>
                ) : null}
                {canClose ? (
                  <Button
                    type="button"
                    variant="outline"
                    className={heroSecondaryButton}
                    disabled={busy}
                    onClick={() => setSendOpen(true)}
                  >
                    <Send className="size-4" />
                    {t("cashboxes.send")}
                  </Button>
                ) : null}
              </>
            }
          />

          {!canClose && !isClosed && (
            <InfoCallout tone="info">{t("finance.cashClose.viewOnly")}</InfoCallout>
          )}

          <Card className="overflow-hidden">
            <CardContent className="space-y-5 p-5 sm:p-6">
              <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
                {/* Kun hisobi — ustun bo'lib o'qiladigan hisob-kitob: plitkalar
                    to'rida «= natija» alohida qatorga tushib, formula uzilardi. */}
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold">
                    {t("finance.cashClose.statementTitle")}
                  </h3>
                  <dl className="divide-y divide-border/60 rounded-xl border border-border/60">
                    <StatementRow
                      label={t("finance.cashClose.openingBalance")}
                      value={formatMoney(data.openingBalance)}
                    />
                    {/* Xodimdan (haydovchidan) qabul qilingan pul alohida qator:
                        aks holda u «Naqd kirim» ichida yo'qolib, kassir uni
                        kun hisobidan topa olmasdi. */}
                    {staffCashIn > 0 ? (
                      <>
                        <StatementRow
                          sign="+"
                          label={t("finance.cashClose.cashInDirect")}
                          value={formatMoney(Number(data.cashIn) - staffCashIn)}
                        />
                        <StatementRow
                          sign="+"
                          label={t("finance.cashClose.cashInStaff")}
                          value={formatMoney(staffCashIn)}
                        />
                      </>
                    ) : (
                      <StatementRow
                        sign="+"
                        label={t("finance.cashClose.cashIn")}
                        value={formatMoney(data.cashIn)}
                      />
                    )}
                    {Number(data.transfersIn) > 0 && (
                      <StatementRow
                        sign="+"
                        label={t("finance.cashClose.transfersIn")}
                        value={formatMoney(data.transfersIn)}
                      />
                    )}
                    <StatementRow
                      sign="−"
                      label={t("finance.cashClose.expenses")}
                      value={formatMoney(data.expensesTotal)}
                    />
                    <StatementRow
                      sign="−"
                      label={t("finance.cashClose.salaryPaid")}
                      value={formatMoney(data.salaryPaid)}
                    />
                    {Number(data.transfersOut) > 0 && (
                      <StatementRow
                        sign="−"
                        label={t("finance.cashClose.transfersOut")}
                        value={formatMoney(data.transfersOut)}
                      />
                    )}
                    {Number(data.ownerIn) > 0 && (
                      <StatementRow
                        sign="+"
                        label={t("finance.cashClose.ownerIn")}
                        value={formatMoney(data.ownerIn)}
                      />
                    )}
                    {Number(data.ownerOut) > 0 && (
                      <StatementRow
                        sign="−"
                        label={t("finance.cashClose.ownerOut")}
                        value={formatMoney(data.ownerOut)}
                      />
                    )}
                    {Number(data.refunds) > 0 && (
                      <StatementRow
                        sign="−"
                        label={t("finance.cashClose.refunds")}
                        value={formatMoney(data.refunds)}
                      />
                    )}
                    <div className="flex items-baseline justify-between gap-3 rounded-b-xl bg-primary/10 px-4 py-3.5">
                      <dt className="text-sm font-semibold">
                        {t("finance.cashClose.netCash")}
                      </dt>
                      <dd
                        className={cn(
                          "text-xl font-bold tabular-nums tracking-tight",
                          expected < -0.005 && "text-destructive",
                        )}
                      >
                        {formatMoney(data.netCashExpected)}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-sm text-muted-foreground">
                    {t("finance.cashClose.formulaHint")}
                  </p>
                  {expected < -0.005 && (
                    <InfoCallout tone="warning" size="sm">
                      {t("finance.cashClose.negativeExpected")}{" "}
                      <Link to="/finance/cashboxes" className="font-medium underline underline-offset-2">
                        {t("finance.cashClose.toCashboxes")}
                      </Link>
                    </InfoCallout>
                  )}
                </div>

                {/* Sanash va yopish */}
                <div className="space-y-3 rounded-xl bg-sidebar-accent p-4 dark:bg-secondary">
                  <h3 className="text-sm font-semibold">
                    {t("finance.cashClose.countTitle")}
                  </h3>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("finance.cashClose.countedLabel")}
                    </label>
                    <MoneyInput
                      value={countedInput}
                      onChange={setCountedInput}
                      disabled={isClosed || busy || !canClose}
                      className="h-11 bg-card text-lg font-semibold tabular-nums"
                    />
                    {!hasCounted && (
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {t("finance.cashClose.countedHint")}
                      </p>
                    )}
                  </div>

                  {hasCounted && (
                    <div
                      className={cn(
                        "rounded-lg px-3 py-2.5",
                        displayDiff === 0
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : displayDiff! > 0
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300",
                      )}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-xs font-medium opacity-80">
                          {t("finance.cashClose.diffLabel")}
                        </span>
                        <span className="text-lg font-semibold tabular-nums">
                          {`${displayDiff! > 0 ? "+" : ""}${formatMoney(displayDiff!)}`}
                        </span>
                      </div>
                      <p className="text-xs opacity-80">
                        {displayDiff === 0
                          ? t("finance.cashClose.diffOk")
                          : displayDiff! > 0
                            ? t("finance.cashClose.diffSurplus")
                            : t("finance.cashClose.diffShortage")}
                      </p>
                    </div>
                  )}

                  {canHandover && hasCounted && !isClosed && canClose ? (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-sm font-medium">
                          {t("finance.cashClose.handoverLabel")}
                        </label>
                        <button
                          type="button"
                          className="text-xs font-medium text-primary hover:underline"
                          onClick={() => setHandoverDraft({ key: draftKey, value: String(counted) })}
                        >
                          {t("finance.cashClose.handoverAll")}
                        </button>
                      </div>
                      <MoneyInput
                        value={handoverInput}
                        onChange={(v) => setHandoverDraft({ key: draftKey, value: v })}
                        disabled={busy}
                        className="h-10 bg-card font-semibold tabular-nums"
                      />
                      <p className={cn("mt-1.5 text-xs", handoverTooMuch ? "text-destructive" : "text-muted-foreground")}>
                        {handoverTooMuch
                          ? t("finance.cashClose.handoverTooMuch")
                          : t("finance.cashClose.handoverRest", {
                              amount: formatMoney(Math.max(0, counted - handoverNum)),
                            })}
                      </p>
                      {handoverTarget ? (
                        <div className="mt-3">
                          <label className="mb-1.5 block text-sm font-medium">
                            {t("finance.cashClose.handoverTo")}
                          </label>
                          <Select value={handoverTarget.id} onValueChange={setHandoverTo}>
                            <SelectTrigger className="h-10 w-full bg-card">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {ownerTargets.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {placeName(p)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t("finance.cashClose.noteLabel")}
                    </label>
                    <Input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      disabled={isClosed || busy || !canClose}
                      placeholder={t("finance.cashClose.notePlaceholder")}
                      className="bg-card"
                    />
                  </div>

                  {!isClosed && canClose && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={!hasCounted || busy || handoverTooMuch}
                        onClick={() => setCloseConfirmOpen(true)}
                      >
                        <Lock className="size-3.5" />
                        {t("finance.cashClose.closeDay")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!hasCounted || busy}
                        onClick={() => submit(false)}
                      >
                        {t("finance.cashClose.saveDraft")}
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {isClosed && displayDiff != null && displayDiff !== 0 && (
                <InfoCallout tone="info">
                  {t("finance.cashClose.diffRecorded")}
                </InfoCallout>
              )}
            </CardContent>
          </Card>

          {data.pending.count > 0 && (
            <div className="flex flex-col gap-3 rounded-xl bg-amber-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950/40">
              <div className="flex items-start gap-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-medium text-amber-950 dark:text-amber-100">
                    {t("finance.cashClose.pendingWarn", {
                      count: data.pending.count,
                      amount: formatMoney(data.pending.total),
                    })}
                  </p>
                  <p className="mt-0.5 text-amber-900/70 dark:text-amber-200/70">
                    {t("finance.cashClose.pendingHint")}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link to="/cash-handover">{t("nav.cashHandover")}</Link>
              </Button>
            </div>
          )}

          {/* Tasdiqlanmagan naqd chiqim: pul kassadan chiqqan, hisobda yo'q.
              Kun yopilgach tasdiqlab bo'lmaydi — shuning uchun oldindan. */}
          {data.pendingExpenses.count > 0 && (
            <div className="flex flex-col gap-3 rounded-xl bg-amber-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between dark:bg-amber-950/40">
              <div className="flex items-start gap-3 text-sm">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400" />
                <div>
                  <p className="font-medium text-amber-950 dark:text-amber-100">
                    {t("finance.cashClose.pendingExpensesWarn", {
                      count: data.pendingExpenses.count,
                      amount: formatMoney(data.pendingExpenses.total),
                    })}
                  </p>
                  <p className="mt-0.5 text-amber-900/70 dark:text-amber-200/70">
                    {t("finance.cashClose.pendingExpensesHint")}
                  </p>
                </div>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link to="/finance/expenses?tab=queue">
                  {t("nav.expenses")}
                </Link>
              </Button>
            </div>
          )}

          {/* Kun harakatlari — kassa tarixi bilan BITTA ko'rinish. Ilgari
              beshta alohida tab edi va kunni yig'ib ko'rish uchun hammasini
              birma-bir ochish kerak edi. */}
          <Card className="overflow-hidden">
            <CardContent className="p-5 pb-4 sm:p-6 sm:pb-4">
              <h3 className="text-base font-semibold">{t("finance.cashClose.movementsTitle")}</h3>
            </CardContent>
            <PlaceMovementsList
              rows={dayMovements.data?.rows ?? []}
              empty={t("finance.cashClose.movementsEmpty")}
            />
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title={t("finance.cashClose.confirmCloseTitle")}
        description={`${t("finance.cashClose.confirmCloseDesc", {
          date: formatDate(date),
          counted: formatMoney(counted),
          diff:
            displayDiff == null
              ? "—"
              : `${displayDiff > 0 ? "+" : ""}${formatMoney(displayDiff)}`,
        })}${
          canHandover && handoverNum > 0
            ? ` ${t("finance.cashClose.confirmHandover", { amount: formatMoney(handoverNum) })}`
            : ""
        }`}
        confirmLabel={t("finance.cashClose.closeDay")}
        confirmVariant="default"
        isLoading={saveMutation.isPending}
        onConfirm={() => submit(true)}
      />

      <ConfirmDialog
        open={reopenConfirmOpen}
        onOpenChange={setReopenConfirmOpen}
        title={t("finance.cashClose.confirmReopenTitle")}
        description={t("finance.cashClose.confirmReopenDesc", {
          date: formatDate(date),
        })}
        confirmLabel={t("finance.cashClose.reopen")}
        confirmVariant="default"
        isLoading={reopenMutation.isPending}
        onConfirm={handleReopen}
      />

      <MoneyTransferDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        places={sortMoneyPlaces(moneyPlaces ?? [])}
        fromId={data?.place.id ?? null}
      />
    </div>
  );
}

/** Kun hisobining bitta qatori: ishora · nom · summa. */
function StatementRow({
  sign,
  label,
  value,
}: {
  sign?: "+" | "−";
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-2.5">
      <dt className="flex items-baseline gap-2 text-sm text-muted-foreground">
        <span
          className={cn(
            "w-3 text-center font-semibold",
            sign === "+" && "text-emerald-600 dark:text-emerald-400",
            sign === "−" && "text-red-600 dark:text-red-400",
          )}
        >
          {sign ?? ""}
        </span>
        {label}
      </dt>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
