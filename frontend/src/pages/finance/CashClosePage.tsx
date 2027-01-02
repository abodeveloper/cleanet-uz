import { joinSentences, savedNote } from "@/modules/text/join-text";
import { MoneyGuideButton } from '@/components/finance/MoneyGuideButton';
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  CalendarCheck,
  History,
  ChevronLeft,
  ChevronRight,
  Lock,
  Unlock,
  Send,
  LockKeyhole,
} from "lucide-react";
import {
  PageHeader,
  LoadingState,
  ConfirmDialog,
  InfoCallout,
} from "@/components/common";
import { MoneyTransferDialog } from "@/components/finance/MoneyTransferDialog";
import { ShiftHandoverCard } from "@/components/finance/ShiftHandoverCard";
import { RecordAdjustmentDialog } from "@/components/finance/RecordAdjustmentDialog";
import { CashAckExpenses } from "@/components/finance/CashAckExpenses";
import { CloseCorrectionDialog } from "@/components/finance/CloseCorrectionDialog";
import { useLabels } from "@/i18n/useLabels";
import { useQueryClient } from "@tanstack/react-query";
import { HeroChip, MoneyHero, heroSecondaryButton } from "@/components/finance/MoneyHero";
import { DateField } from "@/components/ui/date-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { moneyPlaceLabel, sortMoneyPlaces, transferLines, useMoneyIncomingCount, useMoneyPlaces, usePlaceStatement, type MoneyPlaceKind } from "@/modules/money";
import { StaffCashStrip } from "@/components/finance/StaffCashStrip";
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
import { toDateLocalValue } from "@/lib/format-date";
import { useAuthStore } from "@/stores/auth-store";

function toIsoDate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Bugungi BIZNES kuni (Toshkent) — brauzer vaqt mintaqasi emas: server kunni
 * shu bo'yicha yopadi, mobil ham shunday hisoblaydi. Boshqa mintaqadagi
 * kompyuterda «bugun» kechagi yoki ertangi kun bo'lib qolardi.
 */
function businessToday() {
  return toDateLocalValue(new Date().toISOString());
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

  const [searchParams] = useSearchParams();
  // Xabardagi havola kunni ham olib keladi (`?date=`): kamomad haqidagi
  // bildirishnoma aynan o'sha kunni ochsin.
  const [date, setDate] = useState(() => {
    const fromUrl = searchParams.get("date");
    return fromUrl && /^\d{4}-\d{2}-\d{2}$/.test(fromUrl) ? fromUrl : businessToday();
  });
  const [penaltyOpen, setPenaltyOpen] = useState(false);
  // «Yopilgan kunni tuzatish» oynasi (faqat yopilgan kunda).
  const [correctionOpen, setCorrectionOpen] = useState(false);
  // Eski havola (`?view=history`) — tarix endi «Hisobotlar → Kassa yopishlari».
  const navigate = useNavigate();
  useEffect(() => {
    if (searchParams.get("view") === "history") navigate("/finance/closed-days", { replace: true });
  }, [searchParams, navigate]);
  const queryClient = useQueryClient();
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false);
  const [reopenConfirmOpen, setReopenConfirmOpen] = useState(false);
  /**
   * Qaysi kassa. Bo'sh — o'z kassasi (server tanlaydi). Har kassa o'z
   * kunini yopadi: ikki kassirning puli bitta sanoqqa aralashmasin.
   */
  // «Bugungi kassa» kartasidan kelganda — o'sha kassa (`?placeId=`).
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
  // Yopilgan kundan keyin ixtiyoriy «Pulni topshirish» oynasi — yopishdan ALOHIDA.
  const [sendOpen, setSendOpen] = useState(false);

  const { data, isLoading, isFetching } = useCashClose(date, placeId);
  const dayMovements = usePlaceStatement(data?.place.id, { date });
  // Kassalar: «Pul topshirish» oynasi uchun, hamda kun yopishda QAYSI
  // rahbarga topshirilishini tanlash uchun (bir nechta rahbar bo'lsa).
  const { data: moneyPlaces } = useMoneyPlaces(sendOpen);
  const incomingCount = useMoneyIncomingCount(role === "cashier" || isAdmin).data ?? 0;

  const placeName = (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
  const draftKey = `${date}|${data?.place.id ?? ""}`;
  const canClose = !!data?.canClose;
  const saveMutation = useSaveCashClose();
  const reopenMutation = useReopenCashClose();

  const isClosed = !!data?.record?.isClosed;
  // Ochiq kunni yopa oladigan odamga sanash formasi birinchi turadi.
  const countFirst = !isClosed && canClose && !data?.laterClosedDate;
  const staffCashIn = Number(data?.staffCashIn ?? 0);

  const countedInput =
    draft?.key === draftKey
      ? draft.counted
      : data?.record?.countedCash != null
        ? String(Number(data.record.countedCash))
        : "";
  const noteInput =
    draft?.key === draftKey ? draft.note : (data?.record?.note ?? "");

  const setCountedInput = (value: string) =>
    setDraft({ key: draftKey, counted: value, note: noteInput });
  const setNoteInput = (value: string) =>
    setDraft({ key: draftKey, counted: countedInput, note: value });

  const liveExpected = Number(data?.netCashExpected ?? 0);
  // Yopilgan kunda «bo'lishi kerak» — YOPISH PAYTIDAGI raqam (natija shu
  // bilan solishtirilgan). Ilgari chapda jonli hisob, o'ngda saqlangan raqam
  // turar va yopilgandan keyin bitta to'lov tushsa ekranda ikki xil summa
  // chiqardi. Keyingi harakat alohida izoh bilan ko'rsatiladi.
  const snapshotExpected =
    data?.record?.isClosed && data.record.expectedCash != null
      ? Number(data.record.expectedCash)
      : null;
  const expected = snapshotExpected ?? liveExpected;
  const afterCloseMoves =
    snapshotExpected != null ? liveExpected - snapshotExpected : 0;
  const counted = Number(
    String(countedInput).replace(/\s/g, "").replace(",", "."),
  );
  const hasCounted = countedInput.trim() !== "" && Number.isFinite(counted);
  const liveDiff = hasCounted ? counted - expected : null;
  // Farq bilan yopishda sabab MAJBURIY (server ham rad etadi): aks holda
  // keyin «nega kam chiqdi?» degan savolga javob qolmaydi.
  const noteRequired = liveDiff != null && Math.abs(liveDiff) >= 0.01;
  const noteMissing = noteRequired && noteInput.trim().length < 2;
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
      },
      {
        onSuccess: () => {
          setDraft(null);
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

  // Kamomad (faqat yopilgan kunda) va shundan xodimdan undirilgani.
  const corrections = isClosed ? data?.record?.corrections : undefined;
  // Hozirgi haqiqat — IZOHLANMAGAN farq: «Yopilgan kunni tuzatish» kamomadni
  // izohlagan bo'lsa, undan xodimga jarima taklif qilinmaydi, tepada ham
  // izohlangan kamomad «kamomad» bo'lib turmaydi. «Yopish natijasi»dagi
  // «Farq» qatori esa sanoqdagi asl farqni ko'rsataveradi (tarix).
  const openDiff =
    isClosed && data?.record?.difference != null
      ? corrections
        ? Number(corrections.remaining)
        : Number(data.record.difference)
      : null;
  const shortage = openDiff != null && openDiff < -0.005 ? -openDiff : 0;
  const penalized = Number(data?.record?.penaltyTotal ?? 0);
  // Jarima yozilgan, kamomad esa yo'qolgan (kun qayta ochilib, hisobga mos
  // yopilgan): jarima o'zi bekor bo'lmaydi — rahbar bilmasa xodimdan nohaq
  // ushlanardi. Tuzatishlar ro'yxati bo'lsa o'sha yerning o'zida aytiladi.
  const penaltyLeft =
    isAdmin && penalized - shortage > 0.005 && !corrections?.items.length;
  // Lavozim nomi: yuvuvchi/qadoqlovchi — «Tsex xodimi».
  const { expenseCategories, positions: roles } = useLabels();
  const categoryName = (v: string) => expenseCategories.find((c) => c.value === v)?.label ?? v;
  // Jarima faqat KASSIR yopgan kunda yoziladi («Kassa yetishmovchiligi»
  // turi kassirga tegishli); rahbar o'zi yopgan bo'lsa undiradigan odam yo'q.
  const canPenalize =
    !!data?.record?.id &&
    !!data.record.closedById &&
    data.record.closedByRole === "cashier" &&
    shortage - penalized > 0.005;
  // Bitta qutida o'sha kuni BIR NECHTA kassir ishlagan bo'lsa (smena
  // topshirmasdan, yonma-yon), kamomad kunni yopgan odamniki deb bo'lmaydi —
  // pul kimning vaqtida yo'qolgani noma'lum. Rahbar kimga va qancha yozishni
  // o'zi tanlaydi; bo'lib yozsa ham bo'ladi (har jarima shu yopishga
  // bog'lanadi, qolgan summa kamayib boradi). Ilgari oyna faqat yopgan
  // kassirga qotirilgan edi.
  const penaltyStaff = (() => {
    const list = (data?.byPerson ?? [])
      .filter((p) => p.userId && p.role === "cashier")
      .map((p) => ({ id: p.userId as string, fullName: p.name ?? "—", role: "cashier" }));
    const closer = data?.record;
    if (closer?.closedById && closer.closedByRole === "cashier" && !list.some((p) => p.id === closer.closedById)) {
      list.unshift({ id: closer.closedById, fullName: closer.closedByName ?? "—", role: "cashier" });
    }
    return list;
  })();
  const sharedDay = penaltyStaff.length > 1;

  // Tanlov ro'yxati — sexdagi kassalar. Tarixdan eski yozuv ochilgan bo'lsa
  // (ro'yxatda yo'q kassa), u ham ko'rinib tursin.
  const placeOptions = data
    ? sortMoneyPlaces(
        [
          ...data.places,
          ...(data.places.some((p) => p.id === data.place.id)
            ? []
            : [{ ...data.place, mine: false, canClose: false }]),
        ].map((p) => ({ ...p, mine: !!p.mine })),
      )
    : [];

  const today = businessToday();
  const yesterday = shiftIso(today, -1);
  const busy = saveMutation.isPending || reopenMutation.isPending;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("finance.cashClose.title")}
        description={t("finance.cashClose.description")}
        icon={LockKeyhole}
        help={(compact) => <MoneyGuideButton compact={compact} />}
      />

      {/* BITTA boshqaruv qatori: ko'rinish (Kun / Tarix), sana va kassa.
          Ilgari ular uch qatorda turardi (katta tablar, sana, kassa tanlovi
          esa raqam yonida) va sahifa boshqaruvdan iborat bo'lib ko'rinardi. */}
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
              <DateField
                value={date}
                required
                max={today}
                onChange={(next) => setDate(next)}
                className="h-8 w-auto border-0 bg-transparent px-2 text-sm dark:bg-transparent"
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
            {/* O'tgan kunlar — qo'shni sahifa (menyuda ham shu tartibda). */}
            <Button asChild variant="ghost" className="sm:ml-auto">
              <Link to="/finance/closed-days">
                <History className="size-4" />
                {t("nav.closedDays")}
              </Link>
            </Button>
            {/* Kassa tanlovi — faqat bir nechta sexdagi kassa bo'lsa. */}
            {placeOptions.length > 1 ? (
              <Select
                value={data?.place.id ?? ""}
                onValueChange={(v) => {
                  setPlaceId(v);
                  setDraft(null);
                        }}
              >
                <SelectTrigger
                  aria-label={t("finance.cashClose.placeLabel")}
                  className="h-10 w-full bg-card sm:w-[240px]"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {placeOptions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {placeName(p)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
      </div>


      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <div className={cn("space-y-5", isFetching && "opacity-80")}>
          {/* Bosh blok: qaysi kun, qaysi kassa, kassada qancha bo'lishi kerak
              va kun holati. Ilgari bular karta sarlavhasi va alohida banner
              bo'lib tarqoq turardi. */}
          <MoneyHero
            icon={CalendarCheck}
            label={`${formatDate(date)}, ${placeName(data.place)}`}
            // Yopilgan kunda eng muhim gap — NATIJA («50 000 so'm kam chiqdi»),
            // sanalgan summa emas: ilgari katta raqam 930 000 edi, kamomad esa
            // kichkina kulrang belgida turardi va pastda yana 980 000 chiqardi.
            amount={
              isClosed && openDiff != null
                ? Math.abs(openDiff) < 0.01
                  ? // Farq bo'lgan, lekin keyin to'liq izohlangan — «mos» deyish yolg'on.
                    Math.abs(Number(data.record?.difference ?? 0)) >= 0.01
                    ? t("finance.cashClose.diffExplained")
                    : t("finance.cashClose.history.row.ok")
                  : t(
                      openDiff < 0
                        ? "finance.cashClose.history.row.shortage"
                        : "finance.cashClose.history.row.surplus",
                      { amount: formatMoney(Math.abs(openDiff)) },
                    )
                : formatMoney(data.netCashExpected)
            }
            amountTone={
              isClosed && openDiff != null
                ? Math.abs(openDiff) < 0.01
                  ? Math.abs(Number(data.record?.difference ?? 0)) >= 0.01
                    ? "default"
                    : "ok"
                  : openDiff < 0
                    ? "warn"
                    : "amber"
                : expected < -0.005
                  ? "warn"
                  : "default"
            }
            subtitle={
              isClosed && data.record
                ? joinSentences([
                    t("finance.cashClose.history.row.compare", {
                      expected: formatMoney(expected),
                      counted: formatMoney(data.record.countedCash ?? 0),
                    }),
                    t("finance.cashClose.closedBanner", {
                      name: data.record.closedByName ?? "—",
                      time: data.record.closedAt ? formatDateTime(data.record.closedAt) : "—",
                    }),
                  ])
                : t("finance.cashClose.netCash")
            }
            meta={
              <>
                <HeroChip
                  label={isClosed ? t("cashboxes.today.closed") : t("finance.cashClose.statusOpen")}
                  value={isClosed ? <Lock className="size-3.5" /> : null}
                />
              </>
            }
            actions={
              <>
                {isClosed && data.canReopen ? (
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
              </>
            }
          />

          {penaltyLeft ? (
            <InfoCallout tone="warning">
              {t("finance.cashClose.correction.penaltyLeft", { amount: formatMoney(penalized) })}
            </InfoCallout>
          ) : null}

          {!canClose && !isClosed && (
            <InfoCallout tone="info">{t("finance.cashClose.viewOnly")}</InfoCallout>
          )}

          {/* Rahbar yozgan chiqim kassir tasdig'isiz bo'lsa kun YOPILMAYDI
              (server rad etadi). Shuning uchun TEPADA, «Kunni yopish» dan
              oldin: pastda turganda kassir tugma nega o'chiqligini ko'rmasdi.
              Kassirga — amallari bilan blok, boshqaga (rahbar) — faqat sabab. */}
          {/* Kutilayotganlar — BITTA joyda, kunni yopishdan OLDIN (kassa-model.md,
              5-qoida): haydovchi olib kelgan pul, menga topshirilgan pul va
              «Pul berildi» kutayotgan chiqimlar. Kunni faqat oxirgisi to'sadi. */}
          {/* Smena topshirish — faqat BUGUN (pul hozir kassada turgan puldan
              sanaladi); bitta kassirli korxonada karta o'zi chizilmaydi. */}
          {date === today && data.place.kind === "cash_drawer" && !data.place.userId ? (
            <ShiftHandoverCard placeId={data.place.id} />
          ) : null}
          {!isClosed && canClose && date === today ? (
            <>
              <StaffCashStrip enabled />
              {incomingCount > 0 ? (
                <InfoCallout tone="warning">
                  {t("finance.cashClose.incomingWarn", { count: incomingCount })}{" "}
                  <Link to="/finance/cashboxes" className="font-medium underline underline-offset-2">
                    {t("finance.cashClose.toCashboxes")}
                  </Link>
                </InfoCallout>
              ) : null}
            </>
          ) : null}
          {!isClosed && Number(data.cashAckCount ?? 0) > 0 ? (
            role === "cashier" ? (
              <CashAckExpenses
                hint={t("cashAck.closeBlocked", { count: data.cashAckCount ?? 0 })}
              />
            ) : (
              <InfoCallout tone="warning">
                {t("cashAck.closeBlocked", { count: data.cashAckCount ?? 0 })}
              </InfoCallout>
            )
          ) : null}

          <Card className="overflow-hidden">
            <CardContent className="space-y-5 p-5 sm:p-6">
              {/* Kunni yopadigan odamda (ochiq kun) SANASH birinchi — bu uning
                  ishi; hisob-kitob esa «bu summa qayerdan?» degan izoh. Ilgari
                  forma o'ngdagi kulrang qutida turar, sahifani jadval egallardi. */}
              <div
                className={cn(
                  "grid gap-5",
                  countFirst
                    ? "lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]"
                    : "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]",
                )}
              >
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
                    {/* O'tkazmalar — kimdan / kimga, ikki umumiy «o'tkazma»
                        qatori o'rniga (`transferLines`). */}
                    {transferLines(data.transfers, { in: data.transfersIn, out: data.transfersOut })
                      .filter((l) => l.direction === "in")
                      .map((l) => (
                        <StatementRow
                          key={`in:${l.counterpart?.id ?? "other"}`}
                          sign="+"
                          label={l.counterpart ? t("finance.cashClose.transferFrom", { place: placeName(l.counterpart) }) : t("finance.cashClose.transfersIn")}
                          value={formatMoney(l.amount)}
                        />
                      ))}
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
                    {transferLines(data.transfers, { in: data.transfersIn, out: data.transfersOut })
                      .filter((l) => l.direction === "out")
                      .map((l) => (
                        <StatementRow
                          key={`out:${l.counterpart?.id ?? "other"}`}
                          sign="−"
                          label={l.counterpart ? t("finance.cashClose.transferTo", { place: placeName(l.counterpart) }) : t("finance.cashClose.transfersOut")}
                          value={formatMoney(l.amount)}
                        />
                      ))}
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
                    {/* Smena topshirishdagi sanoq farqi — kun ICHIDA yozilgan,
                        shuning uchun hisobga kiradi (6-qoida). */}
                    {Math.abs(Number(data.shiftDiff ?? 0)) >= 0.01 && (
                      <StatementRow
                        sign={Number(data.shiftDiff) > 0 ? "+" : "−"}
                        label={t(
                          Number(data.shiftDiff) > 0
                            ? "finance.cashClose.shiftSurplus"
                            : "finance.cashClose.shiftShortage",
                        )}
                        value={formatMoney(Math.abs(Number(data.shiftDiff)))}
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
                        {formatMoney(expected)}
                      </dd>
                    </div>
                  </dl>
                  <p className="text-sm text-muted-foreground">
                    {t("finance.cashClose.formulaHint")}
                  </p>
                  {Math.abs(afterCloseMoves) >= 0.01 && (
                    <InfoCallout tone="info" size="sm">
                      {t("finance.cashClose.afterCloseMoves", {
                        amount: `${afterCloseMoves > 0 ? "+" : "−"}${formatMoney(Math.abs(afterCloseMoves))}`,
                      })}
                    </InfoCallout>
                  )}
                  {expected < -0.005 && (
                    <InfoCallout tone="warning" size="sm">
                      {t("finance.cashClose.negativeExpected")}{" "}
                      <Link to="/finance/cashboxes" className="font-medium underline underline-offset-2">
                        {t("finance.cashClose.toCashboxes")}
                      </Link>
                    </InfoCallout>
                  )}
                  {/* «Kim qancha» — bitta qutida bir nechta odam ishlaganda
                      (kassa-model.md, 6-qoida). Bitta odam bo'lsa jadval kun
                      hisobini takrorlardi, shuning uchun chizilmaydi. */}
                  {(data.byPerson?.length ?? 0) > 1 && (
                    <div className="space-y-2 pt-1">
                      <h3 className="text-sm font-semibold">{t("finance.cashClose.byPerson.title")}</h3>
                      <dl className="divide-y divide-border/60 overflow-hidden rounded-xl bg-sidebar-accent dark:bg-secondary">
                        {/* Sarlavhasiz ikki raqam («+520 000 −85 000») nima
                            ekani bilinmasdi. */}
                        <div className="flex justify-end gap-4 px-4 py-2 text-xs font-medium text-muted-foreground">
                          <span className="w-28 text-right">{t("finance.cashClose.byPerson.in")}</span>
                          <span className="w-28 text-right">{t("finance.cashClose.byPerson.out")}</span>
                        </div>
                        {data.byPerson!.map((p) => (
                          <div
                            key={p.userId ?? "unknown"}
                            className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-4 py-2.5"
                          >
                            <dt className="min-w-0 text-sm">
                              {p.name ?? t("finance.cashClose.byPerson.unknown")}
                              {p.role && roles[p.role as keyof typeof roles] ? (
                                <span className="text-muted-foreground">
                                  {" "}
                                  ({roles[p.role as keyof typeof roles]})
                                </span>
                              ) : null}
                            </dt>
                            <dd className="flex gap-4 text-sm tabular-nums">
                              <span className="w-28 text-right font-medium">
                                {formatMoney(p.cashIn)}
                              </span>
                              <span className="w-28 text-right text-muted-foreground">
                                {formatMoney(p.cashOut)}
                              </span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <p className="text-xs text-muted-foreground">
                        {t("finance.cashClose.byPerson.hint")}
                      </p>
                    </div>
                  )}
                </div>

                {/* O'ng ustun — kun OCHIQ bo'lsa sanash formasi, YOPILGAN bo'lsa
                    natija. Ilgari yopilgan kunda ham o'chirilgan forma turar,
                    natija esa pastda alohida bloklarga sochilgan edi. */}
                {isClosed && data.record ? (
                  <div className="space-y-3 rounded-xl bg-sidebar-accent p-4 dark:bg-secondary">
                    <h3 className="text-sm font-semibold">{t("finance.cashClose.resultTitle")}</h3>
                    <dl className="divide-y divide-border/60 overflow-hidden rounded-lg bg-card">
                      <ResultRow
                        label={t("finance.cashClose.netCash")}
                        value={formatMoney(expected)}
                      />
                      <ResultRow
                        label={t("finance.cashClose.countedLabel")}
                        value={formatMoney(data.record.countedCash ?? 0)}
                        strong
                      />
                      <ResultRow
                        label={t("finance.cashClose.diffLabel")}
                        value={
                          displayDiff == null || Math.abs(displayDiff) < 0.01
                            ? t("finance.cashClose.diffOk")
                            : `${displayDiff > 0 ? "+" : "−"}${formatMoney(Math.abs(displayDiff))}`
                        }
                        tone={
                          displayDiff == null || Math.abs(displayDiff) < 0.01
                            ? "ok"
                            : displayDiff < 0
                              ? "bad"
                              : "warn"
                        }
                        strong
                      />
                    </dl>
                    {data.record.note ? (
                      <p className="text-sm">
                        <span className="text-muted-foreground">
                          {`${t(shortage > 0 || (displayDiff ?? 0) !== 0 ? "finance.cashClose.diffReasonLabel" : "finance.cashClose.noteLabel")}: `}
                        </span>
                        {data.record.note}
                      </p>
                    ) : null}
                    {/* «Yopilgan kunni tuzatish» (kassa-model.md, 4-qoida): o'sha
                        kuni berilib, yozilmay qolgan pul — naqdga TEGMAYDI, faqat
                        farqni izohlaydi. Kun zanjiri buzilmaydi. */}
                    {corrections && corrections.items.length > 0 ? (
                      <div className="space-y-1.5 rounded-lg bg-card p-3 text-sm">
                        <p className="font-medium">{t("finance.cashClose.correction.listTitle")}</p>
                        <ul className="space-y-1">
                          {corrections.items.map((c) => (
                            <li key={`${c.kind}:${c.id}`} className="flex justify-between gap-3">
                              <span className="min-w-0 break-words text-muted-foreground">
                                {t(`finance.cashClose.correction.item.${c.kind}`)}
                                {c.kind === "salary" ? `: ${c.label ?? ""}` : c.label ? `: ${categoryName(c.label)}` : ""}
                                {c.note ? `, ${savedNote(c.note)}` : ""}
                              </span>
                              <span className="shrink-0 tabular-nums">
                                {/* «void» va boshlang'ich pul ortiqchani izohlaydi (kamaytiradi);
                                    kamaytirilgan boshlang'ich pul — manfiy, teskarisi. */}
                                {(c.kind === "void" || c.kind === "opening") === Number(c.amount) >= 0 ? "−" : "+"}
                                {formatMoney(Math.abs(Number(c.amount)))}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="flex justify-between gap-3 border-t border-border/60 pt-1.5 font-medium">
                          <span>{t("finance.cashClose.correction.remaining")}</span>
                          <span className="tabular-nums">
                            {Math.abs(Number(corrections.remaining)) < 0.01
                              ? t("finance.cashClose.diffOk")
                              : `${Number(corrections.remaining) > 0 ? "+" : "−"}${formatMoney(Math.abs(Number(corrections.remaining)))}`}
                          </span>
                        </p>
                        {penalized > 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {t("finance.cashClose.correction.penaltyHint", { amount: formatMoney(penalized) })}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                    {canClose || isAdmin ? (
                      <p className="text-sm text-muted-foreground">
                        {t("finance.cashClose.correction.cta")}
                      </p>
                    ) : null}
                    {canClose || isAdmin ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full"
                        onClick={() => setCorrectionOpen(true)}
                      >
                        {t("finance.cashClose.correction.open")}
                      </Button>
                    ) : null}
                    {/* Pulni topshirish — yopishdan ALOHIDA amal: kun yopilgach
                        kassir sanalgan puldan xohlaganicha rahbarga beradi.
                        Qayta ochish topshirishga tegmaydi. */}
                    {isAdmin && data.laterClosedDate ? (
                      <p className="text-xs text-muted-foreground">
                        {t("finance.cashClose.reopenLatestOnly", { date: formatDate(data.laterClosedDate) })}
                      </p>
                    ) : null}
                    {/* Faqat BUGUNGI kunda: topshirish kassada HOZIR bor puldan
                        beriladi. O'tgan kunning puli allaqachon keyingi kunga
                        o'tgan — eski kun sahifasidagi tugma «o'sha kunning
                        pulini beraman» degan yolg'on taassurot berardi. */}
                    {data.place.kind === "cash_drawer" && canClose && data.canSendFrom !== false && date === today ? (
                      <Button
                        type="button"
                        className="w-full"
                        onClick={() => setSendOpen(true)}
                      >
                        <Send className="size-4" />
                        {t("finance.cashClose.sendAfterClose")}
                      </Button>
                    ) : null}
                    {/* Kamomad — rahbarning QARORI: xodimdan undiriladimi.
                        Majburiy emas; yozilsa shu yopishga bog'lanadi. */}
                    {shortage > 0 && isAdmin ? (
                      <div className="space-y-2 border-t border-border/60 pt-3">
                        <p className="text-sm text-muted-foreground">
                          {penalized > 0
                            ? t("finance.cashClose.shortagePenalized", {
                                amount: formatMoney(penalized),
                                rest: formatMoney(Math.max(0, shortage - penalized)),
                              })
                            : t("finance.cashClose.shortageHint")}
                        </p>
                        {sharedDay && canPenalize ? (
                          <p className="text-sm text-muted-foreground">
                            {t("finance.cashClose.shortageShared", { count: penaltyStaff.length })}
                          </p>
                        ) : null}
                        {canPenalize ? (
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full bg-card"
                            onClick={() => setPenaltyOpen(true)}
                          >
                            {t("finance.cashClose.shortagePenalize")}
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : data.laterClosedDate ? (
                  // Keyingi kun yopilgan — bu kunni endi yopib bo'lmaydi:
                  // kunlar zanjir (har kun avvalgisining sanog'idan boshlanadi).
                  <div className="space-y-2 rounded-xl bg-sidebar-accent p-4 dark:bg-secondary">
                    <h3 className="text-sm font-semibold">{t("finance.cashClose.lockedTitle")}</h3>
                    <p className="text-sm text-muted-foreground">
                      {t("finance.cashClose.lockedHint", { date: formatDate(data.laterClosedDate) })}
                    </p>
                  </div>
                ) : (
                <div
                  className={cn(
                    "space-y-3 rounded-xl p-4",
                    countFirst
                      ? "order-first self-start bg-primary/[0.06] ring-1 ring-primary/25"
                      : "bg-sidebar-accent dark:bg-secondary",
                  )}
                >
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
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300"
                          : displayDiff! > 0
                            ? "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-300"
                            : "bg-red-100 text-red-800 dark:bg-red-400/15 dark:text-red-300",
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

                  <div>
                    <label className="mb-1.5 block text-sm font-medium">
                      {t(
                        noteRequired || (isClosed && displayDiff != null && displayDiff !== 0)
                          ? "finance.cashClose.diffReasonLabel"
                          : "finance.cashClose.noteLabel",
                      )}
                    </label>
                    <Input
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      disabled={isClosed || busy || !canClose}
                      placeholder={t(
                        noteRequired && !isClosed
                          ? "finance.cashClose.diffReasonPlaceholder"
                          : "finance.cashClose.notePlaceholder",
                      )}
                      className={cn("bg-card", noteMissing && !isClosed && "border-destructive")}
                    />
                    {noteMissing && !isClosed && canClose ? (
                      <p className="mt-1.5 text-xs text-destructive">
                        {t("finance.cashClose.diffReasonRequired")}
                      </p>
                    ) : null}
                  </div>

                  {!isClosed && canClose && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Button
                        type="button"
                        className="flex-1"
                        disabled={!hasCounted || busy || noteMissing || Number(data.cashAckCount ?? 0) > 0}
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
                )}
              </div>
            </CardContent>
          </Card>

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

      {penaltyOpen && data?.record?.id && data.record.closedById ? (
        <RecordAdjustmentDialog
          open
          kind="penalty"
          onOpenChange={(open) => {
            setPenaltyOpen(open);
            // Undirilgan summa kun sahifasida ham, tarixda ham yangilansin.
            if (!open) {
              void queryClient.invalidateQueries({
                queryKey: ["reports", "finance", "cash-close"],
              });
            }
          }}
          {...(sharedDay
            ? {
                staffOptions: penaltyStaff,
                roleLabel: (role: string) => roles[role as keyof typeof roles] ?? role,
              }
            : {
                workerId: data.record.closedById,
                workerName: data.record.closedByName ?? "",
                workerRole: data.record.closedByRole ?? "cashier",
              })}
          defaultPenaltyType="cash_shortage"
          lockPenaltyType
          cashCloseId={data.record.id}
          defaultAmount={Math.max(0, Math.round(shortage - penalized))}
          // Izoh SAQLANADI — «Bugun» emas, aniq sana (keyin o'qilganda ham to'g'ri).
          defaultNote={t("finance.cashClose.shortagePenaltyNote", {
            date: date.split("-").reverse().join("."),
          })}
        />
      ) : null}

      {isClosed && data?.record?.id ? (
        <CloseCorrectionDialog
          open={correctionOpen}
          onOpenChange={setCorrectionOpen}
          cashCloseId={data.record.id}
          dateLabel={date.split("-").reverse().join(".")}
        />
      ) : null}

      <MoneyTransferDialog
        open={sendOpen}
        onOpenChange={setSendOpen}
        places={sortMoneyPlaces(moneyPlaces ?? [])}
        fromId={data?.place.id ?? null}
      />

      <ConfirmDialog
        open={closeConfirmOpen}
        onOpenChange={setCloseConfirmOpen}
        title={t("finance.cashClose.confirmCloseTitle")}
        description={t("finance.cashClose.confirmCloseDesc", {
          date: formatDate(date),
          counted: formatMoney(counted),
          diff:
            displayDiff == null
              ? "—"
              : `${displayDiff > 0 ? "+" : ""}${formatMoney(displayDiff)}`,
        })}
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

    </div>
  );
}

/** Kun hisobining bitta qatori: ishora · nom · summa. */
/** Yopish natijasidagi bir qator: yorliq — qiymat (farq rang bilan). */
function ResultRow({
  label,
  value,
  tone,
  strong,
}: {
  label: string;
  value: string;
  tone?: "ok" | "warn" | "bad";
  strong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-3 py-2.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "tabular-nums",
          strong ? "text-base font-semibold" : "text-sm",
          tone === "ok" && "text-emerald-700 dark:text-emerald-400",
          tone === "warn" && "text-amber-700 dark:text-amber-400",
          tone === "bad" && "text-destructive",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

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
