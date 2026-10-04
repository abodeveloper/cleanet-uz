import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { AuthUser, JwtPayload } from '../../common/interfaces/auth.interface';
import { getJwtSecret } from '../../config/jwt.config';
import { User } from '../../entities/user.entity';

/**
 * Token egasini bazadan tekshirish natijasi shuncha vaqt keshlanadi.
 * Har so'rovda bitta indeksli so'rov arzon, lekin ro'yxat sahifalari bir
 * yo'la o'nlab so'rov yuboradi. Nofaol qilingan xodim eng ko'pi shuncha
 * vaqt kechikib chiqariladi.
 */
const SESSION_CHECK_TTL_MS = 30_000;

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  private readonly checked = new Map<string, number>();

  constructor(
    configService: ConfigService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {
    super({
      // Odatda Authorization header; SSE (EventSource) header yubora olmagani uchun
      // real vaqt oqim ulanishida token ?token= query orqali ham qabul qilinadi.
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        ExtractJwt.fromUrlQueryParameter('token'),
      ]),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(configService),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload.sub) {
      throw new UnauthorizedException('Yaroqsiz token');
    }

    await this.assertSessionOwner(payload);

    return {
      sub: payload.sub,
      userId: payload.sub,
      companyId: payload.companyId,
      role: payload.role,
      fullName: payload.fullName,
    };
  }

  /**
   * Imzo to'g'ri bo'lishi token egasi HALI MAVJUDLIGINI bildirmaydi. Ilgari
   * token faqat imzo bo'yicha tekshirilardi, shuning uchun:
   * - nofaol qilingan xodim token muddati tugaguncha (7 kun) ishlayverardi;
   * - baza tozalangandan keyin eski token bilan kirilgan sahifa «Korxona
   *   topilmadi» kabi xatolarni ko'rsatib turardi, chiqarib yuborilmasdi.
   * 401 qaytsa web va mobil mijoz sessiyani o'zi yopadi.
   */
  private async assertSessionOwner(payload: JwtPayload): Promise<void> {
    const key = `${payload.sub}:${payload.companyId ?? ''}`;
    const until = this.checked.get(key);
    if (until && until > Date.now()) return;

    const user = await this.userRepo.findOne({
      where: { id: payload.sub },
      select: ['id', 'companyId', 'isActive'],
    });

    // Korxona o'chirilsa foydalanuvchilar ham CASCADE bilan o'chadi, ya'ni
    // korxonaning mavjudligi shu tekshiruvga kiradi.
    if (
      !user ||
      !user.isActive ||
      (user.companyId ?? null) !== (payload.companyId ?? null)
    ) {
      this.checked.delete(key);
      throw new UnauthorizedException('Sessiya tugagan, qaytadan kiring');
    }

    if (this.checked.size > 10_000) this.checked.clear();
    this.checked.set(key, Date.now() + SESSION_CHECK_TTL_MS);
  }
}
