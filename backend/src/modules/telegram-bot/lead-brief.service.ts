import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { Company } from '../../entities/company.entity';
import { Service } from '../../entities/service.entity';
import {
  BRIEF_DAYS,
  BRIEF_MESSAGES,
  BRIEF_MIN_GAP_MS,
  briefPatch,
  briefWorthIt,
  type BriefRow,
} from '../customer-bot-ai/lead-brief-rules';
import { replyChatId } from '../order-requests/lead-merge';
import { CustomerBotAiBridge } from './customer-bot-ai.bridge';
import { withoutVoiceMark } from './telegram-media';
import { TelegramCustomerFlowService } from './telegram-customer-flow.service';

/**
 * Murojaat ochilganda AI yozishmani o'qib qoralama va mazmun tayyorlaydi.
 * Pul: faqat operator OCHGANDA va o'sha paytdan beri yangi xabar bo'lsa; bitta
 * murojaatga bir vaqtda bitta so'rov. Xato operatorga ko'rinmaydi — ekran
 * avvalgidek ishlayveradi.
 */
@Injectable()
export class LeadBriefService {
  private readonly logger = new Logger(LeadBriefService.name);
  private readonly running = new Map<string, Promise<boolean>>();
  /** Model yiqilgan payt: har ochishda qayta urinib pul va vaqt ketmasin. */
  private readonly failedAt = new Map<string, number>();

  constructor(
    @InjectRepository(CustomerOrderRequest)
    private readonly requests: Repository<CustomerOrderRequest>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    @InjectRepository(Service)
    private readonly services: Repository<Service>,
    private readonly tenant: TenantService,
    private readonly flow: TelegramCustomerFlowService,
    private readonly bridge: CustomerBotAiBridge,
  ) {}

  /** `updated` — murojaatda yangi narsa bor, ekran qayta o'qisin. */
  async refresh(id: string, locale: string): Promise<{ updated: boolean }> {
    const companyId = this.tenant.requireCompanyId();
    const request = await this.requests.findOne({
      where: { id, companyId },
      relations: ['customer'],
    });
    if (!request) throw new NotFoundException("So'rov topilmadi");
    if (request.status !== 'pending') return { updated: false };
    if (Date.now() - (this.failedAt.get(id) ?? 0) < BRIEF_MIN_GAP_MS)
      return { updated: false };
    const busy = this.running.get(id);
    if (busy) return { updated: await busy };
    const job = this.make(request, locale).catch((err) => {
      this.logger.warn(`Murojaat mazmuni tayyorlanmadi — ${String(err)}`);
      if (this.failedAt.size > 500) this.failedAt.clear();
      this.failedAt.set(id, Date.now());
      return false;
    });
    this.running.set(id, job);
    try {
      return { updated: await job };
    } finally {
      this.running.delete(id);
    }
  }

  private async make(
    request: CustomerOrderRequest,
    locale: string,
  ): Promise<boolean> {
    const now = new Date();
    const stored = request.aiBrief;
    if (stored && now.getTime() - Date.parse(stored.at) < BRIEF_MIN_GAP_MS)
      return false;
    const rows = await this.rows(request);
    const last = rows.at(-1);
    if (!last || !briefWorthIt(rows)) return false;
    if (stored && Date.parse(stored.covers) >= last.at.getTime()) return false;
    if (!(await this.enabled(request.companyId))) return false;
    const services = (
      await this.services.find({
        where: { companyId: request.companyId, isActive: true },
        order: { name: 'ASC' },
        take: 60,
      })
    ).map((s) => ({
      id: s.id,
      name: s.name,
      itemName: s.itemName ?? null,
      unitType: String(s.unitType),
    }));
    if (!services.length) return false;
    const brief = await this.bridge.brief({
      companyId: request.companyId,
      services,
      rows,
      submittedAt: request.submittedAt,
      locale,
      now,
    });
    if (!brief) return false;
    // Model o'ylayotganda operator yoki mijoz maydonni to'ldirgan bo'lishi mumkin.
    return this.requests.manager.transaction(async (m) => {
      const fresh = await m.findOne(CustomerOrderRequest, {
        where: { id: request.id, status: 'pending' },
        lock: { mode: 'pessimistic_write' },
      });
      if (!fresh) return false;
      const patch = briefPatch(fresh, brief, { covers: last.at, now });
      await m.update(CustomerOrderRequest, { id: fresh.id }, patch);
      return true;
    });
  }

  /** Korxona mijoz AI'sini (bot yoki Instagram) yoqqan bo'lsagina. */
  private async enabled(companyId: string): Promise<boolean> {
    if (await this.flow.aiChatOn(companyId)) return true;
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'instagramAiEnabled', 'aiEnabled'],
    });
    return company?.aiEnabled !== false && !!company?.instagramAiEnabled;
  }

  /** Shu murojaatning hamma kanaldagi yozishmasi — eskisidan yangisiga. */
  private async rows(request: CustomerOrderRequest): Promise<BriefRow[]> {
    const found: {
      direction: 'in' | 'out';
      by_ai: boolean;
      text: string;
      sent_at: Date;
    }[] = await this.requests.manager.query(
      `SELECT * FROM (
         SELECT direction, by_ai, text, sent_at FROM telegram_chat_messages
          WHERE company_id = $1 AND (chat_id = $2 OR request_id = $3)
         UNION ALL
         SELECT direction, by_ai, text, sent_at FROM instagram_messages
          WHERE company_id = $1 AND ig_account_id = $4 AND igsid = $5
       ) x
        WHERE btrim(COALESCE(text, '')) <> ''
          AND sent_at > now() - make_interval(days => $6)
        ORDER BY sent_at DESC LIMIT $7`,
      [
        request.companyId,
        replyChatId(request),
        request.id,
        request.instagramAccountId,
        request.instagramSenderId,
        BRIEF_DAYS,
        BRIEF_MESSAGES,
      ],
    );
    return found.reverse().map((r) => ({
      who: r.direction === 'in' ? 'customer' : r.by_ai ? 'ai' : 'operator',
      text: withoutVoiceMark(r.text),
      at: new Date(r.sent_at),
    }));
  }
}
