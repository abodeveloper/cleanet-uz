import { BadRequestException } from '@nestjs/common';
import { businessDateKey } from './business-time.util';

/** Telefon va server soati ozgina farq qilishi mumkin. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;

/**
 * Pul kelajakda berilmaydi: chiqim, oylik va mukofot sanasi hozirdan keyin
 * bo'lolmaydi. Ertangi sana bilan yozilgan chiqim bugungi kassadan
 * ayirilmasdi — pul berilgan, kun yopishda esa sababsiz kamomad chiqardi.
 */
export function assertMoneyNotInFuture(at: Date, now: Date = new Date()): void {
  if (Number.isNaN(at.getTime())) {
    throw new BadRequestException('Sana noto‘g‘ri');
  }
  if (at.getTime() > now.getTime() + CLOCK_SKEW_MS) {
    throw new BadRequestException(
      'Kelajakdagi sana qo‘yilgan — pul berilgan kun va soatni tanlang',
    );
  }
}

/** Taqvimda bor kun (`2026-02-30` emas). */
export function assertCalendarDay(day: string): void {
  const at = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== day) {
    throw new BadRequestException('Bunday sana yo‘q — kunni tekshiring');
  }
}

/**
 * Kassa faqat BO'LGAN kun uchun yopiladi. Ertangi kun yopilsa, kunlar zanjiri
 * tufayli bugungisini yopib bo'lmay qolardi.
 */
export function assertDayStarted(day: string, now: Date = new Date()): void {
  assertCalendarDay(day);
  if (day > businessDateKey(now)) {
    throw new BadRequestException(
      'Bu kun hali kelmagan — kassa faqat bugungi yoki o‘tgan kun uchun yopiladi',
    );
  }
}
