import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  CashShiftStatus,
  MoneyPlaceKind,
  NotificationCategory,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { TenantService } from '../../common/services/tenant.service';
import { formatSom } from '../../common/utils/money.util';
import { CashShiftCount } from '../../entities/cash-shift-count.entity';
import { MoneyPlace } from '../../entities/money-place.entity';
import { User } from '../../entities/user.entity';
import { actorLabelUz } from '../notifications/notification-actor';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { LedgerService } from './ledger.service';
import { canManagePlace, isCashierHeld } from './money-place-rules';
import { MoneyPlacesService } from './money-places.service';

const CENT = 0.005;

/**
 * Smena topshirish (kassa-model.md, 6-qoida).
 *
 * Bitta qutida navbat bilan ishlaydigan kassirlar: KETAYOTGANI pulni
 * sanaydi, KELAYOTGANI qabul qiladi. Farq qabul paytida daftarga tushadi va
 * topshirgan kassirga tegishli. Ilgari farq faqat kun oxirida chiqar va
 * kunni yopgan odamga yozilardi — ertalab yo'qolgan pul kechki kassirniki
 * bo'lib qolardi.
 *
 * MAJBURIY EMAS: ishlatmagan korxonada hech narsa o'zgarmaydi.
 */
@Injectable()
export class CashShiftService {
  private readonly logger = new Logger(CashShiftService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly tenantService: TenantService,
    private readonly ledger: LedgerService,
    private readonly places: MoneyPlacesService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /** Kassaning kutilayotgan sanog'i va oxirgi topshirishlar. */
  async list(placeId: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const manager = this.dataSource.manager;
    const place = await this.places.loadPlace(manager, companyId, placeId);
    if (user.role !== UserRole.COMPANY_ADMIN && !canManagePlace(place, user)) {
      throw new ForbiddenException('Bu kassani ko‘rish huquqingiz yo‘q');
    }
    const rows = await manager.find(CashShiftCount, {
      where: { companyId, placeId },
      relations: ['countedBy', 'resolvedBy'],
      order: { countedAt: 'DESC' },
      take: 30,
    });
    const holds = this.holds(place, user);
    return {
      // Smena faqat UMUMIY qutida ma'noli; kimdir bilan almashish uchun
      // kamida ikki kassir kerak — aks holda tugma ko'rsatilmaydi.
      enabled: this.isShared(place) && (await this.cashierCount(manager, companyId)) >= 2,
      canCount: holds,
      expected: holds || user.role === UserRole.COMPANY_ADMIN
        ? (await this.ledger.cashBalanceOfPlace(manager, companyId, place.id)).toFixed(2)
        : null,
      rows: rows.map((r) => ({
        id: r.id,
        status: r.status,
        countedAt: r.countedAt,
        countedByName: r.countedBy?.fullName ?? null,
        expected: Number(r.expectedCash).toFixed(2),
        counted: Number(r.countedCash).toFixed(2),
        difference: Number(r.difference).toFixed(2),
        note: r.note,
        resolvedAt: r.resolvedAt,
        resolvedByName: r.resolvedBy?.fullName ?? null,
        resolveNote: r.resolveNote,
        canAccept:
          r.status === CashShiftStatus.PENDING && holds && r.countedById !== user.userId,
        canCancel: r.status === CashShiftStatus.PENDING && r.countedById === user.userId,
      })),
    };
  }

  /** Ketayotgan kassir sanadi. Qabul qilinguncha daftarga hech narsa tushmaydi. */
  async count(
    input: { placeId: string; countedCash: number; note?: string | null },
    user: AuthUser,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const counted = Math.round(Number(input.countedCash) * 100) / 100;
    if (!Number.isFinite(counted) || counted < 0) {
      throw new BadRequestException("Sanab topilgan summa noto'g'ri");
    }
    await this.dataSource.transaction(async (manager) => {
      const place = await this.places.loadPlace(manager, companyId, input.placeId);
      if (!this.isShared(place)) {
        throw new BadRequestException(
          'Smena faqat umumiy kassada topshiriladi — mas’ulli kassani egasining o‘zi yopadi',
        );
      }
      if (!this.holds(place, user)) {
        throw new ForbiddenException('Smenani kassani ushlab turgan kassir topshiradi');
      }
      await this.places.lockPlace(manager, place.id);
      const expected = await this.ledger.cashBalanceOfPlace(manager, companyId, place.id);
      const difference = Math.round((counted - expected) * 100) / 100;
      const note = input.note?.trim() || null;
      // Farq bilan topshirishda sabab majburiy — kun yopishdagi qoida.
      if (Math.abs(difference) >= CENT && !note) {
        throw new BadRequestException(
          'Sanalgan pul hisob bilan mos emas — farq sababini izohga yozing',
        );
      }
      // Bitta kassada bitta kutilayotgan sanoq: eskisi yangisi bilan almashadi.
      await manager.update(
        CashShiftCount,
        { companyId, placeId: place.id, status: CashShiftStatus.PENDING },
        {
          status: CashShiftStatus.CANCELLED,
          resolvedById: user.userId,
          resolvedAt: new Date(),
          resolveNote: 'Qayta sanaldi',
        },
      );
      await manager.save(
        manager.create(CashShiftCount, {
          companyId,
          placeId: place.id,
          countedAt: new Date(),
          countedById: user.userId,
          expectedCash: expected.toFixed(2),
          countedCash: counted.toFixed(2),
          difference: difference.toFixed(2),
          note,
          status: CashShiftStatus.PENDING,
        }),
      );
    });
    return this.list(input.placeId, user);
  }

  /** Kelayotgan kassir qabul qildi — farq shu payt daftarga tushadi. */
  async accept(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const record = await this.dataSource.transaction(async (manager) => {
      const r = await this.lockPending(manager, companyId, id);
      const place = await this.places.loadPlace(manager, companyId, r.placeId);
      if (!this.holds(place, user)) {
        throw new ForbiddenException('Smenani kassada ishlaydigan kassir qabul qiladi');
      }
      // O'zi sanaganini o'zi qabul qilsa ikki tomonlama tasdiq yo'qoladi.
      if (r.countedById === user.userId) {
        throw new ForbiddenException(
          'O‘zingiz topshirgan smenani o‘zingiz qabul qila olmaysiz — keyingi kassir qabul qiladi',
        );
      }
      await this.places.lockPlace(manager, place.id);
      // Sanoqdan keyin kassadagi pul o'zgargan — sanoq eskirgan pulni
      // ko'rsatadi, farq yolg'on chiqardi. Belgi — QOLDIQ, vaqt emas: ilova
      // va baza soati farq qilsa vaqt bo'yicha solishtirish yolg'on javob
      // beradi; kirgan va chiqqan pul teng bo'lsa esa sanoq hamon to'g'ri.
      const now = await this.ledger.cashBalanceOfPlace(manager, companyId, place.id);
      if (Math.abs(now - Number(r.expectedCash)) >= CENT) {
        throw new BadRequestException(
          'Sanoqdan keyin kassada harakat bo‘lgan — pul qayta sanalsin',
        );
      }
      r.status = CashShiftStatus.ACCEPTED;
      r.resolvedById = user.userId;
      r.resolvedAt = new Date();
      const saved = await manager.save(r);
      await this.ledger.postSource(manager, LedgerService.deriveFromCashShift(saved), {
        companyId,
        createdById: user.userId,
      });
      return saved;
    });
    await this.notifyDifference(record);
    return this.list(record.placeId, user);
  }

  /** Kelayotgan kassir rozi emas (pul boshqacha) — sabab bilan. */
  async reject(id: string, note: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const placeId = await this.dataSource.transaction(async (manager) => {
      const r = await this.lockPending(manager, companyId, id);
      const place = await this.places.loadPlace(manager, companyId, r.placeId, true);
      if (!this.holds(place, user) || r.countedById === user.userId) {
        throw new ForbiddenException('Smenani qabul qiluvchi kassir rad eta oladi');
      }
      r.status = CashShiftStatus.REJECTED;
      r.resolvedById = user.userId;
      r.resolvedAt = new Date();
      r.resolveNote = note.trim();
      await manager.save(r);
      return r.placeId;
    });
    return this.list(placeId, user);
  }

  /** Sanagan kassir o'zi bekor qiladi (xato sanadi). */
  async cancel(id: string, user: AuthUser) {
    const companyId = this.tenantService.requireCompanyId();
    const placeId = await this.dataSource.transaction(async (manager) => {
      const r = await this.lockPending(manager, companyId, id);
      if (r.countedById !== user.userId) {
        throw new ForbiddenException('Faqat sanagan kassir bekor qila oladi');
      }
      r.status = CashShiftStatus.CANCELLED;
      r.resolvedById = user.userId;
      r.resolvedAt = new Date();
      await manager.save(r);
      return r.placeId;
    });
    return this.list(placeId, user);
  }

  // ---------------------------------------------------------------------------

  private isShared(place: MoneyPlace): boolean {
    return place.kind === MoneyPlaceKind.CASH_DRAWER && !place.userId;
  }

  /** Kassani haqiqatan ushlab turgan odam (0-qoida: rahbar emas). */
  private holds(place: MoneyPlace, user: AuthUser): boolean {
    return canManagePlace(place, user) && !isCashierHeld(place, user);
  }

  private cashierCount(manager: EntityManager, companyId: string) {
    return manager.count(User, {
      where: { companyId, isActive: true, role: UserRole.CASHIER },
    });
  }

  private async lockPending(manager: EntityManager, companyId: string, id: string) {
    const r = await manager.findOne(CashShiftCount, {
      where: { id, companyId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!r) throw new NotFoundException('Smena topshirish topilmadi');
    if (r.status !== CashShiftStatus.PENDING) {
      throw new BadRequestException('Bu topshirish allaqachon yakunlangan');
    }
    return r;
  }

  /**
   * Smena FARQ bilan topshirildi — rahbarlarga (kun yopishdagi bilan bir xil
   * mavzu). Aktyor — TOPSHIRGAN kassir: farq uniki. Xabar yetmasa ham amal
   * muvaffaqiyatli (pul hisobi allaqachon yozilgan).
   */
  private async notifyDifference(r: CashShiftCount) {
    const difference = Number(r.difference);
    if (Math.abs(difference) < CENT || !r.countedById) return;
    try {
      const companyId = this.tenantService.requireCompanyId();
      const admins = await this.dataSource.manager.find(User, {
        where: { companyId, isActive: true, role: UserRole.COMPANY_ADMIN },
        select: { id: true },
      });
      if (!admins.length) return;
      const shortage = difference < 0;
      const type = shortage ? 'cash_close_shortage' : 'cash_close_surplus';
      const amount = Math.abs(difference).toFixed(2);
      const { name: actorName, role: actorRole } = await this.recipients.actorById(
        companyId,
        r.countedById,
      );
      const title = `${actorLabelUz(actorRole, actorName)} smenani ${shortage ? 'kamomad' : 'ortiqcha pul'} bilan topshirdi`;
      const body = [
        `${shortage ? 'Kamomad' : 'Ortiqcha'}: ${formatSom(amount)}`,
        r.note ? `Sabab: ${r.note}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      const inApp: RoutedNotification[] = admins.map((a) => ({
        recipientId: a.id,
        category: NotificationCategory.SYSTEM,
        type,
        title,
        body,
        data: {
          msg: shortage ? 'cash_shift_shortage' : 'cash_shift_surplus',
          url: `/finance/cash-close?placeId=${r.placeId}`,
          amount,
          actorRole,
          actorName,
          ...(r.note ? { reason: r.note } : {}),
        },
      }));
      await this.notifications.deliver(companyId, inApp, [], r.resolvedById);
    } catch (err) {
      this.logger.error(`Smena farqi xabari yuborilmadi (${r.id}): ${String(err)}`);
    }
  }
}
