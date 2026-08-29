import { CallDirection, CallStatus } from '../enums';

/**
 * Qo'ng'iroq tugaganda tarqatiladigan domain hodisa. Telefoniya moduli
 * bildirishnoma yoki qayta aloqa (follow-up) haqida bilmaydi — tinglovchilar
 * o'zi qaror qiladi (decoupling).
 */
export const TELEPHONY_CALL_FINISHED_EVENT = 'telephony.call.finished';

export interface TelephonyCallFinishedEvent {
  companyId: string;
  callId: string;
  direction: CallDirection;
  status: CallStatus;
  callerNumber: string;
  customerId: string | null;
  operatorId: string | null;
  durationSec: number;
}
