import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthUser, JwtPayload } from '../../common/interfaces/auth.interface';
import { getJwtSecret } from '../../config/jwt.config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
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

  validate(payload: JwtPayload): AuthUser {
    if (!payload.sub) {
      throw new UnauthorizedException('Yaroqsiz token');
    }

    return {
      sub: payload.sub,
      userId: payload.sub,
      companyId: payload.companyId,
      role: payload.role,
      fullName: payload.fullName,
    };
  }
}
