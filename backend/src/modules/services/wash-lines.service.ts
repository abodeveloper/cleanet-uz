import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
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
import {
  isWorkshopLeg,
  workGrant,
  workKey,
} from '../../common/utils/service-addons.util';
import {
  isWorkshopRole,
  workshopJobsOf,
  workshopSidesOf,
  type WorkshopJobs,
  type WorkshopWorker,
} from '../../common/utils/workshop-labor.util';
import type { MultiJobPolicy } from '../../common/settings/place-areas';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import { User } from '../../entities/user.entity';
import { SaveWashLineDto, WashLineWorkerDto } from './dto/service.dto';

export const WASH_LINES_MAX = 10;

/** Bo'lim ochilmagan korxonada yagona «bo'lim» kaliti. */
const ALL_LINES = 'all';

/** Xodim shu ishni qaysi bo'limlarda qila oladi; bo'sh — ruxsat yo'q. */
function jobLines(
  worker: WorkshopWorker,
  side: 'wash' | 'pack',
  lineIds: string[],
): string[] {
  const own = workshopJobsOf(worker)[side];
  if (!own?.length) return [];
  if (!lineIds.length) return [ALL_LINES];
  return own === 'all' ? lineIds : lineIds.filter((id) => own.includes(id));
}

/** Katalogdagi sex ishlarining ruxsat kalitlari (`workGrant`), takrorsiz. */
function workGrants(services: Service[]): string[] {
  return [
    ...new Set(
      services.flatMap((s) =>
        (s.addons ?? [])
          .filter((a) => isWorkshopLeg(a.leg))
          .map((a) => workGrant(serviceGroupKey(s), a.name)),
      ),
    ),
  ];
}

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
        select: ['id', 'washLines', 'defaultWorkPolicy'],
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
          'avatarUrl',
          'role',
          'workshopJobs',
          'workshopWorks',
        ],
        order: { fullName: 'ASC' },
      }),
    ]);
    const lines = company?.washLines ?? [];
    const known = new Set(lines.map((l) => l.id));
    const categories = new Map<
      string,
      {
        key: string;
        name: string;
        kind: string;
        lineId: string | null;
        dryingMinutes: number | null;
      }
    >();
    for (const s of services) {
      // Joyida yuviladigan buyum sexga kelmaydi — bo'lim so'ralmaydi.
      if (
        s.archivedAt ||
        s.fulfillmentScope === ServiceFulfillmentScope.ON_SITE
      )
        continue;
      const key = serviceGroupKey(s);
      const seen = categories.get(key);
      if (seen) {
        seen.dryingMinutes ??= s.dryingMinutes || null;
        continue;
      }
      categories.set(key, {
        key,
        name: serviceBaseItemName(s),
        kind: serviceItemKind(s),
        lineId: s.washLineId && known.has(s.washLineId) ? s.washLineId : null,
        dryingMinutes: s.dryingMinutes || null,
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
    const usualKinds = new Map<string, Set<string>>();
    const mark = (map: Map<string, Set<string>>, key: string, kind: string) =>
      map.set(key, (map.get(key) ?? new Set<string>()).add(kind));
    for (const s of active) {
      for (const a of s.addons ?? []) {
        if (!isWorkshopLeg(a.leg)) continue;
        mark(workKinds, workKey(a.name), serviceGroupKey(s));
        if (a.always) mark(alwaysKinds, workKey(a.name), serviceGroupKey(s));
        if (a.usual) mark(usualKinds, workKey(a.name), serviceGroupKey(s));
      }
    }
    const grants = workGrants(active);
    return {
      lines,
      /** Korxona defaulti — bo'limda siyosat belgilanmagan bo'lsa shu qo'llaniladi. */
      defaultWorkPolicy: company?.defaultWorkPolicy ?? 'anyone',
      works: works.map((x) => {
        const categoryKeys = [...(workKinds.get(x.key) ?? [])].filter((k) =>
          categories.has(k),
        );
        const always = alwaysKinds.get(x.key);
        return {
          ...x,
          categoryKeys,
          optionalKeys: categoryKeys.filter((k) => !always?.has(k)),
          usualKeys: categoryKeys.filter(
            (k) => !always?.has(k) && usualKinds.get(x.key)?.has(k),
          ),
        };
      }),
      categories: [...categories.values()],
      workers: workers.map((w) => ({
        id: w.id,
        fullName: w.fullName,
        avatarUrl: w.avatarUrl,
        role: w.role,
        wash: jobLines(w, 'wash', [...known]),
        pack: jobLines(w, 'pack', [...known]),
        works: grants.filter((g) => w.workshopWorks?.includes(g)),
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
        // Joy hududlari va quritish vaqti saqlanib qoladi. Siyosat berilmagan
        // bo'lsa oldingisi qoladi (`undefined`), `null` — defaultga qaytadi.
        lines[lines.indexOf(line)] = {
          ...line,
          name,
          multiJobPolicy:
            dto.multiJobPolicy !== undefined
              ? dto.multiJobPolicy
              : (line.multiJobPolicy ?? null),
        };
      } else {
        if (lines.length >= WASH_LINES_MAX) {
          throw new BadRequestException(
            `Ko‘pi bilan ${WASH_LINES_MAX} ta bo‘lim ochiladi`,
          );
        }
        lines.push({ id: lineId, name, multiJobPolicy: dto.multiJobPolicy ?? null });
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
        where: { companyId: company.id, workshopJobs: Not(IsNull()) },
        select: ['id', 'workshopJobs'],
      });
      for (const w of workers) {
        const jobs = { ...w.workshopJobs };
        for (const side of ['wash', 'pack'] as const) {
          const own = jobs[side];
          if (!Array.isArray(own) || !own.includes(id)) continue;
          const left = own.filter((x) => x !== id);
          // Yagona bo'limi o'chdi: ishi qoladi, bo'lim cheklovi ketadi.
          jobs[side] = left.length ? left : 'all';
        }
        await manager.update(User, w.id, { workshopJobs: jobs });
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
      select: ['id', 'fullName', 'role', 'workshopJobs', 'workshopWorks'],
    });
    if (!worker || !isWorkshopRole(worker.role)) {
      throw new NotFoundException('Tsex xodimi topilmadi');
    }
    const company = await manager.findOneOrFail(Company, {
      where: { id: companyId },
      select: ['id', 'washLines', 'defaultWorkPolicy'],
    });
    const lines = company.washLines ?? [];
    // «Ajratilgan» bo'limda yuvish va qadoqlash bitta xodimga berilmaydi —
    // egasi tanlagan qattiq cheklov (2026-12-16). Faqat YANGI ruxsatga: eskisi
    // siyosat yoqilishidan oldin berilgan bo'lsa pasportda ogohlantiriladi,
    // boshqa bo'limdagi o'zgarishni to'smaydi (egasi, 2026-12-20).
    const ids = lines.length ? lines.map((l) => l.id) : [ALL_LINES];
    const had = (side: 'wash' | 'pack', id: string) =>
      jobLines(
        worker,
        side,
        lines.map((l) => l.id),
      ).includes(id);
    const policyOf = (lineId: string) =>
      lines.find((l) => l.id === lineId)?.multiJobPolicy ??
      company.defaultWorkPolicy ??
      'anyone';
    const conflict = ids.filter(
      (id) =>
        dto.wash.includes(id) &&
        dto.pack.includes(id) &&
        policyOf(id) === 'separate' &&
        !(had('wash', id) && had('pack', id)),
    );
    if (conflict.length) {
      const names = conflict
        .map((id) => lines.find((l) => l.id === id)?.name)
        .filter(Boolean)
        .map((name) => `«${name}»`)
        .join(', ');
      throw new BadRequestException(
        `${names ? `${names} bo‘limida` : 'Bu bo‘limda'} yuvish va qadoqlash alohida odamlarga beriladi: bitta xodimga ikkalasini berib bo‘lmaydi`,
      );
    }
    const label = (w: User) => ({
      workshopWorker: [
        w.fullName,
        [
          ...workshopSidesOf(w).map((side) => {
            const own = jobLines(
              w,
              side,
              lines.map((l) => l.id),
            );
            const where = lines
              .filter((l) => own.includes(l.id))
              .map((l) => l.name)
              .join(', ');
            return `${side === 'wash' ? 'yuvish' : 'qadoqlash'}${where ? ` (${where})` : ''}`;
          }),
          ...(w.workshopWorks ?? []).map((g) => {
            const [kind, work] = g.split('|');
            return `${work} (${kind})`;
          }),
        ].join(', '),
      ].join(' · '),
    });
    const before = label(worker);
    const services = await this.serviceRepo.find({
      where: { companyId, archivedAt: IsNull() },
      select: ['id', 'name', 'itemName', 'addons'],
    });
    const jobs: WorkshopJobs = {};
    for (const side of ['wash', 'pack'] as const) {
      const own = lines.map((l) => l.id).filter((id) => dto[side].includes(id));
      // Hammasi belgilangan — keyin ochiladigan bo'lim ham uniki.
      if (lines.length ? own.length === lines.length : dto[side].length) {
        jobs[side] = 'all';
      } else if (own.length) jobs[side] = own;
    }
    const works = workGrants(services).filter((g) => dto.works.includes(g));
    if (!jobs.wash && !jobs.pack && !works.length) {
      throw new BadRequestException('Kamida bitta ish belgilang');
    }
    worker.workshopJobs = jobs;
    worker.workshopWorks = works;
    await manager.update(User, worker.id, {
      workshopJobs: jobs,
      workshopWorks: works,
    });
    await this.audit(companyId, before, label(worker));
    return this.overview();
  }

  /**
   * Korxona default siyosati — bo'limda aniq siyosat belgilanmagan
   * (`multiJobPolicy === null`) bo'lsa shu qiymat qo'llaniladi.
   */
  async setDefaultPolicy(policy: MultiJobPolicy) {
    if (policy !== 'separate' && policy !== 'anyone') {
      throw new BadRequestException(
        'Siyosat «separate» yoki «anyone» qiymatini oladi',
      );
    }
    const companyId = this.tenantService.requireCompanyId();
    await this.serviceRepo.manager.update(Company, companyId, {
      defaultWorkPolicy: policy,
    });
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
