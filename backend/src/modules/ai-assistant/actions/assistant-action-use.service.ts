import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantActionUse } from '../../../entities/assistant-action-use.entity';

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
