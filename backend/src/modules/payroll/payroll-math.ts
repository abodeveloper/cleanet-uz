import { roundMoney } from '../../common/utils/money.util';

/**
 * Ish haqi / xodim hisobi — sof pul formulalari.
 * Servis SQL yig‘adi; yakuniy raqam SHU yerda. Golden testlar shu modulni tekshiradi.
 */

/** Yopish qatori: asosiy + o‘zgaruvchi + mukofot − jarima (manfiy bo‘lmasin). */
export function computeEarnedAmount(input: {
  baseAmount: number;
  variableAmount: number;
  bonusAmount: number;
  penaltyAmount: number;
}): number {
  return Math.max(
    0,
    roundMoney(
      input.baseAmount +
        input.variableAmount +
        input.bonusAmount -
        input.penaltyAmount,
    ),
  );
}

/**
 * Ish haqidan OSHIB ketgan jarima qatorlarini ajratadi — to'lash
 * mumkin bo'lganlari qaytariladi, qolgani keyingi davrga qoladi.
 *
 * Nega kerak: `computeEarnedAmount` natijani 0 ga qisadi, ya'ni ortiqcha
 * jarima undirilmay qolardi-yu, ish yozuvi baribir «ushlangan» deb
 * muhrlanardi — 150 000 ish haqi va 200 000 jarimada 50 000 shunchaki
 * yo'qolardi. Kechish jarimasi ilgari ham shunday kutardi; endi qoida
 * ikkala jarima uchun bir xil.
 *
 * Qator BUTUNLIGICHA olinadi yoki umuman olinmaydi: ish yozuvi
 * «yarim ushlangan» bo'la olmaydi (`penalty_payroll_id` — bitta ustun).
 * Shu sababli birinchi sig'magan qatorda TO'XTAYMIZ, arzonrog'ini
 * izlab o'tib ketmaymiz: aks holda navbat buzilib, eski jarima
 * yangisidan keyin qolib ketardi.
 */
export function affordablePenaltyLines<T extends { amount: number }>(
  gross: number,
  lines: T[],
): T[] {
  let remaining = Math.max(0, gross);
  const kept: T[] = [];
  for (const line of lines) {
    if (remaining + 0.01 < line.amount) break;
    remaining -= line.amount;
    kept.push(line);
  }
  return kept;
}

/** Kunlik oklad: tarif × ishlangan kunlar. */
export function computeDailyBase(dailyRate: number, workDays: number): number {
  if (dailyRate <= 0 || workDays <= 0) return 0;
  return roundMoney(dailyRate * workDays);
}

/**
 * Oylik okladni davr kunlariga mutanosib.
 * `uncoveredDays` berilsa — yopilmagan kunlar; aks holda `periodDays`.
 */
export function prorateMonthlyBase(input: {
  monthlySalary: number;
  days: number;
  daysInMonth: number;
}): number {
  if (input.monthlySalary <= 0 || input.days <= 0 || input.daysInMonth <= 0) {
    return 0;
  }
  const ratio = Math.min(input.days / input.daysInMonth, 1);
  // BUTUN so'mgacha: oklad kunlarga bo'linganda «333 333,33» chiqardi —
  // tiyin amalda ishlatilmaydi va kvitansiyada faqat chalg'itardi.
  return Math.round(input.monthlySalary * ratio);
}

/**
 * Xodim hisobi qoldig‘i.
 * accrued = yopilgan payroll + (mukofot − jarima adjustments)
 * pending = hali YOPILMAGAN oraliqda to‘plangan haq
 * balance = accrued + pending + cho‘ntak chiqim − to‘lovlar
 * > 0 korxona qarzdor; < 0 xodim qarzdor.
 *
 * `pending` ATAYLAB formulaning to‘la a’zosi, ko‘rsatkich emas. Ilgari
 * qoldiq faqat YOPILGAN davrlardan yig‘ilar, jarima esa (qayta yuvish,
 * kechish, qo‘lda) hodisa kunida darhol ayirilardi — ya’ni minus bugun,
 * plyus esa oy oxirida tushardi. Kunlik ishlab kunlik oladigan odamda bu
 * ochiq yolg‘on berardi: bugun ishladi-yu qoldiq 0 bo‘lar, jarima olgan
 * bo‘lsa MANFIY chiqib «xodim qarzdor» deb turardi — holbuki kassir unga
 * pul berishi kerak edi.
 *
 * Yopish endi qoldiqni O‘ZGARTIRMAYDI: u faqat `pending` ni `accrued` ga
 * ko‘chiradi (buxgalteriya muhri). Shuning uchun kassir yopishni kutmasdan
 * istalgan kuni to‘lay oladi.
 */
export function computeAccountBalance(input: {
  accrued: number;
  /** Yopilmagan oraliq. Berilmasa 0 — eski chaqiruvlar buzilmaydi. */
  pending?: number;
  employeeExpenses: number;
  paid: number;
}): number {
  return roundMoney(
    input.accrued + (input.pending ?? 0) + input.employeeExpenses - input.paid,
  );
}

/** `YYYY-MM-DD` → `YYYY-MM`. */
function monthOf(dayKey: string): string {
  return dayKey.slice(0, 7);
}

/** `YYYY-MM-DD` tegishli oydagi kunlar soni. */
function daysInMonthOf(dayKey: string): number {
  const [y, m] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Asosiy haqning bir xil tarifli bo'lagi. */
export interface BaseDay {
  key: string;
  /** 'daily_fixed' | 'daily' | 'none' | 'monthly' (eski oklad, tarix) */
  wageType: string;
  baseMonthly: number;
  dailyRate: number;
  /** Kunlik uchun: shu kunda ish yozuvi bormi. */
  worked: boolean;
}

export interface BaseSegmentResult {
  from: string;
  to: string;
  wageType: string;
  rate: number;
  days: number;
  amount: number;
}

/**
 * Asosiy haq — tarif DAVR ICHIDA o'zgarganda.
 *
 * Kunlar bir xil tarifli bo'laklarga bo'linadi va har bo'lak alohida
 * hisoblanadi: kunlikda o'sha bo'lakdagi ISHLANGAN kunlar × o'sha tarif,
 * oylikda esa bo'lak kunlari oy kunlariga mutanosib.
 *
 * Ilgari tarif versiyalanmasdi va butun davr OXIRGI tarif bilan hisoblanardi:
 * 10-sentabrda 100 000 dan 150 000 ga oshirilgan kunlik xodim 1–19 davri uchun
 * 19 kunning hammasini 150 000 dan olardi (450 000 ortiqcha); tarif
 * pasaytirilganda esa allaqachon ishlab bo'lgan kunlari uchun kam olardi.
 *
 * `days` kunlar O'SISH tartibida bo'lishi kutiladi.
 */
export function computeBaseSegments(input: { days: BaseDay[] }): {
  amount: number;
  segments: BaseSegmentResult[];
} {
  const { days } = input;
  const segments: BaseSegmentResult[] = [];
  let total = 0;

  let i = 0;
  while (i < days.length) {
    const head = days[i];
    let j = i;
    while (
      j + 1 < days.length &&
      days[j + 1].wageType === head.wageType &&
      days[j + 1].baseMonthly === head.baseMonthly &&
      days[j + 1].dailyRate === head.dailyRate &&
      // Oylik oklad OY birligida o'lchanadi, shuning uchun oy chegarasi ham
      // bo'lak chegarasi: har oy o'z uzunligiga mutanosiblanadi. Ilgari butun
      // davr BOSHLANISH oyining uzunligi bilan hisoblanar va natija 1 oyga
      // QISILARDI — ikki oylik davr bitta oylik oklad berardi.
      (head.wageType !== 'monthly' ||
        monthOf(days[j + 1].key) === monthOf(head.key))
    ) {
      j += 1;
    }
    const slice = days.slice(i, j + 1);

    let amount = 0;
    let count = 0;
    if (head.wageType === 'daily' && head.dailyRate > 0) {
      count = slice.filter((d) => d.worked).length;
      amount = computeDailyBase(head.dailyRate, count);
    } else if (head.wageType === 'daily_fixed' && head.dailyRate > 0) {
      // Har kalendar kuni — ish bo'lmasa ham. `days` allaqachon faqat ISH
      // DAVRI ichidagi va muhrlanmagan kunlar.
      count = slice.length;
      amount = computeDailyBase(head.dailyRate, count);
    } else if (head.wageType === 'monthly' && head.baseMonthly > 0) {
      count = slice.length;
      amount = prorateMonthlyBase({
        monthlySalary: head.baseMonthly,
        days: count,
        daysInMonth: daysInMonthOf(head.key),
      });
    }

    if (amount > 0 || count > 0) {
      segments.push({
        from: slice[0].key,
        to: slice[slice.length - 1].key,
        wageType: head.wageType,
        rate: head.wageType === 'monthly' ? head.baseMonthly : head.dailyRate,
        days: count,
        amount,
      });
    }
    total += amount;
    i = j + 1;
  }

  return { amount: roundMoney(total), segments };
}

/**
 * Asosiy haq qaysi kundan amal qilishini normallashtiradi.
 *
 * - **Oklad SUMMASI o'zgarsa** (oylik → oylik) sana o'sha oyning BIRINCHI
 *   kuniga keltiriladi: «shu oydan» yoki «keyingi oydan». Oklad oy
 *   birligida o'lchanadi, okladni «12-sentabrdan» o'zgartirish amalda
 *   uchramaydi va oyni ikkiga bo'lib, mutanosiblash qoidasini tushunib
 *   bo'lmas qilib qo'yardi.
 * - **Kunlik tarif** — aynan KUN bo'yicha: u har ish kuni uchun alohida
 *   qo'llanadi va o'rtada o'zgarishi odatiy hol.
 * - **HAQ TURI o'zgarsa** (kunlik ↔ oylik ↔ faqat ish) sana TEGILMAYDI.
 *
 * Uchinchi qoida nega kerak: ilgari sana faqat YANGI turga qarab qisilar
 * edi, ya'ni 23-sentabrda kunlik xodimni oylikka o'tkazsangiz kalit
 * `2026-09-01` bo'lib, 1–22 sentabrdagi KUNLIK haqi tarixdan tushib
 * qolardi — odam ishlab bo'lgan puli bir tugma bilan yo'qolardi.
 * `computeBaseSegments` aralash turdagi oyni allaqachon qo'llaydi
 * (1–22 kunlik + 23–30 oklad ulushi), ya'ni qisishning hojati yo'q edi.
 *
 * Server mijozga ishonmaydi: oklad summasi o'zgarganda kun berilsa ham oy
 * boshiga keltiriladi.
 */
export function normalizeBaseEffectiveFrom(
  wageType: string,
  dayKey: string,
  /** Oldingi haq turi. Berilmasa — turi o'zgarmagan deb qaraladi. */
  prevWageType: string = wageType,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey);
  if (!match) return dayKey;
  if (wageType !== 'monthly') return dayKey;
  // Tur o'zgargan: kun aynan saqlanadi, aks holda o'sha oyda eski tarif
  // bilan ishlangan kunlar qayta hisoblanib ketardi.
  if (prevWageType !== 'monthly') return dayKey;
  return `${match[1]}-${match[2]}-01`;
}

/**
 * Davr OY chegarasiga tushadimi: boshi oyning 1-kuni, oxiri oyning
 * oxirgi kuni.
 *
 * Oklad oy birligida o'lchanadi, shuning uchun oylik guruh faqat shunday
 * oraliqda yopiladi. Aks holda okladchi oy o'rtasida «yarim oylik» bilan
 * qolar va keyingi yopishgacha qolgan qismini kutardi.
 */
export function isMonthAligned(fromKey: string, toKey: string): boolean {
  const from = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fromKey);
  const to = /^(\d{4})-(\d{2})-(\d{2})$/.exec(toKey);
  if (!from || !to) return false;
  if (from[3] !== '01') return false;
  const lastDay = new Date(
    Date.UTC(Number(to[1]), Number(to[2]), 0),
  ).getUTCDate();
  return Number(to[3]) === lastDay;
}

/**
 * Oylikchiga «Oylik» deb berilgan pulni ikkiga bo'ladi: to'lov kuni
 * beriladigan qismi (`due` — o'tgan oy uchun) OYLIK, undan ortig'i AVANS.
 *
 * Qoldiq bitta qozon: 5-oktabrda unda sentabr okladi VA 1–5 oktabr ulushi
 * bor. Kassir hammasini «Oylik» deb bersa oktabr kunlari yashirin avans
 * bo'lib ketardi — ko'chirmada «Oylik» turardi-yu, aslida joriy oyning
 * hali tugamagan kunlari uchun oldindan berilgan pul edi.
 *
 * 1 so'mdan kichik ortiqcha — yaxlitlash (taklif butun so'mda), avans emas.
 */
export function splitSalaryPayment(
  amount: number,
  due: number,
): { salary: number; advance: number } {
  const total = roundMoney(Math.max(0, amount));
  const cap = roundMoney(Math.max(0, due));
  if (total - cap < 1) return { salary: total, advance: 0 };
  return { salary: cap, advance: roundMoney(total - cap) };
}
