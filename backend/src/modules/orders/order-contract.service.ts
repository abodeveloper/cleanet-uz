import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import sharp from 'sharp';
import { Repository } from 'typeorm';
import {
  OrderActivityType,
  OrderLifecycleStatus,
  UserRole,
} from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { TenantService } from '../../common/services/tenant.service';
import { Company } from '../../entities/company.entity';
import { Order } from '../../entities/order.entity';
import { OrderContractPhoto } from '../../entities/order-contract-photo.entity';

/** Bir buyurtmada ko'pi bilan shuncha varaq (shartnoma 1–2 bet, zaxira bilan). */
export const CONTRACT_MAX_PHOTOS = 5;
/** Matn o'qilsin: uzun tomoni shuncha piksel, JPEG. */
const CONTRACT_PHOTO_MAX_PX = 1800;

/** Rasmni ko'ra oladiganlar (buyurtmaning haydovchisidan tashqari). */
const CONTRACT_VIEW_ROLES: UserRole[] = [
  UserRole.COMPANY_ADMIN,
  UserRole.MANAGER,
  UserRole.OPERATOR,
];

/**
 * Olib ketishda mijoz imzolagan shartnomaning RASMI. Blanka korxonaniki, tizim
 * faqat rasmni saqlaydi. Sozlama yoqilgan bo'lsa «Mashinaga oldim» rasmsiz
 * bosilmaydi; mijoz imzolamasa sabab bilan o'tkazib yuboriladi (yorliqdagi
 * «Printer ishlamadi» kabi) — ish mijoz eshigida to'xtamaydi, iz qoladi.
 */
@Injectable()
export class OrderContractService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(OrderContractPhoto)
    private readonly photoRepo: Repository<OrderContractPhoto>,
    private readonly tenantService: TenantService,
    private readonly activityLogService: OrderActivityLogService,
  ) {}

  /**
   * Bu buyurtmada shartnoma majburiymi: sozlama yoqilgandan keyin ochilgan
   * YOKI gilam hali mashinaga olinmagan (shartnoma aynan shu paytda imzolanadi).
   */
  async required(order: Order): Promise<boolean> {
    const company = await this.companyRepo.findOne({
      where: { id: order.companyId },
      select: ['id', 'pickupContractRequired', 'pickupContractRequiredAt'],
    });
    if (!company?.pickupContractRequired || !company.pickupContractRequiredAt) {
      return false;
    }
    return (
      !order.pickupInVanAt ||
      order.createdAt.getTime() >= company.pickupContractRequiredAt.getTime()
    );
  }

  async summary(orderId: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    this.assertCanView(order, user);
    const photos = await this.photoRepo.find({
      where: { orderId, companyId: order.companyId },
      relations: { createdBy: true },
      order: { createdAt: 'ASC' },
    });
    return {
      required: await this.required(order),
      canEdit: this.canEdit(order, user),
      max: CONTRACT_MAX_PHOTOS,
      photos: photos.map((p) => ({
        id: p.id,
        createdAt: p.createdAt.toISOString(),
        createdByName: p.createdBy?.fullName ?? null,
      })),
      skipped: order.contractSkippedAt
        ? { at: order.contractSkippedAt.toISOString(), reason: order.contractSkipReason }
        : null,
    };
  }

  async add(orderId: string, image: Buffer | undefined, user: AuthUser) {
    if (!image) throw new BadRequestException('Shartnoma rasmini yuklang');
    const order = await this.loadOrder(orderId);
    this.assertCanEdit(order, user);
    const count = await this.photoRepo.count({
      where: { orderId, companyId: order.companyId },
    });
    if (count >= CONTRACT_MAX_PHOTOS) {
      throw new BadRequestException(
        `Shartnomaga ko'pi bilan ${CONTRACT_MAX_PHOTOS} ta rasm biriktiriladi`,
      );
    }
    const photo = await this.toStored(image);
    await this.photoRepo.insert({
      companyId: order.companyId,
      orderId,
      photo,
      createdById: user.userId,
    });
    // Rasm kelgach «imzolamadi» belgisi yolg'on bo'lib qolardi.
    if (order.contractSkippedAt) {
      await this.orderRepo.update(
        { id: orderId, companyId: order.companyId },
        { contractSkippedAt: null, contractSkipReason: null, contractSkippedById: null },
      );
    }
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.CONTRACT_ATTACHED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { count: count + 1 },
    });
    return this.summary(orderId, user);
  }

  async photo(orderId: string, photoId: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    this.assertCanView(order, user);
    const row = await this.photoRepo
      .createQueryBuilder('p')
      .addSelect('p.photo')
      .where('p.id = :photoId AND p.order_id = :orderId AND p.company_id = :companyId', {
        photoId,
        orderId,
        companyId: order.companyId,
      })
      .getOne();
    if (!row) throw new NotFoundException('Rasm topilmadi');
    return row.photo;
  }

  async remove(orderId: string, photoId: string, user: AuthUser) {
    const order = await this.loadOrder(orderId);
    this.assertCanEdit(order, user);
    const result = await this.photoRepo.delete({
      id: photoId,
      orderId,
      companyId: order.companyId,
    });
    if (!result.affected) throw new NotFoundException('Rasm topilmadi');
    return this.summary(orderId, user);
  }

  /** Mijoz imzolamadi: gilam baribir olinadi, sababi buyurtmada va jurnalda qoladi. */
  async skip(orderId: string, reason: string, user: AuthUser) {
    const text = reason?.trim() ?? '';
    if (text.length < 3) throw new BadRequestException('Sababini yozing');
    const order = await this.loadOrder(orderId);
    this.assertCanEdit(order, user);
    await this.orderRepo.update(
      { id: orderId, companyId: order.companyId },
      {
        contractSkippedAt: new Date(),
        contractSkipReason: text.slice(0, 255),
        contractSkippedById: user.userId,
      },
    );
    await this.activityLogService.log({
      orderId,
      activityType: OrderActivityType.CONTRACT_SKIPPED,
      performedById: user.userId,
      performedByRole: user.role,
      metadata: { reason: text.slice(0, 255) },
    });
    return this.summary(orderId, user);
  }

  /** `confirmPickupInVan`: rasm bor yoki «imzolamadi» sababi aytilgan. */
  async assertPickupReady(order: Order) {
    if (!(await this.required(order))) return;
    if (order.contractSkippedAt) return;
    const count = await this.photoRepo.count({
      where: { orderId: order.id, companyId: order.companyId },
    });
    if (count === 0) {
      throw new BadRequestException(
        "Imzolangan shartnoma rasmini biriktiring yoki «Mijoz imzolamadi» ni belgilang",
      );
    }
  }

  private async loadOrder(orderId: string) {
    const companyId = this.tenantService.requireCompanyId();
    const order = await this.orderRepo.findOne({ where: { id: orderId, companyId } });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    return order;
  }

  /** Haydovchi — faqat o'z buyurtmasi, gilam hali uning qo'lida (sexga topshirguncha). */
  private isOwnPickup(order: Order, user: AuthUser) {
    return (
      user.role === UserRole.DRIVER &&
      order.driverId === user.userId &&
      (order.status === OrderLifecycleStatus.PENDING ||
        order.status === OrderLifecycleStatus.IN_TRANSIT)
    );
  }

  private canView(order: Order, user: AuthUser) {
    return (
      CONTRACT_VIEW_ROLES.includes(user.role) ||
      (user.role === UserRole.DRIVER && order.driverId === user.userId)
    );
  }

  private canEdit(order: Order, user: AuthUser) {
    // Ofis keyinroq ham biriktiradi (haydovchi rasmni olib kelgan qog'ozdan).
    return CONTRACT_VIEW_ROLES.includes(user.role) || this.isOwnPickup(order, user);
  }

  private assertCanView(order: Order, user: AuthUser) {
    if (!this.canView(order, user)) {
      throw new ForbiddenException("Shartnomani ko'rishga ruxsat yo'q");
    }
  }

  private assertCanEdit(order: Order, user: AuthUser) {
    if (!this.canEdit(order, user)) {
      throw new ForbiddenException("Shartnomani o'zgartirishga ruxsat yo'q");
    }
  }

  /** Burilish EXIF bo'yicha to'g'rilanadi, keyin metadata (joy) olib tashlanadi. */
  private async toStored(image: Buffer) {
    try {
      return await sharp(image)
        .rotate()
        .resize({
          width: CONTRACT_PHOTO_MAX_PX,
          height: CONTRACT_PHOTO_MAX_PX,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .jpeg({ quality: 80 })
        .toBuffer();
    } catch {
      throw new BadRequestException("Rasmni o'qib bo'lmadi — qaytadan suratga oling");
    }
  }
}
