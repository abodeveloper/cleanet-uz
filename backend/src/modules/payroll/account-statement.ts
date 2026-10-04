import { roundMoney } from '../../common/utils/money.util';

/**
 * Xodim hisobi — OYLIK KO'CHIRMA (bank ko'chirmasi modeli).
 *
 * Nega ko'chirma: ilgari hisob sahifasida bitta narsa uch xil ko'rinishda
 * turardi — hamma vaqt uchun jamlangan kvitansiya, to'rtta tab va
 * buxgalteriya turlari bilan jurnal («Avans», «Hisob-kitob», «Mukofot
 * berildi», «Ish haqi yopildi»…). Jamlangan summalar vaqt o'tgan sari
 * tekshirib bo'lmaydigan bo'lib o'sar, kunlik ish esa jurnalda umuman
 * ko'rinmasdi — qoldiq har kuni o'sardi-yu, NEGA o'sgani hech qayerda
 * yozilmasdi. Foydalanuvchi buni «hamma narsa chalkashib ketyapti» deb
 * ko'rsatgan.
 *
 * Model (Uber/Wolt daromad ekrani va bank ko'chirmasi): tepada bitta
 * raqam, ostida oy bo'yicha KUNMA-KUN ro'yxat — har qator yo «+» (ish,
 * mukofot, qaytariladigan xarajat) yo «−» (jarima, berilgan pul). Avans
 * alohida tushuncha emas: qoldiqdan ko'p berilsa, qoldiq minusga o'tadi.
 *
 * INVARIANT (guard: `account-statement.spec.ts`):
 *   opening + Σ(oy qatorlari) = closing,
 *   joriy oyda closing = xodim qoldig'i (`balance`) — so'mma-so'm.
 * Buning uchun opening TO'G'RIDAN hisoblanmaydi: u
 * `balance − Σ(oy boshidan keyingi barcha qatorlar)` — shunda ko'chirma
 * hech qachon qoldiqdan ajralib ketmaydi.
 */

export type StatementEventKind =
  /** Kunlik ish: bajarilgan ish + kunlik tarif (kun bo'yicha). */
  | 'work'
  /** Oylik oklad ulushi (ekranda oy boshida bitta blok). */
  | 'salary'
  /** Kunlik maosh — ishlagan kun uchun (buyurtmadan emas). */
  | 'daily'
  /** Hisob-kitob farqi: muhrlangan varaqa yoki eski jarima qoldig'i. */
  | 'adjustment'
  | 'bonus'
  | 'penalty'
  /** Xodim o'z pulidan to'lagan xarajat — unga qaytariladi. */
  | 'expense'
  /** Qo'lga berilgan pul (avans, hisob-kitob, xarajat qaytarish). */
  | 'payout'
  /**
   * Mukofot/jarima BEKOR QILINDI (storno) — bekor qilingan kunda. Asl yozuv
   * o'z kunida qoladi; bu qator uning ta'sirini teskarisiga qaytaradi.
   * Yo'nalish `of` dan: jarima bekor — «+», mukofot bekor — «−».
   */
  | 'cancellation';

export interface StatementEvent {
  kind: StatementEventKind;
  /** Biznes kuni `YYYY-MM-DD`. */
  day: string;
  /** Har doim MUSBAT; yo'nalish `kind` (va `paidOut`) dan. */
  amount: number;
  /**
   * Faqat mukofotda: yozilishi bilan naqd berilgan — qoldiqqa ta'siri 0.
   * Ilgari u ikki qator edi (mukofot + «Mukofot berildi») va bir-birini
   * bekor qilib, jurnalni ikki barobar shovqinli qilardi.
   */
  paidOut?: boolean;
  /** Qator tafsiloti (UI uchun) — builder unga tegmaydi. */
  [key: string]: unknown;
}

export interface StatementDay {
  day: string;
  rows: StatementEvent[];
  /** Kun oxiridagi qoldiq. */
  closing: number;
}

export interface StatementTotals {
  /** Ish haqi (bajarilgan ish, kunlik tarif, tuzatish) — oyliksiz. */
  earned: number;
  /** Asosiy maosh (oylik ulushlari + kunlik maosh) — ishdan emas, KUNDAN. */
  salary: number;
  bonus: number;
  penalty: number;
  expenses: number;
  paid: number;
  /** Bekor qilishlarning qoldiqqa ta'siri (belgili). */
  cancelled: number;
  /** Shu davrda bekor qilingan mukofotlar (musbat) — ekranda mukofotdan ayriladi. */
  cancelledBonus: number;
  /** Shu davrda bekor qilingan jarimalar (musbat) — ekranda jarimadan ayriladi. */
  cancelledPenalty: number;
}

/**
 * Davr xulosasi — ro'yxat qatori va «Hammasi» jadvali uchun.
 * `opening + salary + earned + bonus − penalty + expenses − paid + cancelled
 * = closing` — so'mma-so'm (guard: `account-statement.spec.ts`).
 */
export interface PeriodSummary {
  opening: number;
  closing: number;
  totals: StatementTotals;
}

export interface AccountStatement extends PeriodSummary {
  month: string;
  /** Eng yangi kun tepada. */
  days: StatementDay[];
}

/** Qatorning qoldiqqa ta'siri (belgili). */
export function statementEffect(e: StatementEvent): number {
  switch (e.kind) {
    case 'penalty':
    case 'payout':
      return -e.amount;
    case 'bonus':
      return e.paidOut ? 0 : e.amount;
    case 'adjustment':
      // Farq ikki tomonga ham bo'lishi mumkin — `amount` belgili keladi.
      return e.amount;
    case 'cancellation':
      return e.of === 'penalty' ? e.amount : -e.amount;
    default:
      return e.amount;
  }
}

const KIND_ORDER: Record<StatementEventKind, number> = {
  daily: 0,
  work: 1,
  salary: 1,
  adjustment: 2,
  bonus: 3,
  expense: 4,
  penalty: 5,
  payout: 6,
  cancellation: 7,
};

export function buildAccountStatement(input: {
  /** Xodimning HOZIRGI qoldig'i. */
  balance: number;
  /** `YYYY-MM`. */
  month: string;
  /** Oy boshidan KEYINGI (shu oy va undan keyingi) barcha qatorlar. */
  events: StatementEvent[];
}): AccountStatement {
  return buildStatementRange({
    balance: input.balance,
    key: input.month,
    from: `${input.month}-01`,
    to: `${input.month}-31`,
    events: input.events,
  });
}

/**
 * Ixtiyoriy `[from, to]` kunlar oralig'ining ko'chirmasi — oy ham, haftalik
 * TO'LOV DAVRI ham (`weeklyPeriodContaining`). Formula bitta: davr boshi
 * qoldiqdan ORQAGA hisoblanadi, ya'ni `opening + qatorlar = closing` va
 * joriy davrda `closing = qoldiq` so'mma-so'm.
 */
export function buildStatementRange(input: {
  balance: number;
  /** Javobdagi `month` maydoni — `YYYY-MM` yoki davr boshi `YYYY-MM-DD`. */
  key: string;
  from: string;
  to: string;
  events: StatementEvent[];
}): AccountStatement {
  const month = input.key;
  const monthStart = input.from;
  const monthEnd = input.to;

  const after = input.events.filter((e) => e.day >= monthStart);
  const opening = roundMoney(
    input.balance - after.reduce((s, e) => s + statementEffect(e), 0),
  );

  const inMonth = after.filter((e) => e.day <= monthEnd);
  const byDay = new Map<string, StatementEvent[]>();
  for (const e of inMonth) {
    const list = byDay.get(e.day) ?? [];
    list.push(e);
    byDay.set(e.day, list);
  }

  let running = opening;
  const ascending = [...byDay.keys()].sort();
  const days: StatementDay[] = ascending.map((day) => {
    const rows = byDay
      .get(day)!
      .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind]);
    running = roundMoney(
      running + rows.reduce((s, e) => s + statementEffect(e), 0),
    );
    return { day, rows, closing: running };
  });

  return {
    month,
    opening,
    closing: running,
    totals: periodTotals(inMonth),
    days: days.reverse(),
  };
}

/** Davr ichidagi qatorlar jami — ko'chirma, ro'yxat va oylar jadvali uchun BITTA. */
export function periodTotals(events: StatementEvent[]): StatementTotals {
  const sum = (kinds: StatementEventKind[]) =>
    roundMoney(
      events
        .filter((e) => kinds.includes(e.kind))
        .reduce((s, e) => s + e.amount, 0),
    );
  const cancelledOf = (of: 'bonus' | 'penalty') =>
    roundMoney(
      events
        .filter((e) => e.kind === 'cancellation' && e.of === of)
        .reduce((s, e) => s + e.amount, 0),
    );
  const cancelledBonus = cancelledOf('bonus');
  const cancelledPenalty = cancelledOf('penalty');
  return {
    earned: sum(['work', 'adjustment']),
    salary: sum(['salary', 'daily']),
    bonus: sum(['bonus']),
    penalty: sum(['penalty']),
    expenses: sum(['expense']),
    // Naqd berilgan mukofot ham «berildi» — kassadan chiqqan pul.
    paid: roundMoney(
      sum(['payout']) +
        events
          .filter((e) => e.kind === 'bonus' && e.paidOut)
          .reduce((s, e) => s + e.amount, 0),
    ),
    cancelled: roundMoney(cancelledPenalty - cancelledBonus),
    cancelledBonus,
    cancelledPenalty,
  };
}

/**
 * `[from, to]` kunlar oralig'ining xulosasi. Oy boshi ko'chirmadagi kabi
 * qoldiqdan ORQAGA hisoblanadi (`balance − Σ(from dan keyingi hammasi)`),
 * shuning uchun ro'yxatdagi sentabr qatori xodim sahifasidagi sentabr bilan
 * so'mma-so'm teng. `from = null` — boshidan (tizim ochilgandan beri).
 */
export function summarizePeriod(
  balance: number,
  events: StatementEvent[],
  from: string | null,
  to: string,
): PeriodSummary {
  const after = from ? events.filter((e) => e.day >= from) : events;
  const opening = roundMoney(
    balance - after.reduce((s, e) => s + statementEffect(e), 0),
  );
  const inside = after.filter((e) => e.day <= to);
  return {
    opening,
    closing: roundMoney(
      opening + inside.reduce((s, e) => s + statementEffect(e), 0),
    ),
    totals: periodTotals(inside),
  };
}

/** Oy qo'shish (`YYYY-MM`). */
export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * «Hammasi» — tizim ochilgandan beri har oy bitta qator (eng yangisi
 * tepada). Har oyning oxiri keyingisining boshiga AYNAN teng.
 */
export function summarizeMonths(
  balance: number,
  events: StatementEvent[],
  firstMonth: string,
  lastMonth: string,
): Array<PeriodSummary & { month: string }> {
  const out: Array<PeriodSummary & { month: string }> = [];
  for (let m = lastMonth; m >= firstMonth; m = shiftMonthKey(m, -1)) {
    out.push({
      month: m,
      ...summarizePeriod(balance, events, `${m}-01`, `${m}-31`),
    });
  }
  return out;
}

/** Mukofot/jarima, berilgan pul va xodim xarajati — hodisaga aylantirish uchun xom shakl. */
export interface LedgerInput {
  adjustments: Array<{
    id: string;
    isBonus: boolean;
    amount: number;
    day: string;
    /** Naqd berilgan mukofot — to'lov shu yozuv ichida. */
    employeePaymentId: string | null;
    cancelledDay: string | null;
  }>;
  payments: Array<{ id: string; day: string; amount: number }>;
  expenses: Array<{ id: string; day: string; amount: number }>;
}

/**
 * Pul harakatlarini ko'chirma qatorlariga aylantiradi — hisob sahifasi ham,
 * ro'yxat ham SHU funksiyadan (ikki joyda yozilsa naqd mukofot yoki bekor
 * qilish qoidasi ajralib ketardi). `extra` — faqat ekran tafsiloti
 * (izoh, kim, tugma), yig'indiga ta'sir qilmaydi.
 */
export function ledgerEvents(
  input: LedgerInput,
  extra: {
    adjustment?: (id: string) => Record<string, unknown>;
    cancellation?: (id: string) => Record<string, unknown>;
    payment?: (id: string) => Record<string, unknown>;
    expense?: (id: string) => Record<string, unknown>;
  } = {},
): StatementEvent[] {
  const out: StatementEvent[] = [];
  const bonusPayoutIds = new Set(
    input.adjustments
      .map((a) => a.employeePaymentId)
      .filter((id): id is string => !!id),
  );
  for (const a of input.adjustments) {
    out.push({
      ...extra.adjustment?.(a.id),
      kind: a.isBonus ? 'bonus' : 'penalty',
      day: a.day,
      amount: a.amount,
      id: a.id,
      paidOut: a.isBonus && !!a.employeePaymentId,
    });
    if (a.cancelledDay) {
      // Asl yozuv o'z kunida qoladi, qoldiqqa esa BEKOR QILINGAN kunda
      // qaytadi — o'tgan oy ko'chirmasi o'zgarmaydi.
      out.push({
        ...extra.cancellation?.(a.id),
        kind: 'cancellation',
        of: a.isBonus ? 'bonus' : 'penalty',
        day: a.cancelledDay,
        amount: a.amount,
        id: `${a.id}:cancel`,
      });
    }
  }
  for (const p of input.payments) {
    // Naqd mukofotning to'lovi mukofot qatorining ichida (`paidOut`).
    if (bonusPayoutIds.has(p.id)) continue;
    out.push({
      ...extra.payment?.(p.id),
      kind: 'payout',
      day: p.day,
      amount: p.amount,
      id: p.id,
    });
  }
  for (const e of input.expenses) {
    out.push({
      ...extra.expense?.(e.id),
      kind: 'expense',
      day: e.day,
      amount: e.amount,
      id: e.id,
    });
  }
  return out;
}

/**
 * Hisoblangan qatorlar yig'indisi haqiqiy summadan farq qilsa (yaxlitlash,
 * eski jarima, muhrlangan varaqa) — farq alohida qator bo'lib qo'shiladi.
 * Aks holda ko'chirma qoldiqdan jimgina ajralib ketardi. 1 so'mdan kichik
 * farq oxirgi qatorga qo'shiladi: «Tuzatish: 0,4 so'm» shovqin.
 */
export function reconcileEvents(
  events: StatementEvent[],
  target: number,
  day: string,
  reason: 'sealed' | 'other',
): StatementEvent[] {
  const total = events.reduce((s, e) => s + statementEffect(e), 0);
  const diff = roundMoney(target - total);
  if (Math.abs(diff) < 0.005) return events;
  if (Math.abs(diff) < 1 && events.length > 0) {
    const last = events[events.length - 1];
    return [
      ...events.slice(0, -1),
      { ...last, amount: roundMoney(last.amount + diff) },
    ];
  }
  return [...events, { kind: 'adjustment', day, amount: diff, reason }];
}
