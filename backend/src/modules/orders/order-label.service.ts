import { serviceItemName } from '../../common/settings/service-catalog';
import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Not, Repository } from 'typeorm';
import {
  COMPANY_ACTIONS,
} from '../../common/permissions/action-permissions';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { TenantService } from '../../common/services/tenant.service';
import {
  OrderIntakeReason,
  OrderLifecycleStatus,
  PaymentStatus,
  ServiceUnitType,
  UserRole,
  isTerminalItemStatus,
} from '../../common/enums';
import { liveOrderItems } from '../../common/utils/order-items.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import {
  itemPriceParts,
  mergeWorkLines,
} from '../../common/utils/order-pricing.util';
import { canPerformPackLabor } from '../../common/utils/workshop-labor.util';
import { queueActor } from '../../common/utils/workshop-worker';
import { Company } from '../../entities/company.entity';
import { withPendingWaivers } from '../telegram-bot/customer-balance';
import {
  customerDiscountLines,
  customerTotals,
} from '../telegram-bot/telegram-order-format';
import { Payment } from '../../entities/payment.entity';
import { ItemLabelEvent } from '../../entities/item-label-event.entity';
import { Order } from '../../entities/order.entity';
import { OrderItem } from '../../entities/order-item.entity';
import {
  LABEL_PROOF_STEPS,
  LabelProofStep,
  LabelScanMethod,
  canReprintFreely,
  labelScanProblem,
  pickupLabelGap,
  generateLabelCode,
  hasLabelProof,
  labelProofAt,
  intakeLabelGap,
  isLabelEntryLocked,
  isLabelCodeShape,
  normalizeLabelCode,
  type UsedLabelProof,
} from './item-label-rules';

/**
 * Buyum yorlig'i: kod berish, chop etish ma'lumoti, skaner va qabul to'sig'i.
 * `label_code` entity'da `select: false` va faqat yozishda bir marta qaytadi:
 * bir kodli ikki yorliq chiqmasin.
 */
@Injectable()
export class OrderLabelService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(ItemLabelEvent)
    private readonly eventRepo: Repository<ItemLabelEvent>,
    private readonly tenantService: TenantService,
    private readonly companyPermissions: CompanyPermissionsService,
  ) {}

  /**
   * Yorliq shu buyurtmaga majburiymi: sozlama yoniq va buyum yoqilgandan
   * KEYIN qo'lga tegadi — buyurtma o'shandan keyin ochilgan, gilam undan
   * keyin olingan yoki hali sexga yetmagan (mijozda / mashinada). Ilgari
   * faqat ochilgan sana qaralardi va yoqishdan oldin ochilgan, hali mijoz
   * uyidagi buyurtmada yorliq chiqmasdi (foydalanuvchi topgan). Sexga
   * allaqachon kirgan eski buyumlar oddiy usulda tugaydi. Taqqoslash bazada:
   * `created_at` mintaqasiz ustun, JS'da o'qilsa surilardi.
   */
  async required(orderId: string): Promise<boolean> {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.orderRepo
      .createQueryBuilder('o')
      .innerJoin(Company, 'c', 'c.id = o.company_id')
      .select('c.item_labels_enabled', 'enabled')
      .addSelect(
        `(o.created_at >= c.item_labels_enabled_at
          OR o.picked_up_at >= c.item_labels_enabled_at
          OR (o.picked_up_at IS NULL AND o.status IN ('pending', 'in_transit', 'pending_intake')))`,
        'after',
      )
      .where('o.id = :orderId AND o.company_id = :companyId', {
        orderId,
        companyId,
      })
      .getRawOne<{ enabled: boolean; after: boolean | null }>();
    return Boolean(row?.enabled && row.after);
  }

  /** Qabul kartasidagi ro'yxat. Kod qaytmaydi. */
  async checklist(orderId: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    const userId = user.userId;
    // Kodi bor, lekin «chop etilgan» belgisi yo'q — yorliq chiqqandan keyin
    // buyum o'zgargan (`labelOutdated`): qo'ldagi yorliq eski ma'lumotli.
    const coded = new Set(
      (
        await this.itemRepo.find({
          where: { orderId, companyId: order.companyId, labelCode: Not(IsNull()) },
          select: ['id'],
        })
      ).map((i) => i.id),
    );
    return {
      required: await this.required(orderId),
      canReprint: this.isFirstIntake(order),
      items: this.sortedLive(order).map((i) => ({
        id: i.id,
        shortId: i.shortId,
        serviceName: i.service?.name ?? null,
        itemName: i.service ? serviceItemName(i.service) : null,
        printed: !!i.labelPrintedAt,
        stale: !i.labelPrintedAt && coded.has(i.id),
        scanned: !!i.intakeScannedAt,
        pickupScanned: !!i.pickupScannedAt,
        proofSteps: LABEL_PROOF_STEPS.filter((step) =>
          hasLabelProof(i, step, userId),
        ),
        skipped: !!i.labelSkippedAt,
        // Skaner oynasidagi «Qolganlar» ro'yxati: odam stoldan qaysi gilamni
        // izlashini o'lchamidan taniydi.
        width: i.width,
        length: i.length,
        area: i.area,
        unitType: i.service?.unitType ?? null,
        quantity: i.quantity,
      })),
    };
  }

  /** Hali yorlig'i yo'q gilamlarga kod beradi. Bor yorliq qayta chiqmaydi. */
  async print(orderId: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    await this.assertCanLabel(order, user);
    const labels = [];
    for (const item of this.sortedLive(order)) {
      if (item.labelPrintedAt) continue;
      const code = await this.assignCode(item);
      await this.record(item.id, 'printed', user, {});
      labels.push(await this.labelView(order, item, code));
    }
    return { labels };
  }

  /**
   * Bitta gilamning yorlig'ini qayta chop etish — har doim YANGI kod, eskisi
   * o'ladi: bir kodli ikki yorliq boshqa gilamga yopishib ketardi. Birinchi
   * qabulda, skanerlanmagan gilamda bu oddiy ish (printer xatosi). Aks holda
   * skanerlashni aylanib o'tish yo'li: `ITEM_LABEL_REISSUE` va sabab shart.
   */
  async reissue(itemId: string, reason: string | undefined, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.itemRepo.findOne({ where: { id: itemId, companyId } });
    if (!row) throw new NotFoundException('Buyum topilmadi');
    const order = await this.loadOrder(row.orderId);
    const item = order.items.find((i) => i.id === itemId) ?? row;
    if (!liveOrderItems(order.items).some((i) => i.id === itemId)) {
      throw new BadRequestException('Bu buyum buyurtmadan chiqib ketgan');
    }
    const routine = canReprintFreely({
      firstIntake: this.isFirstIntake(order),
      scanned: !!item.intakeScannedAt,
    });
    if (routine) {
      await this.assertCanLabel(order, user);
    } else {
      await this.assertCanReissue(user);
      if (!reason?.trim()) {
        throw new BadRequestException('Sababini yozing');
      }
    }
    const code = await this.assignCode(item);
    await this.itemRepo.update(
      { id: itemId, companyId },
      { intakeScannedAt: null, pickupScannedAt: null, labelSkippedAt: null },
    );
    await this.record(itemId, 'reissued', user, { reason: reason?.trim() });
    return { labels: [await this.labelView(order, item, code)] };
  }

  /** Haydovchi mijoz uyida yorliqni yopishtirib tasdiqlaydi. */
  async pickupScan(
    orderId: string,
    rawCode: string,
    method: LabelScanMethod,
    user: AuthUser,
  ) {
    const order = await this.loadOrder(orderId);
    await this.assertCanLabel(order, user);
    const item = await this.findByCode(rawCode, user);
    if (item.orderId !== orderId) {
      throw new BadRequestException('Bu yorliq boshqa buyurtmaniki');
    }
    const problem = labelScanProblem(item.itemStatus);
    if (problem) throw new BadRequestException(problem);
    await this.itemRepo.update(
      { id: item.id, companyId: item.companyId },
      { pickupScannedAt: new Date(), labelSkippedAt: null },
    );
    await this.record(item.id, 'scanned', user, { method, stage: 'pickup' });
    return { itemId: item.id, shortId: item.shortId };
  }

  /**
   * Printer ishlamadi: ish mijoz oldida to'xtamaydi, haydovchi marker bilan
   * belgilaydi. Bu aylanib o'tish emas: yorliqsiz buyum sexga qabuldan o'tmaydi.
   * Har holat izga tushadi, rahbar kim tez-tez bosayotganini ko'radi.
   */
  async skipPickupLabels(orderId: string, reason: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    await this.assertCanLabel(order, user);
    const items = liveOrderItems(order.items).filter((i) => !i.pickupScannedAt);
    const at = new Date();
    for (const item of items) {
      await this.itemRepo.update(
        { id: item.id, companyId: order.companyId },
        { labelSkippedAt: at },
      );
      await this.record(item.id, 'skipped', user, {
        stage: 'pickup',
        reason: reason.trim(),
      });
    }
    return { count: items.length };
  }

  /** `confirmPickupInVan`: har buyum yorlig'i chop etilgan yoki printer xatosi aytilgan. */
  async assertPickupReady(orderId: string, items: OrderItem[]) {
    if (!(await this.required(orderId))) return;
    const gap = pickupLabelGap(items);
    if (gap > 0) {
      throw new BadRequestException(
        `${gap} ta buyumga yorliq chop etilmagan — chop eting yoki «Printer ishlamadi» ni belgilang`,
      );
    }
  }

  /**
   * Qadoqqa yakuniy yorliq. Kod YANGILANADI: qadoqlangach eski yorliq ichkarida
   * qoladi va keyingi bosqichlar qadoq ustidagini skanerlaydi. Qog'oz tiqilsa
   * qayta chiqaraveradi, buyum qadoqlovchida turgan ekan.
   */
  async finalLabel(itemId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const row = await this.itemRepo.findOne({ where: { id: itemId, companyId } });
    if (!row) throw new NotFoundException('Buyum topilmadi');
    if (row.itemStatus !== OrderLifecycleStatus.PACKAGED) {
      throw new BadRequestException('Yakuniy yorliq qadoqlangan buyumga chiqadi');
    }
    const actor = await queueActor(this.itemRepo.manager, user, 'pack');
    if (!canPerformPackLabor(actor.role)) await this.assertCanIntake(user);
    const order = await this.loadOrder(row.orderId);
    const item = order.items.find((i) => i.id === itemId) ?? row;
    const at = new Date();
    await this.itemRepo.update({ id: itemId, companyId }, { finalLabelAt: at });
    item.finalLabelAt = at;
    const code = await this.assignCode(item);
    await this.record(itemId, 'final', user, {});
    return { labels: [await this.labelView(order, item, code)] };
  }

  /**
   * Buyurtma yorlig'i — sexdan berishda, raqamlar eng yangi paytda. Mijozga
   * «Kechish» ham «Chegirma» bo'lib ko'rinadi (`customerTotals`, bot bilan bir
   * qoida), kutilayotgan kechish ham ayiriladi (`withPendingWaivers`).
   */
  async orderSummary(orderId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const canDispatch = await this.companyPermissions.can(
      companyId,
      user.userId,
      user.role,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
    );
    if (!canDispatch) await this.assertCanIntake(user);
    const loaded = await this.loadOrder(orderId);
    const [order] = await withPendingWaivers(this.orderRepo.manager, [loaded]);
    const totals = customerTotals(order);
    const payments = await this.orderRepo.manager.getRepository(Payment).find({
      where: { orderId, companyId, status: PaymentStatus.COMPLETED },
      select: ['id', 'paymentMethod'],
    });
    return {
      ...(await this.brand()),
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? null,
      itemCount: liveOrderItems(order.items).length,
      lines: this.serviceLines(order),
      works: this.workLines(order),
      subtotal: totals.subtotal,
      discounts: customerDiscountLines(order),
      total: totals.final,
      paid: totals.paid,
      paidMethods: [...new Set(payments.map((p) => p.paymentMethod))],
      remaining: totals.remaining,
    };
  }

  /**
   * Chek qatorlari — XIZMAT, ichida NARX bo'yicha: gilamlar har xil narxda
   * yuvilishi mumkin, shuning uchun bir narxdagilar bitta qator
   * («2 ta · 12 m² × 15 000»), boshqa narx — alohida qator. 6 ta gilam olti
   * qator emas (chek 58×60 ga sig'maydi), lekin yagona «18 m²» narxni ham
   * yashirmaydi (oldin narx har xil bo'lsa umuman ko'rsatilmasdi).
   */
  private partsOf(order: Order, item: OrderItem) {
    return itemPriceParts(
      item,
      item.service,
      order.servicePriceOverrides,
      item.serviceId,
      order,
      order.addonPricing,
    );
  }

  /** «Yig'ib olish · 18 m² × 1 000» — «ichida» hisobida bo'sh. */
  private workLines(order: Order) {
    return mergeWorkLines(
      this.sortedLive(order)
        .filter((i) => i.service)
        .map((i) => ({
          unitType: i.service.unitType,
          works: this.partsOf(order, i).works,
        })),
    ).map((w) => ({ ...w, total: Math.round(w.total) }));
  }

  private serviceLines(order: Order) {
    type Row = { count: number; measure: number; unitPrice: number; total: number };
    const groups = new Map<
      string,
      { name: string; unitType: string | null; count: number; total: number; rows: Map<number, Row> }
    >();
    for (const item of this.sortedLive(order)) {
      const service = item.service;
      const group = groups.get(item.serviceId) ?? {
        // Chek — mijoz qog'ozi: BUYUM nomi («Gilam · 3 ta»), xizmat nomi emas.
        name: service ? serviceItemName(service) : '',
        unitType: service?.unitType ?? null,
        count: 0,
        total: 0,
        rows: new Map<number, Row>(),
      };
      // Alohida hisoblangan ishlar o'z qatorida (`workLines`).
      const { washPrice: unitPrice, washTotal: total } = this.partsOf(
        order,
        item,
      );
      const pieces = service?.unitType === ServiceUnitType.PIECE;
      const row = group.rows.get(unitPrice) ?? { count: 0, measure: 0, unitPrice, total: 0 };
      row.count += pieces ? item.quantity : 1;
      row.measure += pieces ? item.quantity : Number(item.area) || 0;
      row.total += total;
      group.rows.set(unitPrice, row);
      group.count += pieces ? item.quantity : 1;
      group.total += total;
      groups.set(item.serviceId, group);
    }
    return [...groups.values()].map((g) => ({
      name: g.name,
      unitType: g.unitType,
      count: g.count,
      total: Math.round(g.total),
      rows: [...g.rows.values()].map((r) => ({
        count: r.count,
        measure: Math.round(r.measure * 100) / 100,
        unitPrice: r.unitPrice,
        total: Math.round(r.total),
      })),
    }));
  }

  /**
   * Sexga qabulda kod o'qildi — HECH NARSA yozilmaydi, faqat buyum kartasi:
   * odam qo'lidagi gilam yorliqdagiga mosligini ko'rib, keyin «Ha, shu buyum»
   * (`intakeScan`) yoki «Mos emas» (`intakeMismatch`) bosadi. Yorliqni haydovchi
   * mijoz uyida yopishtiradi — boshqa gilamga yopishgani faqat shu yerda
   * ushlanadi. Boshqa buyurtma va qabul kutmayotgan buyum XATO emas, holat:
   * oyna ularni alohida ko'rsatadi (`#152 ni ochish`).
   */
  async intakeCheck(orderId: string, rawCode: string, user: AuthUser) {
    await this.assertCanIntake(user);
    const found = await this.findByCode(rawCode, user);
    const { order, item, view } = await this.scanView(found);
    if (found.orderId !== orderId) {
      // Boshqa buyurtmaning gilami — QAYERDA ekani aytiladi. Sexda ishlanayotgan
      // bo'lsa «o'sha buyurtma bilan qabul qiling» yolg'on yo'l edi
      // (foydalanuvchi ko'rsatgan): gilam aralashib ketgan, uni o'z joyiga
      // qaytarish kerak.
      return {
        status: 'other_order' as const,
        item: view,
        itemStatus: item.itemStatus,
        awaitingIntake: labelScanProblem(item.itemStatus) === null,
        otherOrder: { id: order.id, orderNumber: order.orderNumber },
      };
    }
    const problem = labelScanProblem(item.itemStatus);
    if (problem) return { status: 'problem' as const, item: view, problem };
    if (item.intakeScannedAt) {
      return {
        status: 'already' as const,
        item: view,
        scannedAt: item.intakeScannedAt.toISOString(),
      };
    }
    return { status: 'ok' as const, item: view };
  }

  /**
   * «Mos emas»: yorliq qo'ldagi gilamniki emas. Buyum qabul qilinMAYDI, faqat
   * iz qoladi — rahbar kim, qaysi buyurtmada nomuvofiqlik topganini ko'radi.
   */
  async intakeMismatch(orderId: string, rawCode: string, user: AuthUser) {
    await this.assertCanIntake(user);
    const item = await this.findByCode(rawCode, user);
    if (item.orderId !== orderId) {
      throw new BadRequestException('Bu buyum boshqa buyurtmadan');
    }
    await this.record(item.id, 'mismatch', user, { stage: 'intake' });
    return { itemId: item.id, shortId: item.shortId };
  }

  /** Sexga qabulda gilamni belgilash. */
  async intakeScan(
    orderId: string,
    rawCode: string,
    method: LabelScanMethod,
    user: AuthUser,
  ) {
    await this.assertCanIntake(user);
    const item = await this.findByCode(rawCode, user);
    if (item.orderId !== orderId) {
      const other = await this.orderRepo.findOne({
        where: { id: item.orderId, companyId: item.companyId },
        select: ['id', 'orderNumber'],
      });
      throw new BadRequestException(
        `Bu buyum boshqa buyurtmadan: № ${other?.orderNumber ?? '—'}`,
      );
    }
    const problem = labelScanProblem(item.itemStatus);
    if (problem) throw new BadRequestException(problem);
    await this.itemRepo.update(
      { id: item.id, companyId: item.companyId },
      { intakeScannedAt: new Date() },
    );
    await this.record(item.id, 'scanned', user, { method, stage: 'intake' });
    return { itemId: item.id, shortId: item.shortId };
  }

  /**
   * Bosqich skaneri — kod kimniki (HECH NARSA yozmaydi). Qabuldan farqi:
   * yorliq qabulda tekshirilgan, shuning uchun «ok» bo'lsa mijoz darhol
   * `proof` ni chaqiradi (tasdiq tugmasi yo'q, faqat «Bekor qilish»). Bu yerdan
   * faqat to'xtatadigan holatlar keladi: boshqa buyurtma, shu amalga tegishli
   * bo'lmagan buyum, chiqib ketgan buyum.
   */
  async proofCheck(
    orderId: string,
    input: { code: string; step: LabelProofStep; itemId?: string },
    user: AuthUser,
  ) {
    const found = await this.findByCode(input.code, user);
    const { order, item, view } = await this.scanView(found);
    if (found.orderId !== orderId) {
      return {
        status: 'other_order' as const,
        item: view,
        itemStatus: item.itemStatus,
        awaitingIntake: false,
        otherOrder: { id: order.id, orderNumber: order.orderNumber },
      };
    }
    if (input.itemId && item.id !== input.itemId) {
      return { status: 'wrong_item' as const, item: view };
    }
    if (isTerminalItemStatus(item.itemStatus)) {
      return {
        status: 'problem' as const,
        item: view,
        problem: labelScanProblem(item.itemStatus) ?? '',
      };
    }
    if (hasLabelProof(item, input.step, user.userId)) {
      return {
        status: 'already' as const,
        item: view,
        scannedAt: labelProofAt(item.labelProofs?.[input.step]) ??
          new Date().toISOString(),
      };
    }
    return { status: 'ok' as const, item: view };
  }

  /**
   * «Bekor qilish»: noto'g'ri buyum skanerlangan — isbot olib tashlanadi.
   * Faqat hali amal qilayotgan isbot (aks holda bajarilgan amal izini
   * o'chirish bo'lardi va u allaqachon o'tib ketgan).
   */
  async proofUndo(
    orderId: string,
    input: { itemId: string; step: LabelProofStep },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const item = await this.itemRepo.findOne({
      where: { id: input.itemId, orderId, companyId },
    });
    if (!item) throw new NotFoundException('Buyum topilmadi');
    if (!hasLabelProof(item, input.step, user.userId)) {
      return { itemId: item.id };
    }
    await this.dropProofs(
      this.itemRepo.manager,
      companyId,
      [item.id],
      input.step,
    );
    await this.record(item.id, 'proof_undo', user, { stage: input.step });
    return { itemId: item.id };
  }

  /**
   * Bosqich isboti: amal oldidan yorliq skanerlanadi. Kim qila olishini amalning
   * o'zi tekshiradi, bu yerda faqat «buyum qo'lda» degan dalil yoziladi.
   */
  async proof(
    orderId: string,
    input: {
      code: string;
      method: LabelScanMethod;
      step: LabelProofStep;
      itemId?: string;
    },
    user: AuthUser,
  ) {
    const item = await this.findByCode(input.code, user);
    if (item.orderId !== orderId || (input.itemId && item.id !== input.itemId)) {
      throw new BadRequestException('Bu boshqa buyumning yorlig‘i');
    }
    if (isTerminalItemStatus(item.itemStatus)) {
      throw new BadRequestException(labelScanProblem(item.itemStatus) ?? '');
    }
    // Bazaning o'zida qo'shiladi: tsex «berdim», haydovchi «oldim» ni bir paytda
    // skanerlasa, butun ustunni qayta yozish bittasini o'chirib yuborardi.
    await this.itemRepo.query(
      `UPDATE order_items
          SET label_proofs = COALESCE(label_proofs, '{}'::jsonb)
                || jsonb_build_object($3::text, $4::jsonb)
        WHERE id = $1 AND company_id = $2`,
      [
        item.id,
        item.companyId,
        input.step,
        JSON.stringify({ at: new Date().toISOString(), by: user.userId }),
      ],
    );
    await this.record(item.id, 'scanned', user, {
      method: input.method,
      stage: input.step,
    });
    return { itemId: item.id, shortId: item.shortId };
  }

  /**
   * Bitta buyum amali: yorlig'i bor buyum skanerlanmagan bo'lsa o'tmaydi.
   * Isbot BIR MARTALIK, lekin amal BAJARILGANDA o'chadi: chaqiruvchi qaytgan
   * qiymatni o'z tranzaksiyasi oxirida `consume` ga beradi. Ilgari shu yerda
   * o'chardi — formadagi xato (masalan ulushlar 110%) yoki to'siq bo'lsa, odam
   * qo'lidagi buyumni qaytadan skanerlashi kerak edi (2026-12-23).
   */
  async assertItemProof(
    item: OrderItem,
    step: LabelProofStep,
    user: AuthUser,
  ): Promise<UsedLabelProof> {
    if (!item.labelPrintedAt) return null;
    if (hasLabelProof(item, step, user.userId)) {
      return { companyId: item.companyId, itemIds: [item.id], step };
    }
    if (await this.required(item.orderId)) {
      throw new BadRequestException(
        `${item.shortId} yorlig'ini avval skanerlang`,
      );
    }
    return null;
  }

  /** Buyurtma amali: hamma tirik buyum shu bosqichda skanerlangan bo'lsin. */
  async assertOrderProof(
    orderId: string,
    step: LabelProofStep,
    user: AuthUser,
  ): Promise<UsedLabelProof> {
    if (!(await this.required(orderId))) return null;
    const order = await this.loadOrder(orderId);
    const labeled = liveOrderItems(order.items).filter((i) => i.labelPrintedAt);
    const missing = labeled.filter(
      (i) => !hasLabelProof(i, step, user.userId),
    ).length;
    if (missing > 0) {
      throw new BadRequestException(`${missing} ta buyum skanerlanmagan`);
    }
    return {
      companyId: order.companyId,
      itemIds: labeled.map((i) => i.id),
      step,
    };
  }

  /**
   * Ishlatilgan isbot o'chadi — keyingi amal yana skaner so'raydi. Amal
   * tranzaksiyasining OXIRIDA: undan oldin buyumlar xotiradagi eski
   * `labelProofs` bilan saqlansa isbot qaytib kelib qolardi.
   */
  async consume(manager: EntityManager, used: UsedLabelProof): Promise<void> {
    if (!used) return;
    await this.dropProofs(manager, used.companyId, used.itemIds, used.step);
  }

  private async dropProofs(
    manager: EntityManager,
    companyId: string,
    itemIds: string[],
    step: LabelProofStep,
  ): Promise<void> {
    if (!itemIds.length) return;
    await manager.query(
      `UPDATE order_items SET label_proofs = label_proofs - $3::text
        WHERE company_id = $1 AND id = ANY($2::uuid[])`,
      [companyId, itemIds, step],
    );
  }

  /**
   * Sexdan berish — IKKI tomon: sex «berdim», haydovchi «oldim», har biri o'zi
   * skanerlaydi. Bitta tomonning skaneri ikkinchisini isbotlamaydi: gilam
   * yo'qolsa aynan shu ikki qayddan kimda ekani ko'rinadi.
   */
  async assertReleaseProof(
    orderId: string,
    user: AuthUser,
  ): Promise<UsedLabelProof> {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      select: ['id', 'deliveryDriverId'],
    });
    const isDriver =
      user.role === UserRole.DRIVER && order?.deliveryDriverId === user.userId;
    return this.assertOrderProof(orderId, isDriver ? 'load' : 'dispatch', user);
  }

  /** Istalgan joyda: skanerlangan gilam kimniki. */
  async lookup(rawCode: string, method: LabelScanMethod, user: AuthUser) {
    const item = await this.findByCode(rawCode, user);
    await this.record(item.id, 'scanned', user, { method, stage: 'lookup' });
    return { itemId: item.id, orderId: item.orderId, shortId: item.shortId };
  }

  /** `confirmIntake`: hamma gilam yorliqli va skanerlangan bo'lmasa qabul yo'q. */
  async assertIntakeReady(orderId: string, items: OrderItem[]) {
    if (!(await this.required(orderId))) return;
    const { unprinted, unscanned } = intakeLabelGap(items);
    if (unprinted > 0) {
      throw new BadRequestException(
        `${unprinted} ta buyumga yorliq chop etilmagan`,
      );
    }
    if (unscanned > 0) {
      throw new BadRequestException(
        `${unscanned} ta buyum skanerlanmagan — yorliqni skanerlang yoki kodini kiriting`,
      );
    }
  }

  /** Keyingi qaytishda qayta skanerlansin: belgi shu qabulga tegishli. */
  async clearIntakeScans(orderId: string, manager: EntityManager) {
    await manager.update(
      OrderItem,
      { orderId, companyId: this.tenantService.requireCompanyId() },
      { intakeScannedAt: null },
    );
  }

  private sortedLive(order: Order) {
    return [...liveOrderItems(order.items)].sort((a, b) =>
      a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
    );
  }

  private isFirstIntake(order: Order) {
    return (
      order.status === OrderLifecycleStatus.PENDING ||
      order.status === OrderLifecycleStatus.IN_TRANSIT ||
      order.intakeReason === OrderIntakeReason.PICKUP
    );
  }

  private async loadOrder(orderId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({
      where: { id: orderId, companyId },
      relations: ['items', 'items.service', 'customer'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  private async assertCanIntake(user: AuthUser) {
    const can = await this.companyPermissions.can(
      this.tenantService.requireCompanyId(),
      user.userId,
      user.role,
      COMPANY_ACTIONS.INTAKE_CONFIRM,
    );
    if (!can) throw new ForbiddenException("Tsexga qabul qilishga ruxsat yo'q");
  }

  /**
   * Haydovchi faqat O'Z buyurtmasida, sexga topshirguncha: gilam o'sha paytda
   * uning qo'lida. Qolganlarga qabul huquqi.
   */
  private async assertCanLabel(order: Order, user: AuthUser) {
    const atDriver =
      user.role === UserRole.DRIVER &&
      order.driverId === user.userId &&
      (order.status === OrderLifecycleStatus.PENDING ||
        order.status === OrderLifecycleStatus.IN_TRANSIT);
    if (!atDriver) await this.assertCanIntake(user);
  }

  private async assertCanReissue(user: AuthUser) {
    const can = await this.companyPermissions.can(
      this.tenantService.requireCompanyId(),
      user.userId,
      user.role,
      COMPANY_ACTIONS.ITEM_LABEL_REISSUE,
    );
    if (!can) throw new ForbiddenException("Yangi yorliq berishga ruxsat yo'q");
  }

  /** Kod to'qnashsa (unikal indeks) qayta urinadi. */
  private async assignCode(item: OrderItem) {
    const companyId = item.companyId;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = generateLabelCode();
      const taken = await this.itemRepo.existsBy({ companyId, labelCode: code });
      if (taken) continue;
      const at = new Date();
      await this.itemRepo.update(
        { id: item.id, companyId },
        { labelCode: code, labelPrintedAt: at },
      );
      item.labelPrintedAt = at;
      return code;
    }
    throw new BadRequestException("Yorliq kodini yaratib bo'lmadi, qayta urining");
  }

  private async findByCode(rawCode: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    await this.assertNotGuessing(user);
    const code = normalizeLabelCode(rawCode);
    // Shakli yorliq kodiga o'xshamaydi — begona QR (havola, Wi-Fi, mahsulot
    // kodi). Bu taxmin qilish EMAS: xato urinishga sanalsa gilam qadog'idagi
    // QR'ni skanerlagan xodim bloklanib qolardi.
    if (!isLabelCodeShape(code)) {
      throw new BadRequestException('Bu buyum yorlig‘ining kodi emas — yorliqdagi 6 belgili kodni kiriting');
    }
    const item = await this.itemRepo.findOne({ where: { companyId, labelCode: code } });
    if (!item) {
      await this.record(null, 'failed', user, {});
      throw new BadRequestException('Bunday yorliq kodi topilmadi');
    }
    return item;
  }

  private async assertNotGuessing(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const company = await this.companyRepo.findOne({
      where: { id: companyId },
      select: ['id', 'itemLabelBadLimit', 'itemLabelBadWindowMinutes'],
    });
    const limit = company?.itemLabelBadLimit ?? 0;
    if (limit === 0) return;
    const minutes = company?.itemLabelBadWindowMinutes ?? 10;
    const failed = await this.eventRepo
      .createQueryBuilder('e')
      .where('e.company_id = :companyId AND e.user_id = :userId', {
        companyId,
        userId: user.userId,
      })
      .andWhere(`e.kind = 'failed'`)
      .andWhere(`e.created_at > now() - make_interval(mins => :minutes)`, {
        minutes,
      })
      .getCount();
    if (isLabelEntryLocked(failed, limit)) {
      throw new HttpException(
        `Xato kod ko'p kiritildi — ${minutes} daqiqadan keyin urining`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async record(
    orderItemId: string | null,
    kind: string,
    user: AuthUser,
    extra: { method?: string; stage?: string; reason?: string },
  ) {
    await this.eventRepo.insert({
      companyId: this.tenantService.requireCompanyId(),
      orderItemId,
      kind,
      userId: user.userId,
      method: extra.method ?? null,
      stage: extra.stage ?? null,
      reason: extra.reason ?? null,
    });
  }

  /** Skaner kartasi: buyum, o'lchami va mijoz — odam qo'lidagini taniydi. */
  private async scanView(found: OrderItem) {
    const order = await this.loadOrder(found.orderId);
    const item = order.items.find((i) => i.id === found.id) ?? found;
    return {
      order,
      item,
      view: {
        itemId: item.id,
        shortId: item.shortId,
        serviceName: item.service?.name ?? null,
        itemName: item.service ? serviceItemName(item.service) : null,
        width: item.width,
        length: item.length,
        area: item.area,
        unitType: item.service?.unitType ?? null,
        quantity: item.quantity,
        customerName: order.customer?.fullName ?? null,
      },
    };
  }

  /** Korxona logosi va nomi: yorliq mijoz uyida qoladi. */
  private async brand() {
    const company = await this.companyRepo.findOne({
      where: { id: this.tenantService.requireCompanyId() },
      select: ['id', 'name', 'logoUrl'],
    });
    return {
      companyName: company?.name ?? null,
      companyLogoUrl: company?.logoUrl ?? null,
    };
  }

  private async labelView(order: Order, item: OrderItem, code: string) {
    const live = this.sortedLive(order);
    const final = !!item.finalLabelAt;
    return {
      ...(await this.brand()),
      itemId: item.id,
      code,
      shortId: item.shortId,
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? null,
      customerPhone: order.customer?.phoneNumber ?? null,
      // Mijozdan olingan kun. Haydovchi yorliqni mijoz UYIDA chiqaradi — u
      // paytda `picked_up_at` hali yozilmagan, lekin olish aynan hozir.
      pickedUpAt: (order.pickedUpAt ?? new Date()).toISOString(),
      serviceName: item.service?.name ?? null,
      itemName: item.service ? serviceItemName(item.service) : null,
      width: item.width,
      length: item.length,
      area: item.area,
      unitType: item.service?.unitType ?? null,
      quantity: item.quantity,
      // Faqat qadoqda: narx va son shu paytda aniq, oldin yolg'on qolardi.
      final,
      itemNumber: final ? live.findIndex((i) => i.id === item.id) + 1 : null,
      itemCount: final ? live.length : null,
      unitPrice: final ? item.unitPrice : null,
      // Donasiga narxlangan ish birlik narxida yo'q — ko'paytma yonida yoziladi.
      pieceWorks:
        final && item.service
          ? this.partsOf(order, item)
              .works.filter((w) => w.per === 'piece')
              .reduce((s, w) => s + w.total, 0)
          : 0,
      lineTotal:
        final && item.service ? this.partsOf(order, item).lineTotal : null,
    };
  }
}
