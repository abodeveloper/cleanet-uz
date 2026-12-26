import { Injectable } from '@nestjs/common';
import { TenantService } from '../../common/services/tenant.service';
import { DomainAuditService } from '../../common/services/domain-audit.service';
import { DomainAuditAction, DomainAuditEntityType } from '../../common/enums';
import { Customer } from '../../entities/customer.entity';
import {
  CustomerAddressesService,
  type CustomerAddressInput,
} from '../customer-app/customer-addresses.service';
import { customerLinks } from './customer-links';

/** Mijoz manzillari — xodim tomoni: korxona tokendan, o'zgarish jurnalga. */
@Injectable()
export class CustomerStaffAddressesService {
  constructor(
    private readonly addresses: CustomerAddressesService,
    private readonly tenantService: TenantService,
    private readonly domainAudit: DomainAuditService,
  ) {}

  list(customerId: string) {
    return this.addresses.list(
      this.tenantService.requireCompanyId(),
      customerId,
    );
  }

  links(customerId: string) {
    return customerLinks(
      this.addresses.manager,
      this.tenantService.requireCompanyId(),
      customerId,
    );
  }

  create(customerId: string, input: CustomerAddressInput, userId: string) {
    return this.audited(customerId, (companyId) =>
      this.addresses.create(companyId, customerId, input, {
        kind: 'staff',
        userId,
      }),
    );
  }

  update(
    customerId: string,
    id: string,
    input: CustomerAddressInput,
    userId: string,
  ) {
    return this.audited(customerId, (companyId) =>
      this.addresses.update(companyId, customerId, id, input, {
        kind: 'staff',
        userId,
      }),
    );
  }

  makeMain(customerId: string, id: string, userId: string) {
    return this.audited(customerId, (companyId) =>
      this.addresses.makeMain(companyId, customerId, id, {
        kind: 'staff',
        userId,
      }),
    );
  }

  remove(customerId: string, id: string, userId: string) {
    return this.audited(customerId, (companyId) =>
      this.addresses.remove(companyId, customerId, id, {
        kind: 'staff',
        userId,
      }),
    );
  }

  /** Jurnalda asosiy manzil almashgani ko'rinsin (karta tahriri kabi). */
  private async audited<T>(
    customerId: string,
    run: (companyId: string) => Promise<T>,
  ): Promise<T> {
    const companyId = this.tenantService.requireCompanyId();
    const snapshot = () =>
      this.addresses.manager.findOne(Customer, {
        where: { id: customerId, companyId },
        select: [
          'id',
          'address',
          'addressDetails',
          'locationLat',
          'locationLng',
          'locationSource',
        ],
      });
    const before = await snapshot();
    const result = await run(companyId);
    const after = await snapshot();
    if (JSON.stringify(before) !== JSON.stringify(after)) {
      await this.domainAudit.record({
        entityType: DomainAuditEntityType.CUSTOMER,
        entityId: customerId,
        action: DomainAuditAction.UPDATE,
        snapshot: { before, after } as never,
      });
    }
    return result;
  }
}
