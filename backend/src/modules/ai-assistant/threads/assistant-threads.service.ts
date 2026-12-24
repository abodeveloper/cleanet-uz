import {
  BadRequestException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantThread } from '../../../entities/assistant-thread.entity';
import {
  THREAD_KEEP_DAYS,
  THREAD_LIST_LIMIT,
  THREAD_MAX_BYTES,
  THREAD_UNDO_HOURS,
  cleanMessages,
  firstQuestionOf,
  foldSql,
  likePattern,
  snippetOf,
} from './assistant-thread-rules';

export type ThreadListItem = {
  id: string;
  title: string | null;
  firstQuestion: string;
  messageCount: number;
  updatedAt: string;
  /** Qidiruvda: so'z suhbatning qayerida uchragani. */
  snippet?: string | null;
};

/**
 * Nom va o'chirish suhbatni «Bugun» ga ko'tarmasin: vaqt faqat yangi xabardan.
 * TypeORM `update()` `updated_at` ni o'zi hozirga qo'yadi.
 */
const KEEP_TIME = { updatedAt: () => 'updated_at' };

/**
 * Xodimning AI suhbatlari. Har amal faqat O'Z suhbatlari ustida
 * (`user_id` + `company_id`) — boshqa xodimning suhbatini id bilan ham
 * ochib bo'lmaydi.
 */
@Injectable()
export class AssistantThreadsService {
  private readonly logger = new Logger(AssistantThreadsService.name);

  constructor(
    @InjectRepository(AssistantThread)
    private readonly repo: Repository<AssistantThread>,
  ) {}

  private scope(user: AuthUser) {
    return { userId: user.userId, companyId: user.companyId! };
  }

  async list(user: AuthUser, q?: string): Promise<ThreadListItem[]> {
    const qb = this.repo
      .createQueryBuilder('t')
      .select([
        't.id',
        't.title',
        't.firstQuestion',
        't.messageCount',
        't.updatedAt',
      ])
      .where('t.user_id = :userId AND t.company_id = :cid', {
        userId: user.userId,
        cid: user.companyId,
      })
      .andWhere('t.deleted_at IS NULL')
      .andWhere('t.message_count > 0')
      .andWhere(`t.updated_at > now() - interval '${THREAD_KEEP_DAYS} days'`)
      .orderBy('t.updated_at', 'DESC')
      .take(THREAD_LIST_LIMIT);
    if (q?.trim()) {
      // Nom, birinchi savol va xabarlarning MATNI bo'yicha. Butun JSON bo'yicha
      // qidirilganda «text», «user» kabi maydon nomlari hamma suhbatni topardi.
      const like = (expr: string) => `${foldSql(expr)} ILIKE :p ESCAPE '\\'`;
      qb.andWhere(
        `(${like('t.title')} OR ${like('t.first_question')} OR EXISTS (
          SELECT 1 FROM jsonb_array_elements(t.messages) m
           WHERE ${like("m->>'text'")}))`,
        { p: likePattern(q) },
      );
    }
    const rows = await qb.getMany();
    if (q?.trim()) return this.withSnippets(rows, q);
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      firstQuestion: r.firstQuestion,
      messageCount: r.messageCount,
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /** Har topilgan suhbatdan so'z uchragan birinchi xabarning bo'lagi. */
  private async withSnippets(
    rows: AssistantThread[],
    q: string,
  ): Promise<ThreadListItem[]> {
    const hits: Array<{ id: string; text: string | null }> = rows.length
      ? await this.repo.query(
          `SELECT t.id, (
             SELECT m->>'text' FROM jsonb_array_elements(t.messages) WITH ORDINALITY AS x(m, n)
              WHERE ${foldSql("m->>'text'")} ILIKE $2 ESCAPE '\\'
              ORDER BY n LIMIT 1) AS text
             FROM assistant_threads t WHERE t.id = ANY($1::uuid[])`,
          [rows.map((r) => r.id), likePattern(q)],
        )
      : [];
    const byId = new Map(hits.map((h) => [h.id, h.text]));
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      firstQuestion: r.firstQuestion,
      messageCount: r.messageCount,
      updatedAt: r.updatedAt.toISOString(),
      snippet: snippetOf(byId.get(r.id) ?? '', q),
    }));
  }

  async get(user: AuthUser, id: string) {
    const row = await this.repo.findOne({
      where: { id, ...this.scope(user), deletedAt: IsNull() },
    });
    if (!row) throw new NotFoundException('Suhbat topilmadi');
    return {
      id: row.id,
      title: row.title,
      messages: row.messages,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /**
   * Suhbatni yozadi (yangisi bo'lsa yaratadi). Boshqa xodimning id si
   * bilan kelsa — rad (id taxmin qilib birovnikini bosib bo'lmasin).
   */
  async save(
    user: AuthUser,
    id: string,
    input: { messages: unknown; updatedAt?: string },
  ): Promise<{ updatedAt: string }> {
    const messages = cleanMessages(input.messages);
    if (JSON.stringify(messages).length > THREAD_MAX_BYTES) {
      throw new BadRequestException('Suhbat juda katta — yangi suhbat oching');
    }
    const existing = await this.repo.findOne({
      where: { id },
      select: ['id', 'userId', 'companyId', 'deletedAt'],
    });
    if (
      existing &&
      (existing.userId !== user.userId || existing.companyId !== user.companyId)
    ) {
      throw new NotFoundException('Suhbat topilmadi');
    }
    // Boshqa qurilmadagi ESKI nusxa o'chirilgan suhbatni qaytarib qo'ymasin;
    // o'chirilgandan KEYIN yozilgan bo'lsa — odam uni davom ettiryapti.
    if (
      existing?.deletedAt &&
      !(
        input.updatedAt &&
        new Date(input.updatedAt).getTime() > existing.deletedAt.getTime()
      )
    ) {
      throw new GoneException('Suhbat o‘chirilgan');
    }
    const row = await this.repo.save(
      this.repo.create({
        id,
        ...this.scope(user),
        messages,
        messageCount: messages.length,
        firstQuestion: firstQuestionOf(messages),
        deletedAt: null,
      }),
    );
    // Brauzer aytgan payt — kelajakda emas va 30 kundan eski emas; aks holda hozir.
    const at = clampUpdatedAt(input.updatedAt);
    if (at) {
      await this.repo.query(
        'UPDATE assistant_threads SET updated_at = $2 WHERE id = $1',
        [id, at],
      );
      return { updatedAt: at.toISOString() };
    }
    return { updatedAt: row.updatedAt.toISOString() };
  }

  async rename(user: AuthUser, id: string, title: string | null) {
    const clean = title?.replace(/\s+/g, ' ').trim().slice(0, 120) || null;
    const res = await this.repo.update(
      { id, ...this.scope(user), deletedAt: IsNull() },
      { title: clean, ...KEEP_TIME },
    );
    if (!res.affected) throw new NotFoundException('Suhbat topilmadi');
    return { title: clean };
  }

  async remove(user: AuthUser, id: string) {
    await this.repo.update(
      { id, ...this.scope(user), deletedAt: IsNull() },
      { deletedAt: new Date(), ...KEEP_TIME },
    );
    return { ok: true };
  }

  async restore(user: AuthUser, id: string) {
    const res = await this.repo.update(
      { id, ...this.scope(user), deletedAt: Not(IsNull()) },
      { deletedAt: null, ...KEEP_TIME },
    );
    if (!res.affected)
      throw new NotFoundException('Suhbatni qaytarib bo‘lmadi');
    return { ok: true };
  }

  /** Har kecha: 30 kundan eski va o'chirilganidan 1 kun o'tgani. */
  @Cron('30 3 * * *', { timeZone: 'Asia/Tashkent' })
  async purge(): Promise<void> {
    try {
      await this.repo
        .createQueryBuilder()
        .delete()
        .where(`updated_at < now() - interval '${THREAD_KEEP_DAYS} days'`)
        .orWhere(
          `deleted_at IS NOT NULL AND deleted_at < now() - interval '${THREAD_UNDO_HOURS} hours'`,
        )
        .execute();
    } catch (err) {
      this.logger.error('Eski suhbatlarni tozalab bo‘lmadi', err as Error);
    }
  }
}

/** Brauzer bergan o'zgarish payti: noto'g'ri, kelajakdagi yoki juda eski — `null`. */
export function clampUpdatedAt(
  raw: string | undefined,
  now = new Date(),
): Date | null {
  if (!raw) return null;
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return null;
  if (at.getTime() > now.getTime()) return null;
  if (now.getTime() - at.getTime() > THREAD_KEEP_DAYS * 86_400_000) return null;
  return at;
}
