import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { UserRole } from '../../common/enums';
import { AuthUser, JwtPayload } from '../../common/interfaces/auth.interface';
import { getJwtSecret } from '../../config/jwt.config';
import { extractRequestMeta } from '../../common/utils/request-meta.util';
import { User } from '../../entities/user.entity';
import { UserSession } from '../../entities/user-session.entity';
import { SessionsService } from './sessions.service';
import { streamQueryToken } from './stream-token';

/**
 * Token egasi va qurilma sessiyasi har so'rovda bazadan tekshiriladi,
 * natija `SESSION_CHECK_TTL_MS` keshlanadi (`SessionsService`). Sessiya
 * yopilganda kesh darhol tozalanadi; nofaol qilingan xodim esa eng ko'pi
 * shuncha vaqt kechikib chiqariladi.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly sessions: SessionsService,
  ) {
    super({
      // Odatda Authorization header; `?token=` — faqat jonli oqimda.
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        streamQueryToken,
      ]),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(configService),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: JwtPayload): Promise<AuthUser> {
    if (!payload.sub) {
      throw new UnauthorizedException('Yaroqsiz token');
    }

    await this.assertSessionOwner(payload, req);

    return {
      sub: payload.sub,
      userId: payload.sub,
      companyId: payload.companyId,
      role: payload.role,
      fullName: payload.fullName,
      face: payload.face === true,
      ...(payload.sid ? { sid: payload.sid } : {}),
    };
  }

  /**
   * Imzo to'g'ri bo'lishi token egasi HALI MAVJUDLIGINI bildirmaydi. Ilgari
   * token faqat imzo bo'yicha tekshirilardi, shuning uchun:
   * - nofaol qilingan xodim token muddati tugaguncha (7 kun) ishlayverardi;
   * - baza tozalangandan keyin eski token bilan kirilgan sahifa «Korxona
   *   topilmadi» kabi xatolarni ko'rsatib turardi, chiqarib yuborilmasdi.
   * 401 qaytsa web va mobil mijoz sessiyani o'zi yopadi.
   *
   * Parol o'zgarganda boshqa qurilmalar ham shu yerda to'xtaydi: `sid` li
   * token o'z qatori yopilgani bo'yicha, `sid` siz eski token esa
   * `legacy_tokens_invalid_before` dan oldin imzolangani bo'yicha.
   */
  private async assertSessionOwner(
    payload: JwtPayload,
    req: Request,
  ): Promise<void> {
    const face = payload.face === true;
    const session = payload.sid ?? `legacy-${payload.iat ?? 0}`;
    // Kalit `<userId>:` bilan boshlanadi — `SessionsService.forgetUser`.
    const key = `${payload.sub}:${session}:${payload.companyId ?? ''}:${face ? 1 : 0}`;
    if (this.sessions.isFresh(key)) return;

    const user = await this.userRepo
      .createQueryBuilder('u')
      .leftJoin('u.company', 'c')
      .leftJoin(UserSession, 's', 's.id = :sid AND s.user_id = u.id', {
        sid: payload.sid ?? null,
      })
      .select('u.id', 'id')
      .addSelect('u.companyId', 'companyId')
      .addSelect('u.isActive', 'isActive')
      .addSelect('u.role', 'role')
      .addSelect('u.legacyTokensInvalidBefore', 'legacyInvalidBefore')
      .addSelect('c.faceLoginRequired', 'faceLoginRequired')
      .addSelect('s.id', 'sessionId')
      .addSelect('s.revokedAt', 'sessionRevokedAt')
      .addSelect('s.lastSeenAt', 'sessionLastSeenAt')
      .where('u.id = :id', { id: payload.sub })
      .getRawOne<{
        id: string;
        companyId: string | null;
        isActive: boolean;
        role: UserRole;
        legacyInvalidBefore: Date | null;
        faceLoginRequired: boolean | null;
        sessionId: string | null;
        sessionRevokedAt: Date | null;
        sessionLastSeenAt: Date | null;
      }>();

    // Korxona o'chirilsa foydalanuvchilar ham CASCADE bilan o'chadi, ya'ni
    // korxonaning mavjudligi shu tekshiruvga kiradi.
    if (
      !user ||
      !user.isActive ||
      (user.companyId ?? null) !== (payload.companyId ?? null)
    ) {
      this.sessions.forget(key);
      throw new UnauthorizedException('Sessiya tugagan, qaytadan kiring');
    }

    // Qurilma chiqarilgan (parol o'zgardi, «Chiqarish» bosildi, bloklandi).
    if (payload.sid) {
      if (!user.sessionId || user.sessionRevokedAt) {
        this.sessions.forget(key);
        throw new UnauthorizedException(
          'Bu qurilmadan chiqarildingiz — qaytadan kiring',
        );
      }
    } else if (
      user.legacyInvalidBefore &&
      (payload.iat ?? 0) * 1000 < new Date(user.legacyInvalidBefore).getTime()
    ) {
      this.sessions.forget(key);
      throw new UnauthorizedException(
        'Bu qurilmadan chiqarildingiz — qaytadan kiring',
      );
    }

    // Tokendagi rol bazadagidan farq qilsa token eskirgan. Odatda sessiya rol
    // o'zgarganda yopiladi (`UsersService.update`); bu — boshqa yo'l uchun
    // zaxira. Rolni jim almashtirish rad etildi: ekran eski menyuda qolardi.
    if (user.role !== payload.role) {
      this.sessions.forget(key);
      throw new UnauthorizedException(
        "Lavozimingiz o'zgargan — qaytadan kiring",
      );
    }

    // Yuz orqali kirish yoqilgan korxonada faqat yuz bilan olingan token
    // o'tadi: yoqilishi bilan parol bilan ochilgan HAMMA sessiya yopiladi,
    // aks holda allaqachon ichkarida bo'lgan begona odam 7 kun qolaverardi.
    // Kesh tufayli kechikish — ko'pi bilan `SESSION_CHECK_TTL_MS`.
    if (user.faceLoginRequired && user.role !== UserRole.SUPER_ADMIN && !face) {
      this.sessions.forget(key);
      throw new UnauthorizedException(
        'Yuz orqali kirish yoqildi — qaytadan kiring',
      );
    }

    if (user.sessionId) {
      this.sessions.touch(
        user.sessionId,
        user.sessionLastSeenAt ? new Date(user.sessionLastSeenAt) : null,
        extractRequestMeta(req).ipAddress,
      );
    }
    this.sessions.remember(key);
  }
}
