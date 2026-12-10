import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Repository } from 'typeorm';
import {
  DomainAuditAction,
  DomainAuditEntityType,
  ServiceFulfillmentScope,
  UserRole,
} from '../../common/enums';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { TenantService } from '../../common/services/tenant.service';
import {
  serviceBaseItemName,
  serviceGroupKey,
  serviceItemKind,
} from '../../common/settings/service-catalog';
import { workshopWorks } from '../../common/utils/item-works.util';
import { isWorkshopLeg, workKey } from '../../common/utils/service-addons.util';
import { workshopSidesOf } from '../../common/utils/workshop-labor.util';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { SaveWashLineDto, WashLineWorkerDto } from './dto/service.dto';

export const WASH_LINES_MAX = 10;

/**
 * Yuvish bo'limlari: sexdagi buyum kategoriyasiga qarab o'z bo'limining
 * navbatiga tushadi, xodim o'z bo'limini ko'radi (`workshop-worker.ts`).
 */
@Injectable()
export class WashLinesService {
  constructor(
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  async overview() {
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.serviceRepo;
    const [company, services, workers] = await Promise.all([
      manager.findOne(Company, {
        where: { id: companyId },
        select: ['id', 'washLines'],
      }),
      this.serviceRepo.find({
        where: { companyId },
        order: { name: 'ASC' },
      }),
      manager.find(User, {
        where: {
          companyId,
          isActive: true,
          role: In([UserRole.WASHER, UserRole.PACKAGER]),
        },
        select: [
          'id',
          'fullName',
          'role',
          'washLineIds',
          'workshopExtraJobs',
          'workshopWorks',
        ],
        order: { fullName: 'ASC' },
      }),
    ]);
    const lines = company?.washLines ?? [];
    const known = new Set(lines.map((l) => l.id));
    const categories = new Map<
      string,
      { key: string; name: string; kind: string; lineId: string | null }
    >();
    for (const s of services) {
      // Joyida yuviladigan buyum sexga kelmaydi — bo'lim so'ralmaydi.
      if (
        s.archivedAt ||
        s.fulfillmentScope === ServiceFulfillmentScope.ON_SITE
      )
        continue;
      const key = serviceGroupKey(s);
      if (categories.has(key)) continue;
      categories.set(key, {
        key,
        name: serviceBaseItemName(s),
        kind: serviceItemKind(s),
        lineId: s.washLineId && known.has(s.washLineId) ? s.washLineId : null,
      });
    }
    const active = services.filter((s) => !s.archivedAt && s.isActive);
    const works = workshopWorks(active);
    // Ish buyum turida yoziladi («Dazmol» — pardada): qatorda turi ko'rinmasa
    // u hamma buyumga tegishlidek o'qilardi (egasi, 2026-12-10).
    // `always` bo'lmasa ish faqat mijoz tanlaganda qilinadi: bo'lim sahifasida
    // buyum yo'lida «mijoz tanlasa» deb chiqadi.
    const workKinds = new Map<string, Set<string>>();
    const alwaysKinds = new Map<string, Set<string>>();
    const mark = (map: Map<string, Set<string>>, key: string, kind: string) =>
      map.set(key, (map.get(key) ?? new Set<string>()).add(kind));
    for (const s of active) {
      for (const a of s.addons ?? []) {
        if (!isWorkshopLeg(a.leg)) continue;
        mark(workKinds, workKey(a.name), serviceGroupKey(s));
        if (a.always) mark(alwaysKinds, workKey(a.name), serviceGroupKey(s));
      }
    }
    return {
      lines,
      works: works.map((x) => {
        const categoryKeys = [...(workKinds.get(x.key) ?? [])].filter((k) =>
          categories.has(k),
        );
        const always = alwaysKinds.get(x.key);
        return {
          ...x,
          categoryKeys,
          optionalKeys: categoryKeys.filter((k) => !always?.has(k)),
        };
      }),
      categories: [...categories.values()],
      workers: workers.map((w) => ({
        id: w.id,
        fullName: w.fullName,
        role: w.role,
        lineIds: (w.washLineIds ?? []).filter((id) => known.has(id)),
        both: workshopSidesOf(w).length > 1,
        works: works
          .filter((x) => w.workshopWorks?.includes(x.key))
          .map((x) => x.key),
      })),
    };
  }

  /** `id` yo'q — yangi bo'lim. Kategoriya faqat BITTA bo'limda: tanlansa ko'chadi. */
  async save(id: string | null, dto: SaveWashLineDto) {
    const name = dto.name.replace(/\s+/g, ' ').trim();
    if (!name) throw new BadRequestException('Bo‘lim nomini kiriting');
    await this.change(async (manager, company) => {
      const lines = [...(company.washLines ?? [])];
      const same = (a: string) => a.toLowerCase() === name.toLowerCase();
      if (lines.some((l) => l.id !== id && same(l.name))) {
        throw new ConflictException('Bunday bo‘lim bor');
      }
      const lineId = id ?? randomUUID();
      if (id) {
        const line = lines.find((l) => l.id === id);
        if (!line) throw new NotFoundException('Bo‘lim topilmadi');
        // Joy hududlari va quritish vaqti saqlanib qoladi.
        lines[lines.indexOf(line)] = { ...line, name };
      } else {
        if (lines.length >= WASH_LINES_MAX) {
          throw new BadRequestException(
            `Ko‘pi bilan ${WASH_LINES_MAX} ta bo‘lim ochiladi`,
          );
        }
        lines.push({ id: lineId, name });
      }
      const keys = new Set(dto.categoryKeys);
      const repo = manager.getRepository(Service);
      // Arxivdagi turi ham: qaytarilsa o'z bo'limida chiqsin.
      const services = await repo.find({ where: { companyId: company.id } });
      const join: string[] = [];
      const leave: string[] = [];
      for (const s of services) {
        if (keys.has(serviceGroupKey(s))) join.push(s.id);
        else if (s.washLineId === lineId) leave.push(s.id);
      }
      if (join.length) await repo.update(join, { washLineId: lineId });
      if (leave.length) await repo.update(leave, { washLineId: null });
      return lines;
    });
    return this.overview();
  }

  async remove(id: string) {
    await this.change(async (manager, company) => {
      const lines = company.washLines ?? [];
      if (!lines.some((l) => l.id === id)) {
        throw new NotFoundException('Bo‘lim topilmadi');
      }
      await manager.update(
        Service,
        { companyId: company.id, washLineId: id },
        { washLineId: null },
      );
      const workers = await manager.find(User, {
        where: { companyId: company.id },
        select: ['id', 'washLineIds'],
      });
      for (const w of workers) {
        if (!w.washLineIds?.includes(id)) continue;
        await manager.update(User, w.id, {
          washLineIds: w.washLineIds.filter((x) => x !== id),
        });
      }
      return lines.filter((l) => l.id !== id);
    });
    return this.overview();
  }

  async setWorker(workerId: string, dto: WashLineWorkerDto) {
    const companyId = this.tenantService.requireCompanyId();
    const { manager } = this.serviceRepo;
    const worker = await manager.findOne(User, {
      where: { id: workerId, companyId },
      select: [
        'id',
        'fullName',
        'role',
        'washLineIds',
        'workshopExtraJobs',
        'workshopWorks',
      ],
    });
    if (!worker || !workshopSidesOf(worker).length) {
      throw new NotFoundException('Sex xodimi topilmadi');
    }
    const company = await manager.findOneOrFail(Company, {
      where: { id: companyId },
      select: ['id', 'washLines'],
    });
    const lines = company.washLines ?? [];
    const label = (w: User) => ({
      workshopWorker: [
        w.fullName,
        [
          ...workshopSidesOf(w).map((s) =>
            s === 'wash' ? 'yuvish' : 'qadoqlash',
          ),
          ...(w.workshopWorks ?? []),
        ].join(', '),
        lines
          .filter((l) => w.washLineIds?.includes(l.id))
          .map((l) => l.name)
          .join(', ') || 'hamma bo‘limda',
      ].join(' · '),
    });
    const before = label(worker);
    const services = await this.serviceRepo.find({
      where: { companyId, archivedAt: IsNull() },
      select: ['id', 'addons'],
    });
    const works = workshopWorks(services);
    worker.washLineIds = lines
      .map((l) => l.id)
      .filter((id) => dto.lineIds.includes(id));
    worker.workshopExtraJobs = dto.both
      ? [worker.role === UserRole.WASHER ? 'pack' : 'wash']
      : [];
    if (dto.works) {
      worker.workshopWorks = works
        .map((w) => w.key)
        .filter((key) => dto.works!.includes(key));
    }
    await manager.update(User, worker.id, {
      workshopWorks: worker.workshopWorks,
      washLineIds: worker.washLineIds,
      workshopExtraJobs: worker.workshopExtraJobs,
    });
    await this.audit(companyId, before, label(worker));
    return this.overview();
  }

  /** Bo'limlar ro'yxati korxona qatorida — ikki rahbar bir vaqtda yozsa yo'qolmasin. */
  private async change(
    run: (
      manager: EntityManager,
      company: Company,
    ) => Promise<Company['washLines']>,
  ) {
    const companyId = this.tenantService.requireCompanyId();
    const names = (lines: Company['washLines']) => ({
      washLines: (lines ?? []).map((l) => l.name).join(', ') || null,
    });
    const [before, after] = await this.serviceRepo.manager.transaction(
      async (manager) => {
        const company = await manager.findOneOrFail(Company, {
          where: { id: companyId },
          select: ['id', 'washLines'],
          lock: { mode: 'pessimistic_write' },
        });
        const next = await run(manager, company);
        await manager.update(Company, companyId, { washLines: next });
        return [names(company.washLines), names(next)];
      },
    );
    await this.audit(companyId, before, after);
  }

  private async audit(companyId: string, before: object, after: object) {
    await this.domainAudit.record({
      entityType: DomainAuditEntityType.COMPANY,
      entityId: companyId,
      action: DomainAuditAction.UPDATE,
      snapshot: { before, after },
    } as Parameters<DomainAuditService['record']>[0]);
  }
}
