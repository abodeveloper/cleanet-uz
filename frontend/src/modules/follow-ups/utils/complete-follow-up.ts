import { fromDatetimeLocalValue, toDatetimeLocalValue } from '@/lib/format-date';
import type {
  CompleteFollowUpInput,
  FollowUpCallResult,
  FollowUpCompleteResult,
} from '../types/follow-up.types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Keyinroq qo'ng'iroq / qayta urinish uchun standart vaqt — ertaga shu paytda. */
export function defaultFollowUpRetryDatetimeLocal(): string {
  return toDatetimeLocalValue(new Date(Date.now() + DAY_MS).toISOString());
}

export function canSubmitCompleteFollowUp(input: CompleteFollowUpInput): boolean {
  switch (input.result) {
    case 'order':
      return true;
    case 'call_later':
      if (!input.followUpScheduledAt || !input.followUpReasonCategory) return false;
      if (
        input.followUpReasonCategory === 'other' &&
        !input.followUpNotes?.trim()
      ) {
        return false;
      }
      return true;
    case 'declined':
      if (!input.declinedReasonCategory) return false;
      if (
        input.declinedReasonCategory === 'other' &&
        !input.declinedNote?.trim()
      ) {
        return false;
      }
      return true;
    case 'unreachable':
      return Boolean(input.retryScheduledAt);
    default:
      return false;
  }
}

export function serializeCompleteFollowUp(
  input: CompleteFollowUpInput,
): Record<string, unknown> {
  if (input.result === 'order') {
    throw new Error('Buyurtma natijasi complete API orqali yuborilmaydi');
  }

  const payload: Record<string, unknown> = { result: input.result };

  if (input.result === 'call_later') {
    payload.followUpScheduledAt = fromDatetimeLocalValue(input.followUpScheduledAt);
    payload.followUpReasonCategory = input.followUpReasonCategory;
    if (input.followUpReasonCategory === 'other') {
      payload.followUpNotes = input.followUpNotes?.trim();
    }
  }

  if (input.result === 'declined') {
    payload.declinedReasonCategory = input.declinedReasonCategory;
    if (input.declinedReasonCategory === 'other') {
      payload.declinedNote = input.declinedNote?.trim();
    }
  }

  if (input.result === 'unreachable') {
    payload.retryScheduledAt = fromDatetimeLocalValue(input.retryScheduledAt);
    if (input.outcomeNote?.trim()) {
      payload.outcomeNote = input.outcomeNote.trim();
    }
  }

  return payload;
}

export function emptyCompleteFollowUpInput(
  result: FollowUpCompleteResult = 'order',
): CompleteFollowUpInput {
  const defaultTime = defaultFollowUpRetryDatetimeLocal();
  return {
    result,
    followUpScheduledAt: defaultTime,
    followUpReasonCategory: '',
    followUpNotes: '',
    declinedReasonCategory: '',
    declinedNote: '',
    retryScheduledAt: defaultTime,
    outcomeNote: '',
  };
}
