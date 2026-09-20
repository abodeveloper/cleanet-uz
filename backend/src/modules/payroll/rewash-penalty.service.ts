import { Injectable } from '@nestjs/common';
import { EntityManager, In, IsNull } from 'typeorm';
import { StaffPenaltyType, WorkLogRole, WorkLogStatus } from '../../common/enums';
import { roundMoney } from '../../common/utils/money.util';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { LedgerService } from '../ledger/ledger.service';
import {
  distributeRewashEventAmount,
  isClientRewashReturn,
  isReturnChargeable,
  resolveRewashSplit,
  rewashMonthStart,
} from './rewash-penalty.rules';

/** Jarima yoziladigan rollar — qadoqlash/yuvish ishi. */
const PENALTY_ROLES = [
  WorkLogRole.WASHER,
  WorkLogRole.PACKAGER,
  WorkLogRole.ON_SITE_WASHER,
];

/**
 * Qayta yuvish jarimasi — gilam QAYTARILGAN paytda yoziladi.
 *
 * Ilgari u ish haqini yopishda hisoblanardi va shu sababli tizimda
 * IKKI xil jarima oqimi bor edi: biri ish haqidan ushlanadigan, ikkinchisi
 * hisobdan darrov ayiriladigan. Kassir uchun bu ikki lug'at, ikki ro'yxat
 * va «qaysi biri qayerda?» degan doimiy savol degani edi.
 *
 * Endi HAMMA jarima bitta yo'l bilan yuradi: `payroll_adjustments` ga
 * yoziladi va qoldiqdan darhol ayiriladi. Ish haqini yopish endi faqat
 * ishlab topilganni hisoblaydi — u jarima ushlamaydi.
 *
 * Qo'shimcha foyda: jarima xodimga xato qilingan KUNI ma'lum bo'ladi.
 * Uch hafta o'tib, davr yakunidagi formuladan chiqadigan ushlanma hech
 * kimning ishini yaxshilamasdi.
 */
@Injectable()
export class RewashPenaltyService {
  constructor(private readonly ledgerService: LedgerService) {}

  /**
   * Buyum qayta yuvishga qaytarilganda chaqiriladi — o'sha biznes
   * TRANZAKSIYASI ichida. Jarima o'chirilgan bo'lsa jim qaytadi.
   */
  async chargeForItemReturn(
    manager: EntityManager,
    input: {
      companyId: string;
      orderId: string;
      orderItemId: string;
      actorId: string | null;
    },
  ): Promise<void> {
    const { companyId, orderItemId } = input;

    const settings = await manager.findOne(PayrollSettings, {
      where: { companyId },
    });
    const fixed = Number(settings?.rewashPenaltyFixed) || 0;
    if (!settings?.rewashPenaltyEnabled || fixed <= 0) return;

    // Faqat SHU qaytarishda yopilgan, hali jarimasi yozilmagan yozuvlar.
    const logs = await manager.find(OrderItemWorkLog, {
      where: {
        companyId,
        orderItemId,
        status: WorkLogStatus.RETURNED,
        penaltyAdjustmentId: IsNull(),
        role: In(PENALTY_ROLES),
      },
    });
    if (!logs.length) return;

    const isClient = isClientRewashReturn(logs[0].returnedByRole);
    const split = resolveRewashSplit(settings, isClient);
    const byLog = distributeRewashEventAmount(logs, fixed, split);

    const now = logs[0].returnedAt ?? new Date();
    const monthStart = rewashMonthStart(now);
    const item = await manager.findOne(OrderItem, {
      where: { id: orderItemId, companyId },
    });
    const order = await manager.findOne(Order, {
      where: { id: input.orderId, companyId },
      select: ['id', 'orderNumber'],
    });
    const label = [
      order?.orderNumber != null ? `#${order.orderNumber}` : null,
      item?.shortId ?? null,
    ]
      .filter(Boolean)
      .join(' · ');
    const reason = logs[0].rewashReason?.trim() || null;

    for (const log of logs) {
      const amount = roundMoney(byLog.get(log.id) ?? 0);
      if (amount <= 0) continue;

      const counters = await this.monthCounters(
        manager,
        companyId,
        log.workerId,
        monthStart,
        orderItemId,
      );
      const chargeable = isReturnChargeable({
        mode: settings.rewashPenaltyMode,
        freeQuota: settings.rewashFreeQuota ?? 0,
        ...counters,
      });
      if (!chargeable) continue;

      const note = [`Qayta yuvish${label ? ` (${label})` : ''}`, reason]
        .filter(Boolean)
        .join(' — ');

      const adjustment = await manager.save(
        manager.create(PayrollAdjustment, {
          companyId,
          workerId: log.workerId,
          type: PayrollAdjustmentType.PENALTY,
          amount: amount.toFixed(2),
          note,
          penaltyType: StaffPenaltyType.REWASH,
          orderId: input.orderId,
          orderItemId,
          recordedAt: now,
          recordedById: input.actorId,
        }),
      );
      await this.ledgerService.postSource(
        manager,
        LedgerService.deriveFromAdjustment(adjustment),
        { createdById: input.actorId ?? undefined },
      );

      // Bog'lanish: qayta yozilmasligi uchun ham, jarima o'chirilsa
      // izsiz qolmasligi uchun ham (FK SET NULL).
      await manager.update(
        OrderItemWorkLog,
        { id: log.id, companyId },
        { penaltyAdjustmentId: adjustment.id },
      );
    }
  }

  /**
   * Shu oyda xodimning oldingi qaytarishlari — BUYUM bo'yicha sanaladi:
   * bitta gilamda ikkita ish yozuvi bo'lsa ham, bu bitta qaytarish.
   * Joriy buyum chiqarib tashlanadi (u hozir hisoblanmoqda).
   */
  private async monthCounters(
    manager: EntityManager,
    companyId: string,
    workerId: string,
    monthStart: Date,
    currentItemId: string,
  ): Promise<{ returnsBefore: number; chargedBefore: number }> {
    const base = manager
      .createQueryBuilder(OrderItemWorkLog, 'w')
      .select('COUNT(DISTINCT w.order_item_id)', 'cnt')
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.worker_id = :workerId', { workerId })
      .andWhere('w.status = :status', { status: WorkLogStatus.RETURNED })
      .andWhere('w.returned_at >= :monthStart', { monthStart })
      .andWhere('w.order_item_id <> :currentItemId', { currentItemId });

    const total = await base.clone().getRawOne<{ cnt: string }>();
    const charged = await base
      .clone()
      .andWhere('w.penalty_adjustment_id IS NOT NULL')
      .getRawOne<{ cnt: string }>();

    return {
      returnsBefore: Number(total?.cnt) || 0,
      chargedBefore: Number(charged?.cnt) || 0,
    };
  }
}
