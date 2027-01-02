import { ConflictException } from '@nestjs/common';
import { IsNull, type EntityManager } from 'typeorm';
import { CashHandoverShort, Order, Payment } from '../../entities';
import { PaymentStatus } from '../../common/enums';
import { splitPaymentEntries } from '../ledger/split-payment-entries';

const CENT = 0.01;

/**
 * Buyurtma bo'linganda mijoz bergan pul ham bo'linadi.
 *
 * Ilgari avans to'liq asosiy buyurtmada qolardi: 150 000 so'mlik buyurtmaga
 * 100 000 avans olinib, 90 000 lik qismi ajratilsa, asosiysi 60 000 ga 100 000
 * to'langan, ajratilgani esa 90 000 qarz bo'lib chiqar va haydovchi mijozdan
 * pulni QAYTA so'rardi (2026-12-23, jonli yurishda topildi).
 *
 * `coverFirst` — qaysi qism avval qoplanadi: hozir mijozga topshiriladigani.
 * Summalar qayta hisoblangandan KEYIN, o'sha tranzaksiyada chaqiriladi.
 *
 * @returns ajratilgan buyurtmaga o'tgan summa
 */
export async function splitOrderPayments(
  manager: EntityManager,
  input: {
    companyId: string;
    parentId: string;
    childId: string;
    coverFirst: 'parent' | 'child';
  },
): Promise<number> {
  const { companyId, parentId, childId } = input;
  // Kassir shu payt tasdiqlayotgan bo'lsa — `payments.service` ham buyurtma
  // qatorini qulflaydi, navbatma-navbat bajariladi.
  const parent = await manager.findOne(Order, {
    where: { id: parentId, companyId },
    lock: { mode: 'for_no_key_update' },
  });
  const child = await manager.findOne(Order, {
    where: { id: childId, companyId },
  });
  if (!parent || !child) return 0;

  const paid = Number(parent.paidAmount) || 0;
  if (paid < CENT) return 0;
  const childTotal = Number(child.totalAmount) || 0;
  const parentTotal = Number(parent.totalAmount) || 0;
  const want =
    input.coverFirst === 'child'
      ? Math.min(paid, childTotal)
      : Math.min(Math.max(0, paid - parentTotal), childTotal);
  if (want < CENT) return 0;

  const movable = (
    await manager.find(Payment, {
      where: { companyId, orderId: parentId },
      order: { createdAt: 'ASC' },
    })
  ).filter(
    (p) =>
      p.status === PaymentStatus.COMPLETED ||
      // Ochilmagan Click havolasi — hali pul emas (`paidAmount` da yo'q).
      (p.status === PaymentStatus.PENDING && !p.externalProvider),
  );

  let left = want;
  const rest: Payment[] = [];
  // Avval butunligicha sig'adiganlari: yozuv bo'linmasa kassir ham, haydovchi
  // ham o'zi olgan summani o'sha holda ko'radi.
  for (const payment of movable) {
    const amount = Number(payment.amount);
    if (amount <= left + 0.001) {
      await manager.update(Payment, { id: payment.id }, { orderId: childId });
      left -= amount;
    } else rest.push(payment);
  }
  if (left >= CENT && rest.length) {
    const source = rest[0];
    const full = Number(source.amount);
    const twin = await manager.save(
      manager.create(Payment, {
        companyId,
        createdAt: source.createdAt,
        orderId: childId,
        amount: left.toFixed(2),
        paymentMethod: source.paymentMethod,
        status: source.status,
        type: source.type,
        collectedById: source.collectedById,
        confirmedById: source.confirmedById,
        confirmedAt: source.confirmedAt,
        receiptUrl: source.receiptUrl,
        // Tashqi raqam asl yozuvda qoladi — u yagona.
        externalProvider: source.externalProvider,
        placeId: source.placeId,
        cashPlaceId: source.cashPlaceId,
        recordedById: source.recordedById,
        handedOverAt: source.handedOverAt,
      }),
    );
    await splitOpenShort(manager, source.id, twin.id, left);
    await manager.update(
      Payment,
      { id: source.id },
      { amount: (full - left).toFixed(2) },
    );
    if (source.status === PaymentStatus.COMPLETED) {
      const ok = await splitPaymentEntries(manager, {
        companyId,
        fromPaymentId: source.id,
        toPaymentId: twin.id,
        fullAmount: full,
        moveAmount: left,
      });
      if (!ok) {
        throw new ConflictException(
          'Avans yozuvini bo‘lib bo‘lmadi — kassirga ayting',
        );
      }
    }
    left = 0;
  }

  const moved = Number((want - left).toFixed(2));
  if (moved < CENT) return 0;
  await manager.update(
    Order,
    { id: parentId },
    { paidAmount: (paid - moved).toFixed(2) },
  );
  await manager.update(
    Order,
    { id: childId },
    { paidAmount: moved.toFixed(2) },
  );
  return moved;
}

/** Bahsli qoldiq bo'linsa, ajralgan qismi ham bahsli qoladi. */
async function splitOpenShort(
  manager: EntityManager,
  fromPaymentId: string,
  toPaymentId: string,
  moved: number,
): Promise<void> {
  const open = await manager.findOne(CashHandoverShort, {
    where: { remainderPaymentId: fromPaymentId, closedAt: IsNull() },
  });
  if (!open) return;
  const { id, createdAt, updatedAt, ...rest } = open;
  await manager.insert(CashHandoverShort, {
    ...rest,
    createdAt,
    updatedAt,
    remainderPaymentId: toPaymentId,
    shortAmount: moved.toFixed(2),
  });
  await manager.update(
    CashHandoverShort,
    { id },
    { shortAmount: (Number(open.shortAmount) - moved).toFixed(2) },
  );
}
