import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { MoneyPlaceKind, UserRole } from '../../common/enums';
import { MoneyPlace } from '../../entities/money-place.entity';
import { User } from '../../entities/user.entity';

/**
 * Naqd qaysi KASSAGA tushadi yoki qaysi kassadan chiqadi — bitta qoida:
 *
 * - rahbar → «Rahbar kassasi» (rahbar qabul qilgan naqd uning qo'lida);
 * - kassir → o'z kassasi (birinchi kerak bo'lganda ochiladi);
 * - boshqa har kim (operator kassada pul olsa) va aktyorsiz yozuv →
 *   umumiy «Asosiy kassa».
 *
 * Kassalar QO'LDA yaratilmaydi: korxona hech narsa sozlamasdan ishlaydi.
 * Daftardan ATAYLAB ajratilgan — daftar shu qoidani ishlatadi, kassalar
 * servisi esa daftar balansini o'qiydi; bitta servisda ular aylanma
 * bog'lanish hosil qilardi.
 */
@Injectable()
export class MoneyPlaceResolver {
  /** Aktyorning odatiy kassasi (naqd harakatini shu odam bajardi). */
  async placeForActor(
    manager: EntityManager,
    companyId: string,
    userId: string | null | undefined,
  ): Promise<string> {
    if (userId) {
      const user = await manager.findOne(User, {
        where: { id: userId, companyId },
        select: { id: true, role: true },
      });
      if (user?.role === UserRole.COMPANY_ADMIN) {
        return this.singleton(manager, companyId, MoneyPlaceKind.OWNER_CASH);
      }
      if (user?.role === UserRole.CASHIER) {
        return this.drawerFor(manager, companyId, user.id);
      }
    }
    return this.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER);
  }

  /** Kassirning o'z kassasi — bo'lmasa ochiladi. */
  async drawerFor(
    manager: EntityManager,
    companyId: string,
    userId: string,
  ): Promise<string> {
    await this.lock(manager, `${companyId}:drawer:${userId}`);
    // Faqat KASSA turini — shu odamning kartasi ham bo'lishi mumkin.
    const found = await manager.findOne(MoneyPlace, {
      where: { companyId, userId, kind: MoneyPlaceKind.CASH_DRAWER },
      select: { id: true },
    });
    if (found) return found.id;
    const saved = await manager.save(
      manager.create(MoneyPlace, {
        companyId,
        kind: MoneyPlaceKind.CASH_DRAWER,
        userId,
        archivedAt: null,
      }),
    );
    return saved.id;
  }

  /**
   * Korxonada bittadan bo'ladigan joy: «Asosiy kassa» (egasiz kassa),
   * «Rahbar kassasi», «Bank». Ikki so'rov bir vaqtda ochmasin — qulf.
   */
  async singleton(
    manager: EntityManager,
    companyId: string,
    kind: MoneyPlaceKind,
  ): Promise<string> {
    await this.lock(manager, `${companyId}:${kind}`);
    const found = await manager.findOne(MoneyPlace, {
      where: { companyId, kind, userId: IsNull() },
      select: { id: true },
      order: { createdAt: 'ASC' },
    });
    if (found) return found.id;
    const saved = await manager.save(
      manager.create(MoneyPlace, {
        companyId,
        kind,
        userId: null,
        archivedAt: null,
      }),
    );
    return saved.id;
  }

  /** Tranzaksiya oxirigacha ushlanadigan qulf (yaratish poygasiga qarshi). */
  private async lock(manager: EntityManager, key: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `money_place:${key}`,
    ]);
  }
}
