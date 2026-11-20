import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import { hoursText } from '../telegram-bot/telegram-customer-copy';
import { withBotLocale } from '../telegram-bot/telegram-locale';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { OrderRequestNote } from '../../entities/order-request-note.entity';
import {
  NOTE_TEXT_MAX,
  sanitizeQuickReplies,
} from './instagram-conversations-rules';

/**
 * Murojaatdagi ichki izohlar va korxonaning tez javoblari. Ro'yxat
 * (ko'rinishlar, kanallar) — `OrderRequestsService.inbox`.
 */
@Injectable()
export class InstagramConversationsService {
  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(OrderRequestNote)
    private readonly notes: Repository<OrderRequestNote>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly tenant: TenantService,
  ) {}

  // ─── Ichki izohlar ────────────────────────────────────────────────

  async listNotes(requestId: string) {
    const companyId = this.tenant.requireCompanyId();
    const rows: { id: string; text: string; created_at: Date; author_id: string | null; author: string | null }[] =
      await this.notes.query(
        `SELECT n.id, n.text, n.created_at, n.author_id, u.full_name AS author
           FROM order_request_notes n
           LEFT JOIN users u ON u.id = n.author_id
          WHERE n.company_id = $1 AND n.request_id = $2
          ORDER BY n.created_at ASC LIMIT 200`,
        [companyId, requestId],
      );
    return rows.map((n) => ({
      id: n.id,
      text: n.text,
      createdAt: new Date(n.created_at).toISOString(),
      author: n.author_id ? { id: n.author_id, fullName: n.author ?? '' } : null,
    }));
  }

  async addNote(requestId: string, rawText: string, userId: string) {
    const companyId = this.tenant.requireCompanyId();
    const text = rawText?.trim() ?? '';
    if (!text) throw new BadRequestException('Izoh bo‘sh');
    if (text.length > NOTE_TEXT_MAX) {
      throw new BadRequestException(`Izoh juda uzun (${NOTE_TEXT_MAX} belgigacha)`);
    }
    const exists = await this.requests.count({ where: { id: requestId, companyId } });
    if (!exists) throw new NotFoundException('Murojaat topilmadi');
    await this.notes.save(
      this.notes.create({ companyId, requestId, authorId: userId, text }),
    );
    return this.listNotes(requestId);
  }

  // ─── Tez javoblar ─────────────────────────────────────────────────

  async quickReplies() {
    const companyId = this.tenant.requireCompanyId();
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'quickReplies'],
    });
    return sanitizeQuickReplies(company?.quickReplies);
  }

  /**
   * Tez javobdagi `{korxona}`, `{telefon}`, `{ish vaqti}` — korxona
   * ma'lumotidan (ish vaqti bot sozlamasidan, ikki tilda). Kiritilmagan
   * qiymat `null`: ekran so'zni matnda qoldiradi, operator o'zi to'ldiradi.
   */
  async quickReplyVars() {
    const companyId = this.tenant.requireCompanyId();
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'name', 'customerPhone', 'customerBotSettings'],
    });
    const hours = sanitizeCustomerBotSettings(company?.customerBotSettings).hours;
    return {
      company: company?.name ?? null,
      // `phone` — Cleanet bilan aloqa raqami, mijozga ko'rsatilmaydi.
      phone: company?.customerPhone || null,
      hours: hours
        ? {
            uz: withBotLocale('uz', () => hoursText(hours)),
            ru: withBotLocale('ru', () => hoursText(hours)),
          }
        : null,
    };
  }

  async saveQuickReplies(raw: unknown) {
    const companyId = this.tenant.requireCompanyId();
    const quickReplies = sanitizeQuickReplies(raw);
    await this.companies.update({ id: companyId }, { quickReplies });
    return quickReplies;
  }
}
