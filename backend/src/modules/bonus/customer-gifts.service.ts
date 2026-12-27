import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { CustomerGift } from '../../entities/customer-gift.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type {
  RoutedNotification,
  RoutedOutbound,
} from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { bonusArrivedNotice, giftDiscountNotice } from './bonus-notices';
import { bonusExpiresAt } from './bonus-rules';
import { BonusService } from './bonus.service';
import type { GiftCodeQueryDto, GiveGiftDto } from './dto/bonus.dto';
import { normalizePromoCode } from '../promotions/promotion-rules';
import { giftCodeCandidates } from './gift-code';
import {
  GIFT_DEFAULT_TERM,
  giftExpiresAt,
  giftInputError,
  type GiftInput,
  type GiftReason,
} from './gift-rules';
import { readCustomerQr } from './customer-qr';
import { lotUses, openOrderBonusRoom } from './order-bonus';
import {
  GIFT_USED_SQL,
  GIFT_USE_SQL,
  giftStatus,
  type GiftStatus,
} from './order-gift';

/** Mijoz sahifasidagi «Sovg'alar» qatori (xodim ko'rinishi). */
export interface CustomerGiftRow {
  id: string;
  kind: 'discount' | 'bonus';
  /** Bonus ko'rinishida — tushgan lot (tarixda ikki marta chiqmasin). */
  bonusLotId: string | null;
  reason: GiftReason;
  rewardType: 'percent' | 'amount';
  rewardValue: number;
  /** Shaxsiy promokod; bo'sh — o'zi qo'llanadi. */
  code: string | null;
  /** Bo'sh — muddatsiz. */
  expiresAt: string | null;
  createdAt: string;
  note: string | null;
  givenByName: string | null;
  forOrderNumber: number | null;
  /** `waiting` — keyingi buyurtmani kutmoqda; `in_order` — ochiq buyurtmada turibdi. */
  status: GiftStatus;
  usedOrderNumber: number | null;
  notified: CustomerGift['notified'];
}

/** Aksiya / do'st mukofoti ishlatilgan buyurtma. */
export interface CustomerPromoUseRow {
  orderNumber: number;
  kind: string;
  name: string;
  code: string | null;
  referralRole: 'friend' | 'referrer' | null;
  amount: number;
  at: string;
}

/** Ikki xodim bir paytda bir xil kodni berganda ham shu javob. */
const CODE_TAKEN =
  'Bu promokod hozirgina band bo‘ldi. Yangi kodni ko‘rib, qayta bosing';

/**
 * Xodim mijozga sovg'a beradi (rahbar 2026-12-03, `docs/agents/orders/bonus.md`):
 * keyingi buyurtmaga chegirma yoki bonus. Kim bera oladi — sozlanadigan
 * `CUSTOMER_GIFT` (default faqat rahbar). Boshqa xodim bersa rahbarga
 * xabar: chegirma — kompaniya puli, kim kimga berganini ko'rib tursin.
 */
@Injectable()
export class CustomerGiftsService {
  private readonly logger = new Logger(CustomerGiftsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly bonus: BonusService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  async give(
    customerId: string,
    dto: GiveGiftDto,
    actor: AuthUser,
    now = new Date(),
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const notify = dto.notify !== false;
    const result = await this.dataSource.transaction(async (m) => {
      const [customer] = await m.query<
        { id: string; full_name: string; telegram_chat_id: string | null }[]
      >(
        `SELECT id, full_name, telegram_chat_id FROM customers
          WHERE id = $1 AND company_id = $2`,
        [customerId, companyId],
      );
      if (!customer) throw new NotFoundException('Mijoz topilmadi');
      const program = await this.bonus.program(companyId, m);
      const input: GiftInput =
        dto.kind === 'bonus'
          ? { kind: 'bonus', amount: dto.value }
          : {
              kind: 'discount',
              rewardType: dto.rewardType ?? 'percent',
              rewardValue: dto.value,
              term: dto.noExpiry
                ? null
                : dto.validMonths != null
                  ? { months: dto.validMonths }
                  : dto.validDays != null
                    ? { days: dto.validDays }
                    : GIFT_DEFAULT_TERM,
            };
      const error = giftInputError(input, {
        maxPercent: program.maxPayPercent,
        bonusEnabled: program.enabled,
      });
      if (error) throw new BadRequestException(error);
      // Kod mijozga ko'rsatilgani bilan bir xil saqlanadi; oraliqda band
      // bo'lib qolsa boshqasini jimgina bermaymiz — oyna yangisini so'raydi.
      const code =
        dto.kind === 'discount' && dto.code
          ? normalizePromoCode(dto.code)
          : null;
      if (code && (await this.takenCodes(m, companyId, [code])).size) {
        throw new ConflictException(CODE_TAKEN);
      }
      if (dto.orderId) {
        const [own] = await m.query<unknown[]>(
          `SELECT 1 FROM orders WHERE id = $1 AND company_id = $2 AND customer_id = $3`,
          [dto.orderId, companyId, customerId],
        );
        if (!own) throw new BadRequestException('Buyurtma bu mijozniki emas');
      }
      const notified = {
        telegram: notify && Boolean(customer.telegram_chat_id),
        app: notify,
      };
      const repo = m.getRepository(CustomerGift);
      let lotId: string | null = null;
      let expiresAt: Date | null;
      if (input.kind === 'bonus') {
        // Lot izohi bo'sh: u Kabinetda mijozga ko'rinadi, ichki sabab esa yo'q.
        lotId = await this.bonus.grant(m, {
          companyId,
          customerId,
          kind: 'manual',
          amount: input.amount,
          validMonths: program.validMonths,
          createdById: actor.userId,
          now,
        });
        expiresAt = bonusExpiresAt(now, program.validMonths);
        await m.query(`UPDATE bonus_lots SET notified = $2 WHERE id = $1`, [
          lotId,
          notify ? JSON.stringify(notified) : null,
        ]);
      } else {
        expiresAt = giftExpiresAt(now, input.term);
      }
      const row = repo.create({
        companyId,
        customerId,
        kind: input.kind,
        code,
        bonusLotId: lotId,
        reason: dto.reason,
        rewardType: input.kind === 'bonus' ? 'amount' : input.rewardType,
        rewardValue: String(
          input.kind === 'bonus' ? input.amount : input.rewardValue,
        ),
        expiresAt,
        orderId: dto.orderId ?? null,
        note: dto.note?.trim() || null,
        givenById: actor.userId,
        notified: notify ? notified : null,
      });
      // Ikki xodim bir paytda bir xil kodni berdi — yuqoridagi tekshiruvdan
      // ikkalasi ham o'tadi, bazaning yagonalik qoidasi ikkinchisini to'xtatadi.
      const gift = await repo.save(row).catch((err: unknown) => {
        if (code && (err as { code?: string }).code === '23505') {
          throw new ConflictException(CODE_TAKEN);
        }
        throw err;
      });
      return { gift, customer, lotId };
    });

    await this.afterGive(companyId, result, notify, actor).catch((err) =>
      this.logger.warn(`Sovg'a xabari: ${String(err)}`),
    );
    return this.view(customerId);
  }

  /**
   * Kabinetda ro'yxatdan o'tgani uchun bonus va u haqida xabar (bot +
   * «Xabarlar»). Ilgari bonus jim tushardi: mijoz balansda 20 000 so'mni
   * ko'rib, nima uchunligini bilmasdi (egasi 2026-12-27). Soat cheklovi yo'q —
   * mijoz shu payt Kabinetda turibdi. Xabar KUTILMAYDI: Telegram sekin
   * bo'lsa «Bonus» ekrani ochilmay turardi.
   */
  async giveKabinetGift(companyId: string, customerId: string): Promise<void> {
    const lotId = await this.bonus.grantKabinetGift(companyId, customerId);
    if (!lotId) return;
    void this.notifyKabinetGift(companyId, customerId, lotId).catch((err) =>
      this.logger.warn(`Ro'yxatdan o'tish sovg'asi xabari: ${String(err)}`),
    );
  }

  private async notifyKabinetGift(
    companyId: string,
    customerId: string,
    lotId: string,
  ): Promise<void> {
    const m = this.dataSource.manager;
    const [[row], program, view, usedIn] = await Promise.all([
      m.query<
        {
          company_name: string;
          telegram_chat_id: string | null;
          amount: string;
          expires_at: Date;
        }[]
      >(
        `SELECT co.name AS company_name, c.telegram_chat_id, l.amount, l.expires_at
           FROM bonus_lots l
           JOIN customers c ON c.id = l.customer_id
           JOIN companies co ON co.id = l.company_id
          WHERE l.id = $1 AND l.company_id = $2`,
        [lotId, companyId],
      ),
      this.bonus.program(companyId),
      this.bonus.viewFor(companyId, customerId),
      lotUses(m, lotId),
    ]);
    if (!row) return;
    await this.notifications.deliver(
      companyId,
      [],
      [
        bonusArrivedNotice({
          companyName: row.company_name,
          customer: { id: customerId, telegramChatId: row.telegram_chat_id },
          lotId,
          kind: 'kabinet',
          amount: Number(row.amount),
          balance: view.available,
          usedIn,
          maxPayPercent: program.maxPayPercent,
          expiresAt: new Date(row.expires_at),
        }),
      ],
    );
    await m.query(`UPDATE bonus_lots SET notified = $2 WHERE id = $1`, [
      lotId,
      JSON.stringify({ telegram: Boolean(row.telegram_chat_id), app: true }),
    ]);
  }

  /** Mijozga va (boshqa xodim bergan bo'lsa) rahbarga xabar. */
  private async afterGive(
    companyId: string,
    r: {
      gift: CustomerGift;
      customer: {
        id: string;
        full_name: string;
        telegram_chat_id: string | null;
      };
      lotId: string | null;
    },
    notify: boolean,
    actor: AuthUser,
  ) {
    const [company] = await this.dataSource.query<{ name: string }[]>(
      `SELECT name FROM companies WHERE id = $1`,
      [companyId],
    );
    const outbound: RoutedOutbound[] = [];
    const who = {
      id: r.customer.id,
      telegramChatId: r.customer.telegram_chat_id,
    };
    const g = r.gift;
    if (notify) {
      if (g.kind === 'bonus' && r.lotId) {
        const balance = (await this.bonus.viewFor(companyId, r.customer.id))
          .available;
        outbound.push(
          bonusArrivedNotice({
            companyName: company?.name ?? null,
            customer: who,
            lotId: r.lotId,
            kind: 'gift',
            reason: g.reason,
            amount: Number(g.rewardValue),
            balance,
            usedIn: await lotUses(this.dataSource.manager, r.lotId),
            maxPayPercent: (await this.bonus.program(companyId)).maxPayPercent,
            expiresAt: g.expiresAt!,
          }),
        );
      } else {
        outbound.push(
          giftDiscountNotice({
            companyName: company?.name ?? null,
            customer: who,
            gift: {
              id: g.id,
              reason: g.reason,
              rewardType: g.rewardType,
              rewardValue: Number(g.rewardValue),
              code: g.code,
              expiresAt: g.expiresAt,
            },
          }),
        );
      }
    }
    const owners = (
      await this.recipients.byRole(companyId, UserRole.COMPANY_ADMIN)
    ).filter((id) => id !== actor.userId);
    const { name: actorName, role: actorRole } =
      await this.recipients.actorById(companyId, actor.userId);
    const inApp: RoutedNotification[] = owners.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type: 'customer_gift_given',
      title: `${actorName ?? 'Xodim'} mijozga sovg‘a berdi — ${r.customer.full_name}`,
      body: g.note ? `Izoh: ${g.note}` : null,
      watch: true,
      data: {
        msg: 'customer_gift_given',
        customerId: r.customer.id,
        customerName: r.customer.full_name,
        url: `/customers/${r.customer.id}`,
        actorName,
        actorRole,
        giftKind: g.kind,
        giftRewardType: g.rewardType,
        giftValue: Number(g.rewardValue),
        ...(g.code ? { giftCode: g.code } : {}),
        giftReason: g.reason,
        ...(g.note ? { note: g.note } : {}),
      },
    }));
    if (inApp.length || outbound.length) {
      await this.notifications.deliver(
        companyId,
        inApp,
        outbound,
        actor.userId,
      );
    }
  }

  /** Shu mijozga bo'sh kod: «DILNOZA20», band bo'lsa keyingisi. */
  async suggestCode(
    customerId: string,
    q: GiftCodeQueryDto,
  ): Promise<{ code: string }> {
    const companyId = this.tenantService.requireCompanyId();
    const m = this.dataSource.manager;
    const [customer] = await m.query<
      { full_name: string; name_unknown: boolean }[]
    >(
      `SELECT full_name, name_unknown FROM customers
        WHERE id = $1 AND company_id = $2`,
      [customerId, companyId],
    );
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    const list = giftCodeCandidates(
      customer.name_unknown ? null : customer.full_name,
      q.rewardType,
      q.value,
    );
    const taken = await this.takenCodes(m, companyId, list);
    const code = list.find((c) => !taken.has(c));
    if (!code) throw new ConflictException('Bo‘sh promokod topilmadi');
    return { code };
  }

  /** Aksiya kodlari VA shaxsiy promokodlar — ikkalasi bitta maydonga yoziladi. */
  private async takenCodes(
    m: EntityManager,
    companyId: string,
    codes: string[],
  ): Promise<Set<string>> {
    const rows = await m.query<{ code: string }[]>(
      `SELECT code FROM promotions WHERE company_id = $1 AND code = ANY($2)
       UNION
       SELECT code FROM customer_gifts WHERE company_id = $1 AND code = ANY($2)`,
      [companyId, codes],
    );
    return new Set(rows.map((r) => r.code));
  }

  /** Xato bilan berilgan chegirmani qaytarib olish — buyurtmada turmagan bo'lsa. */
  async revoke(giftId: string, actor: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const gift = await this.dataSource.transaction(async (m) => {
      const [row] = await m.query<
        { id: string; customer_id: string; kind: string; used: boolean }[]
      >(
        `SELECT g.id, g.customer_id, g.kind, ${GIFT_USED_SQL} AS used
           FROM customer_gifts g
          WHERE g.id = $1 AND g.company_id = $2 AND g.revoked_at IS NULL
          FOR UPDATE OF g`,
        [giftId, companyId],
      );
      if (!row) throw new NotFoundException('Sovg‘a topilmadi');
      if (row.kind !== 'discount') {
        throw new BadRequestException('Bonusni qaytarib bo‘lmaydi');
      }
      if (row.used) {
        throw new BadRequestException(
          'Sovg‘a buyurtmada turibdi — avval buyurtmadan olib tashlang',
        );
      }
      await m.query(
        `UPDATE customer_gifts SET revoked_at = now(), revoked_by_id = $2, updated_at = now()
          WHERE id = $1`,
        [giftId, actor.userId],
      );
      return row;
    });
    return this.view(gift.customer_id);
  }

  /** Mijoz sahifasi: bonus + sovg'alar + aksiyalar bitta kartada. */
  async view(customerId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const [bonus, gifts, promos] = await Promise.all([
      this.bonus.customerView(customerId),
      this.giftRows(this.dataSource.manager, companyId, customerId),
      this.promoRows(companyId, customerId),
    ]);
    const m = this.dataSource.manager;
    const program = await this.bonus.program(companyId);
    const [[customer], openOrders] = await Promise.all([
      m.query<{ telegram_chat_id: string | null }[]>(
        `SELECT telegram_chat_id FROM customers WHERE id = $1 AND company_id = $2`,
        [customerId, companyId],
      ),
      program.enabled
        ? openOrderBonusRoom(m, companyId, customerId, program.maxPayPercent)
        : [],
    ]);
    return {
      ...bonus,
      maxGiftPercent: program.maxPayPercent,
      /** Xabar botga ham boradimi — oyna bo'lmagan narsani va'da qilmasin. */
      hasTelegram: Boolean(customer?.telegram_chat_id),
      /** Hozir berilgan bonus qachon yonadi. */
      bonusUntil: bonusExpiresAt(new Date(), program.validMonths).toISOString(),
      /** Yangi bonus darhol tushadigan ochiq buyurtmalar. */
      openOrders,
      gifts,
      promos,
    };
  }

  /**
   * Xodim Kabinetdagi «Bonus» QR'ini skanerladi: kim, bonusi qancha, qaysi
   * sovg'a kutyapti va ochiq buyurtmalari. Bonus baribir buyurtmaga o'zi
   * qo'llanadi — QR mijozni telefon so'ramay topish uchun.
   */
  async scan(code: string) {
    const companyId = this.tenantService.requireCompanyId();
    const read = readCustomerQr(process.env.JWT_SECRET ?? '', companyId, code);
    if (!read.ok) {
      throw new BadRequestException(
        read.reason === 'expired'
          ? 'QR eskirgan — mijoz Kabinetdagi «Bonus» sahifasini qayta ochsin'
          : 'Bu mijozning Kabinet QR kodi emas',
      );
    }
    const m = this.dataSource.manager;
    const [customer] = await m.query<
      { id: string; full_name: string; phone_number: string }[]
    >(
      `SELECT id, full_name, phone_number FROM customers
        WHERE id = $1 AND company_id = $2`,
      [read.customerId, companyId],
    );
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    const [program, bonus, gifts, orders] = await Promise.all([
      this.bonus.program(companyId),
      this.bonus.viewFor(companyId, customer.id),
      this.giftRows(m, companyId, customer.id),
      m.query<
        {
          id: string;
          order_number: number;
          status: string;
          total_amount: string;
          paid_amount: string;
          bonus_amount: string;
        }[]
      >(
        `SELECT id, order_number, status, total_amount, paid_amount, bonus_amount
           FROM orders
          WHERE company_id = $1 AND customer_id = $2
            AND status NOT IN ('completed', 'cancelled')
          ORDER BY created_at DESC
          LIMIT 10`,
        [companyId, customer.id],
      ),
    ]);
    return {
      customer: {
        id: customer.id,
        fullName: customer.full_name,
        phoneNumber: customer.phone_number,
      },
      bonus: program.enabled
        ? { available: bonus.available, nextExpiry: bonus.nextExpiry }
        : null,
      gifts: gifts.filter((g) => g.status === 'waiting'),
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.order_number,
        status: o.status,
        totalAmount: Number(o.total_amount),
        paidAmount: Number(o.paid_amount),
        bonusAmount: Number(o.bonus_amount),
      })),
    };
  }

  async giftRows(
    m: EntityManager,
    companyId: string,
    customerId: string,
    now = new Date(),
  ): Promise<CustomerGiftRow[]> {
    const rows = await m.query<
      {
        id: string;
        kind: 'discount' | 'bonus';
        bonus_lot_id: string | null;
        reason: GiftReason;
        reward_type: 'percent' | 'amount';
        reward_value: string;
        code: string | null;
        expires_at: Date | null;
        created_at: Date;
        note: string | null;
        giver: string | null;
        for_order: number | null;
        revoked_at: Date | null;
        notified: CustomerGift['notified'];
        use_status: string | null;
        use_order: number | null;
      }[]
    >(
      `SELECT g.id, g.kind, g.bonus_lot_id, g.reason, g.reward_type, g.reward_value, g.code, g.expires_at,
              g.created_at, g.note, u.full_name AS giver, fo.order_number AS for_order,
              g.revoked_at, g.notified, gu.status AS use_status, gu.order_number AS use_order
         FROM customer_gifts g
         LEFT JOIN users u ON u.id = g.given_by_id
         LEFT JOIN orders fo ON fo.id = g.order_id
         ${GIFT_USE_SQL}
        WHERE g.company_id = $1 AND g.customer_id = $2
        ORDER BY g.created_at DESC LIMIT 100`,
      [companyId, customerId],
    );
    return rows.map((r) => ({
      id: r.id,
      kind: r.kind,
      bonusLotId: r.bonus_lot_id,
      reason: r.reason,
      rewardType: r.reward_type,
      rewardValue: Number(r.reward_value),
      code: r.code,
      expiresAt: r.expires_at ? new Date(r.expires_at).toISOString() : null,
      createdAt: new Date(r.created_at).toISOString(),
      note: r.note,
      givenByName: r.giver,
      forOrderNumber: r.for_order == null ? null : Number(r.for_order),
      status: giftStatus(r, now),
      usedOrderNumber: r.use_order == null ? null : Number(r.use_order),
      notified: r.notified,
    }));
  }

  /** Aksiya va do'st mukofoti amalda qo'llangan buyurtmalar. */
  private async promoRows(
    companyId: string,
    customerId: string,
  ): Promise<CustomerPromoUseRow[]> {
    const rows = await this.dataSource.query<
      {
        order_number: number;
        kind: string;
        name: string;
        code: string | null;
        referral_role: 'friend' | 'referrer' | null;
        amount: string;
        at: Date;
      }[]
    >(
      `SELECT o.order_number, p.kind, p.name, COALESCE(op.code_entered, p.code) AS code,
              op.referral_role, o.promo_discount_amount AS amount, o.created_at AS at
         FROM order_promotions op
         JOIN orders o ON o.id = op.order_id
         JOIN promotions p ON p.id = op.promotion_id
        WHERE op.company_id = $1 AND op.customer_id = $2
          AND op.removed_at IS NULL AND op.wins
          AND o.status <> 'cancelled' AND o.promo_discount_amount > 0
        ORDER BY o.created_at DESC LIMIT 50`,
      [companyId, customerId],
    );
    return rows.map((r) => ({
      orderNumber: Number(r.order_number),
      kind: r.kind,
      name: r.name,
      code: r.code,
      referralRole: r.referral_role,
      amount: Number(r.amount),
      at: new Date(r.at).toISOString(),
    }));
  }
}
