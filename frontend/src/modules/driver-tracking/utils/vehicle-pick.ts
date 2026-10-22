import type { MyVehicleState } from '../types';

/**
 * «Bugun qaysi mashinadasiz?» ro'yxatining tartibi (web va telefon bir xil):
 * taklif (kechagi mashina) birinchi, keyin bo'shlari, oxirida boshqa
 * haydovchidagilari — band mashina ham tanlanadi (unga o'tadi), lekin
 * ko'z avval bo'shiga tushsin.
 */
export function orderPickOptions(state: Pick<MyVehicleState, 'vehicles' | 'suggestedId'>) {
  const rank = (v: MyVehicleState['vehicles'][number]) =>
    v.id === state.suggestedId ? 0 : v.takenBy ? 2 : 1;
  return [...state.vehicles].sort(
    (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name),
  );
}

/**
 * «08:10» — Toshkent vaqti. Intl'ning `timeZone` i Hermes'da to'liq emas,
 * shuning uchun qo'lda (+5 soat, Toshkentda yozgi vaqt yo'q).
 */
export function tashkentHm(iso: string): string {
  return new Date(new Date(iso).getTime() + 5 * 3600_000).toISOString().slice(11, 16);
}
