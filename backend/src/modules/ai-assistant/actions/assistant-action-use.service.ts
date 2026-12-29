import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { randomUUID } from 'node:crypto';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantActionUse } from '../../../entities/assistant-action-use.entity';

const SUMMARY_MAX = 400;
/** «Hozirgina qildim» — bir ish kuni ichida. */
const RECENT_HOURS = 24;

export type DoneAction = { id: string; type: string; text: string; at: Date };

/** Postgres «unique violation». */
const DUPLICATE = '23505';

/**
 * Bir martalik karta — BITTA joyda (pul, buyurtma ochish, bekor qilish).
 * Belgi ishdan OLDIN yoziladi. Ish yiqilsa belgi o'chadi (qayta urinish
 * mumkin); ish O'TGANDAN keyingi xato (ref_id yozilmadi) belgini O'CHIRMAYDI —
 * ilgari o'chirardi va ikkinchi bosish pulni ikki marta yozardi (2026-12-22).
 */
@Injectable()
export class AssistantActionUseService {
  private readonly logger = new Logger(AssistantActionUseService.name);

  constructor(
    @InjectRepository(AssistantActionUse)
    private readonly uses: Repository<AssistantActionUse>,
  ) {}

  /**
   * Bajarilgan kartaning mazmuni. `once` dan o'tganida qator bor — to'ldiriladi,
   * qolgan turlarda endi yoziladi. Amal allaqachon O'TGAN: bu yerdagi xato uni
   * «bajarilmadi» qilib ko'rsatmasin.
   */
  async remember(
    done: { jti?: string; type: string; refId: string | null; summary: string },
    user: AuthUser,
  ): Promise<void> {
    const summary = done.summary.slice(0, SUMMARY_MAX);
    try {
      const known = done.jti
        ? await this.uses.update(
            { id: done.jti, companyId: user.companyId!, userId: user.userId },
            { summary },
          )
        : null;
      if (known?.affected) return;
      await this.uses.insert({
        id: randomUUID(),
        companyId: user.companyId!,
        userId: user.userId,
        type: done.type,
        refId: done.refId,
        summary,
      });
    } catch (err) {
      this.logger.warn(`Amal mazmuni yozilmadi: ${String(err)}`);
    }
  }

  /** Eslatma yoki kuzatuv keyin o'chirildi — AI uni «turibdi» demasin. */
  async undone(refId: string, user: AuthUser): Promise<void> {
    try {
      await this.uses
        .createQueryBuilder()
        .update()
        .set({
          summary: () =>
            `left(summary, ${SUMMARY_MAX - 30}) || ' (keyin o‘chirilgan)'`,
        })
        .where('company_id = :c AND user_id = :u AND ref_id = :r', {
          c: user.companyId,
          u: user.userId,
          r: refId,
        })
        .andWhere('summary IS NOT NULL')
        .execute();
    } catch (err) {
      // O'chirish allaqachon o'tgan — belgi xatosi uni yiqitmaydi.
      this.logger.warn(`Amal belgisi yangilanmadi: ${String(err)}`);
    }
  }

  /** Xodim o'zi tasdiqlagan oxirgi ishlar, yangisi birinchi. */
  async recent(user: AuthUser, limit = 6): Promise<DoneAction[]> {
    const rows = await this.uses.find({
      where: {
        companyId: user.companyId!,
        userId: user.userId,
        createdAt: MoreThan(new Date(Date.now() - RECENT_HOURS * 3_600_000)),
        summary: Not(IsNull()),
      },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    return rows.map((r) => ({
      id: r.id,
      type: r.type,
      text: r.summary!,
      at: r.createdAt,
    }));
  }

  async once<T>(
    jti: string,
    type: string,
    user: AuthUser,
    work: () => Promise<{ result: T; refId: string | null }>,
  ): Promise<T> {
    if (!jti) throw new BadRequestException('Taklif eskirgan — qayta so‘rang');
    try {
      await this.uses.insert({
        id: jti,
        companyId: user.companyId!,
        userId: user.userId,
        type,
        refId: null,
      });
    } catch (err) {
      // Faqat takroriy kalit — «bajarilgan»; baza uzilishi bunday demasin.
      const e = err as { code?: string; driverError?: { code?: string } };
      if ((e.code ?? e.driverError?.code) === DUPLICATE) {
        throw new BadRequestException('Bu karta allaqachon bajarilgan');
      }
      throw err;
    }
    let done: { result: T; refId: string | null };
    try {
      done = await work();
    } catch (err) {
      await this.uses.delete({ id: jti }).catch(() => undefined);
      throw err;
    }
    try {
      await this.uses.update({ id: jti }, { refId: done.refId });
    } catch (err) {
      this.logger.warn(`Amal ${jti} izi yozilmadi: ${String(err)}`);
    }
    return done.result;
  }
}
