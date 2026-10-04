/**
 * Xodimning ISH DAVRLARI — ekran uchun sof qoidalar (web va mobil ulashadi,
 * UI import qilinmaydi).
 *
 * Qaror SERVERDA (`EmploymentService`): kesishma va muhrlangan oy
 * tekshiruvi. Bu yerda faqat ekran nimani TAKLIF qilishi — sana
 * chegaralari va holat matni uchun kalit.
 */
export interface EmploymentPeriodItem {
  id: string;
  startedOn: string;
  /** `null` — hozir ishlayapti. */
  endedOn: string | null;
  endReason: string | null;
  endedByName: string | null;
}

export interface EmploymentInfo {
  workerId: string;
  employed: boolean;
  /** Shu kungacha oylar muhrlangan — undan oldingi kunga tegib bo'lmaydi. */
  sealedThrough: string | null;
  /** Yangisi TEPADA. */
  periods: EmploymentPeriodItem[];
}

/** Kalendar kuni ustida hisob — mintaqa aralashmaydi. */
function shiftDay(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! + days)).toISOString().slice(0, 10);
}

function maxDay(...days: (string | null | undefined)[]): string | undefined {
  return days.filter((d): d is string => !!d).sort().at(-1);
}

/** Hozirgi (ochiq) davr. */
export function currentPeriod(info: EmploymentInfo | undefined) {
  return info?.periods.find((p) => p.endedOn === null) ?? null;
}

/** Oxirgi yopilgan davr — «ishdan ketgan» belgisi uchun. */
export function lastEndedPeriod(info: EmploymentInfo | undefined) {
  return info?.periods.find((p) => p.endedOn !== null) ?? null;
}

/** Muhrdan keyingi birinchi o'zgartirsa bo'ladigan kun. */
export function firstEditableDay(info: EmploymentInfo | undefined): string | undefined {
  return info?.sealedThrough ? shiftDay(info.sealedThrough, 1) : undefined;
}

/**
 * «Ishdan bo'shatish» oynasi uchun oxirgi ish kuni chegarasi.
 * Pastda: ishga kirgan kun va muhr (muhrlangan kunning O'ZI oxirgi kun
 * bo'la oladi — undan keyingi kunlar o'zgaradi). Tepada: bugun.
 */
export function terminateBounds(info: EmploymentInfo | undefined, today: string) {
  const open = currentPeriod(info);
  return {
    min: maxDay(open?.startedOn, info?.sealedThrough),
    max: today,
  };
}

/** «Qayta ishga olish» — oxirgi ish kunidan keyin va muhrdan keyin. */
export function rehireBounds(info: EmploymentInfo | undefined) {
  const last = lastEndedPeriod(info);
  return {
    min: maxDay(
      last?.endedOn ? shiftDay(last.endedOn, 1) : undefined,
      firstEditableDay(info),
    ),
  };
}

/** Davrni muhr tufayli tahrirlab bo'lmaydimi (butunlay muhrlangan). */
export function isPeriodLocked(
  period: EmploymentPeriodItem,
  info: EmploymentInfo | undefined,
): boolean {
  const sealed = info?.sealedThrough;
  if (!sealed) return false;
  // Boshlanishi ham, oxiri ham muhr ichida — hech narsasini o'zgartirib bo'lmaydi.
  return period.startedOn <= sealed && period.endedOn !== null && period.endedOn < sealed;
}

/** Kalendar kunlari farqi (`to − from`), mintaqasiz. */
function dayDiff(from: string, to: string): number {
  const ms = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/**
 * Davr qancha davom etgan — ikkala chegara ham KIRADI (hisob-kitob bilan
 * bir xil qoida). Ochiq davr bugungacha sanaladi. Uzun davr oy + kun
 * bo'lib qaytadi: «245 kun» dan «8 oy 2 kun» o'qilishi oson.
 */
export function periodDuration(
  period: Pick<EmploymentPeriodItem, 'startedOn' | 'endedOn'>,
  today: string,
): { months: number; days: number } {
  const end = period.endedOn ?? today;
  if (end < period.startedOn) return { months: 0, days: 0 };
  const [sy, sm, sd] = period.startedOn.split('-').map(Number);
  const last = shiftDay(end, 1); // «gacha, o'zi ham» → keyingi kun chegarasi
  const [ey, em, ed] = last.split('-').map(Number);
  let months = (ey! - sy!) * 12 + (em! - sm!);
  if (ed! < sd!) months -= 1;
  if (months < 1) return { months: 0, days: dayDiff(period.startedOn, last) };
  const anchor = new Date(Date.UTC(sy!, sm! - 1 + months, sd!)).toISOString().slice(0, 10);
  return { months, days: dayDiff(anchor, last) };
}

/**
 * Ikki davr orasidagi TANAFFUS kunlari (oylik hisoblanmagan). `periods`
 * — yangisi tepada; natija o'sha tartibda, har davrdan OLDINGI tanaffus.
 */
export function gapBefore(
  periods: EmploymentPeriodItem[],
  index: number,
): number | null {
  const next = periods[index];
  const prev = periods[index + 1];
  if (!next || !prev?.endedOn) return null;
  const gap = dayDiff(prev.endedOn, next.startedOn) - 1;
  return gap > 0 ? gap : null;
}

/** Davomiylik matni uchun kalit + parametrlar (web va mobil bir xil). */
export function durationText({ months, days }: { months: number; days: number }): {
  key: string;
  params: Record<string, number>;
} {
  if (months > 0) {
    return days > 0
      ? { key: 'users.employment.durationMonthsDays', params: { months, days } }
      : { key: 'users.employment.durationMonths', params: { months } };
  }
  return { key: 'users.employment.durationDays', params: { days: Math.max(days, 1) } };
}
