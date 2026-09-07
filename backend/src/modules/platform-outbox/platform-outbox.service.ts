import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OutboxStatus } from '../../common/enums';
import {
  buildPaginatedResult,
  PaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { PlatformOutboxQueryDto } from './dto/platform-outbox-query.dto';

export interface OutboxHealth {
  pending: number;
  processing: number;
  failed: number;
  /** Eng eski bajarilmagan qatorning yoshi (daqiqa). Navbat qotib qolganini
   *  shundan bilinadi: soni kichik bo'lsa ham yoshi katta bo'lishi mumkin. */
  oldestPendingMinutes: number | null;
}

/**
 * Navbat holati — super admin uchun.
 *
 * Nega kerak: qator `failed` bo'lsa u bazada qoladi va logga yoziladi, lekin
 * hech kim ko'rmasa bu «jimgina yo'qolish»dan uncha farq qilmaydi. Shu sahifa
 * yetkazilmagan ishni KO'RINADIGAN qiladi va sababini tuzatgandan keyin qayta
 * urinish imkonini beradi.
 */
@Injectable()
export class PlatformOutboxService {
  private readonly logger = new Logger(PlatformOutboxService.name);

  constructor(
    @InjectRepository(EventOutbox)
    private readonly outboxRepo: Repository<EventOutbox>,
  ) {}

  /** Kartochkalar uchun qisqa holat. */
  async health(): Promise<OutboxHealth> {
    const rows = await this.outboxRepo
      .createQueryBuilder('o')
      .select('o.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .addSelect('MIN(o.created_at)', 'oldest')
      .where('o.status != :delivered', { delivered: OutboxStatus.DELIVERED })
      .groupBy('o.status')
      .getRawMany<{
        status: OutboxStatus;
        count: string;
        oldest: Date | null;
      }>();

    const byStatus = new Map(rows.map((r) => [r.status, r]));
    const openRows = rows.filter(
      (r) =>
        r.status === OutboxStatus.PENDING ||
        r.status === OutboxStatus.PROCESSING,
    );
    const oldest = openRows
      .map((r) => r.oldest)
      .filter((d): d is Date => !!d)
      .sort((a, b) => a.getTime() - b.getTime())[0];

    return {
      pending: Number(byStatus.get(OutboxStatus.PENDING)?.count ?? 0),
      processing: Number(byStatus.get(OutboxStatus.PROCESSING)?.count ?? 0),
      failed: Number(byStatus.get(OutboxStatus.FAILED)?.count ?? 0),
      oldestPendingMinutes: oldest
        ? Math.floor((Date.now() - oldest.getTime()) / 60_000)
        : null,
    };
  }

  /** Bajarilmagan qatorlar ro'yxati (eng eskisi tepada). */
  async findUnresolved(
    query: PlatformOutboxQueryDto,
  ): Promise<PaginatedResult<EventOutbox>> {
    const { page, limit, skip } = resolvePagination(query);
    const statuses = query.status
      ? [query.status]
      : [OutboxStatus.PENDING, OutboxStatus.PROCESSING, OutboxStatus.FAILED];

    const qb = this.outboxRepo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.activityLog', 'log')
      .where('o.status IN (:...statuses)', { statuses });

    if (query.consumer) {
      qb.andWhere('o.consumer = :consumer', { consumer: query.consumer });
    }
    if (query.companyId) {
      qb.andWhere('o.companyId = :companyId', { companyId: query.companyId });
    }

    const [data, total] = await qb
      .orderBy('o.createdAt', 'ASC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return buildPaginatedResult(data, total, page, limit);
  }

  /**
   * Qayta urinishga qo'yadi: `failed` qatorni `pending` qiladi va hisobni
   * noldan boshlaydi (sabab tuzatilgan deb hisoblanadi).
   *
   * Ishning O'ZI takrorlanmaydi: handler'lar idempotent va bildirishnoma
   * `source_activity_id` unikal indeksi bilan himoyalangan.
   */
  async retry(ids: string[]): Promise<{ retried: number }> {
    if (!ids.length) return { retried: 0 };

    const rows = await this.outboxRepo.find({
      where: { id: In(ids) },
      select: { id: true, status: true },
    });
    if (!rows.length) throw new NotFoundException('Navbat qatori topilmadi');

    // Bajarilgan qatorni qayta urishning ma'nosi yo'q — o'tkazib yuboramiz.
    const retriable = rows
      .filter((r) => r.status !== OutboxStatus.DELIVERED)
      .map((r) => r.id);
    if (!retriable.length) return { retried: 0 };

    await this.outboxRepo.update(
      { id: In(retriable) },
      {
        status: OutboxStatus.PENDING,
        attempts: 0,
        nextAttemptAt: new Date(),
        lastError: null,
      },
    );
    this.logger.log(`Navbat qayta urinishga qo'yildi: ${retriable.length} ta`);
    return { retried: retriable.length };
  }
}
