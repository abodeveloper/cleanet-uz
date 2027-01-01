import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { FIRST_ORDER_SQL } from '../../common/utils/customer-stage.util';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  DateRangePeriod,
  type DateRangeQueryDto,
} from '../../common/dto/date-range-query.dto';
import { TenantService } from '../../common/services/tenant.service';
import { businessDateKey } from '../../common/utils/business-time.util';
import { resolveDateRange } from '../../common/utils/date-range.util';
import { Company } from '../../entities/company.entity';
import { MarketingCampaign } from '../../entities/marketing-campaign.entity';
import { MarketingSpend } from '../../entities/marketing-spend.entity';
import { normalizeUzPhone } from '../telegram-bot/telegram.types';
import { CAMPAIGN_START_PREFIX, creditAdPeople } from './marketing-attribution';
import type {
  CreateCampaignDto,
  CreateSpendDto,
  UpdateCampaignDto,
} from './dto/marketing.dto';

/** Reklama tushumi — yangi mijozning birinchi buyurtmasidan shuncha kun. */
export const CAMPAIGN_REVENUE_DAYS = 90;

type Stats = {
  visits: number;
  requests: number;
  converted: number;
  revenue: number;
  spend: number;
};

/**
 * «Reklama» sahifasi: reklamalar (bot havolasi, reklama raqami), sarf va
 * natija — davrda nechta odam botga kirdi, nechta murojaat, nechta yangi
 * mijoz, ularning buyurtmalari summasi va bitta yangi mijoz narxi.
 *
 * Murojaat — `customer_order_requests.campaign_id`; yangi mijoz va summa ODAM
 * bo'yicha (`customers.campaign_id`, qoidasi `creditAdPeople` da).
 */
@Injectable()
export class MarketingService {
  constructor(
    @InjectRepository(MarketingCampaign)
    private readonly campaigns: Repository<MarketingCampaign>,
    @InjectRepository(MarketingSpend)
    private readonly spends: Repository<MarketingSpend>,
    @InjectRepository(Company)
    private readonly companies: Repository<Company>,
    private readonly tenant: TenantService,
  ) {}

  /** `companyMoney = false` — menejer: reklamasiz kelganlar summasi chiqmaydi. */
  async list(query: DateRangeQueryDto, companyMoney = true) {
    const companyId = this.tenant.requireCompanyId();
    const range =
      resolveDateRange(query) ??
      resolveDateRange({ period: DateRangePeriod.LAST30 })!;
    const [rows, company] = await Promise.all([
      this.campaigns.find({
        where: { companyId },
        order: {
          archivedAt: { direction: 'ASC', nulls: 'FIRST' },
          createdAt: 'DESC',
        },
      }),
      this.companies.findOne({
        where: { id: companyId },
        select: ['id', 'telegramBotUsername'],
      }),
    ]);
    const stats = await this.statsFor(companyId, range);
    const organic = stats.get('');
    const bot = company?.telegramBotUsername?.replace(/^@/, '') || null;
    const empty: Stats = {
      visits: 0,
      requests: 0,
      converted: 0,
      revenue: 0,
      spend: 0,
    };
    return {
      from: range.from,
      to: range.to,
      botUsername: bot,
      campaigns: rows.map((c) => {
        const s = stats.get(c.id) ?? empty;
        return {
          id: c.id,
          name: c.name,
          channel: c.channel,
          code: c.code,
          phoneNumber: c.phoneNumber,
          archived: !!c.archivedAt,
          adIds: c.metaAdIds ?? [],
          link: bot
            ? `https://t.me/${bot}?start=${CAMPAIGN_START_PREFIX}${c.code}`
            : null,
          ...s,
          costPerOrder:
            s.spend > 0 && s.converted > 0
              ? Math.round(s.spend / s.converted)
              : null,
        };
      }),
      // Reklamasiz kelgan murojaatlar — taqqoslash uchun bitta qator.
      organic: {
        requests: organic?.requests ?? 0,
        converted: organic?.converted ?? 0,
        revenue: companyMoney ? (organic?.revenue ?? 0) : null,
      },
    };
  }

  private async statsFor(
    companyId: string,
    range: { from: Date; to: Date },
  ): Promise<Map<string, Stats>> {
    type Row = Record<string, string>;
    const q = async (sql: string, params: unknown[]): Promise<Row[]> => {
      const rows: Row[] = await this.campaigns.query(sql, params);
      return rows;
    };
    const [visits, requests, people, spend] = await Promise.all([
      q(
        `SELECT campaign_id::text AS id, COUNT(*) AS n
           FROM marketing_visits
          WHERE company_id = $1 AND created_at BETWEEN $2 AND $3
          GROUP BY campaign_id`,
        [companyId, range.from, range.to],
      ),
      q(
        `SELECT COALESCE(r.campaign_id::text, '') AS id, COUNT(*) AS requests
           FROM customer_order_requests r
          WHERE r.company_id = $1 AND r.created_at BETWEEN $2 AND $3
            AND r.status NOT IN ('fake', 'merged') AND r.source <> 'outreach'
          GROUP BY 1`,
        [companyId, range.from, range.to],
      ),
      // Buyurtma va tushum ODAM bo'yicha (2026-11-20): reklama olib kelgan
      // odam (`customers.campaign_id`) BIRINCHI buyurtmasini davrda bergan
      // bo'lsa — yangi mijoz; tushum — birinchi buyurtmadan 90 kun ichidagi
      // hamma buyurtmasi. Buyurtma murojaat orqali ochilganmi yoki
      // to'g'ridan-to'g'ri — farq qilmaydi (ilgari faqat murojaat zanjiri).
      q(
        `WITH first AS (${FIRST_ORDER_SQL})
         SELECT COALESCE(c.campaign_id::text, '') AS id,
                COUNT(*) AS converted,
                COALESCE(SUM((
                  SELECT SUM(o.total_amount) FROM orders o
                   WHERE o.company_id = $1 AND o.customer_id = c.id
                     AND o.status <> 'cancelled'
                     AND o.created_at < f.first_at + interval '${CAMPAIGN_REVENUE_DAYS} days'
                )), 0) AS revenue
           FROM first f
           JOIN customers c ON c.id = f.customer_id
          WHERE f.first_at BETWEEN $2 AND $3
          GROUP BY 1`,
        [companyId, range.from, range.to],
      ),
      q(
        `SELECT campaign_id::text AS id, COALESCE(SUM(amount), 0) AS n
           FROM marketing_spends
          WHERE company_id = $1 AND spent_on BETWEEN $2 AND $3
          GROUP BY campaign_id`,
        [companyId, businessDateKey(range.from), businessDateKey(range.to)],
      ),
    ]);
    const map = new Map<string, Stats>();
    const get = (id: string) => {
      const cur = map.get(id) ?? {
        visits: 0,
        requests: 0,
        converted: 0,
        revenue: 0,
        spend: 0,
      };
      map.set(id, cur);
      return cur;
    };
    for (const r of visits) get(r.id).visits = Number(r.n) || 0;
    for (const r of requests) get(r.id).requests = Number(r.requests) || 0;
    for (const r of people) {
      const s = get(r.id);
      s.converted = Number(r.converted) || 0;
      s.revenue = Math.round(Number(r.revenue) || 0);
    }
    for (const r of spend) get(r.id).spend = Math.round(Number(r.n) || 0);
    return map;
  }

  async create(dto: CreateCampaignDto, userId: string) {
    const companyId = this.tenant.requireCompanyId();
    const phoneNumber = await this.checkedPhone(
      companyId,
      dto.phoneNumber,
      null,
    );
    for (let i = 0; i < 5; i += 1) {
      const code = randomCode();
      const exists = await this.campaigns.exist({ where: { companyId, code } });
      if (exists) continue;
      return this.campaigns.save(
        this.campaigns.create({
          companyId,
          name: dto.name.trim(),
          channel: dto.channel,
          code,
          phoneNumber,
          createdById: userId,
        }),
      );
    }
    throw new ConflictException(
      'Havola belgisi yaratilmadi, qayta urinib ko‘ring',
    );
  }

  async update(id: string, dto: UpdateCampaignDto) {
    const companyId = this.tenant.requireCompanyId();
    const c = await this.campaigns.findOne({ where: { id, companyId } });
    if (!c) throw new NotFoundException('Reklama topilmadi');
    if (dto.name !== undefined) c.name = dto.name.trim();
    if (dto.channel !== undefined) c.channel = dto.channel;
    if (dto.archived !== undefined)
      c.archivedAt = dto.archived ? new Date() : null;
    // Qayta yoqilganda ham tekshiriladi: tugagan paytida raqami boshqa
    // reklamaga berilgan bo'lishi mumkin.
    if (dto.phoneNumber !== undefined || dto.archived === false) {
      c.phoneNumber = await this.checkedPhone(
        companyId,
        dto.phoneNumber !== undefined ? dto.phoneNumber : c.phoneNumber,
        c.id,
      );
    }
    return this.campaigns.save(c);
  }

  /**
   * Instagram reklamasidan kelgan, hali hech qaysi reklamaga bog'lanmagan
   * Direct'lar — Meta reklama ID si bo'yicha (2026-11-20). Rahbar bir marta
   * bog'laydi, keyingilari o'zi tushadi.
   */
  async unlinkedAds() {
    const companyId = this.tenant.requireCompanyId();
    const rows: { ad_id: string; n: string; first_at: Date; last_at: Date }[] =
      await this.campaigns.query(
        `SELECT r.ad_id, COUNT(*) AS n, MIN(r.created_at) AS first_at, MAX(r.created_at) AS last_at
           FROM customer_order_requests r
          WHERE r.company_id = $1 AND r.ad_id IS NOT NULL AND r.campaign_id IS NULL
            AND r.status NOT IN ('fake', 'merged')
          GROUP BY r.ad_id
          ORDER BY MAX(r.created_at) DESC
          LIMIT 50`,
        [companyId],
      );
    return rows.map((r) => ({
      adId: r.ad_id,
      requests: Number(r.n) || 0,
      firstAt: r.first_at,
      lastAt: r.last_at,
    }));
  }

  /**
   * Meta reklama ID sini reklamaga bog'laydi: keyingi Direct'lar o'zi
   * tushadi, avvalgi bog'lanmagan murojaatlar va ular olib kelgan YANGI
   * odamlar (hali buyurtmasi bo'lmagan payt yaratilgan) ham shu reklamaga.
   */
  async linkAd(campaignId: string, rawAdId: string) {
    const companyId = this.tenant.requireCompanyId();
    const adId = rawAdId.trim().slice(0, 64);
    if (!adId) throw new BadRequestException('Reklama ID si bo‘sh');
    await this.mustExist(companyId, campaignId);
    const taken: { id: string }[] = await this.campaigns.query(
      `SELECT id FROM marketing_campaigns
        WHERE company_id = $1 AND id <> $2 AND $3 = ANY(meta_ad_ids)`,
      [companyId, campaignId, adId],
    );
    if (taken.length) {
      throw new ConflictException('Bu reklama ID si boshqa reklamaga bog‘langan');
    }
    await this.campaigns.manager.transaction(async (m) => {
      await m.query(
        `UPDATE marketing_campaigns
            SET meta_ad_ids = array_append(meta_ad_ids, $3)
          WHERE id = $1 AND company_id = $2 AND NOT ($3 = ANY(meta_ad_ids))`,
        [campaignId, companyId, adId],
      );
      await m.query(
        `UPDATE customer_order_requests SET campaign_id = $3
          WHERE company_id = $1 AND ad_id = $2 AND campaign_id IS NULL`,
        [companyId, adId, campaignId],
      );
      await creditAdPeople(m, companyId);
    });
    return { ok: true };
  }

  /**
   * Xato bog'langan Meta reklamasini ajratadi: uning murojaatlari yana
   * «bog'lanmagan» ro'yxatiga qaytadi. Odam ham ajraladi, lekin shu reklamadan
   * boshqa yo'l bilan ham kelgan bo'lsa (murojaat yoki bot havolasi) — qoladi.
   */
  async unlinkAd(campaignId: string, adId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.campaigns.manager.transaction(async (m) => {
      const c = await m.findOne(MarketingCampaign, {
        where: { id: campaignId, companyId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!c?.metaAdIds?.includes(adId)) {
        throw new NotFoundException('Bu reklama ID si bog‘lanmagan');
      }
      await m.query(
        `UPDATE marketing_campaigns SET meta_ad_ids = array_remove(meta_ad_ids, $3)
          WHERE id = $1 AND company_id = $2`,
        [campaignId, companyId, adId],
      );
      await m.query(
        `UPDATE customers c SET campaign_id = NULL
          WHERE c.company_id = $1 AND c.campaign_id = $2
            AND EXISTS (SELECT 1 FROM customer_order_requests r
                         WHERE r.customer_id = c.id AND r.campaign_id = $2 AND r.ad_id = $3)
            AND NOT EXISTS (SELECT 1 FROM customer_order_requests r
                             WHERE r.customer_id = c.id AND r.campaign_id = $2
                               AND r.ad_id IS DISTINCT FROM $3)
            AND NOT EXISTS (SELECT 1 FROM marketing_visits v
                             WHERE v.campaign_id = $2 AND v.chat_id = c.telegram_chat_id)`,
        [companyId, campaignId, adId],
      );
      await m.query(
        `UPDATE customer_order_requests SET campaign_id = NULL
          WHERE company_id = $1 AND campaign_id = $2 AND ad_id = $3`,
        [companyId, campaignId, adId],
      );
      // Boshqa reklamadan ham kelgan bo'lsa — endi o'shaniki.
      await creditAdPeople(m, companyId);
    });
    return { ok: true };
  }

  async listSpends(campaignId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.mustExist(companyId, campaignId);
    return this.spends.find({
      where: { companyId, campaignId },
      order: { spentOn: 'DESC', createdAt: 'DESC' },
      take: 100,
    });
  }

  async addSpend(campaignId: string, dto: CreateSpendDto, userId: string) {
    const companyId = this.tenant.requireCompanyId();
    await this.mustExist(companyId, campaignId);
    // Kelajak sanasi bugungi hisobga tushmay, «qo'shdim, lekin yo'q» bo'lardi.
    if (dto.spentOn.slice(0, 10) > businessDateKey(new Date())) {
      throw new BadRequestException('Sarf sanasi kelajakda bo‘lmaydi');
    }
    return this.spends.save(
      this.spends.create({
        companyId,
        campaignId,
        spentOn: dto.spentOn.slice(0, 10),
        amount: dto.amount.toFixed(2),
        note: dto.note?.trim() || null,
        createdById: userId,
      }),
    );
  }

  async removeSpend(campaignId: string, spendId: string) {
    const companyId = this.tenant.requireCompanyId();
    const res = await this.spends.delete({
      id: spendId,
      campaignId,
      companyId,
    });
    if (!res.affected) throw new NotFoundException('Sarf topilmadi');
    return { ok: true };
  }

  private async mustExist(companyId: string, id: string) {
    const ok = await this.campaigns.exist({ where: { id, companyId } });
    if (!ok) throw new NotFoundException('Reklama topilmadi');
  }

  /** Reklama raqami: to'g'ri raqam va boshqa faol reklamada yo'q. */
  private async checkedPhone(
    companyId: string,
    raw: string | null | undefined,
    selfId: string | null,
  ): Promise<string | null> {
    if (!raw?.trim()) return null;
    const phone = normalizeUzPhone(raw);
    if (!phone) throw new BadRequestException('Telefon raqam noto‘g‘ri');
    const taken = await this.campaigns.findOne({
      where: {
        companyId,
        phoneNumber: phone,
        archivedAt: IsNull(),
        ...(selfId ? { id: Not(selfId) } : {}),
      },
      select: ['id', 'name'],
    });
    if (taken) {
      throw new ConflictException(`Bu raqam «${taken.name}» reklamasida`);
    }
    return phone;
  }
}

/** Havola belgisi: 6 belgi, chalkashadigan harflarsiz. */
function randomCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 6; i += 1) {
    s += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return s;
}
