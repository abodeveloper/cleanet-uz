import { ForbiddenException } from '@nestjs/common';
import {
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
} from 'typeorm';
import { BaseTenantEntity } from '../entities/base-tenant.entity';
import { TenantContext } from '../context/tenant.context';
import { UserRole } from '../enums';

@EventSubscriber()
export class TenantSubscriber implements EntitySubscriberInterface<BaseTenantEntity> {
  listenTo() {
    return BaseTenantEntity;
  }

  beforeInsert(event: InsertEvent<BaseTenantEntity>): void {
    const companyId = TenantContext.getCompanyId();
    if (companyId && !event.entity.companyId) {
      event.entity.companyId = companyId;
    }
  }

  /**
   * Ikkinchi himoya qatlami (defense-in-depth). Kompaniya foydalanuvchisi
   * so'rovi boshqa kompaniyaning satrini yuklasa — bu unutilgan
   * `where: { companyId }` filtrini bildiradi. Jim sizish o'rniga so'rovni
   * to'xtatamiz. Kontekst yo'q (seed, migratsiya, fon vazifalari) yoki
   * super_admin bo'lsa — cheklov qo'llanmaydi.
   */
  afterLoad(entity: BaseTenantEntity): void {
    const store = TenantContext.getStore();
    if (
      !store ||
      (store.role as UserRole) === UserRole.SUPER_ADMIN ||
      !store.companyId
    ) {
      return;
    }
    if (entity.companyId && entity.companyId !== store.companyId) {
      throw new ForbiddenException("Ma'lumotga ruxsat yo'q");
    }
  }
}
