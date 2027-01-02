import { PayReceiptChip } from './PayReceiptChip';
import { joinLabels, lowerFirst } from '@/modules/text/join-text';
import { todayIso } from '@/modules/payroll/open-period';
import { Fragment, useState, type ComponentType, type ReactNode } from 'react';
import {
  Briefcase,
  Banknote,
  UserX,
  FileText,
  CircleCheck,
  FolderOpen,
  CircleAlert,
  UserRound,
  MessageSquareText,
  Tag,
  X,
  History,
  ChevronDown,
  CalendarCheck2,
  ListFilter,
  LogOut,
  CalendarClock,
  ChevronRight,
  CalendarDays,
  Hourglass,
  Info,
  Gift,
  HandCoins,
  Pencil,
  ReceiptText,
  Scale,
  Trash2,
  TriangleAlert,
  Trophy,
  Undo2,
  Wallet,
} from 'lucide-react';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';
import {
  LoadingState,
  EmptyState,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  InfoCallout,
} from '@/components/common';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AccountPlanCard } from '@/components/payroll/AccountPlanCard';
import { PeriodSwitcher } from '@/components/payroll/PeriodSwitcher';
import { WorkOrderCards } from '@/components/payroll/WorkOrderCards';
import { IncentiveRowPanel } from '@/components/payroll/IncentiveRowPanel';
import {
  AdjustmentRowPanel,
  hasAdjustmentPanel,
} from '@/components/payroll/AdjustmentRowPanel';
import { useSearchParams } from 'react-router-dom';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { PenaltyTypeBadge } from '@/components/finance/PenaltyTypeBadge';
import { NoteText } from '@/components/common/NoteText';
import { isHumanWrittenPenaltyNote } from '@/modules/payroll/penalty-type-ids';
import { Button } from '@/components/ui/button';
import { cn, formatMoney, formatNumber } from '@/lib/utils';
import { formatMonthYear } from '@/lib/format-date';
import { dictFor } from '@/i18n/resources';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  filterStatementDays,
  formatDayKeyRange,
  PERIOD_ALL,
  isAdvancePayout,
  mergePayoutParts,
  payoutPartLabelKey,
  scheduleHeadlineParts,
  periodColumns,
  sumColumns,
  type PeriodMonth,
  statementEffect,
  salaryBlocks,
  daysWithoutSalary,
  fixedDailyBlocks,
  daysWithoutFixedDaily,
  type AccountStatement,
  type BaseRateHistoryRow,
  type CompensationPlan,
  resolvePayStructure,
  STATEMENT_FILTERS,
  type StatementFilter,
  type StatementRow,
  type StatementRowKind,
} from '@/modules/payroll';

/** Tiyin ko'chirmada ishlatilmaydi — butun so'm. */
const money = (v: number) => formatMoney(Math.round(v));

const ROW_ICON: Record<StatementRowKind, ComponentType<{ className?: string }>> = {
  work: Briefcase,
  salary: CalendarDays,
  daily: CalendarDays,
  adjustment: Scale,
  bonus: Gift,
  penalty: TriangleAlert,
  expense: ReceiptText,
  payout: HandCoins,
  cancellation: Undo2,
};

const ROW_TONE: Record<StatementRowKind, string> = {
  work: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  salary: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  daily: 'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  adjustment: 'bg-muted text-muted-foreground',
  bonus:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  penalty: 'bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-300',
  expense: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  payout: 'bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
  cancellation: 'bg-muted text-muted-foreground',
};

export interface StatementActions {
  onEditPayout?: (row: StatementRow) => void;
  onDeletePayout?: (row: StatementRow) => void;
  onDeleteAdjustment?: (row: StatementRow) => void;
  /** Muhrlangan oy / tizim yozgan yozuv — sabab bilan bekor qilish. */
  onCancelAdjustment?: (row: StatementRow) => void;
  /** Qaytarilmagan xarajat — to'lov oynasini tayyor summa bilan ochadi. */
  onReimburse?: (amount: number) => void;
}

/**
 * Xodim hisobi — OYLIK KO'CHIRMA (bank ko'chirmasi modeli).
 *
 * Tepada bitta raqam (hozir beriladi), ostida oy bo'yicha kunma-kun
 * qatorlar va har kun oxiridagi qoldiq. Ilgari sahifada kvitansiya, to'rtta
 * tab va buxgalteriya turlari bilan jurnal turardi — bitta narsa uch xil
 * ko'rinishda. Mantiq `modules/payroll/account-statement.ts` da (mobil
 * ham shuni ishlatadi), invariant backendda: oy boshi + qatorlar = oy
 * oxiri, joriy oyda esa oy oxiri = xodim qoldig'i.
 */
const ACCOUNT_TABS = ['statement', 'terms'] as const;
type AccountTab = (typeof ACCOUNT_TABS)[number];

export function AccountStatementView({
  statement,
  isFetching = false,
  onMonthChange,
  selfView = false,
  orderLinks = false,
  plan,
  baseRates,
  onEditPlan,
  actions = {},
  tabParam = 'tab',
}: {
  statement: AccountStatement | undefined;
  isFetching?: boolean;
  onMonthChange: (month: string) => void;
  selfView?: boolean;
  /** Buyurtma raqamlari havola bo'lsinmi (buyurtma sahifasini ocha oladiganlar). */
  orderLinks?: boolean;
  /** Maosh sharti — «Maosh sharti» tabida to'liq karta, qoldiq ostida xulosa. */
  plan?: CompensationPlan | null;
  /**
   * Asosiy tarif TARIXI — «nimadan nimaga va qachondan».
   *
   * Maoshi o'zgargan odamning birinchi savoli shu, lekin javob faqat
   * rahbarning tahrir oynasida bor edi: hisob sahifasida na o'zgarish,
   * na amal qilish sanasi ko'rinardi.
   */
  baseRates?: BaseRateHistoryRow[] | null;
  /** Rahbar: maosh shartini o'zgartirish oynasi. */
  onEditPlan?: () => void;
  actions?: StatementActions;
  /**
   * Tablar («Hisob tarixi» | «Tarif») qaysi URL parametrida. Xodim
   * kartasida (`/users/:id`) `?tab=` kartaning o'z tablari uchun band —
   * u yerda boshqa nom beriladi, aks holda ikkalasi bir-birini buzardi.
   */
  tabParam?: string;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateAbsolute, locale } = useFormatDate();
  const { expenseCategories, orderStatus } = useLabels();
  // Boshlang'ich filtr URL'dan (`?filter=penalty`): jarimalar ALOHIDA
  // ro'yxatda emas, shu ko'chirmada — jarima bildirishnomasi va eski
  // «Jarimalarim» havolasi ko'chirmani jarima filtri bilan ochadi. Ikkinchi
  // ro'yxat (eski «Jarimalar» tabi) jarimani boshqa qoida bilan sanab,
  // ko'chirma bilan zid chiqardi.
  const [searchParams] = useSearchParams();
  const [filter, setFilter] = useState<StatementFilter>(() => {
    const f = searchParams.get('filter');
    return (STATEMENT_FILTERS as string[]).includes(f ?? '') ? (f as StatementFilter) : 'all';
  });
  // Bitta ekranda ma'lumot ko'payib ketgan edi: ko'chirma va maosh sharti
  // alohida tablarda. Qoldiq va maosh turi xulosasi esa har doim tepada.
  const [tab, setTab] = useUrlTabs(tabParam, ACCOUNT_TABS, 'statement');
  // Qatorlar YIG'ILGAN: kun ro'yxati qisqa turadi, tafsilot (ish haqi
  // jadvali, avans/jarima/xarajat ma'lumoti) faqat bosilganda ochiladi.
  const [openRows, setOpenRows] = useState<Set<string>>(() => new Set());
  const toggleRow = (key: string) =>
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  if (!statement) return <LoadingState kind="data" />;

  const who = selfView ? 'self' : 'staff';
  // Oylikchi (to'lov kuni bor) — pul shu kungacha «beriladi» emas.
  const scheduledPayout = !!statement.payout && statement.payout.rhythm !== 'daily';
  // Pul QISMLARI: oylik + ish xodimda ikki jadval («Oylik: 5 oktabr · Ish
  // haqi: har dushanba»). Bitta sana ish haqi qachon tushishini aytmasdi.
  // Jadvali bir xil qismlar bitta: kunlik + ish xodimda ikkalasi dushanba.
  const payoutParts = mergePayoutParts(statement.payout?.components ?? []);
  const multiPart = payoutParts.length > 1;
  const partLabel = (p: (typeof payoutParts)[number]) => t(payoutPartLabelKey(p));
  const headlineOf = (rhythm: string) =>
    t(`compensationPlan.schedule.headline.${rhythm}`, {
      weekday: t(`payrollSettings.weekday.${statement.payout?.weekday ?? 1}`),
      day: statement.payout?.dayOfMonth ?? 5,
    });
  const balance = statement.balance;
  const outcome =
    Math.abs(balance) < 0.01
      ? 'settled'
      : balance > 0
        ? 'companyOwes'
        : 'workerOwes';
  // Oylikchida katta raqam «bugungacha ishlab topilgan», to'lov kuni esa
  // o'tgan oy uchun beriladi — shuning uchun ikkinchi raqam: taxminan
  // qancha beriladi (server hisoblaydi, `payout.forecast`).
  // Ishdan ketgan xodimda taxmin YO'Q: qo'shiladigan oylik qolmagan,
  // «taxminan X» qoldiqning o'zini takrorlardi.
  const forecast =
    !statement.leftOn &&
    outcome !== 'workerOwes' &&
    statement.payout?.forecast != null &&
    statement.payout.nextDay &&
    statement.payout.periodEnd
      ? {
          amount: statement.payout.forecast,
          nextDay: statement.payout.nextDay,
          periodEnd: statement.payout.periodEnd,
        }
      : null;
  // Chap ustunning SARLAVHASI va BITTA izohi — holatga qarab.
  const heroLabel = statement.leftOn
    ? t('payroll.statement.hero.finalLabel')
    : forecast
      ? t('payroll.statement.forecast.earned')
      : // Katta raqam — butun QOLDIQ (bugungi ish ham), shuning uchun
        // sarlavha «X kuni beriladi» emas: to'lov kuni o'tgan davr uchun
        // beriladi, bugungi ish keyingisiga o'tadi. Bugun beriladigani
        // alohida qatorda (`todayPay`).
        outcome === 'companyOwes' && scheduledPayout
        ? t(`payroll.receipt.${who}.onAccount`)
        : t(`payroll.receipt.${who}.${outcome}`);
  // BUGUN to'lov kuni bo'lsa — shu kuni beriladigan summa (server
  // `payout.payable`: davr oxiridan keyin ishlangani ayirilgan) — «Maosh
  // berish» sahifasidagi raqam bilan bir xil.
  const todayPay =
    !statement.leftOn &&
    outcome === 'companyOwes' &&
    scheduledPayout &&
    statement.payout?.nextDay === todayIso() &&
    (statement.payout?.payable ?? 0) > 0
      ? {
          amount: statement.payout?.payable ?? 0,
          rest: Math.max(0, balance - (statement.payout?.payable ?? 0)),
        }
      : null;
  const heroHint =
    outcome === 'workerOwes'
      ? t(`payroll.receipt.${who}.workerOwesHint`)
      : statement.leftOn
        ? t(`payroll.statement.leftFinal.${who}`, {
            date: formatDateAbsolute(statement.leftOn),
          })
        : forecast
          ? t('payroll.statement.forecast.advanceHint')
          : scheduledPayout
            ? t('payroll.statement.balanceHintScheduled')
            : t('payroll.statement.balanceHint');
  const isAllView = statement.month === PERIOD_ALL;
  // Haftalik jadvalda davr — TO'LOV DAVRI (`statement.period`), joriysi
  // serverdan; oyda — joriy oy.
  const view = statement.period ?? null;
  const isWeek = view?.kind === 'week';
  const isCurrent = view
    ? statement.month === view.current
    : statement.month === statement.currentMonth;
  const months = dictFor(locale).date.months;
  // Oylik ulushlari kunlarda emas, oy boshidagi blokda (`salaryBlocks`).
  // «Har kuni» stavka ham kunlarda emas — davr ichida bitta blokda.
  const days = daysWithoutFixedDaily(
    daysWithoutSalary(filterStatementDays(statement.days, filter)),
  );
  const salary =
    filter === 'all' || filter === 'work' ? salaryBlocks(statement.days) : [];
  const fixedDaily =
    filter === 'all' || filter === 'work' ? fixedDailyBlocks(statement.days) : [];
  const dayNet = new Map(
    statement.days.map((d) => [d.day, d.rows.reduce((sum, r) => sum + statementEffect(r), 0)]),
  );
  // Davrning BIRINCHI kuni — o'tgan davrning to'lov kuni: o'sha kuni berilgan
  // pul O'TGAN davr uchun. Qator buni aytmasa «shu hafta ishlab topdi-yu
  // darrov berildi» deb o'qilardi.
  const prevPeriodRange =
    isWeek && view?.from
      ? (() => {
          const [yy, mm, dd] = view.from.split('-').map(Number);
          const at = (n: number) =>
            new Date(Date.UTC(yy!, mm! - 1, dd! + n)).toISOString().slice(0, 10);
          return formatDayKeyRange(at(-7), at(-1), dictFor(locale).date.months, locale === 'en');
        })()
      : null;
  // Haftalik davr holati: qachon beriladi / berildi.
  const todayKey = todayIso();
  const paydayState: 'future' | 'today' | 'past' | null =
    isWeek && view?.payday
      ? view.payday > todayKey
        ? 'future'
        : view.payday === todayKey
          ? 'today'
          : 'past'
      : null;
  const paydayNote =
    isWeek && view?.payday
      ? view.payday > todayKey
        ? t('payroll.statement.periodPayday.future', {
            date: formatDayKeyRange(view.payday, view.payday, months),
          })
        : view.payday === todayKey
          ? t('payroll.statement.periodPayday.today')
          : t('payroll.statement.periodPayday.past', {
              date: formatDayKeyRange(view.payday, view.payday, months),
            })
      : null;
  const categoryLabel = (value?: string) =>
    expenseCategories.find((c) => c.value === value)?.label ?? value ?? '';

  const summary: {
    key: 'salary' | 'earned' | 'bonus' | 'penalty' | 'expenses' | 'paid';
    sign: string;
  }[] = [
    { key: 'salary', sign: '+' },
    { key: 'earned', sign: '+' },
    { key: 'bonus', sign: '+' },
    { key: 'penalty', sign: '−' },
    { key: 'expenses', sign: '+' },
    { key: 'paid', sign: '−' },
  ];
  const cancelledNet = statement.totals.cancelled ?? 0;

  /**
   * Qator matni: `summary` — yopiq holatdagi BITTA qisqa izoh, `details` —
   * ochilganda yorliqli ro'yxat («Turi / Izoh / Bergan / Sabab»). Ilgari
   * hammasi «Avans | oylikdan ushlab qolinadi | Avans berdim | Bergan: …»
   * bo'lib bitta satrga tiqilardi va o'qib bo'lmasdi.
   */
  type Detail = { key: DetailKey; label: string; value: string };
  const rowText = (
    row: StatementRow,
  ): {
    title: string;
    summary: string;
    details: Detail[];
    /** Izoh ODAM yozgan matnmi — «…» ichida ko'rsatiladi (`NoteText`). */
    noteSummary?: boolean;
  } => {
    const d = (label: DetailKey, value: string | null | undefined): Detail[] =>
      value
        ? [
            {
              key: label,
              label: t(`payroll.statement.detail.${label}`),
              // Yorliqdan keyin qiymat bosh harf bilan («Xarajat qaytarildi»).
              value: value.charAt(0).toLocaleUpperCase() + value.slice(1),
            },
          ]
        : [];
    switch (row.kind) {
      case 'work': {
        const count = row.orderRefs?.length ?? 0;
        return {
          title: t('payroll.statement.work.title'),
          summary: count ? t('payroll.statement.work.closedOrders', { count }) : '',
          details: [],
        };
      }
      case 'salary':
        return { title: t('payroll.statement.rows.salary'), summary: '', details: [] };
      case 'daily':
        // Ishlagan KUN uchun — buyurtmaga bog'liq emas.
        return {
          title: t('payroll.statement.rows.daily'),
          summary: t(
            row.dailyFixed ? 'payroll.statement.meta.dailyFixed' : 'payroll.statement.meta.daily',
            { rate: money(row.dailyRate ?? row.amount) },
          ),
          details: [],
        };
      case 'adjustment':
        return {
          title:
            row.reason === 'sealed'
              ? t('payroll.statement.rows.adjustmentSealed')
              : t('payroll.statement.rows.adjustmentOther'),
          summary: row.reason === 'sealed' ? t('payroll.statement.meta.sealed') : '',
          details: [],
        };
      case 'bonus':
        if (row.incentive) {
          const x = row.incentive;
          return {
            title: t('payroll.statement.rows.incentive'),
            // Yopiq holda — qoida va pog'ona; raqamlar ochilganda panelda.
            summary:
              x.rule && x.tier != null
                ? t('payroll.statement.incentive.summary', {
                    rule: x.rule,
                    tier: formatNumber(x.tier),
                    unit:
                      x.unit === 'orders' ? t('payroll.statement.incentive.trips') : 'm²',
                  })
                : // 2026-12-23 gacha yozilgan izohlarda ajratuvchi « | » edi.
                  (row.note ?? '').replaceAll(' | ', ', '),
            noteSummary: false,
            details: [],
          };
        }
        return {
          title: t('payroll.statement.rows.bonus'),
          summary: row.note ?? '',
          noteSummary: !!row.note,
          details: [
            ...d('note', row.note),
            ...d('payment', row.paidOut ? t('payroll.statement.meta.paidOut') : null),
            // Kim yozgani — panel bo'lmasa shu yerda (panelda o'z kartochkasi).
            ...d('by', hasAdjustmentPanel(row.detail) ? null : row.detail?.recordedBy),
          ],
        };
      case 'penalty': {
        const rw = row.detail?.rewash;
        if (rw) {
          // QAYTA YUVISH — yopiq holda belgini takrorlaydigan izoh emas,
          // qaysi gilam va nega: «#3 · 3-1 · Gilam yuvish · Dog' qolgan».
          // Qolgan hamma narsa ochilganda panelda (`AdjustmentRowPanel`).
          const x = row.detail!;
          return {
            title: t('payroll.statement.rows.penalty'),
            summary: [
              x.order ? `№ ${x.order.number}` : null,
              x.item?.code,
              x.item?.service,
              rw.category ? lowerFirst(t(`rewashCategories.${rw.category}`)) : null,
            ]
              .filter(Boolean)
              .join(', '),
            noteSummary: false,
            details: [],
          };
        }
        return {
          title: t('payroll.statement.rows.penalty'),
          summary: row.note ?? '',
          // Qayta yuvish / kechish radi izohini TIZIM yozadi — qo'shtirnoqsiz.
          noteSummary: !!row.note && isHumanWrittenPenaltyNote(row.penaltyType),
          details: [
            ...d('note', row.note),
            ...d('by', hasAdjustmentPanel(row.detail) ? null : row.detail?.recordedBy),
          ],
        };
      }
      case 'expense':
        return {
          title: t('payroll.statement.rows.expense'),
          summary: categoryLabel(row.category),
          details: [
            ...d('category', categoryLabel(row.category)),
            ...d('note', row.note),
            // «Holati» ATAYLAB yo'q — u sarlavha yonidagi belgida
            // (`ExpenseStatusChip`), tanada takrorlanardi.
          ],
        };
      case 'cancellation':
        return {
          title:
            row.of === 'bonus'
              ? t('payroll.statement.rows.cancelBonus')
              : t('payroll.statement.rows.cancelPenalty'),
          summary: row.reason ?? row.note ?? '',
          noteSummary: !!(row.reason ?? row.note),
          details: [
            ...d('original', row.note),
            ...d('reason', row.reason),
            ...d('cancelledBy', row.by),
          ],
        };
      case 'payout': {
        // Oylikchida to'lov kunidan oldin berilgan pul — AVANS (ishlab
        // topilgan pul emas, oylikdan ushlab qolinadi). Kunlikda avans yo'q.
        const advance = isAdvancePayout(row);
        // Xarajat qaytarish — sarlavhaning O'ZI: «Berildi» + kichik harfli
        // izoh «xarajat qaytarildi» pul nima uchun berilganini yashirardi.
        const title = advance
          ? t('payroll.statement.rows.advance')
          : row.paymentType === 'reimbursement'
            ? t('payroll.statement.rows.reimbursement')
            : t('payroll.statement.rows.payout');
        const kind = advance
          ? t('payroll.statement.rows.advanceMeta')
          : prevPeriodRange &&
              row.day === view?.from &&
              row.paymentType !== 'reimbursement'
            ? t('payroll.statement.forPrevPeriod', { range: prevPeriodRange })
            : '';
        return {
          title,
          summary: kind || row.note || '',
          // Izoh yig'ma matnda faqat tur izohi bo'lmaganda (u tafsilotda qoladi).
          noteSummary: !kind && !!row.note,
          details: [...d('type', kind), ...d('note', row.note), ...d('by', row.by)],
        };
      }
    }
  };

  /** Qator menyusi (⋯) — tor ekranda ham izoh to'liq kenglikda qolsin. */
  const rowMenu = (row: StatementRow) => {
    const items: { key: string; label: string; icon: ComponentType<{ className?: string }>; danger?: boolean; run: () => void }[] = [];
    // Qaytarish ham «⋮» ichida — qatorda alohida tugma o'ng ustunni
    // buzar va summalarni bir chiziqdan chiqarardi (foydalanuvchi so'ragan).
    if (row.kind === 'expense' && (row.remainingDue ?? 0) > 0.009 && actions.onReimburse) {
      items.push({
        key: 'reimburse',
        label: t('payroll.statement.actions.reimburse'),
        icon: HandCoins,
        run: () => actions.onReimburse!(row.reimburseToClose ?? row.remainingDue!),
      });
    }
    if (row.kind === 'payout' && actions.onEditPayout) {
      items.push({ key: 'edit', label: t('common.actions.edit'), icon: Pencil, run: () => actions.onEditPayout!(row) });
    }
    if (row.kind === 'payout' && actions.onDeletePayout) {
      items.push({ key: 'del', label: t('common.actions.delete'), icon: Trash2, danger: true, run: () => actions.onDeletePayout!(row) });
    }
    if (row.kind === 'bonus' || row.kind === 'penalty') {
      // Qaysi amal ruxsat — SERVER aytadi (`removal`), ekran taxmin qilmaydi.
      if (row.removal === 'delete' && actions.onDeleteAdjustment) {
        items.push({ key: 'del', label: t('common.actions.delete'), icon: Trash2, danger: true, run: () => actions.onDeleteAdjustment!(row) });
      }
      if (row.removal === 'cancel' && actions.onCancelAdjustment) {
        items.push({ key: 'cancel', label: t('payroll.statement.actions.cancel'), icon: Undo2, danger: true, run: () => actions.onCancelAdjustment!(row) });
      }
    }
    return items;
  };

  // Oy hisobi TENGLAMA shaklida: raqamlar aynan tanlangan oyniki ekani
  // ko'rinsin. Ilgari ular hozirgi qoldiq ostida turardi va «bu faqat shu
  // oymi yoki hisobdagi pulmi?» degan savol tug'dirardi.
  const equation = summary.filter(
    (s) =>
      statement.totals[s.key] > 0.009 ||
      // Hech narsa bo'lmasa ham «Ish haqi 0» — tenglama bo'sh qolmasin.
      (s.key === 'earned' && (statement.totals.salary ?? 0) <= 0.009),
  );





  return (
    <div className="space-y-4">
      {/* Tepada IKKI savolga javob: chapda — hozir qancha; o'ngda — qanday
          maoshda va pul QACHON, QANCHA. Chapda bitta raqam va bitta izoh:
          ilgari u yerda uch blok (izoh, «yakuniy hisob» qutisi, taxmin
          qutisi) ustma-ust turar, o'ngdagi kartalar esa shu balandlikka
          cho'zilib, qiymatlari pastda bo'shliq ortida qolardi. Taxmin endi
          «Keyingi to'lov» kartasida — sana bilan birga, ikki joyda emas. */}
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
        <div className="grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="flex flex-col justify-center px-5 py-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Wallet className="size-3.5" />
                </span>
                {heroLabel}
              </p>
              {statement.leftOn ? (
                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  <LogOut className="size-3" />
                  {t('users.employment.leftOn', {
                    date: formatDateAbsolute(statement.leftOn),
                  })}
                </span>
              ) : null}
            </div>
            <p
              className={cn(
                'mt-2 text-[2rem] font-semibold leading-tight tabular-nums tracking-tight',
                outcome === 'workerOwes' && 'text-red-600 dark:text-red-400',
              )}
            >
              {money(Math.abs(balance))}
            </p>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-muted-foreground">
              {heroHint}
            </p>
            {todayPay ? (
              // Ikki qator, har biri «belgi · yorliq ········ summa»: bugun
              // beriladigani va keyingi to'lov kunigacha qolgani. Ilgari ular
              // bitta satrga «· qolgani …» bo'lib qo'shilib, nuqta qatorning
              // boshiga tushib qolardi.
              <div className="mt-3 w-full max-w-sm divide-y divide-border/50 overflow-hidden rounded-lg border border-border/60 text-sm">
                <div className="flex items-center gap-2.5 bg-primary/5 px-3 py-2">
                  <HandCoins className="size-4 shrink-0 text-primary" />
                  <span className="flex-1 text-muted-foreground">
                    {t(`payroll.receipt.${who}.todayPay`)}
                  </span>
                  <span className="font-semibold tabular-nums text-primary">
                    {money(todayPay.amount)}
                  </span>
                </div>
                {todayPay.rest >= 1 ? (
                  <div className="flex items-center gap-2.5 px-3 py-2">
                    <CalendarClock className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 text-muted-foreground">
                      {t('payroll.receipt.restLater')}
                    </span>
                    <span className="font-medium tabular-nums">
                      {money(todayPay.rest)}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {plan || statement.payout ? (
            <div className="flex flex-col divide-y divide-border/50 border-t border-border/50 lg:border-l lg:border-t-0">
              {plan ? (
                // Maosh turi belgisi; butun karta bosiladi → «Tarif» tabi.
                // Alohida «Batafsil» tugmasi yorliq bilan joy talashardi.
                <HeroFact
                  icon={Briefcase}
                  tone="amber"
                  label={t('payroll.statement.hero.payType')}
                  onClick={tab !== 'terms' ? () => setTab('terms') : undefined}
                >
                  <PayStructureBadge
                    structure={resolvePayStructure({
                      wageType: plan.resolved.wageType,
                      workRatesEnabled:
                        (plan.resolved.workRatesEnabled ?? plan.workRatesEnabled) !== false,
                    })}
                  />
                </HeroFact>
              ) : null}
              {statement.payout ? (
                <HeroFact
                  icon={CalendarCheck2}
                  tone="primary"
                  label={
                    statement.leftOn
                      ? t('payroll.statement.hero.finalPayment')
                      : t('payroll.statement.hero.payday')
                  }
                  accent={scheduledPayout}
                >
                  {multiPart && !statement.leftOn ? (
                    // Har qismning o'z keyingi to'lovi — eng yaqini tepada.
                    <div className="space-y-0.5">
                      {[...payoutParts]
                        .sort((a, b) =>
                          (a.rhythm === 'daily' ? '' : (a.nextDay ?? '9')).localeCompare(
                            b.rhythm === 'daily' ? '' : (b.nextDay ?? '9'),
                          ),
                        )
                        .map((p) => (
                          <p key={p.kind} className="text-sm leading-snug">
                            <span
                              className={cn(
                                'font-semibold tabular-nums',
                                p.rhythm !== 'daily' && 'text-primary',
                              )}
                            >
                              {p.rhythm !== 'daily' && p.nextDay
                                ? formatDate(p.nextDay)
                                : t('payroll.statement.hero.anyDay')}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {', '}
                              {lowerFirst(partLabel(p))}
                            </span>
                          </p>
                        ))}
                    </div>
                  ) : (
                    <p
                      className={cn(
                        'text-base font-semibold tabular-nums leading-snug',
                        scheduledPayout && 'text-primary',
                      )}
                    >
                      {scheduledPayout && statement.payout.nextDay
                        ? formatDate(statement.payout.nextDay)
                        : t('payroll.statement.hero.anyDay')}
                    </p>
                  )}
                  {/* Jadval — sana OSTIDA so'nik qator. Ilgari alohida «To'lov
                      jadvali» kartasi edi: jadval hammaga bir xil (korxona
                      sozlamasi) va sana shu qoidadan chiqadi — ikki karta
                      bitta gapni ikkiga bo'lardi. */}
                  {!statement.leftOn ? (
                    multiPart ? (
                      <div className="mt-1 space-y-0.5">
                        {payoutParts.map((p) => (
                          <p key={p.kind} className="text-xs text-muted-foreground">
                            {partLabel(p)}: {scheduleLine(headlineOf(p.rhythm))}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {scheduleLine(headlineOf(statement.payout.rhythm))}
                      </p>
                    )
                  ) : null}
                  {/* «Qancha» — sana bilan BIRGA. Oylikchida taxmin (davr
                      oxirigacha qolgan oylik bilan), ketgan xodimda esa
                      qoldiqning o'zi: qo'shiladigan oylik qolmagan. */}
                  {forecast ? (
                    <>
                      <p className="mt-1 text-base font-semibold tabular-nums leading-tight">
                        <span className="mr-1 text-xs font-normal text-muted-foreground">
                          {t('payroll.statement.forecast.approx')}
                        </span>
                        {money(forecast.amount)}
                      </p>
                      <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                        {t('payroll.statement.forecast.hint', {
                          end: formatDateAbsolute(forecast.periodEnd),
                        })}
                      </p>
                    </>
                  ) : statement.leftOn && outcome === 'companyOwes' ? (
                    <p className="mt-1 text-base font-semibold tabular-nums leading-tight">
                      {money(balance)}
                    </p>
                  ) : null}
                </HeroFact>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className={segmentTabsShell}>
        <Tabs value={tab} onValueChange={(v) => setTab(v as AccountTab)}>
          {/* Ikki tab — telefonda ham yonma-yon (ustma-ust joy yeydi). */}
          <TabsList className={cn(segmentTabsList, 'flex-row')}>
            <TabsTrigger value="statement" className={segmentTabsTrigger}>
              {t('payroll.statement.tabs.statement')}
            </TabsTrigger>
            <TabsTrigger value="terms" className={segmentTabsTrigger}>
              {t('payroll.statement.tabs.terms')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {tab === 'terms' ? (
        <AccountPlanCard
          plan={plan}
          baseRates={baseRates}
          role={statement.role}
          payout={statement.payout}
          onEdit={onEditPlan}
        />
      ) : (
      <>

      {statement.pendingWork && statement.pendingWork.orders.length > 0 ? (
        <PendingWorkCard
          pending={statement.pendingWork}
          statusLabel={(st) => (orderStatus as Record<string, string>)[st] ?? st}
          links={orderLinks}
          selfView={selfView}
        />
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--shadow-card)]">
        <div className="flex flex-col gap-3 border-b border-border/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Ro'yxat sahifasi bilan BIR XIL tanlagich; «Hammasi» — tizim
              ochilgandan beri, har oy bitta qator. */}
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <PeriodSwitcher
              value={statement.month}
              firstMonth={statement.firstMonth}
              currentMonth={statement.currentMonth}
              onChange={onMonthChange}
              fetching={isFetching}
              view={view}
            />
            {/* Tanlangan davr puli QACHON beriladi — tanlagich yonida, u
                bilan bir o'lchamdagi chip. Ilgari mayda kulrang matn edi va
                nima haqida ekani bilinmasdi. */}
            {paydayNote && paydayState && !isAllView ? (
              <span
                className={cn(
                  'inline-flex h-9 w-fit items-center gap-2 rounded-lg border px-3 text-sm font-medium',
                  paydayState === 'today' &&
                    'border-primary/25 bg-primary/10 text-primary',
                  paydayState === 'future' &&
                    'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900/60 dark:bg-sky-400/12 dark:text-sky-300',
                  paydayState === 'past' &&
                    'border-border/70 bg-muted/40 text-muted-foreground',
                )}
              >
                {paydayState === 'today' ? (
                  <HandCoins className="size-4" />
                ) : paydayState === 'future' ? (
                  <CalendarClock className="size-4" />
                ) : (
                  <CalendarCheck2 className="size-4" />
                )}
                {paydayNote}
              </span>
            ) : null}
          </div>
          {/* Filtr endi oy kartochkasini bosish bilan tanlanadi — chiplar qatori
              (ikkinchi «Hammasi» bilan) sarlavhani siqib, chalkashtirardi. */}
          {!isAllView && filter !== 'all' ? (
            // Oy tanlagichi va «Barcha oylar» bilan BIR XIL tugma (h-9,
            // rounded-lg, ramka, text-sm). Ilgari mayda yashil yorliq edi va
            // yonidagi tugmalarga o'xshamasdi. Telefonda — to'liq kenglik.
            <button
              type="button"
              onClick={() => setFilter('all')}
              aria-label={t('payroll.statement.filterClear')}
              className="flex h-9 w-full items-center gap-2 rounded-lg border border-primary/50 bg-primary/5 px-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10 sm:w-auto"
            >
              <ListFilter className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-left">
                {t('payroll.statement.filterActive', {
                  name: t(`payroll.statement.filters.${filter}`),
                })}
              </span>
              <X className="size-4 shrink-0" aria-hidden />
            </button>
          ) : null}
        </div>

        {isAllView ? (
          <MonthsTable
            months={statement.months ?? []}
            money={money}
            onOpen={onMonthChange}
          />
        ) : (
        <>
        {/* OY HISOBI — kartochkalar: oy boshida + … = oy oxirida. Ilgari bu
            kulrang tasmadagi mayda tenglama edi va ko'z unda to'xtamasdi.
            Kartochka bosilsa ro'yxat shu tur bo'yicha filtrlanadi. */}
        <div className="grid grid-cols-2 gap-2 border-b border-border/50 bg-muted/20 p-3 sm:grid-cols-3 sm:p-4 lg:grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))]">
          <MonthTile
            icon={History}
            tone="muted"
            label={isWeek ? t('payroll.statement.periodOpening') : t('payroll.statement.opening')}
            value={money(statement.opening)}
          />
          {equation.map((s) => (
            <MonthTile
              key={s.key}
              icon={TILE_ICON[s.key]}
              tone={s.key === 'penalty' ? 'red' : s.key === 'paid' ? 'violet' : s.key === 'bonus' ? 'amber' : 'emerald'}
              label={t(`payroll.statement.totals.${s.key}`)}
              value={`${s.sign} ${money(statement.totals[s.key])}`}
              active={filter === TILE_FILTER[s.key]}
              onClick={() =>
                setFilter(filter === TILE_FILTER[s.key] ? 'all' : TILE_FILTER[s.key])
              }
            />
          ))}
          {Math.abs(cancelledNet) > 0.009 ? (
            <MonthTile
              icon={Undo2}
              tone="muted"
              label={t('payroll.statement.totals.cancelled')}
              value={`${cancelledNet < 0 ? '−' : '+'} ${money(Math.abs(cancelledNet))}`}
            />
          ) : null}
          <MonthTile
            icon={Wallet}
            tone="primary"
            strong
            label={
              isWeek
                ? t('payroll.statement.periodClosing')
                : isCurrent
                  ? t('payroll.statement.now')
                  : t('payroll.statement.closing')
            }
            value={money(statement.closing)}
            onClick={filter !== 'all' ? () => setFilter('all') : undefined}
          />
        </div>

        {salary.map((b) => (
          // Oylik — kundan emas, oy bo'yicha: bitta blok, «har kuni qo'shiladi».
          <div
            key={`${b.from}-${b.to}`}
            className="flex items-start gap-3 border-b border-border/40 px-4 py-3"
          >
            <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg', ROW_TONE.salary)}>
              <CalendarDays className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{t('payroll.statement.rows.salary')}</p>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  + {money(b.amount)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                {t('payroll.statement.salaryBlock.meta', {
                  range: formatDayKeyRange(b.from, b.to, months, locale === 'en'),
                  days: b.days,
                  perDay: money(b.days > 0 ? b.amount / b.days : 0),
                  rate: money(b.rate),
                })}
              </p>
              <p className="text-xs leading-snug text-muted-foreground">
                {t('payroll.statement.salaryBlock.hint')}
              </p>
            </div>
            {/* Qatorlar bilan bir ustun: «⌄» va «⋮» joylari. */}
            <span aria-hidden className="w-5 shrink-0" />
          </div>
        ))}

        {fixedDaily.map((b) => (
          // «Har kuni» kunlik stavka — davr ichida bitta blok.
          <div
            key={`fixed-${b.from}-${b.rate}`}
            className="flex items-start gap-3 border-b border-border/40 px-4 py-3"
          >
            <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg', ROW_TONE.salary)}>
              <CalendarDays className="size-3.5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium">{t('payroll.statement.rows.daily')}</p>
                <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  + {money(b.amount)}
                </span>
              </div>
              <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
                {t('payroll.statement.fixedBlock.meta', {
                  range: formatDayKeyRange(b.from, b.to, months, locale === 'en'),
                  days: b.days,
                  rate: money(b.rate),
                })}
              </p>
            </div>
            <span aria-hidden className="w-5 shrink-0" />
          </div>
        ))}

        {days.length === 0 && salary.length === 0 && fixedDaily.length === 0 ? (
          <EmptyState
            bare
            icon={filter === 'all' ? History : ListFilter}
            title={
              filter === 'all'
                ? t(isWeek ? 'payroll.statement.emptyPeriod' : 'payroll.statement.empty')
                : t(
                    isWeek
                      ? 'payroll.statement.emptyFilteredPeriod'
                      : 'payroll.statement.emptyFiltered',
                  )
            }
            description={filter === 'all' ? t('payroll.statement.emptyHint') : undefined}
            action={
              filter !== 'all' ? (
                <Button variant="outline" size="sm" onClick={() => setFilter('all')}>
                  {t('payroll.statement.showAll')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div>
            {days.map((d, di) => (
              <section key={d.day} className={cn(di > 0 && 'border-t border-border/40')}>
                {(() => {
                  // Kun natijasi — kunning BARCHA qatorlaridan (blokka yig'ilgan
                  // «har kuni» stavka ham), aks holda «Kun oxirida» bilan zid.
                  const net = dayNet.get(d.day) ?? 0;
                  const hasNet = Math.abs(net) > 0.009;
                  const netClass = cn(
                    'font-semibold tabular-nums',
                    net > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400',
                  );
                  const netText = `${net > 0 ? '+' : '−'} ${money(Math.abs(net))}`;
                  return (
                    <div className="border-b border-border/40 bg-muted/30 px-3 py-2.5 sm:flex sm:items-baseline sm:justify-between sm:gap-3 sm:px-4">
                      <h3 className="whitespace-nowrap text-sm font-semibold">
                        {formatDate(d.day)}
                      </h3>
                      {filter === 'all' ? (
                        <>
                          {/* TELEFON — ikki ustun, yorliq ustida raqam. Bitta
                              qatorda «Kun natijasi: … | Kun oxirida: …» tor
                              ekranga sig'mas va ajratgich yangi qator boshida
                              qolib ketardi. */}
                          <dl className="mt-1.5 grid grid-cols-2 gap-3 text-xs sm:hidden">
                            <div className="min-w-0">
                              <dt className="text-muted-foreground">
                                {t('payroll.statement.dayNet')}
                              </dt>
                              <dd className={cn('mt-0.5 break-words', hasNet ? netClass : 'text-muted-foreground')}>
                                {hasNet ? netText : '—'}
                              </dd>
                            </div>
                            <div className="min-w-0">
                              <dt className="text-muted-foreground">
                                {t('payroll.statement.dayEndLabel')}
                              </dt>
                              <dd className="mt-0.5 break-words font-semibold tabular-nums text-foreground">
                                {money(d.closing)}
                              </dd>
                            </div>
                          </dl>
                          {/* KENG — bitta qator, yorliqlar bilan. */}
                          <span className="hidden items-baseline gap-x-2 text-xs tabular-nums text-muted-foreground sm:flex">
                            {hasNet ? (
                              <>
                                <span>
                                  {t('payroll.statement.dayNet')}:{' '}
                                  <span className={netClass}>{netText}</span>
                                </span>
                                <span aria-hidden className="text-muted-foreground/50">|</span>
                              </>
                            ) : null}
                            <span>{t('payroll.statement.dayEnd', { amount: money(d.closing) })}</span>
                          </span>
                        </>
                      ) : null}
                    </div>
                  );
                })()}
                <ul className="divide-y divide-border/30">
                  {d.rows.map((row, i) => {
                    const Icon = row.incentive ? Trophy : ROW_ICON[row.kind];
                    const { title, summary, details, noteSummary } = rowText(row);
                    const rowKey = row.id ?? `${d.day}-${row.kind}-${i}`;
                    // Ochiladi: ish haqi (jadval) yoki bitta izohdan ko'p ma'lumot.
                    // Amallar YASHIRIN menyuda emas — ochilgan qator pastida
                    // ko'rinadigan tugmalar. Shuning uchun amali bor qator
                    // doim ochiladi va o'ngda faqat BITTA belgi («⌄») turadi:
                    // ilgari «⌄» va «⋮» bir joyni talashib chalkashtirardi.
                    const menu = rowMenu(row);
                    const hasIncentivePanel = !!row.incentive?.dayKey;
                    // Mukofot/jarima manbasi — buyum, qayta yuvish, kim yozgan.
                    const hasAdjPanel =
                      (row.kind === 'penalty' || row.kind === 'bonus') &&
                      !row.incentive &&
                      hasAdjustmentPanel(row.detail);
                    const expandable =
                      menu.length > 0 ||
                      (row.kind === 'work' && (row.orderRefs?.length ?? 0) > 0) ||
                      hasIncentivePanel ||
                      hasAdjPanel ||
                      details.length > 1 ||
                      details.some((x) => x.value !== summary) ||
                      // Uzun izoh yopiq holda kesiladi — to'liq o'qish uchun ochiladi.
                      summary.length > 70;
                    const isOpen = expandable && openRows.has(rowKey);
                    // Tanada izohning o'zi takrorlanmaydi — u sarlavhada turadi.
                    const bodyDetails = details.filter(
                      (x) => x.value.toLowerCase() !== summary.toLowerCase(),
                    );
                    const hasBody =
                      menu.length > 0 ||
                      hasIncentivePanel ||
                      hasAdjPanel ||
                      (row.kind === 'work' ? (row.orderRefs?.length ?? 0) > 0 : bodyDetails.length > 0);
                    const effect = statementEffect(row);
                    // Qator belgilari — kengda sarlavha yonida, telefonda ostida.
                    const badgeList = [
                      row.kind === 'penalty' && row.penaltyType ? (
                        <PenaltyTypeBadge key="penalty" type={row.penaltyType} />
                      ) : null,
                      row.kind === 'expense' ? <ExpenseStatusChip key="expense" row={row} /> : null,
                      // O'z sahifasida javobsiz pul tepadagi kartada turadi.
                      row.receipt && !(selfView && row.receipt === 'waiting') ? (
                        <PayReceiptChip key="receipt" state={row.receipt} />
                      ) : null,
                      row.cancelledAt ? (
                        <span
                          key="cancelled"
                          className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                        >
                          {t('payroll.statement.cancelledBadge', {
                            date: formatDate(row.cancelledAt),
                          })}
                        </span>
                      ) : null,
                    ].filter(Boolean);
                    const badges = badgeList.length ? <>{badgeList}</> : null;
                    return (
                      <li
                        key={row.id ?? `${row.kind}-${i}`}
                        aria-expanded={expandable ? isOpen : undefined}
                        // Ochiq qator JOYIDA ochiladi: tepasi sarlavha (bosilsa
                        // yopiladi), ostida to'liq kenglikda tana — alohida
                        // karta emas (foydalanuvchi: «card qilib qisma»).
                      >
                      <div>
                      <div
                        className={cn(
                          // Telefonda qator bir necha satr — belgi tepada turadi.
                          'flex items-start gap-3 px-3 py-3 sm:items-center sm:px-4',
                          expandable && 'cursor-pointer transition-colors',
                          expandable && !isOpen && 'hover:bg-primary/[0.035]',
                          isOpen && 'bg-primary/[0.035]',
                        )}
                        onClick={expandable ? () => toggleRow(rowKey) : undefined}
                      >
                        <span
                          className={cn(
                            'flex size-7 shrink-0 items-center justify-center rounded-lg',
                            ROW_TONE[row.kind],
                          )}
                        >
                          <Icon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          {/* Telefonda summa SARLAVHA qatorida (o'ngda), izoh esa
                              to'liq kenglikda — o'ng ustun tor ekranda izohni
                              «Yuvish kimyosi uch…» qilib kesardi. */}
                          <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <p className="text-sm font-medium">{title}</p>
                            {badges ? <span className="hidden sm:contents">{badges}</span> : null}
                          </div>
                          <span className="flex shrink-0 items-center gap-1 sm:hidden">
                            <RowAmount row={row} effect={effect} />
                            <RowTrail expandable={expandable} isOpen={isOpen} />
                          </span>
                          </div>
                          {/* Telefonda belgilar O'Z qatorida: sarlavha yonidagi
                              tor joyda «Qisman · 55 000 so'm q…» bo'lib qirqilardi. */}
                          {badges ? (
                            <div className="mt-1 flex flex-wrap gap-1.5 sm:hidden">{badges}</div>
                          ) : null}
                          {/* Sarlavha ochilganda O'ZGARMAYDI — izoh yo'qolsa qator
                              sakrab, ikonka bilan nom bir chiziqdan chiqib ketardi.
                              Takrorlanmaslik uchun izoh tanadan chiqariladi. */}
                          {summary ? (
                            <p
                              className={cn(
                                'mt-0.5 text-xs leading-snug text-muted-foreground',
                                // Telefonda izoh HAR DOIM to'liq (o'raladi): bitta
                                // qatorga qirqilsa oxirigacha o'qib bo'lmasdi.
                                // Kengda — bitta qator, ochilganda to'liq.
                                isOpen ? 'break-words' : 'break-words sm:truncate',
                              )}
                            >
                              {noteSummary ? <NoteText>{summary}</NoteText> : summary}
                            </p>
                          ) : null}

                        </div>

                        {/* Summa — QATOR o'rtasida (ikkala matn qatoriga
                            nisbatan), sarlavha bilan bir chiziqda emas: izohli
                            qatorda u tepaga yopishib turardi. */}
                        <RowAmount row={row} effect={effect} className="hidden sm:inline" />
                        {/* O'ng chetda BITTA ustun: amallar bo'lsa «⋮» (ochish
                            ham shu menyuda), aks holda «⌄». Ilgari «⌄» va «⋮»
                            ikki ustunda turardi va bir-biriga tekis emas edi. */}
                        <RowTrail
                          expandable={expandable}
                          isOpen={isOpen}
                          className="hidden sm:flex"
                        />
                      </div>
                      {isOpen && hasBody ? (
                        // TANA — sarlavhadan chiziq bilan ajratilgan.
                        <div className="border-t border-dashed border-border/60 bg-primary/[0.035] px-3 py-3 sm:px-4">
                          <div>
                          {isOpen && row.kind !== 'work' && bodyDetails.length > 0 ? (
                            // Tafsilot — ketma-ket qatorlar: ikonka · yorliq · qiymat.
                            // Ikonka ustuni sarlavha ikonkasi kengligida (w-7), ya'ni
                            // ikonkalar uning ostida, yorliqlar esa nom ostida turadi.
                            // Yorliq ustuni bir xil kenglikda — qiymatlar bitta tekis
                            // ustunda; qiymat oddiy vaznda (sarlavhadan «og'ir» emas).
                            <dl className="grid grid-cols-[1.75rem_minmax(5.5rem,max-content)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5 text-sm">
                              {bodyDetails.map((x) => {
                                const DIcon = DETAIL_ICON[x.key];
                                return (
                                  <Fragment key={x.key}>
                                    <DIcon
                                      className="size-4 self-center justify-self-center text-muted-foreground/80"
                                      aria-hidden
                                    />
                                    <dt className="text-muted-foreground">{x.label}</dt>
                                    <dd className="break-words text-foreground">{x.value}</dd>
                                  </Fragment>
                                );
                              })}
                            </dl>
                          ) : null}

                          {row.kind === 'work' && isOpen ? (
                            // Ochilganda HAMMA tafsilot shu yerda — alohida oyna kerak emas.
                            <WorkOrderCards orders={row.orderRefs ?? []} links={orderLinks} />
                          ) : null}

                          {hasAdjPanel && isOpen && row.detail ? (
                            <div className={cn(bodyDetails.length > 0 && 'mt-3')}>
                              <AdjustmentRowPanel
                                detail={row.detail}
                                amount={row.amount}
                                links={orderLinks}
                              />
                            </div>
                          ) : null}

                          {hasIncentivePanel && isOpen && row.incentive ? (
                            // Rag'bat: jamoa natijasi, formula, shu kuni yuvganlari.
                            <IncentiveRowPanel detail={row.incentive} links={orderLinks} />
                          ) : null}

                          {menu.length > 0 ? (
                            // AMALLAR — ko'rinadigan tugmalar, tafsilot ostida.
                            // Xavfli amal (o'chirish, bekor qilish) qizil va oxirida.
                            // Telefonda — to'liq kenglik: bitta bo'lsa butun
                            // qator, ikkita bo'lsa yonma-yon teng (barmoq uchun
                            // katta). Kengda — ixcham, panel chetidan (chap).
                            <div
                              className={cn(
                                'grid gap-2 sm:flex sm:flex-wrap',
                                menu.length > 1 ? 'grid-cols-2' : 'grid-cols-1',
                                (bodyDetails.length > 0 || row.kind === 'work' || hasIncentivePanel || hasAdjPanel) &&
                                  'mt-3 border-t border-border/50 pt-3',
                              )}
                            >
                              {[...menu]
                                .sort((a, b) => Number(!!a.danger) - Number(!!b.danger))
                                .map((item) => (
                                  <Button
                                    key={item.key}
                                    size="sm"
                                    variant="outline"
                                    className={cn(
                                      'h-10 w-full justify-center gap-1.5 px-3 text-sm sm:h-8 sm:w-auto sm:text-xs',
                                      item.danger
                                        ? 'border-red-500/30 text-red-600 hover:bg-red-500/5 hover:text-red-600 dark:text-red-400'
                                        : 'border-primary/30 text-primary hover:bg-primary/5 hover:text-primary',
                                    )}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      item.run();
                                    }}
                                  >
                                    <item.icon className="size-3.5" />
                                    {item.label}
                                  </Button>
                                ))}
                            </div>
                          ) : null}
                          </div>
                        </div>
                      ) : null}
                      </div>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
        </>
        )}
      </div>
      </>
      )}
    </div>
  );
}

type DetailKey =
  | 'type'
  | 'note'
  | 'by'
  | 'reason'
  | 'category'
  | 'status'
  | 'original'
  | 'cancelledBy'
  | 'payment';

const DETAIL_ICON: Record<DetailKey, ComponentType<{ className?: string }>> = {
  type: Tag,
  note: MessageSquareText,
  by: UserRound,
  reason: CircleAlert,
  category: FolderOpen,
  status: CircleCheck,
  original: FileText,
  cancelledBy: UserX,
  payment: Banknote,
};

const TILE_ICON = {
  salary: CalendarDays,
  earned: Briefcase,
  bonus: Gift,
  penalty: TriangleAlert,
  expenses: ReceiptText,
  paid: HandCoins,
} as const;

/** Oy kartochkasi qaysi filtrni yoqadi (oklad va ish haqi — «Ish»). */
const TILE_FILTER: Record<keyof typeof TILE_ICON, StatementFilter> = {
  salary: 'work',
  earned: 'work',
  bonus: 'bonus',
  penalty: 'penalty',
  expenses: 'expense',
  paid: 'payout',
};

const TILE_TONE = {
  muted: 'bg-muted text-muted-foreground',
  emerald: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  amber: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  red: 'bg-red-500/15 text-red-600 dark:text-red-400',
  violet: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
  primary: 'bg-primary/15 text-primary',
} as const;

function MonthTile({
  icon: Icon,
  tone,
  label,
  value,
  strong = false,
  active = false,
  onClick,
}: {
  icon: ComponentType<{ className?: string }>;
  tone: keyof typeof TILE_TONE;
  label: string;
  value: string;
  strong?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col gap-2 rounded-xl border bg-card px-2.5 py-2.5 text-left sm:px-3 transition-colors',
        strong ? 'border-primary/35 bg-primary/5' : 'border-border/60',
        onClick && 'hover:border-primary/40 hover:bg-primary/5',
        active && 'border-primary ring-1 ring-primary/40',
      )}
    >
      <span className="flex items-center gap-1.5">
        <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-md', TILE_TONE[tone])}>
          <Icon className="size-3.5" />
        </span>
        {/* Ikki qatorgacha — «XARAJAT QAYTARILADI» tor kartochkada
            «QAYTARILAI» bo'lib qirqilardi. */}
        <span className="line-clamp-2 text-[11px] font-medium uppercase leading-tight tracking-wide text-muted-foreground">
          {label}
        </span>
      </span>
      <span
        className={cn(
          // Kesilmaydi: «−8 781 6…» — noto'g'ri raqam. Telefonda ixchamroq.
          'break-words tabular-nums tracking-tight sm:tracking-normal',
          strong ? 'text-sm font-bold text-primary sm:text-base' : 'text-sm font-semibold',
          tone === 'red' && 'text-red-600 dark:text-red-400',
        )}
      >
        {value}
      </span>
    </Tag>
  );
}

/**
 * Ish qatori tarkibi: kunlik haq va har bir yopilgan buyurtmada NIMA
 * qilingan — «#2 · Yuvish: Gilam yuvish 12 m² … 15 000». Ilgari faqat
 * «Ish · 18 m² · 2 dona» turardi va xodim yuvdimi, qadoqladimi — bilinmasdi.
 */
/**
 * Ish haqi qatori ostidagi buyurtmalar — qilingan ish va summa:
 * «#2 · Yuvish: Gilam yuvish 6 m² … 15 000». Tafsilot — «Batafsil» tugmasida.
 */
/**
 * «Yakunlanishi kutilmoqda» — qilingan, lekin buyurtmasi hali yopilmagan ish.
 * Qoldiqqa KIRMAYDI (taxminiy): haq buyurtma yopilgan kuni tushadi. Ilgari
 * bu ish umuman ko'rinmasdi va xodim «bugun ishladim, hisobda yo'q» derdi.
 */
function PendingWorkCard({
  pending,
  statusLabel,
  links,
  selfView,
}: {
  pending: NonNullable<AccountStatement['pendingWork']>;
  statusLabel: (status: string) => string;
  links: boolean;
  selfView: boolean;
}) {
  const { t } = useTranslation();
  // Yig'ilgan: sarlavha — son va taxminiy summa; ochilganda — jadval
  // (ish haqi qatori bilan bir xil). Ilgari uzun qatorlar sahifani to'ldirib,
  // tafsilot uchun yana oyna ochish kerak edi.
  const [open, setOpen] = useState(false);
  const count = pending.orders.length;
  return (
    // Oddiy karta (hisob kartalari bilan bir xil), sariq faqat ikonkada va
    // chipda: qilingan ish — normal holat, ogohlantirish emas. Ilgari uzuq
    // sariq ramka va bir satrga tiqilgan uzun izoh uni muammo qilib ko'rsatardi.
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(
          'flex w-full items-center gap-3 px-3 py-3.5 text-left transition-colors sm:px-4',
          open ? 'bg-muted/30' : 'hover:bg-muted/30',
        )}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300 sm:size-10">
          <Hourglass className="size-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">{t('payroll.statement.pending.title')}</span>
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
              {t('payroll.statement.pending.orders', { count })}
            </span>
          </span>
          {/* Telefonda summa yonda tursa, izohga joy qolmay kesilardi. */}
          <span className="mt-0.5 block text-base font-semibold tabular-nums sm:hidden">
            ≈ {money(pending.total)}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground sm:truncate">
            {selfView
              ? t('payroll.statement.pending.subtitleSelf')
              : t('payroll.statement.pending.subtitle')}
          </span>
        </span>
        <span className="hidden shrink-0 flex-col items-end sm:flex">
          <span className="text-base font-semibold tabular-nums text-foreground">
            ≈ {money(pending.total)}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {t('payroll.statement.pending.amountNote')}
          </span>
        </span>
        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      {open ? (
        // To'liq izoh — faqat ochilganda: yopiq sarlavhada u bitta satrga
        // tiqilib, asosiy ma'lumotni (son va summa) ko'mib tashlardi.
        <div className="space-y-2 border-t border-border/50 p-2 sm:p-3">
          <InfoCallout tone="warning" icon={Info}>
            {selfView ? t('payroll.statement.pending.hintSelf') : t('payroll.statement.pending.hint')}
          </InfoCallout>
          <WorkOrderCards
            orders={pending.orders}
            links={links}
            statusLabel={statusLabel}
            footerLabel={t('payroll.statement.pending.count', { count })}
          />
        </div>
      ) : null}
    </div>
  );
}

/**
 * «Hammasi» — tizim ochilgandan beri har oy bitta qator, yangisi tepada.
 * Ustunlar ro'yxat sahifasi bilan BIR XIL (`periodColumns`): oy boshi +
 * ishlab topdi + mukofot − jarima + xarajat − berildi = oy oxiri, va har
 * oyning oxiri keyingisining boshi. Oy bosilsa — o'sha oyning kunlari.
 */
function MonthsTable({
  months,
  money,
  onOpen,
}: {
  months: PeriodMonth[];
  money: (v: number) => string;
  onOpen: (month: string) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useFormatDate();
  const rows = months.map((m) => ({ month: m.month, c: periodColumns(m) }));
  const withExpenses = rows.some((r) => r.c.expenses > 0.009);
  const total = sumColumns(rows.map((r) => r.c));
  const cell = (v: number, sign?: '+' | '−') =>
    Math.abs(v) < 0.01 ? '—' : `${sign && v > 0 ? `${sign} ` : sign && v < 0 ? (sign === '+' ? '− ' : '+ ') : ''}${money(Math.abs(v))}`;
  const head = 'px-3 py-2 text-right text-xs font-medium text-muted-foreground';
  const num = 'px-3 py-2.5 text-right tabular-nums whitespace-nowrap';
  return (
    <div>
      <div className="border-b border-border/50 bg-muted/20 px-4 py-3">
        <p className="text-sm font-medium">{t('payroll.statement.months.title')}</p>
        <p className="text-xs text-muted-foreground">{t('payroll.statement.months.hint')}</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border/50">
              <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">
                {t('payroll.statement.months.month')}
              </th>
              <th className={head}>{t('payroll.accounts.period.opening')}</th>
              <th className={head}>{t('payroll.accounts.period.earned')}</th>
              <th className={head}>{t('payroll.accounts.period.bonus')}</th>
              <th className={head}>{t('payroll.accounts.period.penalty')}</th>
              {withExpenses ? <th className={head}>{t('payroll.accounts.period.expenses')}</th> : null}
              <th className={head}>{t('payroll.accounts.period.paid')}</th>
              <th className={cn(head, 'pr-4')}>{t('payroll.accounts.period.closing')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ month, c }) => {
              const [y, m] = month.split('-').map(Number);
              return (
                <tr
                  key={month}
                  onClick={() => onOpen(month)}
                  className="cursor-pointer border-b border-border/30 transition-colors hover:bg-muted/30"
                >
                  <td className="px-4 py-2.5 font-medium text-primary">
                    {formatMonthYear(y!, m! - 1, locale)}
                  </td>
                  <td className={cn(num, 'text-muted-foreground')}>{cell(c.opening)}</td>
                  <td className={num}>{cell(c.earned, '+')}</td>
                  <td className={cn(num, 'text-emerald-700 dark:text-emerald-400')}>{cell(c.bonus, '+')}</td>
                  <td className={cn(num, 'text-red-600 dark:text-red-400')}>{cell(c.penalty, '−')}</td>
                  {withExpenses ? <td className={num}>{cell(c.expenses, '+')}</td> : null}
                  <td className={cn(num, 'text-muted-foreground')}>{cell(c.paid, '−')}</td>
                  <td className={cn(num, 'pr-4 font-semibold')}>{money(c.closing)}</td>
                </tr>
              );
            })}
            {rows.length > 1 ? (
              <tr className="bg-muted/30 font-medium">
                <td className="px-4 py-2.5">{t('payroll.statement.months.total')}</td>
                <td className={num} />
                <td className={num}>{cell(total.earned, '+')}</td>
                <td className={num}>{cell(total.bonus, '+')}</td>
                <td className={num}>{cell(total.penalty, '−')}</td>
                {withExpenses ? <td className={num}>{cell(total.expenses, '+')}</td> : null}
                <td className={num}>{cell(total.paid, '−')}</td>
                <td className={cn(num, 'pr-4 font-semibold')}>{money(rows[0]!.c.closing)}</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const HERO_TONE = {
  amber: 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  sky: 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  primary: 'bg-primary/15 text-primary',
} as const;

/** Tepadagi kartochka: ikonka + yorliq, ostida qiymat (maosh turi, jadval, keyingi to'lov). */
function HeroFact({
  icon: Icon,
  tone,
  label,
  action,
  accent = false,
  onClick,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  tone: keyof typeof HERO_TONE;
  label: string;
  action?: ReactNode;
  accent?: boolean;
  /** Bosiladigan karta (masalan tarif → «Tarif» tabi). */
  onClick?: () => void;
  children: ReactNode;
}) {
  const Root = onClick ? 'button' : 'div';
  // QATOR, karta emas: o'ng ustun ikki teng qatorga bo'linadi (belgi |
  // yorliq + qiymat | ›). Ilgari har fakt alohida baland karta edi va
  // chap ustun balandligiga cho'zilib, ichi bo'sh qolardi.
  return (
    <Root
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'group flex min-w-0 flex-1 items-center gap-3.5 px-5 py-4 text-left',
        onClick &&
          'transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none',
      )}
    >
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', HERO_TONE[tone])}>
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        <div className={cn('mt-1 min-w-0', accent && '[&_.hero-value]:text-primary')}>
          {children}
        </div>
      </div>
      {action ??
        (onClick ? (
          <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5" />
        ) : null)}
    </Root>
  );
}


/** «Har hafta | yakshanba» → «Har hafta · yakshanba» (bitta so'nik qator). */
function scheduleLine(text: string): string {
  const { head, rest } = scheduleHeadlineParts(text);
  return joinLabels([head, rest]);
}


/**
 * Cho'ntak xarajatining HOLATI — sarlavha yonida, jarima turi kabi.
 * Ilgari qaytarilgan va qaytarilmagan xarajat qatori bir xil ko'rinardi:
 * holat faqat qator ochilganda, tafsilot ichida bilinardi.
 */
function ExpenseStatusChip({ row }: { row: StatementRow }) {
  const { t } = useTranslation();
  const due = row.remainingDue ?? 0;
  const total = Math.abs(row.amount ?? 0);
  const state = due <= 0.009 ? 'done' : total > 0 && due < total - 0.009 ? 'partial' : 'due';
  return (
    <span
      className={cn(
        'max-w-full truncate rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
        state === 'done'
          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          : 'bg-amber-500/10 text-amber-800 dark:text-amber-300',
      )}
    >
      {state === 'partial'
        ? t('payroll.statement.expenseChip.partial', { amount: formatMoney(due) })
        : t(`payroll.statement.expenseChip.${state}`)}
    </span>
  );
}

/** Qator summasi — kengda o'ng ustunda, telefonda sarlavha qatorida. */
function RowAmount({
  row,
  effect,
  className,
}: {
  row: StatementRow;
  effect: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums',
        row.kind === 'penalty' && 'text-red-600 dark:text-red-400',
        effect > 0 && 'text-emerald-700 dark:text-emerald-400',
        // Bekor qilingan asl yozuv o'z kunida qoladi — hisobga kirgan,
        // lekin keyin qaytarilgan.
        row.cancelledAt && 'line-through opacity-60',
        className,
      )}
    >
      {row.kind === 'bonus' && row.paidOut
        ? money(row.amount)
        : `${effect < 0 ? '−' : '+'} ${money(Math.abs(effect))}`}
    </span>
  );
}

/**
 * Qatorning o'ng cheti — faqat «⌄» (ochiladigan qatorda). Amallar ochilgan
 * qator ichida ko'rinadigan tugmalar, shuning uchun bu yerda boshqa belgi
 * yo'q. Joyi har doim band — summalar bir chiziqda.
 */
function RowTrail({
  expandable,
  isOpen,
  className,
}: {
  expandable: boolean;
  isOpen: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('flex w-5 shrink-0 items-center justify-center', className)}
    >
      {expandable ? (
        <ChevronDown
          className={cn(
            'size-4 text-muted-foreground transition-transform',
            isOpen && 'rotate-180',
          )}
        />
      ) : null}
    </span>
  );
}
