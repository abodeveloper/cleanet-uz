import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { type RouteLeg } from '../../common/settings/dispatch-rules';
import { OrderReturnRequest } from '../../entities/order-return-request.entity';
import { NotificationCategory } from '../../common/enums';
import { driverPresenceDetails } from '../operations/driver-presence.query';
import { OperationsService } from '../operations/operations.service';
import { DriverDemand, isOnDuty } from '../operations/logistics-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import {
  DRIVER_RETURN_REASON_UZ,
  actorLabelUz,
} from '../notifications/notification-actor';
import { normalizeReturnInput } from '../orders/driver-return';
import { OrderDispatchService } from './order-dispatch.service';

/** «Haydovchilarni chaqirish» korxonaga shuncha daqiqada bir marta. */
export const CALL_DRIVERS_COOLDOWN_MINUTES = 15;

/**
 * Dispetcher va haydovchi o'rtasidagi SO'ROVLAR: haydovchilarni ishga
 * chaqirish, dispetcher biriktirganini qaytarish so'rovi va uni rad etish.
 * Taqsimlashdan (`OrderDispatchService`) ajratilgan — ular tizim rejasi emas,
 * odamlar orasidagi xabar.
 */
@Injectable()
export class DispatchRequestsService {
  private readonly logger = new Logger(DispatchRequestsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly dispatch: OrderDispatchService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly operations: OperationsService,
  ) {}

  // ===== Haydovchilarni chaqirish =====

  /**
   * «Haydovchilarni chaqirish» — bugun ish kunini boshlamagan va ishdan
   * ketmagan faol haydovchilarga xabar: haydovchi yetmayapti, chiqsangiz
   * «Ishni boshlash» ni bosing. Kimni chaqirishni tizim tanlamaydi — ish
   * haqi asosan buyurtma soniga, kim chiqishini haydovchi o'zi hal qiladi.
   * Korxonaga 15 daqiqada bir marta (bir necha dispetcher ketma-ket bossa
   * haydovchiga xabar yog'ilmasin).
   */
  async callDrivers(user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const now = new Date();
    const details = await driverPresenceDetails(
      this.dataSource.manager,
      companyId,
      now,
    );
    const targets = [...details.entries()]
      .filter(([, p]) => p.presence !== 'left' && !isOnDuty(p))
      .map(([id]) => id);
    if (targets.length === 0) {
      throw new BadRequestException(
        'Chaqiradigan haydovchi yo‘q — hamma ishda yoki bugun ishini tugatgan',
      );
    }
    const bucket = Math.floor(
      now.getTime() / (CALL_DRIVERS_COOLDOWN_MINUTES * 60_000),
    );
    const claimed: unknown[] = await this.dataSource.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING 1`,
      [companyId, `dispatch:call:${companyId}:${bucket}`],
    );
    if (claimed.length === 0) {
      throw new BadRequestException(
        `Haydovchilar yaqinda chaqirildi — ${CALL_DRIVERS_COOLDOWN_MINUTES} daqiqada bir marta`,
      );
    }
    const board = await this.operations.getLogistics();
    const demand = board.demand;
    // «Haydovchi yetmayapti» faqat hisob shuni aytsa — aks holda faqat chaqiruv.
    const short = demand.status === 'short' && demand.stops > 0;
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    await this.notifications.deliver(
      companyId,
      targets.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'logistics_drivers_called',
        title: 'Ishga chiqish so‘ralmoqda',
        body: [
          `Chaqirdi: ${who}`,
          short
            ? `Bugun ${demand.stops} ta manzil, haydovchi yetmayapti`
            : null,
          'Chiqsangiz «Ishni boshlash» ni bosing',
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'logistics_drivers_called',
          url: '/tasks',
          ...(short ? { stops: demand.stops } : {}),
          ...(actor.role ? { actorRole: actor.role } : {}),
          ...(actor.name ? { actorName: actor.name } : {}),
        },
      })),
      [],
      user.userId,
    );
    return { called: targets.length };
  }

  // ===== Dispetcherga qaytarish so'rovi =====

  /**
   * Dispetcher biriktirgan buyurtmani haydovchi o'zi qaytara olmaydi —
   * sababini dispetcherga yuboradi, qarorni u qiladi.
   */
  async returnRequest(
    orderId: string,
    input: { leg: RouteLeg; reason: string; note?: string | null },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const cand = await this.dispatch.loadCandidate(
      companyId,
      orderId,
      input.leg,
    );
    if (!cand) throw new NotFoundException('Buyurtma topilmadi');
    if (cand.driverId !== user.userId) {
      throw new ForbiddenException('Bu buyurtma sizda emas');
    }
    if (!cand.free) {
      throw new BadRequestException(
        'Buyumlar qo‘lingizda yoki mijozga yo‘l olgansiz — dispetcherga qo‘ng‘iroq qiling',
      );
    }
    const { reason, note } = normalizeReturnInput(input);
    // So'rov SAQLANADI — logistika taxtasida qaror kutadi. Buyurtmaga bitta
    // ochiq so'rov: shu haydovchiniki bo'lsa — takror; boshqasiniki (buyurtma
    // allaqachon boshqa haydovchiga o'tgan) — eskirgan, yopiladi.
    const repo = this.dataSource.getRepository(OrderReturnRequest);
    const open = await repo.findOne({
      where: {
        companyId,
        orderId: cand.id,
        leg: input.leg,
        resolvedAt: IsNull(),
      },
    });
    if (open && open.driverId === user.userId) {
      throw new BadRequestException(
        'So‘rov allaqachon yuborilgan — dispetcher javobini kuting',
      );
    }
    if (open) {
      await repo.update(open.id, {
        resolvedAt: new Date(),
        resolution: 'stale',
      });
    }
    await repo.insert({
      companyId,
      orderId: cand.id,
      leg: input.leg,
      driverId: user.userId,
      reason,
      note,
    });
    // Avval ofisga; javobsiz qolsa rahbarga (`logistics-escalation.ts`).
    const staff = await this.recipients.logisticsOffice(companyId);
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    const reasonUz = reason
      ? (DRIVER_RETURN_REASON_UZ[reason] ?? reason)
      : null;
    await this.notifications.deliver(
      companyId,
      staff.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.TASK,
        type: 'driver_return_request',
        title: `${who} № ${cand.orderNumber} ni qaytarmoqchi`,
        body: [
          cand.customerName ? `Mijoz: ${cand.customerName}` : null,
          reasonUz ? `Sabab: ${reasonUz}` : null,
          note ? `Izoh: ${note}` : null,
          'Boshqa haydovchiga bering yoki vaqtni o‘zgartiring.',
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'driver_return_request',
          orderId: cand.id,
          orderNumber: cand.orderNumber,
          url: `/orders/${cand.id}`,
          phase: cand.leg,
          ...(actor.role ? { actorRole: actor.role } : {}),
          ...(actor.name ? { actorName: actor.name } : {}),
          ...(cand.customerName ? { customerName: cand.customerName } : {}),
          ...(reason ? { returnReason: reason } : {}),
          ...(note ? { returnNote: note } : {}),
        },
      })),
      [],
      user.userId,
    );
    return { requested: true };
  }

  /**
   * Dispetcher so'rovni RAD ETADI — buyurtma haydovchida qoladi, unga sabab
   * bilan xabar boradi. «Boshqaga berish» uchun alohida amal yo'q: oddiy
   * tayinlash oynasi — buyurtma boshqasiga o'tgach so'rov taxtadan o'zi
   * tushadi (`openReturnRequests` amaldagi haydovchini tekshiradi).
   */
  async rejectReturnRequest(
    id: string,
    note: string | null | undefined,
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const repo = this.dataSource.getRepository(OrderReturnRequest);
    const req = await repo.findOne({ where: { id, companyId } });
    if (!req) throw new NotFoundException('So‘rov topilmadi');
    const text = note?.trim() || null;
    const res = await repo.update(
      { id, resolvedAt: IsNull() },
      {
        resolvedAt: new Date(),
        resolvedById: user.userId,
        resolution: 'rejected',
        resolutionNote: text,
      },
    );
    if (!res.affected)
      throw new BadRequestException('So‘rov allaqachon hal qilingan');
    const cand = await this.dispatch.loadCandidate(
      companyId,
      req.orderId,
      req.leg as RouteLeg,
    );
    const actor = await this.recipients.actorById(companyId, user.userId);
    const who = actorLabelUz(actor.role, actor.name);
    const number = cand?.orderNumber;
    try {
      await this.notifications.deliver(
        companyId,
        [
          {
            recipientId: req.driverId,
            category: NotificationCategory.TASK,
            type: 'driver_return_request',
            title: `№ ${number ?? ''} sizda qoladi`,
            body: [
              `${who} qaytarishga rozi bo‘lmadi`,
              text ? `Izoh: ${text}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
            data: {
              msg: 'driver_return_rejected',
              orderId: req.orderId,
              ...(number ? { orderNumber: number } : {}),
              url: '/tasks',
              phase: req.leg,
              ...(actor.role ? { actorRole: actor.role } : {}),
              ...(actor.name ? { actorName: actor.name } : {}),
              ...(text ? { returnNote: text } : {}),
            },
          },
        ],
        [],
        user.userId,
      );
    } catch (err) {
      // Xabar yiqilsa qaror bekor bo'lmaydi.
      this.logger.warn(`Rad etish xabari ketmadi: ${(err as Error).message}`);
    }
    return { rejected: true };
  }
}
