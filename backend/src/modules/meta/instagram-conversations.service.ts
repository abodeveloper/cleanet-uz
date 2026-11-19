import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../../common/services/tenant.service';
import {
  COMPANY_TIMINGS,
  resolveTiming,
} from '../../common/settings/timing-rules';
import { Company } from '../../entities/company.entity';
import { CustomerOrderRequest } from '../../entities/customer-order-request.entity';
import { OrderRequestNote } from '../../entities/order-request-note.entity';
import { leadStageSql, leadTemperatureSql } from '../order-requests/lead-pipeline';
import {
  NOTE_TEXT_MAX,
  instagramAiActiveSql,
  sanitizeQuickReplies,
  type ConversationView,
} from './instagram-conversations-rules';

const PAGE_SIZE = 40;

type Row = {
  id: string;
  status: string;
  name: string | null;
  name_unknown: boolean | null;
  username: string | null;
  profile_pic: string | null;
  phone: string | null;
  owner_id: string | null;
  owner_name: string | null;
  callback_at: Date | null;
  ai_handoff_at: Date | null;
  ai_handoff_reason: string | null;
  stage: string;
  temperature: string;
  ai_active: boolean;
  last_text: string | null;
  last_direction: 'in' | 'out' | null;
  last_by_ai: boolean | null;
  last_at: Date | null;
  last_attachments: number | null;
  waiting_since: Date | null;
  updated_at: Date;
};

/**
 * «Yozishmalar» ro'yxati — Instagram suhbatlari ko'rinishlar bo'yicha
 * (`CONVERSATION_VIEWS`), ichki izohlar va tez javoblar. Suhbatning o'zi
 * (xabarlar, javob, AI rejimi) — `InstagramThreadService`.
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

  /** Ko'rinish sharti (`r` — murojaat, `w` — kutish). `$2` — joriy xodim. */
  private viewWhere(view: ConversationView): string {
    const open = `r.status = 'pending'`;
    const notLater = `(r.callback_at IS NULL OR r.callback_at <= now())`;
    switch (view) {
      case 'waiting':
        return `${open} AND ${notLater} AND w.waiting_since IS NOT NULL`;
      case 'unassigned':
        return `${open} AND ${notLater} AND r.owner_id IS NULL`;
      case 'mine':
        return `${open} AND r.owner_id = $2::uuid`;
      case 'handoff':
        return `${open} AND r.ai_handoff_at IS NOT NULL`;
      case 'ai':
        return `${open} AND ${instagramAiActiveSql('r', 'co')}`;
      case 'later':
        return `${open} AND r.callback_at > now()`;
      case 'open':
        return open;
      case 'closed':
        // Yopilgan — odamning ochiq murojaati bo'lmasa (aks holda u «ochiq»da).
        return `r.status <> 'pending' AND NOT EXISTS (
          SELECT 1 FROM customer_order_requests o
           WHERE o.company_id = r.company_id AND o.status = 'pending'
             AND o.instagram_account_id = r.instagram_account_id
             AND o.instagram_sender_id = r.instagram_sender_id)
          AND NOT EXISTS (
          SELECT 1 FROM customer_order_requests l
           WHERE l.company_id = r.company_id
             AND l.instagram_account_id = r.instagram_account_id
             AND l.instagram_sender_id = r.instagram_sender_id
             AND l.created_at > r.created_at)`;
    }
  }

  private baseFrom(): string {
    return `FROM customer_order_requests r
      JOIN companies co ON co.id = r.company_id
      LEFT JOIN customers c ON c.id = r.customer_id
      LEFT JOIN users u ON u.id = r.owner_id
      LEFT JOIN LATERAL (
        SELECT m.text, m.direction, m.by_ai, m.sent_at,
               jsonb_array_length(m.attachments) AS attachments
          FROM instagram_messages m
         WHERE m.company_id = r.company_id
           AND m.ig_account_id = r.instagram_account_id
           AND m.igsid = r.instagram_sender_id
         ORDER BY m.sent_at DESC LIMIT 1
      ) lm ON true
      LEFT JOIN LATERAL (
        SELECT MIN(m.sent_at) AS waiting_since
          FROM instagram_messages m
         WHERE m.company_id = r.company_id
           AND m.ig_account_id = r.instagram_account_id
           AND m.igsid = r.instagram_sender_id
           AND m.direction = 'in'
           AND m.sent_at > COALESCE((
             SELECT MAX(o.sent_at) FROM instagram_messages o
              WHERE o.company_id = r.company_id
                AND o.ig_account_id = r.instagram_account_id
                AND o.igsid = r.instagram_sender_id
                AND o.direction = 'out'), '-infinity'::timestamptz)
      ) w ON true
     WHERE r.company_id = $1
       AND r.source = 'instagram'
       AND r.instagram_sender_id IS NOT NULL
       AND ($2::uuid IS NULL OR true)`;
  }

  async list(
    view: ConversationView,
    userId: string,
    opts: { q?: string; page?: number } = {},
  ) {
    const companyId = this.tenant.requireCompanyId();
    const params: unknown[] = [companyId, userId];
    let search = '';
    const q = opts.q?.trim();
    if (q) {
      params.push(`%${q.replace(/[%_\\]/g, (ch) => `\\${ch}`)}%`);
      const n = params.length;
      search = ` AND (COALESCE(c.full_name, r.customer_name, '') ILIKE $${n}
        OR COALESCE(r.instagram_username, '') ILIKE $${n}
        OR COALESCE(c.phone_number, r.customer_phone, '') ILIKE $${n})`;
    }
    const page = Math.max(1, Math.floor(opts.page ?? 1));
    params.push(PAGE_SIZE + 1, (page - 1) * PAGE_SIZE);
    const order =
      view === 'closed'
        ? `ORDER BY r.updated_at DESC`
        : `ORDER BY (w.waiting_since IS NULL), w.waiting_since ASC, lm.sent_at DESC NULLS LAST`;
    const rows: Row[] = await this.requests.query(
      `SELECT r.id, r.status, r.updated_at,
              COALESCE(c.full_name, r.customer_name) AS name, c.name_unknown,
              r.instagram_username AS username, r.instagram_profile_pic AS profile_pic,
              COALESCE(c.phone_number, r.customer_phone) AS phone,
              r.owner_id, u.full_name AS owner_name,
              r.callback_at, r.ai_handoff_at, r.ai_handoff_reason,
              (${leadStageSql('r')}) AS stage,
              (${leadTemperatureSql('r')}) AS temperature,
              ${instagramAiActiveSql('r', 'co')} AS ai_active,
              lm.text AS last_text, lm.direction AS last_direction,
              lm.by_ai AS last_by_ai, lm.sent_at AS last_at,
              lm.attachments AS last_attachments,
              w.waiting_since
         ${this.baseFrom()} AND ${this.viewWhere(view)}${search}
         ${order}
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const hasMore = rows.length > PAGE_SIZE;
    return {
      items: rows.slice(0, PAGE_SIZE).map((r) => this.toItem(r)),
      hasMore,
      counts: await this.counts(companyId, userId),
      slaMinutes: await this.slaMinutes(companyId),
    };
  }

  countsForTenant(userId: string) {
    return this.counts(this.tenant.requireCompanyId(), userId);
  }

  /** Har ko'rinish soni (yopilgandan tashqari) — chap ustun. */
  async counts(companyId: string, userId: string) {
    const views: ConversationView[] = [
      'waiting',
      'unassigned',
      'mine',
      'handoff',
      'ai',
      'later',
      'open',
    ];
    const [row]: Record<string, string>[] = await this.requests.query(
      `SELECT ${views
        .map((v) => `COUNT(*) FILTER (WHERE ${this.viewWhere(v)}) AS "${v}"`)
        .join(', ')}
         ${this.baseFrom()}`,
      [companyId, userId],
    );
    return Object.fromEntries(views.map((v) => [v, Number(row?.[v] ?? 0)])) as Record<
      Exclude<ConversationView, 'closed'>,
      number
    >;
  }

  /** Javob muddati — `lead_response_minutes` (0 = o'chiq, rang yo'q). */
  private async slaMinutes(companyId: string): Promise<number> {
    const company = await this.companies.findOne({
      where: { id: companyId },
      select: ['id', 'timingRules'],
    });
    return resolveTiming(COMPANY_TIMINGS.LEAD_RESPONSE_MINUTES, company?.timingRules);
  }

  private toItem(r: Row) {
    return {
      id: r.id,
      status: r.status,
      name: r.name_unknown ? null : r.name,
      username: r.username,
      profilePic: r.profile_pic,
      phone: r.phone,
      owner: r.owner_id ? { id: r.owner_id, fullName: r.owner_name ?? '' } : null,
      stage: r.stage,
      temperature: r.temperature,
      aiActive: !!r.ai_active,
      handoff: r.ai_handoff_at ? (r.ai_handoff_reason ?? 'operator') : null,
      callbackAt: r.callback_at ? new Date(r.callback_at).toISOString() : null,
      waitingSince: r.waiting_since ? new Date(r.waiting_since).toISOString() : null,
      lastMessage: r.last_at
        ? {
            text: r.last_text,
            direction: r.last_direction,
            byAi: !!r.last_by_ai,
            sentAt: new Date(r.last_at).toISOString(),
            hasAttachment: (r.last_attachments ?? 0) > 0,
          }
        : null,
    };
  }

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

  async saveQuickReplies(raw: unknown) {
    const companyId = this.tenant.requireCompanyId();
    const quickReplies = sanitizeQuickReplies(raw);
    await this.companies.update({ id: companyId }, { quickReplies });
    return quickReplies;
  }
}
