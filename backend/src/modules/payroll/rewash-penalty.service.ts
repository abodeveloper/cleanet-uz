import { Injectable } from '@nestjs/common';
import { EntityManager, In, IsNull } from 'typeorm';
import {
  StaffPenaltyType,
  WorkLogRole,
  WorkLogStatus,
} from '../../common/enums';
import { roundMoney } from '../../common/utils/money.util';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import {
  PayrollAdjustment,
  PayrollAdjustmentType,
} from '../../entities/payroll-adjustment.entity';
import { LedgerService } from '../ledger/ledger.service';
import { RewashRuleService, rewashWindowStart } from './rewash-rule.service';
import {
  distributeRewashEventAmount,
  isClientRewashReturn,
  isReturnChargeable,
  resolveRewashSplit,
  latestReturn,
  rewashMonthStart,
} from './rewash-penalty.rules';

/**
 * Bitta qaytarish bo'yicha xodim xulosasi — jarima yozildimi va nega,
 * shu oyda nechanchi qaytish. Bildirishnoma shundan yoziladi (hodisa
 * metadata'si — commit bo'lmagan qatorni tinglovchi ko'rmaydi).
 */
export interface RewashChargeSummary {
  workerId: string;
  penalty: number;
  status: 'charged' | 'free' | 'no_share' | 'off';
  /** Shu oyda (qoida oynasida) nechanchi qaytish; jarima o'chiq — null. */
  ordinal: number | null;
  /** Bepul limit / bir martalik chegara; «Har biriga» — null. */
  quota: number | null;
  mode: RewashPenaltyMode;
}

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
  constructor(
    private readonly ledgerService: LedgerService,
    private readonly rules: RewashRuleService,
  ) {}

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
  ): Promise<RewashChargeSummary[]> {
    const { companyId, orderItemId } = input;

    // Hali jarimasi yozilmagan qaytgan yozuvlar — faqat ENG OXIRGI
    // qaytarishniki (`latestReturn`). Ilgari shu buyumning HAMMA jarimasiz
    // yozuvi olinardi: limit ichida bepul o'tgan oldingi qaytarish ham
    // ro'yxatga kirar, jarima unga orqaga qarab bo'linar va sana/sabab
    // eski qaytarishdan olinardi.
    const logs = latestReturn(
      await manager.find(OrderItemWorkLog, {
        where: {
          companyId,
          orderItemId,
          status: WorkLogStatus.RETURNED,
          penaltyAdjustmentId: IsNull(),
          role: In(PENALTY_ROLES),
        },
      }),
    );
    if (!logs.length) return [];

    // Qoida — QAYTARISH paytidagisi (versiya). Oy o'rtasida o'zgartirilgan
    // qoida orqaga qarab qo'llanmaydi.
    const now = logs[0].returnedAt ?? new Date();
    const rule = await this.rules.ruleAt(companyId, now, manager);
    const fixed = rule.amount;
    const workerIds = [...new Set(logs.map((l) => l.workerId))];
    if (!rule.enabled || fixed <= 0) {
      // Jarima o'chiq — xodim baribir bilsin (ish haqi qaytgani alohida keladi).
      return workerIds.map((workerId) => ({
        workerId,
        penalty: 0,
        status: 'off' as const,
        ordinal: null,
        quota: null,
        mode: rule.mode,
      }));
    }

    const isClient = isClientRewashReturn(logs[0].returnedByRole);
    const split = resolveRewashSplit(
      {
        rewashSplitInternalWasherPercent: rule.internalWasherPercent,
        rewashSplitClientWasherPercent: rule.clientWasherPercent,
      },
      isClient,
    );
    const byLog = distributeRewashEventAmount(logs, fixed, split);

    // Limit oynasi: oy boshi yoki qoida kuchga kirgan payt (qaysi biri
    // keyin). Jarima oy o'rtasida YOQILSA, undan oldingi qaytarishlar
    // «bepul limit» ni yeb qo'ymaydi.
    const monthStart = rewashWindowStart(rule, rewashMonthStart(now));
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

    // Xodim bo'yicha xulosa — bildirishnoma («4-qaytish, limit tugagan»).
    const summary = new Map<string, RewashChargeSummary>();
    const quota = rule.mode === RewashPenaltyMode.PER_RETURN ? null : rule.freeQuota;

    for (const log of logs) {
      const amount = roundMoney(byLog.get(log.id) ?? 0);
      const counters = await this.monthCounters(
        manager,
        companyId,
        log.workerId,
        monthStart,
        logs.map((l) => l.id),
      );
      const entry =
        summary.get(log.workerId) ??
        ({
          workerId: log.workerId,
          penalty: 0,
          status: 'no_share',
          ordinal: counters.returnsBefore + 1,
          quota,
          mode: rule.mode,
        } satisfies RewashChargeSummary);
      summary.set(log.workerId, entry);
      if (amount <= 0) continue;

      const chargeable = isReturnChargeable({
        mode: rule.mode,
        freeQuota: rule.freeQuota,
        ...counters,
      });
      if (!chargeable) {
        if (entry.status !== 'charged') entry.status = 'free';
        continue;
      }
      entry.status = 'charged';
      entry.penalty = roundMoney(entry.penalty + amount);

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
    return [...summary.values()];
  }

  /**
   * Shu oyda xodimning oldingi qaytarishlari. Bitta QAYTARISH = bitta buyum
   * + bitta qaytarish payti: bir gilamda ikkita ish yozuvi bo'lsa ham bu
   * bitta qaytarish, lekin o'sha gilam ikkinchi marta qaytsa — bu IKKINCHI
   * xato. Faqat hozir hisoblanayotgan yozuvlar chiqariladi.
   *
   * Ilgari sanoq `COUNT(DISTINCT order_item_id)` va joriy BUYUM chiqarib
   * tashlanardi: bir gilam qayta qaytganda uning birinchi qaytishi
   * sanoqdan tushib qolardi va «3 tasi bepul» limitidan oshgan xodimga
   * jarima yozilmasdi («Qayta yuvish» sahifasida ko'rinib qolgan).
   */
  private async monthCounters(
    manager: EntityManager,
    companyId: string,
    workerId: string,
    monthStart: Date,
    currentLogIds: string[],
  ): Promise<{ returnsBefore: number; chargedBefore: number }> {
    const returnKey =
      "w.order_item_id::text || '|' || date_trunc('second', w.returned_at)::text";
    const base = manager
      .createQueryBuilder(OrderItemWorkLog, 'w')
      .select(`COUNT(DISTINCT ${returnKey})`, 'cnt')
      .where('w.company_id = :companyId', { companyId })
      .andWhere('w.worker_id = :workerId', { workerId })
      .andWhere('w.status = :status', { status: WorkLogStatus.RETURNED })
      .andWhere('w.returned_at >= :monthStart', { monthStart })
      .andWhere('w.id NOT IN (:...currentLogIds)', { currentLogIds });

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
