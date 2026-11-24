import { Module, forwardRef } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthOtpCode } from '../../entities/auth-otp-code.entity';
import { User } from '../../entities/user.entity';
import { UserPushToken } from '../../entities/user-push-token.entity';
import { UserSession } from '../../entities/user-session.entity';
import { SecurityAuditModule } from '../../common/services/security-audit.module';
import { TelegramBotModule } from '../telegram-bot/telegram-bot.module';
import { FaceAuthModule } from '../face-auth/face-auth.module';
import { SmsModule } from '../sms/sms.module';
import { AuthOtpService } from './auth-otp.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { SessionsService } from './sessions.service';
import { getJwtSecret, getJwtExpiresIn } from '../../config/jwt.config';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, AuthOtpCode, UserSession, UserPushToken]),
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: getJwtSecret(config),
        signOptions: { expiresIn: getJwtExpiresIn(config) },
      }),
    }),
    SecurityAuditModule,
    FaceAuthModule,
    SmsModule,
    forwardRef(() => TelegramBotModule),
  ],
  controllers: [AuthController],
  providers: [AuthService, AuthOtpService, JwtStrategy, SessionsService],
  exports: [AuthService, SessionsService, JwtModule],
})
export class AuthModule {}
