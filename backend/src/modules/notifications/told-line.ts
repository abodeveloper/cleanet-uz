/** Push/Telegram uchun qisqa vaqt. */
export function logisticsDurationUz(minutes: number): string {
  const m = Math.max(1, Math.round(minutes));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.floor(m / 60);
  if (h >= 24) {
    const d = Math.floor(h / 24);
    return h % 24 === 0 ? `${d} kun` : `${d} kun ${h % 24} soat`;
  }
  const rem = m % 60;
  return rem === 0 ? `${h} soat` : `${h} soat ${rem} daqiqa`;
}

/** Yuqoriga chiqqan muammo avval kimga aytilgan (rahbar bosqichidan keyin yo'q). */
export type ToldParty = 'driver' | 'workshop' | 'office';

const TOLD_UZ: Record<ToldParty, string> = {
  driver: 'Haydovchiga',
  workshop: 'Tsexga',
  office: 'Ofisga',
};

/** Telegram/push matni; ilovada `notif.fmt.told.<party>` to'rt tilda. */
export function toldLineUz(party: ToldParty, minutes: number): string {
  return `${TOLD_UZ[party]} ${logisticsDurationUz(minutes)} oldin aytilgan, hal bo‘lmadi`;
}
