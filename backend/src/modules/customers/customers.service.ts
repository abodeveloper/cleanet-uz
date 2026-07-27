import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  buildPaginatedResult,
  resolvePagination,
} from '../../common/dto/pagination.dto';
import { CustomerSegment, CustomerSource } from '../../common/enums';
import { applyIlikeSearch } from '../../common/utils/list-search.util';
import { applyListSort } from '../../common/utils/list-sort.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { CustomersListQueryDto } from './dto/customers-list-query.dto';
import { DebtorsQueryDto } from './dto/debtors-query.dto';
import { TenantService } from '../../common/services/tenant.service';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderLifecycleStatus } from '../../common/enums';
import { CreateCustomerDto, UpdateCustomerDto } from './dto/customer.dto';
import { PaymentsService } from '../payments/payments.service';

@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepo: Repository<Customer>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly tenantService: TenantService,
    @Inject(forwardRef(() => PaymentsService))
    private readonly paymentsService: PaymentsService,
  ) {}

  /** Qarzdorlar ro'yxati (qarz > 0), va'da sanasi va muddati o'tgan belgisi bilan. */
  async findDebtors(query: DebtorsQueryDto) {
    // Eski data: haydovchi yig'gan PENDING hali paidAmount da bo'lmasa — avval sinxron.
    await this.paymentsService.syncLegacyPendingCredits();

    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .where('customer.companyId = :companyId', { companyId })
      .andWhere('CAST(customer.debtBalance AS DECIMAL) > 0');

    applyIlikeSearch(qb, query.search, [
      'customer.fullName',
      'customer.phoneNumber',
      'customer.phoneNumber2',
    ]);

    if (query.overdueOnly === 'true') {
      qb.andWhere('customer.debtDueAt IS NOT NULL').andWhere(
        'customer.debtDueAt < NOW()',
      );
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        fullName: 'customer.fullName',
        debtBalance: 'CAST(customer.debtBalance AS DECIMAL)',
        debtDueAt: 'customer.debtDueAt',
        createdAt: 'customer.createdAt',
      },
      { column: 'CAST(customer.debtBalance AS DECIMAL)', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    const [customers, total] = await qb.getManyAndCount();
    if (customers.length === 0) {
      return buildPaginatedResult([], total, page, limit);
    }

    // To'lanmagan buyurtmalar soni (alohida so'rov)
    const counts = await this.orderRepo
      .createQueryBuilder('o')
      .select('o.customer_id', 'customerId')
      .addSelect('COUNT(*)', 'cnt')
      .where('o.customer_id IN (:...ids)', {
        ids: customers.map((c) => c.id),
      })
      .andWhere('o.status = :status', {
        status: OrderLifecycleStatus.COMPLETED,
      })
      .andWhere(
        'CAST(o.total_amount AS DECIMAL) - CAST(o.paid_amount AS DECIMAL) - CAST(o.waived_amount AS DECIMAL) > 0.01',
      )
      .groupBy('o.customer_id')
      .getRawMany<{ customerId: string; cnt: string }>();
    const countMap = new Map(counts.map((r) => [r.customerId, Number(r.cnt)]));

    const now = Date.now();
    return buildPaginatedResult(
      customers.map((c) => ({
        id: c.id,
        fullName: c.fullName,
        phoneNumber: c.phoneNumber,
        phoneNumber2: c.phoneNumber2,
        debtBalance: c.debtBalance,
        debtDueAt: c.debtDueAt,
        overdue: !!c.debtDueAt && new Date(c.debtDueAt).getTime() < now,
        unpaidOrders: countMap.get(c.id) ?? 0,
      })),
      total,
      page,
      limit,
    );
  }

  /** Qarzdorlar bo'yicha umumiy ko'rsatkichlar. */
  async getDebtorsSummary() {
    await this.paymentsService.syncLegacyPendingCredits();

    const companyId = this.tenantService.requireCompanyId();
    const row = await this.customerRepo
      .createQueryBuilder('customer')
      .select(
        'COALESCE(SUM(CAST(customer.debtBalance AS DECIMAL)), 0)',
        'totalDebt',
      )
      .addSelect('COUNT(*)', 'debtorCount')
      .addSelect(
        'COUNT(*) FILTER (WHERE customer.debtDueAt IS NOT NULL AND customer.debtDueAt < NOW())',
        'overdueCount',
      )
      .addSelect(
        'COALESCE(SUM(CAST(customer.debtBalance AS DECIMAL)) FILTER (WHERE customer.debtDueAt IS NOT NULL AND customer.debtDueAt < NOW()), 0)',
        'overdueAmount',
      )
      .where('customer.companyId = :companyId', { companyId })
      .andWhere('CAST(customer.debtBalance AS DECIMAL) > 0')
      .getRawOne<{
        totalDebt: string;
        debtorCount: string;
        overdueCount: string;
        overdueAmount: string;
      }>();

    return {
      totalDebt: Number(row?.totalDebt ?? 0).toFixed(2),
      debtorCount: Number(row?.debtorCount ?? 0),
      overdueCount: Number(row?.overdueCount ?? 0),
      overdueAmount: Number(row?.overdueAmount ?? 0).toFixed(2),
    };
  }

  /** Qarz qaytarish va'da sanasini belgilash yoki tozalash. */
  async updateDebtDue(id: string, debtDueAt: string | null | undefined) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    customer.debtDueAt = debtDueAt ? new Date(debtDueAt) : null;
    await this.customerRepo.save(customer);
    return customer;
  }

  findAll(query: CustomersListQueryDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { page, limit, skip } = resolvePagination(query);

    const qb = this.customerRepo
      .createQueryBuilder('customer')
      .where('customer.companyId = :companyId', { companyId });

    applyIlikeSearch(qb, query.search, [
      'customer.fullName',
      'customer.phoneNumber',
      'customer.phoneNumber2',
      'customer.address',
      'customer.sourceNote',
    ]);

    if (query.hasDebt === 'true') {
      qb.andWhere('CAST(customer.debtBalance AS DECIMAL) > 0');
    }

    if (query.segment) {
      qb.andWhere('customer.segment = :segment', { segment: query.segment });
    }

    if (query.source) {
      qb.andWhere('customer.source = :source', { source: query.source });
    }

    const dateRange = resolveDateRange(query);
    if (dateRange) {
      qb.andWhere('customer.createdAt BETWEEN :dateFrom AND :dateTo', {
        dateFrom: dateRange.from,
        dateTo: dateRange.to,
      });
    }

    applyListSort(
      qb,
      query.sortBy,
      query.sortOrder,
      {
        fullName: 'customer.fullName',
        phoneNumber: 'customer.phoneNumber',
        address: 'customer.address',
        segment: 'customer.segment',
        source: 'customer.source',
        debtBalance: 'CAST(customer.debtBalance AS DECIMAL)',
        createdAt: 'customer.createdAt',
      },
      { column: 'customer.createdAt', direction: 'DESC' },
    );

    qb.skip(skip).take(limit);

    return qb
      .getManyAndCount()
      .then(([data, total]) => buildPaginatedResult(data, total, page, limit));
  }

  async findOne(id: string) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) {
      throw new NotFoundException('Mijoz topilmadi');
    }
    return customer;
  }

  async checkPhoneAvailability(phoneNumber: string, excludeId?: string) {
    const companyId = this.tenantService.requireCompanyId();
    const existing = await this.customerRepo.findOne({
      where: { companyId, phoneNumber },
      select: [
        'id',
        'fullName',
        'phoneNumber',
        'phoneNumber2',
        'address',
        'segment',
        'source',
        'sourceNote',
      ],
    });

    if (!existing || (excludeId && existing.id === excludeId)) {
      return { available: true as const };
    }

    return {
      available: false as const,
      customer: {
        id: existing.id,
        fullName: existing.fullName,
        phoneNumber: existing.phoneNumber,
        phoneNumber2: existing.phoneNumber2,
        address: existing.address,
        segment: existing.segment,
        source: existing.source,
        sourceNote: existing.sourceNote,
      },
    };
  }

  async create(dto: CreateCustomerDto) {
    const companyId = this.tenantService.requireCompanyId();
    this.assertSourceNote(dto.source, dto.sourceNote);

    const exists = await this.customerRepo.findOne({
      where: { companyId, phoneNumber: dto.phoneNumber },
    });
    if (exists) {
      throw new ConflictException('Bu telefon raqamli mijoz mavjud');
    }

    const customer = this.customerRepo.create({
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber,
      phoneNumber2: this.normalizeOptionalPhone(dto.phoneNumber2),
      address: dto.address ?? null,
      segment: dto.segment ?? CustomerSegment.NARX,
      source: dto.source,
      sourceNote: this.normalizeSourceNote(dto.source, dto.sourceNote),
      companyId,
      locationLat: dto.locationLat?.toString() ?? null,
      locationLng: dto.locationLng?.toString() ?? null,
    });
    return this.customerRepo.save(customer);
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const customer = await this.findOne(id);
    const companyId = customer.companyId;

    if (dto.phoneNumber && dto.phoneNumber !== customer.phoneNumber) {
      const exists = await this.customerRepo.findOne({
        where: { companyId, phoneNumber: dto.phoneNumber },
      });
      if (exists && exists.id !== id) {
        throw new ConflictException('Bu telefon raqamli mijoz mavjud');
      }
    }

    const nextSource = dto.source ?? customer.source;
    const rawSourceNote =
      dto.sourceNote !== undefined ? dto.sourceNote : customer.sourceNote;
    this.assertSourceNote(nextSource, rawSourceNote ?? undefined);

    if (dto.fullName !== undefined) customer.fullName = dto.fullName;
    if (dto.phoneNumber !== undefined) customer.phoneNumber = dto.phoneNumber;
    if (dto.phoneNumber2 !== undefined) {
      customer.phoneNumber2 = this.normalizeOptionalPhone(
        dto.phoneNumber2 ?? undefined,
      );
    }
    if (dto.address !== undefined) customer.address = dto.address;
    if (dto.segment !== undefined) customer.segment = dto.segment;
    if (dto.source !== undefined) customer.source = dto.source;
    if (dto.source !== undefined || dto.sourceNote !== undefined) {
      customer.sourceNote = this.normalizeSourceNote(nextSource, rawSourceNote);
    }
    if (dto.locationLat !== undefined) {
      customer.locationLat = dto.locationLat?.toString() ?? null;
    }
    if (dto.locationLng !== undefined) {
      customer.locationLng = dto.locationLng?.toString() ?? null;
    }

    return this.customerRepo.save(customer);
  }

  async updateLocation(
    id: string,
    dto: { address?: string; locationLat?: number; locationLng?: number },
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const customer = await this.customerRepo.findOne({
      where: { id, companyId },
    });
    if (!customer) throw new NotFoundException('Mijoz topilmadi');
    if (dto.address !== undefined) customer.address = dto.address || null;
    if (dto.locationLat !== undefined)
      customer.locationLat = dto.locationLat?.toString() ?? null;
    if (dto.locationLng !== undefined)
      customer.locationLng = dto.locationLng?.toString() ?? null;
    return this.customerRepo.save(customer);
  }

  async remove(id: string) {
    const customer = await this.findOne(id);
    const orderCount = await this.customerRepo.manager.count(Order, {
      where: { customerId: id, companyId: customer.companyId },
    });
    if (orderCount > 0) {
      throw new BadRequestException(
        "Buyurtmalari bor mijozni o'chirib bo'lmaydi",
      );
    }
    await this.customerRepo.remove(customer);
    return { success: true };
  }

  private normalizeOptionalPhone(value?: string | null): string | null {
    const trimmed = value?.trim();
    return trimmed ? trimmed : null;
  }

  private normalizeSourceNote(
    source: CustomerSource,
    sourceNote?: string | null,
  ): string | null {
    const trimmed = sourceNote?.trim();
    if (source === CustomerSource.MANUAL) {
      return trimmed ?? null;
    }
    return trimmed ? trimmed : null;
  }

  private assertSourceNote(source: CustomerSource, sourceNote?: string | null) {
    if (source === CustomerSource.MANUAL && !sourceNote?.trim()) {
      throw new BadRequestException(
        "Qo'lda manba tanlanganda izoh kiritilishi shart",
      );
    }
  }
}
