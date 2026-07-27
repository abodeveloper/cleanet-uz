import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import {
  FinancialAuditAction,
  FinancialAuditEntityType,
} from '../enums';
import { AuthUser } from '../interfaces/auth.interface';
import { FinancialAuditLog } from '../../entities/financial-audit-log.entity';
import { TenantService } from './tenant.service';

export interface FinancialAuditInput {
  entityType: FinancialAuditEntityType;
  entityId: string;
  action: FinancialAuditAction;
  actor?: AuthUser | null;
  note?: string | null;
  snapshot?: Record<string, unknown> | null;
}

/**
 * Moliyaviy audit jurnali (append-only): kim, qachon, qaysi moliyaviy yozuvga
 * nima qildi. Defter (ledger) pul harakatini yozadi; bu esa mas'uliyat izini
 * (kim tahrirladi/o'chirdi, sabab, snapshot) beradi. O'chirilgan yozuvlar
 * tarixda qoladi.
 */
@Injectable()
export class FinancialAuditService {
  constructor(
    @InjectRepository(FinancialAuditLog)
    private readonly auditRepo: Repository<FinancialAuditLog>,
    private readonly tenantService: TenantService,
  ) {}

  /**
   * Audit yozuvini saqlaydi. `manager` berilsa — chaqiruvchining tranzaksiyasi
   * ichida (o'zgarish bilan atomar); aks holda mustaqil.
   */
  async record(
    input: FinancialAuditInput,
    manager?: EntityManager,
  ): Promise<void> {
    const companyId = this.tenantService.requireCompanyId();
    const repo = manager
      ? manager.getRepository(FinancialAuditLog)
      : this.auditRepo;
    await repo.save(
      repo.create({
        companyId,
        entityType: input.entityType,
        entityId: input.entityId,
        action: input.action,
        actorId: input.actor?.userId ?? null,
        actorRole: input.actor?.role ?? null,
        note: input.note ?? null,
        snapshot: input.snapshot ?? null,
      }),
    );
  }

  /** Bitta yozuv bo'yicha audit tarixi (eng yangi birinchi). */
  async findForEntity(
    entityType: FinancialAuditEntityType,
    entityId: string,
  ): Promise<FinancialAuditLog[]> {
    const companyId = this.tenantService.requireCompanyId();
    return this.auditRepo.find({
      where: { companyId, entityType, entityId },
      relations: ['actor'],
      order: { createdAt: 'DESC' },
    });
  }

  /** Oxirgi audit yozuvlari (ixtiyoriy tur bo'yicha filtr). */
  async findRecent(
    entityType: FinancialAuditEntityType | undefined,
    limit: number,
  ): Promise<FinancialAuditLog[]> {
    const companyId = this.tenantService.requireCompanyId();
    return this.auditRepo.find({
      where: entityType
        ? { companyId, entityType }
        : { companyId },
      relations: ['actor'],
      order: { createdAt: 'DESC' },
      take: Math.min(Math.max(1, limit), 200),
    });
  }
}
