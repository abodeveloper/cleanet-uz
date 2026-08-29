import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { UserRole } from '../enums';
import { User } from '../../entities/user.entity';

/**
 * Platformaning O'Z korxonasi — mijoz emas.
 *
 * Super admin ham bir korxonaga biriktirilgan (`users.company_id` majburiy),
 * lekin u SaaS mijozi emas: statistikaga, ro'yxatga va daromadga kirmasligi
 * kerak. Aks holda «Jami korxonalar» soni mijozlar ro'yxatidan farq qiladi va
 * platforma o'zini o'ziga mijoz qilib sanaydi.
 *
 * Belgisi alohida ustunda saqlanmaydi — u koddan kelib chiqadi: super admin
 * qaysi korxonada bo'lsa, o'sha korxona platformaniki. Shu sababli yangi
 * ustun/migratsiya kerak emas va belgi hech qachon haqiqatdan ajralib
 * qolmaydi.
 */
@Injectable()
export class PlatformTenantService {
  private cache: { ids: string[]; expiresAt: number } | null = null;
  private readonly ttlMs = 60_000;

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /** Super admin(lar) o'tirgan korxona ID'lari. */
  async getIds(): Promise<string[]> {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) return this.cache.ids;

    const rows = (await this.userRepo
      .createQueryBuilder('u')
      .select('DISTINCT u.company_id', 'companyId')
      .where('u.role = :role', { role: UserRole.SUPER_ADMIN })
      .andWhere('u.company_id IS NOT NULL')
      .getRawMany<{ companyId: string }>()) as Array<{ companyId: string }>;

    const ids = rows.map((r) => r.companyId);
    this.cache = { ids, expiresAt: now + this.ttlMs };
    return ids;
  }

  /** Super admin qo'shilgan/o'chirilganda chaqiriladi. */
  invalidate(): void {
    this.cache = null;
  }

  async isPlatform(companyId: string | null | undefined): Promise<boolean> {
    if (!companyId) return false;
    return (await this.getIds()).includes(companyId);
  }

  /**
   * So'rovni faqat MIJOZ korxonalari bilan cheklaydi.
   * Platforma korxonasi bo'lmasa (test bazasi) shart qo'shilmaydi.
   */
  async applyCustomerScope<T extends object>(
    qb: SelectQueryBuilder<T>,
    alias: string,
  ): Promise<SelectQueryBuilder<T>> {
    const ids = await this.getIds();
    if (ids.length === 0) return qb;
    return qb.andWhere(`${alias}.id NOT IN (:...platformIds)`, {
      platformIds: ids,
    });
  }

  /** Xotiradagi ro'yxatni filtrlash (bitta so'rovda hammasi olinganda). */
  async filterCustomers<T extends { id: string }>(rows: T[]): Promise<T[]> {
    const ids = new Set(await this.getIds());
    if (ids.size === 0) return rows;
    return rows.filter((row) => !ids.has(row.id));
  }
}
