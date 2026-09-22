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

export interface AccountStatement {
  month: string;
  opening: number;
  closing: number;
  totals: {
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
  };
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
  const { month } = input;
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;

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
    running = roundMoney(running + rows.reduce((s, e) => s + statementEffect(e), 0));
    return { day, rows, closing: running };
  });

  const sum = (kinds: StatementEventKind[], pick = (e: StatementEvent) => e.amount) =>
    roundMoney(
      inMonth.filter((e) => kinds.includes(e.kind)).reduce((s, e) => s + pick(e), 0),
    );

  return {
    month,
    opening,
    closing: running,
    totals: {
      earned: sum(['work', 'adjustment']),
      salary: sum(['salary', 'daily']),
      bonus: sum(['bonus']),
      penalty: sum(['penalty']),
      expenses: sum(['expense']),
      // Naqd berilgan mukofot ham «berildi» — kassadan chiqqan pul.
      paid: roundMoney(
        sum(['payout']) +
          inMonth
            .filter((e) => e.kind === 'bonus' && e.paidOut)
            .reduce((s, e) => s + e.amount, 0),
      ),
      cancelled: roundMoney(
        inMonth
          .filter((e) => e.kind === 'cancellation')
          .reduce((s, e) => s + statementEffect(e), 0),
      ),
    },
    days: days.reverse(),
  };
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
    const last = events[events.length - 1]!;
    return [
      ...events.slice(0, -1),
      { ...last, amount: roundMoney(last.amount + diff) },
    ];
  }
  return [...events, { kind: 'adjustment', day, amount: diff, reason }];
}
