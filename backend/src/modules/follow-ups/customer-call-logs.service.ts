import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, Repository, SelectQueryBuilder } from 'typeorm';
import { CustomerCallLogType, UserRole } from '../../common/enums';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { TenantService } from '../../common/services/tenant.service';
import { CustomerCallLog } from '../../entities/customer-call-log.entity';
import { User } from '../../entities/user.entity';
import { CustomerCallLogsQueryDto } from './dto/follow-up.dto';

type CreateCallLogInput = {
  customerId: string;
  operatorId: string;
  type: CustomerCallLogType;
  phoneNumber: string;
  notes?: string | null;
  reasonCategory?: string | null;
  orderId?: string | null;
  followUpId?: string | null;
  scheduledAt?: Date | null;
};

const EMPTY_TYPE_COUNTS = {
  total: 0,
  order_created: 0,
  follow_up_scheduled: 0,
  declined: 0,
  follow_up_completed: 0,
  follow_up_cancelled: 0,
  follow_up_rescheduled: 0,
  follow_up_no_order: 0,
  follow_up_declined_after_call: 0,
  follow_up_unreachable: 0,
  quality_satisfied: 0,
  quality_neutral: 0,
  quality_complaint: 0,
  quality_unreachable: 0,
} as const;

@Injectable()
export class CustomerCallLogsService {
  constructor(
    @InjectRepository(CustomerCallLog)
    private readonly callLogRepo: Repository<CustomerCallLog>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly tenantService: TenantService,
  ) {}

  async getCallHandlers() {
    const companyId = this.tenantService.requireCompanyId();
    const users = await this.userRepo.find({
      where: {
        companyId,
        role: In([UserRole.OPERATOR, UserRole.MANAGER, UserRole.COMPANY_ADMIN]),
      },
      select: ['id', 'fullName', 'role'],
      order: { fullName: 'ASC' },
    });
    return users.map((u) => ({ id: u.id, fullName: u.fullName, role: u.role }));
  }

  async log(input: CreateCallLogInput) {
    const companyId = this.tenantService.requireCompanyId();
    const entry = this.callLogRepo.create({
      companyId,
      customerId: input.customerId,
      operatorId: input.operatorId,
      type: input.type,
      phoneNumber: input.phoneNumber,
      notes: input.notes?.trim() || null,
      reasonCategory: input.reasonCategory ?? null,
      orderId: input.orderId ?? null,
      followUpId: input.followUpId ?? null,
      scheduledAt: input.scheduledAt ?? null,
    });
    return this.callLogRepo.save(entry);
  }

  async findByCustomer(customerId: string, query: CustomerCallLogsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.buildCallLogsQuery(companyId).andWhere(
      'log.customerId = :customerId',
      { customerId },
    );
    this.applyCallLogsFilters(qb, query);

    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return buildPaginatedResult(
      items.map((item) => this.mapCallLog(item)),
      total,
      page,
      limit,
    );
  }

  async findAll(query: CustomerCallLogsQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.buildCallLogsQuery(companyId);
    this.applyCallLogsFilters(qb, query);

    const [items, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      ...buildPaginatedResult(
        items.map((item) => this.mapCallLog(item, { includeCustomer: true })),
        total,
        page,
        limit,
      ),
      counts: await this.getTypeCounts(companyId),
    };
  }

  private buildCallLogsQuery(companyId: string) {
    return this.callLogRepo
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.operator', 'operator')
      .leftJoinAndSelect('log.order', 'order')
      .leftJoinAndSelect('log.followUp', 'followUp')
      .leftJoinAndSelect('log.customer', 'customer')
      .where('log.companyId = :companyId', { companyId })
      .orderBy('log.createdAt', 'DESC');
  }

  private applyCallLogsFilters(
    qb: SelectQueryBuilder<CustomerCallLog>,
    query: CustomerCallLogsQueryDto,
  ) {
    if (query.type) {
      qb.andWhere('log.type = :type', { type: query.type });
    }

    if (query.operatorId) {
      qb.andWhere('log.operatorId = :operatorId', {
        operatorId: query.operatorId,
      });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('log.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('log.notes ILIKE :pattern', { pattern })
            .orWhere('log.phoneNumber ILIKE :pattern', { pattern })
            .orWhere('operator.fullName ILIKE :pattern', { pattern })
            .orWhere('customer.fullName ILIKE :pattern', { pattern })
            .orWhere('customer.phoneNumber ILIKE :pattern', { pattern })
            .orWhere('CAST(order.orderNumber AS TEXT) LIKE :pattern', {
              pattern,
            });
        }),
      );
    }
  }

  private async getTypeCounts(companyId: string) {
    const rows = await this.callLogRepo
      .createQueryBuilder('log')
      .select('log.type', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('log.companyId = :companyId', { companyId })
      .groupBy('log.type')
      .getRawMany<{ type: CustomerCallLogType; count: string }>();

    const counts: Record<keyof typeof EMPTY_TYPE_COUNTS, number> = {
      ...EMPTY_TYPE_COUNTS,
    };

    for (const row of rows) {
      const value = Number(row.count);
      counts.total += value;
      if (row.type in counts) {
        counts[row.type as keyof typeof EMPTY_TYPE_COUNTS] = value;
      }
    }

    return counts;
  }

  private mapCallLog(
    item: CustomerCallLog,
    options?: { includeCustomer?: boolean },
  ) {
    return {
      id: item.id,
      type: item.type,
      phoneNumber: item.phoneNumber,
      notes: item.notes,
      reasonCategory: item.reasonCategory,
      scheduledAt: item.scheduledAt,
      createdAt: item.createdAt,
      operator: item.operator
        ? { id: item.operator.id, fullName: item.operator.fullName }
        : null,
      order: item.order
        ? { id: item.order.id, orderNumber: item.order.orderNumber }
        : null,
      followUp: item.followUp
        ? {
            id: item.followUp.id,
            status: item.followUp.status,
            scheduledAt: item.followUp.scheduledAt,
          }
        : null,
      customer:
        options?.includeCustomer && item.customer
          ? {
              id: item.customer.id,
              fullName: item.customer.fullName,
              phoneNumber: item.customer.phoneNumber,
            }
          : undefined,
    };
  }
}
