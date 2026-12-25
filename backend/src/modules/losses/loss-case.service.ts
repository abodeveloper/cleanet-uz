import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import {
  LossCaseKind,
  LossCaseOutcome,
  LossCaseStatus,
  OrderLifecycleStatus,
} from '../../common/enums';
import {
  COMPANY_TIMINGS,
  resolveTiming,
} from '../../common/settings/timing-rules';

export interface OpenLossCaseInput {
  companyId: string;
  orderId: string;
  orderItemId: string;
  kind: LossCaseKind;
  fromStatus: OrderLifecycleStatus | null;
  reason: string | null;
  openedById: string | null;
}

export interface CloseLossCaseFromFlowInput {
  companyId: string;
  orderItemId: string;
  outcome: LossCaseOutcome;
  conclusion: string;
  closedById: string | null;
}

/**
 * Yo'qotish ISHINI oqim bilan bog'lovchi qatlam.
 *
 * Ish buyum yo'qolgan JOYDA ochiladi va buyum qaytgan (yoki xato yozuv deb
 * bekor qilingan) joyda yopiladi — hammasi o'sha biznes TRANZAKSIYASI
 * ichida. Aks holda «buyum yo'qolgan, lekin ishi yo'q» degan yarim holat
 * paydo bo'lardi va u ro'yxatga umuman tushmasdi.
 *
 * Servis ataylab kichkina va `modules/orders` ni BILMAYDI: bog'lanish
 * yo'nalishi bitta tomonga — buyurtma sohalari yo'qotish ishini biladi,
 * teskarisi emas.
 */
@Injectable()
export class LossCaseService {
  constructor(
    @InjectRepository(OrderItemLossCase)
    private readonly caseRepo: Repository<OrderItemLossCase>,
  ) {}

  /**
   * Buyum bo'yicha ish — tovon/jarima yozilganda unga bog'lash uchun.
   *
   * Ochig'i bo'lmasa oxirgi yopilgani qaytadi: pul ish yopilgandan keyin
   * ham kelishi mumkin (mijoz bilan gaplashuv cho'zilgan), va u baribir
   * o'sha yo'qotishning puli.
   */
  async findCaseIdForItem(
    companyId: string,
    orderItemId: string,
  ): Promise<string | null> {
    const open = await this.caseRepo.findOne({
      where: { companyId, orderItemId, status: Not(LossCaseStatus.RESOLVED) },
      order: { openedAt: 'DESC' },
      select: ['id'],
    });
    if (open) return open.id;
    const last = await this.caseRepo.findOne({
      where: { companyId, orderItemId },
      order: { openedAt: 'DESC' },
      select: ['id'],
    });
    return last?.id ?? null;
  }

  /**
   * Yo'qotish qayd etilganda ish ochadi.
   *
   * Ochiq ish allaqachon bo'lsa YANGISI yaratilmaydi (bazada ham qisman
   * unikal indeks bor) — takroriy chaqiruv xavfsiz bo'lsin.
   */
  async open(
    manager: EntityManager,
    input: OpenLossCaseInput,
  ): Promise<OrderItemLossCase> {
    const repo = manager.getRepository(OrderItemLossCase);
    const existing = await repo.findOne({
      where: {
        companyId: input.companyId,
        orderItemId: input.orderItemId,
        status: Not(LossCaseStatus.RESOLVED),
      },
    });
    if (existing) return existing;

    const openedAt = new Date();
    const dueAt = await this.resolveDueAt(manager, input.companyId, openedAt);

    return repo.save(
      repo.create({
        companyId: input.companyId,
        orderId: input.orderId,
        orderItemId: input.orderItemId,
        kind: input.kind,
        fromStatus: input.fromStatus,
        reason: input.reason,
        status: LossCaseStatus.OPEN,
        openedAt,
        openedById: input.openedById,
        dueAt,
      }),
    );
  }

  /**
   * Buyumning O'ZI o'zgargani uchun ish yopiladi: topildi yoki «xato yozuv edi».
   *
   * Bu yerda alohida hodisa YOZILMAYDI — `ORDER_ITEM_FOUND` /
   * `ORDER_ITEM_CANCELLED` allaqachon xabar beradi va ikkinchi bildirishnoma
   * shovqin bo'lardi. Qo'lda yopishda esa (`/losses/:id/resolve`) hodisa
   * yoziladi: u yerda boshqa hech qanday iz qolmaydi.
   */
  async closeFromFlow(
    manager: EntityManager,
    input: CloseLossCaseFromFlowInput,
  ): Promise<OrderItemLossCase | null> {
    const repo = manager.getRepository(OrderItemLossCase);
    // OXIRGI ish, ochiq bo'lmasa ham: qo'lda yopilgan («tovon to'lanmaydi»)
    // gilam keyin topilishi mumkin. Faqat ochig'i olinsa ish eski natijada
    // qolib, hisobot topilgan gilamni topilmagan deb ko'rsatardi. Oldingi
    // qaror jurnalda (`LOSS_CASE_RESOLVED`) saqlanadi.
    const last = await repo.findOne({
      where: { companyId: input.companyId, orderItemId: input.orderItemId },
      order: { openedAt: 'DESC' },
    });
    if (!last) return null;

    last.status = LossCaseStatus.RESOLVED;
    last.outcome = input.outcome;
    last.conclusion = input.conclusion;
    last.closedAt = new Date();
    last.closedById = input.closedById;
    return repo.save(last);
  }

  /**
   * Tergov muddati. Sozlama 0 bo'lsa — muddat YO'Q (eslatma ham yuborilmaydi),
   * ish esa baribir ochiladi va ro'yxatda turadi.
   */
  async computeDueAt(
    manager: EntityManager,
    companyId: string,
    from: Date,
  ): Promise<Date | null> {
    const company = await manager.getRepository(Company).findOne({
      where: { id: companyId },
      select: ['id', 'timingRules'],
    });
    const days = resolveTiming(
      COMPANY_TIMINGS.LOSS_INVESTIGATION_DAYS,
      company?.timingRules ?? null,
    );
    if (days <= 0) return null;
    const due = new Date(from);
    due.setDate(due.getDate() + days);
    return due;
  }

  private async resolveDueAt(
    manager: EntityManager,
    companyId: string,
    from: Date,
  ): Promise<Date | null> {
    return this.computeDueAt(manager, companyId, from);
  }
}
