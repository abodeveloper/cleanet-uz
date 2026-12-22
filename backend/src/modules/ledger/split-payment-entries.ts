import { randomUUID } from 'node:crypto';
import type { EntityManager } from 'typeorm';
import { LedgerEntry } from '../../entities';
import { LedgerEntryType, LedgerRefType } from '../../common/enums';

/**
 * Bitta to'lovning defter yozuvini ikki to'lovga ajratadi (buyurtma bo'linganda
 * avansning bir qismi ajratilgan buyurtmaga o'tadi).
 *
 * Pul QIMIRLAMAYDI: vaqt, kassa, hisob va kim yozgani o'sha, faqat «qaysi
 * to'lov» belgisi bo'linadi. Shuning uchun `reverseByRef` + qayta yozish
 * ishlatilmaydi: u bugungi kunga soxta «qaytarildi» va soxta tushum qo'shardi,
 * yopilgan kunga yozilsa esa sanoq bilan solishtirilgan aylanma o'zgarardi.
 *
 * `false` — kutilgan toza yozuv topilmadi (chaqiruvchi amalni to'xtatadi).
 */
export async function splitPaymentEntries(
  manager: EntityManager,
  input: {
    companyId: string;
    fromPaymentId: string;
    toPaymentId: string;
    /** To'lovning ajratishdan oldingi summasi. */
    fullAmount: number;
    moveAmount: number;
  },
): Promise<boolean> {
  const rows = await manager.find(LedgerEntry, {
    where: {
      companyId: input.companyId,
      refType: LedgerRefType.PAYMENT,
      refId: input.fromPaymentId,
      entryType: LedgerEntryType.PAYMENT,
    },
    order: { createdAt: 'DESC' },
  });
  const latest = rows[0]?.transactionId;
  const live = rows.filter((r) => r.transactionId === latest);
  const same = (value: string) =>
    Math.abs(Number(value) - input.fullAmount) < 0.01;
  const clean =
    live.length === 2 &&
    live.some((r) => same(r.debit)) &&
    live.some((r) => same(r.credit));
  if (!clean) return false;

  const transactionId = randomUUID();
  const left = (input.fullAmount - input.moveAmount).toFixed(2);
  const moved = input.moveAmount.toFixed(2);
  for (const row of live) {
    const side = Number(row.debit) > 0 ? 'debit' : 'credit';
    await manager.insert(LedgerEntry, {
      companyId: row.companyId,
      transactionId,
      account: row.account,
      placeId: row.placeId,
      debit: side === 'debit' ? moved : '0.00',
      credit: side === 'credit' ? moved : '0.00',
      entryType: row.entryType,
      refType: row.refType,
      refId: input.toPaymentId,
      occurredAt: row.occurredAt,
      note: row.note,
      createdById: row.createdById,
      createdAt: row.createdAt,
    });
    await manager.update(LedgerEntry, { id: row.id }, { [side]: left });
  }
  return true;
}
