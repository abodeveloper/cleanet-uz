import { Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Repository } from 'typeorm';
import { Customer } from '../../entities/customer.entity';
import { CustomerAppSession } from '../../entities/customer-app-session.entity';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { SESSION_TOUCH_MS } from './web-login-rules';

/**
 * Brauzerdagi Kabinet sessiyasi — tekshirish va oxirgi faollik. Alohida
 * servis: `CustomerAppService` bazaga o'zi yozmaydi (guard), sessiya esa
 * kirish qoidasining bir qismi.
 */
@Injectable()
export class CustomerAppSessionsService {
  constructor(
    @InjectRepository(CustomerAppSession)
    private readonly sessions: Repository<CustomerAppSession>,
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
  ) {}

  /** Sessiya ochiq VA kartaning asosiy raqami hamon kod yuborilgan raqam. */
  async assertOpen(companyId: string, sessionId: string, selfId: string) {
    const session = await this.sessions.findOne({
      where: {
        id: sessionId,
        companyId,
        customerId: selfId,
        revokedAt: IsNull(),
        expiresAt: MoreThan(new Date()),
      },
    });
    if (!session) throw new UnauthorizedException();
    const self = await this.customers.findOne({
      where: { id: selfId, companyId },
      select: ['id', 'phoneNumber'],
    });
    if (!self || normalizeUzPhone(self.phoneNumber ?? '') !== session.phone) {
      throw new UnauthorizedException();
    }
    if (Date.now() - session.lastSeenAt.getTime() > SESSION_TOUCH_MS) {
      await this.sessions.update({ id: session.id }, { lastSeenAt: new Date() });
    }
  }
}
