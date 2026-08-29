import { HttpException, HttpStatus } from '@nestjs/common';
import { SubscriptionSnapshot } from '../subscription/subscription-access';

/** Rahbar kimga qo'ng'iroq qilishini javobning o'zidan ko'rsin. */
export interface SubscriptionSupportContacts {
  supportPhone: string | null;
  salesPhone: string | null;
  contactTelegram: string | null;
}

export interface SubscriptionBlockedBody {
  /** Frontend shu kod bo'yicha oddiy xatodan ajratadi. */
  code: 'SUBSCRIPTION_BLOCKED';
  statusCode: number;
  message: string;
  state: string;
  mode: string;
  expiresAt: string | null;
  contacts: SubscriptionSupportContacts;
}

/**
 * Obuna tufayli to'xtatilgan so'rov — **402 Payment Required**.
 *
 * Ataylab 403 emas: 403 rol xatosi bilan aralashib ketadi va frontend
 * «ruxsat yo'q» deb noto'g'ri xabar ko'rsatadi. 402 esa faqat shu holatda
 * uchraydi, shuning uchun interceptor uni aniq tanib oladi.
 */
export class SubscriptionBlockedException extends HttpException {
  constructor(
    snapshot: SubscriptionSnapshot,
    contacts: SubscriptionSupportContacts,
  ) {
    const body: SubscriptionBlockedBody = {
      code: 'SUBSCRIPTION_BLOCKED',
      statusCode: HttpStatus.PAYMENT_REQUIRED,
      message:
        snapshot.message ??
        "Korxona obunasi faol emas. Administrator bilan bog'laning.",
      state: snapshot.state,
      mode: snapshot.mode,
      expiresAt: snapshot.expiresAt ? snapshot.expiresAt.toISOString() : null,
      contacts,
    };
    super(body, HttpStatus.PAYMENT_REQUIRED);
  }
}
