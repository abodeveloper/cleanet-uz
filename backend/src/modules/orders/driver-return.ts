import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import {
  DRIVER_RETURN_REASONS,
  handBackBlock,
  type AssignSource,
  type DriverReturnReason,
  type VisitFailedReason,
  type HandBackState,
} from '../../common/settings/dispatch-rules';
import { OrderDriverReturn } from '../../entities/order-driver-return.entity';

export interface DriverReturnInput {
  reason?: string | null;
  note?: string | null;
}

/**
 * Qaytarish sababi: ro'yxatdan; «Boshqa» — izoh bilan. Sababsiz so'rov
 * (eski ilova) qabul qilinadi — u qaytarishni umuman to'xtatmasin.
 */
export function normalizeReturnInput(input?: DriverReturnInput | null): {
  reason: DriverReturnReason | null;
  note: string | null;
} {
  const note = input?.note?.trim() || null;
  const raw = input?.reason ?? null;
  if (raw == null || raw === '') return { reason: null, note };
  if (!DRIVER_RETURN_REASONS.includes(raw as DriverReturnReason)) {
    throw new BadRequestException("Qaytarish sababi noto'g'ri");
  }
  if (raw === 'other' && !note) {
    throw new BadRequestException('Sababini qisqacha yozing');
  }
  return { reason: raw as DriverReturnReason, note };
}

export function clearVisitFailed(order: { visitFailedAt: Date | null; visitFailedReason: string | null }) {
  order.visitFailedAt = null;
  order.visitFailedReason = null;
}

/**
 * Haydovchi o'zi QAYTARA olmaydigan holatni rad etadi: gilam qo'lida /
 * yo'lda bo'lsa yoki dispetcher biriktirgan bo'lsa (u dispetcherga so'rov
 * yuboradi — `POST /orders/:id/return-request`).
 */
export function assertDriverCanHandBack(state: HandBackState): void {
  const block = handBackBlock(state);
  if (block === 'pinned') {
    throw new ForbiddenException(
      'Bu buyurtmani dispetcher biriktirgan — qaytarish uchun dispetcherga so‘rov yuboring',
    );
  }
  if (block === 'moving') {
    throw new BadRequestException(
      state.leg === 'pickup'
        ? 'Faqat hali yo‘lga chiqilmagan olib kelishni qaytarish mumkin'
        : 'Faqat hali tsexdan olinmagan yetkazishni qaytarish mumkin',
    );
  }
}

/** Qaytarish izi — tizim shu buyurtmani unga qayta bermaydi, rahbar sanaydi. */
export async function recordDriverReturn(
  manager: EntityManager,
  row: {
    companyId: string;
    orderId: string;
    leg: 'pickup' | 'delivery';
    driverId: string;
    source: AssignSource | null;
    reason: DriverReturnReason | VisitFailedReason | null;
    note: string | null;
  },
): Promise<void> {
  await manager.insert(OrderDriverReturn, row);
}
