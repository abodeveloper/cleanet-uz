import { Injectable } from '@nestjs/common';
import { EntityManager, IsNull } from 'typeorm';
import { MoneyPlaceKind, UserRole } from '../../common/enums';
import { MoneyPlace } from '../../entities/money-place.entity';
import { User } from '../../entities/user.entity';

/**
 * Naqd qaysi KASSAGA tushadi yoki qaysi kassadan chiqadi — bitta qoida.
 *
 * Kassa — JISMONIY JOY, odam emas (Poster, iiko, 1C:УНФ da ham shunday):
 * - rahbar → O'ZINING «Rahbar kassasi» (rahbar qabul qilgan naqd uning
 *   qo'lida — sexdagi kassa bilan ham, boshqa rahbarning puli bilan ham
 *   aralashmaydi). Kassirlar bitta jismoniy qutini ulashadi, rahbarlar esa
 *   yo'q — shuning uchun rahbar kassasi ODAM bo'yicha;
 * - mas'ul qilib biriktirilgan qo'shimcha kassasi bor xodim → o'sha kassa;
 * - qolgan har kim (kassir, operator) va aktyorsiz yozuv → «Asosiy kassa»
 *   (sexdagi bitta quti).
 *
 * Ilgari har kassirga AVTOMATIK alohida kassa ochilardi: sexdagi bitta
 * qutida uchta virtual kassa paydo bo'lar («Sevara kassasi», «Asosiy
 * kassa», «Rahbar kassasi») va «bu pul qaysi kassada?» degan savol
 * chalkashib ketardi. Qo'shimcha kassa endi faqat rahbar QO'LDA ochadi
 * (ikkinchi kassir stoli, filial).
 *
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
        return this.ownerCashFor(manager, companyId, user.id);
      }
      if (user) {
        const own = await manager.findOne(MoneyPlace, {
          where: {
            companyId,
            userId: user.id,
            kind: MoneyPlaceKind.CASH_DRAWER,
            archivedAt: IsNull(),
          },
          select: { id: true },
        });
        if (own) return own.id;
      }
    }
    return this.singleton(manager, companyId, MoneyPlaceKind.CASH_DRAWER);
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

  /**
   * Rahbarning O'Z kassasi. Yo'q bo'lsa ochiladi. Egasi yozilmagan eski
   * «Rahbar kassasi» qolgan bo'lsa (migratsiyadan o'tmagan baza) — birinchi
   * murojaat qilgan rahbar uni o'ziga oladi: pul egasiz qolmasin.
   */
  async ownerCashFor(
    manager: EntityManager,
    companyId: string,
    userId: string,
  ): Promise<string> {
    await this.lock(manager, `${companyId}:${MoneyPlaceKind.OWNER_CASH}`);
    const base = { companyId, kind: MoneyPlaceKind.OWNER_CASH, archivedAt: IsNull() };
    const own = await manager.findOne(MoneyPlace, {
      where: { ...base, userId },
      select: { id: true },
    });
    if (own) return own.id;
    const legacy = await manager.findOne(MoneyPlace, {
      where: { ...base, userId: IsNull() },
      select: { id: true },
      order: { createdAt: 'ASC' },
    });
    if (legacy) {
      await manager.update(MoneyPlace, { id: legacy.id }, { userId });
      return legacy.id;
    }
    const saved = await manager.save(
      manager.create(MoneyPlace, {
        companyId,
        kind: MoneyPlaceKind.OWNER_CASH,
        userId,
        archivedAt: null,
      }),
    );
    return saved.id;
  }

  /**
   * Aniq rahbar ko'rsatilmagan holat uchun (kun yopishda odatiy oluvchi,
   * kassirga ko'rinadigan «Rahbar kassasi»): eng eski ochiq rahbar kassasi,
   * yo'q bo'lsa — korxonaning eng eski faol rahbariniki.
   */
  async defaultOwnerCash(manager: EntityManager, companyId: string): Promise<string> {
    const first = await manager.findOne(MoneyPlace, {
      where: { companyId, kind: MoneyPlaceKind.OWNER_CASH, archivedAt: IsNull() },
      select: { id: true },
      order: { createdAt: 'ASC' },
    });
    if (first) return first.id;
    const admin = await manager.findOne(User, {
      where: { companyId, role: UserRole.COMPANY_ADMIN, isActive: true },
      select: { id: true },
      order: { createdAt: 'ASC' },
    });
    return admin
      ? this.ownerCashFor(manager, companyId, admin.id)
      : this.singleton(manager, companyId, MoneyPlaceKind.OWNER_CASH);
  }

  /** Korxonada bir nechta rahbar kassasi bormi (nomga ism qo'shish uchun). */
  async sharedOwnerCash(manager: EntityManager, companyId: string): Promise<boolean> {
    const n = await manager.count(MoneyPlace, {
      where: { companyId, kind: MoneyPlaceKind.OWNER_CASH, archivedAt: IsNull() },
    });
    return n > 1;
  }

  /** Tranzaksiya oxirigacha ushlanadigan qulf (yaratish poygasiga qarshi). */
  private async lock(manager: EntityManager, key: string): Promise<void> {
    await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `money_place:${key}`,
    ]);
  }
}
