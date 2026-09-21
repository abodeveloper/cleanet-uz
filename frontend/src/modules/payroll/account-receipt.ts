/**
 * Xodim hisobining KVITANSIYASI — «bu odamga qancha beraman va bu pul
 * qayerdan chiqdi?» degan savolning yagona javobi (web va mobil ulashadi).
 *
 * Nega kvitansiya: ilgari ekranda beshta karta turardi — «Hisoblangan»,
 * «To'planmoqda», «Qoplab beriladigan», «Berilgan», «Korxona qarzdor».
 * «Hisoblangan» va «To'planmoqda» ajratmasi (muhrlangan oy ↔ hali
 * muhrlanmagan oy) buxgalteriya ichki ishi: foydalanuvchi uni tushunmasdi
 * va «Hisoblangan: −10 000» kabi manfiy raqam «xodim hech narsa ishlab
 * topmagan» degan yolg'on taassurot berardi (aslida bu faqat jarima edi).
 * Kvitansiyada har qator o'z nomi bilan: ishlab topdi, mukofot, jarima,
 * o'zi to'lagan xarajat, berildi — va pastda BITTA natija.
 *
 * Nol qatorlar chiqmaydi (ishlab topgani bundan mustasno): jarimasi yo'q
 * odamda «Jarima: 0» qatori faqat shovqin.
 */

export type ReceiptLineKey =
  | 'earned'
  | 'bonus'
  | 'penalty'
  | 'pocketExpenses'
  | 'paid';

export interface ReceiptLine {
  key: ReceiptLineKey;
  /** Qoldiqqa ta'siri: + qo'shiladi, − ayiriladi. */
  sign: 1 | -1;
  amount: number;
}

export type ReceiptOutcome = 'company_owes' | 'worker_owes' | 'settled';

export interface AccountReceipt {
  lines: ReceiptLine[];
  balance: number;
  outcome: ReceiptOutcome;
}

interface ReceiptInput {
  earned: string | number;
  bonusTotal: string | number;
  penaltyTotal: string | number;
  /** Xodim o'z cho'ntagidan to'lagan xarajatlar jami. */
  pocketExpensesTotal?: string | number | null;
  paid: string | number;
  balance: string | number;
}

const EPS = 0.009;

export function buildAccountReceipt(input: ReceiptInput): AccountReceipt {
  const n = (v: string | number | null | undefined) => Number(v ?? 0) || 0;
  const all: ReceiptLine[] = [
    { key: 'earned', sign: 1, amount: n(input.earned) },
    { key: 'bonus', sign: 1, amount: n(input.bonusTotal) },
    { key: 'penalty', sign: -1, amount: n(input.penaltyTotal) },
    { key: 'pocketExpenses', sign: 1, amount: n(input.pocketExpensesTotal) },
    { key: 'paid', sign: -1, amount: n(input.paid) },
  ];
  const lines = all.filter((l) => l.key === 'earned' || l.amount > EPS);
  const balance = n(input.balance);
  const outcome: ReceiptOutcome =
    Math.abs(balance) <= EPS
      ? 'settled'
      : balance > 0
        ? 'company_owes'
        : 'worker_owes';
  return { lines, balance, outcome };
}
