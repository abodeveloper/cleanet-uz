import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { unlink } from 'fs/promises';
import { Repository } from 'typeorm';
import { resolveLocalUploadPath } from '../../common/utils/upload-files.util';
import { TenantService } from '../../common/services/tenant.service';
import { PortfolioItem } from '../../entities/portfolio-item.entity';
import { Service } from '../../entities/service.entity';
import {
  buildCombinedPhoto,
  portfolioUrlPrefix,
  savePortfolioPhoto,
} from './portfolio-images';

/** Korxonada shuncha ishdan ortiq saqlanmaydi — portfolio galereya, arxiv emas. */
export const PORTFOLIO_MAX_ITEMS = 60;

export type PortfolioInput = {
  beforePhoto?: string;
  afterPhoto?: string;
  title?: string | null;
  description?: string | null;
  serviceId?: string | null;
  published?: boolean;
};

/**
 * Portfolio — rahbar joylaydigan «oldin / keyin» ishlar. Mijoz botida
 * («🖼 Ishlarimiz») va Mini App'da ko'rsatiladi.
 */
@Injectable()
export class PortfolioService {
  private readonly logger = new Logger(PortfolioService.name);

  constructor(
    private readonly tenant: TenantService,
    @InjectRepository(PortfolioItem)
    private readonly repo: Repository<PortfolioItem>,
    @InjectRepository(Service)
    private readonly serviceRepo: Repository<Service>,
  ) {}

  uploadPhoto(buffer: Buffer | undefined) {
    if (!buffer?.length) throw new BadRequestException('Rasm fayli topilmadi');
    return savePortfolioPhoto(this.tenant.requireCompanyId(), buffer).then(
      (url) => ({ url }),
      () => {
        throw new BadRequestException('Rasmni o‘qib bo‘lmadi');
      },
    );
  }

  list() {
    return this.repo.find({
      where: { companyId: this.tenant.requireCompanyId() },
      relations: ['service'],
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  async create(input: PortfolioInput, userId: string | null) {
    const companyId = this.tenant.requireCompanyId();
    if (!input.beforePhoto || !input.afterPhoto) {
      throw new BadRequestException('«Oldin» va «Keyin» rasmlari kerak');
    }
    const count = await this.repo.count({ where: { companyId } });
    if (count >= PORTFOLIO_MAX_ITEMS) {
      throw new BadRequestException(
        `Portfolioda ko‘pi bilan ${PORTFOLIO_MAX_ITEMS} ta ish — eskisini o‘chiring`,
      );
    }
    const item = this.repo.create({
      companyId,
      beforePhoto: this.ownPhoto(companyId, input.beforePhoto),
      afterPhoto: this.ownPhoto(companyId, input.afterPhoto),
      title: input.title?.trim().slice(0, 160) || null,
      description: input.description?.trim().slice(0, 300) || null,
      serviceId: await this.ownService(companyId, input.serviceId),
      published: input.published ?? true,
      // Yangisi tepada — eng so'nggi ish birinchi ko'rinsin.
      sortOrder: (await this.minSort(companyId)) - 1,
      createdById: userId,
    });
    item.combinedPhoto = await this.combine(item);
    return this.repo.save(item);
  }

  async update(id: string, input: PortfolioInput) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    const old = [item.beforePhoto, item.afterPhoto, item.combinedPhoto];
    if (input.beforePhoto) item.beforePhoto = this.ownPhoto(companyId, input.beforePhoto);
    if (input.afterPhoto) item.afterPhoto = this.ownPhoto(companyId, input.afterPhoto);
    if (input.title !== undefined) item.title = input.title?.trim().slice(0, 160) || null;
    if (input.description !== undefined) {
      item.description = input.description?.trim().slice(0, 300) || null;
    }
    if (input.serviceId !== undefined) {
      item.serviceId = await this.ownService(companyId, input.serviceId);
    }
    if (input.published !== undefined) item.published = input.published;
    const photosChanged = item.beforePhoto !== old[0] || item.afterPhoto !== old[1];
    if (photosChanged) item.combinedPhoto = await this.combine(item);
    const saved = await this.repo.save(item);
    if (photosChanged) {
      await this.removeFiles(
        old.filter(
          (u): u is string =>
            !!u && u !== item.beforePhoto && u !== item.afterPhoto && u !== item.combinedPhoto,
        ),
      );
    }
    return saved;
  }

  async remove(id: string) {
    const companyId = this.tenant.requireCompanyId();
    const item = await this.find(companyId, id);
    await this.repo.delete({ id: item.id, companyId });
    await this.removeFiles([item.beforePhoto, item.afterPhoto, item.combinedPhoto]);
    return { ok: true as const };
  }

  /** Tartib — rahbar yuborgan ro'yxat bo'yicha (faqat o'z ishlari). */
  async reorder(ids: string[]) {
    const companyId = this.tenant.requireCompanyId();
    const own = await this.repo.find({ where: { companyId }, select: ['id'] });
    const known = new Set(own.map((i) => i.id));
    const order = ids.filter((id) => known.has(id));
    await this.repo.manager.transaction(async (m) => {
      for (const [i, id] of order.entries()) {
        await m.update(PortfolioItem, { id, companyId }, { sortOrder: i });
      }
    });
    return { ok: true as const };
  }

  /** Mijozga ko'rinadigan ishlar — bot va Mini App shu yerdan oladi. */
  published(companyId: string, limit = PORTFOLIO_MAX_ITEMS) {
    return this.repo.find({
      where: { companyId, published: true },
      relations: ['service'],
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
      take: limit,
    });
  }

  // ─── Yordamchilar ────────────────────────────────────────────────────

  private async find(companyId: string, id: string) {
    const item = await this.repo.findOne({ where: { id, companyId } });
    if (!item) throw new NotFoundException('Ish topilmadi');
    return item;
  }

  /** Faqat o'z korxonasi papkasiga yuklangan rasm — begona URL qabul qilinmaydi. */
  private ownPhoto(companyId: string, url: string): string {
    const clean = url.trim();
    if (
      !clean.startsWith(portfolioUrlPrefix(companyId)) ||
      clean.includes('..') ||
      !resolveLocalUploadPath(clean)
    ) {
      throw new BadRequestException('Rasm topilmadi — qayta yuklang');
    }
    return clean;
  }

  private async ownService(companyId: string, serviceId?: string | null) {
    if (!serviceId) return null;
    const exists = await this.serviceRepo.count({ where: { id: serviceId, companyId } });
    if (!exists) throw new BadRequestException('Xizmat topilmadi');
    return serviceId;
  }

  private async minSort(companyId: string): Promise<number> {
    const row = await this.repo
      .createQueryBuilder('p')
      .select('COALESCE(MIN(p.sort_order), 0)', 'min')
      .where('p.company_id = :companyId', { companyId })
      .getRawOne<{ min: string }>();
    return Number(row?.min ?? 0);
  }

  private async combine(item: PortfolioItem): Promise<string | null> {
    const before = resolveLocalUploadPath(item.beforePhoto);
    const after = resolveLocalUploadPath(item.afterPhoto);
    if (!before || !after) return null;
    try {
      return await buildCombinedPhoto(item.companyId, before, after);
    } catch (err) {
      // Birlashtirilgan rasm faqat bot albomi uchun — usiz ish baribir saqlanadi.
      this.logger.warn(`Portfolio rasmi birlashtirilmadi: ${String(err)}`);
      return null;
    }
  }

  private async removeFiles(urls: (string | null)[]) {
    for (const url of urls) {
      const path = resolveLocalUploadPath(url);
      if (path) await unlink(path).catch(() => undefined);
    }
  }
}
