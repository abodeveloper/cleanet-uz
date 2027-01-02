import { createHash, timingSafeEqual } from 'crypto';
import {
  decodeClickTransParam,
  encodeClickTransParam,
} from '../click/click.util';

/** Rahmat hamma summani TIYINda oladi. Suzuvchi nuqta xatosi bo'lmasin — yaxlitlanadi. */
export function toTiyin(amount: string | number): number {
  return Math.round(Number(amount) * 100);
}

/**
 * Hisob raqami: `<to'lov kaliti>-<ochilgan payt>`. Bitta to'lovga bir nechta hisob
 * ochilishi mumkin (muddati o'tdi, summa o'zgardi), Rahmat esa bir raqamni ikki
 * marta qabul qilishi hujjatda aytilmagan — shuning uchun har safar yangisi.
 */
export function buildRahmatInvoiceId(
  paymentId: string,
  now = new Date(),
): string {
  return `${encodeClickTransParam(paymentId)}-${now.getTime().toString(36)}`;
}

/** Xabardagi `invoice_id` → bizdagi to'lov; begona raqam — `null`. */
export function parseRahmatInvoiceId(value: unknown): string | null {
  const m = /^([0-9a-z]{1,25})-[0-9a-z]{1,12}$/.exec(asText(value));
  return m ? decodeClickTransParam(m[1]) : null;
}

export type RahmatCallbackBody = {
  store_id?: string | number;
  invoice_id?: string | number;
  amount?: string | number;
  uuid?: string;
  sign?: string;
};

/** `callback (success)` imzosi: MD5({store_id}{invoice_id}{amount}{secret}). */
export function buildRahmatSign(
  body: Pick<RahmatCallbackBody, 'store_id' | 'invoice_id' | 'amount'>,
  secret: string,
): string {
  return createHash('md5')
    .update(
      `${asText(body.store_id)}${asText(body.invoice_id)}${asText(body.amount)}${secret}`,
    )
    .digest('hex');
}

export function verifyRahmatSign(
  body: RahmatCallbackBody,
  secret: string,
): boolean {
  const expected = Buffer.from(buildRahmatSign(body, secret));
  const received = Buffer.from(asText(body.sign).toLowerCase());
  return (
    received.length === expected.length && timingSafeEqual(expected, received)
  );
}

/** Tashqaridan kelgan qiymat: faqat matn va son, obyekt — bo'sh. */
export function asText(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : '';
}
